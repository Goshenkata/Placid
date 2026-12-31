import type { ForwardedRequest, ModelStatusSnapshot, ShouldHideResponse, StatusResponse } from "../shared/protocol.ts";
import { createD1Model } from "./d1Model.ts";
import { ModelRequestHandler } from "./modelRequestHandler.ts";

export type WorkerRequest = ForwardedRequest & { id: number };
export type WorkerReply = { id: number; response: ShouldHideResponse | StatusResponse } | { status: ModelStatusSnapshot };

function reply(message: WorkerReply) {
    self.postMessage(message);
}

const handler = new ModelRequestHandler(createD1Model((status) => reply({ status })));

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
    const { id, request, settings } = data;
    reply({ id, response: await handler.answer(request, settings) });
};
