import {
    AutoConfig,
    AutoTokenizer,
    ModelRegistry,
    PreTrainedModel,
    type PretrainedConfig,
    type ProgressInfo,
} from "@huggingface/transformers";
import { withoutFirefoxGpuWait } from "../../utils/firefoxGpuWait.ts";
import { gpuSupports16BitFloats } from "../../utils/webgpu.ts";
import { TransformersModel } from "../transformersModel.ts";
import { VelaSession, type VelaForward } from "./velaSession.ts";

/** One Hugging Face repo and the model files we load from it. */
type ModelSource = { repo: string; files: ModelFile[] };
type ModelFile = { name: string; dtype: "fp32" | "fp16" }; // fp32 adds nothing to the file name

/** vela3.1-pico-150m's files and lifecycle: is it downloaded, and loading it. Reference: https://huggingface.co/vllm-sr/vela3.1-pico-150m */
export class VelaModel extends TransformersModel<VelaSession> {
    private static readonly REPO = "gia-uh/vela3.1-pico-150m-ONNX";
    /** Our copy of the GPU file, changed to run faster and half the size. It needs a GPU with 16-bit floats. */
    private static readonly FAST_GPU_REPO = "Goshenkata/vela3.1-pico-150m-ONNX-fast";
    /** Longest request we send vela, in tokens. It reads up to 32768, but long texts cost a lot of memory. */
    private static readonly MAX_TOKENS = 2048;

    protected async modelFilesInBrowserCache(): Promise<boolean> {
        const { repo, files } = await this.chooseSource();
        const config = await AutoConfig.from_pretrained(repo);
        for (const file of files) {
            // model_file_name and include_processor work but are missing from transformers.js's types.
            const options = { config, model_file_name: file.name, dtype: file.dtype, include_processor: false };
            if (!(await ModelRegistry.is_cached(repo, options))) return false;
        }
        return true;
    }

    /** The fastest files this machine can run. */
    private async chooseSource(): Promise<ModelSource> {
        if (!(await this.runsOnGpu())) return { repo: VelaModel.REPO, files: this.splitModelFiles() };
        if (await gpuSupports16BitFloats()) {
            return { repo: VelaModel.FAST_GPU_REPO, files: [{ name: "model", dtype: "fp16" }] }; // 0.31 GB
        }
        return { repo: VelaModel.REPO, files: [{ name: "model", dtype: "fp32" }] }; // 0.61 GB
    }

    /** CPU: an encoder with 8-bit weights, and the head that scores the options, 0.22 GB. The encoder is much slower on a GPU. */
    private splitModelFiles(): ModelFile[] {
        return [
            { name: "encoder_q8_xdown", dtype: "fp32" },
            { name: "head", dtype: "fp32" },
        ];
    }

    protected async createSession(): Promise<VelaSession> {
        const source = await this.chooseSource();
        const config = await AutoConfig.from_pretrained(source.repo);
        const tokenizer = await AutoTokenizer.from_pretrained(source.repo);
        const forward = await this.loadForward(source, config);
        return new VelaSession(forward, tokenizer, VelaModel.MAX_TOKENS);
    }

    /** GPU if there is one, otherwise the CPU. */
    private async loadForward(source: ModelSource, config: PretrainedConfig): Promise<VelaForward> {
        return (await this.runsOnGpu()) ? this.loadFullModel(source, config) : this.loadSplitModel(source, config);
    }

    private async loadFullModel({ repo, files: [modelFile] }: ModelSource, config: PretrainedConfig): Promise<VelaForward> {
        const model = await this.loadFile(repo, config, modelFile, "webgpu");
        return (inputs) => withoutFirefoxGpuWait(() => model(inputs));
    }

    private async loadSplitModel({ repo, files: [encoderFile, headFile] }: ModelSource, config: PretrainedConfig): Promise<VelaForward> {
        const encoder = await this.loadFile(repo, config, encoderFile, "wasm");
        const head = await this.loadFile(repo, config, headFile, "wasm"); // only 7 MB, so loading it second hardly shows in the progress

        return async ({ input_ids, attention_mask, ...headInputs }) => {
            const { hidden } = await encoder({ input_ids, attention_mask });
            return head({ ...headInputs, hidden });
        };
    }

    private async loadFile(repo: string, config: PretrainedConfig, file: ModelFile, device: "webgpu" | "wasm") {
        const model = await PreTrainedModel.from_pretrained(repo, {
            config,
            model_file_name: file.name,
            dtype: file.dtype,
            device,
            progress_callback: (info: ProgressInfo) => this.reportProgress(file.name, info),
        });
        this.loadedModels.push(model);
        return model;
    }
}
