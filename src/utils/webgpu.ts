/** True when WebGPU can use a real GPU. A software fallback (like Chromium's SwiftShader) counts as none: it's slower than the CPU backend. */
export async function hasGpuAdapter(): Promise<boolean> {
    const gpu = globalThis.navigator?.gpu;
    // Asked twice: the first request right after the browser starts can come back empty.
    const adapter = (await gpu?.requestAdapter()) ?? (await gpu?.requestAdapter());
    return adapter != null && !adapter.info.isFallbackAdapter;
}
