import { test } from "node:test";
import assert from "node:assert/strict";
import { ModelRequestHandler } from "../src/background/modelRequestHandler.ts";
import { ReportedModel } from "../src/background/reportedModel.ts";
import type { Model, ModelState, ScoringSession } from "../src/models/modelTypes.ts";
import { DEFAULT_SETTINGS, isFilteringOn, isModelRequest, type ModelStatusSnapshot } from "../src/shared/protocol.ts";

const SPORTS_RULE = { id: "1", label: "Sports", question: "sports?", enabled: true };
const SETTINGS = { ...DEFAULT_SETTINGS, rules: [SPORTS_RULE] };

/** Finds only "football" bad; its first `failures` loads fail. */
function fakeModel(failures = 0) {
    let state: ModelState = "not-downloaded";
    const model = {
        loads: 0,
        get state() {
            return state;
        },
        checkState: async () => state,
        load: async (onProgress?: (percent: number) => void): Promise<ScoringSession> => {
            model.loads++;
            state = "downloading";
            for (const percent of [10.1, 10.9, 100]) onProgress?.(percent);
            await Promise.resolve();
            state = model.loads <= failures ? "error" : "ready";
            if (state === "error") throw new Error("offline");
            return { score: async (text) => (text === "football" ? 1 : 0) };
        },
    };
    return model satisfies Model<ScoringSession>;
}

function handlerFor(q4 = fakeModel(), q8 = fakeModel()) {
    const reports: ModelStatusSnapshot[] = [];
    const report = (status: ModelStatusSnapshot) => reports.push(status);
    const handler = new ModelRequestHandler({
        q4: new ReportedModel(q4, "q4", report),
        q8: new ReportedModel(q8, "q8", report),
    });
    return { handler, reports };
}

test("judges texts with the saved rules, loading the model only once", async () => {
    const model = fakeModel();
    const { handler } = handlerFor(model);
    const ask = (text: string) => handler.answer({ type: "placid:should-hide", text }, SETTINGS);

    assert.deepEqual(await Promise.all([ask("football"), ask("weather")]), [
        { ok: true, hide: true },
        { ok: true, hide: false },
    ]);
    assert.equal(model.loads, 1);
});

test("uses the model size from the settings", async () => {
    const [q4, q8] = [fakeModel(), fakeModel()];
    const { handler } = handlerFor(q4, q8);
    await handler.answer({ type: "placid:load-model" }, { ...SETTINGS, dtype: "q8" });
    assert.deepEqual([q4.loads, q8.loads], [0, 1]);
});

test("asking for the status doesn't load the model", async () => {
    const model = fakeModel();
    const { handler } = handlerFor(model);
    const response = await handler.answer({ type: "placid:get-status" }, SETTINGS);
    assert.ok(response.ok && "status" in response);
    assert.equal(response.status.state, "not-downloaded");
    assert.equal(model.loads, 0);
});

test("reports each percent once, and ends with ready", async () => {
    const { handler, reports } = handlerFor();
    await handler.answer({ type: "placid:load-model" }, SETTINGS);
    assert.equal(reports.length, 3); // 10%, 100%, ready
    assert.equal(reports.at(-1)?.state, "ready");
});

test("after a failed load, only the load button tries again", async () => {
    const model = fakeModel(1);
    const { handler } = handlerFor(model);
    const ask = () => handler.answer({ type: "placid:should-hide", text: "football" }, SETTINGS);

    assert.deepEqual(await ask(), { ok: false, error: "offline" });
    assert.deepEqual(await ask(), { ok: false, error: "offline" });
    assert.equal(model.loads, 1);

    await handler.answer({ type: "placid:load-model" }, SETTINGS);
    assert.deepEqual(await ask(), { ok: true, hide: true });
    assert.equal(model.loads, 2);
});

test("answers with the error when loading fails, and tries again next time", async () => {
    const { handler, reports } = handlerFor(fakeModel(1));
    assert.deepEqual(await handler.answer({ type: "placid:load-model" }, SETTINGS), { ok: false, error: "offline" });
    assert.equal(reports.at(-1)?.error, "offline");

    const secondTry = await handler.answer({ type: "placid:load-model" }, SETTINGS);
    assert.ok(secondTry.ok && "status" in secondTry);
    assert.equal(secondTry.status.state, "ready");
    assert.equal(secondTry.status.error, undefined);
});

test("only model requests go to the model", () => {
    assert.equal(isModelRequest({ type: "placid:get-status" }), true);
    assert.equal(isModelRequest({ type: "placid:status-update" }), false);
});

test("filters only when Placid is on, a rule is active and the site isn't paused", () => {
    assert.equal(isFilteringOn(SETTINGS, "example.com"), true);
    assert.equal(isFilteringOn({ ...SETTINGS, enabled: false }, "example.com"), false);
    assert.equal(isFilteringOn({ ...SETTINGS, pausedDomains: ["example.com"] }, "example.com"), false);
    assert.equal(isFilteringOn({ ...SETTINGS, rules: [{ ...SPORTS_RULE, enabled: false }] }, "example.com"), false);
});
