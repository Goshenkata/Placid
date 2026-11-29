import { env } from "@huggingface/transformers";

/** Switches ONNX Runtime to its CPU-only build: the default build can't look up q4 word vectors on the CPU. */
export function useCpuRuntime(): void {
    const wasm = env.backends.onnx.wasm;
    if (!wasm) return; // not in a browser
    // The bundle step copies these files to dist/ort/.
    const folder = globalThis.chrome?.runtime?.getURL("dist/ort/") ?? "/dist/ort/";
    wasm.wasmPaths = { mjs: folder + "ort-wasm-simd-threaded.mjs", wasm: folder + "ort-wasm-simd-threaded.wasm" };
    env.useWasmCache = false;
}
