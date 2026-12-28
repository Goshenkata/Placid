export type SliderStep<T> = {
    value: T;
    label: string;
};

type StepSliderProps<T> = {
    title: string;
    description: string;
    badge: string;
    steps: readonly [SliderStep<T>, SliderStep<T>, SliderStep<T>];
    value: T;
    onChange: (next: T) => void;
};

export function StepSlider<T>({ title, description, badge, steps, value, onChange }: StepSliderProps<T>) {
    const rawIndex = steps.findIndex((s) => s.value === value);
    const activeIndex = rawIndex >= 0 ? rawIndex : 0;

    return (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-2">
                <div>
                    <h2 className="text-[14.5px] font-semibold">{title}</h2>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{description}</p>
                </div>
                <span className="shrink-0 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800 tabular-nums dark:bg-teal-500/15 dark:text-teal-300">
                    {badge}
                </span>
            </div>

            <div className="flex flex-col gap-1.5 pt-0.5">
                <input
                    type="range"
                    min={0}
                    max={steps.length - 1}
                    step={1}
                    value={activeIndex}
                    aria-label={title}
                    onChange={(e) => onChange(steps[Number(e.target.value)].value)}
                    className="h-1.5 w-full accent-teal-700 dark:accent-teal-500"
                />

                <div className="grid grid-cols-3 text-xs">
                    {steps.map((step, idx) => {
                        const isActive = idx === activeIndex;
                        const align = idx === 0 ? "text-left" : idx === 1 ? "text-center" : "text-right";
                        return (
                            <button
                                key={step.label}
                                type="button"
                                onClick={() => onChange(step.value)}
                                className={`${align} transition ${
                                    isActive
                                        ? "font-semibold text-teal-700 dark:text-teal-300"
                                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                                }`}
                            >
                                {step.label}
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
