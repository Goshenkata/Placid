import type { ScoringSession } from "../models/modelTypes.ts";
import { type FilterRule, isActiveRule } from "../shared/protocol.ts";
import { topicQuestion } from "../shared/topicPrompt.ts";
import type { Pipeline } from "./pipeline.ts";

/** Asks one scoring model (d1-omni) about each rule. */
export class DiscriminativePipeline implements Pipeline {
    private readonly model: ScoringSession;
    private readonly rules: FilterRule[];
    private readonly threshold: number; // lowest score that counts as a match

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
            return (await this.model.score(text, topicQuestion(rule.topic))) >= this.threshold;
        } catch (error) {
            console.warn(`Placid skipped the rule "${rule.label}"`, error);
            return false;
        }
    }
}
