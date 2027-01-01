import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { HIDDEN_ATTRIBUTE, HIGHLIGHT_NAME } from "../src/filtering/pageBlur.ts";
import { PageFilter } from "../src/filtering/pageFilter.ts";
import type { Pipeline } from "../src/pipeline/pipeline.ts";
import { openFakePage } from "./fakePage.ts";

const LONGER_THAN_PAGE_CHANGE_DELAY_MS = 300;

/** Hides every text containing "bad things", and remembers which texts it was asked about. */
class FakePipeline implements Pipeline {
    readonly askedTexts: string[] = [];

    async shouldHide(text: string): Promise<boolean> {
        this.askedTexts.push(text);
        return text.includes("bad");
    }
}

function wait(milliseconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** Filters the page, waits until every text is judged, and stops when the test ends. */
async function filterPage(t: TestContext, page: HTMLElement, pipeline: Pipeline): Promise<PageFilter> {
    const filter = new PageFilter(page, pipeline);
    t.after(() => filter.stop());
    filter.start();
    await wait(0);
    return filter;
}

function hiddenIds(page: HTMLElement): string[] {
    return Array.from(page.querySelectorAll(`[${HIDDEN_ATTRIBUTE}]`), (element) => element.id);
}

/** The texts that are blurred on their own, without their element. */
function blurredTexts(): string[] {
    const ranges = Array.from(CSS.highlights.get(HIGHLIGHT_NAME)!);
    return ranges.map((range) => range.startContainer.textContent!.slice(range.startOffset, range.endOffset).trim());
}

const LONG_GOOD_TEXT = "This is good. ".repeat(35).trim(); // 489 characters, so the next sentence starts a new piece
const LONG_BAD_TEXT = "This is a bad. ".repeat(33).trim(); // 494 characters

test("hides only the bad paragraph when its siblings are good", async (t) => {
    const page = openFakePage("<p id='a'>good things 1</p><p id='b'>good things 2</p><p id='c'>bad things</p>");
    await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["c"]);
});

test("hides the highest element that has only bad content", async (t) => {
    const page = openFakePage(`
        <div id="outer">
            <div id="good">good things</div>
            <div id="all-bad"><div id="x">bad things 1</div><div id="y">bad things 2</div></div>
        </div>`);
    await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["all-bad"]);
});

test("never hides the whole page", async (t) => {
    const page = openFakePage("<p id='a'>bad things 1</p><p id='b'>bad things 2</p>");
    await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["a", "b"]);
});

test("hides each bad text as soon as its own answer comes", async (t) => {
    const page = openFakePage("<p id='a'>bad things 1</p><p id='b'>good things</p><p id='c'>bad things 2</p>");
    const answers: Record<string, () => void> = {};
    await filterPage(t, page, {
        shouldHide: (text) => new Promise((resolve) => (answers[text] = () => resolve(text.includes("bad")))),
    });
    assert.deepEqual(hiddenIds(page), []);

    answers["bad things 2"]();
    await wait(0);
    assert.deepEqual(hiddenIds(page), ["c"]);
});

test("judges top to bottom, with a limited number of texts at a time", async (t) => {
    const texts = Array.from({ length: 20 }, (_, i) => `good things ${i}`);
    const page = openFakePage(texts.map((text) => `<p>${text}</p>`).join(""));
    const askedTexts: string[] = [];
    const answers: (() => void)[] = [];
    await filterPage(t, page, {
        shouldHide: (text) => {
            askedTexts.push(text);
            return new Promise((resolve) => answers.push(() => resolve(false)));
        },
    });
    assert.deepEqual(askedTexts, texts.slice(0, 16));

    answers[0]();
    await wait(0);
    assert.deepEqual(askedTexts, texts.slice(0, 17));
});

test("after a page change, judges only texts it has not seen", async (t) => {
    const page = openFakePage("<p id='a'>good things</p><p id='b'>bad things</p>");
    const pipeline = new FakePipeline();
    await filterPage(t, page, pipeline);

    page.insertAdjacentHTML("beforeend", "<p id='c'>bad things</p><p id='d'>bad and new</p>");
    await wait(LONGER_THAN_PAGE_CHANGE_DELAY_MS);

    assert.deepEqual(pipeline.askedTexts, ["good things", "bad things", "bad and new"]);
    assert.deepEqual(hiddenIds(page), ["b", "c", "d"]);
});

test("asks about a repeated text once, and never about ignored texts", async (t) => {
    const page = openFakePage("<p>bad things</p><p>bad things</p><p id='short'>bad</p><p>2 days ago</p><p>Share this article</p>");
    const pipeline = new FakePipeline();
    await filterPage(t, page, pipeline);
    assert.deepEqual(pipeline.askedTexts, ["bad things"]);
    assert.equal(page.querySelector("#short")!.hasAttribute(HIDDEN_ATTRIBUTE), false);
});

test("shows an element again when its text becomes good", async (t) => {
    const page = openFakePage("<p>good things</p><p id='changing'>bad things</p>");
    await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["changing"]);

    page.querySelector("#changing")!.textContent = "now good things";
    await wait(LONGER_THAN_PAGE_CHANGE_DELAY_MS);
    assert.deepEqual(hiddenIds(page), []);
});

test("keeps a text visible when the pipeline fails, and judges the rest", async (t) => {
    t.mock.method(console, "warn", () => {});
    const page = openFakePage("<p id='a'>broken text</p><p id='b'>bad things</p>");
    await filterPage(t, page, {
        shouldHide: async (text) => {
            if (text === "broken text") throw new Error("model crashed");
            return true;
        },
    });
    assert.deepEqual(hiddenIds(page), ["b"]);
});

test("stop() shows everything again", async (t) => {
    const page = openFakePage("<p>good things</p><p id='b'>bad things</p>");
    const filter = await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["b"]);
    filter.stop();
    assert.deepEqual(hiddenIds(page), []);
});

test("a click reveals the whole hidden element, without opening the link inside", async (t) => {
    const page = openFakePage(`
        <p>good things</p>
        <div id="card"><h3>bad things title</h3><a id="link" href="#opened">bad things link</a></div>
        <p id="other">bad things</p>`);
    await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["card", "other"]);

    const link = page.querySelector<HTMLElement>("#link")!;
    link.click();
    await wait(0); // jsdom follows links a moment after the click
    assert.deepEqual(hiddenIds(page), ["other"]);
    assert.equal(page.ownerDocument.location.hash, "");

    link.click(); // now it is a normal link again
    await wait(0);
    assert.equal(page.ownerDocument.location.hash, "#opened");
});

test("counts the texts that are hidden now", async (t) => {
    const page = openFakePage("<p id='a'>bad things 1</p><p id='b'>bad things 2</p><p id='c'>good things</p>");
    const filter = await filterPage(t, page, new FakePipeline());
    assert.equal(filter.filteredCount, 2);

    page.querySelector<HTMLElement>("#a")!.click(); // reveals it
    assert.equal(filter.filteredCount, 1);

    filter.stop();
    assert.equal(filter.filteredCount, 0);
});

test("revealed content stays visible after the page changes", async (t) => {
    const page = openFakePage("<p>good things</p><p id='b'>bad things</p>");
    await filterPage(t, page, new FakePipeline());
    page.querySelector<HTMLElement>("#b")!.click();

    page.insertAdjacentHTML("beforeend", "<p id='c'>bad and new</p>");
    await wait(LONGER_THAN_PAGE_CHANGE_DELAY_MS);
    assert.deepEqual(hiddenIds(page), ["c"]);
});

test("never hides a display: contents wrapper, because a blur has no effect on it", async (t) => {
    const page = openFakePage(`
        <p>good things</p>
        <div id="wrapper" style="display: contents"><p id="a">bad things 1</p><p id="b">bad things 2</p></div>`);
    await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["a", "b"]);
});

test("revealed content stays visible when its text changes", async (t) => {
    const page = openFakePage("<p>good things</p><div id='post'><p id='text'>bad post...</p></div>");
    await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["post"]);

    const text = page.querySelector<HTMLElement>("#text")!;
    text.click();
    text.textContent = "bad post, now with its full text"; // like "See more"
    await wait(LONGER_THAN_PAGE_CHANGE_DELAY_MS);
    assert.deepEqual(hiddenIds(page), []);
});

test("stop() also shows elements that are off the page at that moment", async (t) => {
    const page = openFakePage("<p>good things</p><div id='tab'><p>good things</p><p id='b'>bad things</p></div>");
    const filter = await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["b"]);

    const tab = page.querySelector("#tab")!;
    tab.remove();
    filter.stop();
    page.append(tab);
    assert.deepEqual(hiddenIds(page), []);
});

test("blurs only the bad piece of a long text", async (t) => {
    const page = openFakePage(`<p>${LONG_GOOD_TEXT} ${LONG_BAD_TEXT} ${LONG_GOOD_TEXT}</p>`);
    await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), []);
    assert.deepEqual(blurredTexts(), [LONG_BAD_TEXT]);
});

test("hides the whole element when every piece of a long text is bad", async (t) => {
    const page = openFakePage(`<p>good things</p><p id="long">${LONG_BAD_TEXT} ${LONG_BAD_TEXT}</p>`);
    await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["long"]);
    assert.deepEqual(blurredTexts(), []);
});

test("blurs bad text that shares its element with a good block", async (t) => {
    const page = openFakePage("<div id='outer'>bad things <p>good things</p></div>");
    await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), []);
    assert.deepEqual(blurredTexts(), ["bad things"]);
});

test("a click on a blurred piece reveals only that piece", async (t) => {
    const page = openFakePage(`<p>${LONG_GOOD_TEXT} ${LONG_BAD_TEXT} ${LONG_GOOD_TEXT} <a href="#opened">${LONG_BAD_TEXT}!</a></p><button>popup</button>`);
    const filter = await filterPage(t, page, new FakePipeline());
    assert.deepEqual(blurredTexts(), [LONG_BAD_TEXT, `${LONG_BAD_TEXT}!`]);

    // jsdom has no layout, so we say where the blurred link is: at x = 10 to 20.
    const link = page.querySelector("a")!;
    CSS.highlights.highlightsFromPoint = (x) => {
        const ranges = Array.from(CSS.highlights.get(HIGHLIGHT_NAME)!);
        return [{ ranges: ranges.filter((range) => link.contains(range.startContainer) && x >= 10 && x <= 20) }];
    };
    const { PointerEvent } = page.ownerDocument.defaultView!;
    const click = (element: Element, x: number) =>
        element.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true, pointerType: "mouse", clientX: x }));

    assert.equal(click(link, 25), true); // next to the text: a normal click
    assert.equal(click(page.querySelector("button")!, 15), true); // a popup in front of the text: also a normal click
    assert.equal(blurredTexts().length, 2);
    assert.equal(click(link, 15), false); // on the text: reveals it, and the link does not open
    assert.deepEqual(blurredTexts(), [LONG_BAD_TEXT]);

    filter.stop();
    assert.deepEqual(blurredTexts(), []);
});

test("Enter on a link in a blurred piece reveals it first", async (t) => {
    const page = openFakePage(`<p>${LONG_GOOD_TEXT} <a href="#opened">${LONG_BAD_TEXT}</a></p>`);
    await filterPage(t, page, new FakePipeline());
    const { PointerEvent } = page.ownerDocument.defaultView!;
    const pressEnter = () => page.querySelector("a")!.dispatchEvent(new PointerEvent("click", { bubbles: true, cancelable: true }));

    assert.equal(pressEnter(), false);
    assert.deepEqual(blurredTexts(), []);
    assert.equal(pressEnter(), true); // now it is a normal link again
});

test("a revealed piece stays visible when its block changes, and other bad pieces stay blurred", async (t) => {
    const page = openFakePage(`<p>${LONG_BAD_TEXT} ${LONG_GOOD_TEXT} <a>${LONG_BAD_TEXT}!</a></p>`);
    await filterPage(t, page, new FakePipeline());
    page.querySelector("a")!.click();
    assert.deepEqual(blurredTexts(), [LONG_BAD_TEXT]);

    page.querySelector("a")!.textContent += " And a bad ending.";
    await wait(LONGER_THAN_PAGE_CHANGE_DELAY_MS);
    assert.deepEqual(blurredTexts(), [LONG_BAD_TEXT]);
});

test("pieces that were not judged yet are still judged after a reveal", async (t) => {
    const page = openFakePage(`<p><a>${LONG_BAD_TEXT}</a> ${LONG_GOOD_TEXT} <b>${LONG_BAD_TEXT}!</b></p>`);
    const link = page.querySelector("a")!;
    const pipeline = new FakePipeline();
    await filterPage(t, page, {
        shouldHide: async (text) => {
            if (text === `${LONG_BAD_TEXT}!`) {
                await wait(10);
                link.click(); // the user is faster than the model
            }
            return pipeline.shouldHide(text);
        },
    });
    await wait(20);
    assert.deepEqual(blurredTexts(), [`${LONG_BAD_TEXT}!`]);
});

test("hides a picture inside a bad piece, and a click on it reveals the piece", async (t) => {
    const halfOfBadText = "This is a bad. ".repeat(16);
    const page = openFakePage(`
        <div>${LONG_GOOD_TEXT} ${halfOfBadText}<img id="inside">${halfOfBadText}
            <p>good things <img id="in-good-block"></p> ${LONG_GOOD_TEXT} <img id="after"></div>`);
    await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["inside"]);

    page.querySelector<HTMLElement>("#inside")!.click();
    assert.deepEqual(hiddenIds(page), []);
    assert.deepEqual(blurredTexts(), []);
});

test("a stopped filter does not touch what a new filter hides", async (t) => {
    const page = openFakePage("<p>good things</p><p id='b'>bad things</p><div>bad things <p>good things</p></div>");
    let answerOldFilter = (_isBad: boolean) => {};
    const oldFilter = await filterPage(t, page, { shouldHide: () => new Promise((resolve) => (answerOldFilter = resolve)) });
    oldFilter.stop();

    await filterPage(t, page, new FakePipeline());
    answerOldFilter(false);
    await wait(0);
    assert.deepEqual(hiddenIds(page), ["b"]);
    assert.deepEqual(blurredTexts(), ["bad things"]);
});
