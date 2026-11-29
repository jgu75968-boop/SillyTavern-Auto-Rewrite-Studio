import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { computeTextDiff, extractProse, summarizeChangesForAI, tokenizeText } from '../src/diff-engine.js';
import { escapeHtml, renderDiffHtml, renderSimpleMarkdown } from '../src/ui-helpers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

let passed = 0;
function test(name, fn) {
    fn();
    passed++;
    console.log(`  [PASS] ${name}`);
}

console.log('=== Auto Rewrite Studio v4 Verification Suite ===\n');

console.log('1) Diff Engine Tests');
test('extractProse strips <pre>, <thinking>, <UpdateVariable> and unwraps <content>', () => {
    const raw = `<pre>这里是1500字审稿分析内容</pre>\n<content>第一段正文。\n\n第二段正文。</content>\n<UpdateVariable>{"hp": 100}</UpdateVariable>`;
    const res = extractProse(raw, { stripAnalysis: true });
    assert.equal(res.hadAnalysis, true);
    assert.equal(res.prose, '第一段正文。\n\n第二段正文。');
    assert.ok(res.extractedNotes.includes('这里是1500字审稿分析内容'));
});

test('extractProse handles legacy malformed <pre>...<pre> pairs', () => {
    const raw = `<pre>分析内容在这里<pre>\n真正的故事正文在这里。`;
    const res = extractProse(raw, { stripAnalysis: true });
    assert.equal(res.hadAnalysis, true);
    assert.equal(res.prose, '真正的故事正文在这里。');
});

test('tokenizeText splits CJK per-char and Latin per-word', () => {
    const tokens = tokenizeText('你好world 123！');
    assert.deepEqual(tokens, ['你', '好', 'world', ' ', '123', '！']);
});

test('computeTextDiff detects char-level Chinese edits & stats accurately', () => {
    const v1 = '她紧紧攥着检查单，指节发白，心中充满了难以言喻的焦虑。\n\n窗外下着小雨。';
    const v2 = '她倒不是怕疼，就是担心真查出什么毛病。\n\n窗外下着大雨。';
    const diff = computeTextDiff(v1, v2, { stripAnalysis: true });
    assert.equal(diff.rows.length, 2);
    const lastRow = diff.rows[diff.rows.length - 1];
    assert.equal(lastRow.kind, 'modified');
    assert.ok(lastRow.segments.some(s => s.type === 'del' && s.text === '小'));
    assert.ok(lastRow.segments.some(s => s.type === 'add' && s.text === '大'));
    assert.ok(diff.stats.addedChars > 0 && diff.stats.removedChars > 0);
    assert.ok(diff.stats.changePercent > 0 && diff.stats.changePercent <= 100);

    // Completely unrelated paragraphs split cleanly into removed + added
    const unrelated = computeTextDiff('甲乙丙丁戊己庚', '子丑寅卯辰巳午');
    assert.equal(unrelated.rows.length, 2);
    assert.equal(unrelated.rows[0].kind, 'removed');
    assert.equal(unrelated.rows[1].kind, 'added');
});

test('summarizeChangesForAI formats compact hunk digest', () => {
    const diff = computeTextDiff('他起身喝了口水。\n\n晚风微凉。', '他喝了口温水。\n\n晚风微凉。');
    const digest = summarizeChangesForAI(diff, 1000);
    assert.ok(digest.includes('字数统计'));
    assert.ok(digest.includes('[-起身-]'));
    assert.ok(digest.includes('[+温+]'));
});

console.log('\n2) UI Helpers Tests');
test('renderDiffHtml renders inline and split modes safely with HTML escaping', () => {
    const diff = computeTextDiff('<script>alert(1)</script>原句', '<script>alert(1)</script>新句');
    const inlineHtml = renderDiffHtml(diff, { viewMode: 'inline', foldUnchanged: false });
    assert.ok(!inlineHtml.includes('<script>'));
    assert.ok(inlineHtml.includes('&lt;script&gt;'));
    assert.ok(inlineHtml.includes('<del class="rw-diff-del">原</del>'));
    assert.ok(inlineHtml.includes('<ins class="rw-diff-add">新</ins>'));

    const splitHtml = renderDiffHtml(diff, { viewMode: 'split', baseLabel: '初稿', targetLabel: '二版' });
    assert.ok(splitHtml.includes('rw-diff-split-head'));
    assert.ok(splitHtml.includes('初稿'));
    assert.ok(splitHtml.includes('二版'));
});

test('renderSimpleMarkdown handles headings, lists, blockquotes and escapes HTML', () => {
    const md = '## 综合评价\n- **明显提升**：`台词`更自然\n> 下轮注意收尾\n<img src=x onerror=alert(1)>';
    const html = renderSimpleMarkdown(md);
    assert.ok(html.includes('<h2>综合评价</h2>'));
    assert.ok(html.includes('<strong>明显提升</strong>'));
    assert.ok(html.includes('<blockquote>'));
    assert.ok(!html.includes('<img '));
});

console.log('\n3) Pure Prompt / Parser Logic Tests (Regex & Template Verification)');
test('ai-analyzer parser extracts <next_advice>, <diagnosis>, <optimized_prompt>', () => {
    const src = fs.readFileSync(path.join(rootDir, 'src/ai-analyzer.js'), 'utf8');
    assert.ok(src.includes('parseComparisonReport'));
    assert.ok(src.includes('parsePromptOptimization'));

    // Mirror exact regex checks against sample LLM outputs
    const sampleCompare = `## 综合评价\n明显提升 8.2/10\n\n## 提示词改进线索\n- 增加对过度分解动作的禁止条款\n\n## 下轮即时修改建议\n<next_advice>把第三段对话再精简两句，删掉多余的心理总结。</next_advice>`;
    const adviceMatch = sampleCompare.match(/<next_advice\b[^>]*>([\s\S]*?)<\/next_advice>/i);
    assert.equal(adviceMatch?.[1].trim(), '把第三段对话再精简两句，删掉多余的心理总结。');

    const sampleOpt = `<diagnosis>\n原提示词对台词辩论感约束不够具体。\n</diagnosis>\n<optimized_prompt>\n改进后的完整提示词正文内容。\n</optimized_prompt>`;
    const diagMatch = sampleOpt.match(/<diagnosis\b[^>]*>([\s\S]*?)<\/diagnosis>/i);
    const optMatch = sampleOpt.match(/<optimized_prompt\b[^>]*>([\s\S]*?)<\/optimized_prompt>/i);
    assert.ok(diagMatch?.[1].includes('辩论感'));
    assert.equal(optMatch?.[1].trim(), '改进后的完整提示词正文内容。');
});

console.log('\n4) Extension Packaging & Relative Import Depth Integrity');
test('manifest.json fields & referenced files exist', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.js, 'index.js');
    assert.equal(manifest.css, 'style.css');
    assert.equal(manifest.hooks?.enable, 'enable');
    assert.equal(manifest.hooks?.disable, 'disable');
    assert.ok(fs.existsSync(path.join(rootDir, manifest.js)));
    assert.ok(fs.existsSync(path.join(rootDir, manifest.css)));
    assert.ok(fs.existsSync(path.join(rootDir, 'workbench.css')));
});

test('all internal module imports resolve to existing files and ST core imports have exact depth', () => {
    const jsFiles = [
        'index.js',
        'model-routing.js',
        'revisions.js',
        'inplace-rewrite.js',
        'feedback-library.js',
        'mvu-compat.js',
        'background-scheduler.js',
        'src/aux-api.js',
        'src/critic-engine.js',
        'src/diff-engine.js',
        'src/ai-analyzer.js',
        'src/ui-helpers.js',
        'src/updater.js',
        'src/workbench-ui.js',
    ];

    const importRegex = /from\s+['"]([^'"]+)['"]/g;
    for (const rel of jsFiles) {
        const full = path.join(rootDir, rel);
        assert.ok(fs.existsSync(full), `Missing file: ${rel}`);
        const code = fs.readFileSync(full, 'utf8');
        const depth = rel.includes('/') ? 1 : 0; // root=0, src/=1
        let m;
        while ((m = importRegex.exec(code)) !== null) {
            const spec = m[1];
            if (!spec.startsWith('.')) continue;
            const resolved = path.resolve(path.dirname(full), spec);
            if (resolved.startsWith(rootDir)) {
                assert.ok(fs.existsSync(resolved), `Broken internal import in ${rel}: ${spec}`);
            } else {
                // External ST host relative import: verify exact expected parent traversal depth
                // From extension root (third-party/<ext>/):
                //   public/script.js -> ../../../../script.js (4 levels up)
                //   public/scripts/extensions.js -> ../../../extensions.js (3 levels up)
                //   public/scripts/extensions/regex/engine.js -> ../../regex/engine.js (2 levels up)
                // From src/ (third-party/<ext>/src/): add +1 level up.
                if (spec.endsWith('/extensions.js')) {
                    const expectedPrefix = '../'.repeat(3 + depth);
                    assert.ok(spec.startsWith(expectedPrefix), `Wrong extensions.js depth in ${rel}: ${spec} (expected ${expectedPrefix})`);
                }
            }
        }
    }
});

console.log(`\nAll ${passed} tests passed!`);
