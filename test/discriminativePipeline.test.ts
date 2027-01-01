import { test } from "node:test";
import assert from "node:assert/strict";
import { DiscriminativePipeline } from "../src/pipeline/discriminatitivePipeline.ts";
import { DEFAULT_SETTINGS, type FilterRule, type FilterSensitivity, type PlacidSettings } from "../src/shared/protocol.ts";

function rule(topic: string, enabled = true): FilterRule {
    return { id: topic, label: topic, topic, enabled };
}

function settingsWith(rules: FilterRule[], sensitivity: FilterSensitivity = "balanced"): PlacidSettings {
    return { ...DEFAULT_SETTINGS, rules, sensitivity };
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

test("asks the model a single question per topic and ignores blank rules", async () => {
    const model = fakeModel({});
    const rules = [rule("  "), rule("?"), rule(" wars "), rule("sports?"), rule("Is this text about music?")];
    await new DiscriminativePipeline(model, settingsWith(rules)).shouldHide("text");
    assert.deepEqual(model.askedQuestions, [
        "Is this text about wars?",
        "Is this text about sports?",
        "Is this text about music?",
    ]);
});

test("hides a text when any rule scores high", async () => {
    const model = fakeModel({ "Is this text about sports?": 0.1, "Is this text about politics?": 0.95 });
    const pipeline = new DiscriminativePipeline(model, settingsWith([rule("sports"), rule("politics")]));
    assert.equal(await pipeline.shouldHide("text"), true);
});

test("keeps a text when every rule scores low", async () => {
    const model = fakeModel({ "Is this text about sports?": 0.1, "Is this text about politics?": 0.2 });
    const pipeline = new DiscriminativePipeline(model, settingsWith([rule("sports"), rule("politics")]));
    assert.equal(await pipeline.shouldHide("text"), false);
});

test("hides more texts the more sensitive the user's setting is", async () => {
    const countHidden = async (sensitivity: FilterSensitivity) => {
        const model = { score: async (text: string) => [Number(text)] }; // each text is its own score
        const pipeline = new DiscriminativePipeline(model, settingsWith([rule("sports")], sensitivity));
        const verdicts = await Promise.all(["0.4", "0.6", "0.8", "0.95"].map((text) => pipeline.shouldHide(text)));
        return verdicts.filter(Boolean).length;
    };
    assert.equal(await countHidden("hide-more"), 3);
    assert.equal(await countHidden("balanced"), 2);
    assert.equal(await countHidden("hide-less"), 1);
});

test("skips disabled rules and asks the others together", async () => {
    const model = fakeModel({ "Is this text about first?": 1 });
    const pipeline = new DiscriminativePipeline(model, settingsWith([rule("off", false), rule("first"), rule("second")]));
    assert.equal(await pipeline.shouldHide("text"), true);
    assert.deepEqual(model.askedQuestions, ["Is this text about first?", "Is this text about second?"]);
});
