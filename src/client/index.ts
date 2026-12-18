import { createApiClient, type ClientApiContext } from './api.js'
import { en, zh, type EnhancementKey } from './locales.js'
import { startProviderSettingsInjection } from './providerSettingsInject.js'
import { registerNativeTools } from './nativeToolsInject.js'

export const name = '@dsh-plugin/dsh-llm-enhancement'
export const inject = ['locale']

interface ClientContext extends ClientApiContext {
  effect(fn: () => void | (() => void)): void
  locale: {
    register(id: string, dictionaries: unknown): () => void
    bind(id: string): (key: EnhancementKey) => string
  }
  get(name: string): unknown
}

function createDomSettledSource(): {
  subscribe(listener: () => void): () => void
  dispose(): void
} {
  const listeners = new Set<() => void>()
  let observer: MutationObserver | undefined
  let scheduled = false
  let disposed = false

  const flush = (): void => {
    scheduled = false
    if (disposed) return
    for (const listener of [...listeners]) {
      try {
        listener()
      } catch {
        // Keep other DOM observers running if one pass fails.
      }
    }
  }

  const ensureObserver = (): void => {
    if (observer || disposed || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
    const target = document.documentElement ?? document.body
    if (!target) return
    observer = new MutationObserver(() => {
      if (scheduled || disposed) return
      scheduled = true
      queueMicrotask(flush)
    })
    observer.observe(target, { childList: true, subtree: true })
  }

  return {
    subscribe(listener: () => void): () => void {
      if (disposed) return () => {}
      listeners.add(listener)
      ensureObserver()
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0 && observer) {
          observer.disconnect()
          observer = undefined
        }
      }
    },
    dispose(): void {
      disposed = true
      listeners.clear()
      observer?.disconnect()
      observer = undefined
    },
  }
}

export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register('dsh-llm-enhancement', { zh, en }))
  const t = ctx.locale.bind('dsh-llm-enhancement')
  const api = createApiClient(ctx)
  const domSettled = createDomSettledSource()
  ctx.effect(() => {
    const stopProviders = startProviderSettingsInjection(api, t, domSettled.subscribe)
    return () => {
      stopProviders()
      domSettled.dispose()
    }
  })
  registerNativeTools({
    onDomSettled: domSettled.subscribe,
    connection: { api },
    effect: cb => ctx.effect(cb),
  })
}
