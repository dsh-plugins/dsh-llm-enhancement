import type { Context } from '@deepseek-ai/cordis'
import type { HostAPI } from '@dsh-plugin/dsh-loader'
import { installGpt62Instructions, supportsGpt62InstructionsHost } from './gpt62-instructions.js'

export const name = '@dsh-plugin/dsh-llm-enhancement'

export const inject = ['dshLoader', 'llm']

export function apply(ctx: Context & { dshLoader: HostAPI }): void {
  const loader = ctx.dshLoader
  if (supportsGpt62InstructionsHost(loader.dshVersion)) {
    ctx.effect(() => installGpt62Instructions(ctx, loader.patch))
  }
}
