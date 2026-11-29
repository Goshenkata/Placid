import { test } from "node:test";
import assert from "node:assert/strict";
import { EmbeddingSession } from "../src/models/embedding/embeddingSession.ts";

const TEXT = "title: none | text: ";
const RULE = "task: search result | query: ";

// Fake tokenizer: one token per word, and it keeps the input string for the fake model.
const fakeTokenizer: any = (input: string) => ({ input_ids: { dims: [1, input.split(" ").length], input } });

// Fake model: returns the vector listed for an input, or [1, 0], and remembers every input it got.
function fakeModel(vectors: Record<string, number[]> = {}): any {
    const model = async (inputs: any) => {
        model.seen.push(inputs.input_ids.input);
        return { sentence_embedding: { data: new Float32Array(vectors[inputs.input_ids.input] ?? [1, 0]) } };
    };
    model.seen = [] as string[];
    return model;
}

test("score is the cosine similarity of the prefixed rule and text", async () => {
    const model = fakeModel({ [TEXT + "a page"]: [3, 4], [RULE + "a rule"]: [10, 0] });
    const session = new EmbeddingSession(model, fakeTokenizer, 100);
    assert.ok(Math.abs((await session.score("a page", "a rule")) - 0.6) < 1e-6);
});

test("each rule and text is embedded only once", async () => {
    const model = fakeModel();
    const session = new EmbeddingSession(model, fakeTokenizer, 100);
    for (const text of ["one", "two", "three"]) {
        for (const rule of ["first", "second"]) await session.score(text, rule);
    }
    assert.equal(model.seen.length, 5); // 3 texts + 2 rules
});

test("a failed embedding is tried again", async () => {
    const working = fakeModel();
    let fail = true;
    const session = new EmbeddingSession(
        async (inputs) => {
            if (fail) throw new Error("GPU lost");
            return working(inputs);
        },
        fakeTokenizer,
        100,
    );
    await assert.rejects(session.score("text", "rule"), /GPU lost/);
    fail = false;
    assert.equal(await session.score("text", "rule"), 1);
});

test("throws when the text is too long", async () => {
    const session = new EmbeddingSession(fakeModel(), fakeTokenizer, 10);
    await assert.rejects(session.score("word ".repeat(20).trim(), "rule"), /Text is 24 tokens/);
});

test("page text can't inject special tokens", async () => {
    const model = fakeModel();
    const session = new EmbeddingSession(model, fakeTokenizer, 100);
    await session.score("<|image|> <eos> <audio|> <b>bold</b>", "rule");
    assert.equal(model.seen[1], TEXT + "‹|image|> ‹eos> ‹audio|> <b>bold</b>");
});
