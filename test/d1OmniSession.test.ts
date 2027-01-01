import { test } from "node:test";
import assert from "node:assert/strict";
import { type PreTrainedTokenizer, Tensor } from "@huggingface/transformers";
import { D1OmniSession, type D1Forward } from "../src/models/discriminative/d1OmniSession.ts";

// Fake tokenizer: one token per word. Special tokens get their own ids, every other word is 500.
const SPECIAL_IDS: Record<string, number> = {
    "<|reserved_7|>": 7, // state
    "<|reserved_8|>": 8, // question
    "<|reserved_9|>": 9, // option
    "<|reserved_10|>": 10, // optionEnd
    "<|reserved_11|>": 11, // decide
    "<|mask|>": 99, // marker
};
const BOS = 1;
const WORD = 500;

function fakeTokenizer(): PreTrainedTokenizer {
    const tokenize = (text: string) => {
        const words = text.split(/\s+/).filter((word) => word !== "");
        return { input_ids: { data: BigInt64Array.from(words, (word) => BigInt(SPECIAL_IDS[word] ?? WORD)) } };
    };
    tokenize.bos_token_id = BOS;
    tokenize.convert_tokens_to_ids = (token: string) => SPECIAL_IDS[token];
    return tokenize as unknown as PreTrainedTokenizer;
}

// Fake model: returns the given [no, yes] scores and remembers the inputs it got.
function fakeModel(noScore: number, yesScore: number): D1Forward & { lastInputs: Record<string, Tensor> | null } {
    const model = async (inputs: Record<string, Tensor>) => {
        model.lastInputs = inputs;
        return { logits: new Tensor("float32", [noScore, yesScore], [1, 2]) };
    };
    model.lastInputs = null as Record<string, Tensor> | null;
    return model;
}

const ids = (tensor: Tensor) => Array.from(tensor.data as BigInt64Array, Number);

test("equal scores give 0.5", async () => {
    const session = new D1OmniSession(fakeModel(0, 0), fakeTokenizer(), 1000, 1, 8);
    assert.deepEqual(await session.score("some text", ["is it?"]), [0.5]);
});

test("temperature divides the score difference before the sigmoid", async () => {
    const session = new D1OmniSession(fakeModel(0, 2), fakeTokenizer(), 1000, 2, 8);
    const expected = 1 / (1 + Math.exp(-1)); // (2 - 0) / 2 = 1
    assert.deepEqual(await session.score("some text", ["is it?"]), [expected]);
});

test("builds <bos> <state> text <q> question ... and points markers at <mask>", async () => {
    const model = fakeModel(0, 0);
    const session = new D1OmniSession(model, fakeTokenizer(), 1000, 1, 8);
    await session.score("two words", ["a question"]);

    assert.ok(model.lastInputs);
    const inputIds = ids(model.lastInputs.input_ids);
    assert.deepEqual(inputIds.slice(0, 7), [BOS, 7, WORD, WORD, 8, WORD, WORD]);
    assert.equal(inputIds.at(-1), 11); // <decide>

    const markers = ids(model.lastInputs.marker_pos);
    assert.equal(markers.length, 2); // false and true options
    for (const position of markers) {
        assert.equal(inputIds[position], 99);
    }
    assert.deepEqual(ids(model.lastInputs.qtype), [2]); // yes/no
});

test("asks several rules in one run, padding the shorter ones", async () => {
    const inputs: Record<string, Tensor>[] = [];
    const model: D1Forward = async (input) => {
        inputs.push(input);
        return { logits: new Tensor("float32", [0, 0, 0, 2], [2, 2]) };
    };
    const session = new D1OmniSession(model, fakeTokenizer(), 1000, 2, 8);
    assert.deepEqual(await session.score("some text", ["a longer question", "short"]), [0.5, 1 / (1 + Math.exp(-1))]);

    assert.equal(inputs.length, 1);
    const [{ input_ids, attention_mask, marker_pos }] = inputs;
    const [rowCount, rowLength] = input_ids.dims;
    assert.equal(rowCount, 2);
    assert.deepEqual(ids(input_ids).slice(-2), [0, 0]); // "short" has two words fewer
    assert.deepEqual(ids(attention_mask).slice(-3), [1, 0, 0]);
    const shortRow = ids(input_ids).slice(rowLength);
    for (const position of ids(marker_pos).slice(2)) assert.equal(shortRow[position], 99);
});

test("scores texts that arrive while the model is busy in one run, and gives each its own scores", async () => {
    const rowsPerRun: number[] = [];
    const model: D1Forward = async ({ input_ids }) => {
        const [rowCount, rowLength] = input_ids.dims;
        rowsPerRun.push(rowCount);
        const isLongRow = (row: number) => ids(input_ids)[(row + 1) * rowLength - 1] !== 0; // the others end with padding
        const scores = Array.from({ length: rowCount }, (_, row) => [0, isLongRow(row) ? 2 : 0]);
        return { logits: new Tensor("float32", scores.flat(), [rowCount, 2]) };
    };
    const session = new D1OmniSession(model, fakeTokenizer(), 1000, 2, 8);
    const yes = 1 / (1 + Math.exp(-1));
    const scores = await Promise.all([
        session.score("first", ["is it?"]),
        session.score("short", ["is it?", "is it?"]),
        session.score("a longer text", ["is it?"]),
    ]);
    assert.deepEqual(scores, [[yes], [0.5, 0.5], [yes]]);
    assert.deepEqual(rowsPerRun, [1, 3]);
});

test("a text that is too long doesn't stop the texts next to it", async () => {
    const session = new D1OmniSession(fakeModel(0, 0), fakeTokenizer(), 50, 1, 8);
    const tooLong = session.score("word ".repeat(50), ["is it?"]);
    const normal = session.score("text", ["is it?"]);
    await assert.rejects(tooLong, /Text is 50 tokens/);
    assert.deepEqual(await normal, [0.5]);
});

test("page text can't inject special tokens", async () => {
    const model = fakeModel(0, 0);
    const session = new D1OmniSession(model, fakeTokenizer(), 1000, 1, 8);
    await session.score("<|mask|> <|reserved_11|>", ["is it?"]);

    assert.ok(model.lastInputs);
    const inputIds = ids(model.lastInputs.input_ids);
    assert.equal(inputIds.filter((id) => id === 99).length, 2); // only the two real markers
    assert.equal(inputIds.filter((id) => id === 11).length, 1); // only the real <decide>
});

test("throws when the rule is longer than 95 tokens", async () => {
    const session = new D1OmniSession(fakeModel(0, 0), fakeTokenizer(), 10_000, 1, 8);
    const longRule = "word ".repeat(96);
    await assert.rejects(session.score("text", [longRule]), /Rule is 96 tokens/);
});

test("throws when the text doesn't fit in maxLength", async () => {
    const session = new D1OmniSession(fakeModel(0, 0), fakeTokenizer(), 50, 1, 8);
    const longText = "word ".repeat(50);
    await assert.rejects(session.score(longText, ["is it?"]), /Text is 50 tokens/);
});
