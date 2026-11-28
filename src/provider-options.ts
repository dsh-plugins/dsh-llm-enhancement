export const PROVIDER_SETTINGS = 'llm-pi-ai'
export const THINKING_LEVELS = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const

export function isResponsesProtocol(value: unknown): boolean {
  return value === 'openai-responses' || value === 'openai-codex-responses' || value === 'azure-openai-responses'
}

export function recordOf(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

export function providerRow(section: unknown, provider: string): Record<string, unknown> | undefined {
  const providers = recordOf(recordOf(section)?.providers)
  return providers !== undefined && Object.hasOwn(providers, provider)
    ? recordOf(providers[provider])
    : undefined
}
