import { test } from "node:test";
import assert from "node:assert/strict";
import { TransformersModel } from "../src/models/transformersModel.ts";

// The smallest model: always cached, and its session is just a string.
class FakeModel extends TransformersModel<string> {
    protected async modelFilesInBrowserCache(): Promise<boolean> {
        return true;
    }
    protected async createSession(): Promise<string> {
        return "session";
    }
}

function fakeNavigator(requestAdapter: () => Promise<unknown>) {
    Object.defineProperty(globalThis, "navigator", { value: { gpu: { requestAdapter } }, configurable: true });
    (TransformersModel as unknown as { gpuCheck: Promise<boolean> | null }).gpuCheck = null; // the check is shared by all models
}

test("a failed GPU check is asked again on the next load", async () => {
    fakeNavigator(async () => {
        throw new Error("GPU process crashed");
    });
    const model = new FakeModel();
    await assert.rejects(model.load(), /GPU process crashed/);

    Object.defineProperty(globalThis, "navigator", { value: { gpu: undefined }, configurable: true });
    assert.equal(await model.load(), "session");
});

test("a slow checkState doesn't overwrite the result of load", async () => {
    fakeNavigator(async () => null);
    const model = new FakeModel() as unknown as Pick<FakeModel, keyof FakeModel> & {
        modelFilesInBrowserCache: () => Promise<boolean>;
    };
    let finishSlowCheck = (_cached: boolean) => {};
    model.modelFilesInBrowserCache = () => new Promise<boolean>((resolve) => (finishSlowCheck = resolve));
    const check = model.checkState();

    model.modelFilesInBrowserCache = async () => true;
    await model.load();
    finishSlowCheck(false);

    assert.equal(await check, "ready");
    assert.equal(model.state, "ready");
});
