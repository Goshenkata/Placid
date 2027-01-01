import { test } from "node:test";
import assert from "node:assert/strict";
import { CallBatcher } from "../src/models/callBatcher.ts";

test("answers the calls that waited for the model together, up to the limit", async () => {
    const runs: number[][] = [];
    const batcher = new CallBatcher(async (inputs: number[]) => {
        runs.push(inputs);
        return inputs.map((input) => input * 10);
    }, 3);
    const answers = await Promise.all([1, 2, 3, 4, 5].map((input) => batcher.call(input)));
    assert.deepEqual(answers, [10, 20, 30, 40, 50]);
    assert.deepEqual(runs, [[1], [2, 3, 4], [5]]);
});

test("a failed run fails only its own calls, and later calls still work", async () => {
    const batcher = new CallBatcher(async (inputs: string[]) => {
        if (inputs.includes("bad")) throw new Error("GPU lost");
        return inputs;
    }, 1);
    const results = await Promise.allSettled(["bad", "good"].map((input) => batcher.call(input)));
    assert.deepEqual(results.map(({ status }) => status), ["rejected", "fulfilled"]);
    assert.equal(await batcher.call("later"), "later");
});
