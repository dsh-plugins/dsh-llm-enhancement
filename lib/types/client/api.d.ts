export interface SettingsNamespaceView {
    ns: string;
    value: unknown;
    user: unknown;
    base?: unknown;
    revision: number;
}
interface RpcError {
    code: string;
    message: string;
    details?: unknown;
}
type RemoteResult<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    error: RpcError;
};
interface RpcResponse<T> {
    result: RemoteResult<T>;
}
export type SettingsPathOp = {
    op: 'unset';
    path: readonly string[];
} | {
    op: 'set';
    path: readonly string[];
    value: unknown;
};
export interface ProviderDirectoryEntry {
    provider: string;
    displayName: string;
    settingsNs?: string;
    settingsPath?: readonly string[];
    active?: boolean;
    declared?: boolean;
}
export interface IApiClient {
    llm: {
        providers(input: object): Promise<RpcResponse<{
            providers: Array<ProviderDirectoryEntry>;
        }>>;
    };
    settings: {
        describe(input: object): Promise<RpcResponse<{
            namespaces: SettingsNamespaceView[];
            writable: boolean;
        }>>;
        update(input: {
            ns: string;
            patch: unknown;
            expectedRevision?: number;
        }): Promise<RpcResponse<SettingsNamespaceView>>;
        mutate?(input: {
            ns: string;
            ops: readonly SettingsPathOp[];
            expectedRevision?: number;
        }): Promise<RpcResponse<SettingsNamespaceView>>;
    };
}
export interface ClientApiContext {
    get?(name: string): unknown;
    inject?(names: string[], callback: (scope: any) => unknown): unknown;
    effect?(fn: () => void | (() => void)): unknown;
}
/**
 * Resolve host RPCs from legacy `connection.api` when present, or DSH 0.3+ `remote.*`
 * Typert namespaces (`remote.settings`, `remote.llm`).
 */
export declare function createApiClient(ctx: ClientApiContext): IApiClient;
export declare class EnhancementApiError extends Error {
    readonly code: string;
    readonly details: unknown;
    constructor(code: string, message: string, details?: unknown);
}
export declare function valueOf<T>(response: RpcResponse<T>): T;
export {};
