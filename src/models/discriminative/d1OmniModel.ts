import {
    AutoConfig,
    AutoTokenizer,
    ModelRegistry,
    PreTrainedModel,
    PretrainedConfig,
    type ProgressInfo,
} from "@huggingface/transformers";
import { withoutFirefoxGpuWait } from "../../utils/firefoxGpuWait.ts";
import { gpuSupports16BitFloats } from "../../utils/webgpu.ts";
import { TransformersModel } from "../transformersModel.ts";
import { D1OmniSession, type D1Forward } from "./d1OmniSession.ts";

/** One Hugging Face repo and the model files we load from it. */
type ModelSource = { repo: string; files: ModelFile[] };
type ModelFile = { name: string; dtype: "fp16" | "q4" | "q8" | "q4f16" };

/** LiquidAI d1-omni-600M's files and lifecycle: is it downloaded, and loading it. Reference: https://huggingface.co/LiquidAI/d1-omni-600M */
export class D1OmniModel extends TransformersModel<D1OmniSession> {
    private static readonly REPO = "onnx-community/d1-omni-600M-ONNX";
    /** Our copy of the q4 GPU file, changed to run faster. It needs a GPU with 16-bit floats. */
    private static readonly FAST_GPU_REPO = "Goshenkata/d1-omni-600M-ONNX-fast";
    /** Longest request we send d1, in tokens. d1 reads up to 16384, but long texts run the GPU out of memory. */
    private static readonly MAX_TOKENS = 2048;
    /** More texts per run hardly save time. The CPU gains nothing from it, so there each text gets its answer sooner alone. */
    private static readonly MAX_TEXTS_PER_RUN = { gpu: 8, cpu: 1 };

    /** d1's config.json from its Hugging Face repo (not Placid's settings). */
    private modelRepoConfig: PretrainedConfig | null = null;

    private readonly dtype: "q4" | "q8"; // "q4" (0.22-0.24 GB) or "q8" (0.41 GB)

    constructor(dtype: "q4" | "q8" = "q4") {
        super();
        this.dtype = dtype;
    }

    /** True when every file the model needs is already in the browser's download cache. */
    protected async modelFilesInBrowserCache(): Promise<boolean> {
        const { repo, files } = await this.chooseSource();
        const config = await this.getModelRepoConfig(repo);
        for (const file of files) {
            // model_file_name and include_processor work but are missing from transformers.js's types.
            // include_processor: false skips d1's image/audio settings, which we never download.
            const options = { config, model_file_name: file.name, dtype: file.dtype, include_processor: false };
            if (!(await ModelRegistry.is_cached(repo, options))) return false;
        }
        return true;
    }

    /** The fastest files this machine can run. */
    private async chooseSource(): Promise<ModelSource> {
        if (!(await this.runsOnGpu())) return { repo: D1OmniModel.REPO, files: this.splitModelFiles() };
        if (this.dtype === "q4" && (await gpuSupports16BitFloats())) {
            return { repo: D1OmniModel.FAST_GPU_REPO, files: [{ name: "model", dtype: "q4f16" }] };
        }
        return { repo: D1OmniModel.REPO, files: [{ name: "model", dtype: this.dtype }] };
    }

    /** CPU: d1's embedding (token ids -> vectors) and the rest; fp16 because the default runtime can't run a q4 embedding. */
    private splitModelFiles(): ModelFile[] {
        return [
            { name: "embed_tokens", dtype: "fp16" },
            { name: "decision", dtype: this.dtype },
        ];
    }

    protected async createSession(): Promise<D1OmniSession> {
        const source = await this.chooseSource();
        const modelRepoConfig = await this.getModelRepoConfig(source.repo);
        const tokenizer = await AutoTokenizer.from_pretrained(source.repo);
        const forward = await this.loadForward(source, modelRepoConfig);

        const d1Fields = modelRepoConfig as PretrainedConfig & { temperatures?: Record<string, number> }; // d1-specific fields that PretrainedConfig doesn't type
        return new D1OmniSession(
            forward,
            tokenizer,
            D1OmniModel.MAX_TOKENS,
            // d1 keeps one temperature per question type and option count; ours is yes/no with 2 options.
            d1Fields.temperatures?.["noul:2"] ?? d1Fields.temperatures?.["noul"] ?? 1,
            (await this.runsOnGpu()) ? D1OmniModel.MAX_TEXTS_PER_RUN.gpu : D1OmniModel.MAX_TEXTS_PER_RUN.cpu,
        );
    }

    /** GPU if there is one, otherwise the CPU. */
    private async loadForward(source: ModelSource, config: PretrainedConfig): Promise<D1Forward> {
        return (await this.runsOnGpu()) ? this.loadFullModel(source, config) : this.loadSplitModel(source, config);
    }

    private async loadFullModel({ repo, files: [modelFile] }: ModelSource, config: PretrainedConfig): Promise<D1Forward> {
        const model = await this.loadFile(repo, config, modelFile, "webgpu");
        return (inputs) => withoutFirefoxGpuWait(() => model(inputs));
    }

    private async loadSplitModel({ repo, files: [embedTokensFile, decisionFile] }: ModelSource, config: PretrainedConfig): Promise<D1Forward> {
        // Both at once, so progress counts both files' bytes from the start.
        // allSettled: if one fails we still wait for the other, so unload() can free it.
        const results = await Promise.allSettled([
            this.loadFile(repo, config, embedTokensFile, "wasm"),
            this.loadFile(repo, config, decisionFile, "wasm"),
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

    private async loadFile(repo: string, config: PretrainedConfig, file: ModelFile, device: "webgpu" | "wasm") {
        const model = await PreTrainedModel.from_pretrained(repo, {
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
    private async getModelRepoConfig(repo: string): Promise<PretrainedConfig> {
        if (!this.modelRepoConfig) {
            const fromRepo = (await AutoConfig.from_pretrained(repo)) as PretrainedConfig & {
                "transformers.js_config"?: Record<string, unknown>;
            };
            fromRepo["transformers.js_config"] = { ...fromRepo["transformers.js_config"], use_external_data_format: true };
            this.modelRepoConfig = fromRepo;
        }
        return this.modelRepoConfig;
    }
}
