/** Longest piece of text we send to a model at once, in characters. */
const MAX_PIECE_LENGTH = 500;

/** Where we may cut a text, best place first. A grapheme is one visible character, so emoji stay whole. */
const CUT_BETWEEN = ["sentence", "word", "grapheme"] as const;

/** Splits a long text into pieces of at most `maxLength` characters. A short text comes back as one piece. */
export function splitText(
    text: string,
    maxLength = MAX_PIECE_LENGTH,
    [cutBetween, ...smallerCuts]: readonly (typeof CUT_BETWEEN)[number][] = CUT_BETWEEN,
): string[] {
    if (text.length <= maxLength || !cutBetween) return [text];

    const pieces: string[] = [];
    let piece = "";
    for (const { segment } of new Intl.Segmenter(undefined, { granularity: cutBetween }).segment(text)) {
        if (piece && piece.length + segment.length > maxLength) {
            pieces.push(piece);
            piece = "";
        }
        if (segment.length > maxLength) {
            pieces.push(...splitText(segment, maxLength, smallerCuts)); // e.g. a long sentence: cut between its words
        } else {
            piece += segment;
        }
    }
    if (piece) pieces.push(piece);
    return pieces;
}
