import { StepSlider, type SliderStep } from "../components/StepSlider.tsx";
import type { FilterRule, FilterSensitivity, IntelligenceMode } from "../uiState.ts";
import { RuleEditorCard } from "./RuleEditorCard.tsx";

const SENSITIVITY_OPTIONS: readonly [
    SliderStep<FilterSensitivity>,
    SliderStep<FilterSensitivity>,
    SliderStep<FilterSensitivity>,
] = [
    { value: "hide-more", label: "Hide more" },
    { value: "balanced", label: "Balanced" },
    { value: "hide-less", label: "Hide less" },
];

const INTELLIGENCE_OPTIONS: readonly [
    SliderStep<IntelligenceMode>,
    SliderStep<IntelligenceMode>,
    SliderStep<IntelligenceMode>,
] = [
    { value: "best-speed", label: "Fast" },
    { value: "better-intelligence", label: "Balanced" },
    { value: "best-intelligence", label: "Thorough" },
];

type RulesTabProps = {
    rules: FilterRule[];
    sensitivity: FilterSensitivity;
    intelligenceMode: IntelligenceMode;
    onUpdateSensitivity: (sensitivity: FilterSensitivity) => void;
    onUpdateIntelligenceMode: (mode: IntelligenceMode) => void;
    onAddBlank: () => void;
    onUpdateRule: (id: string, patch: Partial<FilterRule>) => void;
    onDeleteRule: (rule: FilterRule) => void;
};

export function RulesTab({
    rules,
    sensitivity,
    intelligenceMode,
    onUpdateSensitivity,
    onUpdateIntelligenceMode,
    onAddBlank,
    onUpdateRule,
    onDeleteRule,
}: RulesTabProps) {
    return (
        <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                        Filter Rules
                    </h1>
                    <p className="mt-1 text-[13px] text-slate-600 dark:text-slate-400">
                        Add a topic to blur text about it.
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
                    title="Filter sensitivity"
                    description="Move left to hide more, sometimes too much. Move right to hide less and risk missing matches."
                    steps={SENSITIVITY_OPTIONS}
                    value={sensitivity}
                    onChange={onUpdateSensitivity}
                />

                <StepSlider
                    title="Speed vs. Intelligence"
                    description="Choose how quickly Placid checks each page."
                    steps={INTELLIGENCE_OPTIONS}
                    value={intelligenceMode}
                    onChange={onUpdateIntelligenceMode}
                />
            </div>

            <div className="flex flex-col gap-2.5">
                {rules.length === 0 ? (
                    <div className="rounded-xl border border-slate-200/90 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                        No filters yet.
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
