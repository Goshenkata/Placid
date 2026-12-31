import type { Fragment } from "../fragmentation/htmlFragmenter.ts";
import { findElementsToHide, isInsideAny } from "./elementsToHide.ts";

/** Marks blurred elements and blurred text; src/content.css does the blurring. */
export const HIDDEN_ATTRIBUTE = "data-placid-hidden";
export const HIGHLIGHT_NAME = "placid-hidden";

/** Blurs the bad content of a page: whole elements where possible, otherwise only the bad pieces of text. */
export class PageBlur {
    private readonly root: Element;
    private blurredElements = new Set<Element>(); // includes elements the site took off the page for now

    constructor(root: Element) {
        this.root = root;
    }

    update(fragments: Fragment[], isBad: (fragment: Fragment) => boolean): void {
        // Chrome shows highlighted text in high contrast mode, so there one bad piece blurs its whole block.
        const isHighContrast = matchMedia("(forced-colors: active)").matches;
        const badBlocks = new Set(fragments.filter(isBad).map((fragment) => fragment.element));
        const elements = findElementsToHide(this.root, fragments, isHighContrast ? ({ element }) => badBlocks.has(element) : isBad);

        const texts = fragments.filter(
            (fragment) => !isHighContrast && isBad(fragment) && !isInsideAny(fragment.element, elements),
        );
        for (const picture of texts.flatMap((text) => text.pictures)) elements.add(picture);

        // A highlight leaves the page's HTML alone, so sites like React's don't break.
        CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(...texts.flatMap((text) => text.ranges)));
        this.markElements(elements);
    }

    private markElements(elements: Set<Element>): void {
        // The page can also have marked elements we don't know, when the site copies a blurred one.
        const markedElements = this.root.querySelectorAll(`[${HIDDEN_ATTRIBUTE}]`);
        for (const element of [...this.blurredElements, ...markedElements]) {
            if (!elements.has(element)) element.removeAttribute(HIDDEN_ATTRIBUTE);
        }
        for (const element of elements) element.setAttribute(HIDDEN_ATTRIBUTE, "");
        this.blurredElements = elements;
    }
}

/** Is the fragment blurred because this element is? */
export function isBlurredWith(element: Element, fragment: Fragment): boolean {
    return element.contains(fragment.element) || fragment.pictures.includes(element);
}

/** Did the user click on the blurred text of this fragment? */
export function isBlurredTextClicked({ element, ranges }: Fragment, click: PointerEvent): boolean {
    const clickedElement = click.target as Element;
    if (!element.contains(clickedElement)) return false; // Firefox also finds text behind a popup

    const isKeyboardClick = !click.pointerType; // Enter on a link: a click without a position
    if (isKeyboardClick) {
        const blurredText = CSS.highlights.get(HIGHLIGHT_NAME);
        return ranges.some((range) => blurredText?.has(range) && clickedElement.contains(range.startContainer));
    }
    const clickedRanges = CSS.highlights.highlightsFromPoint(click.clientX, click.clientY).flatMap((hit) => hit.ranges);
    return ranges.some((range) => clickedRanges.includes(range));
}

// TypeScript doesn't know this function yet. It needs Chrome 140 or Firefox 150, see manifest.json.
declare global {
    interface HighlightRegistry {
        highlightsFromPoint(x: number, y: number): { ranges: AbstractRange[] }[];
    }
}
