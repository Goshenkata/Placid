import type { Fragment } from "../fragmentation/htmlFragmenter.ts";

/** For each bad fragment, the highest element that has nothing but bad fragments inside. */
export function findElementsToHide(
    root: Element,
    fragments: Fragment[],
    isBad: (fragment: Fragment) => boolean,
): Set<Element> {
    // The root, and everything that contains a good (or not yet judged) fragment.
    const mustStayVisible = new Set<Element>([root]);
    for (const fragment of fragments) {
        if (isBad(fragment)) continue;
        for (const element of withAncestors(fragment.element, root)) {
            mustStayVisible.add(element);
        }
    }

    const elementsToHide = new Set<Element>();
    for (const fragment of fragments) {
        if (!isBad(fragment)) continue;
        const hideable = withAncestors(fragment.element, root).filter(
            (element) => !mustStayVisible.has(element) && canBeBlurred(element),
        );
        const highest = hideable.at(-1);
        if (highest) elementsToHide.add(highest);
    }
    return elementsToHide;
}

/** A `display: contents` element has no box of its own, so a blur does nothing to it. */
function canBeBlurred(element: Element): boolean {
    return getComputedStyle(element).display !== "contents";
}

/** The element, its parent, and so on up to the root. */
function withAncestors(element: Element, root: Element): Element[] {
    const elements = [element];
    let current = element;
    while (current !== root && current.parentElement) {
        current = current.parentElement;
        elements.push(current);
    }
    return elements;
}

/** Is the element one of these, or inside one of them? */
export function isInsideAny(element: Element, elements: { has(element: Element): boolean }): boolean {
    let current: Element | null = element;
    while (current && !elements.has(current)) current = current.parentElement;
    return current !== null;
}
