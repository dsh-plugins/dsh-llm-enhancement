export const PROVIDER_SETTINGS = 'llm-pi-ai';
export const THINKING_LEVELS = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
export function isResponsesProtocol(value) {
    return value === 'openai-responses' || value === 'openai-codex-responses' || value === 'azure-openai-responses';
}
export function recordOf(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
        ? value
        : undefined;
}
export function providerRow(section, provider) {
    const providers = recordOf(recordOf(section)?.providers);
    return providers !== undefined && Object.hasOwn(providers, provider)
        ? recordOf(providers[provider])
        : undefined;
}
