export type ModelState =
    | "unknown"        // not checked yet (startup)
    | "not-downloaded"
    | "downloading"
    | "downloaded"     // in cache, not in memory
    | "loading"
    | "ready"          // in memory, load() has returned the session
    | "error";

export type ProgressCallback = (percent: number) => void;

/** A model's files and lifecycle: is it downloaded, and loading it. No inference. */
export type Model<Session> = {
    readonly state: ModelState;
    runsOnGpu(): Promise<boolean>;                           // same choice used to load the model
    checkState(): Promise<ModelState>;                       // startup: replaces "unknown"
    load(onProgress?: ProgressCallback): Promise<Session>;   // downloads first if needed; concurrent calls share one load
};

/** A loaded model that scores texts against rules, as many rules as you like per session. */
export type ScoringSession = {
    score(text: string, rules: string[]): Promise<number[]>; // one score per rule: higher = better match; the scale depends on the model
};

export interface LlmMessage {
    role: 'system' | 'user';
    content: string;
}

export type LlmCompletion = (messages: LlmMessage[]) => Promise<string>;

export type LlmSession = {
    complete: LlmCompletion;
    dispose(): Promise<void>;
};
