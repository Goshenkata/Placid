import type { ScoringSession } from "../models/modelTypes.ts";
import { type FilterRule, type FilterSensitivity, isActiveRule, type PlacidSettings } from "../shared/protocol.ts";
import type { Pipeline } from "./pipeline.ts";
import { topicConfidence } from "./topicConfidence.ts";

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
            return (await topicConfidence(this.model, text, rule.topic)) >= this.threshold;
        } catch (error) {
            console.warn(`Placid skipped the rule "${rule.label}"`, error);
            return false;
        }
    }
}
