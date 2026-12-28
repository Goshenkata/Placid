import { env } from "@huggingface/transformers";

/** Points ONNX Runtime at our bundled GPU or CPU build instead of its CDN (which extensions block). */
export function configureOnnxRuntime(useGpu: boolean): void {
    const wasmSettings = env.backends.onnx.wasm;
    if (!wasmSettings) return; // only to satisfy the types

    // GPU uses the asyncify build; CPU needs the plain build because asyncify can't run q4 embeddings on the CPU.
    const runtime = useGpu ? "ort-wasm-simd-threaded.asyncify" : "ort-wasm-simd-threaded";
    // The bundle step copies both builds to dist/ort/.
    const extensionFolder = globalThis.chrome?.runtime?.getURL?.("dist/ort/");
    const folder = extensionFolder ?? "/dist/ort/"; // the second is for pages outside an extension
    wasmSettings.wasmPaths = {
        mjs: `${folder}${runtime}.mjs`,
        wasm: `${folder}${runtime}.wasm`,
    };
    // With its cache on, transformers.js loads the .mjs from a blob: URL, which extensions block.
    env.useWasmCache = false;
}
