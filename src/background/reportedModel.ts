import type { Model, ScoringSession } from "../models/modelTypes.ts";
import type { BackendKind, ModelStatusSnapshot } from "../shared/protocol.ts";
import { errorMessage } from "../utils/errorMessage.ts";

/** A model that reports its status while it loads, so the UI can show it. */
export class ReportedModel {
    private readonly model: Model<ScoringSession>;
    private readonly reportStatus: (status: ModelStatusSnapshot) => void;

    private sharedLoad: Promise<ScoringSession> | null = null; // started by the first load(); later calls get the same one
    private progress = 0; // whole percent
    private error: string | undefined;

    constructor(model: Model<ScoringSession>, reportStatus: (status: ModelStatusSnapshot) => void) {
        this.model = model;
        this.reportStatus = reportStatus;
    }

    /** Downloads the model if needed and loads it. A failed load stays failed until retry(), so not every text starts a new one. */
    load(): Promise<ScoringSession> {
        this.sharedLoad ??= this.loadAndReport();
        return this.sharedLoad;
    }

    /** Like load(), but starts over if the last load failed. */
    retry(): Promise<ScoringSession> {
        if (this.error !== undefined) this.sharedLoad = null;
        return this.load();
    }

    async getStatus(): Promise<ModelStatusSnapshot> {
        const state = await this.model.checkState();
        let backend: BackendKind = "unknown";
        if (state === "ready") backend = (await this.model.runsOnGpu()) ? "webgpu" : "wasm";
        return { state, backend, progress: this.progress, error: this.error };
    }

    private async loadAndReport(): Promise<ScoringSession> {
        this.progress = 0;
        this.error = undefined;
        try {
            return await this.model.load((percent) => this.updateProgress(Math.floor(percent)));
        } catch (error) {
            this.error = errorMessage(error);
            throw error;
        } finally {
            await this.report();
        }
    }

    private updateProgress(percent: number): void {
        if (percent === this.progress) return; // the model reports far more often than the UI needs
        this.progress = percent;
        void this.report();
    }

    private async report(): Promise<void> {
        this.reportStatus(await this.getStatus());
    }
}
