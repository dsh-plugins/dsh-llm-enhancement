import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isGpt62Model, preserveInstructionsPrefix, supportsGpt62InstructionsHost } from '../lib/gpt62-instructions.js'

test('只在已经验证 prepare 和 descriptor 接口的宿主上启用', () => {
  for (const version of ['0.2.2-rc.5', '0.2.3-alpha.2', '0.2.3-alpha.2+build', '0.3.0-rc.3']) {
    assert.ok(supportsGpt62InstructionsHost(version))
  }
  for (const version of [undefined, '0.2.2-rc.4', '0.2.3-alpha.1', '0.2.3', '0.2.4-alpha.2']) {
    assert.equal(supportsGpt62InstructionsHost(version), false)
  }
})

test('只转换 GPT-6.2 Responses 描述对象', () => {
  for (const name of ['gpt-6.2', 'gpt-6.2-sol', 'gpt-6.2-astra', 'GPT-6.2-Sol', 'gpt-6.2-2026-11-23']) {
    assert.ok(isGpt62Model(name), name)
  }
  for (const name of ['gpt-6', 'gpt-6.1', 'gpt-6.20', 'gpt-6.2x', 'other/gpt-6.2', 'claude', 'gpt-6.2.10']) {
    assert.equal(isGpt62Model(name), false, name)
  }
  const descriptor = Object.freeze({ api: 'openai-responses', compat: Object.freeze({ supportsAdditionalTools: true }) })
  assert.deepEqual(preserveInstructionsPrefix(descriptor, 'gpt-6.2-sol').compat, {
    supportsAdditionalTools: true,
    supportsMidConvoSystemMessages: true,
  })
  assert.equal(descriptor.compat.supportsMidConvoSystemMessages, undefined)
  const existing = preserveInstructionsPrefix(descriptor, 'gpt-6.2-sol')
  assert.equal(preserveInstructionsPrefix(existing, 'gpt-6.2-astra'), existing)
  const chat = { ...descriptor, api: 'openai-completions' }
  assert.equal(preserveInstructionsPrefix(chat, 'gpt-6.2-sol'), chat)
})
