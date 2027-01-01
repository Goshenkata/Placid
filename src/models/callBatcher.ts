type WaitingCall<Input, Output> = {
    input: Input;
    resolve: (output: Output) => void;
    reject: (error: unknown) => void;
};

/** Collects the calls that arrive while the model is busy and answers them in one run, which is much faster on a GPU. */
export class CallBatcher<Input, Output> {
    private readonly runModel: (inputs: Input[]) => Promise<Output[]>;
    private readonly maxCallsPerRun: number;
    private readonly waitingCalls: WaitingCall<Input, Output>[] = [];
    private isRunning = false;

    constructor(runModel: (inputs: Input[]) => Promise<Output[]>, maxCallsPerRun: number) {
        this.runModel = runModel;
        this.maxCallsPerRun = maxCallsPerRun;
    }

    call(input: Input): Promise<Output> {
        return new Promise((resolve, reject) => {
            this.waitingCalls.push({ input, resolve, reject });
            void this.answerWaitingCalls();
        });
    }

    private async answerWaitingCalls(): Promise<void> {
        if (this.isRunning) return; // the running loop will pick up the new call
        this.isRunning = true;
        while (this.waitingCalls.length > 0) {
            await this.answerTogether(this.waitingCalls.splice(0, this.maxCallsPerRun));
        }
        this.isRunning = false;
    }

    private async answerTogether(calls: WaitingCall<Input, Output>[]): Promise<void> {
        try {
            const outputs = await this.runModel(calls.map(({ input }) => input));
            calls.forEach(({ resolve }, i) => resolve(outputs[i]));
        } catch (error) {
            for (const { reject } of calls) reject(error);
        }
    }
}
