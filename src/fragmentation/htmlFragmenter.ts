import { splitText } from "./splitText.ts";

/** A piece of page text and where it is on the page. */
export type Fragment = {
    element: Element; // the block it belongs to; a long block has several fragments
    text: string;
    ranges: StaticRange[]; // the exact characters, one range per text node
};

// Text the user doesn't read, or is typing right now.
const IGNORED_ELEMENTS = "script, style, noscript, textarea, [contenteditable]";

/** Splits a page into one fragment per block of text (paragraph, heading, div...), or several if the block is long. */
export class HtmlFragmenter {
    /** All fragments inside `root`, from the top of the page to the bottom. */
    fragment(root: Element): Fragment[] {
        const textNodesByBlock = new Map<Element, Text[]>(); // a Map keeps insertion order: top to bottom

        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const textNode = walker.currentNode as Text;
            const parent = textNode.parentElement;
            if (!cleanText(textNode.data) || !parent || parent.closest(IGNORED_ELEMENTS)) continue;

            const block = closestBlock(parent, root);
            const textNodes = textNodesByBlock.get(block);
            if (textNodes) textNodes.push(textNode);
            else textNodesByBlock.set(block, [textNode]);
        }

        return Array.from(textNodesByBlock, ([block, textNodes]) => fragmentBlock(block, textNodes)).flat();
    }
}

function fragmentBlock(block: Element, textNodes: Text[]): Fragment[] {
    // Line breaks in the HTML are not sentence ends, so they become spaces. The length must stay the same for findRanges.
    const blockText = textNodes.map((textNode) => textNode.data).join(" ").replace(/\s/g, " ");

    const fragments: Fragment[] = [];
    let start = 0;
    for (const piece of splitText(blockText)) {
        const end = start + piece.length;
        const text = cleanText(piece);
        if (text) fragments.push({ element: block, text, ranges: findRanges(textNodes, start, end) });
        start = end;
    }
    return fragments;
}

/** Where the characters `start` to `end` of the joined text nodes are on the page. */
function findRanges(textNodes: Text[], start: number, end: number): StaticRange[] {
    const ranges: StaticRange[] = [];
    let nodeStart = 0;
    for (const textNode of textNodes) {
        const startOffset = Math.max(start - nodeStart, 0);
        const endOffset = Math.min(end - nodeStart, textNode.length);
        if (startOffset < endOffset) {
            ranges.push(new StaticRange({ startContainer: textNode, startOffset, endContainer: textNode, endOffset }));
        }
        nodeStart += textNode.length + 1; // + 1 for the space between two joined nodes
    }
    return ranges;
}

function cleanText(text: string): string {
    return text.replace(/\s+/g, " ").trim();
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
