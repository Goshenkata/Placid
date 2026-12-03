import type { PreTrainedTokenizer, Tensor } from "@huggingface/transformers";
import type { ScoringSession } from "../modelTypes";

/** Runs the embedding model once: tokenized input in, its vector out. */
export type EmbeddingForward = (inputs: Record<string, Tensor>) => Promise<{ sentence_embedding: Tensor }>;

/** A loaded EmbeddingGemma 2 that scores texts against rules. Get one from EmbeddingModel.load(). */
export class EmbeddingSession implements ScoringSession {
    // Prefixes the model was trained with: a rule is the search query, page text is the document.
    private static readonly RULE_PREFIX = "task: search result | query: ";
    private static readonly TEXT_PREFIX = "title: none | text: ";
    /** The model's special tokens, such as <eos> or <|image|>. */
    private static readonly SPECIAL_TOKEN = /<(?=\|?(?:pad|eos|bos|unk|mask|tool|tool_call|tool_response|"|think|channel|turn|image|audio|video)\|?>)/g;
    private static readonly CACHE_SIZE = 5000; // vectors kept, about 15 MB

    private readonly forward: EmbeddingForward;
    private readonly tokenizer: PreTrainedTokenizer;
    private readonly maxTokens: number; // longest input we send the model
    private readonly vectors = new Map<string, Promise<Float32Array>>(); // model input -> its vector

    constructor(forward: EmbeddingForward, tokenizer: PreTrainedTokenizer, maxTokens: number) {
        this.forward = forward;
        this.tokenizer = tokenizer;
        this.maxTokens = maxTokens;
    }

    /** Cosine similarity, -1 to 1. Rules work best as descriptions. Throws if the rule or text is too long. */
    async score(text: string, rule: string): Promise<number> {
        const ruleVector = await this.embed("Rule", EmbeddingSession.RULE_PREFIX, rule);
        const textVector = await this.embed("Text", EmbeddingSession.TEXT_PREFIX, text);
        // Both vectors have length 1, so their dot product is the cosine similarity.
        return textVector.reduce((sum, value, i) => sum + value * ruleVector[i], 0);
    }

    /** The vector for a rule or text, computed once and then reused. */
    private embed(kind: "Rule" | "Text", prefix: string, content: string): Promise<Float32Array> {
        // "‹" instead of "<", so page text can't fake a special token.
        const input = prefix + content.replace(EmbeddingSession.SPECIAL_TOKEN, "‹");
        let vector = this.vectors.get(input);
        if (!vector) {
            vector = this.computeVector(kind, input);
            this.vectors.set(input, vector);
            vector.catch(() => this.vectors.delete(input)); // a failed one is tried again next time
            if (this.vectors.size > EmbeddingSession.CACHE_SIZE) {
                this.vectors.delete(this.vectors.keys().next().value!); // drop the oldest
            }
        }
        return vector;
    }

    private async computeVector(kind: "Rule" | "Text", input: string): Promise<Float32Array> {
        const inputs = this.tokenizer(input);
        const tokenCount: number = inputs.input_ids.dims.at(-1)!;
        if (tokenCount > this.maxTokens) {
            throw new Error(`${kind} is ${tokenCount} tokens with its prefix; the embedding model accepts at most ${this.maxTokens}.`);
        }
        const { sentence_embedding } = await this.forward(inputs);
        const values = sentence_embedding.data as Float32Array;
        const length = Math.hypot(...values);
        return values.map((value) => value / length);
    }
}
