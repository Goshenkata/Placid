import { test } from "node:test";
import assert from "node:assert/strict";
import { gpuSupports16BitFloats, hasGpuAdapter } from "../src/utils/webgpu.ts";

// Pretends to be the browser: navigator.gpu.requestAdapter() returns `adapter`.
function fakeNavigator(gpu: unknown) {
    Object.defineProperty(globalThis, "navigator", { value: { gpu }, configurable: true });
}

test("no WebGPU at all", async () => {
    fakeNavigator(undefined);
    assert.equal(await hasGpuAdapter(), false);
});

test("WebGPU without an adapter", async () => {
    fakeNavigator({ requestAdapter: async () => null });
    assert.equal(await hasGpuAdapter(), false);
});

test("a software fallback adapter (SwiftShader) is not a GPU", async () => {
    fakeNavigator({ requestAdapter: async () => ({ info: { isFallbackAdapter: true } }) });
    assert.equal(await hasGpuAdapter(), false);
});

test("an empty first answer is asked again", async () => {
    const answers = [null, { info: { isFallbackAdapter: false } }];
    fakeNavigator({ requestAdapter: async () => answers.shift() });
    assert.equal(await hasGpuAdapter(), true);
});

test("a real GPU adapter", async () => {
    fakeNavigator({ requestAdapter: async () => ({ info: { isFallbackAdapter: false } }) });
    assert.equal(await hasGpuAdapter(), true);
});

test("16-bit floats: only when the adapter lists shader-f16", async () => {
    fakeNavigator({ requestAdapter: async () => ({ features: new Set(["shader-f16"]) }) });
    assert.equal(await gpuSupports16BitFloats(), true);

    fakeNavigator({ requestAdapter: async () => ({ features: new Set() }) });
    assert.equal(await gpuSupports16BitFloats(), false);

    fakeNavigator(undefined);
    assert.equal(await gpuSupports16BitFloats(), false);
});
