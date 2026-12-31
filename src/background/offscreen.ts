import type { ForwardedRequest, RuntimeRequest } from "../shared/protocol.ts";
import type { WorkerReply, WorkerRequest } from "./modelWorker.ts";

// Chrome can share this page's main thread with the popup. Keep inference off it.
let worker: Worker | undefined;
let nextId = 0;
const pending = new Map<number, (response: unknown) => void>();

function startWorker() {
    const model = new Worker(chrome.runtime.getURL("dist/modelWorker.js"));
    model.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
        if ("status" in data) {
            const update: RuntimeRequest = { type: "placid:status-update", status: data.status };
            void chrome.runtime.sendMessage(update).catch(() => {}); // No UI open.
            return;
        }
        pending.get(data.id)?.(data.response);
        pending.delete(data.id);
    };
    model.onerror = () => {
        model.terminate();
        worker = undefined;
        for (const respond of pending.values()) respond({ ok: false, error: "Could not run the filter." });
        pending.clear();
    };
    return model;
}

chrome.runtime.onMessage.addListener((message: RuntimeRequest | ForwardedRequest, _sender, sendResponse) => {
    if (message.type !== "placid:forwarded") return false;
    worker ??= startWorker();
    const id = nextId++;
    pending.set(id, sendResponse);
    worker.postMessage({ ...message, id } satisfies WorkerRequest);
    return true;
});
