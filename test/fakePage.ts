import { JSDOM } from "jsdom";

/** Makes `html` the current page, with the browser globals the content script uses. Returns its <body>. */
export function openFakePage(html: string): HTMLElement {
    const { window } = new JSDOM(`<body>${html}</body>`);
    Object.assign(globalThis, {
        document: window.document,
        getComputedStyle: window.getComputedStyle,
        MutationObserver: window.MutationObserver,
        NodeFilter: window.NodeFilter,
    });
    return window.document.body;
}
