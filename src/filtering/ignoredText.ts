/** Shorter texts say too little to judge: menu items, counters, "2 hrs ago". */
const MIN_TEXT_LENGTH = 10;

const MONTH = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|яну|фев|мар|апр|май|юни|юли|авг|сеп|окт|ное|дек)\\p{L}*";

/** Common texts without a topic. A pattern must match the whole text. */
const IGNORED_TEXTS = [
    "[^\\p{L}]+", // no letters: 31.12.2026 19:09
    `(\\d{1,2} ${MONTH}|${MONTH} \\d{1,2}),?( \\d{4})?`, // 1 January 2027
    "(yesterday|today|вчера|днес)( at| в)? \\d{1,2}:\\d{2}",
    "\\d+ \\p{L}+ ago|преди \\d+ \\p{L}+", // 48 mins ago
    "(share|save|print|copy|report) (this|link)( \\p{L}+)?", // Share this article
    "(show|read|see|load|view) (more|less|all)( comments| replies)?",
    "skip to (main )?content|back to top|contact us|terms of (use|service)|(privacy|cookie) (policy|settings)",
].map((pattern) => new RegExp(`^(${pattern})$`, "iu"));

/** True for text the model doesn't need to see, so it always stays visible. */
export function isIgnoredText(text: string): boolean {
    return text.length < MIN_TEXT_LENGTH || IGNORED_TEXTS.some((pattern) => pattern.test(text));
}
