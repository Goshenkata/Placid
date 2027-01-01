import { createDecisionModel } from "../models/discriminative/decisionModels.ts";
import { DECISION_MODEL } from "../pipeline/discriminatitivePipeline.ts";
import type { ModelStatusSnapshot, RuntimeRequest } from "../shared/protocol.ts";
import { ReportedModel } from "./reportedModel.ts";

/** The decision model the pipeline picked, reporting its status to the UI. */
export function createReportedDecisionModel(report: (status: ModelStatusSnapshot) => void = sendStatusToUi): ReportedModel {
    return new ReportedModel(createDecisionModel(DECISION_MODEL), report);
}

function sendStatusToUi(status: ModelStatusSnapshot): void {
    const update: RuntimeRequest = { type: "placid:status-update", status };
    chrome.runtime.sendMessage(update).catch(() => {}); // fails when no popup or options page is open
}
