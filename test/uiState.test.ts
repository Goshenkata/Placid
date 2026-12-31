import { test } from "node:test";
import assert from "node:assert/strict";
import { requestModelLoad } from "../src/resources/ui/uiState.ts";

test("shows an error when the background doesn't answer", async (t) => {
    const sendMessage = () => Promise.reject(new Error("no receiver"));
    Object.assign(globalThis, { chrome: { runtime: { sendMessage } } });
    t.after(() => Reflect.deleteProperty(globalThis, "chrome"));

    assert.equal((await requestModelLoad()).state, "error");
});
