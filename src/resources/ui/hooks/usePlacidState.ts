import { useCallback, useEffect, useRef, useState } from "react";
import {
    DEFAULT_SETTINGS,
    fetchFilteredCount,
    fetchModelStatus,
    getActiveTabInfo,
    loadSettings,
    onModelStatusUpdated,
    onSettingsChanged,
    requestModelLoad,
    saveSettings,
    type ModelStatusSnapshot,
    type PlacidSettings,
} from "../uiState.ts";

export type ActiveTabInfo = {
    tabId: number | null;
    domain: string;
    filterable: boolean;
};

export function usePlacidState(options: { pollFilteredCount?: boolean } = {}) {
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
    const [filteredCount, setFilteredCount] = useState(0);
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

        if (options.pollFilteredCount) {
            void getActiveTabInfo().then((tab) => {
                if (mounted) setActiveTab(tab);
            });
        }

        onModelStatusUpdated((status) => {
            if (mounted) setModelStatus(status);
        });

        return () => {
            mounted = false;
        };
    }, [options.pollFilteredCount]);

    useEffect(() => {
        const { tabId } = activeTab;
        if (!options.pollFilteredCount || tabId == null) return;
        const updateCount = () => void fetchFilteredCount(tabId).then(setFilteredCount);
        updateCount();
        const id = window.setInterval(updateCount, 1000);
        return () => window.clearInterval(id);
    }, [options.pollFilteredCount, activeTab]);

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
        filteredCount,
        loadingModel,
        updateAndSaveSettings,
        triggerModelLoad,
    };
}
