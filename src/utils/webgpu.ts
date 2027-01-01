/** True when WebGPU can use a real GPU. A software fallback (like Chromium's SwiftShader) counts as none: it's slower than the CPU backend. */
export async function hasGpuAdapter(): Promise<boolean> {
    const adapter = await requestAdapter();
    return adapter != null && !adapter.info.isFallbackAdapter;
}

/** True when the GPU can calculate with 16-bit numbers. Most recent GPUs can, older ones often can't. */
export async function gpuSupports16BitFloats(): Promise<boolean> {
    const adapter = await requestAdapter();
    return adapter?.features.has("shader-f16") ?? false;
}

/** Asks twice: the first request right after the browser starts can come back empty. */
async function requestAdapter(): Promise<GPUAdapter | null> {
    const gpu = globalThis.navigator?.gpu;
    return (await gpu?.requestAdapter()) ?? (await gpu?.requestAdapter()) ?? null;
}
