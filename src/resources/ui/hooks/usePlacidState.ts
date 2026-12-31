import { useCallback, useEffect, useRef, useState } from "react";
import {
    DEFAULT_SETTINGS,
    fetchModelStatus,
    fetchTabStats,
    getActiveTabInfo,
    loadSettings,
    onModelStatusUpdated,
    onSettingsChanged,
    requestModelLoad,
    saveSettings,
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
    const currentSettings = useRef(settings);
    const [modelStatus, setModelStatus] = useState<ModelStatusSnapshot>({
        state: "unknown",
        progress: 0,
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

        function applySettings(updated: PlacidSettings) {
            if (!mounted) return;
            currentSettings.current = updated;
            setSettings(updated);
        }

        onSettingsChanged(applySettings);
        void loadSettings().then((loaded) => {
            if (currentSettings.current === DEFAULT_SETTINGS) applySettings(loaded);
        });

        void fetchModelStatus().then((status) => {
            if (mounted) setModelStatus(status);
        });

        if (options.pollTabStats) {
            void getActiveTabInfo().then(async (tab) => {
                if (!mounted) return;
                setActiveTab(tab);
                const stats = await fetchTabStats(tab.tabId);
                if (mounted) setTabStats(stats);
            });
        }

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

    const updateAndSaveSettings = useCallback((updater: (prev: PlacidSettings) => PlacidSettings) => {
        const next = updater(currentSettings.current);
        currentSettings.current = next;
        setSettings(next);
        return saveSettings(next);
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

    return {
        settings,
        modelStatus,
        activeTab,
        tabStats,
        loadingModel,
        updateAndSaveSettings,
        triggerModelLoad,
    };
}
