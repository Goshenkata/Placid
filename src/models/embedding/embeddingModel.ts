import {
    AutoConfig,
    AutoModel,
    AutoTokenizer,
    ModelRegistry,
    type PretrainedConfig,
    type ProgressInfo,
} from "@huggingface/transformers";
import { withoutFirefoxGpuWait } from "../../utils/firefoxGpuWait.ts";
import { TransformersModel } from "../transformersModel.ts";
import { EmbeddingSession } from "./embeddingSession.ts";

/** EmbeddingGemma 2's files and lifecycle, text only. Reference: https://huggingface.co/onnx-community/embeddinggemma-2-ONNX */
export class EmbeddingModel extends TransformersModel<EmbeddingSession> {
    private static readonly REPO = "onnx-community/embeddinggemma-2-ONNX";
    private static readonly DTYPE = "q4"; // 4-bit weights, 0.17 GB
    private static readonly MAX_TOKENS = 2048; // the model reads up to 8192, but long inputs cost GPU memory
    private static readonly MAX_INPUTS_PER_RUN = 8; // more per run hardly save time

    /** The model's config.json from its Hugging Face repo (not Placid's settings). */
    private modelRepoConfig: PretrainedConfig | null = null;

    protected async modelFilesInBrowserCache(): Promise<boolean> {
        const config = await this.getModelRepoConfig();
        // include_processor: false skips image/audio settings (it works, though the types lack it).
        const options = { config, dtype: EmbeddingModel.DTYPE, include_processor: false } as const;
        return ModelRegistry.is_cached(EmbeddingModel.REPO, options);
    }

    /** Uses the GPU if there is one, with no CPU retry if that load fails (it would need a page restart). */
    protected async createSession(): Promise<EmbeddingSession> {
        const config = await this.getModelRepoConfig();
        const tokenizer = await AutoTokenizer.from_pretrained(EmbeddingModel.REPO);
        const device = (await this.runsOnGpu()) ? "webgpu" : "wasm"; // "wasm" is the CPU
        const model = await AutoModel.from_pretrained(EmbeddingModel.REPO, {
            config,
            dtype: EmbeddingModel.DTYPE,
            device,
            progress_callback: (info: ProgressInfo) => this.reportProgress("model", info),
        });
        this.loadedModels.push(model);
        return new EmbeddingSession(
            (inputs) => withoutFirefoxGpuWait(() => model(inputs)),
            tokenizer,
            EmbeddingModel.MAX_TOKENS,
            EmbeddingModel.MAX_INPUTS_PER_RUN,
        );
    }

    /** The repo's config.json minus vision and audio, so their files are never downloaded. */
    private async getModelRepoConfig(): Promise<PretrainedConfig> {
        if (!this.modelRepoConfig) {
            const fromRepo = (await AutoConfig.from_pretrained(EmbeddingModel.REPO)) as PretrainedConfig & {
                vision_config: unknown;
                audio_config: unknown;
            };
            fromRepo.vision_config = null;
            fromRepo.audio_config = null;
            this.modelRepoConfig = fromRepo;
        }
        return this.modelRepoConfig;
    }
}
