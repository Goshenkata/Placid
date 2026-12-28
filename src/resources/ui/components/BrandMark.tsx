import myLogo from "../assets/logo.png";

export function BrandMark({ subtitle }: { subtitle: string }) {
    return (
        <div className="flex items-center gap-2.5">
            <img
                src={myLogo}
                alt="Placid"
                className="h-7 w-7 shrink-0 rounded-lg object-cover"
            />
            <div>
                <div className="text-[15px] leading-tight font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                    Placid
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</div>
            </div>
        </div>
    );
}
