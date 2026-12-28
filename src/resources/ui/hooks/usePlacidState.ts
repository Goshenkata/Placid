import { useCallback, useEffect, useState } from "react";
import {
    DEFAULT_SETTINGS,
    fetchModelStatus,
    fetchTabStats,
    getActiveTabInfo,
    loadSettings,
    onModelStatusUpdated,
    onSettingsChanged,
    requestModelLoad,
    requestSetDtype,
    saveSettings,
    type ModelQuantization,
    type ModelStatusSnapshot,
    type PlacidSettings,
    type TabFilterStats,
} from "../uiState.ts";

export type ActiveTabInfo = {
    tabId: number | null;
    domain: string;
    filterable: boolean;
};

export function usePlacidState(options: { pollTabStats?: boolean } = {}) {
    const [settings, setSettings] = useState<PlacidSettings>(DEFAULT_SETTINGS);
    const [modelStatus, setModelStatus] = useState<ModelStatusSnapshot>({
        state: "unknown",
        progress: 0,
        dtype: "q4",
        backend: "unknown",
    });
    const [activeTab, setActiveTab] = useState<ActiveTabInfo>({
        tabId: null,
        domain: "Loading…",
        filterable: false,
    });
    const [tabStats, setTabStats] = useState<TabFilterStats | null>(null);
    const [loadingModel, setLoadingModel] = useState(false);

    useEffect(() => {
        let mounted = true;

        void (async () => {
            const [loadedSettings, tab, status] = await Promise.all([
                loadSettings(),
                getActiveTabInfo(),
                fetchModelStatus(),
            ]);
            if (!mounted) return;
            setSettings(loadedSettings);
            setActiveTab(tab);
            setModelStatus(status);

            if (options.pollTabStats) {
                const stats = await fetchTabStats(tab.tabId);
                if (mounted) setTabStats(stats);
            }
        })();

        onSettingsChanged((updated) => {
            if (mounted) setSettings(updated);
        });

        onModelStatusUpdated((status) => {
            if (mounted) setModelStatus(status);
        });

        return () => {
            mounted = false;
        };
    }, [options.pollTabStats]);

    useEffect(() => {
        if (!options.pollTabStats || activeTab.tabId == null) return;
        const id = window.setInterval(async () => {
            const stats = await fetchTabStats(activeTab.tabId);
            setTabStats(stats);
        }, 1000);
        return () => window.clearInterval(id);
    }, [options.pollTabStats, activeTab.tabId]);

    const updateAndSaveSettings = useCallback(async (updater: (prev: PlacidSettings) => PlacidSettings) => {
        setSettings((prev) => {
            const next = updater(prev);
            void saveSettings(next);
            return next;
        });
    }, []);

    const triggerModelLoad = useCallback(async () => {
        if (loadingModel) return modelStatus;
        setLoadingModel(true);
        try {
            const nextStatus = await requestModelLoad();
            setModelStatus(nextStatus);
            return nextStatus;
        } finally {
            setLoadingModel(false);
        }
    }, [loadingModel, modelStatus]);

    const changeDtype = useCallback(async (dtype: ModelQuantization) => {
        setSettings((prev) => {
            const next = { ...prev, dtype };
            void saveSettings(next);
            return next;
        });
        const nextStatus = await requestSetDtype(dtype);
        setModelStatus(nextStatus);
    }, []);

    return {
        settings,
        modelStatus,
        activeTab,
        tabStats,
        loadingModel,
        updateAndSaveSettings,
        triggerModelLoad,
        changeDtype,
    };
}
