import type { DshLoaderUi } from '@dsh-plugin/dsh-loader/client';
import type { IApiClient } from './api.js';
import { type EnhancementKey } from './locales.js';
import { type ClientContext as NativeToolsContext } from './nativeToolsInject.js';
export declare const name = "@dsh-plugin/dsh-llm-enhancement";
export declare const inject: string[];
interface ClientContext extends NativeToolsContext {
    effect(fn: () => void | (() => void)): void;
    locale: {
        register(id: string, dictionaries: unknown): () => void;
        bind(id: string): (key: EnhancementKey) => string;
    };
    get(name: 'connection'): {
        api: IApiClient;
    };
    dshLoaderUi: Pick<DshLoaderUi, 'onDomSettled'>;
}
export declare function apply(ctx: ClientContext): void;
export {};
