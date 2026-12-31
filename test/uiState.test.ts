import { test } from "node:test";
import assert from "node:assert/strict";
import { requestModelLoad } from "../src/resources/ui/uiState.ts";
import { isFilteringOn, loadSettings, SETTINGS_STORAGE_KEY } from "../src/shared/protocol.ts";

test("shows an error when the background doesn't answer", async (t) => {
    const sendMessage = () => Promise.reject(new Error("no receiver"));
    Object.assign(globalThis, { chrome: { runtime: { sendMessage } } });
    t.after(() => Reflect.deleteProperty(globalThis, "chrome"));

    assert.equal((await requestModelLoad()).state, "error");
});

test("reads saved questions as topics and ignores the old placeholder", async (t) => {
    const rules = ["Is this text about wars?", "sports", "Does this text discuss a topic I want to hide?"]
        .map((question, index) => ({ id: String(index), label: "Custom Filter", enabled: true, question }));
    const get = async () => ({ [SETTINGS_STORAGE_KEY]: { rules } });
    Object.assign(globalThis, { chrome: { storage: { local: { get } } } });
    t.after(() => Reflect.deleteProperty(globalThis, "chrome"));

    const settings = await loadSettings();
    assert.deepEqual(settings.rules.map((rule) => rule.topic), ["wars", "sports", ""]);
    assert.equal(isFilteringOn({ ...settings, rules: settings.rules.slice(2) }, "example.org"), false);
});
