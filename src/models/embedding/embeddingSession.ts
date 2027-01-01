import type { PreTrainedTokenizer, Tensor } from "@huggingface/transformers";
import { CallBatcher } from "../callBatcher.ts";
import type { ScoringSession } from "../modelTypes";
import { int64Tensor, paddedRows } from "../tensors.ts";

/** Runs the embedding model once: tokenized inputs in, one vector per input out. */
export type EmbeddingForward = (inputs: Record<string, Tensor>) => Promise<{ sentence_embedding: Tensor }>;

/** A loaded EmbeddingGemma 2 that scores texts against rules. Get one from EmbeddingModel.load(). */
export class EmbeddingSession implements ScoringSession {
    // Trained prefixes: a rule (best written as a description) is a search query, page text is a document.
    private static readonly RULE_PREFIX = "task: search result | query: ";
    private static readonly TEXT_PREFIX = "title: none | text: ";
    /** Names of the model's special tokens, written like <eos> or <|image|>. */
    private static readonly SPECIAL_TOKEN_NAMES = [
        "pad", "eos", "bos", "unk", "mask", "tool", "tool_call", "tool_response",
        '"', "think", "channel", "turn", "image", "audio", "video",
    ];
    /** Matches only the "<" that starts a special token. */
    private static readonly SPECIAL_TOKEN_START = new RegExp(
        `<(?=\\|?(?:${EmbeddingSession.SPECIAL_TOKEN_NAMES.join("|")})\\|?>)`,
        "g",
    );
    private static readonly MAX_CACHED_VECTORS = 5000; // about 15 MB of vectors, plus the input strings

    private readonly forward: EmbeddingForward;
    private readonly tokenizer: PreTrainedTokenizer;
    private readonly maxTokens: number; // longest input we send the model
    private readonly batcher: CallBatcher<number[], Float32Array>; // token ids -> their vector
    private readonly vectorCache = new Map<string, Promise<Float32Array>>(); // model input -> its vector

    constructor(forward: EmbeddingForward, tokenizer: PreTrainedTokenizer, maxTokens: number, maxInputsPerRun: number) {
        this.forward = forward;
        this.tokenizer = tokenizer;
        this.maxTokens = maxTokens;
        this.batcher = new CallBatcher((inputs) => this.embedTogether(inputs), maxInputsPerRun);
    }

    /** Cosine similarity of the text and each rule, -1 to 1; throws if any of them is too long. */
    score(text: string, rules: string[]): Promise<number[]> {
        return Promise.all(rules.map((rule) => this.similarity(text, rule)));
    }

    private async similarity(text: string, rule: string): Promise<number> {
        const ruleVector = await this.cachedVector("Rule", rule);
        const textVector = await this.cachedVector("Text", text);
        // Both vectors have length 1, so their dot product is the cosine similarity.
        let similarity = 0;
        for (let i = 0; i < textVector.length; i++) {
            similarity += textVector[i] * ruleVector[i];
        }
        return similarity;
    }

    /** The vector for a rule or text, computed once and then reused. */
    private cachedVector(kind: "Rule" | "Text", content: string): Promise<Float32Array> {
        const prefix = kind === "Rule" ? EmbeddingSession.RULE_PREFIX : EmbeddingSession.TEXT_PREFIX;
        // "‹" instead of "<", so page text can't fake a special token.
        const modelInput = prefix + content.replace(EmbeddingSession.SPECIAL_TOKEN_START, "‹");

        let vector = this.vectorCache.get(modelInput);
        if (!vector) {
            vector = this.computeVector(kind, modelInput);
            this.vectorCache.set(modelInput, vector);
            vector.catch(() => this.vectorCache.delete(modelInput)); // don't keep a failure
            if (this.vectorCache.size > EmbeddingSession.MAX_CACHED_VECTORS) {
                const oldestInput = this.vectorCache.keys().next().value!; // a Map keeps insertion order
                this.vectorCache.delete(oldestInput);
            }
        }
        return vector;
    }

    private async computeVector(kind: "Rule" | "Text", modelInput: string): Promise<Float32Array> {
        const tokenIds = Array.from(this.tokenizer(modelInput).input_ids.data as BigInt64Array, Number);
        if (tokenIds.length > this.maxTokens) {
            throw new Error(`${kind} is ${tokenIds.length} tokens with its prefix; the embedding model accepts at most ${this.maxTokens}.`);
        }
        return this.batcher.call(tokenIds);
    }

    /** Embeds several inputs in one run and scales each vector to length 1. */
    private async embedTogether(inputs: number[][]): Promise<Float32Array[]> {
        const { sentence_embedding } = await this.forward({
            input_ids: int64Tensor(paddedRows(inputs)),
            attention_mask: int64Tensor(paddedRows(inputs.map((tokenIds) => tokenIds.map(() => 1)))), // 1 = look at this token
        });
        const vectors = sentence_embedding.tolist() as number[][];
        return vectors.map(toLengthOne);
    }
}

function toLengthOne(vector: number[]): Float32Array {
    const magnitude = Math.hypot(...vector);
    return Float32Array.from(vector, (value) => value / magnitude);
}
