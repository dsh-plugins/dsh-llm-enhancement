window.__ModuleLoader__.load({
	id: "@dsh-plugin/dsh-llm-enhancement",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		//#region \0rolldown/runtime.js
		var __create = Object.create;
		var __defProp = Object.defineProperty;
		var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
		var __getOwnPropNames = Object.getOwnPropertyNames;
		var __getProtoOf = Object.getPrototypeOf;
		var __hasOwnProp = Object.prototype.hasOwnProperty;
		var __copyProps = (to, from, except, desc) => {
			if (from && typeof from === "object" || typeof from === "function") for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
				key = keys[i];
				if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {
					get: ((k) => from[k]).bind(null, key),
					enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
				});
			}
			return to;
		};
		var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", {
			value: mod,
			enumerable: true
		}) : target, mod));
		require("react/jsx-runtime");
		let react = require("react");
		react = __toESM(react, 1);
		require("react-dom");
		require("react-dom/client");
		//#region src/client/api.ts
		const REMOTE_WAIT_TIMEOUT_MS = 5e3;
		function recordOf$1(value) {
			return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
		}
		function transportError(message) {
			return { result: {
				ok: false,
				error: {
					code: "transport",
					message
				}
			} };
		}
		async function wrapRemoteCall(call) {
			try {
				return { result: await call() };
			} catch (error) {
				return transportError(error instanceof Error ? error.message : String(error));
			}
		}
		function isRemoteSettings(value) {
			const face = recordOf$1(value);
			return face !== void 0 && typeof face.describe === "function";
		}
		function isRemoteLlm(value) {
			const face = recordOf$1(value);
			return face !== void 0 && (typeof face.listConfigurableProviders === "function" || typeof face.listProviders === "function");
		}
		function readLegacyApi(ctx) {
			const api = recordOf$1(recordOf$1(ctx.get?.("connection"))?.api);
			if (api === void 0) return void 0;
			const settings = recordOf$1(api.settings);
			const llm = recordOf$1(api.llm);
			if (typeof settings?.describe === "function" || typeof llm?.providers === "function") return api;
		}
		function readRemoteMember(source, name, check) {
			const direct = source?.get?.(`remote.${name}`);
			if (check(direct)) return direct;
			const nested = recordOf$1(source?.get?.("remote"))?.[name];
			return check(nested) ? nested : void 0;
		}
		/**
		* Resolve host RPCs from legacy `connection.api` when present, or DSH 0.3+ `remote.*`
		* Typert namespaces (`remote.settings`, `remote.llm`).
		*/
		function createApiClient(ctx) {
			const legacy = readLegacyApi(ctx);
			if (legacy !== void 0) return legacy;
			let disposed = false;
			const disposers = /* @__PURE__ */ new Set();
			ctx.effect?.(() => () => {
				disposed = true;
				for (const stop of [...disposers]) stop();
				disposers.clear();
			});
			const slots = /* @__PURE__ */ new Map();
			const notify = (slot, value) => {
				slot.value = value;
				if (value !== void 0) for (const resolve of [...slot.waiters]) resolve(value);
			};
			const ensureSlot = (name, check) => {
				let slot = slots.get(name);
				if (!slot) {
					slot = {
						value: readRemoteMember(ctx, name, check),
						watching: false,
						waiters: /* @__PURE__ */ new Set()
					};
					slots.set(name, slot);
				} else if (slot.value === void 0) {
					const current = readRemoteMember(ctx, name, check);
					if (current !== void 0) slot.value = current;
				}
				if (!slot.watching && !disposed && typeof ctx.inject === "function") {
					slot.watching = true;
					const mount = (scope) => {
						if (disposed) return;
						const mounted = readRemoteMember(scope, name, check);
						if (mounted === void 0) return;
						notify(slot, mounted);
						scope.effect?.(() => () => {
							if (slot.value === mounted) slot.value = void 0;
						});
					};
					ctx.inject([`remote.${name}`], mount);
					ctx.inject(["remote"], mount);
				}
				return slot;
			};
			const waitForSlot = async (name, check) => {
				if (readLegacyApi(ctx) !== void 0) return void 0;
				const immediate = readRemoteMember(ctx, name, check);
				if (immediate !== void 0) return immediate;
				if (disposed || typeof ctx.inject !== "function") return void 0;
				const slot = ensureSlot(name, check);
				if (slot.value !== void 0) return slot.value;
				return await new Promise((resolve) => {
					let settled = false;
					const finish = (value) => {
						if (settled) return;
						settled = true;
						clearTimeout(timer);
						slot.waiters.delete(finish);
						disposers.delete(cancel);
						resolve(value);
					};
					const cancel = () => finish(void 0);
					const timer = setTimeout(() => finish(void 0), REMOTE_WAIT_TIMEOUT_MS);
					slot.waiters.add(finish);
					disposers.add(cancel);
				});
			};
			const getSettings = async () => waitForSlot("settings", isRemoteSettings);
			return {
				llm: { async providers() {
					const legacyNow = readLegacyApi(ctx);
					if (legacyNow?.llm?.providers) return legacyNow.llm.providers({});
					const remoteLlm = await waitForSlot("llm", isRemoteLlm);
					if (!remoteLlm) return transportError("dsh-llm-enhancement: remote.llm is unavailable");
					const [registered, declared] = await Promise.all([typeof remoteLlm.listProviders === "function" ? wrapRemoteCall(() => remoteLlm.listProviders()) : Promise.resolve({ result: {
						ok: true,
						value: []
					} }), typeof remoteLlm.listConfigurableProviders === "function" ? wrapRemoteCall(() => remoteLlm.listConfigurableProviders()) : Promise.resolve({ result: {
						ok: true,
						value: []
					} })]);
					if (!registered.result.ok) return { result: registered.result };
					if (!declared.result.ok) return { result: declared.result };
					const active = new Set(registered.result.value.map((entry) => entry.id));
					const declaredKeys = new Set(declared.result.value.map((entry) => entry.provider));
					const providers = declared.result.value.map((entry) => ({
						provider: entry.provider,
						displayName: entry.displayName,
						settingsNs: entry.settingsNs,
						settingsPath: [...entry.settingsPath ?? []],
						active: active.has(entry.provider),
						...entry.declared === void 0 ? {} : { declared: entry.declared }
					}));
					for (const entry of registered.result.value) {
						if (declaredKeys.has(entry.id)) continue;
						providers.push({
							provider: entry.id,
							displayName: entry.name ?? entry.label ?? entry.id,
							settingsNs: "",
							settingsPath: [],
							active: true
						});
					}
					return { result: {
						ok: true,
						value: { providers }
					} };
				} },
				settings: {
					async describe() {
						const legacyNow = readLegacyApi(ctx);
						if (legacyNow?.settings?.describe) return legacyNow.settings.describe({});
						const remoteSettings = await getSettings();
						if (!remoteSettings) return transportError("dsh-llm-enhancement: remote.settings is unavailable");
						return wrapRemoteCall(() => remoteSettings.describe());
					},
					async update(input) {
						const legacyNow = readLegacyApi(ctx);
						if (legacyNow?.settings?.update) return legacyNow.settings.update(input);
						const remoteSettings = await getSettings();
						if (!remoteSettings || typeof remoteSettings.update !== "function") return transportError("dsh-llm-enhancement: remote.settings.update is unavailable");
						return wrapRemoteCall(() => remoteSettings.update(input.ns, recordOf$1(input.patch) ?? {}, input.expectedRevision));
					},
					async mutate(input) {
						const legacyNow = readLegacyApi(ctx);
						if (legacyNow?.settings?.mutate) return legacyNow.settings.mutate(input);
						const remoteSettings = await getSettings();
						if (!remoteSettings) return transportError("dsh-llm-enhancement: remote.settings is unavailable");
						if (typeof remoteSettings.mutate === "function") return wrapRemoteCall(() => remoteSettings.mutate(input.ns, input.ops, input.expectedRevision));
						if (typeof remoteSettings.update === "function") {
							const patch = {};
							for (const op of input.ops) {
								const leaf = op.path.at(-1);
								if (op.op !== "set" || leaf === void 0) return transportError("dsh-llm-enhancement: remote.settings.mutate is unavailable");
								let cursor = patch;
								for (const segment of op.path.slice(0, -1)) {
									const existing = recordOf$1(cursor[segment]);
									if (existing !== void 0) cursor = existing;
									else {
										const next = {};
										cursor[segment] = next;
										cursor = next;
									}
								}
								cursor[leaf] = op.value;
							}
							return wrapRemoteCall(() => remoteSettings.update(input.ns, patch, input.expectedRevision));
						}
						return transportError("dsh-llm-enhancement: remote.settings.mutate is unavailable");
					}
				}
			};
		}
		var EnhancementApiError = class extends Error {
			code;
			details;
			constructor(code, message, details) {
				super(message);
				this.name = "EnhancementApiError";
				this.code = code;
				this.details = details;
			}
		};
		function valueOf(response) {
			if (!response.result.ok) throw new EnhancementApiError(response.result.error.code, response.result.error.message, response.result.error.details);
			return response.result.value;
		}
		//#endregion
		//#region src/client/locales.ts
		const zh = {
			providerReasoning: "默认推理强度",
			providerReasoningInherit: "使用模型默认值",
			providerOptionSaveFailed: "提供方的附加设置未保存。"
		};
		const en = {
			providerReasoning: "Default reasoning effort",
			providerReasoningInherit: "Use model default",
			providerOptionSaveFailed: "Additional provider settings were not saved."
		};
		//#endregion
		//#region src/provider-options.ts
		const PROVIDER_SETTINGS = "llm-pi-ai";
		const THINKING_LEVELS = [
			"off",
			"minimal",
			"low",
			"medium",
			"high",
			"xhigh",
			"max"
		];
		function recordOf(value) {
			return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
		}
		function providerRow(section, provider) {
			const providers = recordOf(recordOf(section)?.providers);
			return providers !== void 0 && Object.hasOwn(providers, provider) ? recordOf(providers[provider]) : void 0;
		}
		//#endregion
		//#region src/client/providerSettingsInject.ts
		const API_LABELS = /* @__PURE__ */ new Set(["API protocol", "API 协议"]);
		const RETRY_LABELS = /* @__PURE__ */ new Set(["Retry policy", "重试策略"]);
		const SAVE_LABELS = /* @__PURE__ */ new Set([
			"Apply",
			"Save",
			"保存",
			"应用",
			"Create provider",
			"创建提供商",
			"创建提供方"
		]);
		const CANCEL_LABELS = /* @__PURE__ */ new Set([
			"Cancel",
			"取消",
			"Close",
			"关闭"
		]);
		const INJECTED = "data-dsh-llm-enhancement-provider-setting";
		const ERROR = "data-dsh-llm-enhancement-provider-setting-error";
		function labelOf(select) {
			const id = select.getAttribute("aria-labelledby");
			return select.getAttribute("aria-label") ?? (id === null ? "" : document.getElementById(id)?.textContent?.trim() ?? "");
		}
		function buttonText(button) {
			return button.textContent?.trim() ?? "";
		}
		function editorOf$1(select) {
			for (let node = select.parentElement; node !== null && node !== document.body; node = node.parentElement) if ([...node.querySelectorAll("button")].some((button) => SAVE_LABELS.has(buttonText(button)))) return node;
		}
		function catalogPicker(container) {
			return container.parentElement?.querySelector("select[aria-label=\"Provider\"], select[aria-label=\"提供方\"]");
		}
		function selectedProvider(editor, byDisplay) {
			const addInput = editor.container.querySelector("input[aria-label=\"Provider ID\"]");
			if (addInput !== null) return addInput.value.trim() || void 0;
			const picker = catalogPicker(editor.container);
			if (picker) return byDisplay.has(picker.value) ? picker.value : void 0;
			const retryId = editor.anchor.retry?.getAttribute("aria-labelledby");
			const retryProvider = retryId?.endsWith("-retry-failure-label") ? retryId.slice(0, -20) : void 0;
			if (retryProvider !== void 0) return byDisplay.has(retryProvider) ? retryProvider : void 0;
			for (const item of editor.card.querySelectorAll("span")) {
				const label = item.textContent?.trim();
				if (label !== void 0 && byDisplay.has(label)) return byDisplay.get(label);
			}
		}
		function addReasoningField(anchor, label, inheritLabel, initial, changed, position) {
			const parent = anchor.parentElement;
			const container = document.createElement("div");
			container.className = parent.className;
			container.setAttribute(INJECTED, "reasoning");
			const title = document.createElement("span");
			title.className = parent.querySelector("span")?.className ?? "";
			title.textContent = label;
			const select = document.createElement("select");
			select.className = anchor.className;
			select.setAttribute("aria-label", label);
			const options = [["", inheritLabel], ...THINKING_LEVELS.map((level) => [level, level])];
			for (const [value, text] of options) {
				const option = document.createElement("option");
				option.value = value;
				option.textContent = text;
				select.append(option);
			}
			select.value = initial;
			select.addEventListener("change", () => changed(select.value));
			container.append(title, select);
			parent[position](container);
			return select;
		}
		async function saveOptions(api, pending) {
			const path = [
				"providers",
				pending.provider,
				"reasoning"
			];
			for (let attempt = 0; attempt < 3; attempt += 1) {
				const settings = valueOf(await api.settings.describe({}));
				const namespace = settings.namespaces.find((row) => row.ns === PROVIDER_SETTINGS);
				const profile = providerRow(namespace?.value, pending.provider) ?? providerRow(namespace?.user, pending.provider);
				if (!settings.writable || namespace === void 0 || profile === void 0) throw new Error("Provider settings are unavailable");
				const ops = [pending.reasoning === "" ? {
					op: "unset",
					path
				} : {
					op: "set",
					path,
					value: pending.reasoning
				}];
				const response = api.settings.mutate === void 0 ? await api.settings.update({
					ns: namespace.ns,
					expectedRevision: namespace.revision,
					patch: { providers: { [pending.provider]: { reasoning: pending.reasoning === "" ? null : pending.reasoning } } }
				}) : await api.settings.mutate({
					ns: namespace.ns,
					ops,
					expectedRevision: namespace.revision
				});
				if (response.result.ok) return;
				if (!["settings/conflict", "settings-conflict"].includes(response.result.error.code) || attempt === 2) valueOf(response);
			}
		}
		function startProviderSettingsInjection(api, t, onDomSettled) {
			const editors = /* @__PURE__ */ new Map();
			const byDisplay = /* @__PURE__ */ new Map();
			let namespace;
			let writable = false;
			let disposed = false;
			let frame;
			async function refresh() {
				const [settings, directory] = await Promise.all([api.settings.describe({}), api.llm.providers({})]);
				if (disposed) return;
				const values = valueOf(settings);
				namespace = values.namespaces.find((row) => row.ns === PROVIDER_SETTINGS);
				writable = values.writable;
				byDisplay.clear();
				for (const provider of valueOf(directory).providers) {
					if (provider.settingsNs !== "llm-pi-ai") continue;
					byDisplay.set(provider.provider, provider.provider);
					byDisplay.set(provider.displayName, provider.provider);
				}
				schedule();
			}
			function report(card, error) {
				if (disposed) return;
				const owner = card.isConnected ? card : document.body;
				owner.querySelector(`[${ERROR}]`)?.remove();
				const message = document.createElement("p");
				message.setAttribute(ERROR, "");
				message.role = "alert";
				message.textContent = `${t("providerOptionSaveFailed")} ${error instanceof Error ? error.message : String(error)}`;
				owner.append(message);
			}
			function sweep() {
				if (disposed || namespace === void 0) return;
				for (const [container, editor] of editors) {
					if (container.isConnected) continue;
					editors.delete(container);
					if (editor.pending !== void 0) saveOptions(api, editor.pending).then(refresh).catch((error) => report(editor.card, error));
				}
				const anchors = /* @__PURE__ */ new Map();
				for (const select of document.querySelectorAll("select")) {
					const label = labelOf(select);
					const key = API_LABELS.has(label) ? "protocol" : RETRY_LABELS.has(label) ? "retry" : void 0;
					if (key === void 0) continue;
					const container = editorOf$1(select);
					if (container === void 0) continue;
					const anchor = anchors.get(container) ?? {};
					anchor[key] = select;
					anchors.set(container, anchor);
				}
				for (const [container, anchor] of anchors) {
					const card = container.closest("li") ?? container.parentElement ?? container;
					const editor = editors.get(container) ?? {
						container,
						card,
						anchor
					};
					editors.set(container, editor);
					editor.anchor = anchor;
					const creating = container.querySelector("input[aria-label=\"Provider ID\"]") !== null || catalogPicker(container) != null;
					const provider = selectedProvider(editor, byDisplay);
					const user = provider === void 0 ? void 0 : providerRow(namespace.user, provider);
					const value = provider === void 0 ? void 0 : providerRow(namespace.value, provider);
					const reasoningAnchor = anchor.protocol ?? anchor.retry;
					if (reasoningAnchor !== void 0 && (creating || provider !== void 0) && !editor.reasoning?.isConnected) {
						const level = editor.reasoningDraft ?? user?.reasoning ?? value?.reasoning;
						editor.reasoning = addReasoningField(reasoningAnchor, t("providerReasoning"), t("providerReasoningInherit"), typeof level === "string" ? level : "", (choice) => {
							editor.reasoningDraft = choice;
						}, anchor.protocol === void 0 ? "before" : "after");
					}
					if (editor.reasoning !== void 0) editor.reasoning.disabled = !writable || (reasoningAnchor?.disabled ?? false);
				}
			}
			function schedule() {
				if (disposed || frame !== void 0) return;
				frame = requestAnimationFrame(() => {
					frame = void 0;
					sweep();
				});
			}
			function onClick(event) {
				const button = event.target instanceof Element ? event.target.closest("button") : null;
				if (button === null || button.disabled) return;
				for (const editor of editors.values()) {
					if (!editor.container.contains(button)) continue;
					const label = buttonText(button);
					if (CANCEL_LABELS.has(label)) editor.pending = void 0;
					if (!SAVE_LABELS.has(label)) continue;
					const provider = selectedProvider(editor, byDisplay);
					if (provider !== void 0 && editor.reasoningDraft !== void 0) editor.pending = {
						provider,
						reasoning: editor.reasoningDraft
					};
				}
				schedule();
			}
			const observer = onDomSettled === void 0 ? new MutationObserver(schedule) : void 0;
			observer?.observe(document.body, {
				childList: true,
				subtree: true
			});
			const stop = onDomSettled?.(schedule);
			document.addEventListener("click", onClick, true);
			document.addEventListener("change", schedule, true);
			refresh().catch((error) => {
				console.warn("[dsh-llm-enhancement] 无法读取提供方设置。", error);
			});
			return () => {
				disposed = true;
				stop?.();
				observer?.disconnect();
				if (frame !== void 0) cancelAnimationFrame(frame);
				document.removeEventListener("click", onClick, true);
				document.removeEventListener("change", schedule, true);
				editors.clear();
				document.querySelectorAll(`[${INJECTED}], [${ERROR}]`).forEach((node) => node.remove());
			};
		}
		//#endregion
		//#region node_modules/@dsh-plugin/dsh-config-api/lib/schema.js
		var ConfigError = class extends Error {
			code;
			fields;
			constructor(code, message, fields = {}) {
				super(message);
				this.code = code;
				this.fields = fields;
				this.name = "ConfigError";
			}
		};
		function defaultConfigRoutePrefix(id) {
			if (!/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(id)) throw new ConfigError("invalid-template", `Invalid config route id: ${id}`);
			return `/api/dsh-config/${encodeURIComponent(id)}`;
		}
		//#endregion
		//#region node_modules/@dsh-plugin/dsh-config-api/lib/client/api-client.js
		function createConfigClient(fetchImpl, createEvents, prefix = "/api/dsh-config") {
			const normalized = prefix.length > 1 && prefix.endsWith("/") ? prefix.slice(0, -1) : prefix;
			const listeners = /* @__PURE__ */ new Set();
			const calls = /* @__PURE__ */ new Set();
			let disposed = false;
			let stream;
			const notify = () => {
				for (const listener of listeners) listener();
			};
			const request = async (suffix, body, signal) => {
				if (disposed) throw new ConfigError("disposed", "Config client disposed");
				const response = await fetchImpl(normalized + suffix, body === void 0 ? { cache: "no-store" } : {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(body),
					...signal ? { signal } : {}
				});
				let result;
				try {
					result = await response.json();
				} catch {
					throw new ConfigError("http", response.status === 401 ? "身份验证已失效，请重新加载页面" : `配置请求失败（HTTP ${response.status ?? "unknown"}）`);
				}
				if (!result.ok) throw new ConfigError(result.code, result.message ?? "Configuration request failed", result.fields);
				return result.value;
			};
			return {
				list: () => request(""),
				read: (id) => request("/" + encodeURIComponent(id)),
				update: (id, value, expectedRevision, signal) => request("/" + encodeURIComponent(id), {
					value,
					expectedRevision
				}, signal),
				reset: (id, expectedRevision) => request("/" + encodeURIComponent(id) + "/reset", { expectedRevision }),
				async invoke(id, operation, body, signal) {
					const controller = new AbortController();
					const abort = () => controller.abort();
					if (signal?.aborted) abort();
					else signal?.addEventListener("abort", abort, { once: true });
					calls.add(controller);
					try {
						return await request("/" + encodeURIComponent(id) + "/operations/" + encodeURIComponent(operation), body, controller.signal);
					} finally {
						calls.delete(controller);
						signal?.removeEventListener("abort", abort);
					}
				},
				subscribe(listener) {
					listeners.add(listener);
					if (!stream && createEvents) {
						stream = createEvents(normalized + "/events");
						stream.addEventListener("change", notify);
						stream.addEventListener("open", notify);
					}
					return () => {
						listeners.delete(listener);
						if (!listeners.size) {
							stream?.close();
							stream = void 0;
						}
					};
				},
				dispose() {
					disposed = true;
					for (const call of calls) call.abort();
					calls.clear();
					stream?.close();
					stream = void 0;
					listeners.clear();
				}
			};
		}
		react.createContext(void 0);
		react.Component;
		react.Component;
		//#endregion
		//#region src/client/route-settings.ts
		const REGEX_SPECIALS = /[.+?^${}()|[\]\\]/g;
		function patternMatches(pattern, value) {
			const source = pattern.replace(REGEX_SPECIALS, "\\$&").split("*").join(".*");
			return new RegExp(`^${source}$`, "i").test(value);
		}
		function matchesAny(patterns, value) {
			return patterns.length === 0 || patterns.some((pattern) => patternMatches(pattern, value));
		}
		function responsesEnabled(selection, settings) {
			return (settings.overrides?.findLast((item) => item.provider === selection.provider && item.model === selection.model))?.enabled ?? settings.routes.some((route) => route.provider === selection.provider && matchesAny(route.models, selection.model));
		}
		function setResponsesOverride(settings, selection) {
			return {
				...settings,
				overrides: [...(settings.overrides ?? []).filter((item) => item.provider !== selection.provider || item.model !== selection.model), selection]
			};
		}
		//#endregion
		//#region src/client/model-cards.ts
		const modelLabels = ["模型 ID ", "Model ID "];
		const capacityLabels = [
			"上下文窗口 ",
			"Context window ",
			"最大输出 token ",
			"Max output tokens "
		];
		const cancelLabels = /* @__PURE__ */ new Set([
			"取消",
			"Cancel",
			"Cancelar",
			"Annuler",
			"Abbrechen",
			"Отмена"
		]);
		const saveLabels = /* @__PURE__ */ new Set([
			"保存",
			"Apply",
			"Save",
			"Aplicar",
			"Appliquer",
			"Anwenden",
			"Применить",
			"创建提供商",
			"Create provider",
			"Crear proveedor",
			"Créer un fournisseur",
			"Anbieter erstellen",
			"Создать поставщика",
			"Criar provedor"
		]);
		function editorOf(input) {
			for (let editor = input.parentElement; editor && editor !== input.ownerDocument.body; editor = editor.parentElement) {
				const buttons = editor.lastElementChild?.children;
				if (buttons?.length !== 2) continue;
				const [cancel, save] = Array.from(buttons);
				if (cancel?.tagName === "BUTTON" && save?.tagName === "BUTTON" && cancelLabels.has(cancel.textContent?.trim() ?? "")) {
					if (saveLabels.has(save.textContent?.trim() ?? "") || cancel.disabled) {
						for (let section = editor.parentElement; section && section !== input.ownerDocument.body; section = section.parentElement) if (section.querySelector(":scope > h2")) return {
							editor,
							section,
							save,
							cancel
						};
					}
				}
			}
		}
		/** 宿主只在提交成功后展示此通知；仅关闭或重建 DOM 不构成成功证据。 */
		function savedProvider(section, provider, previous) {
			for (const notice of section.querySelectorAll(":scope > p[role=\"status\"][aria-live=\"polite\"]")) {
				if (previous.has(notice)) continue;
				const text = notice.textContent?.trim() ?? "";
				const identity = (/^(?:已保存 |Saved |Guardado |Gespeichert |Сохранено |Salvo )(.+)[。.\s]$/.exec(text) ?? /^(.+) enregistré\.$/.exec(text))?.[1];
				if (identity === provider || identity?.endsWith(` (${provider})`)) return true;
			}
			return false;
		}
		function providerOf(editor, providers) {
			const route = editor.querySelector("input[aria-label=\"Provider ID\"]");
			if (route) return route.value.trim() || void 0;
			const card = editor.closest("li") ?? editor;
			const labels = new Set([...card.querySelectorAll("span")].map((span) => span.textContent?.trim()));
			const routes = providers.filter((provider) => labels.has(provider.provider));
			if (routes.length === 1) return routes[0].provider;
			if (routes.length > 1) return;
			const names = providers.filter((provider) => labels.has(provider.displayName));
			return names.length === 1 ? names[0].provider : void 0;
		}
		/** 通过可访问标签、稳定行标识和提交栏解析模型，避免读取 React 私有状态。 */
		function modelRows(document, providers) {
			const rows = [];
			for (const input of document.querySelectorAll("input[aria-label]")) {
				if (!modelLabels.some((prefix) => input.getAttribute("aria-label")?.startsWith(prefix))) continue;
				const entry = input.closest("[data-row-key]");
				const identity = editorOf(input);
				if (!entry?.dataset.rowKey || !identity) continue;
				const panel = [...entry.querySelectorAll("input[aria-label]")].find((field) => capacityLabels.some((prefix) => field.getAttribute("aria-label")?.startsWith(prefix)))?.parentElement?.parentElement ?? void 0;
				rows.push({
					...identity,
					key: entry.dataset.rowKey,
					input,
					panel,
					provider: providerOf(identity.editor, providers),
					model: input.value.trim()
				});
			}
			return rows;
		}
		//#endregion
		//#region src/client/submission.ts
		/** 提交结果同时依据编辑器生命周期和宿主成功通知，拒绝将卸载当作保存成功。 */
		function submissionOutcome(state) {
			if (!state.sectionConnected || !state.sameLocation) return "discard";
			if (state.editorConnected) return state.busy ? "wait" : "discard";
			return state.confirmed ? "save" : "wait";
		}
		//#endregion
		//#region src/client/nativeToolsInject.ts
		/** 勾选只修改草稿；宿主保存成功关闭编辑器后，才提交独立的路由配置。 */
		function registerNativeTools(ctx) {
			ctx.effect(() => {
				const lifetime = new AbortController();
				const client = createConfigClient((url, init) => fetch(url, {
					...init,
					signal: lifetime.signal
				}), (url) => new EventSource(url), defaultConfigRoutePrefix("dsh-dynamic-tools"));
				const controls = /* @__PURE__ */ new Map();
				const drafts = /* @__PURE__ */ new Map();
				let providers = [];
				let view;
				let disposed = false;
				let readError = "";
				let readGeneration = 0;
				let directoryError = "";
				let refreshing = false;
				let writeQueue = Promise.resolve();
				const notices = /* @__PURE__ */ new Set();
				const settings = (current) => current.value.responses;
				const accept = (next) => {
					if (!disposed && (!view || next.revision >= view.revision)) view = next;
				};
				const readConfig = async () => {
					const generation = ++readGeneration;
					try {
						const next = await client.read("dsh-dynamic-tools");
						if (disposed || generation !== readGeneration) return;
						accept(next);
						readError = "";
					} catch (failure) {
						if (disposed || generation !== readGeneration) return;
						view = void 0;
						readError = `读取原生工具路由失败，请安装并启用 @dsh-plugin/dsh-dynamic-tools：${String(failure)}`;
					}
					if (!disposed && generation === readGeneration) sweep();
				};
				const refreshDirectory = async () => {
					if (refreshing || disposed) return;
					refreshing = true;
					try {
						const response = await ctx.connection.api.llm.providers({});
						if (!response.result.ok) throw new Error(response.result.error.message);
						providers = response.result.value.providers;
						directoryError = "";
					} catch (failure) {
						directoryError = `读取提供方失败：${String(failure)}`;
					} finally {
						refreshing = false;
						if (!disposed) sweep();
					}
				};
				const persist = (values, section) => {
					if (!values.length || disposed) return;
					const notice = document.createElement("div");
					Object.assign(notice.style, {
						padding: "12px",
						border: "1px solid var(--dsw-alias-border-l2)",
						borderRadius: "8px",
						color: "var(--dsw-alias-label-primary)",
						display: "flex",
						flexDirection: "column",
						gap: "8px",
						overflowWrap: "anywhere"
					});
					notice.setAttribute("role", "status");
					notices.add(notice);
					section.prepend(notice);
					const remove = () => {
						notice.remove();
						notices.delete(notice);
					};
					const run = () => {
						notice.textContent = "正在保存原生工具路由…";
						writeQueue = writeQueue.then(async () => {
							if (disposed) return;
							try {
								const current = await client.read("dsh-dynamic-tools");
								if (disposed) return;
								const responses = values.reduce((value, choice) => setResponsesOverride(value, choice), settings(current));
								accept(await client.update("dsh-dynamic-tools", { responses }, current.revision, lifetime.signal));
								remove();
							} catch (failure) {
								if (disposed) return;
								notice.setAttribute("role", "alert");
								notice.textContent = `提供方已保存，原生工具路由保存失败：${String(failure)}`;
								const retry = document.createElement("button");
								retry.type = "button";
								retry.textContent = "重试保存原生工具路由";
								retry.addEventListener("click", run);
								const dismiss = document.createElement("button");
								dismiss.type = "button";
								dismiss.textContent = "放弃本次路由修改";
								dismiss.addEventListener("click", remove);
								notice.append(retry, dismiss);
							}
							if (!disposed) sweep();
						});
					};
					run();
				};
				const mount = (row, draft) => {
					const block = document.createElement("div");
					block.dataset.dshLlmEnhancementNativeTools = "";
					Object.assign(block.style, {
						borderTop: "1px solid var(--dsw-alias-border-l2)",
						gridColumn: "1 / -1",
						marginTop: "8px",
						padding: "8px 4px 2px",
						display: "flex",
						flexDirection: "column",
						gap: "4px"
					});
					const label = document.createElement("label");
					Object.assign(label.style, {
						display: "flex",
						alignItems: "center",
						gap: "8px",
						minHeight: "36px"
					});
					const checkbox = document.createElement("input");
					checkbox.type = "checkbox";
					Object.assign(checkbox.style, {
						height: "16px",
						width: "16px",
						margin: "0"
					});
					const title = document.createElement("span");
					title.textContent = "启用原生工具路由";
					label.append(checkbox, title);
					const hint = document.createElement("span");
					Object.assign(hint.style, {
						color: "var(--dsw-alias-label-tertiary)",
						fontSize: "12px",
						lineHeight: "18px"
					});
					block.append(label, hint);
					row.panel.append(block);
					checkbox.addEventListener("change", () => {
						draft.choices.set(row.key, checkbox.checked);
						sweep();
					});
					return {
						block,
						checkbox,
						hint
					};
				};
				const sweep = () => {
					if (disposed) return;
					const rows = modelRows(document, providers);
					for (const [editor, draft] of drafts) {
						const submission = draft.submission;
						if (submission) {
							const replaced = !editor.isConnected && rows.some((row) => row.section === draft.section && !submission.editors.has(row.editor));
							const outcome = submissionOutcome({
								editorConnected: editor.isConnected,
								busy: draft.cancel.disabled,
								sectionConnected: draft.section.isConnected && !replaced,
								sameLocation: submission.location === location.href,
								confirmed: submission.values.length > 0 && savedProvider(draft.section, submission.values[0].provider, submission.previous)
							});
							if (outcome !== "wait") {
								draft.submission = void 0;
								if (outcome === "save") persist(submission.values, draft.section);
							}
						}
						if (!editor.isConnected && !draft.submission) drafts.delete(editor);
					}
					const inputs = new Set(rows.filter((row) => row.panel).map((row) => row.input));
					for (const [input, control] of controls) if (!inputs.has(input) || !control.block.isConnected) {
						control.block.remove();
						controls.delete(input);
					}
					for (const row of rows) {
						let draft = drafts.get(row.editor);
						if (!draft) {
							draft = {
								editor: row.editor,
								section: row.section,
								save: row.save,
								cancel: row.cancel,
								choices: /* @__PURE__ */ new Map()
							};
							drafts.set(row.editor, draft);
							refreshDirectory();
						}
						if (!row.panel) continue;
						let control = controls.get(row.input);
						if (!control) {
							control = mount(row, draft);
							controls.set(row.input, control);
						}
						control.checkbox.checked = draft.choices.get(row.key) ?? (!!view && !!row.provider && responsesEnabled({
							provider: row.provider,
							model: row.model
						}, settings(view)));
						const registered = providers.some((provider) => provider.provider === row.provider);
						const disabled = !view || !registered || !row.model || row.input.disabled;
						if (control.checkbox.disabled !== disabled) control.checkbox.disabled = disabled;
						const message = readError || directoryError || (!view ? "正在读取配置…" : !registered ? "请先保存提供方，再启用原生工具路由。" : !row.model ? "请填写有效的模型 ID。" : draft.choices.has(row.key) ? "尚未保存，将随提供方的“保存”提交。" : "随提供方保存，从下一步生效。需要支持原生工具追加的 Responses 接口。");
						if (control.hint.textContent !== message) control.hint.textContent = message;
					}
				};
				const onClick = (event) => {
					if (!(event.target instanceof Element)) return;
					const button = event.target.closest("button");
					for (const draft of drafts.values()) if (button === draft.save && !draft.save.disabled) {
						const rows = modelRows(document, providers);
						const values = rows.filter((row) => row.editor === draft.editor && row.provider && row.model && draft.choices.has(row.key)).map((row) => ({
							provider: row.provider,
							model: row.model,
							enabled: draft.choices.get(row.key)
						}));
						draft.submission = values.length ? {
							values,
							location: location.href,
							previous: new Set(draft.section.querySelectorAll(":scope > p[role=\"status\"][aria-live=\"polite\"]")),
							editors: new Set(rows.map((row) => row.editor))
						} : void 0;
					} else if (button === draft.cancel || button && !draft.editor.contains(button) && draft.editor.closest("li")?.contains(button)) {
						draft.submission = void 0;
						draft.choices.clear();
					}
				};
				const onInput = (event) => {
					if (event.target instanceof HTMLInputElement && /^(模型 ID |Model ID |Provider ID$)/.test(event.target.getAttribute("aria-label") ?? "")) sweep();
				};
				const refresh = () => {
					readConfig();
					refreshDirectory();
				};
				const stopObserving = ctx.onDomSettled(sweep);
				const unsubscribe = client.subscribe(() => {
					readConfig();
				});
				document.addEventListener("click", onClick, true);
				document.addEventListener("input", onInput, true);
				window.addEventListener("focus", refresh);
				refresh();
				return () => {
					disposed = true;
					lifetime.abort();
					stopObserving();
					unsubscribe();
					client.dispose();
					document.removeEventListener("click", onClick, true);
					document.removeEventListener("input", onInput, true);
					window.removeEventListener("focus", refresh);
					for (const control of controls.values()) control.block.remove();
					for (const notice of notices) notice.remove();
					controls.clear();
					drafts.clear();
					notices.clear();
				};
			});
		}
		//#endregion
		//#region src/client/index.ts
		const name = "@dsh-plugin/dsh-llm-enhancement";
		const inject = ["locale"];
		function createDomSettledSource() {
			const listeners = /* @__PURE__ */ new Set();
			let observer;
			let scheduled = false;
			let disposed = false;
			const flush = () => {
				scheduled = false;
				if (disposed) return;
				for (const listener of [...listeners]) try {
					listener();
				} catch {}
			};
			const ensureObserver = () => {
				if (observer || disposed || typeof document === "undefined" || typeof MutationObserver === "undefined") return;
				const target = document.documentElement ?? document.body;
				if (!target) return;
				observer = new MutationObserver(() => {
					if (scheduled || disposed) return;
					scheduled = true;
					queueMicrotask(flush);
				});
				observer.observe(target, {
					childList: true,
					subtree: true
				});
			};
			return {
				subscribe(listener) {
					if (disposed) return () => {};
					listeners.add(listener);
					ensureObserver();
					return () => {
						listeners.delete(listener);
						if (listeners.size === 0 && observer) {
							observer.disconnect();
							observer = void 0;
						}
					};
				},
				dispose() {
					disposed = true;
					listeners.clear();
					observer?.disconnect();
					observer = void 0;
				}
			};
		}
		function apply(ctx) {
			ctx.effect(() => ctx.locale.register("dsh-llm-enhancement", {
				zh,
				en
			}));
			const t = ctx.locale.bind("dsh-llm-enhancement");
			const api = createApiClient(ctx);
			const domSettled = createDomSettledSource();
			ctx.effect(() => {
				const stopProviders = startProviderSettingsInjection(api, t, domSettled.subscribe);
				return () => {
					stopProviders();
					domSettled.dispose();
				};
			});
			registerNativeTools({
				onDomSettled: domSettled.subscribe,
				connection: { api },
				effect: (cb) => ctx.effect(cb)
			});
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		exports.name = name;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map