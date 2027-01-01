import type { IClassifier } from "../classification/classificationTypes.ts";
import type { ScoringSession } from "../models/modelTypes.ts";
import { type FilterRule, isActiveRule } from "../shared/protocol.ts";
import { normalizeTopic } from "../shared/topicPrompt.ts";
import type { Pipeline } from "./pipeline.ts";

/**
 * EmbeddingGemma 2 (q4) gives almost everything 0.55 to 0.75, so this can't be the user's threshold.
 * Measured on short English and Bulgarian texts: 0.64 kept every real match and spared the LLM two thirds of the rest.
 */
const MIN_SIMILARITY = 0.64;

/** The fast embedding model finds the rules a text may match; the slow LLM is only asked about those, and decides. */
export class EmbeddingPlusLlmPipeline implements Pipeline {
    private readonly embedding: ScoringSession;
    private readonly llm: IClassifier;
    private readonly rules: FilterRule[];
    private readonly minSimilarity: number; // lowest cosine similarity worth asking the LLM about

    constructor(embedding: ScoringSession, llm: IClassifier, rules: FilterRule[], minSimilarity = MIN_SIMILARITY) {
        this.embedding = embedding;
        this.llm = llm;
        this.rules = rules.filter(isActiveRule);
        this.minSimilarity = minSimilarity;
    }

    /** True as soon as one rule matches. */
    async shouldHide(text: string): Promise<boolean> {
        for (const rule of this.rules) {
            if (await this.matches(text, rule)) return true;
        }
        return false;
    }

    /** A rule the models can't handle (for example, too long) doesn't match, so the other rules still count. */
    private async matches(text: string, rule: FilterRule): Promise<boolean> {
        const topic = normalizeTopic(rule.topic);
        try {
            if ((await this.embedding.score(text, topic)) < this.minSimilarity) return false;
            const [result] = await this.llm.classify(`Hide articles about ${topic}`, [{ id: rule.id, title: "", body: text }]);
            return result.shouldHide;
        } catch (error) {
            console.warn(`Placid skipped the rule "${rule.label}"`, error);
            return false;
        }
    }
}
