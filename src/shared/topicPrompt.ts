export const TOPIC_PROMPT = "Is this text about";

export function normalizeTopic(topic: string): string {
    return topic.trim()
        .replace(/^(?:is this (?:text )?about|does this text (?:discuss|contain))\s+/i, "")
        .replace(/\?+$/, "")
        .trim();
}

export function topicQuestion(topic: string): string {
    const subject = normalizeTopic(topic);
    return subject ? `${TOPIC_PROMPT} ${subject}?` : "";
}
