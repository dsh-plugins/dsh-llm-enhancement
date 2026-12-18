import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import * as cordis from '@deepseek-ai/cordis'
import { JSDOM } from 'jsdom'

const __dirname = dirname(fileURLToPath(import.meta.url))
const bundlePath = resolve(__dirname, '../lib/client.js')
const require = createRequire(import.meta.url)

function installDom() {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', {
    url: 'http://localhost/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  })
  dom.window.fetch = async () => ({
    ok: false,
    status: 404,
    json: async () => ({ error: 'not found' }),
    text: async () => '',
  })
  dom.window.EventSource = class MockEventSource {
    addEventListener() {}
    removeEventListener() {}
    close() {}
  }

  const keys = [
    'window',
    'document',
    'MutationObserver',
    'Element',
    'Node',
    'HTMLElement',
    'HTMLInputElement',
    'HTMLSelectElement',
    'HTMLButtonElement',
    'Event',
    'CustomEvent',
    'MouseEvent',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'EventSource',
    'fetch',
  ]
  const previous = new Map()
  for (const key of keys) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value: dom.window[key],
    })
  }

  const restore = () => {
    for (const key of keys) {
      const desc = previous.get(key)
      if (desc) {
        Object.defineProperty(globalThis, key, desc)
      } else {
        delete globalThis[key]
      }
    }
    dom.window.close()
  }

  return { dom, restore }
}

function loadClientModule(dom) {
  let declaration
  dom.window.__ModuleLoader__ = {
    load(entry) {
      declaration = entry
    },
  }
  const source = readFileSync(bundlePath, 'utf8')
  dom.window.eval(source)
  assert.ok(declaration, 'lib/client.js should register a module via __ModuleLoader__.load')

  return declaration.factory((id) => {
    if (id === '@deepseek-ai/cordis') return cordis
    try {
      return require(id)
    } catch (error) {
      if (
        id === 'react'
        || id === 'react/jsx-runtime'
        || id === 'react-dom'
        || id === 'react-dom/client'
      ) {
        return {
          Fragment: Symbol.for('react.fragment'),
          createContext: defaultValue => ({
            Provider: () => null,
            Consumer: () => null,
            _currentValue: defaultValue,
          }),
          useContext: ctx => ctx?._currentValue,
          useState: init => [typeof init === 'function' ? init() : init, () => {}],
          useEffect: () => {},
          useLayoutEffect: () => {},
          useMemo: fn => fn(),
          useCallback: fn => fn,
          useRef: current => ({ current }),
          forwardRef: fn => fn,
          memo: fn => fn,
          createRoot: () => ({ render: () => {}, unmount: () => {} }),
          flushSync: fn => fn(),
          createElement: (...args) => ({ type: args[0], props: args[1] ?? {} }),
          jsx: (...args) => ({ type: args[0], props: args[1] ?? {} }),
          jsxs: (...args) => ({ type: args[0], props: args[1] ?? {} }),
        }
      }
      throw error
    }
  })
}

async function waitFor(predicate, label, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const result = predicate()
    if (result) return result
    await new Promise(resolveTimer => setTimeout(resolveTimer, 15))
  }
  throw new Error(`Timed out waiting for: ${label}`)
}

function createProviderEditorCard(document, providerLabel = 'TestProvider') {
  const card = document.createElement('li')
  const title = document.createElement('span')
  title.textContent = providerLabel
  card.appendChild(title)

  const editor = document.createElement('div')
  const row = document.createElement('div')
  const label = document.createElement('span')
  label.textContent = 'API 协议'
  const protocolSelect = document.createElement('select')
  protocolSelect.setAttribute('aria-label', 'API 协议')
  const option = document.createElement('option')
  option.value = 'openai-responses'
  option.textContent = 'Responses'
  protocolSelect.appendChild(option)
  row.append(label, protocolSelect)

  const saveButton = document.createElement('button')
  saveButton.textContent = '保存'

  editor.append(row, saveButton)
  card.appendChild(editor)

  return { card, editor, saveButton }
}

test('activates cleanly on Cordis 4 DSH 0.3.0-rc.3 without connection.api and persists via remote.settings', async () => {
  const { dom, restore } = installDom()
  try {
    const mod = loadClientModule(dom)
    assert.equal(mod.name, '@dsh-plugin/dsh-llm-enhancement')
    assert.deepEqual(Array.from(mod.inject), ['locale'])

    const settingsValue = {
      providers: {
        'test-route': {
          api: 'openai-responses',
        },
      },
    }
    const mutateCalls = []
    let listProvidersCalls = 0
    let listConfigurableCalls = 0
    let describeCalls = 0

    const root = new Context()
    root.provide('locale', {
      register: () => () => {},
      bind: () => key => key,
    })
    root.provide('connection', {})

    const fiber = root.plugin(mod)

    await new Promise(resolveTimer => setTimeout(resolveTimer, 25))

    root.provide('remote.llm', {
      listProviders: async () => {
        listProvidersCalls += 1
        return { ok: true, value: [{ id: 'test-route', name: 'TestProvider' }] }
      },
      listConfigurableProviders: async () => {
        listConfigurableCalls += 1
        return {
          ok: true,
          value: [{ provider: 'test-route', displayName: 'TestProvider', settingsNs: 'llm-pi-ai' }],
        }
      },
    })

    root.provide('remote.settings', {
      describe: async () => {
        describeCalls += 1
        return {
          ok: true,
          value: {
            writable: true,
            hasDocument: false,
            namespaces: [{ ns: 'llm-pi-ai', revision: 4, user: settingsValue, value: settingsValue, base: {} }],
          },
        }
      },
      mutate: async (ns, ops, expectedRevision) => {
        mutateCalls.push({ ns, ops, expectedRevision })
        return { ok: true, value: { revision: 5 } }
      },
    })

    const first = createProviderEditorCard(dom.window.document)
    dom.window.document.body.appendChild(first.card)

    const reasoningContainer = await waitFor(
      () => first.card.querySelector('[data-dsh-llm-enhancement-provider-setting="reasoning"]'),
      'reasoning setting injection via remote.*',
    )
    const reasoningSelect = reasoningContainer.querySelector('select')
    assert.ok(reasoningSelect, 'injected reasoning field should contain a <select>')

    reasoningSelect.value = 'high'
    reasoningSelect.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
    first.saveButton.click()
    first.editor.remove()

    await waitFor(() => mutateCalls.length === 1, 'remote.settings.mutate call after save & editor unmount')

    assert.equal(listConfigurableCalls >= 1 || listProvidersCalls >= 1, true)
    assert.equal(describeCalls >= 1, true)
    assert.deepEqual(JSON.parse(JSON.stringify(mutateCalls[0])), {
      ns: 'llm-pi-ai',
      ops: [{ op: 'set', path: ['providers', 'test-route', 'reasoning'], value: 'high' }],
      expectedRevision: 4,
    })

    const second = createProviderEditorCard(dom.window.document)
    dom.window.document.body.appendChild(second.card)
    await waitFor(
      () => second.card.querySelector('[data-dsh-llm-enhancement-provider-setting="reasoning"]'),
      'second reasoning field before dispose',
    )

    await fiber.dispose()
    assert.equal(
      dom.window.document.querySelectorAll('[data-dsh-llm-enhancement-provider-setting]').length,
      0,
      'fiber.dispose() should remove all injected provider setting elements',
    )
  } finally {
    restore()
  }
})

test('supports legacy connection.api fallback without remote.* services', async () => {
  const { dom, restore } = installDom()
  try {
    const mod = loadClientModule(dom)
    const mutateCalls = []
    const settingsValue = { providers: { 'legacy-route': {} } }

    const root = new Context()
    root.provide('locale', {
      register: () => () => {},
      bind: () => key => key,
    })
    root.provide('connection', {
      api: {
        llm: {
          providers: async () => ({
            result: {
              ok: true,
              value: {
                providers: [{ provider: 'legacy-route', displayName: 'LegacyProvider', settingsNs: 'llm-pi-ai' }],
              },
            },
          }),
        },
        settings: {
          describe: async () => ({
            result: {
              ok: true,
              value: {
                writable: true,
                namespaces: [{ ns: 'llm-pi-ai', revision: 7, user: settingsValue, value: settingsValue, base: {} }],
              },
            },
          }),
          mutate: async (payload) => {
            mutateCalls.push(payload)
            return {
              result: {
                ok: true,
                value: { revision: 8, ns: 'llm-pi-ai', user: settingsValue, value: settingsValue },
              },
            }
          },
        },
      },
    })

    const fiber = root.plugin(mod)
    const { card, editor, saveButton } = createProviderEditorCard(dom.window.document, 'LegacyProvider')
    dom.window.document.body.appendChild(card)

    const reasoningContainer = await waitFor(
      () => card.querySelector('[data-dsh-llm-enhancement-provider-setting="reasoning"]'),
      'reasoning setting injection via legacy connection.api',
    )
    const reasoningSelect = reasoningContainer.querySelector('select')
    assert.ok(reasoningSelect)

    reasoningSelect.value = 'medium'
    reasoningSelect.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
    saveButton.click()
    editor.remove()

    await waitFor(() => mutateCalls.length === 1, 'legacy connection.api.settings.mutate call')
    assert.deepEqual(JSON.parse(JSON.stringify(mutateCalls[0])), {
      ns: 'llm-pi-ai',
      ops: [{ op: 'set', path: ['providers', 'legacy-route', 'reasoning'], value: 'medium' }],
      expectedRevision: 7,
    })

    await fiber.dispose()
  } finally {
    restore()
  }
})
