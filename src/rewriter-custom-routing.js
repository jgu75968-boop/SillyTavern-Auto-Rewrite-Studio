import { fetchAuxCustomModels, normalizeBaseUrl } from './aux-api.js';

export const REWRITER_CUSTOM_NO_SECRET_ID = '__arw_rewriter_custom_no_secret__';
const ALLOWED_EFFORTS = new Set(['', 'low', 'medium', 'high']);
const CUSTOM_STREAM_SYM = Symbol.for('st.auto-rewrite.custom-stream');

export function normalizeRewriterCustomApi(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const url = typeof src.url === 'string' ? src.url : '';
    const key = typeof src.key === 'string' ? src.key : '';
    const model = typeof src.model === 'string' ? src.model : '';
    const effortRaw = typeof src.reasoningEffort === 'string' ? src.reasoningEffort.trim() : '';
    const reasoningEffort = ALLOWED_EFFORTS.has(effortRaw) ? effortRaw : '';
    return { url, key, model, reasoningEffort };
}

function sanitizeKey(raw) {
    return String(raw ?? '').replace(/[\r\n]+/g, '').trim();
}

export function validateRewriterCustomConfig(raw) {
    const cfg = normalizeRewriterCustomApi(raw);
    const normalizedUrl = normalizeBaseUrl(cfg.url);
    const apiKey = sanitizeKey(cfg.key);
    if (!normalizedUrl) {
        return { ok: false, normalizedUrl: '', model: cfg.model.trim(), apiKey, reasoningEffort: cfg.reasoningEffort, error: '请填写自定义重写 API 的 Base URL' };
    }
    let parsed;
    try {
        parsed = new URL(normalizedUrl);
    } catch {
        return { ok: false, normalizedUrl, model: cfg.model.trim(), apiKey, reasoningEffort: cfg.reasoningEffort, error: '自定义重写 API Base URL 格式无效，请以 http:// 或 https:// 开头' };
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { ok: false, normalizedUrl, model: cfg.model.trim(), apiKey, reasoningEffort: cfg.reasoningEffort, error: '自定义重写 API Base URL 格式无效，请以 http:// 或 https:// 开头' };
    }
    const model = cfg.model.trim();
    if (!model) {
        return { ok: false, normalizedUrl, model: '', apiKey, reasoningEffort: cfg.reasoningEffort, error: '请填写或拉取自定义重写模型名称' };
    }
    return {
        ok: true,
        normalizedUrl,
        model,
        apiKey,
        reasoningEffort: cfg.reasoningEffort,
        error: '',
    };
}

function catalogKey(url, key) {
    return JSON.stringify([normalizeBaseUrl(url), sanitizeKey(key)]);
}

function serializeValue(val) {
    try {
        return JSON.stringify(val);
    } catch {
        return undefined;
    }
}

export function createRewriterRouting({
    baseRouting,
    getContext,
    fetchCustomModels = fetchAuxCustomModels,
} = {}) {
    let active = null;
    const customCatalogs = new Map();

    function describe(selection = {}) {
        const base = baseRouting.describe(selection);
        if (selection?.rewriterApiMode !== 'custom_openai') {
            return {
                ...base,
                apiMode: 'connection_profile',
                customValid: false,
                customModels: [],
            };
        }
        const customCfg = normalizeRewriterCustomApi(selection.rewriterCustomApi);
        const check = validateRewriterCustomConfig(customCfg);
        const customModels = customCatalogs.get(catalogKey(customCfg.url, customCfg.key)) ?? [];
        const supported = Boolean(base.supported);
        return {
            ...base,
            apiMode: 'custom_openai',
            source: 'custom',
            label: '自定义 OpenAI API',
            model: check.model || '',
            customUrl: check.normalizedUrl || '',
            customModels,
            customValid: Boolean(supported && check.ok),
            canFetch: Boolean(normalizeBaseUrl(customCfg.url)),
            error: !supported
                ? '自定义重写 API 仅支持「聊天补全（Chat Completion）」模式'
                : (check.ok ? '' : check.error),
        };
    }

    async function refreshModels(selection = {}, signal) {
        if (selection?.rewriterApiMode !== 'custom_openai') {
            return baseRouting.refreshModels(selection, signal);
        }
        const customCfg = normalizeRewriterCustomApi(selection.rewriterCustomApi);
        const ids = await fetchCustomModels({ url: customCfg.url, key: sanitizeKey(customCfg.key), signal });
        const list = (Array.isArray(ids) ? ids : [])
            .filter(id => typeof id === 'string' && id.trim())
            .map(id => {
                const clean = id.trim();
                return { id: clean, label: clean };
            });
        customCatalogs.set(catalogKey(customCfg.url, customCfg.key), list);
        return list;
    }

    function acquire(selection = {}, acceptsRequest = () => true) {
        if (selection?.rewriterApiMode !== 'custom_openai') {
            return baseRouting.acquire(selection, acceptsRequest);
        }
        const ctx = getContext?.();
        if (ctx?.mainApi !== 'openai') {
            throw new Error('使用自定义重写 API 需要主对话处于聊天补全（Chat Completion）模式');
        }
        if (active) {
            throw new Error('上一轮自定义重写模型切换尚未结束');
        }
        const check = validateRewriterCustomConfig(selection.rewriterCustomApi);
        if (!check.ok) {
            throw new Error(check.error);
        }
        const live = ctx.chatCompletionSettings;
        if (!live || typeof live !== 'object') {
            throw new Error('无法读取酒馆 chatCompletionSettings，自定义重写 API 切换未执行');
        }

        // Strictly connection-only fields: disjoint from preset-routing.js (never touches
        // custom_prompt_post_processing, prompts, prompt_order, or sampling parameters).
        const nextFields = {
            chat_completion_source: 'custom',
            custom_url: check.normalizedUrl,
            custom_model: check.model,
            reverse_proxy: '',
            proxy_password: '',
            custom_include_headers: check.apiKey ? JSON.stringify({ Authorization: `Bearer ${check.apiKey}` }) : '',
            custom_include_body: check.reasoningEffort ? JSON.stringify({ reasoning_effort: check.reasoningEffort }) : '',
            custom_exclude_body: '',
        };

        const before = new Map();
        const applied = new Map();
        for (const [field, nextVal] of Object.entries(nextFields)) {
            const had = Object.hasOwn(live, field);
            before.set(field, {
                had,
                value: had ? structuredClone(live[field]) : undefined,
            });
            const prevSig = had ? serializeValue(live[field]) : undefined;
            const nextSig = serializeValue(nextVal);
            if (!had || prevSig !== nextSig) {
                live[field] = structuredClone(nextVal);
                applied.set(field, nextSig);
            }
        }

        const eventName = ctx.eventTypes?.CHAT_COMPLETION_SETTINGS_READY;
        const injectCustomGuard = data => {
            if (!acceptsRequest() || !data || data.chat_completion_source !== 'custom') return;
            data.secret_id = REWRITER_CUSTOM_NO_SECRET_ID;
            data[CUSTOM_STREAM_SYM] = true;
            // Also override top-level reasoning_effort so ST backend does not clobber
            // custom_include_body with the main preset's reasoning_effort on OpenAI reasoning models.
            if (check.reasoningEffort) {
                data.reasoning_effort = check.reasoningEffort;
            }
        };
        if (eventName && typeof ctx.eventSource?.on === 'function') {
            ctx.eventSource.on(eventName, injectCustomGuard);
        }

        active = { before };
        let released = false;

        return {
            label: `自定义 API / ${check.model}`,
            release({ preserveExternal = true, skipRestore = false } = {}) {
                if (released) return;
                released = true;
                if (eventName && typeof ctx.eventSource?.removeListener === 'function') {
                    ctx.eventSource.removeListener(eventName, injectCustomGuard);
                }
                const sourceSwitchedExternally = preserveExternal
                    && (live.chat_completion_source !== 'custom' || live.custom_url !== check.normalizedUrl);
                if (!skipRestore && !sourceSwitchedExternally) {
                    for (const [field, appliedSig] of applied.entries()) {
                        const curHad = Object.hasOwn(live, field);
                        const curSig = curHad ? serializeValue(live[field]) : undefined;
                        // Preserve fields explicitly changed by the user while generation ran.
                        if (preserveExternal && appliedSig !== undefined && curSig !== appliedSig) continue;
                        const snap = before.get(field);
                        if (snap?.had) live[field] = snap.value;
                        else delete live[field];
                    }
                }
                active = null;
                if (!skipRestore && !sourceSwitchedExternally) {
                    getContext?.()?.saveSettingsDebounced?.();
                }
            },
        };
    }

    return {
        describe,
        refreshModels,
        acquire,
        setMainProfile: (...args) => baseRouting.setMainProfile(...args),
        setMainModel: (...args) => baseRouting.setMainModel(...args),
    };
}
