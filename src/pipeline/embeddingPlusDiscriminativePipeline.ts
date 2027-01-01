import type { ScoringSession } from "../models/modelTypes.ts";
import { type FilterRule, isActiveRule, type PlacidSettings } from "../shared/protocol.ts";
import { DiscriminativePipeline } from "./discriminatitivePipeline.ts";
import type { Pipeline } from "./pipeline.ts";
import { topicConfidence } from "./topicConfidence.ts";

/** Below this confidence the text is surely not about the topic. A bit cautious, because the decision model never sees these texts. */
const SURE_MISMATCH = 0.1;

/** From this confidence on the text is surely about the topic. */
const SURE_MATCH = 0.98;

/** The embedding model settles the clear cases, and the slower decision model judges only the rules it is unsure about. */
export class EmbeddingPlusDiscriminativePipeline implements Pipeline {
    private readonly embeddingModel: ScoringSession;
    private readonly decisionModel: ScoringSession;
    private readonly settings: PlacidSettings;

    constructor(embeddingModel: ScoringSession, decisionModel: ScoringSession, settings: PlacidSettings) {
        this.embeddingModel = embeddingModel;
        this.decisionModel = decisionModel;
        this.settings = settings;
    }

    async shouldHide(text: string): Promise<boolean> {
        const unsureRules: FilterRule[] = [];
        for (const rule of this.settings.rules.filter(isActiveRule)) {
            const confidence = await topicConfidence(this.embeddingModel, text, rule.topic);
            if (confidence >= SURE_MATCH) return true;
            if (confidence >= SURE_MISMATCH) unsureRules.push(rule);
        }
        return this.askDecisionModel(text, unsureRules);
    }

    /** The user's sensitivity counts here, with the decision pipeline's own thresholds. */
    private askDecisionModel(text: string, rules: FilterRule[]): Promise<boolean> {
        return new DiscriminativePipeline(this.decisionModel, { ...this.settings, rules }).shouldHide(text);
    }
}
