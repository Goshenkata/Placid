import { test } from "node:test";
import assert from "node:assert/strict";
import { isIgnoredText } from "../src/filtering/ignoredText.ts";

const IGNORED = [
    "Football", "31.12.2026 19:09", "1 January 2027", "January 1, 2027", "01 януари 2027", "Вчера 15:58", "Yesterday at 10:15",
    "48 mins ago", "преди 5 минути", "Share this article", "Show more comments", "Skip to main content",
];
const JUDGED = [
    "Football Gossip", "Share prices fall after the vote", "January 6 riot trial opens", "3 years ago the war began",
    "Report: minister resigns",
];

for (const text of IGNORED) test(`ignores "${text}"`, () => assert.equal(isIgnoredText(text), true));
for (const text of JUDGED) test(`judges "${text}"`, () => assert.equal(isIgnoredText(text), false));
