import { test } from "node:test";
import assert from "node:assert/strict";
import { DiscriminativePipeline } from "../src/pipeline/discriminatitivePipeline.ts";
import type { FilterRule } from "../src/shared/protocol.ts";

function rule(topic: string, enabled = true): FilterRule {
    return { id: topic, label: topic, topic, enabled };
}

/** A model that gives each question a fixed score and remembers what it was asked. */
function fakeModel(scores: Record<string, number>) {
    const askedQuestions: string[] = [];
    return {
        askedQuestions,
        score: async (_text: string, questions: string[]) => {
            askedQuestions.push(...questions);
            return questions.map((question) => scores[question]);
        },
    };
}

test("asks D1 a single question per topic and ignores blank rules", async () => {
    const model = fakeModel({});
    const rules = [rule("  "), rule("?"), rule(" wars "), rule("sports?"), rule("Is this text about music?")];
    await new DiscriminativePipeline(model, rules, 0.75).shouldHide("text");
    assert.deepEqual(model.askedQuestions, [
        "Is this text about wars?",
        "Is this text about sports?",
        "Is this text about music?",
    ]);
});

test("hides a text when any rule reaches the threshold", async () => {
    const model = fakeModel({ "Is this text about sports?": 0.1, "Is this text about politics?": 0.75 });
    const pipeline = new DiscriminativePipeline(model, [rule("sports"), rule("politics")], 0.75);
    assert.equal(await pipeline.shouldHide("text"), true);
});

test("keeps a text when every rule is below the threshold", async () => {
    const model = fakeModel({ "Is this text about sports?": 0.1, "Is this text about politics?": 0.74 });
    const pipeline = new DiscriminativePipeline(model, [rule("sports"), rule("politics")], 0.75);
    assert.equal(await pipeline.shouldHide("text"), false);
});

test("skips disabled rules and asks the others together", async () => {
    const model = fakeModel({ "Is this text about first?": 1 });
    const pipeline = new DiscriminativePipeline(model, [rule("off", false), rule("first"), rule("second")], 0.75);
    assert.equal(await pipeline.shouldHide("text"), true);
    assert.deepEqual(model.askedQuestions, ["Is this text about first?", "Is this text about second?"]);
});

test("skips a rule the model can't handle, and still asks the others", async (t) => {
    t.mock.method(console, "warn", () => {});
    const model = {
        score: async (_text: string, questions: string[]) => {
            if (questions.includes("Is this text about too long?")) throw new Error("Rule is 120 tokens");
            return questions.map((question) => (question === "Is this text about sports?" ? 1 : 0));
        },
    };
    const matching = new DiscriminativePipeline(model, [rule("too long"), rule("sports")], 0.75);
    assert.equal(await matching.shouldHide("text"), true);

    const notMatching = new DiscriminativePipeline(model, [rule("too long"), rule("politics")], 0.75);
    assert.equal(await notMatching.shouldHide("text"), false);
});
