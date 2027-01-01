import type { Model, ScoringSession } from "../modelTypes.ts";
import { D1OmniModel } from "./d1OmniModel.ts";
import { VelaModel } from "./velaModel.ts";

export type DecisionModelName = "d1-omni" | "vela";

/** Every model that answers yes/no questions about a text. To add one, write its Model and Session and list it here. */
const DECISION_MODELS: Record<DecisionModelName, () => Model<ScoringSession>> = {
    "d1-omni": () => new D1OmniModel("q4"),
    "vela": () => new VelaModel(),
};

/** Nothing is downloaded or loaded until someone calls load(). */
export function createDecisionModel(name: DecisionModelName): Model<ScoringSession> {
    return DECISION_MODELS[name]();
}
