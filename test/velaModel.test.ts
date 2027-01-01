import { test } from "node:test";
import assert from "node:assert/strict";
import { VelaModel } from "../src/models/discriminative/velaModel.ts";

type FakeFile = (inputs: object) => Promise<object>;
type TestableVelaModel = Pick<VelaModel, keyof VelaModel> & {
    chooseFiles: () => Promise<string[]>;
    loadFile: (config: object, file: string) => Promise<FakeFile>;
    loadSplitModel: (config: object) => Promise<FakeFile>;
};

function createTestModel(): TestableVelaModel {
    return new VelaModel() as unknown as TestableVelaModel;
}

test("a GPU gets the whole model, the CPU the smaller encoder and the head", async () => {
    const model = createTestModel();
    model.runsOnGpu = async () => true;
    assert.deepEqual(await model.chooseFiles(), ["model"]);
    model.runsOnGpu = async () => false;
    assert.deepEqual(await model.chooseFiles(), ["encoder_q8_xdown", "head"]);
});

test("on the CPU, the head gets the encoder's output and the positions", async () => {
    const received: Record<string, object> = {};
    const model = createTestModel();
    model.loadFile = async (_config, file) => async (inputs) => {
        received[file] = inputs;
        return file === "head" ? { logits: "scores" } : { hidden: "vectors" };
    };

    const forward = await model.loadSplitModel({});
    assert.deepEqual(await forward({ input_ids: "ids", attention_mask: "mask", q_pos: "position" }), { logits: "scores" });
    assert.deepEqual(received, {
        encoder_q8_xdown: { input_ids: "ids", attention_mask: "mask" },
        head: { q_pos: "position", hidden: "vectors" },
    });
});
