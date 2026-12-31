import type { ModelState } from "../models/modelTypes.ts";

export type PipelineKind = "discriminative" | "embedding-llm";
export type ModelQuantization = "q4" | "q8";
export type BackendKind = "webgpu" | "wasm" | "unknown";
export type IntelligenceMode = "best-speed" | "better-intelligence" | "best-intelligence";

export const THRESHOLD_STEPS = [0.5, 0.75, 0.9] as const;

export type FilterRule = {
    id: string;
    label: string;
    question: string;
    enabled: boolean;
};

export type PlacidSettings = {
    enabled: boolean;
    pausedDomains: string[];
    pipeline: PipelineKind;
    intelligenceMode: IntelligenceMode;
    threshold: number;
    dtype: ModelQuantization;
    rules: FilterRule[];
};

export type ModelStatusSnapshot = {
    state: ModelState;
    progress: number;
    dtype: ModelQuantization;
    backend: BackendKind;
    error?: string;
};

export type TabFilterStats = {
    domain: string;
    totalFiltered: number;
    scannedCount: number;
    matchesByRule: Record<string, number>;
};

export type ScoreBatchItem = {
    id: string;
    text: string;
};

export type ScoreBatchRule = {
    id: string;
    question: string;
};

export type ScoreBatchMatch = {
    id: string;
    ruleId: string;
    probability: number;
};

export type RuntimeRequest =
    | { type: "placid:should-hide"; text: string }
    | { type: "placid:get-status" }
    | { type: "placid:load-model" }
    | { type: "placid:set-dtype"; dtype: ModelQuantization }
    | { type: "placid:score"; text: string; question: string }
    | {
          type: "placid:score-batch";
          items: ScoreBatchItem[];
          rules: ScoreBatchRule[];
          threshold: number;
      }
    | { type: "placid:status-update"; status: ModelStatusSnapshot }
    | { type: "placid:report-tab-stats"; stats: TabFilterStats }
    | { type: "placid:get-tab-stats"; tabId: number }
    | { type: "placid:rescan-tab"; tabId?: number };

/** The requests that need the model. */
const MODEL_REQUEST_TYPES = ["placid:should-hide", "placid:get-status", "placid:load-model", "placid:set-dtype"] as const;
export type ModelRequest = Extract<RuntimeRequest, { type: (typeof MODEL_REQUEST_TYPES)[number] }>;

export function isModelRequest(message: unknown): message is ModelRequest {
    return MODEL_REQUEST_TYPES.includes((message as ModelRequest).type);
}

/** Chrome only: a model request on its way from the background script to the offscreen page. */
export type ForwardedRequest = { type: "placid:forwarded"; request: ModelRequest; settings: PlacidSettings };

export type ErrorResponse = { ok: false; error: string };
export type ShouldHideResponse = { ok: true; hide: boolean } | ErrorResponse;
export type ScoreResponse = { ok: true; probability: number } | { ok: false; error: string };
export type ScoreBatchResponse = { ok: true; matches: ScoreBatchMatch[] } | { ok: false; error: string };
export type StatusResponse = { ok: true; status: ModelStatusSnapshot } | ErrorResponse;

export const SETTINGS_STORAGE_KEY = "placid_settings_v1";
export const QUESTION_MAX_TOKENS = 95;

export const DEFAULT_SETTINGS: PlacidSettings = {
    enabled: true,
    pausedDomains: ["docs.github.com", "developer.mozilla.org"],
    pipeline: "discriminative",
    intelligenceMode: "best-speed",
    threshold: 0.75,
    dtype: "q4",
    rules: [ ],
};

/** Should pages on this site be filtered? Without an active rule there is nothing to look for. */
export function isFilteringOn(settings: PlacidSettings, domain: string): boolean {
    const hasActiveRule = settings.rules.some((rule) => rule.enabled);
    return settings.enabled && hasActiveRule && !settings.pausedDomains.includes(domain);
}

function snapThreshold(value: unknown): number {
    if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_SETTINGS.threshold;
    return THRESHOLD_STEPS.reduce((best, step) => (Math.abs(step - value) < Math.abs(best - value) ? step : best));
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
        rules: Array.isArray(saved.rules) ? saved.rules : structuredClone(DEFAULT_SETTINGS.rules),
        pausedDomains: Array.isArray(saved.pausedDomains) ? saved.pausedDomains : [...DEFAULT_SETTINGS.pausedDomains],
    };
}

export async function loadSettings(): Promise<PlacidSettings> {
    try {
        if (typeof chrome !== "undefined" && chrome.storage?.local) {
            const result = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
            return mergeSettings(result[SETTINGS_STORAGE_KEY] as Partial<PlacidSettings> | undefined);
        }
        if (typeof window !== "undefined" && window.localStorage) {
            const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
            if (raw) return mergeSettings(JSON.parse(raw) as Partial<PlacidSettings>);
        }
    } catch {
        // Fall back to defaults.
    }
    return structuredClone(DEFAULT_SETTINGS);
}

export async function saveSettings(settings: PlacidSettings): Promise<void> {
    try {
        if (typeof chrome !== "undefined" && chrome.storage?.local) {
            await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: settings });
            return;
        }
        if (typeof window !== "undefined" && window.localStorage) {
            window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
        }
    } catch {
        // Ignore storage errors outside extension context.
    }
}

export function onSettingsChanged(listener: (settings: PlacidSettings) => void): void {
    if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
        chrome.storage.onChanged.addListener((changes, areaName) => {
            if (areaName === "local" && changes[SETTINGS_STORAGE_KEY]?.newValue) {
                listener(mergeSettings(changes[SETTINGS_STORAGE_KEY].newValue as Partial<PlacidSettings>));
            }
        });
    } else if (typeof window !== "undefined") {
        window.addEventListener("storage", (event) => {
            if (event.key === SETTINGS_STORAGE_KEY && event.newValue) {
                try {
                    listener(mergeSettings(JSON.parse(event.newValue) as Partial<PlacidSettings>));
                } catch {
                    // Ignore malformed storage data.
                }
            }
        });
    }
}
