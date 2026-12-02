/**
 * Post-rewrite workflow bridge for Database plugins exposing `window.AutoCardUpdaterAPI`
 * (e.g. 星河璀璨·数据库 / 龙血玄黄·数据库 / ACU).
 * Enables: Initial Draft (DB auto-update off) -> Rewrite -> Auto trigger `AutoCardUpdaterAPI.triggerUpdate()`.
 */

export function detectAcuAutoUpdateEnabled(storage = null) {
    let store = storage;
    if (!store) {
        try {
            store = globalThis.localStorage ?? null;
        } catch {
            store = null;
        }
    }
    if (!store || typeof store.length !== 'number' || typeof store.key !== 'function') {
        return null;
    }
    try {
        // Probe ACU's persisted settings keys (*_profile_v1 / *_allSettings_v2) read-only
        const candidates = [];
        for (let i = 0; i < store.length; i++) {
            const k = store.key(i);
            if (!k) continue;
            if (/_allSettings_v2$|_profile_v1/i.test(k) || /acu.*settings/i.test(k)) {
                candidates.push(k);
            }
        }
        // Prefer profile keys first if present, then allSettings
        candidates.sort((a, b) => (/_profile_v1/i.test(a) ? -1 : 0) - (/_profile_v1/i.test(b) ? -1 : 0));
        for (const k of candidates) {
            const raw = store.getItem(k);
            if (!raw || !raw.includes('autoUpdateEnabled')) continue;
            const parsed = JSON.parse(raw);
            if (typeof parsed?.autoUpdateEnabled === 'boolean') {
                return parsed.autoUpdateEnabled;
            }
            if (parsed && typeof parsed === 'object') {
                for (const val of Object.values(parsed)) {
                    if (val && typeof val === 'object' && typeof val.autoUpdateEnabled === 'boolean') {
                        return val.autoUpdateEnabled;
                    }
                }
            }
        }
    } catch {
        // Ignore storage parse failure
    }
    return null;
}

export function inspectDatabaseUpdateStatus({
    api = globalThis.AutoCardUpdaterAPI,
    storage = null,
} = {}) {
    const loaded = Boolean(api && typeof api === 'object');
    const hasTriggerApi = Boolean(loaded && typeof api.triggerUpdate === 'function');
    const autoUpdateEnabled = loaded ? detectAcuAutoUpdateEnabled(storage) : null;

    let state = 'no_db';
    let message = '未检测到数据库插件（AutoCardUpdaterAPI）；开启后自动待机。';
    if (loaded && !hasTriggerApi) {
        state = 'no_api';
        message = '检测到数据库插件，但当前版本未提供 triggerUpdate() 外部触发接口，建议升级数据库脚本后使用。';
    } else if (hasTriggerApi) {
        if (autoUpdateEnabled === true) {
            state = 'need_disable_auto';
            message = '检测到数据库（AutoCardUpdaterAPI），但数据库自身的「自动更新」仍为开启状态！请去数据库设置关闭「自动更新」，即可实现初版跳过、重写完自动更新一次。';
        } else if (autoUpdateEnabled === false) {
            state = 'ready';
            message = '已就绪：数据库自动更新已关闭，每次重写正文落楼后将自动调用数据库执行一次增量更新！';
        } else {
            state = 'ready_remind';
            message = '已连接数据库更新接口（AutoCardUpdaterAPI.triggerUpdate）：请确保已在数据库面板中关闭「自动更新」，重写完成后将自动触发一次数据库更新。';
        }
    }

    return {
        loaded,
        hasTriggerApi,
        autoUpdateEnabled,
        state,
        message,
    };
}

export async function triggerDatabaseUpdate({ api = globalThis.AutoCardUpdaterAPI } = {}) {
    if (!api || typeof api.triggerUpdate !== 'function') {
        return { triggered: false, reason: '未检测到数据库 triggerUpdate() 接口' };
    }
    const result = await api.triggerUpdate();
    return { triggered: true, result };
}
