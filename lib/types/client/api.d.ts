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
interface RpcResponse<T> {
    result: {
        ok: true;
        value: T;
    } | {
        ok: false;
        error: RpcError;
    };
}
export type SettingsPathOp = {
    op: 'unset';
    path: readonly string[];
} | {
    op: 'set';
    path: readonly string[];
    value: unknown;
};
export interface IApiClient {
    llm: {
        providers(input: object): Promise<RpcResponse<{
            providers: Array<{
                provider: string;
                displayName: string;
                settingsNs?: string;
            }>;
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
export declare class EnhancementApiError extends Error {
    readonly code: string;
    readonly details: unknown;
    constructor(code: string, message: string, details?: unknown);
}
export declare function valueOf<T>(response: RpcResponse<T>): T;
export {};
