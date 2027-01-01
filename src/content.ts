import { PageFilter } from "./filtering/pageFilter.ts";
import { RemotePipeline } from "./pipeline/remotePipeline.ts";
import {
    isFilteringOn,
    loadSettings,
    onSettingsChanged,
    type PlacidSettings,
    type RuntimeRequest,
} from "./shared/protocol.ts";

/** Group nearby settings changes into one rescan. */
const SETTINGS_CHANGE_DELAY_MS = 500;

let pageFilter: PageFilter | null = null;
let settingsTimer: ReturnType<typeof setTimeout> | undefined;

void loadSettings().then(restartFilter);

onSettingsChanged((settings) => {
    clearTimeout(settingsTimer);
    settingsTimer = setTimeout(() => restartFilter(settings), SETTINGS_CHANGE_DELAY_MS);
});

chrome.runtime.onMessage.addListener((message: RuntimeRequest, _sender, sendResponse) => {
    if (message.type === "placid:get-filtered-count") sendResponse(pageFilter?.filteredCount ?? 0);
});

/** A new filter forgets the old verdicts, which came from the old settings. */
function restartFilter(settings: PlacidSettings): void {
    pageFilter?.stop();
    pageFilter = null;
    if (!isFilteringOn(settings, location.hostname)) return;

    pageFilter = new PageFilter(document.body, new RemotePipeline());
    pageFilter.start();
}
