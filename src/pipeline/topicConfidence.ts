import type { ScoringSession } from "../models/modelTypes.ts";
import { normalizeTopic } from "../shared/topicPrompt.ts";

/**
 * The model finds almost every text similar to every topic: even a "Read more" button scores high for "politics".
 * So we also compare each text with "something", which is no real topic. "Read more" scores high there too, so it stays visible.
 * A real politics article fits "politics" better than "something", so it is hidden.
 */
const BASELINE_TOPIC = "something";

/** How far a topic must beat the baseline to go from 50% to 73% confidence. Measured with EmbeddingGemma 2 (q4). */
const SIMILARITY_SCALE = 0.0137;

/** How sure the embedding model is that the text is about the topic: 0 to 1, where 0.5 means that it fits "something" just as well. */
export async function topicConfidence(embeddingModel: ScoringSession, text: string, topic: string): Promise<number> {
    const descriptions = [topicDescription(topic), topicDescription(BASELINE_TOPIC)];
    const [similarity, baselineSimilarity] = await embeddingModel.score(text, descriptions); // the session caches the vectors
    return 1 / (1 + Math.exp((baselineSimilarity - similarity) / SIMILARITY_SCALE));
}

function topicDescription(topic: string): string {
    return `A text about ${normalizeTopic(topic)}`;
}
