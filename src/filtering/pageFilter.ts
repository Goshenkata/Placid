import { HtmlFragmenter, type Fragment } from "../fragmentation/htmlFragmenter.ts";
import type { Pipeline } from "../pipeline/pipeline.ts";
import { findElementsToHide, withAncestors } from "./elementsToHide.ts";

/** Marks hidden elements; src/content.css blurs them. */
export const HIDDEN_ATTRIBUTE = "data-placid-hidden";

/** Pages often change many times in a row, so we wait this long and handle the changes together. */
const PAGE_CHANGE_DELAY_MS = 200;

/** Hides the bad content of a page, and keeps doing so while the page changes. */
export class PageFilter {
    private readonly root: Element;
    private readonly pipeline: Pipeline;
    private readonly fragmenter = new HtmlFragmenter();
    private readonly pageObserver = new MutationObserver(() => this.schedulePageRead());

    private fragments: Fragment[] = []; // what is on the page now
    private readonly verdicts = new Map<string, boolean>(); // cache: text -> should it be hidden?
    private hiddenElements = new Set<Element>(); // includes elements the site took off the page for now
    private readonly revealedElements = new WeakSet<Element>(); // clicked by the user, never hidden again
    private isJudging = false;
    private pageReadTimer: ReturnType<typeof setTimeout> | undefined;

    constructor(root: Element, pipeline: Pipeline) {
        this.root = root;
        this.pipeline = pipeline;
    }

    start(): void {
        this.pageObserver.observe(this.root, { childList: true, characterData: true, subtree: true });
        this.root.addEventListener("click", this.revealClickedElement, { capture: true }); // capture: before the page's own handlers
        this.readPage();
    }

    /** Stops filtering and shows everything again. */
    stop(): void {
        this.pageObserver.disconnect();
        this.root.removeEventListener("click", this.revealClickedElement, { capture: true });
        clearTimeout(this.pageReadTimer);
        this.pageReadTimer = undefined;
        this.fragments = [];
        this.updateHiddenElements();
    }

    private schedulePageRead(): void {
        this.pageReadTimer ??= setTimeout(() => {
            this.pageReadTimer = undefined;
            this.readPage();
        }, PAGE_CHANGE_DELAY_MS);
    }

    private readPage(): void {
        this.fragments = this.fragmenter.fragment(this.root);
        this.updateHiddenElements(); // texts we already know are hidden right away
        void this.judgeNewTexts();
    }

    /** Judges one text at a time, top to bottom, hiding as it goes. */
    private async judgeNewTexts(): Promise<void> {
        if (this.isJudging) return; // the running loop will pick up the new fragments
        this.isJudging = true;
        let next = this.firstUnjudgedFragment();
        while (next) {
            this.verdicts.set(next.text, await this.judge(next.text));
            this.updateHiddenElements();
            next = this.firstUnjudgedFragment();
        }
        this.isJudging = false;
    }

    private firstUnjudgedFragment(): Fragment | undefined {
        return this.fragments.find((fragment) => !this.verdicts.has(fragment.text));
    }

    /** If the pipeline fails on a text, the text stays visible. */
    private async judge(text: string): Promise<boolean> {
        try {
            return await this.pipeline.shouldHide(text);
        } catch (error) {
            console.warn("Placid could not judge a text", error);
            return false;
        }
    }

    /** The first click on a hidden element only reveals it, so it can't open a link by accident. */
    private readonly revealClickedElement = (event: Event): void => {
        const hiddenElement = (event.target as Element).closest(`[${HIDDEN_ATTRIBUTE}]`);
        if (!hiddenElement) return;
        event.preventDefault();
        event.stopPropagation();

        // The user overrules the model: the element stays visible, and its texts now count as good.
        this.revealedElements.add(hiddenElement);
        for (const fragment of this.fragments) {
            if (hiddenElement.contains(fragment.element)) this.verdicts.set(fragment.text, false);
        }
        this.updateHiddenElements();
    };

    private updateHiddenElements(): void {
        const isBad = (fragment: Fragment) => this.verdicts.get(fragment.text) === true && !this.isRevealed(fragment);
        const elementsToHide = findElementsToHide(this.root, this.fragments, isBad);

        // The page can also have marked elements we don't know, when the site copies a hidden one.
        const markedElements = this.root.querySelectorAll(`[${HIDDEN_ATTRIBUTE}]`);
        for (const element of [...this.hiddenElements, ...markedElements]) {
            if (!elementsToHide.has(element)) element.removeAttribute(HIDDEN_ATTRIBUTE);
        }
        for (const element of elementsToHide) {
            element.setAttribute(HIDDEN_ATTRIBUTE, "");
        }
        this.hiddenElements = elementsToHide;
    }

    private isRevealed(fragment: Fragment): boolean {
        return withAncestors(fragment.element, this.root).some((element) => this.revealedElements.has(element));
    }
}
