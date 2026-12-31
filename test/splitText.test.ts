import { test } from "node:test";
import assert from "node:assert/strict";
import { splitText } from "../src/fragmentation/splitText.ts";

test("leaves a text that fits as one piece", () => {
    assert.deepEqual(splitText("One. Two."), ["One. Two."]);
});

test("cuts between sentences, and joins short ones", () => {
    assert.deepEqual(splitText("It rained. It stopped. The sun came out.", 25), ["It rained. It stopped. ", "The sun came out."]);
});

test("cuts between sentences in Bulgarian too", () => {
    assert.deepEqual(splitText("Това е първото изречение. Това е второто!", 30), ["Това е първото изречение. ", "Това е второто!"]);
});

test("cuts between words when a sentence is too long", () => {
    assert.deepEqual(splitText("one two three four five six", 12), ["one two ", "three four ", "five six"]);
});

test("cuts inside a word only when the word is too long, and keeps emoji whole", () => {
    assert.deepEqual(splitText("a".repeat(25), 10), ["a".repeat(10), "a".repeat(10), "a".repeat(5)]);
    assert.deepEqual(splitText("👨‍👩‍👧👨‍👩‍👧", 10), ["👨‍👩‍👧", "👨‍👩‍👧"]);
});

test("loses no text when all kinds of cuts are needed", () => {
    const text = `Short one. ${"word ".repeat(10)}end. ${"x".repeat(45)} Last one.`;
    const pieces = splitText(text, 20);
    assert.equal(pieces.join(""), text);
    assert.ok(pieces.every((piece) => piece.length <= 20));
});
