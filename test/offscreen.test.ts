import { test } from "node:test";
import assert from "node:assert/strict";
import type { WorkerRequest, WorkerReply } from "../src/background/modelWorker.ts";
import { DEFAULT_SETTINGS, type ForwardedRequest } from "../src/shared/protocol.ts";

test("routes concurrent worker replies and releases waiting requests on failure", async (t) => {
    const workers: FakeWorker[] = [];
    class FakeWorker {
        requests: WorkerRequest[] = [];
        onmessage!: (event: { data: WorkerReply }) => void;
        onerror!: () => void;
        constructor() { workers.push(this); }
        postMessage(request: WorkerRequest) { this.requests.push(request); }
        terminate() {}
    }

    type Listener = (message: ForwardedRequest, sender: unknown, reply: (value: unknown) => void) => boolean;
    let receive: Listener;
    const runtime = {
        getURL: (path: string) => path,
        onMessage: { addListener: (listener: Listener) => { receive = listener; } },
    };
    Object.assign(globalThis, { chrome: { runtime }, Worker: FakeWorker });
    t.after(() => {
        Reflect.deleteProperty(globalThis, "chrome");
        Reflect.deleteProperty(globalThis, "Worker");
    });
    await import("../src/background/offscreen.ts");

    function ask(text: string) {
        const request = { type: "placid:should-hide", text } as const;
        return new Promise((resolve) => {
            assert.equal(receive({ type: "placid:forwarded", request, settings: DEFAULT_SETTINGS }, {}, resolve), true);
        });
    }

    const first = ask("first");
    const second = ask("second");
    const worker = workers[0];
    const response = { ok: true, hide: true } as const;
    worker.onmessage({ data: { id: worker.requests[1].id, response } });
    worker.onerror();
    assert.deepEqual(await second, response);
    assert.deepEqual(await first, { ok: false, error: "Could not run the filter." });

    const retry = ask("retry");
    assert.equal(workers.length, 2);
    workers[1].onmessage({ data: { id: workers[1].requests[0].id, response } });
    assert.deepEqual(await retry, response);
});
