import { test } from "node:test";
import assert from "node:assert/strict";
import { HtmlFragmenter } from "../src/fragmentation/htmlFragmenter.ts";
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
