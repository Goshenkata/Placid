import type { RuntimeRequest, ShouldHideResponse } from "../shared/protocol.ts";
import type { Pipeline } from "./pipeline.ts";

/** Used by web pages, which can't run models: asks the background, where the real pipeline runs. */
export class RemotePipeline implements Pipeline {
    async shouldHide(text: string): Promise<boolean> {
        const request: RuntimeRequest = { type: "placid:should-hide", text };
        const response = (await chrome.runtime.sendMessage(request)) as ShouldHideResponse;
        if (!response.ok) throw new Error(response.error);
        return response.hide;
    }
}
