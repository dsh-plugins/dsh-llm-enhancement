import { installGpt62Instructions } from './gpt62-instructions.js';
export const name = '@dsh-plugin/dsh-llm-enhancement';
export const inject = ['llm'];
export function apply(ctx) {
    ctx.effect(() => installGpt62Instructions(ctx));
}
