import {loadLlm, type LlmConfig} from '../models/llm/llm.ts';
import type {LlmSession} from '../models/modelTypes.ts';
import type {Article, ClassificationResult, IClassifier} from './classificationTypes.ts';
import {ARTICLE_CLASSIFICATION_PROMPT} from './articleClassificationPrompt.ts';

export class LlmClassifier implements IClassifier {
    private readonly llm: LlmSession;

    constructor(llm: LlmSession) {
        this.llm = llm;
    }

    static async create(config: LlmConfig): Promise<LlmClassifier> {
        return new LlmClassifier(await loadLlm(config));
    }

    async dispose(): Promise<void> {
        await this.llm.dispose();
    }

    async classify(filterPrompt: string, articles: readonly Article[]): Promise<ClassificationResult[]> {
        const filter = filterPrompt.trim();
        if (!filter) throw new Error('A filter prompt is required');

        const results: ClassificationResult[] = [];
        // Sequential inference bounds work for the loaded model.
        for (const article of articles) {
            const text = [article.title.trim(), article.body.trim()].filter(Boolean).join('\n\n');
            let shouldHide = false;
            if (text) {
                const reply = await this.llm.complete([
                    {role: 'system', content: ARTICLE_CLASSIFICATION_PROMPT},
                    {role: 'user', content: JSON.stringify({filter, article: text})},
                ]);
                shouldHide = parseDecision(reply);
            }
            results.push({articleId: article.id, shouldHide});
        }
        return results;
    }
}

function parseDecision(reply: string): boolean {
    const json = reply.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1');
    let decision: unknown;
    try {
        decision = JSON.parse(json);
    } catch {
        throw new Error('LLM must return JSON with only a boolean shouldHide');
    }
    if (!decision || typeof decision !== 'object' || Array.isArray(decision)
        || Object.keys(decision).length !== 1
        || !('shouldHide' in decision) || typeof decision.shouldHide !== 'boolean') {
        throw new Error('LLM must return JSON with only a boolean shouldHide');
    }
    return decision.shouldHide;
}
