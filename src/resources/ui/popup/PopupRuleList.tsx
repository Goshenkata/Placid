import { useEffect, useState } from "react";
import { TOPIC_PROMPT, normalizeTopic } from "../../../shared/topicPrompt.ts";
import { Switch } from "../components/Switch.tsx";
import { type FilterRule, isActiveRule } from "../uiState.ts";

type PopupRuleListProps = {
    rules: FilterRule[];
    onSave: (draft: { id?: string; label: string; topic: string }) => Promise<void>;
    matchesByRule: Record<string, number>;
    onToggleRule: (ruleId: string, enabled: boolean) => void;
};

type EditableTextProps = {
    value: string;
    label: string;
    onSave: (value: string) => void;
};

function EditableText({ value, label, onSave }: EditableTextProps) {
    return (
        <span
            role="textbox"
            aria-label={label}
            contentEditable="plaintext-only"
            suppressContentEditableWarning
            spellCheck={false}
            className="outline-none empty:before:text-slate-400 empty:before:content-[attr(data-empty)]"
            data-empty={label === "Topic" ? "No topic entered" : "Rule name"}
            onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key !== "Enter" && event.key !== "Escape") return;
                event.preventDefault();
                if (event.key === "Escape") event.currentTarget.textContent = value;
                event.currentTarget.blur();
            }}
            onBlur={(event) => {
                const text = event.currentTarget.innerText.trim().replace(/\s*\n\s*/g, " ");
                const next = text || value;
                event.currentTarget.textContent = next;
                if (next !== value) onSave(next);
            }}
        >
            {value}
        </span>
    );
}

export function PopupRuleList({ rules, onSave, matchesByRule, onToggleRule }: PopupRuleListProps) {
    const [draft, setDraft] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(false);
    const topic = normalizeTopic(draft ?? "");
    const activeCount = rules.filter(isActiveRule).length;

    useEffect(() => {
        function finishEdit() {
            const active = document.activeElement;
            if (active instanceof HTMLElement && active.isContentEditable) active.blur();
        }
        window.addEventListener("pagehide", finishEdit);
        return () => window.removeEventListener("pagehide", finishEdit);
    }, []);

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
                        onClick={() => {
                            setDraft(draft === null ? "" : null);
                            setError(false);
                        }}
                        className="grid size-6 place-items-center rounded-md bg-teal-700 text-lg leading-none text-white hover:bg-teal-800"
                    >
                        {draft === null ? "+" : "×"}
                    </button>
                </div>
            </div>

            {draft !== null && (
                <form
                    className="flex items-center gap-1.5 text-xs"
                    onSubmit={async (event) => {
                        event.preventDefault();
                        if (!topic || saving) return;
                        setError(false);
                        setSaving(true);
                        try {
                            await onSave({ label: topic, topic });
                            setDraft(null);
                        } catch {
                            setError(true);
                        } finally {
                            setSaving(false);
                        }
                    }}
                >
                    <label className="flex min-w-0 flex-1 items-center gap-1 rounded-md border border-slate-300 px-2 py-1.5 focus-within:border-teal-600">
                        <span className="shrink-0">{TOPIC_PROMPT}</span>
                        <input
                            autoFocus
                            aria-label="Topic to hide"
                            placeholder="e.g. wars"
                            value={draft}
                            disabled={saving}
                            onChange={(event) => setDraft(event.target.value)}
                            className="min-w-0 flex-1 outline-none"
                        />
                    </label>
                    <button disabled={!topic || saving} className="rounded-md bg-teal-700 px-3 py-1.5 text-white disabled:opacity-50">
                        Add
                    </button>
                </form>
            )}
            {error && <span role="alert">Couldn’t save. Try again.</span>}

            <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto pr-0.5">
                {rules.length === 0 && draft === null ? (
                    <div className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                        Use + to add a topic to hide.
                    </div>
                ) : (
                    rules.map((rule) => {
                        const singleLine = rule.label === rule.topic;
                        const matchCount = matchesByRule[rule.id] ?? 0;
                        return (
                            <div
                                key={rule.id}
                                className={`flex items-start justify-between gap-2.5 rounded-lg border border-slate-200/80 bg-slate-50/70 p-2 transition-opacity dark:border-slate-800 dark:bg-slate-950/60 ${
                                    rule.enabled ? "" : "opacity-55"
                                }`}
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-900 dark:text-slate-100">
                                        <span className="truncate">
                                            <EditableText
                                                label={singleLine ? "Topic" : "Rule name"}
                                                value={rule.label}
                                                onSave={(label) => void onSave({
                                                    id: rule.id, label, topic: singleLine ? label : rule.topic,
                                                })}
                                            />
                                        </span>
                                        {matchCount > 0 && (
                                            <span className="rounded-full bg-teal-50 px-1.5 py-0.2 text-[10.5px] font-semibold text-teal-800 tabular-nums dark:bg-teal-500/15 dark:text-teal-300">
                                                {matchCount}
                                            </span>
                                        )}
                                    </div>
                                    {!singleLine && (
                                        <div className="mt-0.5 line-clamp-2 text-[11.5px] text-slate-600 dark:text-slate-400">
                                            {rule.topic && `${TOPIC_PROMPT} `}
                                            <EditableText
                                                label="Topic"
                                                value={rule.topic}
                                                onSave={(topic) => void onSave({ id: rule.id, label: rule.label, topic })}
                                            />
                                            {rule.topic && "?"}
                                        </div>
                                    )}
                                </div>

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
