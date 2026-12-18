import { type ClientApiContext } from './api.js';
import { type EnhancementKey } from './locales.js';
export declare const name = "@dsh-plugin/dsh-llm-enhancement";
export declare const inject: string[];
interface ClientContext extends ClientApiContext {
    effect(fn: () => void | (() => void)): void;
    locale: {
        register(id: string, dictionaries: unknown): () => void;
        bind(id: string): (key: EnhancementKey) => string;
    };
    get(name: string): unknown;
}
export declare function apply(ctx: ClientContext): void;
export {};
