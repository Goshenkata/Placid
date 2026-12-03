import {
    AutoConfig,
    AutoModel,
    AutoTokenizer,
    ModelRegistry,
    type PretrainedConfig,
    type ProgressInfo,
} from "@huggingface/transformers";
import { TransformersModel } from "../transformersModel.ts";
import { EmbeddingSession } from "./embeddingSession.ts";

/** EmbeddingGemma 2's files and lifecycle, text only. Reference: https://huggingface.co/onnx-community/embeddinggemma-2-ONNX */
export class EmbeddingModel extends TransformersModel<EmbeddingSession> {
    private static readonly REPO = "onnx-community/embeddinggemma-2-ONNX";
    private static readonly DTYPE = "q4"; // 0.17 GB of weights
    private static readonly MAX_TOKENS = 2048; // the model reads up to 8192; capped like d1 to save GPU memory

    /** The model's config.json from its Hugging Face repo (not Placid's settings). */
    private modelRepoConfig: PretrainedConfig | null = null;

    protected async modelFilesInBrowserCache(): Promise<boolean> {
        const config = await this.getModelRepoConfig();
        // include_processor works but is missing from transformers.js's types; we only need the tokenizer.
        const options = { config, dtype: EmbeddingModel.DTYPE, include_processor: false } as const;
        return ModelRegistry.is_cached(EmbeddingModel.REPO, options);
    }

    /** GPU if there is one, otherwise the CPU. A failed GPU load can't retry on the CPU: the runtime is already set. */
    protected async createSession(): Promise<EmbeddingSession> {
        const config = await this.getModelRepoConfig();
        const tokenizer = await AutoTokenizer.from_pretrained(EmbeddingModel.REPO);
        const model = await AutoModel.from_pretrained(EmbeddingModel.REPO, {
            config,
            dtype: EmbeddingModel.DTYPE,
            device: (await this.runsOnGpu()) ? "webgpu" : "wasm",
            progress_callback: (info: ProgressInfo) => this.reportProgress("model", info),
        });
        this.loadedModels.push(model);
        return new EmbeddingSession((inputs) => model(inputs), tokenizer, EmbeddingModel.MAX_TOKENS);
    }

    /** Without vision and audio settings, their files are never downloaded. */
    private async getModelRepoConfig(): Promise<PretrainedConfig> {
        if (!this.modelRepoConfig) {
            const fromRepo = (await AutoConfig.from_pretrained(EmbeddingModel.REPO)) as any;
            fromRepo.vision_config = fromRepo.audio_config = null;
            this.modelRepoConfig = fromRepo as PretrainedConfig;
        }
        return this.modelRepoConfig;
    }
}
