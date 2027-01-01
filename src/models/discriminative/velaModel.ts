import {
    AutoConfig,
    AutoTokenizer,
    ModelRegistry,
    PreTrainedModel,
    type PretrainedConfig,
    type ProgressInfo,
} from "@huggingface/transformers";
import { withoutFirefoxGpuWait } from "../../utils/firefoxGpuWait.ts";
import { TransformersModel } from "../transformersModel.ts";
import { VelaSession, type VelaForward } from "./velaSession.ts";

/** vela3.1-pico-150m's files and lifecycle: is it downloaded, and loading it. Reference: https://huggingface.co/vllm-sr/vela3.1-pico-150m */
export class VelaModel extends TransformersModel<VelaSession> {
    private static readonly REPO = "gia-uh/vela3.1-pico-150m-ONNX";
    /** The whole model with 32-bit floats, 0.61 GB. The smaller encoder below is much slower on a GPU. */
    private static readonly GPU_FILES = ["model"];
    /** The model in two parts, 0.22 GB: an encoder with 8-bit weights, and the head that scores the options. */
    private static readonly CPU_FILES = ["encoder_q8_xdown", "head"];
    /** Longest request we send vela, in tokens. It reads up to 32768, but long texts cost a lot of memory. */
    private static readonly MAX_TOKENS = 2048;

    protected async modelFilesInBrowserCache(): Promise<boolean> {
        const config = await AutoConfig.from_pretrained(VelaModel.REPO);
        for (const file of await this.chooseFiles()) {
            // model_file_name and include_processor work but are missing from transformers.js's types.
            const options = { config, model_file_name: file, dtype: "fp32" as const, include_processor: false };
            if (!(await ModelRegistry.is_cached(VelaModel.REPO, options))) return false;
        }
        return true;
    }

    private async chooseFiles(): Promise<string[]> {
        return (await this.runsOnGpu()) ? VelaModel.GPU_FILES : VelaModel.CPU_FILES;
    }

    protected async createSession(): Promise<VelaSession> {
        const config = await AutoConfig.from_pretrained(VelaModel.REPO);
        const tokenizer = await AutoTokenizer.from_pretrained(VelaModel.REPO);
        const forward = (await this.runsOnGpu()) ? await this.loadFullModel(config) : await this.loadSplitModel(config);
        return new VelaSession(forward, tokenizer, VelaModel.MAX_TOKENS);
    }

    private async loadFullModel(config: PretrainedConfig): Promise<VelaForward> {
        const [file] = VelaModel.GPU_FILES;
        const model = await this.loadFile(config, file, "webgpu");
        return (inputs) => withoutFirefoxGpuWait(() => model(inputs));
    }

    private async loadSplitModel(config: PretrainedConfig): Promise<VelaForward> {
        const [encoderFile, headFile] = VelaModel.CPU_FILES;
        const encoder = await this.loadFile(config, encoderFile, "wasm");
        const head = await this.loadFile(config, headFile, "wasm"); // only 7 MB, so loading it second hardly shows in the progress

        return async ({ input_ids, attention_mask, ...headInputs }) => {
            const { hidden } = await encoder({ input_ids, attention_mask });
            return head({ ...headInputs, hidden });
        };
    }

    private async loadFile(config: PretrainedConfig, file: string, device: "webgpu" | "wasm") {
        const model = await PreTrainedModel.from_pretrained(VelaModel.REPO, {
            config,
            model_file_name: file,
            dtype: "fp32", // adds nothing to the file name
            device,
            progress_callback: (info: ProgressInfo) => this.reportProgress(file, info),
        });
        this.loadedModels.push(model);
        return model;
    }
}
