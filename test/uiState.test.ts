import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { onModelStatusUpdated, requestModelLoad } from "../src/resources/ui/uiState.ts";
import { SETTINGS_STORAGE_KEY, type ModelQuantization, type ModelStatusSnapshot, type RuntimeRequest } from "../src/shared/protocol.ts";

/** A browser where the user selected q8, while q4 is still loading. */
function openUi(t: TestContext) {
    const listeners: ((message: RuntimeRequest) => void)[] = [];
    const answers: Record<string, ModelStatusSnapshot> = {
        "placid:load-model": statusOf("q4"),
        "placid:get-status": statusOf("q8"),
    };
    const fakeChrome = {
        storage: { local: { get: async () => ({ [SETTINGS_STORAGE_KEY]: { dtype: "q8" } }) } },
        runtime: {
            sendMessage: async ({ type }: RuntimeRequest) => ({ ok: true, status: answers[type] }),
            onMessage: { addListener: (listener: (message: RuntimeRequest) => void) => listeners.push(listener) },
        },
    };
    Object.assign(globalThis, { chrome: fakeChrome });
    t.after(() => Reflect.deleteProperty(globalThis, "chrome"));
    return { receive: (message: RuntimeRequest) => listeners.forEach((listener) => listener(message)) };
}

function statusOf(dtype: ModelQuantization): ModelStatusSnapshot {
    return { state: "ready", progress: 100, backend: "webgpu", dtype };
}

test("shows only updates about the selected model size", async (t) => {
    const ui = openUi(t);
    const shown: ModelQuantization[] = [];
    onModelStatusUpdated((status) => shown.push(status.dtype));

    ui.receive({ type: "placid:status-update", status: statusOf("q4") });
    ui.receive({ type: "placid:status-update", status: statusOf("q8") });
    await new Promise((resolve) => setTimeout(resolve));
    assert.deepEqual(shown, ["q8"]);
});

test("after a load, shows the size that is selected by then", async (t) => {
    openUi(t);
    assert.equal((await requestModelLoad()).dtype, "q8");
});

test("shows an error when the background doesn't answer", async (t) => {
    openUi(t);
    chrome.runtime.sendMessage = () => Promise.reject(new Error("no receiver"));
    const status = await requestModelLoad();
    assert.equal(status.state, "error");
    assert.equal(status.dtype, "q8");
});
