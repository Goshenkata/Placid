import type { Fragment } from "../fragmentation/htmlFragmenter.ts";

/** Marks blurred text; src/content.css does the blurring with ::highlight(). */
export const HIGHLIGHT_NAME = "placid-hidden";

/** Blurs only the text of these fragments, and nothing else. Leaves the page's HTML alone, so sites like React's don't break. */
export function blurTexts(fragments: Fragment[]): void {
    CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(...fragments.flatMap((fragment) => fragment.ranges)));
}

/** Is this point of the screen on the text of the fragment? */
export function isOnText(fragment: Fragment, x: number, y: number): boolean {
    return fragment.ranges.some((staticRange) => {
        const textNode = staticRange.startContainer as Text;
        if (staticRange.endOffset > textNode.length) return false; // the site just shortened this text

        const range = document.createRange(); // only a normal range knows where it is on the screen
        range.setStart(textNode, staticRange.startOffset);
        range.setEnd(textNode, staticRange.endOffset);
        return Array.from(range.getClientRects()).some(
            (line) => x >= line.left && x <= line.right && y >= line.top && y <= line.bottom,
        );
    });
}
