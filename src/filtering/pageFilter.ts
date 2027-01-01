import { HtmlFragmenter, type Fragment } from "../fragmentation/htmlFragmenter.ts";
import type { Pipeline } from "../pipeline/pipeline.ts";
import { isInsideAny } from "./elementsToHide.ts";
import { isIgnoredText } from "./ignoredText.ts";
import { HIDDEN_ATTRIBUTE, isBlurredTextClicked, isBlurredWith, PageBlur } from "./pageBlur.ts";

/** Pages often change many times in a row, so we wait this long and handle the changes together. */
const PAGE_CHANGE_DELAY_MS = 200;

/** Enough to keep the next texts waiting while the model judges a group of them. */
const MAX_TEXTS_IN_JUDGMENT = 16;

/** Hides the bad content of a page, and keeps doing so while the page changes. */
export class PageFilter {
    private readonly root: Element;
    private readonly pipeline: Pipeline;
    private readonly blur: PageBlur;
    private readonly fragmenter = new HtmlFragmenter();
    private readonly pageObserver = new MutationObserver(() => this.schedulePageRead());

    private fragments: Fragment[] = []; // what is on the page now
    private readonly verdicts = new Map<string, boolean>(); // cache: text -> should it be hidden?
    private readonly textsInJudgment = new Set<string>(); // sent to the pipeline, no answer yet
    private readonly revealedElements = new WeakSet<Element>(); // clicked by the user, never hidden again
    private readonly partlyRevealedBlocks = new WeakSet<Element>(); // blocks where the user revealed a piece
    private isRunning = false;
    private pageReadTimer: ReturnType<typeof setTimeout> | undefined;

    constructor(root: Element, pipeline: Pipeline) {
        this.root = root;
        this.pipeline = pipeline;
        this.blur = new PageBlur(root);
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

    /** How many texts are hidden right now. */
    get filteredCount(): number {
        return this.fragments.filter((fragment) => this.isHidden(fragment)).length;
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
        this.keepIgnoredTextsVisible();
        this.updateHidden(); // texts we already know are hidden right away
        this.judgeNewTexts();
    }

    /** When a block changes after a reveal, its pieces get new texts. Those count as good, so what the user is reading stays visible. */
    private keepRevealedBlocksVisible(textsBefore: Set<string>): void {
        for (const { element, text } of this.fragments) {
            const isNewText = !textsBefore.has(text) && !this.verdicts.has(text);
            if (isNewText && this.partlyRevealedBlocks.has(element)) this.verdicts.set(text, false);
        }
    }

    private keepIgnoredTextsVisible(): void {
        for (const { text } of this.fragments) {
            if (!this.verdicts.has(text) && isIgnoredText(text)) this.verdicts.set(text, false);
        }
    }

    /** Judges several texts at a time, top to bottom, hiding as the answers come in. */
    private judgeNewTexts(): void {
        while (this.textsInJudgment.size < MAX_TEXTS_IN_JUDGMENT) {
            const text = this.firstUnjudgedText();
            if (text === undefined) return;
            void this.judgeAndHide(text);
        }
    }

    private firstUnjudgedText(): string | undefined {
        return this.fragments.find(({ text }) => !this.verdicts.has(text) && !this.textsInJudgment.has(text))?.text;
    }

    private async judgeAndHide(text: string): Promise<void> {
        this.textsInJudgment.add(text);
        this.verdicts.set(text, await this.judge(text));
        this.textsInJudgment.delete(text);
        if (!this.isRunning) return; // stopped while the model was working
        this.updateHidden();
        this.judgeNewTexts();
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
        const click = event as PointerEvent;
        const hiddenElement = (click.target as Element).closest(`[${HIDDEN_ATTRIBUTE}]`);
        const revealed = this.fragments.filter((fragment) =>
            hiddenElement ? isBlurredWith(hiddenElement, fragment) : isBlurredTextClicked(fragment, click),
        );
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
        this.blur.update(this.fragments, (fragment) => this.isHidden(fragment));
    }

    private isHidden({ element, text }: Fragment): boolean {
        return this.verdicts.get(text) === true && !isInsideAny(element, this.revealedElements);
    }
}
