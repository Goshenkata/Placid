import { test } from "node:test";
import assert from "node:assert/strict";
import { createPipeline } from "../src/pipeline/createPipeline.ts";
import { DEFAULT_SETTINGS, type IntelligenceMode } from "../src/shared/protocol.ts";

const MODES: IntelligenceMode[] = ["best-speed", "better-intelligence", "best-intelligence"];

for (const intelligenceMode of MODES) {
    test(`${intelligenceMode} filters with the user's rules and threshold`, async () => {
        const rules = [{ id: "1", label: "Sports", question: "sports?", enabled: true }];
        const settings = { ...DEFAULT_SETTINGS, intelligenceMode, rules, threshold: 0.9 };
        const loadD1 = async () => ({ score: async (text: string) => (text === "football" ? 0.95 : 0.8) });

        const pipeline = await createPipeline(settings, loadD1);
        assert.equal(await pipeline.shouldHide("football"), true);
        assert.equal(await pipeline.shouldHide("chess club"), false);
    });
}
