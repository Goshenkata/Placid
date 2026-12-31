import { isModelRequest, loadSettings, type ForwardedRequest, type ModelRequest } from "../shared/protocol.ts";

// Chrome stops this script when idle, which would unload the model. So the model lives in a hidden "offscreen" page.
const OFFSCREEN_PAGE = "src/background/offscreen.html";

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (!isModelRequest(message)) return false;
    void forwardToOffscreenPage(message).then(sendResponse);
    return true; // the answer comes later
});

async function forwardToOffscreenPage(request: ModelRequest): Promise<unknown> {
    await openOffscreenPage();
    const settings = await loadSettings(); // offscreen pages can't read the storage themselves
    return chrome.runtime.sendMessage({ type: "placid:forwarded", request, settings } satisfies ForwardedRequest);
}

let opening: Promise<void> | null = null; // shared, because Chrome allows only one offscreen page

function openOffscreenPage(): Promise<void> {
    opening ??= createOffscreenPageIfMissing().finally(() => (opening = null));
    return opening;
}

async function createOffscreenPageIfMissing(): Promise<void> {
    const openPages = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
    if (openPages.length > 0) return;
    await chrome.offscreen.createDocument({
        url: OFFSCREEN_PAGE,
        reasons: ["WORKERS"],
        justification: "Runs the local AI model that filters pages.",
    });
}
