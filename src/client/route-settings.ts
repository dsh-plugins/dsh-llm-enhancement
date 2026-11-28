export interface ResponsesRoute {
  readonly provider: string
  readonly models: readonly string[]
}

export interface ResponsesOverride {
  readonly provider: string
  readonly model: string
  readonly enabled: boolean
}

export interface ResponsesSettings {
  readonly routes: readonly ResponsesRoute[]
  readonly overrides?: readonly ResponsesOverride[]
}

const REGEX_SPECIALS = /[.+?^${}()|[\]\\]/g

export function patternMatches(pattern: string, value: string): boolean {
  const source = pattern.replace(REGEX_SPECIALS, '\\$&').split('*').join('.*')
  return new RegExp(`^${source}$`, 'i').test(value)
}

function matchesAny(patterns: readonly string[], value: string): boolean {
  return patterns.length === 0 || patterns.some(pattern => patternMatches(pattern, value))
}

export function responsesEnabled(
  selection: { readonly provider: string; readonly model: string },
  settings: ResponsesSettings,
): boolean {
  const override = settings.overrides?.findLast(item => item.provider === selection.provider && item.model === selection.model)
  return override?.enabled ?? settings.routes.some(route => route.provider === selection.provider && matchesAny(route.models, selection.model))
}

export function setResponsesOverride(settings: ResponsesSettings, selection: ResponsesOverride): ResponsesSettings {
  return {
    ...settings,
    overrides: [
      ...(settings.overrides ?? []).filter(item => item.provider !== selection.provider || item.model !== selection.model),
      selection,
    ],
  }
}
