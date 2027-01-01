import type { DecisionModelName } from "../models/discriminative/decisionModels.ts";
import type { ScoringSession } from "../models/modelTypes.ts";
import { type FilterRule, type FilterSensitivity, isActiveRule, type PlacidSettings } from "../shared/protocol.ts";
import { topicQuestion } from "../shared/topicPrompt.ts";
import type { Pipeline } from "./pipeline.ts";

/** The model this pipeline asks. Change it here to try another one. */
export const DECISION_MODEL: DecisionModelName = "d1-omni";

/** The lowest score that counts as a match. Starting values, not based on experiments yet. */
const THRESHOLDS: Record<FilterSensitivity, number> = {
    "hide-more": 0.5,
    "balanced": 0.75,
    "hide-less": 0.9,
};

/** Asks the decision model about all rules. */
export class DiscriminativePipeline implements Pipeline {
    private readonly model: ScoringSession;
    private readonly rules: FilterRule[];
    private readonly threshold: number;

    constructor(model: ScoringSession, settings: PlacidSettings) {
        this.model = model;
        this.rules = settings.rules.filter(isActiveRule);
        this.threshold = THRESHOLDS[settings.sensitivity];
    }

    /** True when at least one rule matches. All rules go in one model call, which is faster than a call per rule. */
    async shouldHide(text: string): Promise<boolean> {
        if (this.rules.length === 0) return false;
        const scores = await this.model.score(text, this.rules.map((rule) => topicQuestion(rule.topic)));
        return scores.some((score) => score >= this.threshold);
    }
}
