import { MODEL_STATE_INFO, formatBackendLabel, type ModelStatusSnapshot } from "../uiState.ts";
import { StatusPill } from "./StatusPill.tsx";

type ModelStatusCardProps = {
    status: ModelStatusSnapshot;
    loading: boolean;
    onLoadClick: () => void;
    compact?: boolean;
};

export function ModelStatusCard({ status, loading, onLoadClick, compact = false }: ModelStatusCardProps) {
    const info = MODEL_STATE_INFO[status.state];
    const backendLabel = formatBackendLabel(status.backend);
    const showProgress = status.state === "downloading" || status.state === "loading";
    const pct = Math.round(status.progress);

    return (
        <section
            aria-label="Local AI model status"
            className={`flex flex-col gap-2.5 rounded-xl border border-slate-200/90 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900 ${compact ? "p-3" : "p-4"
                }`}
        >
            <div className="flex items-center justify-between gap-2">
                <div>
                    <div className={compact ? "text-[12.5px] font-semibold" : "text-[14.5px] font-semibold"}>
                        {compact ? "Local AI Model" : "LiquidAI d1-omni-600M Lifecycle"}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono">d1-omni-600M</span>
                        <span>·</span>
                        <span className="font-mono">{status.dtype}</span>
                        <span>·</span>
                        <span>{backendLabel}</span>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                    <StatusPill state={status.state} />
                    {!compact && info.buttonLabel && (
                        <button
                            type="button"
                            disabled={loading}
                            onClick={onLoadClick}
                            className="rounded-md bg-teal-700 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
                        >
                            {info.buttonLabel}
                        </button>
                    )}
                </div>
            </div>

            {showProgress && (
                <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-400">
                        <span>
                            {status.state === "downloading" ? "Downloading weights…" : `Loading into ${backendLabel}…`}
                        </span>
                        {status.state === "downloading" && <span className="font-mono tabular-nums">{pct}%</span>}
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                            className={`h-full rounded-full bg-teal-700 transition-all dark:bg-teal-500 ${status.state === "loading" ? "animate-indeterminate" : ""
                                }`}
                            style={status.state === "downloading" ? { width: `${pct}%` } : undefined}
                        />
                    </div>
                </div>
            )}

            <div className="flex items-center justify-between gap-2">
                <span className="break-words text-xs text-slate-600 dark:text-slate-400">{info.detail(status)}</span>
                {compact && info.buttonLabel && (
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onLoadClick}
                        className="shrink-0 rounded-md bg-teal-700 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
                    >
                        {info.buttonLabel}
                    </button>
                )}
            </div>
        </section>
    );
}
