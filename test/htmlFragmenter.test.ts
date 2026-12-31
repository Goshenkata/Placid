import { test } from "node:test";
import assert from "node:assert/strict";
import { HtmlFragmenter, type Fragment } from "../src/fragmentation/htmlFragmenter.ts";
import { openFakePage } from "./fakePage.ts";

function fragmentTexts(html: string): string[] {
    return new HtmlFragmenter().fragment(openFakePage(html)).map((fragment) => fragment.text);
}

test("makes one fragment per block, top to bottom", () => {
    const html = "<h1>title</h1><div><p>first</p><div><p>second</p></div></div><p>third</p>";
    assert.deepEqual(fragmentTexts(html), ["title", "first", "second", "third"]);
});

test("keeps inline elements in the text of their block", () => {
    assert.deepEqual(fragmentTexts("<p>Hello <b>big</b>\n  <a>world</a></p>"), ["Hello big world"]);
});

test("separates a block's own text from the blocks inside it", () => {
    assert.deepEqual(fragmentTexts("<div>outer <p>inner</p></div>"), ["outer", "inner"]);
});

test("ignores code, empty elements and what the user is typing", () => {
    const html = "<script>code</script><style>css</style><p> </p><textarea>draft</textarea><div contenteditable>draft</div><p>text</p>";
    assert.deepEqual(fragmentTexts(html), ["text"]);
});

test("links each fragment to its element", () => {
    const page = openFakePage("<p id='intro'>Hello <b>world</b></p>");
    const [fragment] = new HtmlFragmenter().fragment(page);
    assert.equal(fragment.element.id, "intro");
});

/** The characters on the page that a fragment points to. */
function textInRanges(fragment: Fragment): string[] {
    return fragment.ranges.map((range) => range.startContainer.textContent!.slice(range.startOffset, range.endOffset));
}

test("makes several fragments of a long block, each pointing to its own characters", () => {
    const start = "This is the start. ".repeat(20); // 380 characters
    const page = openFakePage(`<p>${start}<b>Bold\n words</b> and the end. ${"This is the rest. ".repeat(10)}</p>`);
    const fragments = new HtmlFragmenter().fragment(page);

    assert.equal(fragments.length, 2);
    assert.ok(fragments.every((fragment) => fragment.element === page.querySelector("p")));
    assert.ok(fragments[0].text.includes("start. Bold words and the end."));
    assert.deepEqual(textInRanges(fragments[0]).slice(0, 2), [start, "Bold\n words"]);
    const allText = fragments.flatMap(textInRanges).join("");
    assert.equal(allText, page.textContent);
});

test("does not point to the blocks inside a block", () => {
    const [outer] = new HtmlFragmenter().fragment(openFakePage("<div>before <p>inner</p> after</div>"));
    assert.equal(outer.text, "before after");
    assert.deepEqual(textInRanges(outer), ["before ", " after"]);
});
