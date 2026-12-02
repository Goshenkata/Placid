import type {PretrainedModelOptions} from '@huggingface/transformers';
import type {LlmSession} from '../modelTypes.ts';

/** Settings for a compatible ONNX chat model. The runtime chooses a device unless one is supplied. */
export type LlmConfig = Pick<PretrainedModelOptions, 'device' | 'dtype'> & {
    modelId: string;
};

/** Downloads and caches a local LLM, returning a reusable text-completion session. */
export async function loadLlm({
    modelId,
    dtype = 'q8',
    ...options
}: LlmConfig): Promise<LlmSession> {
    if (typeof modelId !== 'string' || !modelId.trim()) {
        throw new Error('An LLM model ID is required');
    }
    const {pipeline} = await import('@huggingface/transformers');
    const generator = await pipeline('text-generation', modelId.trim(), {dtype, ...options});

    return {
        async complete(messages) {
            const output = await generator(messages, {max_new_tokens: 32, do_sample: false});
            const reply = output[0]?.generated_text.at(-1);
            if (reply?.role !== 'assistant' || typeof reply.content !== 'string') {
                throw new Error('LLM returned no assistant text');
            }
            return reply.content;
        },
        async dispose() {
            await generator.dispose();
        },
    };
}
