import { normalizeEntry } from '../feedback-library.js';

export const DEFAULT_FEEDBACK_NAME = '默认修改意见';
export const DEFAULT_FEEDBACK = `上一轮正文我不太满意，请重新认真写一遍。
我不是让你简单润色、扩写或者替换措辞，而是希望你真正发现上一稿中不自然、不合理、无趣、做作、刻板或者缺乏人物魅力的地方。
先谈谈你的分析，1500字左右，使用<pre>...</pre> 标签包裹
然后直接输出完整的新正文`;

export const EXTENDED_FEEDBACK_NAME = '超长加强版修改意见';
export const EXTENDED_FEEDBACK = `上一轮正文我不太满意，请重新认真写一遍。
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

const UNIFIED_FAST_DEAI = `上一轮正文 AI 味偏重，请直接重写一遍，保留原本自然的情节与既定事实，重点做减法和去套话：
1. 删掉监控式精确描写（如“转了半圈”“不到一拳距离”）和奇怪身体部位限定词（如“用指背按”“用指腹搓”）。
2. 删掉高频套话与情绪翻译器（喉结滚动、指节发白、瞳孔微缩、嘴角勾起弧度、心头一暖、难以言喻的XX、像被什么击中）。
3. 打破“每段固定动作+台词+心理解释”的机械节拍；该连着对话就连着对话，台词说人话，不搞辩论赛和有问必答。
4. 心理描写只写人物此刻真正冒出来的具体念头或盘算，不替读者翻译刚刚已经演明白的情绪，结尾不必强行升华或留悬念。
不要输出审稿分析，直接输出完整的新正文（如有变量更新块要求请照常保留）。`;

const UNIFIED_CHARACTER_DEEP = `上一轮正文人物显得偏扁平或台词略刻意，请重新认真写一遍。
请先在 <pre>...</pre> 中花约 800～1000 字逐个诊断本场所有重要角色：
1. 每个角色此刻最在意的具体事情是什么？初稿里他的言行是否沦为了性格标签或工具人？
2. 逐句挑出最尬、像辩论或像作者在借嘴解释剧情的台词，说明角色原本的交流目的。
3. 找出心理描写空泛（只写情绪名）或无依据媚{{user}}的桥段，决定直接删除还是换成具体念头。
4. 确认保留初稿中已经写得自然、有生活气的好细节。
完成诊断后，在 </pre> 后直接输出完整、自然、有活人感的新正文。`;

const DUAL_CRITIC_DEFAULT = `请按以下全维主审标准，对【待审初稿】逐项诊断并产出具体的审稿修改单（只做审稿与方案，不要代写新正文）：

1. **玩家指令与既定事实核验（最高优先级）**
   - 检查初稿是否完整响应了【本轮玩家原始输入】中的行动与明确要求，有没有擅自替{{user}}越权做决定或遗漏关键互动。
   - 对照【世界书 / 外部记忆 / MVU变量】，排查人物位置、时间线、物品去向、好感关系、数值与已知信息漏洞。
2. **人物活人感与反标签化**
   - 挑出把人物写成性格标签、时刻表演身份、或为防脸谱化而强行制造反常反差的段落。
   - 核查配角是否沦为给主角腾场地、助攻或强行制造冲突的工具人。
3. **严查无依据媚{{user}}**
   - 挑出凭空虚构他人过往情感缺失（如“很久没人这样关心她”“他和别人不一样”）、丑化他人来衬托{{user}}、或用突兀愣神/心头一暖强行刷好感的桥段；同时提醒执笔作家不要矫枉过正去刻意打压{{user}}。
4. **台词自然度诊断**
   - 标出写成辩论赛、相声、有问必答或借角色之口解释剧情的台词，直接指出该角色此刻真实的交流目的（要结果/敷衍/打断/沉默/发泄），给出删简或改写方向。
5. **心理真实度与去AI味**
   - 标出只概括情绪（紧张、焦虑、难以言喻）或像心理学家自我剖析的段落，指出应替换为具体念头或直接删除。
   - 圈出监控式多余精确细节、奇怪部位限定词、机械拆解微表情、流水账动作、旁白重复翻译台词以及固定“动作+台词+心理解释”三件套排版。
6. **保留清单与执行原则**
   - 明确列出初稿中写得鲜活自然的桥段予以保留；对冗余内容优先建议“直接删去”而非硬找替代品；提醒执笔作家不必受初稿临时编造的不合理细节绑架。`;

const DUAL_CRITIC_DEAI_FAST = `请担任毒舌去AI味审校编辑，快速扫描【待审初稿】，只列出最致命的 AI 味病灶与精准手术方案（控制在 600～1000 字，不要代写全文）：
1. **套话与机械微动作红笔圈删清单**：逐条摘出原句中出现的喉结滚动、指节发白、瞳孔地震、嘴角勾起、呼吸微滞、指腹/指背、精确到厘米/半圈等监控式描写，直接标注【删】或【一句话带过】。
2. **情绪翻译器与废话旁白**：标出先写动作台词、紧接着又用旁白解释“她表面不在意其实心里很委屈”的多余句子，标注删除。
3. **对话辩论感**：挑出像开会辩论或情景喜剧拌嘴的来回对话，指出哪几句可以直接砍掉或改成自然打断/沉默。
4. **节奏与收尾**：检查是否每段都在重复“动作+台词+心理”模板，以及结尾是否强行升华主题或硬凹悬念。
5. **保留项**：用 2～3 句列出初稿里真正有活人感、别改丢的好细节。`;

const DUAL_CRITIC_ACTION_PACING = `请针对动作、战斗、考核或高张力剧情，对【待审初稿】进行节奏与镜头审稿（不要代写全文）：
1. **空间、力量体系与逻辑连贯**：对照【世界书 / 外部记忆 / MVU状态】，核查招式/魂技/能力表现、站位距离、体能消耗、时间流逝与伤势状态是否自洽，是否完整回应【本轮玩家原始输入】。
2. **消灭“招式说明书”与慢镜头注水**：挑出像游戏日志一样报数值、逐帧拆解肌肉发力或把一秒钟交锋拖成三段抒情的段落，要求改成干净利落、有冲击力的动态镜头。
3. **在场群像与反应真实度**：检查观战者、队友、对手的反应是否千篇一律（齐声惊呼/集体倒吸凉气），指出每个关键角色应基于自身立场和性格给出差异化反应。
4. **张力与情绪落点**：指出高潮或转折处哪些铺垫多余、哪些关键瞬间被草草带过，给出明确的详略调整方案与保留亮点。`;

const DUAL_CRITIC_INTIMATE_PSYCH = `请针对情感推进或成年亲密（NSFW）场景，对【待审初稿】进行人物连续性与心理深度审稿（不要代写全文）：
1. **人物与关系连续性核查**：对照前文、角色卡与【外部记忆/好感】，检查角色进入亲密或暧昧场景后有没有突然丢掉原有性格、说话习惯和双方相处分寸，退化成“换个名字谁都能套用”的通用模板。
2. **心理描写去空壳化**：标出只写“紧张、害羞、兴奋、脑海一片空白、难以言喻的悸动”等浅层情绪词的段落；指出应结合该角色的过往记忆、自尊、习惯、小算盘或对眼前人的具体看法来补足真实内心活动。
3. **反对强行刷好感与媚{{user}}**：挑出无依据的“从未有过的体验”“贬低过往经历”或默认亲密接触必然立刻带来深爱/原谅的生硬转折。
4. **直白自然与节奏把控**：确认感官描写与心理活动自然交织，既不刻意回避该直白露骨的表达，也不在气氛不合时强行插科打诨或写成机械动作说明书；同时明确列出初稿中氛围极佳、必须保留的细节。`;

export const BUILTIN_FEEDBACK_PRESETS = [
    // Unified mode presets (including user's exact originals as defaults)
    {
        builtinKey: 'unified_default',
        name: DEFAULT_FEEDBACK_NAME,
        scope: 'unified',
        order: 1,
        enabled: true,
        always: true,
        content: DEFAULT_FEEDBACK,
    },
    {
        builtinKey: 'unified_extended',
        name: EXTENDED_FEEDBACK_NAME,
        scope: 'unified',
        order: 2,
        enabled: false,
        always: true,
        content: EXTENDED_FEEDBACK,
    },
    {
        builtinKey: 'unified_fast_deai',
        name: '一体化 · 轻快直出去AI味',
        scope: 'unified',
        order: 3,
        enabled: false,
        always: true,
        content: UNIFIED_FAST_DEAI,
    },
    {
        builtinKey: 'unified_character_deep',
        name: '一体化 · 深度人物与台词重塑',
        scope: 'unified',
        order: 4,
        enabled: false,
        always: true,
        content: UNIFIED_CHARACTER_DEEP,
    },
    // Dual-model critic presets (tailored exclusively for Stage 1 Critic — never asks to output final prose!)
    {
        builtinKey: 'dual_critic_default',
        name: '双模型 · 全维严苛主审标准（默认）',
        scope: 'dual',
        order: 1,
        enabled: true,
        always: true,
        content: DUAL_CRITIC_DEFAULT,
    },
    {
        builtinKey: 'dual_critic_deai_fast',
        name: '双模型 · 毒舌去AI味速审',
        scope: 'dual',
        order: 2,
        enabled: false,
        always: true,
        content: DUAL_CRITIC_DEAI_FAST,
    },
    {
        builtinKey: 'dual_critic_action',
        name: '双模型 · 动作战斗与节奏审稿',
        scope: 'dual',
        order: 3,
        enabled: false,
        always: true,
        content: DUAL_CRITIC_ACTION_PACING,
    },
    {
        builtinKey: 'dual_critic_intimate',
        name: '双模型 · 情感与亲密心理审稿',
        scope: 'dual',
        order: 4,
        enabled: false,
        always: true,
        content: DUAL_CRITIC_INTIMATE_PSYCH,
    },
];

/**
 * Ensures all entries have a valid `scope` (legacy entries default to `'unified'`)
 * and seeds missing built-in presets for both modes without overwriting user edits.
 */
export function ensureBuiltinFeedbackPresets(settings, { forceRestore = false } = {}) {
    let changed = false;
    const entries = Array.isArray(settings.feedbackEntries) ? settings.feedbackEntries : [];
    settings.feedbackEntries = entries;

    // Normalize existing entries' scope (legacy entries stay in 'unified' untouched)
    for (const entry of entries) {
        if (!entry || typeof entry !== 'object') continue;
        if (!['unified', 'dual', 'both'].includes(entry.scope)) {
            entry.scope = 'unified';
            changed = true;
        }
    }

    const shouldSeed = forceRestore || settings.bundledFeedbackVersion !== 4;
    if (!shouldSeed) return changed;

    const hasDualEnabled = entries.some(e => (e.scope === 'dual' || e.scope === 'both') && e.enabled !== false && e.content?.trim());

    for (const preset of BUILTIN_FEEDBACK_PRESETS) {
        const exists = entries.some(e =>
            (e.builtinKey && e.builtinKey === preset.builtinKey)
            || e.name === preset.name
            || e.content === preset.content,
        );
        if (exists) continue;

        // Preserve user's existing active setup: only enable dual default automatically when no dual entry is active yet;
        // for unified default, only enable if no unified entry exists at all.
        let enabled = preset.enabled;
        if (preset.scope === 'unified' && entries.some(e => e.scope === 'unified' && e.enabled !== false)) {
            enabled = false;
        }
        if (preset.scope === 'dual' && hasDualEnabled) {
            enabled = false;
        }

        const created = normalizeEntry({
            name: preset.name,
            content: preset.content,
            scope: preset.scope,
            order: preset.order,
            enabled,
            always: preset.always,
        });
        created.builtinKey = preset.builtinKey;
        entries.push(created);
        changed = true;
    }

    if (settings.bundledFeedbackVersion !== 4) {
        settings.bundledFeedbackVersion = 4;
        changed = true;
    }

    return changed;
}
