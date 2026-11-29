import { test } from "node:test";
import assert from "node:assert/strict";

// Checks our patch (patches/@huggingface+transformers+*.patch): in the web build, one failed load or run must not fail later ones.
// Uses the web build the extension bundles, with real ONNX Runtime and a tiny hand-made model; no network or GPU.

// Pretend to be a web worker while the web build loads, so it takes its browser path (where the bug was).
globalThis.self = Object.create({ constructor: { name: "DedicatedWorkerGlobalScope" } });
const nodeRelease = process.release;
Object.defineProperty(process, "release", { value: { name: "not-node" }, configurable: true });
const webBuild = new URL("../node_modules/@huggingface/transformers/dist/transformers.web.js", import.meta.url).href;
const { env, PreTrainedModel, PretrainedConfig, Tensor } = await import(webBuild);
Object.defineProperty(process, "release", { value: nodeRelease, configurable: true });

env.useBrowserCache = env.useWasmCache = false;
env.backends.onnx.wasm.wasmPaths = undefined; // ONNX Runtime's .wasm from node_modules, not a CDN
env.fetch = async (url: string) => {
    if (!String(url).endsWith(".onnx")) return new Response("", { status: 404 });
    return new Response(String(url).includes("broken") ? new Uint8Array([1, 2, 3, 4]) : identityModel());
};

const loadModel = (repo: string) =>
    PreTrainedModel.from_pretrained(repo, { config: new PretrainedConfig({ model_type: "bert" }), dtype: "fp32", device: "wasm" });
const runModel = (model: any, length: number) => model({ x: new Tensor("float32", new Float32Array(length), [length]) });

test("a failed model load doesn't fail the next load", async () => {
    await assert.rejects(loadModel("test/broken"), /protobuf parsing failed/);
    await loadModel("test/good");
});

test("a failed run doesn't fail the next run", async () => {
    const model = await loadModel("test/good");
    await assert.rejects(runModel(model, 3), /invalid dimensions/); // the model takes exactly 1 number
    const { y } = await runModel(model, 1);
    assert.deepEqual(y.dims, [1]);
});

/** ONNX model `y = x` for a float32 tensor of shape [1], written as raw protobuf bytes. */
function identityModel(): Uint8Array<ArrayBuffer> {
    const varint = (n: number) => {
        const bytes = [];
        for (; n > 127; n >>>= 7) bytes.push((n & 127) | 128);
        return [...bytes, n];
    };
    const number = (field: number, n: number) => [...varint(field << 3), ...varint(n)];
    const message = (field: number, bytes: number[]) => [...varint((field << 3) | 2), ...varint(bytes.length), ...bytes];
    const text = (field: number, s: string) => message(field, [...new TextEncoder().encode(s)]);

    const floatOfShape1 = message(1, [...number(1, 1), ...message(2, message(1, number(1, 1)))]); // TypeProto: float32, dims [1]
    const valueInfo = (name: string) => [...text(1, name), ...message(2, floatOfShape1)];
    const identityNode = [...text(1, "x"), ...text(2, "y"), ...text(4, "Identity")];
    const graph = [...message(1, identityNode), ...text(2, "identity"), ...message(11, valueInfo("x")), ...message(12, valueInfo("y"))];
    return new Uint8Array([...number(1, 8), ...message(7, graph), ...message(8, number(2, 13))]); // IR version 8, opset 13
}
