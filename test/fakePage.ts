import { JSDOM } from "jsdom";

/** jsdom has no highlights yet, so this only remembers the ranges. */
class FakeHighlight extends Set<AbstractRange> {
    constructor(...ranges: AbstractRange[]) {
        super(ranges);
    }
}

/** Makes `html` the current page, with the browser globals the content script uses. Returns its <body>. */
export function openFakePage(html: string): HTMLElement {
    const { window } = new JSDOM(`<body>${html}</body>`);
    Object.assign(globalThis, {
        document: window.document,
        getComputedStyle: window.getComputedStyle,
        matchMedia: () => ({ matches: false }), // jsdom has no media queries
        MutationObserver: window.MutationObserver,
        Node: window.Node,
        NodeFilter: window.NodeFilter,
        StaticRange: window.StaticRange,
        CSS: { highlights: Object.assign(new Map(), { highlightsFromPoint: () => [] }) },
        Highlight: FakeHighlight,
    });
    return window.document.body;
}
