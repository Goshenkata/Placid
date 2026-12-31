import { topicQuestion } from "../../../shared/topicPrompt.ts";
import { Switch } from "../components/Switch.tsx";
import { type FilterRule, isActiveRule } from "../uiState.ts";

type PopupRuleListProps = {
    rules: FilterRule[];
    threshold: number;
    matchesByRule: Record<string, number>;
    onToggleRule: (ruleId: string, enabled: boolean) => void;
};

export function PopupRuleList({ rules, threshold, matchesByRule, onToggleRule }: PopupRuleListProps) {
    const activeCount = rules.filter(isActiveRule).length;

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
                    <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        P(yes) ≥ {Math.round(threshold * 100)}%
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                        {activeCount} of {rules.length}
                    </span>
                </div>
            </div>

            <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto pr-0.5">
                {rules.length === 0 ? (
                    <div className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                        No filter rules yet. Open settings to add one.
                    </div>
                ) : (
                    rules.map((rule) => {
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
                                        <span className="truncate">{rule.label}</span>
                                        {matchCount > 0 && (
                                            <span className="rounded-full bg-teal-50 px-1.5 py-0.2 text-[10.5px] font-semibold text-teal-800 tabular-nums dark:bg-teal-500/15 dark:text-teal-300">
                                                {matchCount}
                                            </span>
                                        )}
                                    </div>
                                    <div className="mt-0.5 line-clamp-2 text-[11.5px] text-slate-600 dark:text-slate-400">
                                        {topicQuestion(rule.topic) || "No topic entered"}
                                    </div>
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
