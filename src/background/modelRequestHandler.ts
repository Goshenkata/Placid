import { createPipeline } from "../pipeline/createPipeline.ts";
import type { ModelRequest, PlacidSettings, ShouldHideResponse, StatusResponse } from "../shared/protocol.ts";
import { errorMessage } from "../utils/errorMessage.ts";
import type { ReportedModel } from "./reportedModel.ts";

/** Answers what web pages and the UI ask about filtering and the model. */
export class ModelRequestHandler {
    private readonly d1: ReportedModel;

    constructor(d1: ReportedModel) {
        this.d1 = d1;
    }

    async answer(request: ModelRequest, settings: PlacidSettings): Promise<ShouldHideResponse | StatusResponse> {
        try {
            switch (request.type) {
                case "placid:should-hide": {
                    const pipeline = await createPipeline(settings, () => this.d1.load());
                    return { ok: true, hide: await pipeline.shouldHide(request.text) };
                }
                case "placid:load-model":
                    await this.d1.retry();
                    return { ok: true, status: await this.d1.getStatus() };
                case "placid:get-status":
                    return { ok: true, status: await this.d1.getStatus() };
            }
        } catch (error) {
            return { ok: false, error: errorMessage(error) };
        }
    }
}
