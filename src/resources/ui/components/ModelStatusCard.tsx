import { GpuStatus } from "./GpuStatus.tsx";
import { MODEL_STATE_INFO, type ModelStatusSnapshot } from "../uiState.ts";
import { StatusPill } from "./StatusPill.tsx";

type ModelStatusCardProps = {
    status: ModelStatusSnapshot;
    loading: boolean;
    onLoadClick: () => void;
};

export function ModelStatusCard({ status, loading, onLoadClick }: ModelStatusCardProps) {
    const info = MODEL_STATE_INFO[status.state];
    const showProgress = status.state === "downloading" || status.state === "loading";
    const pct = Math.round(status.progress);

    return (
        <section
            aria-label="Local AI model status"
            className="flex flex-col gap-2.5 rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
        >
            <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold">Local AI</span>
                <StatusPill state={status.state} />
            </div>
            <GpuStatus backend={status.backend} />

            {showProgress && (
                <div className="flex flex-col gap-1">
                    {status.state === "downloading" && <span className="text-xs">{pct}%</span>}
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
                {info.buttonLabel && (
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
