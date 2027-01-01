import { test } from "node:test";
import assert from "node:assert/strict";
import { isIgnoredText } from "../src/filtering/ignoredText.ts";

const IGNORED = [
    "Football", "2 hrs ago", "31.12.2026 19:09", "€ 1,299.00", "1 January 2027", "January 1, 2027", "Fri, Jan 1 at 10:30 am",
    "01 януари 2027", "Вчера 15:58", "Yesterday at 10:15", "48 mins ago", "about 3 hours ago", "преди 5 минути", "1.2K comments",
    "Share this article", "Show more comments", "Sign in / Sign up", "Skip to main content",
];
const JUDGED = [
    "Football Gossip", "War briefing", "Real Madrid", "Share prices fall after the vote", "January 6 riot trial opens",
    "3 years ago the war began", "Save the Arctic", "Report: minister resigns", "Like a Rolling Stone", "Near a border town",
];

for (const text of IGNORED) test(`ignores "${text}"`, () => assert.equal(isIgnoredText(text), true));
for (const text of JUDGED) test(`judges "${text}"`, () => assert.equal(isIgnoredText(text), false));
