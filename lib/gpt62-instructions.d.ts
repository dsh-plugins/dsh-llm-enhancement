import type { Context } from '@deepseek-ai/cordis';
import type { HostAPI } from '@dsh-plugin/dsh-loader';
interface Descriptor {
    api?: string;
    compat?: Record<string, unknown>;
}
export declare function supportsGpt62InstructionsHost(version?: string): boolean;
export declare function isGpt62Model(model: string): boolean;
export declare function preserveInstructionsPrefix<T extends Descriptor>(model: T, name: string): T;
/** Run only model lookup for a genuine agent request; leave the stored transcript and SDK payload alone. */
export declare function installGpt62Instructions(ctx: Context, patch: HostAPI['patch']): () => void;
export {};
