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

    /** True when at least one rule matches. */
    async shouldHide(text: string): Promise<boolean> {
        if (this.rules.length === 0) return false;
        try {
            return await this.matchesAny(text, this.rules);
        } catch {
            return this.matchesAnyOneByOne(text);
        }
    }

    /** All rules in one model run, which is faster than a run per rule. */
    private async matchesAny(text: string, rules: FilterRule[]): Promise<boolean> {
        const scores = await this.model.score(text, rules.map((rule) => topicQuestion(rule.topic)));
        return scores.some((score) => score >= this.threshold);
    }

    /** A rule the model can't handle (for example, too long) doesn't match, so the other rules still count. */
    private async matchesAnyOneByOne(text: string): Promise<boolean> {
        for (const rule of this.rules) {
            try {
                if (await this.matchesAny(text, [rule])) return true;
            } catch (error) {
                console.warn(`Placid skipped the rule "${rule.label}"`, error);
            }
        }
        return false;
    }
}
