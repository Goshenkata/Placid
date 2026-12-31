import { loadSettings, type ModelRequest } from "../shared/protocol.ts";
import { createD1Models } from "./d1Models.ts";
import { ModelRequestHandler } from "./modelRequestHandler.ts";
import { onModelRequest } from "./modelRequests.ts";

/** Firefox stops the background after 30 idle seconds, even in the middle of a model download. */
const KEEP_AWAKE_INTERVAL_MS = 20_000;

// Firefox's background is a normal page, so it can run the model itself.
const handler = new ModelRequestHandler(createD1Models());

onModelRequest(answerWhileAwake);

async function answerWhileAwake(request: ModelRequest): Promise<unknown> {
    // Any call to the browser counts as activity.
    const keepAwake = setInterval(() => void chrome.runtime.getPlatformInfo(), KEEP_AWAKE_INTERVAL_MS);
    try {
        return await handler.answer(request, await loadSettings());
    } finally {
        clearInterval(keepAwake);
    }
}
