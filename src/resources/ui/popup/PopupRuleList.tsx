import { useState } from "react";
import { TOPIC_PROMPT, normalizeTopic, topicQuestion } from "../../../shared/topicPrompt.ts";
import { Switch } from "../components/Switch.tsx";
import { type FilterRule, isActiveRule } from "../uiState.ts";

type RuleDraft = { id?: string; label: string; topic: string };

type PopupRuleListProps = {
    rules: FilterRule[];
    onSave: (draft: RuleDraft) => Promise<void>;
    matchesByRule: Record<string, number>;
    onToggleRule: (ruleId: string, enabled: boolean) => void;
};

export function PopupRuleList({ rules, onSave, matchesByRule, onToggleRule }: PopupRuleListProps) {
    const [draft, setDraft] = useState<RuleDraft | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(false);
    const topic = normalizeTopic(draft?.topic ?? "");
    const activeCount = rules.filter(isActiveRule).length;

    function cancel() {
        setDraft(null);
        setError(false);
    }

    const editor = draft && (
        <form
            key={draft.id ?? "new"}
            className="flex flex-col gap-1.5 text-xs"
            onKeyDown={(event) => {
                if (event.key === "Escape" && !saving) {
                    event.preventDefault();
                    cancel();
                }
            }}
            onSubmit={async (event) => {
                event.preventDefault();
                if (!topic || saving) return;
                setError(false);
                setSaving(true);
                try {
                    await onSave({ id: draft.id, label: draft.label.trim() || topic, topic });
                    setDraft(null);
                } catch {
                    setError(true);
                } finally {
                    setSaving(false);
                }
            }}
        >
            {draft.id && (
                <input
                    aria-label="Rule name"
                    placeholder={topic || "Rule name"}
                    value={draft.label}
                    disabled={saving}
                    onChange={(event) => setDraft({ ...draft, label: event.target.value })}
                    className="rounded-md border border-slate-300 px-2 py-1.5 font-semibold"
                />
            )}
            <div className="flex items-center gap-1.5">
                <label className="flex min-w-0 flex-1 items-center gap-1 rounded-md border border-slate-300 px-2 py-1.5 focus-within:border-teal-600">
                    <span className="shrink-0">{TOPIC_PROMPT}</span>
                    <input
                        autoFocus
                        aria-label="Topic to hide"
                        placeholder="e.g. wars"
                        value={draft.topic}
                        disabled={saving}
                        onChange={(event) => setDraft({ ...draft, topic: event.target.value })}
                        className="min-w-0 flex-1 outline-none"
                    />
                </label>
                <button disabled={!topic || saving} className="rounded-md bg-teal-700 px-3 py-1.5 text-white disabled:opacity-50">
                    {draft.id ? "Save" : "Add"}
                </button>
            </div>
            {error && <span role="alert">Couldn’t save. Try again.</span>}
        </form>
    );

    return (
        <section
            aria-label="Active filter rules"
            className="flex flex-col gap-2.5 rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
        >
            <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                    Filters
                </span>
                <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                        {activeCount} of {rules.length}
                    </span>
                    <button
                        type="button"
                        aria-label={draft === null ? "Add filter" : "Cancel"}
                        disabled={saving}
                        onClick={() => draft ? cancel() : setDraft({ label: "", topic: "" })}
                        className="grid size-6 place-items-center rounded-md bg-teal-700 text-lg leading-none text-white hover:bg-teal-800"
                    >
                        {draft === null ? "+" : "×"}
                    </button>
                </div>
            </div>

            {draft && !draft.id && editor}

            <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto pr-0.5">
                {rules.length === 0 && draft === null ? (
                    <div className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                        Use + to add a topic to hide.
                    </div>
                ) : (
                    rules.map((rule) => {
                        if (draft?.id === rule.id) return editor;
                        const matchCount = matchesByRule[rule.id] ?? 0;
                        return (
                            <div
                                key={rule.id}
                                className={`flex items-start justify-between gap-2.5 rounded-lg border border-slate-200/80 bg-slate-50/70 p-2 transition-opacity dark:border-slate-800 dark:bg-slate-950/60 ${
                                    rule.enabled ? "" : "opacity-55"
                                }`}
                            >
                                <button
                                    type="button"
                                    aria-label={`Edit ${rule.label || rule.topic}`}
                                    disabled={saving}
                                    onClick={() => {
                                        setError(false);
                                        setDraft({
                                            id: rule.id,
                                            label: rule.label === rule.topic ? "" : rule.label,
                                            topic: rule.topic,
                                        });
                                    }}
                                    className="min-w-0 flex-1 text-left hover:underline"
                                >
                                    <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-900 dark:text-slate-100">
                                        <span className="truncate">{rule.label}</span>
                                        {matchCount > 0 && (
                                            <span className="rounded-full bg-teal-50 px-1.5 py-0.2 text-[10.5px] font-semibold text-teal-800 tabular-nums dark:bg-teal-500/15 dark:text-teal-300">
                                                {matchCount}
                                            </span>
                                        )}
                                    </span>
                                    {rule.label !== rule.topic && <span className="mt-0.5 line-clamp-2 text-[11.5px] text-slate-600 dark:text-slate-400">
                                        {topicQuestion(rule.topic) || "No topic entered"}
                                    </span>}
                                </button>

                                <Switch
                                    size="sm"
                                    checked={rule.enabled}
                                    title={rule.enabled ? `Disable ${rule.label}` : `Enable ${rule.label}`}
                                    onChange={(checked) => onToggleRule(rule.id, checked)}
                                />
                            </div>
                        );
                    })
                )}
            </div>
        </section>
    );
}
