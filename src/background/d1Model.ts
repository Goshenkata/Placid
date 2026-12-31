import { D1OmniModel } from "../models/discriminative/d1OmniModel.ts";
import type { ModelStatusSnapshot, RuntimeRequest } from "../shared/protocol.ts";
import { ReportedModel } from "./reportedModel.ts";

/** d1-omni in its small q4 version. Nothing is downloaded or loaded until someone calls load(). */
export function createD1Model(report: (status: ModelStatusSnapshot) => void = sendStatusToUi): ReportedModel {
    return new ReportedModel(new D1OmniModel("q4"), report);
}

function sendStatusToUi(status: ModelStatusSnapshot): void {
    const update: RuntimeRequest = { type: "placid:status-update", status };
    chrome.runtime.sendMessage(update).catch(() => {}); // fails when no popup or options page is open
}
