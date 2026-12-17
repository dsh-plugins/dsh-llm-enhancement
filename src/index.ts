import type { Context } from '@deepseek-ai/cordis'
import { installGpt62Instructions } from './gpt62-instructions.js'

export const name = '@dsh-plugin/dsh-llm-enhancement'

export const inject = ['llm']

export function apply(ctx: Context): void {
  ctx.effect(() => installGpt62Instructions(ctx))
}
