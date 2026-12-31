import { splitText } from "./splitText.ts";

/** A piece of page text and where it is on the page. */
export type Fragment = {
    element: Element; // the block it belongs to; a long block has several fragments
    text: string;
    ranges: StaticRange[]; // the exact characters, one range per text node
    pictures: Element[]; // the pictures in the middle of the text
};

// Text the user doesn't read, or is typing right now.
const IGNORED_ELEMENTS = "script, style, noscript, textarea, [contenteditable]";

const PICTURES = "img, svg, video, canvas";

/** Splits a page into one fragment per block of text (paragraph, heading, div...), or several if the block is long. */
export class HtmlFragmenter {
    /** All fragments inside `root`, from the top of the page to the bottom. */
    fragment(root: Element): Fragment[] {
        const contentByBlock = new Map<Element, (Text | Element)[]>(); // texts and pictures; a Map keeps insertion order: top to bottom

        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
        while (walker.nextNode()) {
            const node = walker.currentNode as Text | Element;
            const parent = node.parentElement;
            const isContent = isText(node) ? cleanText(node.data) !== "" : node.matches(PICTURES);
            if (!isContent || !parent || parent.closest(IGNORED_ELEMENTS)) continue;

            const block = closestBlock(parent, root);
            const content = contentByBlock.get(block);
            if (content) content.push(node);
            else contentByBlock.set(block, [node]);
        }

        return Array.from(contentByBlock, ([block, content]) => fragmentBlock(block, content)).flat();
    }
}

function fragmentBlock(block: Element, content: (Text | Element)[]): Fragment[] {
    // Line breaks in the HTML are not sentence ends, so they become spaces. The length must stay the same to find the ranges.
    const blockText = content.map(textOf).join(" ").replace(/\s/g, " ");

    const fragments: Fragment[] = [];
    let pieceStart = 0;
    let nodeStart = 0;
    let nodeIndex = 0; // only moves forward, so a huge block stays fast
    for (const piece of splitText(blockText)) {
        const pieceEnd = pieceStart + piece.length;
        const fragment: Fragment = { element: block, text: cleanText(piece), ranges: [], pictures: [] };
        while (nodeIndex < content.length && nodeStart < pieceEnd) {
            const node = content[nodeIndex];
            const length = textOf(node).length;
            const startOffset = Math.max(pieceStart - nodeStart, 0);
            const endOffset = Math.min(pieceEnd - nodeStart, length);
            if (!isText(node)) fragment.pictures.push(node);
            else if (startOffset < endOffset) {
                fragment.ranges.push(new StaticRange({ startContainer: node, startOffset, endContainer: node, endOffset }));
            }
            if (endOffset < length) break; // the rest of this node belongs to the next piece
            nodeStart += length + 1; // + 1 for the space between two joined nodes
            nodeIndex++;
        }
        if (fragment.text) fragments.push(fragment);
        pieceStart = pieceEnd;
    }
    return fragments;
}

function isText(node: Text | Element): node is Text {
    return node.nodeType === Node.TEXT_NODE;
}

function textOf(node: Text | Element): string {
    return isText(node) ? node.data : "";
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
