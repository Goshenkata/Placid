import type { PreTrainedModel, ProgressInfo } from "@huggingface/transformers";
import { useCpuRuntime } from "../utils/onnxRuntime.ts";
import { hasGpuAdapter } from "../utils/webgpu.ts";
import type { Model, ModelState, ProgressCallback } from "./modelTypes";

/** The lifecycle every transformers.js model shares: cache check, one shared load, progress and cleanup. */
export abstract class TransformersModel<Session> implements Model<Session> {
    private static gpuCheck: Promise<boolean> | null = null; // shared by all models

    private _state: ModelState = "unknown";
    private sharedLoad: Promise<Session> | null = null; // started by the first load(); later calls wait for it
    private progressListeners = new Set<ProgressCallback>(); // onProgress of every load() call still waiting
    protected useGpu: boolean | null = null; // null until we've checked
    protected loadedModels: PreTrainedModel[] = []; // model files in memory; unload() frees them

    // Progress of the current load, reset when it starts.
    private needsDownload = false; // are any files missing from the cache?
    private bytesPerFile = new Map<string, { loaded: number; total: number }>();
    private reportedPercent = 0; // highest percent reported so far

    /** True when every file the model needs is already in the browser's download cache. */
    protected abstract modelFilesInBrowserCache(): Promise<boolean>;

    /** Loads the model files (pushing each onto loadedModels) and wraps them in a session. */
    protected abstract createSession(): Promise<Session>;

    get state(): ModelState {
        return this._state;
    }

    /** Startup only: looks in the browser cache to replace "unknown" with "downloaded" or "not-downloaded". */
    async checkState(): Promise<ModelState> {
        if (this._state === "unknown") {
            let cached = false;
            try {
                cached = await this.modelFilesInBrowserCache();
            } catch {
                // e.g. offline before config.json was ever downloaded: counts as not cached
            }
            // load() may have moved the state on while we were looking.
            if (this._state === "unknown") this._state = cached ? "downloaded" : "not-downloaded";
        }
        return this._state;
    }

    /** Downloads the model files if needed and loads the model into memory. */
    async load(onProgress?: ProgressCallback): Promise<Session> {
        if (onProgress) this.progressListeners.add(onProgress);
        this.sharedLoad ??= this.downloadAndLoad();
        try {
            const session = await this.sharedLoad;
            this._state = "ready";
            return session;
        } catch (error) {
            this.sharedLoad = null; // lets load() try again (an ONNX Runtime failure still needs a page restart)
            this._state = "error";
            await this.unload(); // a failed load may have loaded some files already
            throw error;
        } finally {
            if (onProgress) this.progressListeners.delete(onProgress);
        }
    }

    protected async runsOnGpu(): Promise<boolean> {
        this.useGpu ??= await TransformersModel.machineHasGpu();
        return this.useGpu;
    }

    /** Asked once for all models, because the answer also fixes ONNX Runtime's build for the whole page. */
    private static machineHasGpu(): Promise<boolean> {
        if (!TransformersModel.gpuCheck) {
            TransformersModel.gpuCheck = hasGpuAdapter();
            // Forget a failed check, so the next call tries again.
            TransformersModel.gpuCheck.catch(() => (TransformersModel.gpuCheck = null));
        }
        return TransformersModel.gpuCheck;
    }

    /** Downloads any missing model files, then loads the model into memory. */
    private async downloadAndLoad(): Promise<Session> {
        // Must happen before any model loads: the runtime can't be changed afterwards.
        if (!(await TransformersModel.machineHasGpu())) useCpuRuntime();

        this.needsDownload = !(await this.modelFilesInBrowserCache());
        this.bytesPerFile.clear();
        this.reportedPercent = 0;
        this._state = this.needsDownload ? "downloading" : "loading";
        return this.createSession();
    }

    /** Frees the model files after a failed load (a working session still needs them). */
    private async unload(): Promise<void> {
        const models = this.loadedModels;
        this.loadedModels = []; // emptied first, because every waiting load() call runs this
        await Promise.all(models.map((model) => model.dispose()));
    }

    /** Adds up the bytes of every file being loaded and reports one 0–100 to every waiting load() caller. */
    protected reportProgress(file: string, info: ProgressInfo): void {
        if (info.status !== "progress_total") return;
        this.bytesPerFile.set(file, { loaded: info.loaded, total: info.total });

        let loaded = 0;
        let total = 0;
        for (const bytes of this.bytesPerFile.values()) {
            loaded += bytes.loaded;
            total += bytes.total;
        }
        // Totals grow as each file's parts start downloading, so a fresh percent can dip; we never report less.
        const percent = total > 0 ? (loaded / total) * 100 : 0;
        this.reportedPercent = Math.max(this.reportedPercent, percent);

        // transformers.js reports progress for cache reads too, so only a real download is "downloading".
        this._state = this.needsDownload && this.reportedPercent < 100 ? "downloading" : "loading";
        for (const listener of this.progressListeners) {
            listener(this.reportedPercent);
        }
    }
}
