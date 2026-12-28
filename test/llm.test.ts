import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadLlm} from '../src/models/llm/llm.ts';
import type {LlmMessage} from '../src/models/modelTypes.ts';

const messages: LlmMessage[] = [{role: 'user', content: 'Classify this article.'}];

test('changes the local model and runtime settings through configuration', async t => {
    let disposed = false;
    const generator = Object.assign(async (input: LlmMessage[], options: unknown) => {
        assert.deepEqual(input, messages);
        assert.deepEqual(options, {max_new_tokens: 32, do_sample: false});
        return [{generated_text: [...input, {role: 'assistant', content: '{"shouldHide":true}'}]}];
    }, {dispose: async () => { disposed = true; }});
    t.mock.module('@huggingface/transformers', {exports: {pipeline: async (...args: unknown[]) => {
        assert.deepEqual(args, ['text-generation', 'onnx-community/Qwen2.5-1.5B-Instruct', {device: 'webgpu', dtype: 'q4'}]);
        return generator;
    }}});

    const session = await loadLlm({
        modelId: 'onnx-community/Qwen2.5-1.5B-Instruct', device: 'webgpu', dtype: 'q4',
    });
    assert.equal(await session.complete(messages), '{"shouldHide":true}');
    await session.dispose();
    assert.equal(disposed, true);
});

test('rejects a missing assistant reply', async t => {
    const generator = Object.assign(async () => [{generated_text: messages}], {dispose: async () => {}});
    t.mock.module('@huggingface/transformers', {exports: {pipeline: async () => generator}});
    const session = await loadLlm({modelId: 'test/chat-model'});
    try {
        await assert.rejects(session.complete(messages), /no assistant text/);
    } finally {
        await session.dispose();
    }
});

test('propagates model download and loading failures', async t => {
    t.mock.module('@huggingface/transformers', {exports: {pipeline: async () => {throw new Error('Download failed');}}});
    await assert.rejects(loadLlm({modelId: 'test/chat-model'}), /Download failed/);
});

for (const [label, modelId] of [['empty', ''], ['whitespace-only', '   ']]) {
    test(`rejects ${label} model IDs instead of selecting a fallback`, async t => {
        let loads = 0;
        t.mock.module('@huggingface/transformers', {exports: {pipeline: async () => { loads++; }}});
        await assert.rejects(loadLlm({modelId}), /model ID is required/);
        assert.equal(loads, 0);
    });
}
