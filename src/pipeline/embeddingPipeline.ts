import type { ScoringSession } from "../models/modelTypes.ts";
import { type FilterRule, isActiveRule } from "../shared/protocol.ts";
import { normalizeTopic } from "../shared/topicPrompt.ts";
import type { Pipeline } from "./pipeline.ts";

/** Texts like "Read more" are a bit similar to every topic, so a topic must beat this neutral one. */
const NEUTRAL_TOPIC = "something";

/** How far a topic must beat the neutral one to go from 50% to 73% confidence. Measured with EmbeddingGemma 2 (q4). */
const SIMILARITY_SCALE = 0.0137;

/** Compares the text with each rule's topic, using one embedding model. */
export class EmbeddingPipeline implements Pipeline {
    private readonly model: ScoringSession;
    private readonly rules: FilterRule[];
    private readonly threshold: number; // lowest confidence that counts as a match

    constructor(model: ScoringSession, rules: FilterRule[], threshold: number) {
        this.model = model;
        this.rules = rules.filter(isActiveRule);
        this.threshold = threshold;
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
            return (await this.confidence(text, rule.topic)) >= this.threshold;
        } catch (error) {
            console.warn(`Placid skipped the rule "${rule.label}"`, error);
            return false;
        }
    }

    /** 0 to 1, so the user's threshold works here too: 0.5 when the topic is as similar as the neutral one. */
    private async confidence(text: string, topic: string): Promise<number> {
        const similarity = await this.model.score(text, topicDescription(topic));
        const neutralSimilarity = await this.model.score(text, topicDescription(NEUTRAL_TOPIC)); // the session caches the vectors
        return 1 / (1 + Math.exp((neutralSimilarity - similarity) / SIMILARITY_SCALE));
    }
}

function topicDescription(topic: string): string {
    return `A text about ${normalizeTopic(topic)}`;
}
