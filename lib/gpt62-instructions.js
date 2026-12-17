import { AsyncLocalStorage } from 'node:async_hooks';
import { isResponsesProtocol } from './provider-options.js';
function patchMethod(target, key, wrap) {
    const original = target[key];
    if (typeof original !== 'function') {
        return { dispose() { } };
    }
    const ownDescriptor = Object.getOwnPropertyDescriptor(target, key);
    const wrapped = wrap(original);
    target[key] = wrapped;
    return {
        dispose() {
            if (target[key] !== wrapped)
                return;
            if (ownDescriptor)
                Object.defineProperty(target, key, ownDescriptor);
            else
                Reflect.deleteProperty(target, key);
        },
    };
}
// These are the stock Host builds whose prepare/stream descriptor seam is verified.
export function supportsGpt62InstructionsHost(version) {
    return /^(?:0\.2\.(?:2-rc\.5|3-alpha\.2)|0\.3\.\d+(?:-[0-9A-Za-z.-]+)?)(?:\+[0-9A-Za-z.-]+)?$/.test(version ?? '');
}
export function isGpt62Model(model) {
    return /^gpt-6\.2(?:$|[-_.:][a-z][a-z0-9._:-]*$|[-_:]\d[a-z0-9._:-]*$)/i.test(model);
}
export function preserveInstructionsPrefix(model, name) {
    if (!isGpt62Model(name) || !isResponsesProtocol(model.api) || model.compat?.supportsMidConvoSystemMessages === true)
        return model;
    return { ...model, compat: { ...model.compat, supportsMidConvoSystemMessages: true } };
}
/** Run only model lookup for a genuine agent request; leave the stored transcript and SDK payload alone. */
export function installGpt62Instructions(ctx) {
    const runtime = (Reflect.get(ctx.llm, Symbol.for('cordis.original')) ?? ctx.llm);
    if (typeof runtime.prepareCall !== 'function' || typeof runtime.registration !== 'function')
        return () => { };
    // Use object identity from the actual agent/request waterfall, not a user/model-provided flag.
    const marked = new WeakSet();
    const scope = new AsyncLocalStorage();
    const adapterHooks = new Map();
    const agentHooks = new Map();
    let active = true;
    const hookAgent = (agent) => {
        if (agentHooks.has(agent))
            return;
        agentHooks.set(agent, agent.ctx.on('agent/request', async (_payload, next) => {
            const config = await next();
            if (active && isGpt62Model(config.model))
                marked.add(config);
            return config;
        }, { prepend: true }));
    };
    const hookAdapter = (adapter) => {
        if (adapterHooks.has(adapter) || typeof adapter.modelOf !== 'function' || typeof adapter.prepareCall !== 'function')
            return;
        const handle = patchMethod(adapter, 'modelOf', original => function (snapshot, provider, model) {
            const descriptor = original.call(this, snapshot, provider, model);
            const call = scope.getStore();
            if (!active || call === undefined || call.consumed || provider !== call.route.provider || model !== call.route.model)
                return descriptor;
            call.consumed = true;
            const adapted = preserveInstructionsPrefix(descriptor, model);
            call.changed = adapted !== descriptor;
            if (call.phase !== 'stream' || adapted === descriptor)
                return descriptor;
            // pi-ai couples additional_tools to the same capability. Leave its previous
            // effective tool layout intact; this clone is only for the current stream.
            return adapted.compat?.supportsAdditionalTools === true
                ? { ...adapted, compat: { ...adapted.compat, supportsAdditionalTools: false } }
                : adapted;
        });
        try {
            const prepared = patchMethod(adapter, 'prepareCall', original => async function (provider, model, ...args) {
                const call = scope.getStore();
                const result = await original.call(this, provider, model, ...args);
                if (!active || call?.phase !== 'prepare' || !call.changed || provider !== call.route.provider || model !== call.route.model)
                    return result;
                // Do not enable unrelated tool-update capabilities from conversationUpdates.
                return { ...result, model: { ...result.model, systemPromptUpdate: 'in-history' } };
            });
            adapterHooks.set(adapter, () => { prepared.dispose(); handle.dispose(); });
        }
        catch (error) {
            handle.dispose();
            throw error;
        }
    };
    const prepare = patchMethod(runtime, 'prepareCall', original => async function (config, ...args) {
        if (!active || !marked.delete(config))
            return original.call(this, config, ...args);
        let adapter;
        try {
            adapter = this.registration?.(config.provider).adapter;
        }
        catch {
            return original.call(this, config, ...args);
        } // preserve host errors and fallback
        if (adapter === undefined || typeof adapter.modelOf !== 'function' || typeof adapter.prepareCall !== 'function')
            return original.call(this, config, ...args);
        hookAdapter(adapter);
        const lookup = { route: config, phase: 'prepare', consumed: false };
        const result = await scope.run(lookup, () => original.call(this, config, ...args));
        if (!lookup.changed)
            return result;
        return Object.freeze({
            ...result,
            stream(request) {
                if (!active || request.purpose !== undefined || request.sessionId === undefined || request.provider !== config.provider || request.model !== config.model) {
                    return result.stream(request);
                }
                // Preserve synchronous host errors, the original request identity, and async-iterator disposal.
                const call = { route: config, phase: 'stream', consumed: false };
                const iterator = scope.run(call, () => result.stream(request)[Symbol.asyncIterator]());
                return {
                    [Symbol.asyncIterator]() {
                        return {
                            next: value => scope.run(call, () => iterator.next(value)),
                            return: value => scope.run(call, () => iterator.return?.(value) ?? Promise.resolve({ done: true, value })),
                            throw: error => scope.run(call, () => iterator.throw?.(error) ?? Promise.reject(error)),
                        };
                    },
                };
            },
        });
    });
    for (const agent of ctx.get('agents')?.list() ?? [])
        hookAgent(agent);
    const created = ctx.on('agent/created', ({ agent }) => { hookAgent(agent); return undefined; });
    const disposed = ctx.on('agent/disposed', ({ agent }) => { agentHooks.get(agent)?.(); agentHooks.delete(agent); return undefined; });
    return () => {
        active = false;
        created();
        disposed();
        prepare.dispose();
        for (const remove of agentHooks.values())
            remove();
        for (const remove of adapterHooks.values())
            remove();
        agentHooks.clear();
        adapterHooks.clear();
    };
}
