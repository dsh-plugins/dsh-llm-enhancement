import { type ProviderEntry } from './model-cards.ts';
/** 通过公开目录和 `@dsh-plugin/dsh-config-api` 独立配置接口读写路由。 */
export interface ClientContext {
    readonly onDomSettled: (listener: () => void) => () => void;
    readonly connection: {
        api: {
            llm: {
                providers(input: object): Promise<{
                    result: {
                        ok: true;
                        value: {
                            providers: ProviderEntry[];
                        };
                    } | {
                        ok: false;
                        error: {
                            message: string;
                        };
                    };
                }>;
            };
        };
    };
    effect(callback: () => (() => void)): unknown;
}
/** 勾选只修改草稿；宿主保存成功关闭编辑器后，才提交独立的路由配置。 */
export declare function registerNativeTools(ctx: ClientContext): void;
