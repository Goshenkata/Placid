import { StepSlider, type SliderStep } from "../components/StepSlider.tsx";
import type { FilterRule, IntelligenceMode } from "../uiState.ts";
import { RuleEditorCard } from "./RuleEditorCard.tsx";

const THRESHOLD_OPTIONS: readonly [SliderStep<number>, SliderStep<number>, SliderStep<number>] = [
    { value: 0.5, label: "50%" },
    { value: 0.75, label: "75%" },
    { value: 0.9, label: "90%" },
];

const INTELLIGENCE_OPTIONS: readonly [
    SliderStep<IntelligenceMode>,
    SliderStep<IntelligenceMode>,
    SliderStep<IntelligenceMode>,
] = [
    { value: "best-speed", label: "Best speed" },
    { value: "better-intelligence", label: "Better intelligence" },
    { value: "best-intelligence", label: "Best intelligence" },
];

const INTELLIGENCE_LABELS: Record<IntelligenceMode, string> = {
    "best-speed": "Best speed",
    "better-intelligence": "Better intelligence",
    "best-intelligence": "Best intelligence",
};

type RulesTabProps = {
    rules: FilterRule[];
    threshold: number;
    intelligenceMode: IntelligenceMode;
    onUpdateThreshold: (threshold: number) => void;
    onUpdateIntelligenceMode: (mode: IntelligenceMode) => void;
    onAddBlank: () => void;
    onUpdateRule: (id: string, patch: Partial<FilterRule>) => void;
    onDeleteRule: (rule: FilterRule) => void;
};

export function RulesTab({
    rules,
    threshold,
    intelligenceMode,
    onUpdateThreshold,
    onUpdateIntelligenceMode,
    onAddBlank,
    onUpdateRule,
    onDeleteRule,
}: RulesTabProps) {
    const thresholdPct = Math.round(threshold * 100);

    return (
        <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                        Filter Rules
                    </h1>
                    <p className="mt-1 text-[13px] text-slate-600 dark:text-slate-400">
                        Enter only the topic you want to hide. Placid asks the local AI about each text fragment
                        and blurs matches at or above the global threshold.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={onAddBlank}
                    className="rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                >
                    + New Filter Rule
                </button>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <StepSlider
                    title="Global Sensitivity Threshold"
                    description="Minimum P(yes) required before a page fragment is blurred."
                    badge={`P(yes) ≥ ${thresholdPct}%`}
                    steps={THRESHOLD_OPTIONS}
                    value={threshold}
                    onChange={onUpdateThreshold}
                />

                <StepSlider
                    title="Speed vs. Intelligence"
                    description="Balance between filtering speed and model reasoning quality."
                    badge={INTELLIGENCE_LABELS[intelligenceMode]}
                    steps={INTELLIGENCE_OPTIONS}
                    value={intelligenceMode}
                    onChange={onUpdateIntelligenceMode}
                />
            </div>

            <div className="flex flex-col gap-2.5">
                {rules.length === 0 ? (
                    <div className="rounded-xl border border-slate-200/90 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                        No filter rules configured. Click &apos;+ New Filter Rule&apos; above to create one.
                    </div>
                ) : (
                    rules.map((rule) => (
                        <RuleEditorCard
                            key={rule.id}
                            rule={rule}
                            onUpdate={(patch) => onUpdateRule(rule.id, patch)}
                            onDelete={() => onDeleteRule(rule)}
                        />
                    ))
                )}
            </div>
        </section>
    );
}
