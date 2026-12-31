import type { ModelStatusSnapshot } from "../uiState.ts";

export function GpuStatus({ status }: { status: ModelStatusSnapshot }) {
    if (status.state !== "ready" || status.backend === "unknown") return null;
    if (status.backend === "webgpu") {
        return (
            <span className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
                <span aria-hidden="true">⚡</span> GPU acceleration enabled
            </span>
        );
    }

    const firefox = location.protocol === "moz-extension:";
    return (
        <details className="text-xs text-slate-600 dark:text-slate-400">
            <summary className="cursor-pointer text-[11px] font-medium text-amber-800 hover:underline dark:text-amber-300">
                <span aria-hidden="true">🐢</span> GPU not enabled
            </summary>
            <div className="mt-1.5 space-y-1.5">
                {firefox ? (
                    <p>
                        In Firefox Settings, search for “Performance”. Uncheck “Use recommended performance settings”,
                        turn on “Use hardware acceleration when available” and restart Firefox.
                    </p>
                ) : (
                    <>
                        <p>In System settings, turn on “Use graphics acceleration when available” and relaunch Chrome.</p>
                        <button
                            type="button"
                            className="font-medium text-teal-700 hover:underline dark:text-teal-400"
                            onClick={() => void chrome.tabs.create({ url: "chrome://settings/system" })}
                        >
                            Open System settings →
                        </button>
                    </>
                )}
                <p>If WebGPU is still unavailable, Placid uses the CPU. Your GPU or driver may lack support.</p>
            </div>
        </details>
    );
}
