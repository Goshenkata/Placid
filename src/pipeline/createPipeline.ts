import type { ScoringSession } from "../models/modelTypes.ts";
import type { PlacidSettings } from "../shared/protocol.ts";
import { DiscriminativePipeline } from "./discriminatitivePipeline.ts";
import type { Pipeline } from "./pipeline.ts";

/** The one place that turns the user's settings into a pipeline. For now every mode uses the decision model. */
export async function createPipeline(settings: PlacidSettings, loadDecisionModel: () => Promise<ScoringSession>): Promise<Pipeline> {
    return new DiscriminativePipeline(await loadDecisionModel(), settings);
}
