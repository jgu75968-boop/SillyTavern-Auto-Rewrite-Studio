import * as core from '../../../../script.js';
import { getContext } from '../../../extensions.js';
import { SWIPE_STATE } from '../../../constants.js';
import { hasPendingFileAttachment } from '../../../chats.js';
import { getRegexedString, regex_placement } from '../../regex/engine.js';
import { createWorkbenchUI } from './src/workbench-ui.js';
import { createModelRouting } from './model-routing.js';
import { normalizeEntry, ensureFeedbackLibrary, composedFeedback, rebindCharacter } from './feedback-library.js';
import { createBackgroundScheduler, disposeBackgroundDelays } from './background-scheduler.js';
import { mvuBusy, mvuFeedback, prepareMvu, resetMvuFeedback, finishMvu, syncMvuChat, waitMvuWindow } from './mvu-compat.js';
import { canRewriteInplace, prepareInplace, generateInplace, commitInplace, restoreInplace,
    recoverInplace, ownsInplace, updateInplacePrompts, clearInplacePrompts, getInplaceReply, rememberStoppedInplace } from './inplace-rewrite.js';
import { REVISION, TEMP, remember, collapse, restore, recover, markStaging, liveReply, showStaging, versionLink, jumpVersion, ownsTail, rememberStoppedFallback } from './revisions.js';
import { DEFAULT_CRITIC_SYSTEM_PROMPT, DEFAULT_DUAL_HANDOFF_TEMPLATE, buildRewriteInstructionFromCritique, runCriticStage } from './src/critic-engine.js';
import { describeAuxConfig } from './src/aux-api.js';

const KEY = 'rewrite_writer';
const RUNTIME = Symbol.for('st.auto-rewrite.standalone');
const DEFAULT_FEEDBACK_NAME = '默认修改意见';
const DEFAULT_FEEDBACK = `上一轮正文我不太满意，请重新认真写一遍。
我不是让你简单润色、扩写或者替换措辞，而是希望你真正发现上一稿中不自然、不合理、无趣、做作、刻板或者缺乏人物魅力的地方。
先谈谈你的分析，1500字左右，使用<pre>...</pre> 标签包裹
然后直接输出完整的新正文`;
const EXTENDED_FEEDBACK_NAME = '超长加强版修改意见';
const EXTENDED_FEEDBACK = `上一轮正文我不太满意，请重新认真写一遍。
我不是让你简单润色、扩写或者替换措辞，而是希望你真正发现上一稿中不自然、不合理、无趣、做作、刻板或者缺乏人物魅力的地方，并有针对性地改好。原本写得好的情节、台词和细节可以直接保留。
以下是你经常出现的写作问题。请理解具体示例背后的问题，并举一反三，而不是照搬示例。这些是帮助你发现问题的修改意见，不是每篇正文都必须逐项完成的写作任务。
**一、不要为了满足写作要求而强行创造内容**
自然、有趣、生活化、人物鲜活、心理丰富、互动充分，是评价正文质量的标准，不是需要逐项展示的内容。
应该先考虑人物此刻正在经历什么、感受到什么、想做什么，再决定写什么。不要先决定需要几句台词、一段心理活动或者几个生活细节，再寻找内容填进去。
不要为了达到字数、台词比例或者互动数量而编造话题、重复动作和情绪。人物没有话想说就不必说话，没有值得展开的想法就不必强行思考。但该丰富的时候仍然可以丰富，不要因此刻意压缩所有内容。
**二、人物不是性格标签，也不需要时刻表演自己的性格和身份**
人物的表现取决于其性格、经历、喜好、认知、当下的情绪、身体状态以及正在面对的人和事。平时喜欢开玩笑的人也可能突然沉默，平时温柔的人也可能大发脾气。不要根据MBTI、年龄、职业、性别、出身等标签直接推断人物必然怎样思考和行动。
不要让人物刻意表演自己的身份，也不要为了避免脸谱化而强行制造性格反差。
**三、不要媚{{user}}，不要刻意制造{{user}}的特殊性**
不要因为{{user}}是用户所扮演的人物，就默认他更优秀、更有魅力、更值得理解，或者更容易获得别人的好感。不要习惯性地把沉默解释为沉稳、冷漠解释为神秘、粗鲁解释为率真。
尤其不要通过虚构其他人物过去的情感缺失来凸显{{user}}，警惕“从来没有人这样对待过她”“他和其他男人不一样”等套路，也不要通过突兀的愣神、手指收紧、心头一暖强行暗示特殊意义。
但反对媚{{user}}不等于刻意打压{{user}}。有充分依据的好感、欣赏、感动、偏爱和成功都可以正常表现。
**四、不要让剧情和人物像事先排练过一样**
不要先确定剧情结果，再倒过来安排人物的性格、思想、经历和行为，使其配合这个结果。配角有自己的生活、利益、感情、兴趣和安排。
不要通过更换表面细节假装解决剧情问题。如果用户已经明确指定场景条件，直接接受这一条件即可。
**五、台词应该是人物自己想说的话，而不是作者需要写的话**
不要把人物对话写成辩论、相声或者情景喜剧。人物说话可能只是表达不满、提出要求、发泄情绪或者告诉别人一件事情，并不一定想讨论或辩解。
避免习惯性使用反问、威胁、讽刺、夸张比喻和刻意的俏皮话。普通、简单、重复、不完整的话都可以是自然的台词。
**六、心理描写应该写出人物的思想，而不只是概括情绪**
不要只反复表现紧张、恐惧、焦虑等空泛情绪，而要写出人物具体在担心、盘算、回忆或在意什么。也不要让人物像心理学家一样准确分析自己的动机。
**七、重视亲密/NSFW剧情中的心理刻画与人物连续性**
不要因为进入亲密剧情就切换成通用模板让人物失真。保留人物原有性格与双方过往关系，写出具体的心理认知与感官体验，在满足人物连续性的前提下保持自然直白。
**八、重点纠正奇怪、机械、过度精确的细节描写**
删除不必要的监控式精确测量、奇怪的身体部位限定词、不合理的微表情观察、刻意加工的感官堆砌、机械拆解表情和流水账式动作记录。保留真正有情感价值与生活质感的细节。
**九、不要反复解释和展示读者已经知道的东西**
心理描写和旁白不是用来翻译台词、动作和表情的。正文不必总是以情感总结、意味深长的台词或者未来暗示收尾。
**十、检查逻辑、叙事节奏和前后文衔接**
检查人物位置、物品去向、已知信息与视角连贯性，打破每段固定“动作+台词+心理解释”的机械结构。
**十一、重写原则**
不要矫枉过正。发现问题后优先判断是否有必要存在，无意义内容可直接删去。只有此前正式确立的剧情事实与设定必须遵守，上一稿临时编造的内容不自动成为既定事实。
先谈谈你的理解，800字左右，使用<pre>...</pre> 标签包裹
然后直接输出完整的新正文`;

const LEGACY_FEEDBACK_SIGNATURE = '先谈谈你的分析，1500字左右，使用<pre>...<pre> 标签包裹';

let installed = false;
let ui;
let cycle;
let pending;
let running;
let scheduler;
let sequence = 0;
let mvuReadyAt = 0;
let status = '等待下一次生成';
const subscriptions = [];
const quickDrafts = new Map();
const routing = createModelRouting();

function defaultAuxCustomApi(temp = 0.5) {
    return {
        url: '',
        key: '',
        model: '',
        temperature: temp,
        maxTokens: 4096,
        timeoutSec: 120,
        stream: false,
        reasoningEffort: '',
        excludeParams: '',
    };
}

function getQuickDraft(key = chatKey()) {
    let draft = quickDrafts.get(key);
    if (!draft) {
        draft = { text: '', mode: 'append', open: false };
        quickDrafts.set(key, draft);
    }
    return draft;
}

function updateQuickDraft(patch = {}) {
    const draft = getQuickDraft();
    if (typeof patch.text === 'string') draft.text = patch.text;
    if (patch.mode === 'append' || patch.mode === 'replace') draft.mode = patch.mode;
    if (typeof patch.open === 'boolean') draft.open = patch.open;
    ui?.refresh();
}

export function normalizeSettings(raw) {
    const target = raw && typeof raw === 'object' ? raw : {};
    let changed = false;

    if (typeof target.auto !== 'boolean') { target.auto = false; changed = true; }
    if (typeof target.feedback !== 'string' || !target.feedback.trim()) {
        target.feedback = DEFAULT_FEEDBACK;
        changed = true;
    }
    if (typeof target.profileId !== 'string') { target.profileId = ''; changed = true; }
    if (typeof target.model !== 'string') { target.model = ''; changed = true; }

    if (ensureFeedbackLibrary(target, target.feedback === DEFAULT_FEEDBACK ? DEFAULT_FEEDBACK_NAME : undefined)) {
        changed = true;
    }

    if (target.bundledFeedbackVersion !== 3) {
        const entries = target.feedbackEntries;
        for (const entry of entries) {
            if (typeof entry?.content === 'string' && entry.content.includes(LEGACY_FEEDBACK_SIGNATURE)) {
                entry.content = entry.content.replace(LEGACY_FEEDBACK_SIGNATURE, '先谈谈你的分析，1500字左右，使用<pre>...</pre> 标签包裹');
                changed = true;
            }
        }
        for (const [name, content] of [[DEFAULT_FEEDBACK_NAME, DEFAULT_FEEDBACK], [EXTENDED_FEEDBACK_NAME, EXTENDED_FEEDBACK]]) {
            if (!entries.some(entry => entry?.name === name || entry?.content === content)) {
                entries.push(normalizeEntry({ name, content, enabled: false, always: true, order: 2 }));
                changed = true;
            }
        }
        target.bundledFeedbackVersion = 3;
        changed = true;
    }

    // v4 Studio fields
    if (target.pipelineMode !== 'unified' && target.pipelineMode !== 'dual') {
        target.pipelineMode = 'unified';
        changed = true;
    }

    if (!target.critic || typeof target.critic !== 'object') {
        target.critic = {};
        changed = true;
    }
    const criticDefaults = {
        apiMode: 'connection_profile',
        profileId: '',
        maxTokens: 4096,
        timeoutSec: 120,
        contextTurns: 6,
        includeCharCard: true,
        includeWorldInfo: true,
        includeExternalMemory: true,
        includeMvuState: true,
        draftDelivery: 'in_chat',
        includeBaseFeedbackInHandoff: false,
        reviewBeforeRewrite: false,
        systemPrompt: DEFAULT_CRITIC_SYSTEM_PROMPT,
        handoffTemplate: DEFAULT_DUAL_HANDOFF_TEMPLATE,
    };
    for (const [k, v] of Object.entries(criticDefaults)) {
        if (target.critic[k] === undefined) { target.critic[k] = v; changed = true; }
    }
    if (!target.critic.customApi || typeof target.critic.customApi !== 'object') {
        target.critic.customApi = defaultAuxCustomApi(0.5);
        changed = true;
    } else {
        for (const [k, v] of Object.entries(defaultAuxCustomApi(0.5))) {
            if (target.critic.customApi[k] === undefined) { target.critic.customApi[k] = v; changed = true; }
        }
    }

    if (!target.analyzer || typeof target.analyzer !== 'object') {
        target.analyzer = {};
        changed = true;
    }
    const analyzerDefaults = {
        apiMode: 'same_as_critic',
        profileId: '',
        maxTokens: 4096,
        timeoutSec: 120,
    };
    for (const [k, v] of Object.entries(analyzerDefaults)) {
        if (target.analyzer[k] === undefined) { target.analyzer[k] = v; changed = true; }
    }
    if (!target.analyzer.customApi || typeof target.analyzer.customApi !== 'object') {
        target.analyzer.customApi = defaultAuxCustomApi(0.4);
        changed = true;
    } else {
        for (const [k, v] of Object.entries(defaultAuxCustomApi(0.4))) {
            if (target.analyzer.customApi[k] === undefined) { target.analyzer.customApi[k] = v; changed = true; }
        }
    }

    if (!target.ui || typeof target.ui !== 'object') {
        target.ui = {};
        changed = true;
    }
    const uiDefaults = {
        theme: 'ink',
        showTopbarButton: false,
        showFloatingOrb: true,
        orbPos: null,
        autoCheckUpdate: true,
    };
    for (const [k, v] of Object.entries(uiDefaults)) {
        if (target.ui[k] === undefined) { target.ui[k] = v; changed = true; }
    }
    // Migrate legacy v4.0-alpha theme names to Editorial Ink themes
    if (target.ui.theme === 'studio' || target.ui.theme === 'slate') {
        target.ui.theme = 'ink';
        changed = true;
    } else if (target.ui.theme === 'paper') {
        target.ui.theme = 'ivory';
        changed = true;
    }

    if (!Array.isArray(target.promptSnapshots)) {
        target.promptSnapshots = [];
        changed = true;
    }

    return { settings: target, changed };
}

function settings() {
    const all = getContext().extensionSettings;
    if (!all[KEY] || typeof all[KEY] !== 'object') all[KEY] = {};
    const { settings: normalized, changed } = normalizeSettings(all[KEY]);
    all[KEY] = normalized;
    if (changed) getContext().saveSettingsDebounced();
    return all[KEY];
}

function saveSettings() {
    getContext().saveSettingsDebounced();
}

function savePromptSnapshot({ targetKind, targetId = '', targetName = '', previousContent = '', note = '' }) {
    const cfg = settings();
    const snap = {
        id: `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
        targetKind,
        targetId,
        targetName,
        previousContent: String(previousContent ?? ''),
        note: String(note || '').slice(0, 120),
    };
    cfg.promptSnapshots.unshift(snap);
    if (cfg.promptSnapshots.length > 25) cfg.promptSnapshots.length = 25;
    saveSettings();
    return snap;
}

function restorePromptSnapshot(snapshotId) {
    const cfg = settings();
    const idx = cfg.promptSnapshots.findIndex(s => s.id === snapshotId);
    if (idx < 0) return { ok: false, reason: '快照不存在' };
    const snap = cfg.promptSnapshots[idx];
    if (snap.targetKind === 'critic_system') {
        cfg.critic.systemPrompt = snap.previousContent;
    } else if (snap.targetKind === 'dual_handoff') {
        cfg.critic.handoffTemplate = snap.previousContent;
    } else if (snap.targetKind === 'feedback_entry') {
        const entry = cfg.feedbackEntries.find(e => e.id === snap.targetId);
        if (!entry) return { ok: false, reason: '原条目已被删除，无法原地恢复' };
        entry.content = snap.previousContent;
    } else {
        return { ok: false, reason: '未知快照类型' };
    }
    saveSettings();
    return { ok: true, snapshot: snap };
}

function chatKey(ctx = getContext()) {
    return `${ctx.groupId ?? ''}|${ctx.characterId ?? ''}|${ctx.getCurrentChatId() ?? ''}`;
}

function isSingleChat(ctx) {
    return !ctx.groupId && ctx.characterId != null;
}

function composerBusy() {
    return Boolean(document.getElementById('send_textarea')?.value.trim()) || hasPendingFileAttachment();
}

function rewriteBlocker(ctx = getContext()) {
    if (core.isChatSaving) return '正在保存聊天';
    const stream = ctx.streamingProcessor;
    if (stream?.isFinished || stream?.isFinalizing || stream?.isStopped) return '正在完成回复收尾';
    if (core.is_send_press || stream) return '正在生成回复';
    if (core.swipeState === SWIPE_STATE.SWIPING) return '正在切换回复版本';
    if (core.swipeState === SWIPE_STATE.EDITING
        || document.querySelector('#chat :is(.edit_textarea, .reasoning_edit_textarea, .mes_edit_textarea)')) return '正在编辑消息';
    if (mvuBusy()) return '正在解析 MVU 变量';
    return '';
}

function isIdle(ctx = getContext()) {
    return !rewriteBlocker(ctx);
}

function setStatus(text) {
    status = text;
    ui?.refresh();
}

function clearPending() {
    scheduler?.cancel();
    cycle?.notice?.finish(false);
    if (cycle) cycle.notice = null;
    pending = null;
}

const beginNotice = () => globalThis[Symbol.for('st.generation-notifications.sequence.v1')]?.begin?.() ?? null;

function matches(attempt, ctx = getContext(), checkText = true) {
    const last = ctx.chat.at(-1);
    return chatKey(ctx) === attempt.key && isSingleChat(ctx)
        && last === attempt.message && !last.is_user && !last.is_system
        && ctx.chat.length - 1 === attempt.index
        && (last.swipe_id ?? 0) === attempt.swipeId && (!checkText || last.mes === attempt.text);
}

function latestReply(ctx = getContext()) {
    const message = ctx.chat.at(-1);
    if (!isSingleChat(ctx) || !message || message.is_user || message.is_system || !message.mes?.trim() || message.mes.trim() === '...') return null;
    return { key: chatKey(ctx), index: ctx.chat.length - 1, message, text: message.mes, swipeId: message.swipe_id ?? 0 };
}

function getMultiVersionFloors() {
    const ctx = getContext();
    const chat = Array.isArray(ctx?.chat) ? ctx.chat : [];
    const floors = [];
    for (let i = chat.length - 1; i >= 0; i--) {
        const msg = chat[i];
        if (!msg || msg.is_user || msg.is_system) continue;
        const swipes = Array.isArray(msg.swipes) && msg.swipes.length
            ? msg.swipes.map(t => (typeof t === 'string' ? t : ''))
            : [String(msg.mes ?? '')];
        const currentSwipe = Number.isInteger(msg.swipe_id) ? msg.swipe_id : 0;
        if (currentSwipe >= 0 && currentSwipe < swipes.length && typeof msg.mes === 'string' && msg.mes) {
            swipes[currentSwipe] = msg.mes;
        }
        const versions = swipes.map((text, idx) => {
            const infoExtra = msg.swipe_info?.[idx]?.extra?.[REVISION]
                ?? (idx === currentSwipe ? msg.extra?.[REVISION] : null);
            const isOriginal = !infoExtra;
            const modeLabel = !infoExtra
                ? (idx === 0 ? '初稿' : `原稿 #${idx + 1}`)
                : (infoExtra.pipelineMode === 'dual' ? '双模型审校版' : '一体化重写版');
            return {
                swipeId: idx,
                label: `第 ${idx + 1} 版 · ${modeLabel}`,
                shortLabel: idx === 0 ? '初稿 v1' : `第 ${idx + 1} 版`,
                text,
                isOriginal,
                isCurrent: idx === currentSwipe,
                revision: infoExtra || null,
                sendDate: msg.swipe_info?.[idx]?.send_date || msg.send_date || '',
            };
        });
        floors.push({
            index: i,
            name: msg.name || ctx.name2 || 'Assistant',
            currentSwipe,
            versionCount: versions.length,
            hasMultiple: versions.length >= 2,
            preview: String(msg.mes || '').replace(/\s+/g, ' ').slice(0, 60),
            versions,
        });
    }
    return floors;
}

function getRevisionHistory() {
    const floors = getMultiVersionFloors();
    const records = [];
    for (const floor of floors) {
        for (let i = floor.versions.length - 1; i >= 0; i--) {
            const v = floor.versions[i];
            if (!v.revision) continue;
            records.push({
                floorIndex: floor.index,
                charName: floor.name,
                swipeId: v.swipeId,
                versionLabel: v.label,
                pipelineMode: v.revision.pipelineMode || 'unified',
                critique: v.revision.critique || '',
                criticModel: v.revision.criticModel || '',
                criticElapsedMs: v.revision.criticElapsedMs || 0,
                rewriteModel: v.revision.rewriteModel || '',
                feedbackUsed: v.revision.feedbackUsed || '',
                automatic: Boolean(v.revision.automatic),
                stopped: Boolean(v.revision.stopped),
                timing: v.revision.timing || null,
                sourceSwipe: v.revision.sourceSwipe ?? 0,
                originalSwipe: v.revision.originalSwipe ?? 0,
                preview: v.text.replace(/\s+/g, ' ').slice(0, 120),
            });
        }
    }
    return records;
}

function view() {
    const ctx = getContext();
    const reply = running && chatKey(ctx) === running.key && ctx.chat[running.index] === running.source
        ? liveReply(running) ?? { ...running.attempt, message: running.source, preview: !running.cancelled && running.stage !== 'critique' }
        : latestReply(ctx);
    const saved = reply?.message.extra?.[REVISION];
    const blocker = rewriteBlocker(ctx);
    const waiting = Boolean(manualWait && reply && manualWait.key === reply.key && manualWait.index === reply.index);
    const busyComposer = composerBusy();
    const swipeCount = reply?.message?.swipes?.length || 1;
    return {
        reply,
        link: running ? null : versionLink(reply),
        status,
        busy: Boolean(running),
        stage: running?.stage || '',
        pipelineMode: running?.pipelineMode || settings().pipelineMode,
        cancelled: Boolean(running?.cancelled),
        stopping: Boolean(running?.stopRequested),
        stopped: Boolean(saved?.stopped),
        networkLabelAtStart: running?.networkLabelAtStart,
        receiving: Boolean(running?.generating && !running.generationFinished && !running.replyReceived && !running.stopRequested && !running.cancelled),
        canBrowse: Boolean(running && !running.cancelled && running.stage !== 'critique' && chatKey(ctx) === running.key && ctx.chat[running.index] === running.source),
        idle: !blocker,
        canRewrite: !running && !busyComposer && (!blocker || blocker === '正在保存聊天'),
        waiting,
        waitingReason: waiting ? manualWait.blocker : '',
        blocker,
        composerBusy: busyComposer,
        timing: running?.timing ?? saved?.timing,
        hasMultipleVersions: swipeCount >= 2,
        swipeCount,
        quick: { ...getQuickDraft(reply?.key ?? chatKey(ctx)) },
    };
}

async function openVersions() {
    const job = running;
    if (!job || !sameJob(job) || getContext().chat[job.index] !== job.source) return;
    try {
        const { openReadOnlySwipePicker } = await import('../../../swipe-picker.js');
        if (typeof openReadOnlySwipePicker !== 'function') {
            globalThis.toastr?.info('当前酒馆版本未提供生成期间的原生版本记录。');
            return;
        }
        if (!sameJob(job) || getContext().chat[job.index] !== job.source) return;
        const swipes = job.original.swipes?.length ? [...job.original.swipes] : [job.original.mes];
        swipes[job.attempt.swipeId] = job.attempt.text;
        await openReadOnlySwipePicker(job.index, { ...job.original, swipes, swipe_id: job.attempt.swipeId }, { depth: 0 });
    } catch (error) {
        console.warn('[Auto Rewrite] Opening version history', error);
        globalThis.toastr?.warning('未能打开原生版本记录。');
    }
}

let manualWaitId = 0;
let manualWait = null;

async function manualRewrite(attempt) {
    if (running) return;
    const ctx = getContext();
    let reply = latestReply(ctx);
    if (!reply) {
        globalThis.toastr?.info('当前单人聊天暂无可重写的最新回复。');
        ui?.refresh();
        return;
    }
    if (attempt && (attempt.key !== reply.key || attempt.index !== reply.index)) {
        ui?.refresh();
        return;
    }
    if (composerBusy()) {
        globalThis.toastr?.info('请先发送或清空输入框中的草稿与附件。');
        ui?.refresh();
        return;
    }
    if (manualWait && manualWait.key === reply.key && manualWait.index === reply.index && manualWait.swipeId === reply.swipeId) {
        return;
    }
    const waitId = ++manualWaitId;
    const transient = new Set(['正在保存聊天', '正在完成回复收尾', '正在切换回复版本']);
    let blocker = rewriteBlocker(ctx);
    const startedAt = Date.now();
    try {
        while (blocker && transient.has(blocker) && Date.now() - startedAt < (blocker === '正在保存聊天' ? 15000 : 4000)) {
            manualWait = { id: waitId, key: reply.key, index: reply.index, swipeId: reply.swipeId, blocker };
            ui?.refresh();
            await new Promise(resolve => setTimeout(resolve, 100));
            if (!installed || running || waitId !== manualWaitId) return;
            const nextCtx = getContext();
            const nextReply = latestReply(nextCtx);
            if (!nextReply || nextReply.key !== reply.key || nextReply.index !== reply.index || composerBusy()) return;
            reply = nextReply;
            blocker = rewriteBlocker(nextCtx);
        }
    } finally {
        if (manualWait?.id === waitId) {
            manualWait = null;
            ui?.refresh();
        }
    }
    if (!installed || running || waitId !== manualWaitId) return;
    if (blocker) {
        globalThis.toastr?.info(`${blocker}，请稍后再试。`);
        ui?.refresh();
        return;
    }
    clearPending();
    if (cycle) cycle.attempted = true;
    void rewrite(reply, false);
}

async function applyQuickAndRewrite(text, mode = 'append') {
    updateQuickDraft({ text: String(text || '').trim(), mode, open: true });
    ui?.closeWorkbench?.();
    await manualRewrite();
}

function cancelOngoingJob() {
    if (!running) return;
    if (running.stage === 'critique') {
        running.cancelled = true;
        running.criticAbort?.abort();
        setStatus('已取消独立审稿');
    } else if (running.generating) {
        getContext().stopGeneration?.();
    }
}

async function jump(attempt, target) {
    if (!attempt || running || !isIdle() || !matches(attempt)) return;
    clearPending();
    try { await jumpVersion(attempt, target); }
    catch (error) { console.error('[Auto Rewrite] Version switch', error); globalThis.toastr?.warning('版本切换未完成，请等保存结束后重试。'); }
    finally { ui?.refresh(); }
}

function subscribe(type, handler) {
    if (!type) return;
    const ctx = getContext();
    ctx.eventSource.on(type, handler);
    subscriptions.push([type, handler]);
}

function queue() {
    if (!installed || !settings().auto || !pending || running) return;
    scheduler?.request();
}

function drainQueue() {
    if (!installed || !settings().auto || !pending || running) return;
    const attempt = pending;
    const ctx = getContext();
    if (!cycle || cycle.id !== attempt.cycleId || cycle.attempted || !matches(attempt, ctx, false)) {
        clearPending();
        setStatus('聊天或回复已变化，已取消本次自动重写');
        return;
    }
    const blocker = rewriteBlocker(ctx);
    if (blocker) { setStatus(blocker); scheduler?.retry(); return; }
    if (composerBusy()) { setStatus('输入框有草稿或附件，暂缓自动重写'); scheduler?.retry(); return; }
    attempt.text = attempt.message.mes;
    if (!attempt.text?.trim() || attempt.text.trim() === '...') { clearPending(); return; }
    cycle.attempted = true;
    const notice = cycle.notice;
    cycle.notice = null;
    clearPending();
    void rewrite(attempt, true, notice);
}

function sameJob(job) {
    return installed && running === job && !job.cancelled && chatKey() === job.key;
}

function stoppedReply(job) {
    if (job.inplace) return getInplaceReply(job);
    if (!ownsTail(job)) return null;
    const ctx = getContext();
    for (let index = ctx.chat.length - 1; index > job.index + 1; index--) {
        const message = ctx.chat[index];
        if (!message.is_user && !message.is_system && message.mes?.trim() && message.mes.trim() !== '...') return message;
    }
    return null;
}

function appendFeedback(ctx, text, job) {
    const message = {
        name: ctx.name1,
        is_user: true,
        is_system: false,
        send_date: new Date().toISOString(),
        mes: ctx.substituteParams(getRegexedString(text, regex_placement.USER_INPUT)),
        extra: { [TEMP]: { id: job.id, sourceIndex: job.index } },
    };
    if (!message.mes.trim()) throw new Error('修改意见被用户输入正则清空');
    remember(job);
    const avatar = core.user_avatar;
    if (avatar && Object.hasOwn(ctx.powerUserSettings?.personas ?? {}, avatar)) {
        message.force_avatar = ctx.getThumbnailUrl('persona', avatar);
    }
    const index = ctx.chat.length;
    ctx.chat.push(message);
    if (ctx.chatMetadata) ctx.chatMetadata.tainted = true;
    ctx.addOneMessage(message, { scroll: false });
    return { message, index };
}

async function rewrite(attempt, automatic = true, notice = null) {
    if (running) { notice?.finish(false); return; }
    const ctx = getContext();
    const cfg = settings();
    const quick = getQuickDraft(attempt.key);
    const quickText = quick.text.trim();
    const quickMode = quick.mode === 'replace' ? 'replace' : 'append';
    const baseFeedback = composedFeedback(cfg).text;
    const feedback = quickText
        ? (quickMode === 'replace' || !baseFeedback
            ? quickText
            : `${baseFeedback}\n\n【本轮即时修改意见（最高优先级）】\n${quickText}`)
        : baseFeedback;

    if (!feedback && cfg.pipelineMode !== 'dual') {
        notice?.finish(false);
        setStatus('当前没有生效的修改意见，请启用条目或填写即时意见');
        ui?.openWorkbench?.('library');
        return;
    }
    if (!matches(attempt, ctx) || !isIdle(ctx) || composerBusy()) { notice?.finish(false); return; }

    const now = Date.now();
    const firstStarted = Date.parse(attempt.message.gen_started);
    const isDual = cfg.pipelineMode === 'dual';
    const job = {
        id: `rewrite-${now.toString(36)}-${Math.random().toString(36).slice(2)}`,
        key: attempt.key,
        index: attempt.index,
        attempt,
        source: attempt.message,
        original: structuredClone(attempt.message),
        prefix: ctx.chat.slice(0, attempt.index),
        cancelled: false,
        generating: false,
        automatic,
        pipelineMode: isDual ? 'dual' : 'unified',
        stage: isDual ? 'critique' : 'rewrite',
        critique: '',
        criticModel: '',
        criticElapsedMs: 0,
        feedbackSummary: feedback,
        notice: notice ?? beginNotice(),
        quickUsedText: quickText,
        timing: {
            startedAt: automatic && Number.isFinite(firstStarted) ? Math.min(firstStarted, now) : now,
            rewriteStartedAt: now,
        },
    };
    running = job;

    try {
        let finalFeedbackToRewriter = feedback;

        // ===== Stage 1 (Dual Mode): Independent Critic Model =====
        if (isDual) {
            job.criticAbort = new AbortController();
            const criticLabel = describeAuxConfig(cfg.critic);
            setStatus(`阶段 1/2 独立审稿 · ${criticLabel}`);
            const criticRes = await runCriticStage({
                draftText: attempt.text,
                targetIndex: attempt.index,
                baseFeedback,
                quickText,
                quickMode,
                criticConfig: cfg.critic,
                signal: job.criticAbort.signal,
            });
            job.criticAbort = null;
            if (!sameJob(job)) throw new Error('审稿已取消或聊天已变化');

            let acceptedCritique = criticRes.critique;
            if (cfg.critic.reviewBeforeRewrite && typeof ui?.confirmCritique === 'function') {
                setStatus('等待确认审稿意见…');
                const decision = await ui.confirmCritique({
                    critique: acceptedCritique,
                    modelLabel: criticRes.modelLabel,
                    elapsedMs: criticRes.elapsedMs,
                    draftText: attempt.text,
                });
                if (!decision?.confirmed || !sameJob(job)) {
                    job.cancelled = true;
                    throw new Error('已取消本次审稿重写');
                }
                acceptedCritique = String(decision.critique || acceptedCritique).trim();
            }

            job.critique = acceptedCritique;
            job.criticModel = criticRes.modelLabel;
            job.criticElapsedMs = criticRes.elapsedMs;

            const delivery = cfg.critic.draftDelivery || 'in_chat';
            job.skipInplaceDraft = delivery === 'inline_text';
            finalFeedbackToRewriter = buildRewriteInstructionFromCritique({
                critique: acceptedCritique,
                draftText: attempt.text,
                userInput: criticRes.userInput,
                baseFeedback,
                quickText,
                handoffTemplate: cfg.critic.handoffTemplate,
                includeBaseFeedback: Boolean(cfg.critic.includeBaseFeedbackInHandoff),
                embedDraftAndInput: delivery === 'inline_text' || delivery === 'both',
            });

            // Re-verify chat remained intact while critic ran
            if (!sameJob(job) || !matches(attempt, getContext())) {
                throw new Error('审稿期间聊天或回复已变化，已安全保留原稿');
            }
            if (composerBusy()) {
                throw new Error('输入框中出现了新草稿或附件，本次重写已停止');
            }
            job.stage = 'rewrite';
        }

        // ===== Stage 2: Native Rewriter Execution =====
        setStatus(isDual ? '阶段 2/2 准备重写正文' : '正在准备重写');
        prepareMvu(job);
        const instruction = finalFeedbackToRewriter + (job.mvu?.active ? mvuFeedback : '');
        if (canRewriteInplace()) {
            await prepareInplace(job, instruction);
        } else {
            const { message, index } = appendFeedback(ctx, instruction, job);
            job.feedback = message;
            resetMvuFeedback(job);
            markStaging(job);
            await ctx.saveChat();
            if (!sameJob(job) || getContext().chat.at(-1) !== message) throw new Error('重写已取消或聊天已变化');
            await ctx.eventSource.emit(ctx.eventTypes.MESSAGE_SENT, index);
            if (!sameJob(job) || getContext().chat.at(-1) !== message) throw new Error('重写已取消或聊天已变化');
            await ctx.eventSource.emit(ctx.eventTypes.USER_MESSAGE_RENDERED, index);
            if (!sameJob(job) || getContext().chat.at(-1) !== message) throw new Error('重写已取消或聊天已变化');
            resetMvuFeedback(job);
        }
        if (!sameJob(job)) throw new Error('重写已取消或聊天已变化');
        if (composerBusy()) throw new Error('输入框中出现了新草稿或附件，本次重写已停止');
        if (job.mvu?.active) {
            setStatus('等待 MVU 解析窗口');
            await waitMvuWindow(mvuReadyAt, () => sameJob(job) && (job.inplace ? ownsInplace(job) : getContext().chat.at(-1) === job.feedback));
            if (composerBusy()) throw new Error('输入框中出现了新草稿或附件，本次重写已停止');
        }

        job.route = routing.acquire({ ...settings() }, () => sameJob(job) && job.generating && !mvuBusy());
        job.networkLabelAtStart = document.querySelector('#generation_network_status > [role="status"]');
        job.generating = true;
        setStatus(`${isDual ? '阶段 2/2 正在重写' : (automatic ? '正在自动重写' : '正在重写')} · ${job.route.label}`);
        let last;
        try {
            if (job.inplace) last = await generateInplace(job);
            else { await getContext().generate('normal', { automatic_trigger: true }); last = getContext().chat.at(-1); }
        } catch (error) {
            if (!job.stopRequested || !job.stoppedDraft || !sameJob(job)) throw error;
        } finally {
            job.generationFinished = true;
        }
        if (job.stopRequested && job.stoppedDraft) last = job.stoppedDraft;
        if (!sameJob(job)) throw new Error('重写已取消或聊天已变化');
        if (!last || (!job.inplace && last === job.source) || last.is_user || last.is_system || !last.mes?.trim() || last.mes.trim() === '...') {
            throw new Error('未收到可用的重写正文');
        }
        if (!job.stopRequested) setStatus(job.mvu?.active ? '正在整理重写稿的 MVU 变量' : '正在保存重写稿');
        await finishMvu(job, last, () => sameJob(job) && (job.inplace ? ownsInplace(job)
            : job.stopRequested ? ownsTail(job) : getContext().chat.at(-1) === last));
        job.timing.finishedAt ??= Date.now();
        if (job.inplace) await commitInplace(job, last);
        else await collapse(job, last);
        job.completed = true;
        if (!job.stopRequested && !job.cancelled && job.quickUsedText) {
            const currentQuick = getQuickDraft(job.key);
            if (currentQuick.text.trim() === job.quickUsedText) {
                currentQuick.text = '';
                currentQuick.open = false;
            }
        }
        setStatus(job.stopRequested
            ? '已停止，当前重写稿已保留，原稿仍在上一版'
            : (isDual ? '双模型审校重写已完成，可在工作台查看字级对比' : '重写已完成，原稿已保存为上一版'));
        if (job.mvuPending) {
            globalThis.toastr?.info(job.stopRequested
                ? '重写稿已保留；变量尚未解析完成，暂沿用本轮初始状态，请在正文完整后重新解析变量。'
                : '重写稿已保留；未收到新的 MVU 变量快照，已暂沿用本轮初始变量，如需更新请手动重新解析变量。');
        }
    } catch (error) {
        job.timing.finishedAt ??= Date.now();
        if (!job.settled && job.stopRequested && job.stoppedDraft && sameJob(job)) {
            setStatus('已停止，重写稿已保留，收尾未完成；请保留正文并刷新恢复');
            globalThis.toastr?.warning(status);
        } else if (!job.settled) {
            const restored = (job.inplace || job.feedback || job.mvu)
                ? await (job.inplace ? restoreInplace(job) : restore(job)).catch(cleanupError => { console.error('[Auto Rewrite] Cleanup', cleanupError); return false; })
                : true;
            if (installed && chatKey() === job.key) {
                setStatus(restored ? (job.cancelled ? '重写已取消，原稿已恢复' : '重写未完成，原稿已保留') : '聊天已变化，保留记录供检查，未覆盖新内容');
                if (!job.cancelled) globalThis.toastr?.warning(`${status}：${error.message}`);
            }
        } else if (installed && chatKey() === job.key) {
            setStatus('回复版本已保留，保存或界面更新未完成');
            globalThis.toastr?.warning(status);
        }
        if (!job.cancelled) console.error('[Auto Rewrite]', error);
    } finally {
        job.criticAbort?.abort();
        clearInplacePrompts(job);
        job.route?.release();
        job.notice?.finish(Boolean(job.completed && !job.cancelled && !job.stopRequested));
        showStaging();
        if (running === job) running = null;
        ui?.sync();
        ui?.refresh();
    }
}

async function recoverInterrupted() {
    if (!installed || running || !isIdle()) return;
    try {
        const inplace = await recoverInplace();
        const recovered = inplace || await recover();
        if (recovered === 'stopped') setStatus('已恢复停止时保留的重写稿，原稿仍在上一版');
        else if (recovered) setStatus('已清理中断的重写，原稿已恢复');
    } catch (error) {
        console.error('[Auto Rewrite] Recovery', error);
    }
    ui?.refresh();
}

function registerSlashCommands(ctx) {
    const Parser = ctx?.SlashCommandParser;
    const Cmd = ctx?.SlashCommand;
    if (!Parser || typeof Parser.addCommandObject !== 'function' || !Cmd || typeof Cmd.fromProps !== 'function') return;
    const commands = [
        { name: 'rewrite', helpString: '打开「正文重写 · 审校工作台」独立界面。', callback: async () => { ui?.openWorkbench?.('overview'); return ''; } },
        { name: 'rewrite-diff', helpString: '打开「正文重写 · 审校工作台」的多版本对比与 AI 审析页。', callback: async () => { ui?.openWorkbench?.('diff'); return ''; } },
        { name: 'rewrite-now', helpString: '立即重写当前最新一条 AI 回复。', callback: async () => { await manualRewrite(); return ''; } },
    ];
    for (const def of commands) {
        try {
            Parser.addCommandObject(Cmd.fromProps({ ...def, returns: '空字符串' }));
        } catch (err) {
            console.warn(`[Auto Rewrite] Slash command /${def.name} skipped:`, err);
        }
    }
}

export function enable() {
    if (installed) return;
    globalThis[RUNTIME]?.disable?.();
    installed = true;
    scheduler = createBackgroundScheduler(drainQueue);
    globalThis[RUNTIME] = { disable };
    const ctx = getContext();
    const { eventTypes: events } = ctx;

    ui = createWorkbenchUI({
        getSettings: settings,
        saveSettings,
        getView: view,
        getMultiVersionFloors,
        getRevisionHistory,
        savePromptSnapshot,
        restorePromptSnapshot,
        onVersions: openVersions,
        onRewrite: manualRewrite,
        onCancelJob: cancelOngoingJob,
        onApplyQuickAndRewrite: applyQuickAndRewrite,
        onJump: jump,
        getRouting: () => routing.describe(settings()),
        onRoute: value => { Object.assign(settings(), value); saveSettings(); },
        onRefreshModels: signal => routing.refreshModels({ ...settings() }, signal),
        onMainProfile: id => { routing.setMainProfile(id); ui?.sync(); ui?.refresh(); },
        onMainModel: model => { routing.setMainModel(model); ui?.sync(); ui?.refresh(); },
        onRefreshMainModels: signal => routing.refreshModels({ profileId: '', model: '' }, signal),
        onMutation: () => markStaging(running),
        onAuto: value => {
            settings().auto = value;
            saveSettings();
            if (!value) clearPending();
            if (!running) setStatus(value ? '等待下一次生成' : '自动重写已关闭');
        },
        onQuickChange: updateQuickDraft,
        onLibraryChange: () => { saveSettings(); ui?.sync(); ui?.refresh(); },
        getDefaults: () => ({
            DEFAULT_FEEDBACK_NAME,
            DEFAULT_FEEDBACK,
            EXTENDED_FEEDBACK_NAME,
            EXTENDED_FEEDBACK,
            DEFAULT_CRITIC_SYSTEM_PROMPT,
            DEFAULT_DUAL_HANDOFF_TEMPLATE,
        }),
    });

    ui.install();
    registerSlashCommands(ctx);

    subscribe(events.APP_READY, () => { ui?.install(); void recoverInterrupted(); });
    subscribe(events.SETTINGS_LOADED, () => { ui?.sync(); ui?.refresh(); });
    for (const type of [
        events.CONNECTION_PROFILE_CREATED, events.CONNECTION_PROFILE_UPDATED,
        events.CONNECTION_PROFILE_DELETED, events.CONNECTION_PROFILE_LOADED,
        events.CHATCOMPLETION_MODEL_CHANGED, events.SETTINGS_UPDATED,
        events.OAI_PRESET_CHANGED_AFTER, events.PRESET_CHANGED, events.CHARACTER_DELETED,
    ]) {
        if (type) subscribe(type, () => { ui?.sync(); ui?.refresh(); });
    }
    subscribe(events.CHARACTER_RENAMED, (oldAvatar, newAvatar) => {
        if (rebindCharacter(settings(), oldAvatar, newAvatar)) saveSettings();
        ui?.sync(); ui?.refresh();
    });
    subscribe(events.GENERATION_STARTED, (type, options, dryRun) => {
        if (dryRun) return;
        if (mvuBusy()) { if (running?.inplace) clearInplacePrompts(running); return; }
        if (running) {
            if (running.stage === 'critique') {
                // Allow aux API (e.g. same_as_main generateRaw / quiet) during critique stage without self-cancelling
                if (type === 'quiet') return;
                running.cancelled = true;
                running.criticAbort?.abort();
                running.timing.finishedAt ??= Date.now();
                setStatus('已由其他生成流程接管');
                return;
            }
            if (running.inplace) {
                if (type === 'quiet') { clearInplacePrompts(running); return; }
                const rootSwipe = running.awaitingNativeSwipe && !running.nativeStarted && type === 'swipe';
                const toolContinuation = running.nativeStarted && type === 'normal' && ownsInplace(running)
                    && getContext().chat.slice(running.index + 1).some(m => Array.isArray(m.extra?.tool_invocations));
                if (rootSwipe || toolContinuation) {
                    running.replyReceived = false;
                    running.nativeStarted = true;
                    updateInplacePrompts(running, type);
                    return;
                }
            }
            if (!running.generating || !options?.automatic_trigger) {
                running.cancelled = true;
                running.timing.finishedAt ??= Date.now();
                setStatus('已由其他生成流程接管');
            }
            return;
        }
        clearPending();
        cycle = {
            id: ++sequence,
            key: chatKey(),
            attempted: false,
            eligible: [undefined, 'normal', 'regenerate', 'swipe'].includes(type) && isSingleChat(getContext()),
        };
        ui?.refresh();
    });
    subscribe(events.MESSAGE_RECEIVED, (id, type) => {
        if (running?.generating && !running.generationFinished && !running.stopRequested
            && type !== 'quiet' && sameJob(running) && Number(id) === getContext().chat.length - 1
            && (running.inplace ? ownsInplace(running) : ownsTail(running))) {
            running.replyReceived = true;
            setStatus(mvuBusy() ? '正文已收到，正在解析 MVU 变量' : '正文已收到，正在完成酒馆收尾');
        }
        markStaging(running);
        ui?.refresh();
        if (running || !settings().auto || !cycle?.eligible || cycle.attempted || type === 'first_message') return;
        const currentCtx = getContext();
        const stream = currentCtx.streamingProcessor;
        if (stream?.isStopped || stream?.abortController?.signal.aborted) return;
        const message = currentCtx.chat.at(-1);
        const text = message?.mes;
        if (chatKey(currentCtx) !== cycle.key || Number(id) !== currentCtx.chat.length - 1 || !message
            || message.is_user || message.is_system || !text?.trim() || text.trim() === '...') return;
        pending = { cycleId: cycle.id, key: cycle.key, index: Number(id), message, text, swipeId: message.swipe_id ?? 0 };
        cycle.notice ??= beginNotice();
        queue();
    });
    subscribe(events.GENERATION_ENDED, () => {
        if (!running) mvuReadyAt = Date.now() + 3100;
        ui?.refresh();
        queue();
    });
    subscribe('generation-notifications:finished', queue);
    subscribe(events.MESSAGE_EDITED, id => {
        if (pending && Number(id) === pending.index) {
            clearPending();
            setStatus('回复已编辑，已取消本次自动重写');
        }
    });
    subscribe(events.MESSAGE_SWIPED, async id => {
        const currentCtx = getContext();
        if (running || Number(id) !== currentCtx.chat.length - 1) return;
        if (syncMvuChat(currentCtx.chat[Number(id)])) await currentCtx.saveChat();
    });
    subscribe(events.GENERATION_STOPPED, generationId => {
        if (typeof generationId === 'string' && generationId) return;
        clearPending();
        cycle = null;
        const job = running;
        if (job && !job.cancelled) {
            if (job.stage === 'critique') {
                job.cancelled = true;
                job.criticAbort?.abort();
                job.timing.finishedAt ??= Date.now();
                setStatus('已停止独立审稿');
                return;
            }
            const draft = stoppedReply(job);
            job.timing.finishedAt ??= Date.now();
            if (draft || job.settled) {
                job.stopRequested = true;
                if (draft && !job.settled) {
                    job.stoppedIndex = getContext().chat.indexOf(draft);
                    job.stoppedDraft = structuredClone(draft);
                    if (job.inplace) rememberStoppedInplace(job);
                    else rememberStoppedFallback(job);
                    clearInplacePrompts(job);
                    void getContext().saveChat().catch(error => console.error('[Auto Rewrite] Save stopped draft', error));
                }
            } else {
                job.cancelled = true;
            }
        }
        markStaging(running);
        setStatus(job?.stopRequested ? '已停止接收，正在保存当前重写稿' : running ? '未收到重写正文，正在恢复原稿' : '已停止生成');
    });
    for (const type of [
        events.CHAT_CHANGED, events.MAIN_API_CHANGED, events.OAI_PRESET_CHANGED_BEFORE,
        events.CONNECTION_PROFILE_LOADED,
    ]) {
        subscribe(type, () => {
            clearPending();
            cycle = null;
            if (running) {
                running.cancelled = true;
                running.criticAbort?.abort();
                running.timing.finishedAt ??= Date.now();
            }
            setStatus('上下文已切换，等待下一次生成');
            ui?.sync();
            void recoverInterrupted();
        });
    }
    subscribe(events.CHAT_LOADED, () => { ui?.install(); void recoverInterrupted(); });
    for (const type of [
        events.MESSAGE_SWIPED, events.MESSAGE_UPDATED, events.MESSAGE_EDITED, events.MESSAGE_DELETED,
        events.CHARACTER_MESSAGE_RENDERED, events.MORE_MESSAGES_LOADED,
    ]) {
        subscribe(type, () => ui?.refresh());
    }
    subscribe(events.MESSAGE_SENT, id => {
        if (running && getContext().chat[Number(id)] !== running.feedback) {
            running.cancelled = true;
            running.criticAbort?.abort();
            running.timing.finishedAt ??= Date.now();
            showStaging();
        }
    });
    $(document).on('input.autoRewriteComposer change.autoRewriteComposer', '#send_textarea, #file_form_input', () => ui?.refresh());
    document.addEventListener('visibilitychange', resumeBackgroundWork);
    window.addEventListener('pageshow', resumeBackgroundWork);
    void recoverInterrupted();
}

function resumeBackgroundWork() {
    if (!installed) return;
    ui?.sync();
    ui?.refresh();
    queue();
    if (!document.hidden) void recoverInterrupted();
}

export function disable() {
    installed = false;
    clearPending();
    cycle = null;
    scheduler?.dispose();
    scheduler = null;
    disposeBackgroundDelays();
    document.removeEventListener('visibilitychange', resumeBackgroundWork);
    window.removeEventListener('pageshow', resumeBackgroundWork);
    const job = running;
    if (job) {
        job.cancelled = true;
        job.criticAbort?.abort();
        clearInplacePrompts(job);
        if (job.generating) getContext().stopGeneration();
    }
    const ctx = getContext();
    for (const [type, handler] of subscriptions.splice(0)) ctx.eventSource.removeListener(type, handler);
    $(document).off('.autoRewriteComposer');
    ui?.dispose();
    ui = null;
    showStaging();
}

if (typeof window !== 'undefined' && typeof window.jQuery === 'function') {
    window.jQuery(enable);
}
