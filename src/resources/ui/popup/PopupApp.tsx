import { BrandMark } from "../components/BrandMark.tsx";
import { ModelStatusCard } from "../components/ModelStatusCard.tsx";
import { Switch } from "../components/Switch.tsx";
import { usePlacidState } from "../hooks/usePlacidState.ts";
import { openOptionsView, requestTabRescan } from "../uiState.ts";
import { PopupRuleList } from "./PopupRuleList.tsx";
import { SiteStatusCard } from "./SiteStatusCard.tsx";

export function PopupApp() {
    const {
        settings,
        modelStatus,
        activeTab,
        tabStats,
        loadingModel,
        updateAndSaveSettings,
        triggerModelLoad,
    } = usePlacidState({ pollTabStats: true });

    const isSitePaused = settings.pausedDomains.includes(activeTab.domain);

    const handleTogglePauseSite = () => {
        void updateAndSaveSettings((prev) => {
            const exists = prev.pausedDomains.includes(activeTab.domain);
            const pausedDomains = exists
                ? prev.pausedDomains.filter((d) => d !== activeTab.domain)
                : [...prev.pausedDomains, activeTab.domain];
            return { ...prev, pausedDomains };
        });
    };

    const handleToggleRule = (ruleId: string, enabled: boolean) => {
        void updateAndSaveSettings((prev) => ({
            ...prev,
            rules: prev.rules.map((r) => (r.id === ruleId ? { ...r, enabled } : r)),
        }));
    };

    return (
        <div className="flex w-[368px] flex-col gap-2.5 bg-slate-50 p-3 text-[13.5px] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
            {/* Header */}
            <header className="flex items-center justify-between px-0.5 pb-0.5">
                <BrandMark subtitle="Topic filter" />
                <div className="flex items-center gap-2">
                    <Switch
                        checked={settings.enabled}
                        title="Enable or disable Placid globally"
                        onChange={(enabled) => void updateAndSaveSettings((prev) => ({ ...prev, enabled }))}
                    />
                    <button
                        type="button"
                        onClick={openOptionsView}
                        title="Open settings"
                        aria-label="Open settings"
                        className="grid h-7 w-7 place-items-center rounded-md text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                        <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.9"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        >
                            <circle cx="12" cy="12" r="3" />
                            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                        </svg>
                    </button>
                </div>
            </header>

            <SiteStatusCard
                activeTab={activeTab}
                tabStats={tabStats}
                enabled={settings.enabled}
                isSitePaused={isSitePaused}
                modelState={modelStatus.state}
                onTogglePause={handleTogglePauseSite}
                onRescan={() => void requestTabRescan(activeTab.tabId)}
            />

            <PopupRuleList
                rules={settings.rules}
                onSave={({ id, label, topic }) => updateAndSaveSettings((prev) => ({
                    ...prev,
                    rules: id
                        ? prev.rules.map((rule) => rule.id === id ? { ...rule, label, topic } : rule)
                        : [{ id: crypto.randomUUID(), label, topic, enabled: true }, ...prev.rules],
                }))}
                matchesByRule={tabStats?.matchesByRule ?? {}}
                onToggleRule={handleToggleRule}
            />

            <ModelStatusCard
                status={modelStatus}
                loading={loadingModel}
                onLoadClick={() => void triggerModelLoad()}
            />

            <footer className="mt-auto flex items-center justify-between px-0.5 pt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span>Runs on this device</span>
                <button
                    type="button"
                    onClick={openOptionsView}
                    className="font-medium text-teal-700 hover:underline dark:text-teal-400"
                >
                    Manage rules &amp; settings →
                </button>
            </footer>
        </div>
    );
}
