import type { DshLoaderUi } from '@dsh-plugin/dsh-loader/client'
import type { IApiClient } from './api.js'
import { en, zh, type EnhancementKey } from './locales.js'
import { startProviderSettingsInjection } from './providerSettingsInject.js'
import { registerNativeTools, type ClientContext as NativeToolsContext } from './nativeToolsInject.js'

export const name = '@dsh-plugin/dsh-llm-enhancement'
export const inject = ['locale', 'connection', 'dshLoaderUi']

interface ClientContext extends NativeToolsContext {
  effect(fn: () => void | (() => void)): void
  locale: {
    register(id: string, dictionaries: unknown): () => void
    bind(id: string): (key: EnhancementKey) => string
  }
  get(name: 'connection'): { api: IApiClient }
  dshLoaderUi: Pick<DshLoaderUi, 'onDomSettled'>
}

export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register('dsh-llm-enhancement', { zh, en }))
  const t = ctx.locale.bind('dsh-llm-enhancement')
  const api = ctx.get('connection').api
  ctx.effect(() => {
    const listeners = new Set<() => void>()
    const onDomSettled = (listener: () => void): (() => void) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    }
    const stop = ctx.dshLoaderUi.onDomSettled(() => {
      for (const listener of listeners) { listener() }
    })
    const stopProviders = startProviderSettingsInjection(api, t, onDomSettled)
    return () => {
      stopProviders()
      stop()
    }
  })
  registerNativeTools(ctx)
}
