import type { ModelState } from "../../models/modelTypes.ts";
import { detectBackend } from "../../utils/webgpu.ts";
import {
    loadSettings,
    type BackendKind,
    type ModelQuantization,
    type ModelRequest,
    type ModelStatusSnapshot,
    type RuntimeRequest,
    type StatusResponse,
    type TabFilterStats,
} from "../../shared/protocol.ts";

export {
    DEFAULT_SETTINGS,
    QUESTION_MAX_TOKENS,
    THRESHOLD_STEPS,
    loadSettings,
    onSettingsChanged,
    saveSettings,
    type BackendKind,
    type FilterRule,
    type IntelligenceMode,
    type ModelQuantization,
    type ModelStatusSnapshot,
    type PipelineKind,
    type PlacidSettings,
    type TabFilterStats,
} from "../../shared/protocol.ts";

export function formatBackendLabel(backend: BackendKind): string {
    if (backend === "webgpu") return "WebGPU";
    if (backend === "wasm") return "CPU · WASM";
    return "Detecting…";
}

export const MODEL_STATE_INFO: Record<
    ModelState,
    { badge: string; detail: (status: ModelStatusSnapshot) => string; buttonLabel?: string }
> = {
    unknown: {
        badge: "Checking",
        detail: () => "Checking browser cache for d1-omni-600M weights…",
    },
    "not-downloaded": {
        badge: "Not downloaded",
        detail: (s) => `Download d1-omni-600M (${s.dtype === "q4" ? "~0.24 GB" : "~0.41 GB"}) once for local filtering.`,
        buttonLabel: "Download & Load",
    },
    downloading: {
        badge: "Downloading",
        detail: (s) => `Downloading d1-omni-600M (${s.dtype}) weights into browser cache…`,
    },
    downloaded: {
        badge: "Cached",
        detail: () => "Weights are cached locally and ready to load into memory.",
        buttonLabel: "Load Model",
    },
    loading: {
        badge: "Loading",
        detail: (s) => `Initializing ONNX session on ${formatBackendLabel(s.backend)}…`,
    },
    ready: {
        badge: "Ready",
        detail: (s) => `d1-omni-600M (${s.dtype}) running locally on ${formatBackendLabel(s.backend)}.`,
    },
    error: {
        badge: "Error",
        detail: (s) => (s.error ? `Load failed: ${s.error}` : "Could not initialize model (network or device error)."),
        buttonLabel: "Retry Load",
    },
};

export function fetchModelStatus(): Promise<ModelStatusSnapshot> {
    return askForStatus({ type: "placid:get-status" });
}

/** Loads the model, then asks for the status again, because the user may have switched models while waiting. */
export async function requestModelLoad(): Promise<ModelStatusSnapshot> {
    await askForStatus({ type: "placid:load-model" });
    return fetchModelStatus();
}

export function requestSetDtype(dtype: ModelQuantization): Promise<ModelStatusSnapshot> {
    return askForStatus({ type: "placid:set-dtype", dtype });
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
    const [backend, { dtype }] = await Promise.all([detectBackend(), loadSettings()]);
    return { state: "error", progress: 0, dtype, backend, error };
}

/** Both model sizes report their status, but the UI shows only the selected one. */
export function onModelStatusUpdated(listener: (status: ModelStatusSnapshot) => void): void {
    chrome.runtime.onMessage.addListener((message: RuntimeRequest) => {
        if (message.type === "placid:status-update") void passOnIfSelected(message.status, listener);
    });
}

async function passOnIfSelected(status: ModelStatusSnapshot, listener: (status: ModelStatusSnapshot) => void): Promise<void> {
    const { dtype } = await loadSettings();
    if (status.dtype === dtype) listener(status);
}

export async function getActiveTabInfo(): Promise<{ tabId: number | null; domain: string; filterable: boolean }> {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const tabId = tab?.id ?? null;
    if (!tab?.url) return { tabId, domain: "Browser page", filterable: false };

    const { protocol, hostname } = new URL(tab.url);
    return { tabId, domain: hostname || protocol.replace(":", ""), filterable: protocol === "http:" || protocol === "https:" };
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
