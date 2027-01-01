import type { ScoringSession } from "../models/modelTypes.ts";
import { type FilterRule, isActiveRule } from "../shared/protocol.ts";
import { normalizeTopic } from "../shared/topicPrompt.ts";
import type { Pipeline } from "./pipeline.ts";

/** Lowest similarity that counts as a match, for each step of "Filter sensitivity". Measured with EmbeddingGemma 2 (q4), which scores even unrelated texts above 0.5. */
const SIMILARITY_CUTOFFS: Record<number, number> = { 0.5: 0.65, 0.75: 0.66, 0.9: 0.68 };

/** Compares the text with each rule's topic, using one embedding model. */
export class EmbeddingPipeline implements Pipeline {
    private readonly model: ScoringSession;
    private readonly rules: FilterRule[];
    private readonly cutoff: number; // lowest similarity that counts as a match

    constructor(model: ScoringSession, rules: FilterRule[], threshold: number) {
        this.model = model;
        this.rules = rules.filter(isActiveRule);
        this.cutoff = SIMILARITY_CUTOFFS[threshold];
    }

    /** True as soon as one rule matches. */
    async shouldHide(text: string): Promise<boolean> {
        for (const rule of this.rules) {
            if (await this.matches(text, rule)) return true;
        }
        return false;
    }

    /** A rule the model can't handle (for example, too long) doesn't match, so the other rules still count. */
    private async matches(text: string, rule: FilterRule): Promise<boolean> {
        try {
            return (await this.model.score(text, `A text about ${normalizeTopic(rule.topic)}`)) >= this.cutoff;
        } catch (error) {
            console.warn(`Placid skipped the rule "${rule.label}"`, error);
            return false;
        }
    }
}
