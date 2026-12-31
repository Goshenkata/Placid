import { isModelRequest, type ErrorResponse, type ModelRequest } from "../shared/protocol.ts";
import { errorMessage } from "../utils/errorMessage.ts";

/** Answers model requests from web pages and the UI. Failures are sent back too, or the sender would wait forever. */
export function onModelRequest(answer: (request: ModelRequest) => Promise<unknown>): void {
    chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
        if (!isModelRequest(message)) return false;
        void answer(message).catch(toErrorResponse).then(sendResponse);
        return true; // the answer comes later
    });
}

function toErrorResponse(error: unknown): ErrorResponse {
    return { ok: false, error: errorMessage(error) };
}
