import type { ModelState } from "../../models/modelTypes.ts";
import { hasGpuAdapter } from "../../utils/webgpu.ts";
import {
    loadSettings,
    onSettingsChanged,
    saveSettings,
    type BackendKind,
    type ModelQuantization,
    type ModelStatusSnapshot,
    type PlacidSettings,
    type RuntimeRequest,
    type ScoreResponse,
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

function hasExtensionRuntime(): boolean {
    return typeof chrome !== "undefined" && typeof chrome.runtime?.sendMessage === "function";
}

async function fallbackModelStatus(error?: string): Promise<ModelStatusSnapshot> {
    const [backend, settings] = await Promise.all([
        hasGpuAdapter()
            .then((hasGpu): BackendKind => (hasGpu ? "webgpu" : "wasm"))
            .catch((): BackendKind => "wasm"),
        loadSettings(),
    ]);
    return {
        state: error ? "error" : "not-downloaded",
        progress: 0,
        dtype: settings.dtype,
        backend,
        error,
    };
}

export async function fetchModelStatus(): Promise<ModelStatusSnapshot> {
    if (hasExtensionRuntime()) {
        try {
            const res = (await chrome.runtime.sendMessage({
                type: "placid:get-status",
            } satisfies RuntimeRequest)) as StatusResponse | undefined;
            if (res?.ok) return res.status;
            if (res && !res.ok) return fallbackModelStatus(res.error);
        } catch {
            // Background message handler is not wired yet — use clean local fallback status.
        }
    }
    return fallbackModelStatus();
}

export async function requestModelLoad(): Promise<ModelStatusSnapshot> {
    if (hasExtensionRuntime()) {
        try {
            const res = (await chrome.runtime.sendMessage({
                type: "placid:load-model",
            } satisfies RuntimeRequest)) as StatusResponse | undefined;
            if (res?.ok) return res.status;
            if (res && !res.ok) return fallbackModelStatus(res.error);
        } catch {
            // Background message handler is not wired yet.
        }
    }
    return fallbackModelStatus("Background model handler is not connected yet.");
}

export async function requestSetDtype(dtype: ModelQuantization): Promise<ModelStatusSnapshot> {
    if (hasExtensionRuntime()) {
        try {
            const res = (await chrome.runtime.sendMessage({
                type: "placid:set-dtype",
                dtype,
            } satisfies RuntimeRequest)) as StatusResponse | undefined;
            if (res?.ok) return res.status;
        } catch {
            // Background message handler is not wired yet.
        }
    }
    const status = await fallbackModelStatus();
    return { ...status, dtype };
}

export async function requestScore(text: string, question: string): Promise<ScoreResponse> {
    if (hasExtensionRuntime()) {
        try {
            const res = (await chrome.runtime.sendMessage({
                type: "placid:score",
                text,
                question,
            } satisfies RuntimeRequest)) as ScoreResponse | undefined;
            if (res) return res;
        } catch {
            // Background message handler is not wired yet.
        }
    }
    return { ok: false, error: "Background model handler is not connected yet." };
}

export function onModelStatusUpdated(listener: (status: ModelStatusSnapshot) => void): void {
    if (!hasExtensionRuntime() || !chrome.runtime.onMessage) return;
    chrome.runtime.onMessage.addListener((message: RuntimeRequest) => {
        if (message && message.type === "placid:status-update") {
            listener(message.status);
        }
    });
}

export async function getActiveTabInfo(): Promise<{ tabId: number | null; domain: string; filterable: boolean }> {
    try {
        if (typeof chrome !== "undefined" && typeof chrome.tabs?.query === "function") {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tab?.url) {
                const parsed = new URL(tab.url);
                const filterable = parsed.protocol === "http:" || parsed.protocol === "https:";
                return {
                    tabId: tab.id ?? null,
                    domain: parsed.hostname || parsed.protocol.replace(":", ""),
                    filterable,
                };
            }
            return { tabId: tab?.id ?? null, domain: "Browser page", filterable: false };
        }
    } catch {
        // Running outside extension context.
    }
    return { tabId: null, domain: "Standalone preview", filterable: false };
}

export async function fetchTabStats(tabId: number | null): Promise<TabFilterStats | null> {
    if (tabId == null || !hasExtensionRuntime()) return null;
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
    if (!hasExtensionRuntime()) return;
    await chrome.runtime
        .sendMessage({ type: "placid:rescan-tab", tabId: tabId ?? undefined } satisfies RuntimeRequest)
        .catch(() => {});
}

export function openOptionsView(): void {
    if (typeof chrome !== "undefined" && typeof chrome.runtime?.openOptionsPage === "function") {
        chrome.runtime.openOptionsPage();
        return;
    }
    window.open("../options/options.html", "_blank", "noopener");
}

/** Rough client-side estimate of token count so users stay within D1OmniSession's 95-token limit. */
export function estimateQuestionTokens(question: string): number {
    const trimmed = question.trim();
    if (!trimmed) return 0;
    const words = trimmed.split(/\s+/).length;
    return Math.ceil(words * 1.3);
}

export async function updateSettings(mutator: (current: PlacidSettings) => void): Promise<PlacidSettings> {
    const current = await loadSettings();
    mutator(current);
    await saveSettings(current);
    return current;
}
