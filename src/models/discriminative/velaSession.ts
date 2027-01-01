import { type PreTrainedTokenizer, Tensor } from "@huggingface/transformers";
import type { ScoringSession } from "../modelTypes";
import { escapeSpecialTokens } from "../specialTokens.ts";
import { int64Tensor, paddedRows } from "../tensors.ts";

/** Runs vela once: its named input tensors in, one score per option (`logits`) out. */
export type VelaForward = (inputs: Record<string, Tensor>) => Promise<{ logits: Tensor }>;

/** One yes/no question about a text, as token ids, plus the positions where vela looks for its parts. */
type VelaRequest = { ids: number[]; options: number[]; textStart: number; textEnd: number };

/** Section markers vela was trained on. Its tokenizer doesn't know them, so these are the ids from its config.json. */
const MARKERS = {
    question: 49152, // [Q]
    option: 49153, // [O], where vela reads that option's score
    questionEnd: 49155, // [SEP_SCHEMA]
    text: 49156, // [SEG_user]
};

/** [Q] always comes right after the start token. */
const QUESTION_POSITION = 1;

/** A loaded vela3.1-pico-150m that scores texts against rules. Get one from VelaModel.load(). */
export class VelaSession implements ScoringSession {
    /** A yes/no question is read as two options, "no" first. */
    private static readonly OPTIONS = ["no", "yes"];

    private readonly forward: VelaForward;
    private readonly tokenizer: PreTrainedTokenizer;
    private readonly maxLength: number; // longest request we send vela, in tokens
    private readonly optionTokens: number[][]; // OPTIONS, tokenized once

    constructor(forward: VelaForward, tokenizer: PreTrainedTokenizer, maxLength: number) {
        this.forward = forward;
        this.tokenizer = tokenizer;
        this.maxLength = maxLength;
        this.optionTokens = VelaSession.OPTIONS.map((option) => this.tokenize(option));
    }

    /** vela's P(yes), 0 to 1, for each rule asked as a yes/no question, all in one run. Throws if the text and a rule are too long together. */
    async score(text: string, rules: string[]): Promise<number[]> {
        const textTokens = this.tokenize(text);
        const requests = rules.map((rule) => this.encode(textTokens, this.tokenize(rule)));
        const { logits } = await this.forward(toTensors(requests));
        const answers = logits.tolist() as [noScore: number, yesScore: number][]; // one per rule
        return answers.map(([noScore, yesScore]) => probabilityOfYes(noScore, yesScore));
    }

    /** Builds vela's input: <start> [Q] question [O] no [O] yes [SEP_SCHEMA] [SEG_user] text <end> */
    private encode(textTokens: number[], questionTokens: number[]): VelaRequest {
        const ids = [this.tokenizer.bos_token_id, MARKERS.question, ...questionTokens];
        const options: number[] = [];
        for (const tokens of this.optionTokens) {
            options.push(ids.length);
            ids.push(MARKERS.option, ...tokens);
        }
        ids.push(MARKERS.questionEnd);

        const textStart = ids.length;
        ids.push(MARKERS.text, ...textTokens);
        const textEnd = ids.length;
        ids.push(this.tokenizer.eos_token_id!);

        if (ids.length > this.maxLength) {
            throw new Error(`Text and rule are ${ids.length} tokens together; we send vela at most ${this.maxLength}.`);
        }
        return { ids, options, textStart, textEnd };
    }

    private tokenize(text: string): number[] {
        return Array.from(this.tokenizer(escapeSpecialTokens(text), { add_special_tokens: false }).input_ids.data as BigInt64Array, Number);
    }
}

/** One row per request. */
function toTensors(requests: VelaRequest[]): Record<string, Tensor> {
    const optionCount = requests[0].options.length;
    return {
        input_ids: int64Tensor(paddedRows(requests.map(({ ids }) => ids))),
        attention_mask: int64Tensor(paddedRows(requests.map(({ ids }) => ids.map(() => 1)))), // 1 = look at this token
        q_pos: int64Tensor(requests.map(() => QUESTION_POSITION)),
        opt_pos: int64Tensor(requests.map(({ options }) => options)),
        opt_mask: new Tensor("bool", Array(requests.length * optionCount).fill(true), [requests.length, optionCount]), // every option counts
        pool_start: int64Tensor(requests.map(({ textStart }) => textStart)),
        pool_end: int64Tensor(requests.map(({ textEnd }) => textEnd)),
    };
}

/** Turns vela's two scores into a probability: 0.5 when they are equal, close to 1 when yes is far ahead. */
function probabilityOfYes(noScore: number, yesScore: number): number {
    return 1 / (1 + Math.exp(noScore - yesScore));
}
