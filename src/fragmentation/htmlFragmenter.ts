/** A piece of page text and the element it belongs to. */
export type Fragment = {
    element: Element;
    text: string;
};

// Text the user doesn't read, or is typing right now.
const IGNORED_ELEMENTS = "script, style, noscript, textarea, [contenteditable]";

/** Splits a page into one fragment per block of text (paragraph, heading, div...). */
export class HtmlFragmenter {
    /** All fragments inside `root`, from the top of the page to the bottom. */
    fragment(root: Element): Fragment[] {
        const textByBlock = new Map<Element, string>(); // a Map keeps insertion order: top to bottom

        const textNodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (textNodes.nextNode()) {
            const text = cleanText(textNodes.currentNode);
            const parent = textNodes.currentNode.parentElement;
            if (!text || !parent || parent.closest(IGNORED_ELEMENTS)) continue;

            const block = closestBlock(parent, root);
            const textSoFar = textByBlock.get(block);
            textByBlock.set(block, textSoFar ? `${textSoFar} ${text}` : text);
        }

        return Array.from(textByBlock, ([element, text]) => ({ element, text }));
    }
}

function cleanText(node: Node): string {
    return (node.textContent ?? "").replace(/\s+/g, " ").trim();
}

/** Climbs out of inline elements, so "Hello <b>world</b>" stays one text. */
function closestBlock(element: Element, root: Element): Element {
    let block = element;
    while (block !== root && block.parentElement && isInline(block)) {
        block = block.parentElement;
    }
    return block;
}

function isInline(element: Element): boolean {
    const { display } = getComputedStyle(element);
    return display === "inline" || display === "contents";
}
