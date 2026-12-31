import type { ForwardedRequest, RuntimeRequest } from "../shared/protocol.ts";
import { createD1Models } from "./d1Models.ts";
import { ModelRequestHandler } from "./modelRequestHandler.ts";

// Chrome only: answers the requests that chrome.ts forwards.
const handler = new ModelRequestHandler(createD1Models());

chrome.runtime.onMessage.addListener((message: RuntimeRequest | ForwardedRequest, _sender, sendResponse) => {
    if (message.type !== "placid:forwarded") return false;
    void handler.answer(message.request, message.settings).then(sendResponse);
    return true; // the answer comes later
});
