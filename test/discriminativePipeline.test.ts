import { test } from "node:test";
import assert from "node:assert/strict";
import { DiscriminativePipeline } from "../src/pipeline/discriminatitivePipeline.ts";
import type { FilterRule } from "../src/shared/protocol.ts";

function rule(question: string, enabled = true): FilterRule {
    return { id: question, label: question, question, enabled };
}

/** A model that gives each question a fixed score and remembers what it was asked. */
function fakeModel(scores: Record<string, number>) {
    const askedQuestions: string[] = [];
    return {
        askedQuestions,
        score: async (_text: string, question: string) => {
            askedQuestions.push(question);
            return scores[question];
        },
    };
}

test("hides a text when any rule reaches the threshold", async () => {
    const model = fakeModel({ sports: 0.1, politics: 0.75 });
    const pipeline = new DiscriminativePipeline(model, [rule("sports"), rule("politics")], 0.75);
    assert.equal(await pipeline.shouldHide("text"), true);
});

test("keeps a text when every rule is below the threshold", async () => {
    const model = fakeModel({ sports: 0.1, politics: 0.74 });
    const pipeline = new DiscriminativePipeline(model, [rule("sports"), rule("politics")], 0.75);
    assert.equal(await pipeline.shouldHide("text"), false);
});

test("skips disabled rules and stops at the first match", async () => {
    const model = fakeModel({ off: 1, first: 1, second: 1 });
    const pipeline = new DiscriminativePipeline(model, [rule("off", false), rule("first"), rule("second")], 0.75);
    assert.equal(await pipeline.shouldHide("text"), true);
    assert.deepEqual(model.askedQuestions, ["first"]);
});

test("hides a long text when only its last piece matches", async () => {
    const askedTexts: string[] = [];
    const model = {
        score: async (text: string) => {
            askedTexts.push(text);
            return text.includes("bad") ? 1 : 0;
        },
    };
    const pipeline = new DiscriminativePipeline(model, [rule("sports")], 0.75);
    const longGoodText = "This sentence is good. ".repeat(40);

    assert.equal(await pipeline.shouldHide(longGoodText), false);
    askedTexts.length = 0;
    assert.equal(await pipeline.shouldHide(longGoodText + "This one is bad."), true);
    assert.equal(askedTexts.length, 2);
});

test("skips a rule the model can't handle, and still asks the others", async (t) => {
    t.mock.method(console, "warn", () => {});
    const model = {
        score: async (_text: string, question: string) => {
            if (question === "too long") throw new Error("Rule is 120 tokens");
            return question === "sports" ? 1 : 0;
        },
    };
    const matching = new DiscriminativePipeline(model, [rule("too long"), rule("sports")], 0.75);
    assert.equal(await matching.shouldHide("text"), true);

    const notMatching = new DiscriminativePipeline(model, [rule("too long"), rule("politics")], 0.75);
    assert.equal(await notMatching.shouldHide("text"), false);
});
