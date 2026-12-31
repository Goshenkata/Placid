import type { ModelState } from "../../models/modelTypes.ts";
import { detectBackend } from "../../utils/webgpu.ts";
import {
    type ModelRequest,
    type ModelStatusSnapshot,
    type RuntimeRequest,
    type StatusResponse,
    type TabFilterStats,
} from "../../shared/protocol.ts";

export {
    DEFAULT_SETTINGS,
    isActiveRule,
    QUESTION_MAX_TOKENS,
    THRESHOLD_STEPS,
    loadSettings,
    onSettingsChanged,
    saveSettings,
    type BackendKind,
    type FilterRule,
    type IntelligenceMode,
    type ModelStatusSnapshot,
    type PipelineKind,
    type PlacidSettings,
    type TabFilterStats,
} from "../../shared/protocol.ts";

export const MODEL_STATE_INFO: Record<
    ModelState,
    { badge: string; detail: (status: ModelStatusSnapshot) => string; buttonLabel?: string }
> = {
    unknown: {
        badge: "Checking",
        detail: () => "Checking for a download…",
    },
    "not-downloaded": {
        badge: "Not downloaded",
        detail: () => "One-time download for offline filtering.",
        buttonLabel: "Download",
    },
    downloading: {
        badge: "Downloading",
        detail: () => "Keep your browser open.",
    },
    downloaded: {
        badge: "Downloaded",
        detail: () => "Ready to start filtering.",
        buttonLabel: "Start",
    },
    loading: {
        badge: "Loading",
        detail: () => "Starting the filter…",
    },
    ready: {
        badge: "Ready",
        detail: () => "Ready to filter on this device.",
    },
    error: {
        badge: "Error",
        detail: (s) => (s.error ? `Load failed: ${s.error}` : "Could not initialize model (network or device error)."),
        buttonLabel: "Retry",
    },
};

export function fetchModelStatus(): Promise<ModelStatusSnapshot> {
    return askForStatus({ type: "placid:get-status" });
}

export function requestModelLoad(): Promise<ModelStatusSnapshot> {
    return askForStatus({ type: "placid:load-model" });
}

type StatusRequest = Exclude<ModelRequest, { type: "placid:should-hide" }>;

/** Sends a request that the background answers with the model's status. If that fails, the status is the error. */
async function askForStatus(request: StatusRequest): Promise<ModelStatusSnapshot> {
    try {
        const response = (await chrome.runtime.sendMessage(request)) as StatusResponse;
        return response.ok ? response.status : errorStatus(response.error);
    } catch {
        return errorStatus("The extension's background did not answer.");
    }
}

async function errorStatus(error: string): Promise<ModelStatusSnapshot> {
    return { state: "error", progress: 0, backend: await detectBackend(), error };
}

export function onModelStatusUpdated(listener: (status: ModelStatusSnapshot) => void): void {
    chrome.runtime.onMessage.addListener((message: RuntimeRequest) => {
        if (message.type === "placid:status-update") listener(message.status);
    });
}

export async function getActiveTabInfo(): Promise<{ tabId: number | null; domain: string; filterable: boolean }> {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const tabId = tab?.id ?? null;
    if (!tab?.url) return { tabId, domain: "Browser page", filterable: false };

    const { protocol, hostname } = new URL(tab.url);
    const filterable = protocol === "http:" || protocol === "https:";
    return { tabId, domain: filterable ? hostname : "Browser page", filterable };
}

export async function fetchTabStats(tabId: number | null): Promise<TabFilterStats | null> {
    if (tabId == null) return null;
    try {
        const res = (await chrome.runtime.sendMessage({
            type: "placid:get-tab-stats",
            tabId,
        } satisfies RuntimeRequest)) as { ok?: boolean; stats?: TabFilterStats | null } | undefined;
        return res?.ok ? (res.stats ?? null) : null;
    } catch {
        return null;
    }
}

export async function requestTabRescan(tabId: number | null): Promise<void> {
    await chrome.runtime
        .sendMessage({ type: "placid:rescan-tab", tabId: tabId ?? undefined } satisfies RuntimeRequest)
        .catch(() => {});
}

export function openOptionsView(): void {
    void chrome.runtime.openOptionsPage();
}

/** Rough client-side estimate of token count so users stay within D1OmniSession's 95-token limit. */
export function estimateQuestionTokens(question: string): number {
    const trimmed = question.trim();
    if (!trimmed) return 0;
    const words = trimmed.split(/\s+/).length;
    return Math.ceil(words * 1.3);
}
