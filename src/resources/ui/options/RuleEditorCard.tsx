import { TOPIC_PROMPT, topicQuestion } from "../../../shared/topicPrompt.ts";
import { Switch } from "../components/Switch.tsx";
import { QUESTION_MAX_TOKENS, estimateQuestionTokens, type FilterRule } from "../uiState.ts";

type RuleEditorCardProps = {
    rule: FilterRule;
    onUpdate: (patch: Partial<FilterRule>) => void;
    onDelete: () => void;
};

export function RuleEditorCard({ rule, onUpdate, onDelete }: RuleEditorCardProps) {
    const estTokens = estimateQuestionTokens(topicQuestion(rule.topic));
    const overLimit = estTokens > QUESTION_MAX_TOKENS;

    return (
        <article className="flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3">
                <input
                    type="text"
                    value={rule.label}
                    placeholder="Rule name (e.g. Spoilers)"
                    onChange={(e) => onUpdate({ label: e.target.value })}
                    className="w-full max-w-xs rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[13px] font-semibold text-slate-900 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-600/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                />
                <div className="flex items-center gap-2.5">
                    <Switch size="sm" checked={rule.enabled} onChange={(enabled) => onUpdate({ enabled })} />
                    <button
                        type="button"
                        onClick={onDelete}
                        className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-500 transition hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                    >
                        Delete
                    </button>
                </div>
            </div>

            <label className="flex flex-col gap-1.5">
                <span className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
                    <span>{TOPIC_PROMPT}…</span>
                    <span
                        className={`text-[11px] tabular-nums ${
                            overLimit ? "font-semibold text-rose-600 dark:text-rose-400" : "text-slate-400"
                        }`}
                    >
                        ~{estTokens} / {QUESTION_MAX_TOKENS} tokens
                    </span>
                </span>
                <input
                    type="text"
                    value={rule.topic}
                    placeholder="e.g. wars"
                    onChange={(e) => onUpdate({ topic: e.target.value })}
                    className="w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[13px] text-slate-900 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-600/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                />
            </label>
        </article>
    );
}
