import type { ScoringSession } from "../models/modelTypes.ts";
import { type FilterRule, isActiveRule } from "../shared/protocol.ts";
import { topicQuestion } from "../shared/topicPrompt.ts";
import type { Pipeline } from "./pipeline.ts";

/** Asks one scoring model (d1-omni) about all rules. */
export class DiscriminativePipeline implements Pipeline {
    private readonly model: ScoringSession;
    private readonly rules: FilterRule[];
    private readonly threshold: number; // lowest score that counts as a match

    constructor(model: ScoringSession, rules: FilterRule[], threshold: number) {
        this.model = model;
        this.rules = rules.filter(isActiveRule);
        this.threshold = threshold;
    }

    /** True when at least one rule matches. All rules go in one model call, which is faster than a call per rule. */
    async shouldHide(text: string): Promise<boolean> {
        if (this.rules.length === 0) return false;
        const scores = await this.model.score(text, this.rules.map((rule) => topicQuestion(rule.topic)));
        return scores.some((score) => score >= this.threshold);
    }
}
