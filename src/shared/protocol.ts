import type { ModelState } from "../models/modelTypes.ts";

export type PipelineKind = "discriminative" | "embedding-llm";
export type BackendKind = "webgpu" | "wasm" | "unknown";
export type IntelligenceMode = "best-speed" | "better-intelligence" | "best-intelligence";

export const THRESHOLD_STEPS = [0.5, 0.75, 0.9] as const;

export type FilterRule = {
    id: string;
    label: string;
    topic: string;
    enabled: boolean;
};

function normalizeTopic(topic: string): string {
    return topic.trim()
        .replace(/^(?:is this (?:text )?about|does this text (?:discuss|contain))\s+/i, "")
        .replace(/\?+$/, "")
        .trim();
}

export function topicQuestion(topic: string): string {
    const subject = normalizeTopic(topic);
    return subject ? `Is this text about ${subject}?` : "";
}

export function isActiveRule(rule: FilterRule): boolean {
    return rule.enabled && topicQuestion(rule.topic) !== "";
}

export type PlacidSettings = {
    enabled: boolean;
    pausedDomains: string[];
    pipeline: PipelineKind;
    intelligenceMode: IntelligenceMode;
    threshold: number;
    rules: FilterRule[];
};

export type ModelStatusSnapshot = {
    state: ModelState;
    progress: number;
    backend: BackendKind;
    error?: string;
};

export type TabFilterStats = {
    domain: string;
    totalFiltered: number;
    scannedCount: number;
    matchesByRule: Record<string, number>;
};

export type RuntimeRequest =
    | { type: "placid:should-hide"; text: string }
    | { type: "placid:get-status" }
    | { type: "placid:load-model" }
    | { type: "placid:status-update"; status: ModelStatusSnapshot }
    | { type: "placid:report-tab-stats"; stats: TabFilterStats }
    | { type: "placid:get-tab-stats"; tabId: number }
    | { type: "placid:rescan-tab"; tabId?: number };

/** The requests that need the model. */
const MODEL_REQUEST_TYPES = ["placid:should-hide", "placid:get-status", "placid:load-model"] as const;
export type ModelRequest = Extract<RuntimeRequest, { type: (typeof MODEL_REQUEST_TYPES)[number] }>;

export function isModelRequest(message: unknown): message is ModelRequest {
    return MODEL_REQUEST_TYPES.includes((message as ModelRequest).type);
}

/** Chrome only: a model request on its way from the background script to the offscreen page. */
export type ForwardedRequest = { type: "placid:forwarded"; request: ModelRequest; settings: PlacidSettings };

export type ErrorResponse = { ok: false; error: string };
export type ShouldHideResponse = { ok: true; hide: boolean } | ErrorResponse;
export type StatusResponse = { ok: true; status: ModelStatusSnapshot } | ErrorResponse;

export const SETTINGS_STORAGE_KEY = "placid_settings_v1";
export const QUESTION_MAX_TOKENS = 95;

export const DEFAULT_SETTINGS: PlacidSettings = {
    enabled: true,
    pausedDomains: ["docs.github.com", "developer.mozilla.org"],
    pipeline: "discriminative",
    intelligenceMode: "best-speed",
    threshold: 0.75,
    rules: [ ],
};

/** Should pages on this site be filtered? Without an active rule there is nothing to look for. */
export function isFilteringOn(settings: PlacidSettings, domain: string): boolean {
    const hasActiveRule = settings.rules.some(isActiveRule);
    return settings.enabled && hasActiveRule && !settings.pausedDomains.includes(domain);
}

function snapThreshold(value: unknown): number {
    if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_SETTINGS.threshold;
    return THRESHOLD_STEPS.reduce((best, step) => (Math.abs(step - value) < Math.abs(best - value) ? step : best));
}

// Older versions stored the entire question in each rule.
function readRule(rule: FilterRule | (Omit<FilterRule, "topic"> & { question: string })): FilterRule {
    if ("topic" in rule) return rule;
    const { question, ...rest } = rule;
    const topic = question === "Does this text discuss a topic I want to hide?"
        ? ""
        : normalizeTopic(question);
    return { ...rest, topic };
}

function mergeSettings(saved: Partial<PlacidSettings> | undefined): PlacidSettings {
    if (!saved) return structuredClone(DEFAULT_SETTINGS);
    const validModes: IntelligenceMode[] = ["best-speed", "better-intelligence", "best-intelligence"];
    const intelligenceMode =
        saved.intelligenceMode && validModes.includes(saved.intelligenceMode)
            ? saved.intelligenceMode
            : DEFAULT_SETTINGS.intelligenceMode;
    return {
        ...structuredClone(DEFAULT_SETTINGS),
        ...saved,
        threshold: snapThreshold(saved.threshold),
        intelligenceMode,
        rules: Array.isArray(saved.rules) ? saved.rules.map(readRule) : structuredClone(DEFAULT_SETTINGS.rules),
        pausedDomains: Array.isArray(saved.pausedDomains) ? saved.pausedDomains : [...DEFAULT_SETTINGS.pausedDomains],
    };
}

export async function loadSettings(): Promise<PlacidSettings> {
    const stored = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
    return mergeSettings(stored[SETTINGS_STORAGE_KEY] as Partial<PlacidSettings> | undefined);
}

export async function saveSettings(settings: PlacidSettings): Promise<void> {
    await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: settings });
}

export function onSettingsChanged(listener: (settings: PlacidSettings) => void): void {
    chrome.storage.onChanged.addListener((changes, areaName) => {
        const saved = changes[SETTINGS_STORAGE_KEY]?.newValue as Partial<PlacidSettings> | undefined;
        if (areaName === "local" && saved) listener(mergeSettings(saved));
    });
}
