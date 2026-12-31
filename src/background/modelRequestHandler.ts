import { createPipeline } from "../pipeline/createPipeline.ts";
import type { ModelRequest, PlacidSettings, ShouldHideResponse, StatusResponse } from "../shared/protocol.ts";
import { errorMessage } from "../utils/errorMessage.ts";
import type { D1Models } from "./d1Models.ts";

/** Answers what web pages and the UI ask about filtering and the model. */
export class ModelRequestHandler {
    private readonly d1Models: D1Models;

    constructor(d1Models: D1Models) {
        this.d1Models = d1Models;
    }

    async answer(request: ModelRequest, settings: PlacidSettings): Promise<ShouldHideResponse | StatusResponse> {
        const d1 = this.d1Models[settings.dtype];
        try {
            switch (request.type) {
                case "placid:should-hide": {
                    const pipeline = await createPipeline(settings, () => d1.load());
                    return { ok: true, hide: await pipeline.shouldHide(request.text) };
                }
                case "placid:load-model":
                    await d1.retry();
                    return { ok: true, status: await d1.getStatus() };
                case "placid:get-status":
                    return { ok: true, status: await d1.getStatus() };
                case "placid:set-dtype": // the new dtype may not be saved yet, so we take it from the request
                    return { ok: true, status: await this.d1Models[request.dtype].getStatus() };
            }
        } catch (error) {
            return { ok: false, error: errorMessage(error) };
        }
    }
}
