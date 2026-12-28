type SwitchProps = {
    checked: boolean;
    onChange: (checked: boolean) => void;
    size?: "sm" | "md";
    title?: string;
    disabled?: boolean;
};

export function Switch({ checked, onChange, size = "md", title, disabled }: SwitchProps) {
    const isSm = size === "sm";
    return (
        <label
            title={title}
            className={`
                relative inline-flex shrink-0 items-center
                ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
        >
            <input
                type="checkbox"
                className="peer sr-only"
                checked={checked}
                disabled={disabled}
                onChange={(e) => onChange(e.target.checked)}
            />
            <span
                className={`
                    rounded-full bg-slate-300 transition-colors 
                    peer-checked:bg-placid-orange dark:bg-slate-700 dark:peer-checked:bg-placid-orange
                    peer-focus-visible:ring-2 peer-focus-visible:ring-placid-orange peer-focus-visible:ring-offset-2  ${
                    isSm ? "h-[18px] w-8" : "h-5 w-9"
                }`}
            />
            <span
                className={`pointer-events-none absolute left-0.5 rounded-full bg-white shadow transition-transform ${
                    isSm
                        ? `h-3.5 w-3.5 ${checked ? "translate-x-3.5" : "translate-x-0"}`
                        : `h-4 w-4 ${checked ? "translate-x-4" : "translate-x-0"}`
                }`}
            />
        </label>
    );
}
