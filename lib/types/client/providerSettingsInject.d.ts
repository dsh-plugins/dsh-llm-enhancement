import { type IApiClient } from './api.js';
import type { EnhancementKey } from './locales.js';
type Translate = (key: EnhancementKey) => string;
export declare function startProviderSettingsInjection(api: IApiClient, t: Translate, onDomSettled?: (listener: () => void) => () => void): () => void;
export {};
