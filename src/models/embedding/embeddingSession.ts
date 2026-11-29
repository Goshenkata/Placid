import type { ScoringSession } from "../modelTypes";

/** A loaded embedding model that scores texts against rules by cosine similarity. Shell: not implemented yet. */
export class EmbeddingSession implements ScoringSession {
    async score(_text: string, _rule: string): Promise<number> {
        throw new Error("EmbeddingSession.score() is not implemented yet.");
    }
}
