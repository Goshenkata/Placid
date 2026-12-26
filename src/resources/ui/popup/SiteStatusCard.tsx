import type { ActiveTabInfo } from "../hooks/usePlacidState.ts";
import type { ModelState } from "../../../models/modelTypes.ts";
import type { TabFilterStats } from "../uiState.ts";

type SiteStatusCardProps = {
    activeTab: ActiveTabInfo;
    tabStats: TabFilterStats | null;
    enabled: boolean;
    isSitePaused: boolean;
    modelState: ModelState;
    onTogglePause: () => void;
    onRescan: () => void;
};

export function SiteStatusCard({
    activeTab,
    tabStats,
    enabled,
    isSitePaused,
    modelState,
    onTogglePause,
    onRescan,
}: SiteStatusCardProps) {
    const totalFiltered = tabStats?.totalFiltered ?? 0;
    const scannedCount = tabStats?.scannedCount ?? 0;

    let statusLabel = "Ready on this page";
    if (!activeTab.filterable) statusLabel = "Not a web page";
    else if (!enabled) statusLabel = "Placid is off";
    else if (isSitePaused) statusLabel = "Paused on this site";
    else if (modelState !== "ready") statusLabel = "Load model to filter";
    else if (scannedCount > 0) statusLabel = `Scanned ${scannedCount} blocks`;

    return (
        <section
            aria-label="Current site status"
            className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
        >
            <div className="min-w-0 flex-1">
                <div className="truncate font-mono text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                    {activeTab.domain}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-slate-600 dark:text-slate-400">
                    <span className="inline-flex items-center rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 tabular-nums dark:bg-teal-500/15 dark:text-teal-300">
                        {totalFiltered} filtered
                    </span>
                    <span>{statusLabel}</span>
                </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
                <button
                    type="button"
                    disabled={!enabled || isSitePaused || !activeTab.filterable || modelState !== "ready"}
                    onClick={onRescan}
                    title="Re-scan current page"
                    className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-45 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                >
                    Rescan
                </button>
                <button
                    type="button"
                    disabled={!enabled || !activeTab.filterable}
                    onClick={onTogglePause}
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 transition hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                    {isSitePaused ? "Resume" : "Pause"}
                </button>
            </div>
        </section>
    );
}
