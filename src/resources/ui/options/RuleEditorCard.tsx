import { useEffect, useRef, useState } from "react";
import { TOPIC_PROMPT, topicQuestion } from "../../../shared/topicPrompt.ts";
import { Switch } from "../components/Switch.tsx";
import { QUESTION_MAX_TOKENS, estimateQuestionTokens, type FilterRule } from "../uiState.ts";

type RuleEditorCardProps = {
    rule: FilterRule;
    onUpdate: (patch: Partial<FilterRule>) => void;
    onDelete: () => void;
};

export function RuleEditorCard({ rule, onUpdate, onDelete }: RuleEditorCardProps) {
    // Storage notifications can arrive behind the user's typing.
    const [draft, setDraft] = useState<Partial<FilterRule>>({});
    const pending = useRef<(() => void) | null>(null);
    const timer = useRef<number | undefined>(undefined);

    function saveDraft() {
        window.clearTimeout(timer.current);
        pending.current?.();
        pending.current = null;
    }

    function edit(patch: Partial<FilterRule>) {
        setDraft(patch);
        pending.current = () => onUpdate(patch);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(saveDraft, 350);
    }

    function finishEditing() {
        saveDraft();
        setDraft({});
    }

    useEffect(() => {
        window.addEventListener("pagehide", saveDraft);
        return () => {
            window.removeEventListener("pagehide", saveDraft);
            window.clearTimeout(timer.current);
        };
    }, []);

    const topic = draft.topic ?? rule.topic;
    const estTokens = estimateQuestionTokens(topicQuestion(topic));
    const overLimit = estTokens > QUESTION_MAX_TOKENS;

    return (
        <article className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-slate-200/90 bg-white p-2.5 shadow-2xs lg:grid-cols-[9rem_minmax(0,1fr)_auto] dark:border-slate-800 dark:bg-slate-900">
            <input
                type="text"
                aria-label="Rule name"
                value={draft.label ?? rule.label}
                placeholder="Rule name"
                onChange={(e) => edit({ label: e.target.value })}
                onBlur={finishEditing}
                className="min-w-0 rounded-md px-2 py-1.5 text-[13px] font-semibold focus:ring-2 focus:ring-teal-600/30 focus:outline-none"
            />
            <label className="group col-span-2 row-start-2 flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[13px] focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600/20 lg:col-span-1 lg:col-start-2 lg:row-start-1 dark:border-slate-700 dark:bg-slate-950">
                <span className="shrink-0 text-slate-600 dark:text-slate-400">{TOPIC_PROMPT}</span>
                <input
                    type="text"
                    aria-label="Topic to hide"
                    value={topic}
                    placeholder="e.g. wars"
                    onChange={(e) => edit({ topic: e.target.value })}
                    onBlur={finishEditing}
                    className="min-w-0 flex-1 bg-transparent outline-none"
                />
                <span className={`text-[11px] tabular-nums ${overLimit ? "font-semibold text-rose-600" : "hidden text-slate-400 group-focus-within:inline"}`}>
                    ~{estTokens}/{QUESTION_MAX_TOKENS}
                </span>
            </label>
            <div className="flex items-center gap-2">
                <Switch size="sm" checked={rule.enabled} onChange={(enabled) => onUpdate({ enabled })} />
                <button
                    type="button"
                    onClick={onDelete}
                    className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                >
                    Delete
                </button>
            </div>
        </article>
    );
}
