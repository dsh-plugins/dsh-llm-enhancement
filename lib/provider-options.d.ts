export declare const PROVIDER_SETTINGS = "llm-pi-ai";
export declare const THINKING_LEVELS: readonly ["off", "minimal", "low", "medium", "high", "xhigh", "max"];
export declare function isResponsesProtocol(value: unknown): boolean;
export declare function recordOf(value: unknown): Record<string, unknown> | undefined;
export declare function providerRow(section: unknown, provider: string): Record<string, unknown> | undefined;
