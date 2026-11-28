import type { Context } from '@deepseek-ai/cordis';
import type { HostAPI } from '@dsh-plugin/dsh-loader';
export declare const name = "@dsh-plugin/dsh-llm-enhancement";
export declare const inject: string[];
export declare function apply(ctx: Context & {
    dshLoader: HostAPI;
}): void;
