import { test } from "node:test";
import assert from "node:assert/strict";
import { D1OmniModel } from "../src/models/discriminative/d1OmniModel.ts";
import type { ScoringSession } from "../src/models/modelTypes.ts";

// These tests replace the private download/cache methods, so nothing touches the network or GPU.
const fakeSession: ScoringSession = { score: async () => [0.5] };

type TestableD1OmniModel = Pick<D1OmniModel, keyof D1OmniModel> & {
    modelFilesInBrowserCache: () => Promise<boolean>;
    downloadAndLoad: () => Promise<ScoringSession>;
    progressListeners: Set<(percent: number) => void>;
    needsDownload: boolean;
    reportProgress: (file: string, info: object) => void;
    loadedModels: Array<{ dispose: () => Promise<unknown> }>;
    chooseSource: () => Promise<{ repo: string; files: Array<{ name: string; dtype: string }> }>;
};

function createTestModel(dtype?: "q4" | "q8"): TestableD1OmniModel {
    return new D1OmniModel(dtype) as unknown as TestableD1OmniModel;
}

function createTestModelOnGpu(gpuFeatures: string[], dtype?: "q4" | "q8"): TestableD1OmniModel {
    const requestAdapter = async () => ({ features: new Set(gpuFeatures) });
    Object.defineProperty(globalThis, "navigator", { value: { gpu: { requestAdapter } }, configurable: true });
    const model = createTestModel(dtype);
    model.runsOnGpu = async () => true;
    return model;
}

test("checkState replaces unknown with what's in the cache", async () => {
    const cached = createTestModel();
    cached.modelFilesInBrowserCache = async () => true;
    assert.equal(cached.state, "unknown");
    assert.equal(await cached.checkState(), "downloaded");

    const notCached = createTestModel();
    notCached.modelFilesInBrowserCache = async () => false;
    assert.equal(await notCached.checkState(), "not-downloaded");
});

test("concurrent load() calls share one load", async () => {
    const model = createTestModel();
    let loads = 0;
    model.downloadAndLoad = async () => {
        loads++;
        return fakeSession;
    };

    const sessions = await Promise.all([model.load(), model.load(), model.load()]);

    assert.equal(loads, 1);
    assert.ok(sessions.every((session) => session === fakeSession));
    assert.equal(model.state, "ready");
});

test("a failed load sets error, and the next load() tries again", async () => {
    const model = createTestModel();
    model.downloadAndLoad = async () => {
        throw new Error("network down");
    };
    await assert.rejects(model.load(), /network down/);
    assert.equal(model.state, "error");

    model.downloadAndLoad = async () => fakeSession;
    assert.equal(await model.load(), fakeSession);
    assert.equal(model.state, "ready");
});

test("every waiting load() caller gets progress", async () => {
    const model = createTestModel();
    model.downloadAndLoad = async () => {
        await new Promise((resolve) => setTimeout(resolve, 0)); // real progress comes after a network wait
        for (const listener of model.progressListeners) listener(50); // what transformers.js's progress does
        return fakeSession;
    };
    const first: number[] = [];
    const second: number[] = [];

    await Promise.all([model.load((percent: number) => first.push(percent)), model.load((percent: number) => second.push(percent))]);

    assert.deepEqual(first, [50]);
    assert.deepEqual(second, [50]);
    assert.equal(model.progressListeners.size, 0); // removed once load() returns
});

test("progress adds up the bytes of every file being loaded", () => {
    const model = createTestModel();
    const percents: number[] = [];
    model.progressListeners.add((percent: number) => percents.push(percent));
    model.needsDownload = true;
    const embedTokens = (info: object) => model.reportProgress("embed_tokens", info);
    const decision = (info: object) => model.reportProgress("decision", info);

    embedTokens({ status: "progress_total", loaded: 0, total: 100 });
    decision({ status: "progress_total", loaded: 0, total: 300 });
    embedTokens({ status: "progress_total", loaded: 100, total: 100 }); // first file done: 100 of 400 bytes
    assert.equal(percents.at(-1), 25);
    assert.equal(model.state, "downloading");

    decision({ status: "progress_total", loaded: 0, total: 900 }); // decision's big part starts: total grows, percent would dip to 10
    assert.equal(percents.at(-1), 25); // never reported lower

    decision({ status: "progress_total", loaded: 900, total: 900 });
    assert.equal(percents.at(-1), 100);
    assert.equal(model.state, "loading"); // downloaded, now loading into memory
});

test("checkState says not-downloaded when the cache check fails (offline)", async () => {
    const model = createTestModel();
    model.modelFilesInBrowserCache = async () => {
        throw new Error("fetch failed");
    };
    assert.equal(await model.checkState(), "not-downloaded");
});

test("a failed load frees the files it already loaded", async () => {
    const model = createTestModel();
    let disposed = 0;
    model.downloadAndLoad = async () => {
        model.loadedModels.push({ dispose: async () => disposed++ }); // one file loaded...
        throw new Error("second file failed"); // ...then the other failed
    };
    await assert.rejects(model.load(), /second file failed/);
    assert.equal(disposed, 1);
    assert.deepEqual(model.loadedModels, []);
});

test("a GPU with 16-bit floats gets our faster file", async () => {
    const { repo, files } = await createTestModelOnGpu(["shader-f16"]).chooseSource();
    assert.equal(repo, "Goshenkata/d1-omni-600M-ONNX-fast");
    assert.deepEqual(files, [{ name: "model", dtype: "q4f16" }]);
});

test("a GPU without 16-bit floats, and q8, get the original file", async () => {
    const olderGpu = await createTestModelOnGpu([]).chooseSource();
    assert.deepEqual(olderGpu, { repo: "onnx-community/d1-omni-600M-ONNX", files: [{ name: "model", dtype: "q4" }] });

    const q8 = await createTestModelOnGpu(["shader-f16"], "q8").chooseSource();
    assert.deepEqual(q8, { repo: "onnx-community/d1-omni-600M-ONNX", files: [{ name: "model", dtype: "q8" }] });
});

test("the CPU gets the original split files", async () => {
    const model = createTestModel();
    model.runsOnGpu = async () => false;
    const { repo, files } = await model.chooseSource();
    assert.equal(repo, "onnx-community/d1-omni-600M-ONNX");
    assert.deepEqual(files.map(({ name }) => name), ["embed_tokens", "decision"]);
});
