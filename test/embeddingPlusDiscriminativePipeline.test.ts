import { test } from "node:test";
import assert from "node:assert/strict";
import type { ScoringSession } from "../src/models/modelTypes.ts";
import { EmbeddingPlusDiscriminativePipeline } from "../src/pipeline/embeddingPlusDiscriminativePipeline.ts";
import { DEFAULT_SETTINGS, type FilterRule, type FilterSensitivity, type PlacidSettings } from "../src/shared/protocol.ts";

const BASELINE = "A text about something";
const SURELY_NOT = 0.5; // similarities; the baseline is 0.6
const UNSURE = 0.6;
const SURELY = 0.7;

function rule(topic: string, enabled = true): FilterRule {
    return { id: topic, label: topic, topic, enabled };
}

function settingsWith(rules: FilterRule[], sensitivity: FilterSensitivity = "balanced"): PlacidSettings {
    return { ...DEFAULT_SETTINGS, rules, sensitivity };
}

/** An embedding model that gives each topic a fixed similarity. */
function fakeEmbeddingModel(similarities: Record<string, number>): ScoringSession {
    const similarityOf = (description: string) => similarities[description.replace("A text about ", "")];
    return { score: async (_text, descriptions) => descriptions.map((d) => (d === BASELINE ? 0.6 : similarityOf(d))) };
}

/** A decision model that gives every question the same score and remembers what it was asked. */
function fakeDecisionModel(score: number) {
    const askedQuestions: string[] = [];
    return {
        askedQuestions,
        score: async (_text: string, questions: string[]) => {
            askedQuestions.push(...questions);
            return questions.map(() => score);
        },
    };
}

test("keeps a text that surely fits no topic, without the decision model", async () => {
    const decisionModel = fakeDecisionModel(1);
    const embeddingModel = fakeEmbeddingModel({ sports: SURELY_NOT, politics: SURELY_NOT });
    const pipeline = new EmbeddingPlusDiscriminativePipeline(embeddingModel, decisionModel, settingsWith([rule("sports"), rule("politics")]));
    assert.equal(await pipeline.shouldHide("text"), false);
    assert.deepEqual(decisionModel.askedQuestions, []);
});

test("hides a text that surely fits one topic, without the decision model", async () => {
    const decisionModel = fakeDecisionModel(0);
    const embeddingModel = fakeEmbeddingModel({ sports: UNSURE, politics: SURELY });
    const pipeline = new EmbeddingPlusDiscriminativePipeline(embeddingModel, decisionModel, settingsWith([rule("sports"), rule("politics")]));
    assert.equal(await pipeline.shouldHide("text"), true);
    assert.deepEqual(decisionModel.askedQuestions, []);
});

test("asks the decision model only about the unsure topics", async () => {
    const decisionModel = fakeDecisionModel(0.95);
    const embeddingModel = fakeEmbeddingModel({ sports: SURELY_NOT, politics: UNSURE, war: UNSURE });
    const rules = [rule("sports"), rule("politics"), rule("war"), rule("music", false)];
    const pipeline = new EmbeddingPlusDiscriminativePipeline(embeddingModel, decisionModel, settingsWith(rules));
    assert.equal(await pipeline.shouldHide("text"), true);
    assert.deepEqual(decisionModel.askedQuestions, ["Is this text about politics?", "Is this text about war?"]);
});

test("the user's sensitivity decides the unsure cases", async () => {
    const hides = (sensitivity: FilterSensitivity) =>
        new EmbeddingPlusDiscriminativePipeline(
            fakeEmbeddingModel({ sports: UNSURE }),
            fakeDecisionModel(0.8),
            settingsWith([rule("sports")], sensitivity),
        ).shouldHide("text");
    assert.equal(await hides("hide-more"), true);
    assert.equal(await hides("balanced"), true);
    assert.equal(await hides("hide-less"), false);
});
