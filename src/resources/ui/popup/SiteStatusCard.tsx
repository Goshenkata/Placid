import type { ActiveTabInfo } from "../hooks/usePlacidState.ts";
import type { ModelState } from "../../../models/modelTypes.ts";

type SiteStatusCardProps = {
    activeTab: ActiveTabInfo;
    filteredCount: number;
    enabled: boolean;
    isSitePaused: boolean;
    modelState: ModelState;
    onTogglePause: () => void;
};

export function SiteStatusCard({
    activeTab,
    filteredCount,
    enabled,
    isSitePaused,
    modelState,
    onTogglePause,
}: SiteStatusCardProps) {
    let statusLabel = "Ready on this page";
    if (!activeTab.filterable) statusLabel = "Unavailable here";
    else if (!enabled) statusLabel = "Placid is off";
    else if (isSitePaused) statusLabel = "Paused on this site";
    else if (modelState !== "ready") statusLabel = "Waiting for filter";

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
                        {filteredCount} filtered
                    </span>
                    <span>{statusLabel}</span>
                </div>
            </div>

            <button
                type="button"
                disabled={!enabled || !activeTab.filterable}
                onClick={onTogglePause}
                className="shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 transition hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
                {isSitePaused ? "Resume" : "Pause"}
            </button>
        </section>
    );
}
