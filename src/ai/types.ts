export interface Article {
    id: string;
    title: string;
    body: string;
}

export interface ClassificationResult {
    articleId: string;
    shouldHide: boolean;
    /** Included only when the model provides a numeric score. */
    confidence?: number;
}
