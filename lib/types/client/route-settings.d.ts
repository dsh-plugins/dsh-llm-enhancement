export interface ResponsesRoute {
    readonly provider: string;
    readonly models: readonly string[];
}
export interface ResponsesOverride {
    readonly provider: string;
    readonly model: string;
    readonly enabled: boolean;
}
export interface ResponsesSettings {
    readonly routes: readonly ResponsesRoute[];
    readonly overrides?: readonly ResponsesOverride[];
}
export declare function patternMatches(pattern: string, value: string): boolean;
export declare function responsesEnabled(selection: {
    readonly provider: string;
    readonly model: string;
}, settings: ResponsesSettings): boolean;
export declare function setResponsesOverride(settings: ResponsesSettings, selection: ResponsesOverride): ResponsesSettings;
