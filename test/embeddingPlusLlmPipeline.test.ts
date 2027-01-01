import { test } from "node:test";
import assert from "node:assert/strict";
import { LlmClassifier } from "../src/classification/llmClassifier.ts";
import { EmbeddingPlusLlmPipeline } from "../src/pipeline/embeddingPlusLlmPipeline.ts";
import type { FilterRule } from "../src/shared/protocol.ts";

function rule(topic: string, enabled = true): FilterRule {
    return { id: topic, label: topic, topic, enabled };
}

/** An embedding model that gives each topic a fixed similarity and remembers what it was asked. */
function fakeEmbedding(similarities: Record<string, number>) {
    const askedTopics: string[] = [];
    return {
        askedTopics,
        score: async (_text: string, topic: string) => {
            askedTopics.push(topic);
            return similarities[topic];
        },
    };
}

/** The real classifier around an LLM that matches only these filters, and remembers what it was asked. */
function fakeLlm(...matchingFilters: string[]) {
    const asked: { filter: string; article: string }[] = [];
    const classifier = new LlmClassifier({
        complete: async (messages) => {
            const request = JSON.parse(messages[1].content) as { filter: string; article: string };
            asked.push(request);
            return JSON.stringify({ shouldHide: matchingFilters.includes(request.filter) });
        },
        dispose: async () => {},
    });
    return { asked, classifier };
}

test("asks the LLM only about topics similar enough to the text", async () => {
    const embedding = fakeEmbedding({ sports: 0.39, politics: 0.4 });
    const llm = fakeLlm("Hide articles about sports", "Hide articles about politics");
    const pipeline = new EmbeddingPlusLlmPipeline(embedding, llm.classifier, [rule("sports"), rule("politics")], 0.4);
    assert.equal(await pipeline.shouldHide("election night"), true);
    assert.deepEqual(llm.asked, [{ filter: "Hide articles about politics", article: "election night" }]);
});

test("keeps a similar text when the LLM says it doesn't match, and still checks the other rules", async () => {
    const embedding = fakeEmbedding({ sports: 0.9, politics: 0.9 });
    const rules = [rule("sports"), rule("politics")];
    const rejecting = new EmbeddingPlusLlmPipeline(embedding, fakeLlm().classifier, rules, 0.4);
    assert.equal(await rejecting.shouldHide("text"), false);

    const matchingSecond = fakeLlm("Hide articles about politics").classifier;
    assert.equal(await new EmbeddingPlusLlmPipeline(embedding, matchingSecond, rules, 0.4).shouldHide("text"), true);
});

test("never asks the LLM when no topic is similar", async () => {
    const llm = fakeLlm("Hide articles about sports");
    const pipeline = new EmbeddingPlusLlmPipeline(fakeEmbedding({ sports: 0.1 }), llm.classifier, [rule("sports")], 0.4);
    assert.equal(await pipeline.shouldHide("text"), false);
    assert.equal(llm.asked.length, 0);
});

test("uses the plain topic, skips blank and disabled rules, and stops at the first match", async () => {
    const embedding = fakeEmbedding({ wars: 1, music: 1 });
    const llm = fakeLlm("Hide articles about wars");
    const rules = [rule(" ? "), rule("off", false), rule("Is this text about wars?"), rule("music")];
    assert.equal(await new EmbeddingPlusLlmPipeline(embedding, llm.classifier, rules, 0.4).shouldHide("text"), true);
    assert.deepEqual(embedding.askedTopics, ["wars"]);
});

test("skips a rule that either model fails on, and still asks the others", async (t) => {
    t.mock.method(console, "warn", () => {});
    const embedding = {
        score: async (_text: string, topic: string) => {
            if (topic === "too long") throw new Error("Rule is 3000 tokens");
            return 1;
        },
    };
    const classifier = new LlmClassifier({
        complete: async (messages) => (messages[1].content.includes("sports") ? '{"shouldHide":true}' : "not JSON"),
        dispose: async () => {},
    });
    const failing = [rule("too long"), rule("politics")];
    assert.equal(await new EmbeddingPlusLlmPipeline(embedding, classifier, failing, 0.4).shouldHide("text"), false);
    assert.equal(await new EmbeddingPlusLlmPipeline(embedding, classifier, [...failing, rule("sports")], 0.4).shouldHide("text"), true);
});
