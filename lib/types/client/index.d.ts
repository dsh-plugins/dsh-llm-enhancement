import type { IApiClient } from './api.js';
import { type EnhancementKey } from './locales.js';
import { type ClientContext as NativeToolsContext } from './nativeToolsInject.js';
export declare const name = "@dsh-plugin/dsh-llm-enhancement";
export declare const inject: string[];
interface ClientContext extends Omit<NativeToolsContext, 'onDomSettled'> {
    effect(fn: () => void | (() => void)): void;
    locale: {
        register(id: string, dictionaries: unknown): () => void;
        bind(id: string): (key: EnhancementKey) => string;
    };
    get(name: 'connection'): {
        api: IApiClient;
    };
}
export declare function apply(ctx: ClientContext): void;
export {};
