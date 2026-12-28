import type { ModelState } from "../../../models/modelTypes.ts";
import { MODEL_STATE_INFO } from "../uiState.ts";

const PILL_STYLES: Record<ModelState, { pill: string; dot: string }> = {
    ready: {
        pill: "bg-emerald-100/90 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
        dot: "bg-emerald-600 dark:bg-emerald-400",
    },
    downloading: {
        pill: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
        dot: "bg-sky-600 dark:bg-sky-400 animate-pulse",
    },
    loading: {
        pill: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
        dot: "bg-sky-600 dark:bg-sky-400 animate-pulse",
    },
    unknown: {
        pill: "bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
        dot: "bg-slate-500 dark:bg-slate-400",
    },
    "not-downloaded": {
        pill: "bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
        dot: "bg-slate-500 dark:bg-slate-400",
    },
    downloaded: {
        pill: "bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
        dot: "bg-slate-500 dark:bg-slate-400",
    },
    error: {
        pill: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
        dot: "bg-rose-600 dark:bg-rose-400",
    },
};

export function StatusPill({ state }: { state: ModelState }) {
    const style = PILL_STYLES[state];
    const label = MODEL_STATE_INFO[state].badge;
    return (
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${style.pill}`}>
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
            <span>{label}</span>
        </span>
    );
}
