import { test } from "node:test";
import assert from "node:assert/strict";
import { VelaModel } from "../src/models/discriminative/velaModel.ts";

type TestableVelaModel = Pick<VelaModel, keyof VelaModel> & { chooseFiles: () => Promise<string[]> };

function createTestModel(hasGpu: boolean): TestableVelaModel {
    const model = new VelaModel() as unknown as TestableVelaModel;
    model.runsOnGpu = async () => hasGpu;
    return model;
}

test("a GPU gets the whole model in one file", async () => {
    assert.deepEqual(await createTestModel(true).chooseFiles(), ["model"]);
});

test("the CPU gets the smaller encoder and the head", async () => {
    assert.deepEqual(await createTestModel(false).chooseFiles(), ["encoder_q8_xdown", "head"]);
});
