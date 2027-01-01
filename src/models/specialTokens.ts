/** Changes `<|name|>` to `<¦name¦>`, so page text can't fake a model's special tokens. */
export function escapeSpecialTokens(text: string): string {
    return text.replace(/<\|([A-Za-z0-9_]+)\|>/g, "<¦$1¦>");
}
