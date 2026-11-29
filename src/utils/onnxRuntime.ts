import { env } from "@huggingface/transformers";

/** Switches ONNX Runtime to its CPU-only build, because the default build can't run q4 embeddings on the CPU. */
export function useCpuRuntime(): void {
    const wasmSettings = env.backends.onnx.wasm;
    if (!wasmSettings) return; // only to satisfy the types

    // The bundle step copies the runtime files to dist/ort/.
    const extensionFolder = globalThis.chrome?.runtime?.getURL("dist/ort/");
    const folder = extensionFolder ?? "/dist/ort/"; // the second is for pages outside an extension
    wasmSettings.wasmPaths = {
        mjs: folder + "ort-wasm-simd-threaded.mjs",
        wasm: folder + "ort-wasm-simd-threaded.wasm",
    };
    // With its cache on, transformers.js loads the .mjs from a blob: URL, which extensions block.
    env.useWasmCache = false;
}
