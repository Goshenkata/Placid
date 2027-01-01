import type { ScoringSession } from "../models/modelTypes.ts";
import type { PlacidSettings } from "../shared/protocol.ts";
import { DiscriminativePipeline } from "./discriminatitivePipeline.ts";
import type { Pipeline } from "./pipeline.ts";

/** The one place that turns the user's settings into a pipeline. For now every mode uses d1-omni. */
export async function createPipeline(settings: PlacidSettings, loadD1: () => Promise<ScoringSession>): Promise<Pipeline> {
    return new DiscriminativePipeline(await loadD1(), settings.rules, settings.sensitivity);
}
