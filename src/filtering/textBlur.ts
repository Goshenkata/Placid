import { closestBlock, type Fragment } from "../fragmentation/htmlFragmenter.ts";

/** Marks blurred text; src/content.css does the blurring with ::highlight(). */
export const HIGHLIGHT_NAME = "placid-hidden";

const PICTURES = "img, svg, video, canvas";

/** Chrome shows highlighted text in its own colors in high contrast mode, so our blur would not hide it. */
export function canBlurTexts(): boolean {
    return !matchMedia("(forced-colors: active)").matches;
}

/** Blurs only the text of these fragments, and nothing else. Leaves the page's HTML alone, so sites like React's don't break. */
export function blurTexts(fragments: Fragment[]): void {
    CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(...fragments.flatMap((fragment) => fragment.ranges)));
}

/** The blurred characters the user clicked on. */
export function clickedBlurredRanges(click: PointerEvent): AbstractRange[] {
    const isKeyboardClick = !click.pointerType; // Enter on a link is a click without a mouse, and without a position
    if (isKeyboardClick) {
        const blurredRanges = Array.from(CSS.highlights.get(HIGHLIGHT_NAME) ?? []);
        return blurredRanges.filter((range) => (click.target as Element).contains(range.startContainer));
    }
    return CSS.highlights.highlightsFromPoint(click.clientX, click.clientY).flatMap((hit) => hit.ranges);
}

/** The pictures between the first and the last word of a fragment, which a highlight can't blur. */
export function picturesInside({ element, ranges }: Fragment): Element[] {
    const firstText = ranges[0].startContainer;
    const lastText = ranges[ranges.length - 1].startContainer;
    return Array.from(element.querySelectorAll(PICTURES)).filter(
        (picture) =>
            isBefore(firstText, picture) &&
            isBefore(picture, lastText) &&
            closestBlock(picture.parentElement!, element) === element, // not in another block inside this one
    );
}

function isBefore(first: Node, second: Node): boolean {
    return (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

// TypeScript doesn't know this function yet. It needs Chrome 140 or Firefox 150, see manifest.json.
declare global {
    interface HighlightRegistry {
        highlightsFromPoint(x: number, y: number): { ranges: AbstractRange[] }[];
    }
}
