import { test } from "node:test";
import assert from "node:assert/strict";
import { type PreTrainedTokenizer, Tensor } from "@huggingface/transformers";
import { EmbeddingSession, type EmbeddingForward } from "../src/models/embedding/embeddingSession.ts";

const TEXT = "title: none | text: ";
const RULE = "task: search result | query: ";

// Fake tokenizer: one token per word, and it remembers the words so that the fake model can read its input.
const words: string[] = ["<pad>"];
const fakeTokenizer = ((input: string) => {
    const ids = input.split(" ").map((word) => (words.includes(word) ? words.indexOf(word) : words.push(word) - 1));
    return { input_ids: { data: BigInt64Array.from(ids, BigInt) } };
}) as unknown as PreTrainedTokenizer;

/** The model's inputs as text again, without the padding. */
function readInputs({ input_ids, attention_mask }: Record<string, Tensor>): string[] {
    const masks = attention_mask.tolist() as bigint[][];
    const rows = input_ids.tolist() as bigint[][];
    return rows.map((row, i) => row.filter((_, j) => masks[i][j] === 1n).map((id) => words[Number(id)]).join(" "));
}

// Fake model: returns the vector listed for an input, or [1, 0], and remembers the inputs of every run.
function fakeModel(vectors: Record<string, number[]> = {}): EmbeddingForward & { runs: string[][] } {
    const runs: string[][] = [];
    const model: EmbeddingForward = async (inputs) => {
        const texts = readInputs(inputs);
        runs.push(texts);
        const values = texts.flatMap((text) => vectors[text] ?? [1, 0]);
        return { sentence_embedding: new Tensor("float32", values, [texts.length, 2]) };
    };
    return Object.assign(model, { runs });
}

test("score is the cosine similarity of the prefixed rule and text", async () => {
    const model = fakeModel({ [TEXT + "a page"]: [3, 4], [RULE + "a rule"]: [10, 0] });
    const session = new EmbeddingSession(model, fakeTokenizer, 100, 8);
    assert.ok(Math.abs((await session.score("a page", ["a rule"]))[0] - 0.6) < 1e-6);
});

test("each rule and text is embedded only once", async () => {
    const model = fakeModel();
    const session = new EmbeddingSession(model, fakeTokenizer, 100, 8);
    for (const text of ["one", "two", "three"]) {
        await session.score(text, ["first", "second"]);
    }
    assert.equal(model.runs.flat().length, 5); // 3 texts + 2 rules
});

test("embeds texts that arrive while the model is busy in one run, and gives each its own vector", async () => {
    const model = fakeModel({ [TEXT + "a much longer page"]: [0, 1], [TEXT + "a page"]: [3, 4] });
    const session = new EmbeddingSession(model, fakeTokenizer, 100, 8);
    const scores = await Promise.all(["first", "a page", "a much longer page"].map((text) => session.score(text, ["rule"])));
    assert.deepEqual(scores.flat().map((score) => score.toFixed(2)), ["1.00", "0.60", "0.00"]);
    assert.deepEqual(model.runs.map((run) => run.length), [1, 1, 2]); // the rule, the first text, and the texts that waited for it
});

test("a failed embedding isn't cached", async () => {
    const working = fakeModel();
    let fail = true;
    const session = new EmbeddingSession(
        async (inputs) => {
            if (fail) throw new Error("GPU lost");
            return working(inputs);
        },
        fakeTokenizer,
        100,
        8,
    );
    await assert.rejects(session.score("text", ["rule"]), /GPU lost/);
    fail = false;
    assert.deepEqual(await session.score("text", ["rule"]), [1]);
});

test("throws when the text is too long", async () => {
    const session = new EmbeddingSession(fakeModel(), fakeTokenizer, 10, 8);
    await assert.rejects(session.score("word ".repeat(20).trim(), ["rule"]), /Text is 24 tokens/);
});

test("page text can't inject special tokens", async () => {
    const model = fakeModel();
    const session = new EmbeddingSession(model, fakeTokenizer, 100, 8);
    await session.score("<|image|> <eos> <audio|> <b>bold</b>", ["rule"]);
    assert.equal(model.runs.flat()[1], TEXT + "‹|image|> ‹eos> ‹audio|> <b>bold</b>");
});
