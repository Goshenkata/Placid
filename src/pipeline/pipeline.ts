/** Decides if a text should be hidden. Each way of combining models is one pipeline. */
export type Pipeline = {
    shouldHide(text: string): Promise<boolean>;
};
