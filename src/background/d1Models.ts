import { D1OmniModel } from "../models/discriminative/d1OmniModel.ts";
import type { ModelQuantization, ModelStatusSnapshot, RuntimeRequest } from "../shared/protocol.ts";
import { ReportedModel } from "./reportedModel.ts";

export type D1Models = Record<ModelQuantization, ReportedModel>;

/** d1-omni in both sizes. Nothing is downloaded or loaded until someone calls load(). */
export function createD1Models(): D1Models {
    return {
        q4: new ReportedModel(new D1OmniModel("q4"), "q4", sendStatusToUi),
        q8: new ReportedModel(new D1OmniModel("q8"), "q8", sendStatusToUi),
    };
}

function sendStatusToUi(status: ModelStatusSnapshot): void {
    const update: RuntimeRequest = { type: "placid:status-update", status };
    chrome.runtime.sendMessage(update).catch(() => {}); // fails when no popup or options page is open
}
