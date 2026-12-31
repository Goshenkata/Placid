import type { Fragment } from "../fragmentation/htmlFragmenter.ts";

/** Marks blurred text; src/content.css does the blurring with ::highlight(). */
export const HIGHLIGHT_NAME = "placid-hidden";

/** Blurs only the text of these fragments, and nothing else. Leaves the page's HTML alone, so sites like React's don't break. */
export function blurTexts(fragments: Fragment[]): void {
    CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(...fragments.flatMap((fragment) => fragment.ranges)));
}

/** The blurred characters at this point of the screen. */
export function blurredRangesAt(x: number, y: number): AbstractRange[] {
    return CSS.highlights.highlightsFromPoint(x, y).flatMap((hit) => hit.ranges);
}

// TypeScript doesn't know this function yet. It needs Chrome 140 or Firefox 150, see manifest.json.
declare global {
    interface HighlightRegistry {
        highlightsFromPoint(x: number, y: number): { ranges: AbstractRange[] }[];
    }
}
