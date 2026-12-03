import {
    AutoConfig,
    AutoTokenizer,
    ModelRegistry,
    PreTrainedModel,
    PretrainedConfig,
    type ProgressInfo,
} from "@huggingface/transformers";
import { TransformersModel } from "../transformersModel.ts";
import { D1OmniSession, type D1Forward } from "./d1OmniSession.ts";

/** LiquidAI d1-omni-600M's files and lifecycle: is it downloaded, and loading it. Reference: https://huggingface.co/LiquidAI/d1-omni-600M */
export class D1OmniModel extends TransformersModel<D1OmniSession> {
    private static readonly REPO = "onnx-community/d1-omni-600M-ONNX";
    /** Longest request we send d1, in tokens. d1 reads up to 16384, but long texts run the GPU out of memory. */
    private static readonly MAX_TOKENS = 2048;

    /** d1's config.json from its Hugging Face repo (not Placid's settings). */
    private modelRepoConfig: PretrainedConfig | null = null;

    private readonly dtype: "q4" | "q8"; // "q4" (0.24 GB) or "q8" (0.41 GB)

    constructor(dtype: "q4" | "q8" = "q4") {
        super();
        this.dtype = dtype;
    }

    /** True when every file the model needs is already in the browser's download cache. */
    protected async modelFilesInBrowserCache(): Promise<boolean> {
        const config = await this.getModelRepoConfig();
        const files = (await this.runsOnGpu()) ? [this.fullModelFile()] : this.splitModelFiles();
        for (const file of files) {
            // model_file_name and include_processor work but are missing from transformers.js's types.
            // include_processor: false skips d1's image/audio settings, which we never download.
            const options = { config, model_file_name: file.name, dtype: file.dtype, include_processor: false };
            if (!(await ModelRegistry.is_cached(D1OmniModel.REPO, options))) return false;
        }
        return true;
    }

    /** A real GPU runs d1's full model, one file, on WebGPU. */
    private fullModelFile() {
        return { name: "model", dtype: this.dtype };
    }

    /** CPU: d1's embedding (token ids -> vectors), then the rest of the model. The embedding is fp16: its q4 version uses an operator the CPU backend lacks. */
    private splitModelFiles() {
        return [
            { name: "embed_tokens", dtype: "fp16" as const },
            { name: "decision", dtype: this.dtype },
        ];
    }

    protected async createSession(): Promise<D1OmniSession> {
        const modelRepoConfig = await this.getModelRepoConfig();
        const tokenizer = await AutoTokenizer.from_pretrained(D1OmniModel.REPO);
        const forward = await this.loadForward(modelRepoConfig);

        const d1Fields = modelRepoConfig as any; // d1-specific fields that PretrainedConfig doesn't type
        return new D1OmniSession(
            forward,
            tokenizer,
            D1OmniModel.MAX_TOKENS,
            // d1 keeps one temperature per question type and option count; ours is yes/no with 2 options.
            d1Fields.temperatures?.["noul:2"] ?? d1Fields.temperatures?.["noul"] ?? 1,
        );
    }

    /** GPU if there is one; if loading there fails, the CPU instead. */
    private async loadForward(config: PretrainedConfig): Promise<D1Forward> {
        if (await this.runsOnGpu()) {
            try {
                return await this.loadFullModel(config);
            } catch (error) {
                console.warn("d1 failed to load on WebGPU, using the CPU:", error);
                this.onGpu = false; // from now on we use the split files, checkState() included
            }
        }
        return this.loadSplitModel(config);
    }

    private async loadFullModel(config: PretrainedConfig): Promise<D1Forward> {
        const model = await this.loadFile(config, this.fullModelFile(), "webgpu");
        return model;
    }

    private async loadSplitModel(config: PretrainedConfig): Promise<D1Forward> {
        const [embedTokensFile, decisionFile] = this.splitModelFiles();
        // Both at once, so progress counts both files' bytes from the start.
        // allSettled: if one fails we still wait for the other, so unload() can free it.
        const results = await Promise.allSettled([
            this.loadFile(config, embedTokensFile, "wasm"),
            this.loadFile(config, decisionFile, "wasm"),
        ]);
        const [embedTokens, decision] = results.map((result) => {
            if (result.status === "rejected") throw result.reason;
            return result.value;
        });

        return async (inputs) => {
            const { input_ids, ...decisionInputs } = inputs;
            const { inputs_embeds } = await embedTokens({ input_ids });
            return decision({ ...decisionInputs, inputs_embeds });
        };
    }

    private async loadFile(config: PretrainedConfig, file: { name: string; dtype: "fp16" | "q4" | "q8" }, device: "webgpu" | "wasm") {
        const model = await PreTrainedModel.from_pretrained(D1OmniModel.REPO, {
            config,
            model_file_name: file.name,
            dtype: file.dtype,
            device,
            use_external_data_format: true,
            progress_callback: (info: ProgressInfo) => this.reportProgress(file.name, info),
        });
        this.loadedModels.push(model);
        return model;
    }

    /** d1's config.json is missing the flag saying its weights are in a separate .onnx_data file; we add it so the cache check and progress include that file. */
    private async getModelRepoConfig(): Promise<PretrainedConfig> {
        if (!this.modelRepoConfig) {
            const fromRepo = (await AutoConfig.from_pretrained(D1OmniModel.REPO)) as any;
            fromRepo["transformers.js_config"] = { ...fromRepo["transformers.js_config"], use_external_data_format: true };
            this.modelRepoConfig = fromRepo as PretrainedConfig;
        }
        return this.modelRepoConfig;
    }
}
