import { useCallback, useRef, useState } from "react";
import { BrandMark } from "../components/BrandMark.tsx";
import { StatusPill } from "../components/StatusPill.tsx";
import { Switch } from "../components/Switch.tsx";
import { usePlacidState } from "../hooks/usePlacidState.ts";
import {
    MODEL_STATE_INFO,
    formatBackendLabel,
    type IntelligenceMode,
    type ModelQuantization,
    type PipelineKind,
} from "../uiState.ts";
import { PausedSitesTab } from "./PausedSitesTab.tsx";
import { RulesTab } from "./RulesTab.tsx";

type TabId = "rules" | "sites";

const NAV_ITEMS: Array<{ id: TabId; label: string }> = [
    { id: "rules", label: "Filter Rules" },
    { id: "sites", label: "Paused Sites" },
];

const MODE_CONFIG: Record<IntelligenceMode, { pipeline: PipelineKind; dtype: ModelQuantization }> = {
    "best-speed": { pipeline: "discriminative", dtype: "q4" },
    "better-intelligence": { pipeline: "discriminative", dtype: "q8" },
    "best-intelligence": { pipeline: "embedding-llm", dtype: "q8" },
};

export function OptionsApp() {
    const [activeTab, setActiveTab] = useState<TabId>("rules");
    const [toast, setToast] = useState<string | null>(null);
    const toastTimer = useRef<number | null>(null);

    const {
        settings,
        modelStatus,
        loadingModel,
        updateAndSaveSettings,
        triggerModelLoad,
        changeDtype,
    } = usePlacidState();

    const showToast = useCallback((msg: string) => {
        setToast(msg);
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(null), 2400);
    }, []);

    const modelActionLabel = MODEL_STATE_INFO[modelStatus.state].buttonLabel;

    const handleUpdateIntelligenceMode = (intelligenceMode: IntelligenceMode) => {
        const mapped = MODE_CONFIG[intelligenceMode];
        void updateAndSaveSettings((prev) => ({
            ...prev,
            intelligenceMode,
            pipeline: mapped.pipeline,
            dtype: mapped.dtype,
        }));
        if (mapped.dtype !== settings.dtype) {
            void changeDtype(mapped.dtype);
        }
    };

    return (
        <div className="min-h-screen bg-slate-50 text-[13.5px] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
            <div className="mx-auto grid max-w-5xl grid-cols-1 items-start gap-6 px-5 pt-6 pb-12 md:grid-cols-[220px_minmax(0,1fr)]">
                {/* Sidebar */}
                <aside className="flex flex-col gap-4 md:sticky md:top-6">
                    <BrandMark subtitle="v0.1.0 · Local AI Filter" />

                    <nav aria-label="Settings sections" className="flex flex-col gap-1">
                        {NAV_ITEMS.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setActiveTab(item.id)}
                                className={`rounded-lg px-3 py-2 text-left text-[13px] font-medium transition ${
                                    activeTab === item.id
                                        ? "bg-teal-50 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300"
                                        : "text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
                                }`}
                            >
                                {item.label}
                            </button>
                        ))}
                    </nav>

                    {/* Compact Model & Global Toggle */}
                    <div className="flex flex-col gap-2 rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                                Model
                            </span>
                            <StatusPill state={modelStatus.state} />
                        </div>
                        <div className="font-mono text-xs">d1-omni-600M</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-mono">{modelStatus.dtype}</span> ·{" "}
                            <span>{formatBackendLabel(modelStatus.backend)}</span>
                        </div>
                        {modelActionLabel && (
                            <button
                                type="button"
                                disabled={loadingModel}
                                onClick={() => void triggerModelLoad()}
                                className="mt-0.5 w-full rounded-md bg-teal-700 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
                            >
                                {modelActionLabel}
                            </button>
                        )}
                        <div className="flex items-center justify-between border-t border-slate-200/80 pt-2 dark:border-slate-800">
                            <span className="text-xs font-medium">Global Filter</span>
                            <Switch
                                size="sm"
                                checked={settings.enabled}
                                onChange={(enabled) => {
                                    void updateAndSaveSettings((prev) => ({ ...prev, enabled }));
                                    showToast(enabled ? "Placid enabled" : "Placid paused globally");
                                }}
                            />
                        </div>
                    </div>
                </aside>

                {/* Main Panel */}
                <main className="min-w-0">
                    {activeTab === "rules" && (
                        <RulesTab
                            rules={settings.rules}
                            threshold={settings.threshold}
                            intelligenceMode={settings.intelligenceMode}
                            onUpdateThreshold={(threshold) =>
                                void updateAndSaveSettings((prev) => ({ ...prev, threshold }))
                            }
                            onUpdateIntelligenceMode={handleUpdateIntelligenceMode}
                            onAddBlank={() => {
                                void updateAndSaveSettings((prev) => ({
                                    ...prev,
                                    rules: [
                                        {
                                            id: `rule-${Date.now()}`,
                                            label: "Custom Filter",
                                            question: "Does this text discuss a topic I want to hide?",
                                            enabled: true,
                                        },
                                        ...prev.rules,
                                    ],
                                }));
                                showToast("Created new filter rule");
                            }}
                            onUpdateRule={(id, patch) =>
                                void updateAndSaveSettings((prev) => ({
                                    ...prev,
                                    rules: prev.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
                                }))
                            }
                            onDeleteRule={(rule) => {
                                void updateAndSaveSettings((prev) => ({
                                    ...prev,
                                    rules: prev.rules.filter((r) => r.id !== rule.id),
                                }));
                                showToast(`Deleted "${rule.label}"`);
                            }}
                        />
                    )}

                    {activeTab === "sites" && (
                        <PausedSitesTab
                            pausedDomains={settings.pausedDomains}
                            onAddDomain={(domain) => {
                                if (settings.pausedDomains.includes(domain)) return;
                                void updateAndSaveSettings((prev) => ({
                                    ...prev,
                                    pausedDomains: [domain, ...prev.pausedDomains],
                                }));
                                showToast(`Paused filtering on ${domain}`);
                            }}
                            onRemoveDomain={(domain) => {
                                void updateAndSaveSettings((prev) => ({
                                    ...prev,
                                    pausedDomains: prev.pausedDomains.filter((d) => d !== domain),
                                }));
                                showToast(`Resumed filtering on ${domain}`);
                            }}
                        />
                    )}
                </main>
            </div>

            {toast && (
                <div
                    role="status"
                    aria-live="polite"
                    className="fixed right-5 bottom-5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900"
                >
                    {toast}
                </div>
            )}
        </div>
    );
}
