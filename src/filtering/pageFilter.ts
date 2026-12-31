import { HtmlFragmenter, type Fragment } from "../fragmentation/htmlFragmenter.ts";
import type { Pipeline } from "../pipeline/pipeline.ts";
import { findElementsToHide, withAncestors } from "./elementsToHide.ts";
import { blurTexts, canBlurTexts, clickedBlurredRanges, picturesInside } from "./textBlur.ts";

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
    private readonly partlyRevealedBlocks = new WeakSet<Element>(); // blocks where the user revealed a piece
    private isRunning = false;
    private isJudging = false;
    private pageReadTimer: ReturnType<typeof setTimeout> | undefined;

    constructor(root: Element, pipeline: Pipeline) {
        this.root = root;
        this.pipeline = pipeline;
    }

    start(): void {
        this.isRunning = true;
        this.pageObserver.observe(this.root, { childList: true, characterData: true, subtree: true });
        this.root.addEventListener("click", this.revealOnClick, { capture: true }); // capture: before the page's own handlers
        this.readPage();
    }

    /** Stops filtering and shows everything again. */
    stop(): void {
        this.isRunning = false;
        this.pageObserver.disconnect();
        this.root.removeEventListener("click", this.revealOnClick, { capture: true });
        clearTimeout(this.pageReadTimer);
        this.pageReadTimer = undefined;
        this.fragments = [];
        this.updateHidden();
    }

    private schedulePageRead(): void {
        this.pageReadTimer ??= setTimeout(() => {
            this.pageReadTimer = undefined;
            this.readPage();
        }, PAGE_CHANGE_DELAY_MS);
    }

    private readPage(): void {
        const textsBefore = new Set(this.fragments.map((fragment) => fragment.text));
        this.fragments = this.fragmenter.fragment(this.root);
        this.keepRevealedBlocksVisible(textsBefore);
        this.updateHidden(); // texts we already know are hidden right away
        void this.judgeNewTexts();
    }

    /** When a block changes after a reveal, its pieces get new texts. Those count as good, so what the user is reading stays visible. */
    private keepRevealedBlocksVisible(textsBefore: Set<string>): void {
        for (const { element, text } of this.fragments) {
            const isNewText = !textsBefore.has(text) && !this.verdicts.has(text);
            if (isNewText && this.partlyRevealedBlocks.has(element)) this.verdicts.set(text, false);
        }
    }

    /** Judges one text at a time, top to bottom, hiding as it goes. */
    private async judgeNewTexts(): Promise<void> {
        if (this.isJudging) return; // the running loop will pick up the new fragments
        this.isJudging = true;
        let next = this.firstUnjudgedFragment();
        while (next) {
            this.verdicts.set(next.text, await this.judge(next.text));
            if (!this.isRunning) break; // stopped while the model was working
            this.updateHidden();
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

    /** The first click on hidden content only reveals it, so it can't open a link by accident. */
    private readonly revealOnClick = (event: Event): void => {
        const clickedElement = event.target as Element;
        const hiddenElement = clickedElement.closest(`[${HIDDEN_ATTRIBUTE}]`);
        const clickedRanges = clickedBlurredRanges(event as PointerEvent);
        const revealed = this.fragments.filter((fragment) => {
            const { element, ranges } = fragment;
            if (hiddenElement?.contains(element)) return true;
            if (hiddenElement) return element.contains(hiddenElement) && picturesInside(fragment).includes(hiddenElement);
            // Firefox also finds text behind a popup, so the click must be inside the text's own element.
            return element.contains(clickedElement) && ranges.some((range) => clickedRanges.includes(range));
        });
        if (!hiddenElement && revealed.length === 0) return;
        event.preventDefault();
        event.stopPropagation();

        // The user overrules the model: a whole element stays visible, and the texts now count as good.
        if (hiddenElement) this.revealedElements.add(hiddenElement);
        for (const fragment of revealed) {
            this.verdicts.set(fragment.text, false);
            this.partlyRevealedBlocks.add(fragment.element);
        }
        this.updateHidden();
    };

    private updateHidden(): void {
        const isBadText = (fragment: Fragment) => this.verdicts.get(fragment.text) === true && !this.isRevealed(fragment);
        const badBlocks = new Set(this.fragments.filter(isBadText).map((fragment) => fragment.element));
        const isInBadBlock = (fragment: Fragment) => badBlocks.has(fragment.element);

        const canBlurPieces = canBlurTexts(); // if not, one bad piece hides its whole block
        const isBad = canBlurPieces ? isBadText : isInBadBlock;
        const elementsToHide = findElementsToHide(this.root, this.fragments, isBad);

        // Some bad texts share their element with good content, so only the text and its pictures are blurred.
        const blurredTexts = this.fragments.filter(
            (fragment) =>
                canBlurPieces &&
                isBad(fragment) &&
                !withAncestors(fragment.element, this.root).some((element) => elementsToHide.has(element)),
        );
        blurTexts(blurredTexts);
        for (const picture of blurredTexts.flatMap(picturesInside)) elementsToHide.add(picture);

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
