/** Shorter texts say too little to judge: menu items, counters, "2 hrs ago". */
const MIN_TEXT_LENGTH = 10;

const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|яну|фев|мар|апр|май|юни|юли|авг|сеп|окт|ное|дек)\\p{L}*\\.?";
const TIME = "\\d{1,2}:\\d{2}(?::\\d{2})?(?: ?[ap]m)?";

/** Common texts without a topic. Each pattern must match the whole text. */
const IGNORED_TEXTS = [
    "[^\\p{L}]+", // no letters: numbers, prices, 31.12.2026 19:09
    `(?:on )?(?:\\p{L}+, )?(?:\\d{1,2} ${MONTH}|${MONTH} \\d{1,2})(?:,? \\d{4})?(?:,? (?:at )?${TIME})?`, // 1 January 2027, Jan 1 at 10:30
    `(?:today|yesterday|днес|вчера),?(?: at| в)? ${TIME}`,
    "(?:about |over |almost )?(?:an?|\\d+) (?:sec(?:ond)?|min(?:ute)?|hr|hour|day|week|month|year)s? ago", // 2 days ago
    "преди \\d+ \\p{L}+", // преди 5 минути
    "[\\d.,]+ ?[kmb]? (?:views|comments|likes|shares|replies|answers|votes|points|stars|followers|subscribers|коментара?)",
    "(?:share|save|follow|reply|report|like|comment|subscribe|print|email|copy)(?: (?:this|link|article|post|page|now|us|story))*",
    "(?:read|show|see|load|view|learn) (?:more|less|all)(?: (?:comments|replies|posts|stories))?",
    "(?:sign|log) (?:in|up|out)(?: (?:or|/) (?:sign|log) (?:in|up))?",
    "skip to (?:main )?content|back to top|terms of (?:use|service)|privacy policy|cookie (?:policy|settings)|contact us|advertisement",
].map((pattern) => new RegExp(`^(?:${pattern})$`, "iu"));

/** True for text the model doesn't need to see, so it always stays visible. */
export function isIgnoredText(text: string): boolean {
    return text.length < MIN_TEXT_LENGTH || IGNORED_TEXTS.some((pattern) => pattern.test(text));
}
