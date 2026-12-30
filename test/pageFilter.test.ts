import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { HIDDEN_ATTRIBUTE, PageFilter } from "../src/filtering/pageFilter.ts";
import type { Pipeline } from "../src/pipeline/pipeline.ts";
import { openFakePage } from "./fakePage.ts";

const LONGER_THAN_PAGE_CHANGE_DELAY_MS = 300;

/** Hides every text containing "bad", and remembers which texts it was asked about. */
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

test("hides only the bad paragraph when its siblings are good", async (t) => {
    const page = openFakePage("<p id='a'>good 1</p><p id='b'>good 2</p><p id='c'>bad</p>");
    await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["c"]);
});

test("hides the highest element that has only bad content", async (t) => {
    const page = openFakePage(`
        <div id="outer">
            <div id="good">good</div>
            <div id="all-bad"><div id="x">bad 1</div><div id="y">bad 2</div></div>
        </div>`);
    await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["all-bad"]);
});

test("never hides the whole page", async (t) => {
    const page = openFakePage("<p id='a'>bad 1</p><p id='b'>bad 2</p>");
    await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["a", "b"]);
});

test("judges top to bottom and hides each text before judging the next", async (t) => {
    const page = openFakePage("<p id='a'>bad 1</p><p id='b'>good</p><p id='c'>bad 2</p>");
    const hiddenBeforeEachText: Record<string, string[]> = {};
    await filterPage(t, page, {
        shouldHide: async (text) => {
            hiddenBeforeEachText[text] = hiddenIds(page);
            return text.includes("bad");
        },
    });
    assert.deepEqual(hiddenBeforeEachText, { "bad 1": [], good: ["a"], "bad 2": ["a"] });
    assert.deepEqual(hiddenIds(page), ["a", "c"]);
});

test("after a page change, judges only texts it has not seen", async (t) => {
    const page = openFakePage("<p id='a'>good</p><p id='b'>bad</p>");
    const pipeline = new FakePipeline();
    await filterPage(t, page, pipeline);

    page.insertAdjacentHTML("beforeend", "<p id='c'>bad</p><p id='d'>bad and new</p>");
    await wait(LONGER_THAN_PAGE_CHANGE_DELAY_MS);

    assert.deepEqual(pipeline.askedTexts, ["good", "bad", "bad and new"]);
    assert.deepEqual(hiddenIds(page), ["b", "c", "d"]);
});

test("shows an element again when its text becomes good", async (t) => {
    const page = openFakePage("<p>good</p><p id='changing'>bad</p>");
    await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["changing"]);

    page.querySelector("#changing")!.textContent = "now good";
    await wait(LONGER_THAN_PAGE_CHANGE_DELAY_MS);
    assert.deepEqual(hiddenIds(page), []);
});

test("keeps a text visible when the pipeline fails, and judges the rest", async (t) => {
    t.mock.method(console, "warn", () => {});
    const page = openFakePage("<p id='a'>broken</p><p id='b'>bad</p>");
    await filterPage(t, page, {
        shouldHide: async (text) => {
            if (text === "broken") throw new Error("model crashed");
            return true;
        },
    });
    assert.deepEqual(hiddenIds(page), ["b"]);
});

test("stop() shows everything again", async (t) => {
    const page = openFakePage("<p>good</p><p id='b'>bad</p>");
    const filter = await filterPage(t, page, new FakePipeline());
    assert.deepEqual(hiddenIds(page), ["b"]);
    filter.stop();
    assert.deepEqual(hiddenIds(page), []);
});
