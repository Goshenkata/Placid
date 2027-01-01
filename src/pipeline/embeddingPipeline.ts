import type { ScoringSession } from "../models/modelTypes.ts";
import { type FilterRule, type FilterSensitivity, isActiveRule, type PlacidSettings } from "../shared/protocol.ts";
import { normalizeTopic } from "../shared/topicPrompt.ts";
import type { Pipeline } from "./pipeline.ts";

/**
 * The model finds almost every text similar to every topic: even a "Read more" button scores high for "politics".
 * So we also compare each text with "something", which is no real topic. "Read more" scores high there too, so it stays visible.
 * A real politics article fits "politics" better than "something", so it is hidden.
 */
const BASELINE_TOPIC = "something";

/** How far a topic must beat the baseline to go from 50% to 73% confidence. Measured with EmbeddingGemma 2 (q4). */
const SIMILARITY_SCALE = 0.0137;

/** The lowest confidence that counts as a match. Starting values, not based on experiments yet. */
const THRESHOLDS: Record<FilterSensitivity, number> = {
    "hide-more": 0.5,
    "balanced": 0.75,
    "hide-less": 0.9,
};

/** Compares the text with each rule's topic, using one embedding model. */
export class EmbeddingPipeline implements Pipeline {
    private readonly model: ScoringSession;
    private readonly rules: FilterRule[];
    private readonly threshold: number;

    constructor(model: ScoringSession, settings: PlacidSettings) {
        this.model = model;
        this.rules = settings.rules.filter(isActiveRule);
        this.threshold = THRESHOLDS[settings.sensitivity];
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

    /** 0 to 1, where 0.5 means that the text fits the topic as well as it fits "something". */
    private async confidence(text: string, topic: string): Promise<number> {
        const descriptions = [topicDescription(topic), topicDescription(BASELINE_TOPIC)];
        const [similarity, baselineSimilarity] = await this.model.score(text, descriptions); // the session caches the vectors
        return 1 / (1 + Math.exp((baselineSimilarity - similarity) / SIMILARITY_SCALE));
    }
}

function topicDescription(topic: string): string {
    return `A text about ${normalizeTopic(topic)}`;
}
