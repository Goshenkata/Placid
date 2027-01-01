import { env } from "@huggingface/transformers";

const WAKE_UP_INTERVAL_MS = 4;

/** Firefox checks only every 100 ms if the GPU is done, unless new work arrives. So we send empty work while we wait. */
export async function withoutFirefoxGpuWait<T>(runOnGpu: () => Promise<T>): Promise<T> {
    if (!globalThis.navigator?.userAgent.includes("Firefox/")) return runOnGpu();

    const gpu = await env.backends.onnx.webgpu?.device; // the one ONNX Runtime uses
    const wakeUp = setInterval(() => gpu?.queue.submit([]), WAKE_UP_INTERVAL_MS);
    try {
        return await runOnGpu();
    } finally {
        clearInterval(wakeUp);
    }
}
