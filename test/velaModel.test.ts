import { test } from "node:test";
import assert from "node:assert/strict";
import { VelaModel } from "../src/models/discriminative/velaModel.ts";

type FakeFile = (inputs: object) => Promise<object>;
type ModelFile = { name: string; dtype: string };
type ModelSource = { repo: string; files: ModelFile[] };
type TestableVelaModel = Pick<VelaModel, keyof VelaModel> & {
    chooseSource: () => Promise<ModelSource>;
    loadFile: (repo: string, config: object, file: ModelFile) => Promise<FakeFile>;
    loadSplitModel: (source: ModelSource, config: object) => Promise<FakeFile>;
};

function createTestModel(): TestableVelaModel {
    return new VelaModel() as unknown as TestableVelaModel;
}

function createTestModelOnGpu(gpuFeatures: string[]): TestableVelaModel {
    const requestAdapter = async () => ({ features: new Set(gpuFeatures) });
    Object.defineProperty(globalThis, "navigator", { value: { gpu: { requestAdapter } }, configurable: true });
    const model = createTestModel();
    model.runsOnGpu = async () => true;
    return model;
}

test("a GPU with 16-bit floats gets our faster file", async () => {
    const source = await createTestModelOnGpu(["shader-f16"]).chooseSource();
    assert.deepEqual(source, { repo: "Goshenkata/vela3.1-pico-150m-ONNX-fast", files: [{ name: "model", dtype: "fp16" }] });
});

test("a GPU without 16-bit floats gets the original file", async () => {
    const source = await createTestModelOnGpu([]).chooseSource();
    assert.deepEqual(source, { repo: "gia-uh/vela3.1-pico-150m-ONNX", files: [{ name: "model", dtype: "fp32" }] });
});

test("the CPU gets the smaller encoder and the head", async () => {
    const model = createTestModel();
    model.runsOnGpu = async () => false;
    const { repo, files } = await model.chooseSource();
    assert.equal(repo, "gia-uh/vela3.1-pico-150m-ONNX");
    assert.deepEqual(files.map(({ name }) => name), ["encoder_q8_xdown", "head"]);
});

test("on the CPU, the head gets the encoder's output and the positions", async () => {
    const received: Record<string, object> = {};
    const model = createTestModel();
    model.loadFile = async (_repo, _config, file) => async (inputs) => {
        received[file.name] = inputs;
        return file.name === "head" ? { logits: "scores" } : { hidden: "vectors" };
    };

    const forward = await model.loadSplitModel({ repo: "repo", files: [{ name: "encoder_q8_xdown", dtype: "fp32" }, { name: "head", dtype: "fp32" }] }, {});
    assert.deepEqual(await forward({ input_ids: "ids", attention_mask: "mask", q_pos: "position" }), { logits: "scores" });
    assert.deepEqual(received, {
        encoder_q8_xdown: { input_ids: "ids", attention_mask: "mask" },
        head: { q_pos: "position", hidden: "vectors" },
    });
});
