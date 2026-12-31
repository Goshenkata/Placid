import type { BackendKind } from "../shared/protocol.ts";

/** Where models run on this computer. */
export async function detectBackend(): Promise<BackendKind> {
    try {
        return (await hasGpuAdapter()) ? "webgpu" : "wasm";
    } catch {
        return "wasm";
    }
}

/** True when WebGPU can use a real GPU. A software fallback (like Chromium's SwiftShader) counts as none: it's slower than the CPU backend. */
export async function hasGpuAdapter(): Promise<boolean> {
    const gpu = globalThis.navigator?.gpu;
    // Asked twice: the first request right after the browser starts can come back empty.
    let adapter = await gpu?.requestAdapter();
    if (!adapter) adapter = await gpu?.requestAdapter();
    return adapter != null && !adapter.info.isFallbackAdapter;
}
