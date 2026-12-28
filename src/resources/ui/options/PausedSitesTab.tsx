import { useState, type FormEvent } from "react";

type PausedSitesTabProps = {
    pausedDomains: string[];
    onAddDomain: (domain: string) => void;
    onRemoveDomain: (domain: string) => void;
};

export function PausedSitesTab({ pausedDomains, onAddDomain, onRemoveDomain }: PausedSitesTabProps) {
    const [draft, setDraft] = useState("");

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        const cleaned = draft
            .trim()
            .toLowerCase()
            .replace(/^https?:\/\//, "")
            .replace(/\/.*$/, "");
        if (!cleaned) return;
        onAddDomain(cleaned);
        setDraft("");
    };

    return (
        <section className="flex flex-col gap-4">
            <div>
                <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                    Paused Sites
                </h1>
                <p className="mt-1 text-[13px] text-slate-600 dark:text-slate-400">
                    Placid will never scan or hide elements on domains listed below.
                </p>
            </div>

            <div className="flex flex-col gap-3.5 rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
                <form onSubmit={handleSubmit} className="flex gap-2">
                    <label className="sr-only" htmlFor="domain-input">
                        Domain to pause
                    </label>
                    <input
                        id="domain-input"
                        type="text"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder="e.g. docs.github.com or en.wikipedia.org"
                        autoComplete="off"
                        className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-[13px] text-slate-900 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-600/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                    />
                    <button
                        type="submit"
                        className="shrink-0 rounded-md bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                    >
                        Add domain
                    </button>
                </form>

                <div className="flex flex-col gap-1.5">
                    {pausedDomains.length === 0 ? (
                        <div className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                            No paused sites. Placid will run on every website.
                        </div>
                    ) : (
                        pausedDomains.map((domain) => (
                            <div
                                key={domain}
                                className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60"
                            >
                                <span className="font-mono text-[12.5px]">{domain}</span>
                                <button
                                    type="button"
                                    onClick={() => onRemoveDomain(domain)}
                                    className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                                >
                                    Remove
                                </button>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </section>
    );
}
