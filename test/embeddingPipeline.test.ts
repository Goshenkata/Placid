import { test } from "node:test";
import assert from "node:assert/strict";
import type { ScoringSession } from "../src/models/modelTypes.ts";
import { EmbeddingPipeline } from "../src/pipeline/embeddingPipeline.ts";
import { DEFAULT_SETTINGS, type FilterRule, type FilterSensitivity, type PlacidSettings } from "../src/shared/protocol.ts";

const BASELINE = "A text about something";

function rule(topic: string, enabled = true): FilterRule {
    return { id: topic, label: topic, topic, enabled };
}

function settingsWith(rules: FilterRule[], sensitivity: FilterSensitivity = "balanced"): PlacidSettings {
    return { ...DEFAULT_SETTINGS, rules, sensitivity };
}

/** A model whose score for each topic comes from `scoreTopic`. */
function modelScoring(scoreTopic: (topic: string) => number): ScoringSession {
    return { score: async (_text, topics) => topics.map(scoreTopic) };
}

/** A model that gives each topic a fixed similarity (the baseline 0.6) and remembers which topics it was asked about. */
function fakeModel(similarities: Record<string, number>) {
    const askedTopics: string[] = [];
    const model = modelScoring((topic) => {
        if (topic === BASELINE) return 0.6;
        askedTopics.push(topic);
        return similarities[topic];
    });
    return { ...model, askedTopics };
}

test("compares the text with a description of each topic and ignores blank rules", async () => {
    const model = fakeModel({});
    const rules = [rule("  "), rule("?"), rule(" wars "), rule("sports?"), rule("Is this text about music?")];
    await new EmbeddingPipeline(model, settingsWith(rules)).shouldHide("text");
    assert.deepEqual(model.askedTopics, ["A text about wars", "A text about sports", "A text about music"]);
});

test("hides a text when any topic clearly beats the baseline", async () => {
    const model = fakeModel({ "A text about sports": 0.5, "A text about politics": 0.65 });
    const pipeline = new EmbeddingPipeline(model, settingsWith([rule("sports"), rule("politics")]));
    assert.equal(await pipeline.shouldHide("text"), true);
});

test("keeps a text that is no closer to the topic than to the baseline", async () => {
    const pipeline = new EmbeddingPipeline(fakeModel({ "A text about sports": 0.59 }), settingsWith([rule("sports")], "hide-more"));
    assert.equal(await pipeline.shouldHide("Read more"), false);
});

test("each step of the user's sensitivity asks for a closer topic", async () => {
    const steps: FilterSensitivity[] = ["hide-more", "balanced", "hide-less"];
    const hiddenSteps = async (similarity: number) => {
        const model = fakeModel({ "A text about sports": similarity });
        const hides = steps.map((step) => new EmbeddingPipeline(model, settingsWith([rule("sports")], step)).shouldHide("text"));
        return (await Promise.all(hides)).filter(Boolean).length;
    };
    assert.deepEqual(await Promise.all([0.59, 0.61, 0.62, 0.64].map(hiddenSteps)), [0, 1, 2, 3]);
});

test("skips disabled rules and stops at the first match", async () => {
    const model = fakeModel({ "A text about first": 0.7 });
    const pipeline = new EmbeddingPipeline(model, settingsWith([rule("off", false), rule("first"), rule("second")]));
    assert.equal(await pipeline.shouldHide("text"), true);
    assert.deepEqual(model.askedTopics, ["A text about first"]);
});

test("skips a rule the model can't handle, and still asks the others", async (t) => {
    t.mock.method(console, "warn", () => {});
    const model = modelScoring((topic) => {
        if (topic === "A text about too long") throw new Error("Rule is 3000 tokens");
        return topic === "A text about sports" ? 0.7 : 0.6;
    });
    const matching = new EmbeddingPipeline(model, settingsWith([rule("too long"), rule("sports")]));
    assert.equal(await matching.shouldHide("text"), true);

    const notMatching = new EmbeddingPipeline(model, settingsWith([rule("too long"), rule("politics")]));
    assert.equal(await notMatching.shouldHide("text"), false);
});
