import { test } from "node:test";
import assert from "node:assert/strict";
import { onModelRequest } from "../src/background/modelRequests.ts";

type Listener = (message: unknown, sender: unknown, sendResponse: (response: unknown) => void) => boolean;

/** Registers the answer function and returns the listener the browser would call. */
function listenerFor(answer: () => Promise<unknown>): Listener {
    const listeners: Listener[] = [];
    Object.assign(globalThis, { chrome: { runtime: { onMessage: { addListener: (added: Listener) => listeners.push(added) } } } });
    onModelRequest(answer);
    Reflect.deleteProperty(globalThis, "chrome");
    return listeners[0];
}

test("sends the error back when answering fails", async () => {
    const listener = listenerFor(async () => {
        throw new Error("no offscreen page");
    });
    const response = await new Promise((resolve) => listener({ type: "placid:should-hide", text: "hi" }, null, resolve));
    assert.deepEqual(response, { ok: false, error: "no offscreen page" });
});

test("leaves other messages alone", () => {
    const listener = listenerFor(() => assert.fail("should not answer"));
    assert.equal(listener({ type: "placid:status-update" }, null, () => assert.fail("should not respond")), false);
});
