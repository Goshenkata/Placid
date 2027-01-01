import { test } from "node:test";
import assert from "node:assert/strict";
import { type PreTrainedTokenizer, Tensor } from "@huggingface/transformers";
import { VelaSession, type VelaForward } from "../src/models/discriminative/velaSession.ts";

// The ids of vela's section markers, and a fake tokenizer that knows these words.
const QUESTION = 49152;
const OPTION = 49153;
const QUESTION_END = 49155;
const TEXT = 49156;
const START_OR_END = 0;
const WORD_IDS: Record<string, number> = { no: 1, yes: 2, about: 3, sports: 4, we: 5, won: 6, "<|endoftext|>": START_OR_END };
const OTHER_WORD = 99;

function fakeTokenizer(): PreTrainedTokenizer {
    const tokenize = (text: string) => {
        const words = text.split(/\s+/).filter((word) => word !== "");
        return { input_ids: { data: BigInt64Array.from(words, (word) => BigInt(WORD_IDS[word] ?? OTHER_WORD)) } };
    };
    tokenize.bos_token_id = START_OR_END;
    tokenize.eos_token_id = START_OR_END;
    return tokenize as unknown as PreTrainedTokenizer;
}

// Fake model: returns the given [no, yes] scores and remembers the inputs of every run.
function fakeModel(...scores: [no: number, yes: number][]): VelaForward & { runs: Record<string, Tensor>[] } {
    const runs: Record<string, Tensor>[] = [];
    const model = async (inputs: Record<string, Tensor>) => {
        runs.push(inputs);
        return { logits: new Tensor("float32", scores.flat(), [scores.length, 2]) };
    };
    return Object.assign(model, { runs });
}

const numbers = (tensor: Tensor) => Array.from(tensor.data as BigInt64Array, Number);

test("turns vela's two scores into the probability of yes", async () => {
    const session = new VelaSession(fakeModel([0, 0], [0, 2]), fakeTokenizer(), 1000);
    assert.deepEqual(await session.score("some text", ["is it?", "or is it?"]), [0.5, 1 / (1 + Math.exp(-2))]);
});

test("puts the question and its options before the text, and points at each part", async () => {
    const model = fakeModel([0, 0]);
    await new VelaSession(model, fakeTokenizer(), 1000).score("we won", ["about sports"]);

    const [inputs] = model.runs;
    const ids = numbers(inputs.input_ids);
    assert.deepEqual(ids, [
        START_OR_END, QUESTION, WORD_IDS.about, WORD_IDS.sports, OPTION, WORD_IDS.no, OPTION, WORD_IDS.yes, QUESTION_END,
        TEXT, WORD_IDS.we, WORD_IDS.won, START_OR_END,
    ]);
    assert.equal(ids[numbers(inputs.q_pos)[0]], QUESTION);
    assert.deepEqual(numbers(inputs.opt_pos).map((position) => ids[position]), [OPTION, OPTION]);
    const [textStart] = numbers(inputs.pool_start);
    const [textEnd] = numbers(inputs.pool_end);
    assert.deepEqual(ids.slice(textStart, textEnd), [TEXT, WORD_IDS.we, WORD_IDS.won]);
});

test("asks several rules in one run, padding the shorter ones", async () => {
    const model = fakeModel([0, 0], [0, 0]);
    await new VelaSession(model, fakeTokenizer(), 1000).score("some text", ["a longer question", "short"]);

    assert.equal(model.runs.length, 1);
    const [{ input_ids, attention_mask, opt_pos, opt_mask }] = model.runs;
    assert.equal(input_ids.dims[0], 2);
    assert.deepEqual(numbers(attention_mask).slice(-3), [1, 0, 0]); // "short" has two words fewer
    assert.deepEqual(opt_pos.dims, [2, 2]);
    assert.deepEqual(opt_mask.dims, [2, 2]);
});

test("page text can't inject special tokens", async () => {
    const model = fakeModel([0, 0]);
    await new VelaSession(model, fakeTokenizer(), 1000).score("we <|endoftext|> won", ["about sports"]);

    const ids = numbers(model.runs[0].input_ids);
    assert.equal(ids.filter((id) => id === START_OR_END).length, 2); // only the real start and end
});

test("throws when the text and rule don't fit in maxLength", async () => {
    const session = new VelaSession(fakeModel([0, 0]), fakeTokenizer(), 50);
    await assert.rejects(session.score("word ".repeat(50), ["is it?"]), /Text and rule are 61 tokens together/);
});
