export interface SettingsNamespaceView {
  ns: string
  value: unknown
  user: unknown
  base?: unknown
  revision: number
}

interface RpcError {
  code: string
  message: string
  details?: unknown
}

type RemoteResult<T> = { ok: true; value: T } | { ok: false; error: RpcError }

interface RpcResponse<T> {
  result: RemoteResult<T>
}

export type SettingsPathOp = { op: 'unset'; path: readonly string[] }
  | { op: 'set'; path: readonly string[]; value: unknown }

export interface ProviderDirectoryEntry {
  provider: string
  displayName: string
  settingsNs?: string
  settingsPath?: readonly string[]
  active?: boolean
  declared?: boolean
}

export interface IApiClient {
  llm: {
    providers(input: object): Promise<RpcResponse<{
      providers: Array<ProviderDirectoryEntry>
    }>>
  }
  settings: {
    describe(input: object): Promise<RpcResponse<{ namespaces: SettingsNamespaceView[]; writable: boolean }>>
    update(input: { ns: string; patch: unknown; expectedRevision?: number }): Promise<RpcResponse<SettingsNamespaceView>>
    mutate?(input: { ns: string; ops: readonly SettingsPathOp[]; expectedRevision?: number }): Promise<RpcResponse<SettingsNamespaceView>>
  }
}

export interface ClientApiContext {
  get?(name: string): unknown
  inject?(names: string[], callback: (scope: any) => unknown): unknown
  effect?(fn: () => void | (() => void)): unknown
}

interface RemoteSettingsFace {
  describe(): Promise<RemoteResult<{ namespaces: SettingsNamespaceView[]; writable: boolean }>>
  update?(ns: string, patch: Record<string, unknown>, expectedRevision?: number): Promise<RemoteResult<SettingsNamespaceView>>
  mutate?(ns: string, ops: readonly SettingsPathOp[], expectedRevision?: number): Promise<RemoteResult<SettingsNamespaceView>>
}

interface RemoteLlmFace {
  listProviders?(): Promise<RemoteResult<readonly { id: string; name?: string; label?: string }[]>>
  listConfigurableProviders?(): Promise<RemoteResult<readonly {
    provider: string
    displayName: string
    settingsNs: string
    settingsPath?: readonly string[]
    declared?: boolean
  }[]>>
}

const REMOTE_WAIT_TIMEOUT_MS = 5000

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

function transportError<T>(message: string): RpcResponse<T> {
  return { result: { ok: false, error: { code: 'transport', message } } }
}

async function wrapRemoteCall<T>(call: () => Promise<RemoteResult<T>>): Promise<RpcResponse<T>> {
  try {
    return { result: await call() }
  } catch (error) {
    return transportError(error instanceof Error ? error.message : String(error))
  }
}

function isRemoteSettings(value: unknown): value is RemoteSettingsFace {
  const face = recordOf(value)
  return face !== undefined && typeof face.describe === 'function'
}

function isRemoteLlm(value: unknown): value is RemoteLlmFace {
  const face = recordOf(value)
  return face !== undefined && (typeof face.listConfigurableProviders === 'function' || typeof face.listProviders === 'function')
}

function readLegacyApi(ctx: ClientApiContext): IApiClient | undefined {
  const connection = recordOf(ctx.get?.('connection'))
  const api = recordOf(connection?.api)
  if (api === undefined) return undefined
  const settings = recordOf(api.settings)
  const llm = recordOf(api.llm)
  if (typeof settings?.describe === 'function' || typeof llm?.providers === 'function') {
    return api as unknown as IApiClient
  }
  return undefined
}

function readRemoteMember<T>(
  source: ClientApiContext | undefined,
  name: string,
  check: (value: unknown) => value is T,
): T | undefined {
  const direct = source?.get?.(`remote.${name}`)
  if (check(direct)) return direct
  const remote = recordOf(source?.get?.('remote'))
  const nested = remote?.[name]
  return check(nested) ? nested : undefined
}

/**
 * Resolve host RPCs from legacy `connection.api` when present, or DSH 0.3+ `remote.*`
 * Typert namespaces (`remote.settings`, `remote.llm`).
 */
export function createApiClient(ctx: ClientApiContext): IApiClient {
  const legacy = readLegacyApi(ctx)
  if (legacy !== undefined) return legacy

  let disposed = false
  const disposers = new Set<() => void>()
  ctx.effect?.(() => () => {
    disposed = true
    for (const stop of [...disposers]) stop()
    disposers.clear()
  })

  type Slot<T> = {
    value: T | undefined
    watching: boolean
    waiters: Set<(value: T | undefined) => void>
  }
  const slots = new Map<string, Slot<unknown>>()

  const notify = <T>(slot: Slot<T>, value: T | undefined): void => {
    slot.value = value
    if (value !== undefined) {
      for (const resolve of [...slot.waiters]) resolve(value)
    }
  }

  const ensureSlot = <T>(name: string, check: (value: unknown) => value is T): Slot<T> => {
    let slot = slots.get(name) as Slot<T> | undefined
    if (!slot) {
      slot = { value: readRemoteMember(ctx, name, check), watching: false, waiters: new Set() }
      slots.set(name, slot as Slot<unknown>)
    } else if (slot.value === undefined) {
      const current = readRemoteMember(ctx, name, check)
      if (current !== undefined) slot.value = current
    }
    if (!slot.watching && !disposed && typeof ctx.inject === 'function') {
      slot.watching = true
      const mount = (scope: ClientApiContext) => {
        if (disposed) return
        const mounted = readRemoteMember(scope, name, check)
        if (mounted === undefined) return
        notify(slot, mounted)
        scope.effect?.(() => () => {
          if (slot.value === mounted) slot.value = undefined
        })
      }
      ctx.inject([`remote.${name}`], mount)
      ctx.inject(['remote'], mount)
    }
    return slot
  }

  const waitForSlot = async <T>(name: string, check: (value: unknown) => value is T): Promise<T | undefined> => {
    const legacyNow = readLegacyApi(ctx)
    if (legacyNow !== undefined) return undefined
    const immediate = readRemoteMember(ctx, name, check)
    if (immediate !== undefined) return immediate
    if (disposed || typeof ctx.inject !== 'function') return undefined

    const slot = ensureSlot(name, check)
    if (slot.value !== undefined) return slot.value

    return await new Promise<T | undefined>((resolve) => {
      let settled = false
      const finish = (value: T | undefined) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        slot.waiters.delete(finish)
        disposers.delete(cancel)
        resolve(value)
      }
      const cancel = () => finish(undefined)
      const timer = setTimeout(() => finish(undefined), REMOTE_WAIT_TIMEOUT_MS)
      slot.waiters.add(finish)
      disposers.add(cancel)
    })
  }

  const getSettings = async (): Promise<RemoteSettingsFace | undefined> =>
    waitForSlot('settings', isRemoteSettings)

  return {
    llm: {
      async providers() {
        const legacyNow = readLegacyApi(ctx)
        if (legacyNow?.llm?.providers) return legacyNow.llm.providers({})
        const remoteLlm = await waitForSlot('llm', isRemoteLlm)
        if (!remoteLlm) return transportError('dsh-llm-enhancement: remote.llm is unavailable')

        const [registered, declared] = await Promise.all([
          typeof remoteLlm.listProviders === 'function'
            ? wrapRemoteCall(() => remoteLlm.listProviders!())
            : Promise.resolve<RpcResponse<readonly { id: string; name?: string; label?: string }[]>>({ result: { ok: true, value: [] } }),
          typeof remoteLlm.listConfigurableProviders === 'function'
            ? wrapRemoteCall(() => remoteLlm.listConfigurableProviders!())
            : Promise.resolve<RpcResponse<readonly {
                provider: string
                displayName: string
                settingsNs: string
                settingsPath?: readonly string[]
                declared?: boolean
              }[]>>({ result: { ok: true, value: [] } }),
        ])

        if (!registered.result.ok) return { result: registered.result }
        if (!declared.result.ok) return { result: declared.result }

        const active = new Set(registered.result.value.map(entry => entry.id))
        const declaredKeys = new Set(declared.result.value.map(entry => entry.provider))
        const providers: ProviderDirectoryEntry[] = declared.result.value.map(entry => ({
          provider: entry.provider,
          displayName: entry.displayName,
          settingsNs: entry.settingsNs,
          settingsPath: [...(entry.settingsPath ?? [])],
          active: active.has(entry.provider),
          ...(entry.declared === undefined ? {} : { declared: entry.declared }),
        }))
        for (const entry of registered.result.value) {
          if (declaredKeys.has(entry.id)) continue
          providers.push({
            provider: entry.id,
            displayName: entry.name ?? entry.label ?? entry.id,
            settingsNs: '',
            settingsPath: [],
            active: true,
          })
        }
        return { result: { ok: true, value: { providers } } }
      },
    },
    settings: {
      async describe() {
        const legacyNow = readLegacyApi(ctx)
        if (legacyNow?.settings?.describe) return legacyNow.settings.describe({})
        const remoteSettings = await getSettings()
        if (!remoteSettings) return transportError('dsh-llm-enhancement: remote.settings is unavailable')
        return wrapRemoteCall(() => remoteSettings.describe())
      },
      async update(input) {
        const legacyNow = readLegacyApi(ctx)
        if (legacyNow?.settings?.update) return legacyNow.settings.update(input)
        const remoteSettings = await getSettings()
        if (!remoteSettings || typeof remoteSettings.update !== 'function') {
          return transportError('dsh-llm-enhancement: remote.settings.update is unavailable')
        }
        return wrapRemoteCall(() =>
          remoteSettings.update!(input.ns, recordOf(input.patch) ?? {}, input.expectedRevision),
        )
      },
      async mutate(input) {
        const legacyNow = readLegacyApi(ctx)
        if (legacyNow?.settings?.mutate) return legacyNow.settings.mutate(input)
        const remoteSettings = await getSettings()
        if (!remoteSettings) return transportError('dsh-llm-enhancement: remote.settings is unavailable')
        if (typeof remoteSettings.mutate === 'function') {
          return wrapRemoteCall(() =>
            remoteSettings.mutate!(input.ns, input.ops, input.expectedRevision),
          )
        }
        if (typeof remoteSettings.update === 'function') {
          const patch: Record<string, unknown> = {}
          for (const op of input.ops) {
            const leaf = op.path.at(-1)
            if (op.op !== 'set' || leaf === undefined) {
              return transportError('dsh-llm-enhancement: remote.settings.mutate is unavailable')
            }
            let cursor = patch
            for (const segment of op.path.slice(0, -1)) {
              const existing = recordOf(cursor[segment])
              if (existing !== undefined) {
                cursor = existing
              } else {
                const next: Record<string, unknown> = {}
                cursor[segment] = next
                cursor = next
              }
            }
            cursor[leaf] = op.value
          }
          return wrapRemoteCall(() =>
            remoteSettings.update!(input.ns, patch, input.expectedRevision),
          )
        }
        return transportError('dsh-llm-enhancement: remote.settings.mutate is unavailable')
      },
    },
  }
}

export class EnhancementApiError extends Error {
  readonly code: string
  readonly details: unknown

  constructor(code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'EnhancementApiError'
    this.code = code
    this.details = details
  }
}

export function valueOf<T>(response: RpcResponse<T>): T {
  if (!response.result.ok) {
    throw new EnhancementApiError(response.result.error.code, response.result.error.message, response.result.error.details)
  }
  return response.result.value
}
