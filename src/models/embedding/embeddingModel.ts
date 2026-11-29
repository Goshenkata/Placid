import type { Model, ModelState, ProgressCallback } from "../modelTypes";
import type { EmbeddingSession } from "./embeddingSession.ts";

/** An embedding model's files and lifecycle. Shell: not implemented yet. */
export class EmbeddingModel implements Model<EmbeddingSession> {
    private _state: ModelState = "unknown";

    get state(): ModelState {
        return this._state;
    }

    async checkState(): Promise<ModelState> {
        throw new Error("EmbeddingModel.checkState() is not implemented yet.");
    }

    async load(_onProgress?: ProgressCallback): Promise<EmbeddingSession> {
        throw new Error("EmbeddingModel.load() is not implemented yet.");
    }
}
