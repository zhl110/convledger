#!/usr/bin/env node
// Invariants that must hold for ANY session, plus the numbers the calibration
// session is known to contain. Run: node test/selftest.mjs [other-session.jsonl]
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync, spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build, RULE_AUTHOR } from '../src/build.mjs';
import { buildTrees, pickStray, pickKeep } from '../src/host-doctor.mjs';
import { readLlm, writeLlm, clearLlm, maskKey, pickModel, pickCheapModel, classifyModel, modelPolicy, bridgeDataDir, describeNetError, saveKeyEntry, listSavedKeys, useSavedKey, removeSavedKey, ensureActiveSaved, isOmniRoute, isMagpie, isLoopbackURL, timeoutFor, chatModelIds, modelCatalog, setModel, updateKeyEntry, setModelPolicy, refreshModelCatalog, savedKeyConfig, testLlm, chat, connectionCandidates, probeEndpoints, KNOWN_ENDPOINTS } from '../src/llm.mjs';
import { indexWindowed, rawRecords, SLICE_BYTES } from '../src/window.mjs';
import { resolveSegments, checkAnchor, anchorChecker, renderBody, writeStore, searchLedger, syncArchive, effectiveSource, archiveState, archiveAudit, loadLedger, freezeSource, verifyFrozen } from '../src/store.mjs';
import { readView, wlen, TOOLISH, NOSAY, stepsOf } from '../src/view.mjs';
import { serveMap } from '../src/map.mjs';
import { libraryOf, libraryCacheStats, findSession, LIVE_MIN } from '../src/library.mjs';
import { resolveCurrent, cwdFromHead, normCwd, resolveWriteTarget } from '../src/current.mjs';
import { associateTools, mergePending, readPending, writePending, isMaintenanceCall, prepareBatch, verifyPrepared, materialUnits } from '../src/sync.mjs';
import { createState, validateState, validateTask, effectiveStatus, counts, dependencyCycle, applyBatch, projectView, transitionCandidate } from '../src/progress.mjs';
import { commitBatch, readState, stateFile, writeState, projectBriefLine } from '../src/state-io.mjs';
import { ADAPTERS, adapterForSource, detectAdapter, listSessions, project, sourceRoots, normalizeRecords } from '../src/project.mjs';
import { CARD_TOKEN_CAP, INDEX_FIXED_TOK, INDEX_TOKENS_PER_SEGMENT, ROUTE_SHARE_CAP, CLAIM_SENTENCE_CAP, CLAIM_RESULT_CITABLE_CAP, CLAIM_TOPIC_MAX, CLAIM_TAKEAWAY_MAX, CLAIM_MARK_W, BLOCK_GIST_W, TOPIC_NAME_MAX, MAX_TOPICS_PER_SEGMENT, MIN_SEGMENTS_PER_TOPIC, NOTE_TITLE_MAX, NOTE_BODY_MAX, REQUEST_TEXT_MAX, SUMMARY_SHORT_W, SUMMARY_TITLE_MAX, SUMMARY_NEED_MAX, SUMMARY_LESSON_MAX, SUMMARY_TASK_TITLE_MAX, SUMMARY_SOFT_MULTIPLIER, MEMORY_DIGEST_TOKENS, MEMORY_DIGEST_FIXED, MEMORY_DIGEST_PER_SESSION, MEMORY_READ_FIXED, MEMORY_READ_PER_ENTRY } from '../src/cost.mjs';
import { validateSummary, validateTaskTitle, readSummaries, writeSummaries, blockHash } from '../src/summaries.mjs';
import { lessonsOf } from '../src/lessons.mjs';
import { profileDue, markProfilePrompt } from '../src/profile-auto.mjs';
import { bookkeeperTargets, bookkeeperFingerprint, bookkeeperBrief, BOOKKEEPER_MAX_TARGETS } from '../src/bookkeeper.mjs';
import { bookkeeperDispatch, bookkeeperHosts, bookkeeperFollowup, enqueueBookkeeperTask, takeBookkeeperTask, markBookkeeperRunning, finishBookkeeperRound, queueFile, readBookkeeperState, writeBookkeeperState as setBkState, readBookkeeperWorker, writeBookkeeperWorker, clearBookkeeperWorker } from '../src/bookkeeper-dispatch.mjs';
import { FEATURES, buildFeatures } from '../src/features.mjs';
import { guardsFile, putGuards, readGuards, readUserGuards, readAllGuards, matchGuards, promoteGuard, makePermanent, feedbackGuard, guardPrompt, recordHit, retireAnyGuard, readGuardSummary, userGuardsFile } from '../src/guards.mjs';
import { detectToolError, recordMistake, readMistakes, readAllMistakes, readSummary, readSummaryResult, setMistakeStatus, feedbackMistake, rootFixMistake, mistakesFile, summaryFile as mistakesSummaryFile, scanTranscriptErrors, scanTranscriptUserCorrections } from '../src/mistakes.mjs';
import { runAuto, isSyncCommitted, batchCommitted } from '../src/closeout-auto.mjs';
import { noticeFor, sourceStamp, readDeploy, writeDeploy, deployFile, upgradeLines, recordedHubPid } from '../src/upgrade.mjs';
import { writeAppSnapshot } from '../src/refresh.mjs';
import { createRequestLog } from '../src/request-log.mjs';
import { installGitHook, removeGitHook, hookState, hookFile } from '../hooks/git-post-merge.mjs';
import { sentencesOf, materials, validateClaim, factTokens, MOVES } from '../src/claims.mjs';
import { appendNote, appendRequest, readNotes, readRequests, closeRequest, validateNote } from '../src/notes.mjs';
import { deriveBranches, validateLabel, readTopics, writeTopics, publishedTopics, BRANCH_STATES } from '../src/topics.mjs';
import { readPhases, writePhases, validatePhases, phaseHash, phaseSegs, applyPhases } from '../src/phases.mjs';
import { readChapters, writeChapters, validateChapters } from '../src/chapters.mjs';
import { scanDocs, resolveRef } from '../src/docs.mjs';
import { briefText, briefScenes, phaseDetailText, chapterDetailText, handoffText } from '../src/brief.mjs';
import { tok, readJsonl, sha, blocksOf } from '../src/lib.mjs';
import { renderCard } from '../src/cards.mjs';
import { projectsOf, projectKey } from '../src/projects.mjs';
import { projectLive } from '../src/project-live.mjs';
import { exportPaths, exportRoot, legacyExportPaths, migrateLegacyExports, writeProjectExports, globalIndexFile, checkExports } from '../src/export.mjs';
import { validateMemoryEntry, putProjectMemories, readProjectMemories, projectMemoryDir, memoryContext, applyFreshness, memoryRead, digestMaterials, validateUserEntry, putUserMemories, readUserMemories, userMemoryDir, promoteEntry, unpromoteEntry, userContext, digestUserMaterials, publishCandidates, pickOutbox, forgetUserEntry } from '../src/memories.mjs';
import { renderSkill, skillTargets } from '../skill/install.mjs';
import { hostRows, shortcutPs, removePs, buildRecent, isPortFree, findOpenPort } from '../src/setup.mjs';
import { findExe } from '../src/discover.mjs';
import { outstandingFor } from '../src/outstanding.mjs';
import { matchHostProcesses, liveAgentSnapshot, bookkeeperView } from '../src/status.mjs';
import { connectionState, isOff } from '../src/connection.mjs';
import { readPrefs, writePrefs, writeSessionPrefs, resolvePrefs, enforceSingleBookkeeper, HOST_DEFAULTS, AUTO_BUILD_MODES, FOREGROUND_MODES, FOREGROUND_LABELS } from '../src/prefs.mjs';
import { pickSummaryBatch } from '../src/summary-batch.mjs';
import { resolveProject, buildProjectPointer, buildProjectContext, validateProjectContext, estimateContextTokens, estimateConservativeContextTokens, POINTER_TOKEN_BUDGET, FULL_TOKEN_BUDGET, COVERAGE_STATES, writeProjectContextCache, readProjectContextCache, readProjectSource, projectContextCacheFile } from '../src/project-context.mjs';
import { projectPageHtml } from '../src/project-page.mjs';
import { projectExperience, projectProfile } from '../src/insights.mjs';
import { FRESHNESS_STATES, freshness, cacheIdentity, contentSignature } from '../src/freshness.mjs';
import { collabBrief, MEMORIES_SCHEMA } from '../src/memories.mjs';
import { memoryDue } from '../src/profile-auto.mjs';
import { CHANNELS, STATUS, DEFAULT_CAPS, BAD_TOOLS, dispatchFor, loadCaps, capsWarnings, capBlockReason, capsTable } from '../src/host-caps.mjs';
import { MEMORY_PROJECT_SESSION_DUE } from '../src/cost.mjs';
import { hostTitleFor } from '../src/host-titles.mjs';
import { addInternal, readInternal, setWorker, getWorker } from '../src/internal.mjs';
import { syncCodexProjections } from '../src/codex.mjs';
import { usageReport } from '../src/usage.mjs';
import { recordLlmCall, readLlmStatus, readLlmOutage, liveStatus, closeoutLocks, lastCloseout } from '../src/llm-status.mjs';

// 测试环境不派生常驻 hub：曾有一个 setup 首跑用例在真端口 8765 起 hub、指向测试库，泄漏后 App 看板
// 显示空数据。设这个环境变量后 ensureHub 只报「跳过」、不 spawn，结构性杜绝再次发生。
process.env.CONVLEDGER_NO_RESIDENT_HUB = '1';
// 测试绝不扫真机 Codex：把源指到不存在的目录、投影指到临时目录（否则真 rollout 会漏进测试清单）。
process.env.CONVLEDGER_CODEX_SRC = `${os.tmpdir()}/convledger-nocodex-${process.pid}`;
process.env.CONVLEDGER_CODEX_OUT = `${os.tmpdir()}/convledger-codexout-${process.pid}`;

/** 校准夹具：优先 --session 参数，其次 CONVLEDGER_SELFTEST_SESSION，再找本机 Windows 的老路径，
 *  最后在 ~/.qoder/projects 里挑最新一段。换机器/换系统时不用改源码，只给路径。 */
export const CALIBRATION = (() => {
  const env = process.env.CONVLEDGER_SELFTEST_SESSION;
  if (env && fs.existsSync(env)) return env.replace(/\\/g, '/');
  const win = '~/.qoder/projects/<workspace>/demo0001.jsonl';
  if (fs.existsSync(win)) return win;
  const root = path.join(os.homedir(), '.qoder', 'projects');
  try {
    const found = [];
    for (const d of fs.readdirSync(root)) {
      const dir = path.join(root, d);
      if (!fs.statSync(dir).isDirectory()) continue;
      for (const f of fs.readdirSync(dir)) if (f.endsWith('.jsonl')) found.push(path.join(dir, f));
    }
    found.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    if (found.length) return found[0].replace(/\\/g, '/');
  } catch { /* 没装 Qoder 就落到下面那条断言 */ }
  return win;
})();
const FILE = process.argv[2] ? process.argv[2].replace(/\\/g, '/') : CALIBRATION;
const isCalibration = FILE === CALIBRATION;
assert.ok(fs.existsSync(FILE), `session not found: ${FILE}\n换机器时给一个本机会话：node test/selftest.mjs <session.jsonl>，或设 CONVLEDGER_SELFTEST_SESSION。`);

const built = build(FILE);
const { ledger, facts, segments } = { ...built, segments: built.ledger.segments };

// 实跑 CLI 的测试都 spawn `src/cli.mjs`，工作目录得是 tool/。
const tools = new URL('..', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/\\/g, '/').replace(/\/$/, '');

// 每次运行一个自己的测试根：夹具、store、导出全落在 out/test-runs/<run-id>/，
// 不写真实 out/store、真实 convledger-export，也不和另一个并行运行共用目录。
// 子进程一律给 64MB 缓冲：Node 默认 1MB，而 sessions --all / projects --json 在几千本账的
// 机器上轻松超 1MB，spawnSync 会以 ENOBUFS 失败、或把 stdout 截成半个 JSON（真机踩过）。
const BIG_BUF = 64 * 1024 * 1024;
const RUN = `${tools}/out/test-runs/${process.pid}-${Date.now().toString(36)}`;
const fixture = (name) => {
  const dir = `${RUN}/${name}`;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

/** wscript 真编译一次 VBS：把启动行换成立即退出，测试不留启动副作用。 */
function cscriptCompiles(src) {
  if (process.platform !== 'win32') return true;   // 非 Windows 没有 wscript，跳过编译证据
  const tmp = path.join(os.tmpdir(), `convledger-vbs-${process.pid}-${Date.now()}.vbs`);
  try {
    const body = src.replace(/^rc = sh\.Run\(.*$/m, 'rc = 0\nWScript.Quit 0');
    if (body === src) return false;                 // 替换没命中就等于会真的拉起 App，不给过
    fs.writeFileSync(tmp, body, 'ascii');
    return spawnSync('cscript', ['//nologo', tmp], { encoding: 'utf8', timeout: 20000 }).status === 0;
  } catch { return false; }
  finally { try { fs.unlinkSync(tmp); } catch { /* ignore */ } }
}

/** 合成一段够长的会话当夹具：**不绑本机任何真实对话**。
 *  以前「块综述层/阶段层/章层」直接拿默认机器上的那段会话做样本，断言写死了它的特征
 *  （某块有 ≥16 字中文原话、主线 ≥60 步）。换台机器/换段会话就整片变红，红得没有信息量。
 *  这里每个 ask 产生一步（真人提问 + 工具调用 + 回复），原话是 17 个汉字，够反截段闸门用。 */
/** 合成会话的行生成器：与 qoderFixtureLines 同形，但提问是一句**连续 20 多个汉字**的话，
 *  这样「原话截段」这类闸门永远有真材料可试，不看机器上那段会话恰好写了什么。 */
function synthLines(sid, asks, cwd = 'D:/synth-proj') {
  const rec = (n, o) => ({ uuid: `s-${n}`, timestamp: new Date(Date.parse('2026-11-05T02:00:00Z') + n * 45000).toISOString(), cwd, sessionId: sid, ...o });
  const rows = [rec(0, { type: 'workspace-directories', directories: [cwd] }), rec(1, { type: 'runtime-config', model: 'dfmodel' })];
  let n = 2;
  for (let i = 0; i < asks; i++) {
    const text = `第${i + 1}件：请把这一段的说明写清楚并且顺手补一条能跑起来的测试用例`;
    rows.push(rec(n++, { type: 'user', userType: 'external', origin: { kind: 'human' }, promptId: `q${i}`, humanInput: { text, mode: 'prompt' }, message: { role: 'user', content: [{ type: 'text', text }] } }));
    rows.push(rec(n++, { type: 'assistant', model: 'dfmodel', message: { role: 'assistant', content: [{ type: 'tool_use', id: `d${i}`, name: 'Edit', input: { file_path: `${cwd}/src/part${i}.mjs`, new_string: 'y'.repeat(700) } }] } }));
    rows.push(rec(n++, { type: 'user', origin: { kind: 'tool-result' }, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `d${i}`, content: `已写入 ${cwd}/src/part${i}.mjs`, is_error: false }] } }));
    rows.push(rec(n++, { type: 'assistant', model: 'dfmodel', message: { role: 'assistant', content: [{ type: 'text', text: `第 ${i + 1} 件做完：说明与测试都补上了。` }] } }));
  }
  return rows.map((r) => JSON.stringify(r)).join('\n') + '\n';
}

function synthStore({ asks = 80, cwd = 'D:/synth-proj', sid = 'synth00000000001' } = {}) {
  const base = fixture(`synth-${sid}`);
  const file = `${base}/${sid}.jsonl`;
  fs.writeFileSync(file, synthLines(sid, asks, cwd), 'utf8');
  const b = build(file, { storeRoot: base });
  return { built: b, ledger: b.ledger, segments: b.ledger.segments, file, base, sid };
}

/** 合成一份带「第 17 轮六路扇出 + 一次压缩边界」的 Qoder 形状夹具。
 *  以前这三条测试钉的是本机某段历史会话的手工核对表；那段会话会继续长、
 *  在别的机器上也不存在，只能常年跳过。这里把要验的**结构**自己造出来：
 *  轮次、扇出、边界行号与 runner 上报的数字都由本夹具给定，不再看活会话的内容。 */
function calibrationFixture() {
  const base = fixture('calibration');
  const sid = 'calfixture00000001';
  const file = `${base}/${sid}.jsonl`;
  const cwd = 'D:/calib-proj';
  const rows = [];
  const push = (o) => rows.push(JSON.stringify({
    uuid: `cal-${rows.length + 1}`,
    timestamp: new Date(Date.parse('2026-11-01T00:00:00Z') + rows.length * 60000).toISOString(),
    cwd, sessionId: sid, ...o,
  }));
  push({ type: 'workspace-directories', directories: [cwd] });
  push({ type: 'runtime-config', model: 'calibration-model' });
  for (let turn = 1; turn <= 20; turn++) {
    if (turn === 5) {
      push({ type: 'system', subtype: 'compact_boundary', compactMetadata: {
        trigger: 'auto', preTokens: 12000, postTokens: 3000, messagesSummarized: 239, durationMs: 4321,
      } });
    }
    const text = `第 ${turn} 轮：请检查夹具里的第 ${turn} 个模块并把结论写清楚`;
    push({ type: 'user', origin: { kind: 'human' }, humanInput: { text }, message: { role: 'user', content: [{ type: 'text', text }] } });
    const content = [{ type: 'text', text: `第 ${turn} 轮做完：夹具里的检查已经有结论。` }];
    if (turn === 17) {
      for (let k = 0; k < 6; k++) {
        content.push({ type: 'tool_use', id: `agent-${k}`, name: 'Agent',
          input: { description: `研究子任务 ${k + 1}`, prompt: `研究夹具的第 ${k + 1} 个问题并汇报`.repeat(30) } });
      }
    } else {
      content.push({ type: 'tool_use', id: `bash-${turn}`, name: 'Bash',
        input: { command: `echo turn-${turn} ${'y'.repeat(1200)}` } });
    }
    push({ type: 'assistant', model: 'calibration-model', message: { role: 'assistant', content } });
  }
  fs.writeFileSync(file, rows.join('\n') + '\n');
  const b = build(file, { storeRoot: base });
  return { built: b, ledger: b.ledger, facts: b.facts, segments: b.ledger.segments, file, base, sid };
}

/** 在 ground 里逐字不存在的一个文件名：测试自己的夹具若恰好跨过一次本会话，
 *  「编造的文件名」就可能真的出现过（本文件本身就在会话正文里），闸门反而验不出来。 */
function absentFixtureFile(ground) {
  for (let k = 0; k < 64; k++) {
    const f = `no_such_file_${k}_xyz.mjs`;
    if (!ground.includes(f)) return f;
  }
  throw new Error('64 个候选文件名都出现在 ground 里——换一个命名前缀');
}

/** 只读源文件头若干字节、取完整行（丢掉可能被截断的末行）：夹具源不必把整份 272MB 拉进来。 */
const headLines = (file, bytes) => {
  const fd = fs.openSync(file, 'r');
  try {
    const b = Buffer.alloc(bytes);
    const n = fs.readSync(fd, b, 0, bytes, 0);
    const lines = b.toString('utf8', 0, n).split('\n').filter(Boolean);
    return lines.slice(0, -1);
  } finally { fs.closeSync(fd); }
};

test('projection recognises the runner and keeps provenance', () => {
  assert.ok([...ADAPTERS.map((a) => a.id), 'unknown'].includes(ledger.runner), `runner=${ledger.runner}`);
  assert.ok(facts.turns.total > 0 && facts.turns.human > 0);
  assert.ok(facts.turns.zeroContentRate < 0.6, 'too many empty turns — the filter is wrong');
});

test('segments tile the turn line without gaps or overlaps', () => {
  let prev = 0;
  for (const s of segments) {
    assert.ok(s.turnFrom > prev, `${s.id} overlaps or reuses turns (${s.turnFrom} <= ${prev})`);
    assert.ok(s.turnTo >= s.turnFrom, `${s.id} inverted`);
    assert.equal(s.turnTo - s.turnFrom + 1, s.hostTurns, `${s.id} span/turn count mismatch`);
    prev = s.turnTo;
  }
  assert.equal(prev, facts.turns.total, 'last segment must reach the final turn');
});

test('every anchor still resolves to the bytes it was built from', () => {
  // 批量校验：源只读一次；逐段 checkAnchor 会把 230MB 读上 700 遍
  const verify = anchorChecker(ledger);
  for (const s of segments) assert.ok(verify(s).ok, `anchor broken for ${s.id}`);
});

test('route layer stays a routing layer', () => {
  // The index is O(segments) and the calibration session keeps growing while its
  // own ledger is being measured, so the bound is a rate, never a snapshot total.
  const cap = INDEX_FIXED_TOK + INDEX_TOKENS_PER_SEGMENT * segments.length;
  assert.ok(built.indexTokens <= cap, `index costs ${built.indexTokens}t for ${segments.length} 段 — cap ${cap}t (${INDEX_FIXED_TOK} fixed + ${INDEX_TOKENS_PER_SEGMENT}/段)`);
  for (const [id, card] of Object.entries(built.cards)) {
    assert.ok(tok(card) <= CARD_TOKEN_CAP, `${id} card costs ${tok(card)} tokens — cards route, they do not store`);
    assert.match(card, new RegExp(`body ${id}`), `${id} card has no anchor command`);
    assert.ok(!card.includes('\n\n\n'));
  }
  const last = [...facts.boundaries].pop();
  if (last?.preTokens) {
    // The denominator is the session the route layer replaces, not one compaction
    // window. The two prices are fixed (40t/segment here, CARD_TOKEN_CAP per card),
    // so against a fixed ~167k window the index alone must pass 5% at ~200 segments —
    // the growth-rate invariant above and a per-window share cannot both hold.
    const share = (built.indexTokens + built.cardTokens) / facts.wholeFile.contentTokens;
    assert.ok(share <= ROUTE_SHARE_CAP, `route layer is ${(share * 100).toFixed(1)}% of the session it replaces — above the ${ROUTE_SHARE_CAP * 100}% budget`);
  }
});

test('a card stays a route even when the names it cites are long', () => {
  // Fixed sample for the S272 red: four 130-char hash filenames under 看过 pushed a
  // real card to 304t. The cap is a price, so the entry needs a width — counting
  // items alone is not a budget.
  const long = (c) => `result-index/${c.repeat(60)}-${c.repeat(47)}.js`;
  const seg = {
    id: 'S99', anchor: 'L1-9', kind: 'mainline', turnFrom: 1, turnTo: 9, toolCalls: 36,
    tokens: { dialogue: 686, toolRoundTrip: 20311 }, tsFrom: '2026-01-01T01:58:00.000Z', tsTo: '2026-01-01T02:01:00.000Z',
    starts: ['open-on-human'], head: '读了几个结果文件后改页面', tools: { Read: 12, Grep: 4 }, envProbe: false,
    artifacts: [long('a')], filesWritten: [], codeRefs: [], errors: [], branches: [], humans: [],
    filesRead: [long('b'), long('c'), long('d'), long('e'), long('f'), long('0')], filesSeen: [],
    contentHash: 'abcdef123456',
  };
  const card = renderCard(seg, { moves: 'insight', basis: 'reconstructed', text: '这一段的落点' }, 'testsession');
  assert.ok(tok(card) <= CARD_TOKEN_CAP, `a card citing long hash names costs ${tok(card)}t — the entry needs a width, not just a count`);
  assert.match(card, /body S99/, 'the price cut must not take the anchor with it');
});

test('citable sentences are the segment\'s own prose, stably numbered', () => {
  const source = fs.readFileSync(ledger.sourceFile, 'utf8').split('\n');
  const escaped = new Map(); // line -> the record re-serialised, so a cite must be findable in it
  let compactSeen = 0;
  for (const s of segments) {
    const { sentences, dropped, chars, resultChars } = sentencesOf(ledger, s);
    assert.deepEqual(sentencesOf(ledger, s).sentences, sentences, `${s.id} citable prose is not deterministic`);
    for (const [k, x] of sentences.entries()) {
      assert.equal(x.i, k + 1, `${s.id} numbering has a gap at ${x.i}`);
      assert.ok(x.line >= s.lineFrom && x.line <= s.lineTo, `${s.id} #${x.i} cites line ${x.line} outside ${s.anchor}`);
      if (!escaped.has(x.rline ?? x.line)) escaped.set(x.rline ?? x.line, JSON.stringify(JSON.parse(source[(x.rline ?? x.line) - 1])));
      // a human ask has the runner's injected blocks cut out of it, so only the
      // unstripped speakers can be checked against the raw bytes
      if (x.who !== 'user') assert.ok(escaped.get(x.rline ?? x.line).includes(JSON.stringify(x.text.replace(/…$/, '')).slice(1, -1)), `${s.id} #${x.i} is not in the source line it cites`);
      else assert.ok(x.text.length > 0, `${s.id} #${x.i} is an empty sentence`);
      if (x.who === 'result') {
        assert.ok(x.call, `${s.id} #${x.i} cites a result without saying which call produced it`);
        assert.ok(x.line <= s.lineTo && (x.rline ?? x.line) <= s.lineTo, `${s.id} #${x.i} cites a receipt outside the anchor ${s.anchor}`);
      }
      compactSeen += x.who === 'compact' ? 1 : 0;
    }
    assert.ok(chars <= CLAIM_SENTENCE_CAP, `${s.id} citable prose is ${chars} chars — over the ${CLAIM_SENTENCE_CAP} budget`);
    assert.ok(resultChars <= CLAIM_RESULT_CITABLE_CAP, `${s.id} citable result lines are ${resultChars} chars — over the ${CLAIM_RESULT_CITABLE_CAP} budget`);
    // prose and result dumps are charged separately, precisely so that a segment
    // which read 30K chars of report still gets its own conclusions cited
    if (s.toolCalls > 10 && (s.turns ?? []).some((t) => t.assistantText?.trim())) {
      assert.ok(sentences.some((x) => x.who === 'assistant'), `${s.id} 有正文结论却没进可引用池——回执把预算吃光了`);
    }
    if (!dropped && sentences.length) assert.ok(chars <= CLAIM_SENTENCE_CAP, `${s.id} dropped nothing but overflowed the budget`);
  }
  if (facts.boundaries.length) assert.ok(compactSeen > 0, 'a compact summary is citable prose — the numbering must survive the boundary');
  // the code-level facts a card has to route by enter through tool results, so
  // those lines must be citable too (clipped, address-bearing ones only)
  const resultCitables = segments.reduce((a, s) => a + sentencesOf(ledger, s).sentences.filter((x) => x.who === 'result').length, 0);
  if (facts.toolCalls.total > 50) assert.ok(resultCitables > 0, '工具回执里的地址行必须可引用——代码级事实就是这么进来的');
});

test('a verified claim is one copied out of the segment, and the three ways of faking it are refused', () => {
  // Author a claim from the ground itself: a real sentence of a real segment, with
  // one of its own fact tokens as the handle. If THAT does not pass, the checks are
  // unsatisfiable; then break it three ways and require each specific error to fire.
  let built = null;
  for (const s of segments) {
    const m = materials(ledger, s);
    for (const x of m.sentences) {
      if (x.who !== 'assistant' || tok(x.text) > CLAIM_TAKEAWAY_MAX) continue;
      const topic = factTokens(x.text).find((f) => f.length <= 8 && tok(f) <= CLAIM_TOPIC_MAX - 2);
      if (topic) { built = { s, m, x, topic }; break; }
    }
    if (built) break;
  }
  assert.ok(built, 'no segment has citable assistant prose carrying a fact — the claim layer would have nothing to prove');
  const { s, m, x, topic } = built;
  const claim = { move: 'insight', topic, takeaway: x.text, evidence: [x.i] };
  const good = validateClaim(claim, m);
  assert.ok(good.ok, `${s.id} a claim copied from its own sentence must pass: ${good.errors.join(' | ')}`);
  assert.equal(good.revision, false, `${s.id} first claim of a segment is not a revision`);
  assert.ok(validateClaim(claim, { ...m, prev: { takeaway: x.text } }).revision, 'restating the previous claim must be marked revision, not counted as new');
  for (const [label, bad, re] of [
    ['unresolvable evidence', { ...claim, evidence: [m.sentences.length + 400] }, /解不到本段句子/],
    ['invented file', { ...claim, takeaway: `见 ${absentFixtureFile(m.ground)} 里的 42.71%` }, /编造嫌疑/],
    ['handle off the claim', { ...claim, topic: '一个 takeaway 里没有的把手' }, /没有逐字出现/],
    ['no citation at all', { ...claim, evidence: [] }, /没有引用就不算有据/],
    ['move off the enum', { ...claim, move: 'conclusion' }, /move 不是六类之一/],
  ]) {
    const r = validateClaim(bad, m);
    assert.ok(!r.ok, `${s.id} ${label} passed the checks`);
    assert.ok(r.errors.some((e) => re.test(e)), `${s.id} ${label} refused for the wrong reason: ${r.errors.join(' | ')}`);
  }
});

test('a verified claim on disk is still provable, and the surfaces say so', () => {
  // The store may hold a model-authored layer; this is the gate that keeps it honest:
  // basis=verified is not a stamp anyone can claim, it has to re-derive right now.
  const root = new URL('../out/store', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/\\/g, '/');
  const dir = `${root}/${ledger.sessionId}`;
  const file = `${dir}/claims.json`;
  if (!fs.existsSync(file)) return; // this session is not indexed here — nothing to re-prove
  const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
  const verified = Object.entries(stored).filter(([, c]) => c?.basis === 'verified');
  for (const [id, c] of verified) {
    const seg = segments.find((s) => s.id === id);
    assert.ok(seg, `${id} 的已证增量指向一个已经不在账本里的段`);
    assert.notEqual(c.author, RULE_AUTHOR, `${id} 标了 verified 但作者是规则层——basis 只能由判据给`);
    assert.equal(c.segmentHash, checkAnchor(ledger, seg).now, `${id} 锚点变了却还留着 verified：重建必须丢弃它`);
    const r = validateClaim({ move: c.moves, topic: c.topic, takeaway: c.text, evidence: c.evidence }, materials(ledger, seg, null));
    assert.ok(r.ok, `${id} 的已证增量现在证不出来: ${r.errors.join(' | ')}`);
    const card = fs.readFileSync(`${dir}/segments/${id}.md`, 'utf8');
    assert.match(card, new RegExp(`增量\\(${c.moves}/verified\\)`), `${id} 的卡没把 basis 翻成 verified`);
    assert.ok(card.includes(c.text.slice(0, 40)), `${id} 的卡上找不到这条已证增量`);
  }
  // 这里只核「标了 verified 的都必须当场重证得出来」。至于这段会话该不该有已证增量，
  // 是校准会话自己的事——写成硬断言后，换段会话就整片变红，红得没有信息量。
});

test('claims 导出成可重放批次：--export 的输出喂回 claim --json - 能原样重建', () => {
  // claims.json 是模型写的，rm -rf tool/out 后从源重建不回来——导出是唯一的重建出口
  //（NOTES 遗留产品决定 2026-12-05 收口）。夹具账本上走完整闭环：写入 → 导出 → 删 → 重放。
  const sid = 'cccc1111-2222-3333-4444-555566667777';
  const base = fixture('claim-export');
  fs.mkdirSync(`${base}/src`, { recursive: true });
  const src = `${base}/src/claim-export-0001.jsonl`;
  // 自定义夹具而非 qoderFixtureLines：请求文本里要带一个可提取的事实 token
  //（mod1.mjs 走 FACT_PATTERNS 的路径模式），闸门的事实校验才有抓手
  const rec = (n, o) => ({ uuid: `u-${n}`, timestamp: new Date(Date.parse('2026-11-03T01:00:00Z') + n * 60000).toISOString(), cwd: 'D:/claim-export-proj', sessionId: sid, ...o });
  const srcRows = [rec(0, { type: 'workspace-directories', directories: ['D:/claim-export-proj'] }), rec(1, { type: 'runtime-config', model: 'dfmodel' })];
  let n = 2;
  for (let i = 0; i < 4; i++) {
    const text = `第 ${i + 1} 个真人请求：把 src/mod${i + 1}.mjs 的说明写清楚，并补一条测试。`;
    srcRows.push(rec(n++, { type: 'user', userType: 'external', origin: { kind: 'human' }, promptId: `p${i}`, humanInput: { text, mode: 'prompt' }, message: { role: 'user', content: [{ type: 'text', text }] } }));
    srcRows.push(rec(n++, { type: 'assistant', model: 'dfmodel', message: { role: 'assistant', content: [{ type: 'text', text: `第 ${i + 1} 项做完：src/mod${i + 1}.mjs 的说明与测试都补上了。` }] } }));
  }
  fs.writeFileSync(src, srcRows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  const store = `${base}/store`;
  const run = (args, input) => spawnSync(process.execPath, ['src/cli.mjs', ...args], {
    cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...(input !== undefined ? { input } : {}),
  });
  const idx = run(['index', src, '--store', store]);
  assert.equal(idx.status, 0, `建账失败：${idx.stdout}${idx.stderr}`);
  const built = build(src, { storeRoot: store });
  const ledger = built.ledger;
  // 用闸门自己的判据造一条真能过的已证增量（takeaway 逐字取自段内句子）；
  // 夹具的段切分下 assistant 文本可能落在下一句/下一段，所以遍历段挑第一个可行的
  let picked = null;
  for (const s of ledger.segments) {
    const mm = materials(ledger, s, null);
    const cand = mm.sentences.find((x) => tok(x.text) <= CLAIM_TAKEAWAY_MAX);
    if (!cand) continue;
    const topic = factTokens(cand.text).find((f) => f.length <= 8 && tok(f) <= CLAIM_TOPIC_MAX - 2);
    if (!topic) continue;
    picked = { seg: s, m: mm, cand, topic };
    break;
  }
  assert.ok(picked, '夹具里没有能造出合法 claim 的段与句子');
  const { seg, m, cand, topic } = picked;
  const claim = { move: 'insight', topic, takeaway: cand.text, evidence: [cand.i] };
  const check = validateClaim(claim, m);
  assert.ok(check.ok, `夹具条目没过判据：${check.errors.join(' | ')}`);
  const dir = `${store}/${ledger.sessionId}`;;
  fs.writeFileSync(`${dir}/claims.json`, JSON.stringify({ [seg.id]: {
    text: claim.takeaway, moves: claim.move, topic: claim.topic, evidence: claim.evidence,
    basis: 'verified', author: 'model-layer', segmentHash: checkAnchor(ledger, seg).now,
  } }, null, 1));
  // 导出：格式必须就是 claim --json - 的 stdin 批次
  const outFile = `${base}/claims-batch.json`;
  const ex = run(['claim', '--session', ledger.sessionId, '--export', outFile, '--store', store]);
  assert.equal(ex.status, 0, `导出失败：${ex.stdout}${ex.stderr}`);
  const batch = JSON.parse(fs.readFileSync(outFile, 'utf8'));
  assert.ok(Array.isArray(batch) && batch.length === 1, '导出要是一个批次数组');
  assert.deepEqual(Object.keys(batch[0]).sort(), ['author', 'evidence', 'move', 'segment', 'takeaway', 'topic'], '导出条目字段要与 stdin 批次一致');
  assert.equal(batch[0].segment, seg.id);
  assert.equal(batch[0].takeaway, claim.takeaway);
  assert.deepEqual(batch[0].evidence, claim.evidence);
  // 删掉再重放：这就是 rm -rf tool/out 之后的重建路径
  fs.rmSync(`${dir}/claims.json`, { force: true });
  const replay = run(['claim', '--session', ledger.sessionId, '--json', '-', '--store', store], JSON.stringify(batch));
  assert.equal(replay.status, 0, `重放失败：${replay.stdout}${replay.stderr}`);
  const after = JSON.parse(fs.readFileSync(`${dir}/claims.json`, 'utf8'));
  assert.equal(after[seg.id]?.basis, 'verified', '重放后要恢复 verified');
  assert.equal(after[seg.id]?.segmentHash, checkAnchor(ledger, seg).now, '重放后的锚点要与导出前一致');
  assert.equal(after[seg.id]?.text, claim.takeaway, '重放后的内容要与导出前一致');
});

test('body retrieval applies the truncation matrix, not silent clipping', () => {
  const big = segments.filter((s) => s.toolCalls > 0).sort((a, b) => b.chars.toolResults - a.chars.toolResults)[0];
  const r = renderBody(ledger, [big]);
  assert.ok(r.text.length > 1000, 'body came back empty');
  if (big.chars.toolResults > 50000) assert.ok(r.text.includes('[truncated,'), 'a fat segment should show explicit truncation markers');
  const plain = renderBody(ledger, [big], { full: true, max: 0 });
  assert.ok(plain.tokens >= r.tokens, '--full with no budget must not lose text');
});

test('body budget stops loudly and the resume line picks up where it stopped', () => {
  const big = segments.filter((s) => s.toolCalls > 0).sort((a, b) => b.chars.toolResults - a.chars.toolResults)[0];
  const bounded = renderBody(ledger, [big]);
  const whole = renderBody(ledger, [big], { max: 0 });
  if (!bounded.stopped) return; // a thin segment legitimately fits the budget
  assert.match(bounded.text, /续读：convledger body/, 'hitting the budget must print how to continue');
  const lines = (t) => [...t.matchAll(/^--- L(\d+) /gm)].map((m) => +m[1]);
  const tail = renderBody(ledger, [big], { after: bounded.stopped.line - 1, max: 0 });
  const missing = lines(whole.text).filter((n) => !lines(bounded.text).includes(n) && !lines(tail.text).includes(n));
  assert.deepEqual(missing, [], `budget + resume must cover every line the unbounded read shows (${missing.length} lost)`);
});

test('segment specs resolve the way the CLI advertises', () => {
  assert.equal(resolveSegments(ledger, 'S01').length, 1);
  assert.equal(resolveSegments(ledger, 'S01,S03').length, 2);
  const three = resolveSegments(ledger, `${segments[0].id}-${segments[Math.min(2, segments.length - 1)].id}`);
  assert.equal(three.length, Math.min(3, segments.length));
  assert.equal(resolveSegments(ledger, 'all').length, segments.length);
  assert.throws(() => resolveSegments(ledger, 'X99'));
});

test('sessions costs like picking a target, not like dumping the store', () => {
  const cli = new URL('../bin/convledger.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/\\/g, '/');
  const run = (args) => execFileSync(process.execPath, [cli, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const out = run(['sessions']);
  assert.ok(tok(out) <= 800, `sessions costs ${tok(out)} tokens — the full ledger list belongs behind --all`);
  // 默认档是一本文一行的人读文本：中文键的 JSON 两头不靠（页面读不出，人读得累）。
  assert.match(out, /^账本 \d+ 本（/, '第一行要给总数与分组');
  assert.match(out, /整理过 \d+/, '总数里要看得见整理过几本');
  assert.match(out, /最肥 8 本/, '默认只给挑目标要的那几行');
  assert.ok(out.split('\n').length <= 20, `默认档印了 ${out.split('\n').length} 行，超出挑目标一档`);
  assert.match(run(['sessions', '--all']), /^全部 \d+ 本/m, '--all 要逐本列全');
  const j = JSON.parse(run(['sessions', '--json']));
  assert.ok(j.counts.sessions > 0 && j.indexed[0].sourceFile, '--json 才给源路径与整理层');
  // 真实 store 里最新一条可能是刚建、还没建账的会话（organize=null 是设计如此），所以要挑一条**已建账**的来核 organize
  const built = j.indexed.find((e) => e.organize);
  assert.ok(built && built.organize, '--json 要给已建账条目带 organize 字段');
});

test('会话库看得出哪段整理过：色标判据与 outstanding 同一条尺', () => {
  const base = fixture('liborg');
  const root = `${base}/store`;
  fs.mkdirSync(root, { recursive: true });
  const dir = writeStore(root, built);
  const id = path.basename(dir);
  const row = () => libraryOf(root).groups.flatMap((g) => g.sessions).find((x) => x.id === id);
  const writeSum = (hash) => fs.writeFileSync(`${dir}/summaries.json`, JSON.stringify({
    blocks: { 1: { hash, short: '写一句', title: '一句有效综述', said: '一句要求', answered: '一句回复', done: '一句产物' } },
  }));
  assert.equal(row().organize.level, 'none', '只有结构账的一本不能算整理过');
  assert.equal(libraryOf(root).counts.organized, 0, '一本都没写时总数要是 0');
  const v = readView(dir);
  writeSum(blockHash(v.steps[0], v.nodes));
  const after = row();
  assert.equal(after.organize.sums, 1, '补一条有效综述要立刻看得见，不能停在缓存里');
  assert.equal(libraryOf(root).counts.organized, 1, '整理过的本数要跟着变');
  assert.equal(libraryOf(root).groups[0].organized, 1, '分组头也要能给出这组整理过几本');
  assert.equal(after.organize.level, 'part', '其余块还欠着就只能是部分整理');
  // hash 对不上＝旧综述挂在新内容上：按红线要回落，不能再亮「整理过」。
  writeSum('deadbeef');
  assert.equal(row().organize.sumsDropped, 1, '失效的条数要如实记着');
  assert.equal(row().organize.sums, 0);
  assert.equal(row().organize.level, 'none', '失效的综述不算整理过');
  assert.equal(libraryOf(root).counts.organized, 0);
  fs.rmSync(base, { recursive: true, force: true });
});

test('会话库整理度走轻量视图，且列表不触发全局记忆扫描', () => {
  const base = fixture('lib-light');
  const root = `${base}/store`;
  fs.mkdirSync(root, { recursive: true });
  const dir = writeStore(root, built);
  const full = readView(dir);
  const light = readView(dir, { organizeOnly: true });
  const pick = (v) => ({
    steps: v.steps.map((s) => ({ i: s.i, step: s.step, dominant: s.dominant, span: s.span, say: s.say, sum: s.sum?.short ?? null })),
    tail: v.tail, mainSteps: v.mainSteps,
    summaries: v.meta.summaries, phases: v.meta.phases, chapters: v.meta.chapters,
    verified: v.meta.verified,
  });
  assert.deepEqual(pick(light), pick(full), '轻量视图只少读展示字段，整理度判据不能漂');
  const off = outstandingFor({ storeRoot: root, sessionId: ledger.sessionId, cwd: null, memory: false });
  assert.equal(off.memoryDue, null, '列表路径明确不查全局记忆');
  assert.equal(off.blocks, full.steps.length, '轻量欠项的块数仍与全量视图一致');
  const libSrc = fs.readFileSync(new URL('../src/library.mjs', import.meta.url), 'utf8');
  const outSrc = fs.readFileSync(new URL('../src/outstanding.mjs', import.meta.url), 'utf8');
  assert.match(libSrc, /memory:\s*false/, '会话库必须显式关闭全局记忆扫描');
  assert.match(outSrc, /organizeOnly:\s*true/, '欠项统计只读整理度所需结构');
  fs.rmSync(base, { recursive: true, force: true });
});

test('会话库静态整理度跨进程复用，只重算签名变化的一本', () => {
  const base = fixture('lib-cache');
  const root = `${base}/store`;
  fs.mkdirSync(root, { recursive: true });
  const one = writeStore(root, built);
  const secondBuilt = structuredClone(built);
  secondBuilt.sessionId = 'bbbbbbbb-0000-0000-0000-000000000002';
  secondBuilt.ledger.sessionId = secondBuilt.sessionId;
  const two = writeStore(root, secondBuilt);
  const first = libraryOf(root);
  assert.equal(first.counts.built, 2);
  const before = libraryCacheStats(root);
  assert.equal(before.misses, 2, '第一次每本都算一次');
  libraryOf(root);
  const warm = libraryCacheStats(root);
  assert.equal(warm.misses, before.misses, '热命中不重算');
  assert.equal(warm.memoryHits - before.memoryHits, 2, '第二本起都命中内存');

  const sumsFile = `${one}/summaries.json`;
  const v = readView(one);
  fs.writeFileSync(sumsFile, JSON.stringify({ blocks: { 1: { hash: blockHash(v.steps[0], v.nodes), short: '缓存变化', title: '缓存变化' } } }));
  const changed = libraryOf(root);
  const after = libraryCacheStats(root);
  assert.equal(after.misses - warm.misses, 1, '只改一本就只重算一本');
  assert.equal(after.memoryHits - warm.memoryHits, 1, '另一本继续命中内存');
  assert.equal(changed.groups.flatMap((g) => g.sessions).find((s) => s.id === ledger.sessionId).organize.sums, 1);

  const mod = pathToFileURL(new URL('../src/library.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1')).href;
  const code = `import { libraryOf, libraryCacheStats } from ${JSON.stringify(mod)}; const lib = libraryOf(${JSON.stringify(root)}); console.log(JSON.stringify({ stats: libraryCacheStats(${JSON.stringify(root)}), built: lib.counts.built }));`;
  const out = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' }));
  assert.equal(out.built, 2);
  assert.equal(out.stats.misses, 0, '新进程不允许重算未变化账本');
  assert.equal(out.stats.diskHits, 2, '新进程从持久化缓存复用两本账');
  assert.ok(fs.existsSync(`${two}/ledger.json`));
  fs.rmSync(base, { recursive: true, force: true });
});

test('a bad argument costs one line and a non-zero exit, not a stack trace', () => {
  const cli = new URL('../bin/convledger.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/\\/g, '/');
  const run = (args) => {
    try { return { code: 0, out: execFileSync(process.execPath, [cli, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: 'pipe' }) }; }
    catch (e) { return { code: e.status, out: `${e.stdout ?? ''}${e.stderr ?? ''}` }; }
  };
  for (const args of [['card', 'X99', '--session', 'demo0001'], ['show', '--session', 'nope'], ['index'], ['index', 'no-such-file.jsonl']]) {
    const r = run(args);
    const lines = r.out.trim().split('\n');
    assert.equal(r.code, 1, `${args.join(' ')} exited ${r.code} — a caller cannot tell a hint from a result`);
    assert.ok(lines.length <= 2 && !/at .*\.mjs:/.test(r.out), `${args.join(' ')} dumped ${lines.length} lines incl. a stack`);
    assert.ok(tok(r.out) <= 120, `${args.join(' ')} costs ${tok(r.out)} tokens to say "wrong input"`);
  }
});

test('facts carry the numbers no summariser can remember', () => {
  assert.equal(facts.toolCalls.total, segments.reduce((a, s) => a + s.toolCalls, 0), 'per-segment counts must sum to the session total');
  assert.equal(facts.segments.toolCallsSumCheck, facts.toolCalls.total);
  for (const b of facts.boundaries) {
    assert.ok(typeof b.preTokens === 'number' && b.preTokens > 0);
    assert.ok(b.compactionRatio > 0 && b.compactionRatio < 1);
    const m = b.massTokensInRegion;
    const s = b.shareOfRunnerReportedContext;
    assert.ok(s.dialogue < 0.15, `dialogue share ${(s.dialogue * 100).toFixed(1)}% — dialogue is not the cost centre`);
    // what the truncation matrix aims at must outweigh what a human said in every
    // region; an aggregate check alone would hide a region where it misses entirely
    assert.ok(m.toolRoundTrip > m.dialogue, `L${b.line} tool round-trip ${m.toolRoundTrip}t <= dialogue ${m.dialogue}t — the truncation matrix would be aiming at the wrong mass`);
    const r = b.reconciles;
    // host-injected attachment records repeat within a region; summed they can exceed
    // the runner's own preTokens, so the content basis must not add them (bug found
    // when 57/76 boundaries reported measured > preTokens)
    assert.equal(r.measuredContentBasis, b.carriedFromPreviousBoundary + m.dialogue + m.toolRoundTrip + m.thinking, `L${b.line} measured content basis adds attachment records — the log keeps copies the runner did not carry`);
    assert.ok(r.measuredContentBasis <= r.preTokens, `content basis over-counts at L${b.line}: ${r.measuredContentBasis} > ${r.preTokens}`);
    assert.ok(r.rawRecordBasis >= r.preTokens, `raw record basis under-counts at L${b.line}: ${r.rawRecordBasis} < ${r.preTokens}`);
    assert.ok(b.attachmentRecords.tokens >= 0 && !('attachments' in b.shareOfRunnerReportedContext), 'attachment records are reported beside the basis, never as a share of it');
  }
  const sum = (f) => facts.boundaries.reduce((a, b) => a + f(b), 0);
  const rt = sum((b) => b.massTokensInRegion.toolRoundTrip);
  const dlg = sum((b) => b.massTokensInRegion.dialogue);
  const think = sum((b) => b.massTokensInRegion.thinking);
  assert.ok(rt > think && rt > dlg * 10, `tool round-trip ${rt}t must dominate thinking ${think}t and dialogue ${dlg}t across the session — otherwise the truncation matrix aims at the wrong mass`);
  assert.ok(facts.fanouts.every((f) => f.calls.every((c) => c.count >= 3)));
});

test('the map surface publishes structure, not bodies, and only to this machine', async () => {
  const root = fixture('map');
  const dir = writeStore(root, built);
  // notes/requests are external tables that survive a rebuild; a test run must start
  // from zero or ids drift by one every time (N01 → N02 …). This directory is a
  // generated fixture under out/, never a store a person wrote into.
  for (const f of ['notes.json', 'requests.jsonl']) fs.rmSync(`${dir}/${f}`, { force: true });
  const v = readView(dir);
  assert.equal(v.meta.segs, segments.length);
  assert.equal(v.meta.routeTok, built.indexTokens + built.cardTokens, 'the gauge on the page must read the number the route-layer invariant audits');
  assert.equal(v.meta.openedByHuman, segments.filter((s) => s.starts.includes('open-on-human') && !s.isCompactSummary).length, 'a compaction is not the human speaking');
  assert.ok(v.meta.openedByHuman <= facts.turns.human, 'the map claims more human starts than the session has human turns');
  // A compaction happens in the middle of an ask: it must not open a group, or the
  // route reads as "a new map restarted" every time the runner compressed.
  const openers = new Set(segments.filter((s, i) => i === 0 || (!s.isCompactSummary && (s.starts.includes('open-on-human') || s.kind.startsWith('pivot')))).map((s) => s.id));
  assert.equal(v.meta.groups, openers.size, 'groups are opened by a human ask or a pivot only — a compaction is neither');
  const firstOfGroup = {};
  for (const n of v.nodes) if (firstOfGroup[n.group] === undefined) firstOfGroup[n.group] = n;
  for (const [gi, n] of Object.entries(firstOfGroup)) assert.notEqual(n.kind, 'boundary', `group ${gi} opens at a compaction — the chain is cut there`);
  const json = JSON.stringify(v);
  assert.ok(!/tool_use_id|"turns":\s*\[\s*\{/.test(json), 'the map payload must carry anchors, not turn bodies');
  for (const n of v.nodes) {
    assert.match(n.anchor, /^L\d+-\d+$/, `${n.id} lost the anchor the body is re-read from`);
    assert.ok(n.card <= CARD_TOKEN_CAP, `${n.id} card is ${n.card}t`);
    for (const [k, val] of Object.entries(n)) {
      if (typeof val === 'string') assert.ok(val.length <= 210, `${n.id}.${k} holds ${val.length} chars — the map points at bodies, it does not copy them`);
      if (Array.isArray(val)) for (const s of val) assert.ok(String(s).length <= 210, `${n.id}.${k} holds a ${String(s).length}-char string`);
    }
  }
  const mapSrc = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(mapSrc, /idleTimer/, 'hub 不再按空闲时间自杀，生命周期交给托盘退出或 map --stop');
  assert.doesNotMatch(mapSrc, /liveAgentSnapshot\(/, 'hub 主线程不许再同步调 liveAgentSnapshot——agents 走 refresh 后台缓存');
  assert.match(mapSrc, /refresh\.getAgents\(root\)/, 'agents.json 必须走 refresh 缓存通道');
  // 请求留痕的收敛口径：异常全记、正常采样、文件有界（2026-12-05）。独立夹具，不碰 map 的 store。
  const logFile = `${fixture('request-log')}/hub-requests.log`;
  const rlog = createRequestLog(logFile, { maxBytes: 2048, sampleEvery: 10 });
  for (let i = 0; i < 100; i++) rlog(`${i} GET /poll auth=-- → pass`, { status: 200, method: 'GET' });
  const sampled = fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean).length;
  assert.ok(sampled > 0 && sampled <= 12, `正常 GET 按 1/10 采样，实际 ${sampled} 行（旧版 100 行）`);
  rlog('POST /note auth=kc → pass', { status: 200, method: 'POST' });
  rlog('GET /app auth=-- → 403', { status: 403, method: 'GET' });
  const logged = fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean);
  assert.ok(logged.some((l) => l.startsWith('POST')), '写操作要全记');
  assert.ok(logged.some((l) => l.includes('403')), '403 门禁要全记');
  for (let i = 0; i < 60; i++) rlog(`fill-${i} ${'x'.repeat(80)}`, { status: 200, method: 'POST' });
  assert.ok(fs.existsSync(`${logFile}.1`), '超过上限要轮转出 .1');
  assert.ok(fs.statSync(logFile).size <= 2048 + 200, '轮转后的新文件要重新有界');
  // 冷开断言的夹具：先把快照落盘，serveMap 起来后开屏就该吃这份现成数据
  writeAppSnapshot(root, {
    status: { at: '2026-12-05T00:00:00.000Z', hosts: [], lessons: [], memories: [], dims: [], recent: [], repo: 'fixture', totals: { sessions: 7, marker: 'snapshot' } },
    sessions: { groups: [{ id: 'qoder', label: 'Qoder', count: 1, sessions: [{ id: ledger.sessionId, cwd: 'D:/fixture', lastWriteAt: '2026-12-05T00:00:00.000Z', builtAt: '2026-12-05T00:00:00.000Z' }] }], current: null, counts: { sessions: 1, skipped: 0 } },
    revision: 'snapshot-rev-1',
  });
  const h = await serveMap({ root, port: 8791, rebuildSec: 0 });
  const S = `/s/${ledger.sessionId}`;
  const call = (method, path, { body, headers = {}, host } = {}) => new Promise((res, rej) => {
    const data = body === undefined ? null : (typeof body === 'string' ? body : JSON.stringify(body));
    const r = http.request({
      host: '127.0.0.1', port: 8791, path, method, setHost: !host,
      headers: { ...(data === null ? {} : { 'content-length': Buffer.byteLength(data) }), ...headers, ...(host ? { host } : {}) },
    }, (x) => {
      let b = ''; x.on('data', (d) => { b += d; }); x.on('end', () => res({ status: x.statusCode, body: b, headers: x.headers }));
    });
    r.on('error', rej); if (data !== null) r.write(data); r.end();
  });
  const get = (path, host) => call('GET', path, { host, headers: { 'x-hub-key': h.token } });
  const post = (path, body, headers = {}) => call('POST', path, { body, headers: { 'x-hub-key': h.token, 'content-type': 'application/json', ...headers } });
  try {
    // 门禁：没 token 一律 403（浏览器 Web 入口下线，2026-11-14）；带 token 从 query / cookie 进都放行
    assert.equal((await call('GET', '/app')).status, 403, '无 token 的裸请求要被门禁挡住');
    const keyed = await call('GET', `/app?k=${h.token}`);
    assert.equal(keyed.status, 200, '带 token 从 query 进要放行');
    assert.ok(String(keyed.headers['set-cookie'] || '').includes('hubk='), '首次带 k 要种 cookie，之后同源请求自动带');
    assert.equal((await call('GET', '/app.js', { headers: { cookie: `hubk=${h.token}` } })).status, 200, 'cookie 里的 token 也认');
    assert.equal((await call('GET', '/app.js', { headers: { 'x-hub-key': h.token } })).status, 200, '头里的 token 也认');
    assert.equal((await call('GET', '/app?k=deadbeef')).status, 403, '错的 token 一样挡');
    // 冷开口径（2026-12-05）：磁盘快照存在时开屏直接回快照，不派强制校准——打开就是现成画面
    const st0 = JSON.parse((await get('/status.json')).body);
    assert.equal(st0.refreshing, false, '磁盘快照在，开屏不许挂 refreshing（旧版每次冷开都全量重算）');
    assert.equal(st0.totals.marker, 'snapshot', '开屏画面来自磁盘快照，不是临时重算的空壳');
    // agents 实时通道改后台缓存（2026-12-05）：首包等真数据，TTL 内第二次回缓存且不重算
    let aj1 = null;
    for (let i = 0; i < 40; i++) {
      aj1 = JSON.parse((await get('/agents.json')).body);
      if (aj1.at) break;
      await new Promise((r2) => setTimeout(r2, 250));
    }
    assert.ok(aj1 && aj1.at, `agents 通道首包要出真数据：${JSON.stringify(aj1).slice(0, 240)}`);
    assert.ok(Array.isArray(aj1.hosts), 'agents 快照要带 hosts 数组');
    const aj2 = JSON.parse((await get('/agents.json')).body);
    assert.equal(aj2.at, aj1.at, '15s TTL 内第二次要回缓存，不重算（旧版单次 2.4s 同步探测）');
    assert.equal(aj2.refreshing, false, '缓存命中不许标 refreshing');
    // 根地址是会话库（hub），画布在 /s/<id>/ 下。
    const hubPage = await get('/');
    assert.equal(hubPage.status, 200);
    assert.match(hubPage.body, /会话库/, '根地址必须是会话库页（一个 hub 服务所有会话）');
    assert.ok(!/innerHTML/.test(hubPage.body), 'log text must reach the page through textContent, never markup');
    for (const m of hubPage.body.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
      const p = m[1].split('?')[0];
      assert.notEqual((await get(p)).status, 404, `hub.html refers to ${p} but the server does not serve it`);
    }
    assert.ok(!/innerHTML/.test((await get('/hub.js')).body), 'hub 也不用 innerHTML');
    // 最新会话同样由后台快照算；机器忙时首包可能还没算出来，等它到（≤3s），断言不放宽。
    let alias = null;
    for (let i = 0; i < 20; i++) {
      alias = await get('/atlas');
      if (alias.headers?.location && alias.headers.location !== '/') break;
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.equal(alias.status, 302, '/atlas 旧别名要跳到最近写入的会话画布');
    assert.equal(alias.headers.location, `${S}/`);
    const page = await get(`${S}/`);
    assert.equal(page.status, 200);
    assert.match(page.body, /会话流程图/, '会话画布必须还是那张流程图');
    assert.match(page.body, /atlas\.css\?v=/, '画布样式要带文件版本，刷新一次必拿新文件');
    assert.ok(!/innerHTML/.test(page.body), 'log text must reach the page through textContent, never markup');
    for (const m of page.body.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
      const p = m[1].split('?')[0];
      assert.notEqual((await get(p)).status, 404, `atlas.html refers to ${p} but the server does not serve it`);
    }
    assert.ok(!/innerHTML/.test((await get('/atlas.js')).body), 'log text must reach the atlas through textContent, never markup');
    assert.match((await get('/atlas.js')).body, /\/p\/' \+ pk \+ '\/\?from=/, '画布跳项目页时要带回来路（from=画布地址）');
    assert.equal((await get('/icon.svg')).status, 200, '图标要由 hub 直接提供（favicon 与页头共用）');
    assert.equal((await get('/icon-small.svg')).status, 200, '小尺寸图标要单独一份');
    for (const r of ['qoder', 'claude-code', 'workbuddy', 'opencode', 'codex']) {
      const ic = await get(`/agent-icons/${r}.png`);
      assert.equal(ic.status, 200, `左栏的 agent 图标要由 hub 提供：${r}`);
      assert.match(ic.headers['content-type'], /^image\/png/, 'agent 图标必须按二进制图片发');
    }
    assert.match((await get('/atlas.js')).body, /agent-icons\/qoder\.png/, '画布左栏用 agent 图标，不再只靠色块');
    assert.match((await get('/hub.js')).body, /agent-icons\/qoder\.png/, '会话库左栏同样用 agent 图标');
    assert.match((await get('/atlas.js')).body, /缺图标/, '没有图标的 runner 要回落到色块并标明缺图');
    assert.match((await get('/hub.js')).body, /缺图标/, '没有图标的 runner 要回落到色块并标明缺图');
    assert.match((await get('/atlas.js')).body, /工作区 · /, '画布左栏每条会话下面要写工作区');
    assert.match((await get('/hub.js')).body, /工作区 · /, '会话库每条会话下面要写工作区');
    const launcher = fs.readFileSync(new URL('../open-map.vbs', import.meta.url), 'utf8');
    assert.match(launcher, /bin\\convledger\.mjs/, '双击入口要指向真实 CLI');
    assert.match(launcher, /map --open/, '双击入口要走 map --open（hub 活着复用、死了顺手起）');
    assert.match(launcher, /CurrentDirectory = root/, '双击入口要把 cwd 放在仓库根，否则当前会话解析不到这个项目');
    // 应用窗口：快捷方式指向 open-app.vbs，走 convledger app（--app 窗口）；浏览器入口已下线（token 门禁）
    const appLauncher = fs.readFileSync(new URL('../open-app.vbs', import.meta.url), 'utf8');
    assert.match(appLauncher, /bin\\convledger\.mjs/, '应用入口要指向真实 CLI');
    assert.match(appLauncher, / app /, '应用入口要走 convledger app');
    assert.match(appLauncher, /CurrentDirectory = root/, '应用入口也要把 cwd 放在仓库根');
    assert.match(appLauncher, /ReadUtf8\(logFile\)/, '失败弹框要按 UTF-8 读日志，中文原因不能显示成乱码');
    const man = await get('/manifest.webmanifest');
    assert.equal(man.status, 200, 'PWA manifest 要由 hub 提供');
    assert.equal(JSON.parse(man.body).display, 'standalone', 'manifest 要声明独立窗口');
    assert.equal(JSON.parse(man.body).start_url, '/app', '装成应用后先落在本机看板');
    for (const p of ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-192-v2.png', '/icons/icon-512-v2.png']) {
      const r = await get(p);
      assert.equal(r.status, 200, `${p} 要能取到`);
      assert.match(r.headers['content-type'], /^image\/png/, `${p} 要按图片发`);
    }
    const icon512 = fs.readFileSync(new URL('../web/icons/icon-512-v2.png', import.meta.url));
    assert.equal(icon512[25], 6, '页面图标要带透明通道：白底已经抠掉');
    const deskIco = fs.readFileSync(new URL('../web/convledger-v3.ico', import.meta.url));
    assert.ok(deskIco.length > 20000, '桌面图标要是多尺寸 ICO，不是单张缩略图');
    assert.ok(deskIco.readUInt16LE(4) >= 7, 'ICO 要含 16/24/32/48/64/128/256 等多尺寸，高分屏才不会缩糊');
    const icoSizes = [];
    for (let i = 0; i < deskIco.readUInt16LE(4); i++) icoSizes.push(deskIco[6 + i * 16] || 256);
    for (const s of [16, 24, 32, 48, 256]) assert.ok(icoSizes.includes(s), `ICO 缺 ${s}px 帧，任务栏会拿大图缩`);
    const fav = await get('/favicon.svg');
    assert.equal(fav.status, 200, '任务栏 favicon 要由 hub 直接提供');
    assert.match(fav.body, /账本锚点/, 'favicon 是账本锚点矢量');
    assert.doesNotMatch(fav.body, /currentColor/, 'favicon 不靠 currentColor 继承');
    const appHtmlIcons = fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');
    assert.match(appHtmlIcons, /image\/svg\+xml[^>]*favicon\.svg/, '应用窗优先挂 SVG favicon，任务栏任意 DPI 都清晰');
    assert.match((await get('/')).body, /rel="manifest"/, '会话库要挂 manifest，浏览器才能「安装为应用」');
    assert.match(fs.readFileSync(new URL('../web/atlas.html', import.meta.url), 'utf8'), /rel="manifest"/, '画布也要挂 manifest');
    const arch = await get('/architecture');
    assert.equal(arch.status, 200, '架构图必须由 hub 提供，不能只躺在仓库里');
    assert.match(arch.body, /架构与工作路线图/, '架构图标题要对得上');
    assert.match(arch.body, /id="tabFlow"/, '架构页要有默认的「运行链路」视图');
    assert.match(arch.body, /id="flow"/, '运行链路要有独立的总览面板');
    assert.match(arch.body, /data-node="qoder"/, '运行链路的主干卡片要能点进模块明细');
    assert.match(arch.body, /setMode\('flow'\)/, '首次进入先看运行链路，不是直接掉进八层模块图');
    assert.match(arch.body, /body\.embed header\{display:flex/, 'App 内嵌时也要保留三个视图 tab，不能整条页头藏掉');
    assert.match(arch.body, /id="r3d"/, '运行时路线要有三维画布容器');
    assert.match(arch.body, /three\.module\.min\.js/, '运行时路线要用本地 Three.js');
    assert.match(arch.body, /WebGLRenderer/, '运行时路线要真的建 WebGL 场景');
    assert.match(arch.body, /makeRuntime3d/, '运行时路线要有独立的三维构图入口');
    assert.doesNotMatch(arch.body, /id="roadmap"/, '不再往架构页塞项目任务快照');
    assert.doesNotMatch(arch.body, /architecture\.json/, '运行时路线不再拉项目任务接口');
    const three = await get('/vendor/three.module.min.js');
    assert.equal(three.status, 200, 'Three.js 要由本机 hub 提供，不能靠 CDN');
    assert.match(three.headers['content-type'], /javascript/, 'Three.js 要按脚本发');
    assert.ok(three.body.length > 500000, 'Three.js 完整模块不能是占位文件');
    assert.match((await get('/')).body, /href="\/architecture"/, '架构页入口在会话库顶栏');
    // 应用看板：App 窗口落在 /app，旧 /status 只做跳转；数据与写操作仍走同一套接口
    const appPage = await get('/app');
    assert.equal(appPage.status, 200, '应用看板要由 hub 提供');
    assert.match(appPage.body, /本机看板/, '应用看板要有自己的标题');
    assert.match(appPage.body, /本机 agent/, '应用看板要讲 agent');
    assert.match(appPage.body, /data-view="sessions"/, '应用看板的会话要留在 App 壳里');
    assert.match(appPage.body, /data-view="guide"/, '应用看板的使用说明要留在 App 壳里');
    assert.ok(!/data-view="arch"/.test(appPage.body), '桌面看板不再挂架构入口');
    assert.match(appPage.body, /id="view-canvas"/, '画布也要留在 App 壳里');
    assert.match(appPage.body, /data-view="canvas"/, '地图是左栏独立入口，回会话靠左栏而不是画布内按钮');
    assert.match(appPage.body, /data-view="work"/, '工作台是左栏独立入口');
    assert.match(appPage.body, /id="view-work"/, '工作台视图要留在 App 壳里');
    assert.match(appPage.body, /data-view="usage"/, '用量是 App 壳里的独立入口');
    assert.match(appPage.body, /id="view-usage"/, '用量视图要留在 App 壳里');
    assert.match(appPage.body, /id="usagesources"/, '用量要按 agent 汇总');
    assert.match(appPage.body, /id="usageinjections"/, '用量要逐条列注入');
    assert.match(appPage.body, /app\.js\?v=/, '应用脚本要带版本，改完刷新一次就拿到新文件');
    assert.ok(!/href="\/"/.test(appPage.body), '应用看板不再跳网页会话库');
    const appJs = (await get('/app.js')).body;
    assert.match(appJs, /一键连接/, '应用看板要给一键连接');
    assert.match(appJs, /function showView/, '应用看板要在壳内切视图');
    assert.match(appJs, /function openCanvas/, '点会话要在 App 壳内开画布');
    assert.match(appJs, /rows\.slice\(0, 4\)/, '每个 agent 默认只展开 4 个会话');
    assert.match(appJs, /data-more/, '每个 agent 要有展开/收起入口');
    assert.match(appJs, /\/\?embed=1/, '画布与工作台内嵌时要带 embed，去掉第二层 chrome');
    assert.match(mapSrc, /if \(url === '\/agents\.json'\)/, '本机 Agent 要有独立的实时探测通道');
    assert.match(appJs, /fetch\('\/agents\.json'/, '看板每轮要现查本机 Agent，不能只吃 status 快照');
    assert.match(appJs, /function applyLiveAgents/, '实时 Agent 要覆盖旧快照的列表与连接态');
    assert.match(appJs, /function repaintAgents/, 'Agent 必须每轮独立重画，不被账本 sameAt 短路吞掉');
    assert.match(appJs, /repaintAgents\(out\[0\]\)/, '冷启动与常规轮询都要重画实时 Agent');
    assert.match(appJs, /hosts: \[\], discovered: null/, '快照恢复不许画旧 Agent 列表——卸载后不能靠快照复活');
    assert.doesNotMatch(appJs, /Object\.assign\(\{\}, prev \|\| \{\}, l\)/, '实时 hosts 不许与旧快照逐字段合并，否则残留字段会带回来');
    assert.match(appJs, /function loadProjects/, '工作台的项目清单要从 /projects.json 现读');
    assert.match(appJs, /function loadUsage/, '用量视图要懒加载，不拖慢首屏');
    assert.match(appJs, /\/usage\.json/, '用量数据要走 /usage.json');
    assert.match(appJs, /无用量/, '宿主没上报 token 时要写状态，不能写 0');
    assert.match(appPage.body, /id="view-guide"/, '使用说明视图要留在 App 壳里');
    assert.match(appPage.body, /ConvLedger 使用说明书/, '说明页要有完整使用说明');
    assert.match(appPage.body, /当前版本[\s\S]{0,80}v\d+\.\d+\.\d+/, '说明页要标当前版本');
    assert.match(appPage.body, /id="g-about"[\s\S]*?制作人：再来一杯海星酒/, '说明页底部要标制作人');
    assert.ok(!appPage.body.includes('{{VERSION}}'), '版本占位符必须由 hub 现场替换');
    assert.match((await get('/architecture?embed=1')).body, /classList\.add\('embed'\)/, '架构页要能隐藏自己的页头，避免双栏');
    for (const m of appPage.body.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
      const p = m[1].split('?')[0];
      if (p === '/app') continue;
      assert.notEqual((await get(p)).status, 404, `app.html refers to ${p} but the server does not serve it`);
    }
    const oldStatus = await get('/status');
    assert.equal(oldStatus.status, 302, '旧状态页要跳到应用看板');
    assert.equal(oldStatus.headers.location, '/app');
    // 冷开口径下开屏先回磁盘快照（前面的断言已验）；这里要的是真算过的状态，等到校准那一轮回来
    let st = null;
    for (let i = 0; i < 60; i++) {
      st = JSON.parse((await get('/status.json')).body);
      if (Array.isArray(st.hosts) && st.hosts.length >= 5 && st.totals?.marker !== 'snapshot') break;
      await new Promise((r) => setTimeout(r, 500));
    }
    assert.ok(Array.isArray(st.hosts) && st.hosts.length >= 5, '状态要列出五家 agent');
    assert.ok(st.totals && Number.isInteger(st.totals.sessions), '状态要带账本总量');
    assert.equal(typeof st.refreshing, 'boolean', 'status.json 要带 refreshing，App 壳才知道要不要转圈');
    const sessionsOne = await get('/sessions.json');
    assert.equal(sessionsOne.status, 200);
    assert.ok(sessionsOne.headers.etag, '会话清单要带 ETag，未变化时才能条件请求');
    assert.equal(sessionsOne.headers['cache-control'], 'no-cache', '会话清单允许缓存但每次必须回源校验');
    const sessionsTwo = await call('GET', '/sessions.json', { headers: { 'x-hub-key': h.token, 'if-none-match': sessionsOne.headers.etag } });
    assert.equal(sessionsTwo.status, 304, '内容未变不能重复传输整份 2.5MB 清单');
    assert.equal(sessionsTwo.body, '', '304 响应不带 body');
    assert.match(mapSrc, /x-convledger-refreshing/, '刷新状态走独立响应头，不能跟着 2.5MB 正文反复传输');
    assert.doesNotMatch(mapSrc, /update\(String\(!!refreshing\)\)/, 'ETag 不应包含刷新状态，否则每轮校准都会重传整份清单');
    assert.match((await get('/app.js')).body, /x-convledger-refreshing/, '前端 304 时要读响应头更新转圈状态');
    assert.match((await get('/app.js')).body, /fetch\('\/sessions\.json'[^\n]*cache: 'default'/, '前端要使用浏览器条件缓存而不是 no-store');
    assert.equal((await post('/status/action', { client: 'qoder', action: 'hooks' }, { origin: 'http://evil.example' })).status, 403, '外站来源不许装 hooks');
    assert.equal((await post('/status/action', { client: 'nope', action: 'hooks' }, { origin: 'http://127.0.0.1:8791' })).status, 400, '未知 agent 要拒绝');
    assert.match((await get('/')).body, /href="\/app"/, '应用看板入口在会话库顶栏');
    assert.match((await get('/')).body, /href="\/app\?view=usage"/, '用量入口也在会话库顶栏');
    const usageAlias = await get('/usage');
    assert.equal(usageAlias.status, 302, '旧地址 /usage 只做跳转，不维护第二份页面');
    assert.equal(usageAlias.headers.location, '/app?view=usage');
    const usageMapSrc = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
    assert.match(usageMapSrc, /refresh\.getUsage\(root/, '用量统计要走后台缓存，不在请求路径同步扫几百 MB');
    assert.equal((await get('/app.css')).status, 200, '应用看板样式要能取到');
    assert.equal((await get('/app.js')).status, 200, '应用看板脚本要能取到');
    assert.ok(!/innerHTML/.test((await get('/app.js')).body), '应用看板也不用 innerHTML');
    assert.match((await get('/app.css')).body, /@media \(max-width: 820px\)/, '应用看板要能跟着窗口变窄重排');
    assert.ok(!page.body.includes('/architecture'), '会话画布不挂工具架构页——两者不是一个部分');
    assert.equal((await get('/index.html')).status, 404, '旧的按部分两级页必须已经撤掉');
    assert.equal((await get('/atlas/../index.html')).status, 404, 'the atlas URL must not escape the allowlist');
    assert.equal((await get('/', 'evil.example.com')).status, 403, 'another host must not be able to read this session');
    assert.equal((await get(`${S}/data.json`, '127.0.0.1:9999')).status, 403);
    assert.equal((await get('/../../etc/passwd')).status, 404, 'only the allowlisted paths are served');

    // ---- B3：正文按锚点现读；不进 data.json、不缓存 ----
    // 夹具是「本机最新一段会话」，正文长度随会话内容变（曾因最新一段只有「在吗在吗」
    // 三个字整段 82 字符而误报）——固定阈值 >1000 是错的口径，改成覆盖性断言：
    // 用渲染器同款提取口径算出该段实际文本，① body 必须含第一条消息原文（渲染从
    // 头开始，截断也保头）；② 未截断时覆盖源文本大半，截断时尾部必须带续读标记。
    const seg0 = segments[0];
    const srcTexts = normalizeRecords(built.ledger.runner, readJsonl(FILE))
      .filter((r) => r.__line >= seg0.lineFrom && r.__line <= seg0.lineTo)
      .map((r) => blocksOf(r).filter((b) => b?.type === 'text').map((b) => b.text).join('\n'))
      .filter((t) => t.trim());
    assert.ok(srcTexts.length, 'S01 段里要至少有一条带文本的消息');
    const srcChars = srcTexts.join('\n').length;
    const bodyRes = await get(`${S}/body?seg=${seg0.id}`);
    assert.equal(bodyRes.status, 200, '/body must serve the segment body');
    assert.equal(bodyRes.headers['cache-control'], 'no-store', 'a body read must never be cached');
    const flatBody = bodyRes.body.replace(/\s+/g, ' ');
    const anchor = srcTexts[0].replace(/\s+/g, ' ').slice(0, 60);
    assert.ok(flatBody.includes(anchor), '正文必须包含段内第一条消息原文——回读不能只回一小截');
    const resumed = /续读：convledger body/.test(bodyRes.body);
    assert.ok(resumed || bodyRes.body.length >= srcChars * 0.5,
      `正文覆盖不足：源 ${srcChars} 字符渲染 ${bodyRes.body.length}，也没有续读标记`);
    assert.equal((await get(`${S}/body`)).status, 400, 'without ?seg the route must refuse, not guess');
    assert.equal((await get(`${S}/body?seg=S9999`)).status, 404);
    assert.equal((await post(`${S}/body?seg=${seg0.id}`, {})).status, 405, '/body is read-only');
    const longLine = bodyRes.body.split('\n').filter((l) => l.length > 80 && !l.includes('"')).sort((a, b) => b.length - a.length)[0];
    if (longLine) assert.ok(!(await get(`${S}/data.json`)).body.includes(longLine.slice(0, 60)), 'the body must not leak into the route payload');
    const rootData = await get('/data.json');
    assert.equal(rootData.status, 404, '根下不再服务单段会话的数据');
    assert.match(rootData.body, /\/s\//, '旧地址 404 时要指出画布在 /s/<id>/ 下');

    const dv = JSON.parse((await get(`${S}/data.json`)).body);
    assert.equal(typeof dv.meta.lagSec, 'number', 'data.json 必须给出落后秒数，页面才能说清它离源多远');
    assert.ok(dv.meta.lagSec >= 0, '落后秒数不能是负的');
    assert.ok(dv.meta.sourceMtime, '落后秒数要有源的最后写入时刻作依据');
    assert.match(String(dv.meta.projectKey), /^p-[0-9a-f]{12}$/, '会话没给出项目键——画布上的「项目页」入口就无从链起');
    assert.equal(typeof dv.meta.refreshing, 'boolean', 'data.json 要带 refreshing，前台才知道要不要转圈');

    // ---- 写入口：同源 + JSON + Host 三道闸，锚点必须在账本里 ----
    const segW = segments[Math.floor(segments.length / 2)].id;
    assert.equal((await get(`${S}/note`)).status, 405, 'notes are written, never read from the page');
    assert.equal((await post(`${S}/note`, { kind: 'node', seg: segW, title: 'x' }, { origin: 'http://evil.example.com' })).status, 403, 'another origin must not write');
    assert.equal((await post(`${S}/note`, 'kind=node', { 'content-type': 'text/plain' })).status, 415);
    assert.equal((await post(`${S}/note`, '{oops', { 'content-type': 'application/json' })).status, 400);
    assert.equal((await post(`${S}/note`, { kind: 'node', seg: 'S9999', title: 'x' })).status, 400, 'a note must hang on a segment this ledger has');
    const noteRes = await post(`${S}/note`, { kind: 'node', seg: segW, title: '地图上写的一条', body: '人写的补充' }, { origin: 'http://127.0.0.1:8791' });
    assert.equal(noteRes.status, 200, noteRes.body);
    const nj = JSON.parse(noteRes.body);
    assert.equal(nj.ok, true);
    assert.match(nj.note.id, /^N\d{2}$/);
    assert.equal(nj.note.author, 'human');
    assert.equal(nj.note.basis, 'human-note', 'a human note is never verified, by construction');
    const viewAfterNote = JSON.parse((await get(`${S}/data.json`)).body);
    assert.equal(viewAfterNote.meta.humanNotes, 1);
    assert.ok(viewAfterNote.notes.some((n) => n.id === nj.note.id && n.seg === segW));
    assert.ok(!JSON.stringify(viewAfterNote.nodes).includes('人写的补充'), 'notes stay out of the segment nodes');
    assert.equal(readNotes(dir).notes.length, 1);

    assert.equal((await get(`${S}/request`)).status, 405);
    assert.equal((await post(`${S}/request`, { text: '' })).status, 400);
    assert.equal((await post(`${S}/request`, { text: 'x', part: 0 })).status, 400);
    const reqRes = await post(`${S}/request`, { part: 1, from: segW, text: '按地图里提的做' }, { origin: 'http://127.0.0.1:8791' });
    assert.equal(reqRes.status, 200, reqRes.body);
    const rj = JSON.parse(reqRes.body);
    assert.match(rj.request.id, /^R\d{2}$/);
    assert.equal(rj.request.done, false);
    assert.equal(JSON.parse((await get(`${S}/data.json`)).body).meta.requestsPending, 1);
    closeRequest(dir, rj.request.id);
    assert.equal(JSON.parse((await get(`${S}/data.json`)).body).meta.requestsPending, 0, 'closing the request must move the pending count');
  } finally { h.stop(); }
});

test('后台刷新：请求路径不内联 build，视图先回缓存、重算交 worker（PRD-refresh）', async () => {
  // 静态契约：data.json/status.json/sessions.json 都走 refresh 管理器；旧的同步重建已删。
  const mapSrc = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  assert.match(mapSrc, /createRefresh\(\)/, 'hub 要持有一份刷新管理器');
  assert.match(mapSrc, /refresh\.getView\(root, st, rebuildSec,/, 'data.json 要走缓存视图，不内联重建');
  assert.match(mapSrc, /refresh\.getStatus\(root/, 'status.json 要走后台快照');
  assert.match(mapSrc, /searchParams\.get\('force'\)/, '手动刷新要能绕过快照缓存');
  assert.match(mapSrc, /refresh\.getSessions\(root/, 'sessions.json 要走后台快照');
  assert.match(mapSrc, /refresh\.stop\(\)/, 'hub 停时要收掉 worker');
  assert.ok(!/ensureFresh|rebuildOnce/.test(mapSrc), '旧的同步重建（占住事件循环）必须已经删掉');
  const workerFile = new URL('../src/refresh-worker.mjs', import.meta.url);
  assert.ok(fs.existsSync(workerFile), '后台重算要有独立的 worker 入口');
  const workerSrc = fs.readFileSync(workerFile, 'utf8');
  assert.match(workerSrc, /parentPort\.on\('message'/, 'worker 要收主线程派来的任务');
  assert.match(workerSrc, /import \{ indexWindowed \}/, '建账（全量或按片）要在 worker 里跑，不在主线程');
  assert.match(workerSrc, /library:\s*sessions/, 'status job 必须复用同一份会话库，不能重复全量计算');
  assert.doesNotMatch(mapSrc, /import \{[^}]*\b(projectsOf|projectLive|projectExperience|projectProfile|memoryDue|statusSnapshot|libraryOf|usageReport)\b/,
    '主线程不许再 import 全库重活（2026-11-13 卡死根因）');
  const refreshSrc = fs.readFileSync(new URL('../src/refresh.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(refreshSrc, /import \{[^}]*\b(statusSnapshot|libraryOf|usageReport)\b/,
    '刷新管理器不许留「worker 起不来就内联算一遍」的兜底');
  assert.match(refreshSrc, /detectRunningHostsAsync/, '首屏进程探测必须异步，不能阻塞磁盘快照返回');
  assert.doesNotMatch(refreshSrc, /detectRunningHosts\(/, '刷新管理器不许再同步扫进程');
  const statusSrc = fs.readFileSync(new URL('../src/status.mjs', import.meta.url), 'utf8');
  assert.match(statusSrc, /export function detectRunningHostsAsync/, '宿主进程探测要有异步入口');

  // 行为契约：冷开即画、缓存命中零重算、人写层内联补、模型层变化先回旧的再后台换。
  const { createRefresh } = await import('../src/refresh.mjs');
  const root = fixture('refresh');
  const dir = writeStore(root, built);
  for (const f of ['notes.json', 'requests.jsonl']) fs.rmSync(`${dir}/${f}`, { force: true });
  const mgr = createRefresh();
  const st = { dir, lastError: null };
  try {
    const a = mgr.getView(root, st, 0);
    assert.equal(a.refreshing, false, '冷开（rebuild 0）不该标 refreshing');
    assert.ok(a.payload.nodes.length > 0, '冷开就要给出完整结构——store 里本来就有');
    const b = mgr.getView(root, st, 0);
    assert.equal(b.payload, a.payload, '缓存命中要回同一份 payload，不重算');
    // 绕过 hub 直接写请求（closeRequest/appendRequest 那条路）：内联补，当场新鲜，不派 worker
    appendRequest(dir, { text: '后台刷新测试的一条请求' });
    const c = mgr.getView(root, st, 0);
    assert.equal(c.refreshing, false, '人写层变化不该派后台 worker');
    assert.equal(c.payload.meta.requestsPending, 1, '绕过 hub 写请求也要当场看得见');
    // 模型层变化：先回上一次真实构建 + refreshing=true，后台 worker 重算后原子换缓存
    const ledgerFile = `${dir}/ledger.json`;
    const led = JSON.parse(fs.readFileSync(ledgerFile, 'utf8'));
    const oldBuiltAt = led.builtAt;
    led.builtAt = new Date(Date.parse(oldBuiltAt) + 60000).toISOString();
    fs.writeFileSync(ledgerFile, JSON.stringify(led));
    const d = mgr.getView(root, st, 0);
    assert.equal(d.refreshing, true, '模型层一变就要标 refreshing，交后台重算');
    assert.equal(d.payload.meta.builtAt, oldBuiltAt, '后台没算完前先回上一次真实构建，前台不阻塞');
    let e = d;
    for (let i = 0; i < 150 && e.refreshing; i++) { await new Promise((r) => setTimeout(r, 20)); e = mgr.getView(root, st, 0); }
    assert.equal(e.refreshing, false, '后台重算要在有限时间内完成');
    assert.equal(e.payload.meta.builtAt, led.builtAt, '算完后缓存要原子换成新构建');
  } finally { mgr.stop(); fs.rmSync(root, { recursive: true, force: true }); }
});

test('App 冷开先回磁盘快照，真实校准仍在后台（PRD-refresh §六）', async () => {
  const { createRefresh, appRevision } = await import('../src/refresh.mjs');
  const revisionBase = { groups: [{ sessions: [{ id: 's', idleMin: 1, lastWriteAt: '2026-11-28T00:00:00.000Z' }] }] };
  assert.equal(appRevision({ at: 'a' }, revisionBase), appRevision({ at: 'b' }, { groups: [{ sessions: [{ id: 's', idleMin: 2, lastWriteAt: '2026-11-28T00:00:00.000Z' }] }] }), '相对分钟数变化不该让整份会话清单失效');
  assert.notEqual(appRevision({}, revisionBase), appRevision({}, { groups: [{ sessions: [{ id: 's', idleMin: 1, lastWriteAt: '2026-11-28T00:01:00.000Z' }] }] }), '源写入时间变化必须让会话清单失效');
  const root = fixture('refresh-disk');
  writeStore(root, built);
  const first = createRefresh();
  try {
    let a = await first.getSessions(root);
    for (let i = 0; i < 300 && a.refreshing; i++) { await new Promise((r) => setTimeout(r, 20)); a = await first.getSessions(root); }
    assert.equal(a.payload.counts.sessions, 1, '首轮后台快照要落盘');
    assert.ok(fs.existsSync(`${root}/../state/app-snapshot.json`), '真实 App 快照要持久化');
  } finally { first.stop(); }
  const second = createRefresh();
  try {
    const b = await second.getSessions(root);
    assert.equal(b.payload.counts.sessions, 1, '新进程第一次请求就要拿到上一份真实快照');
    assert.equal(b.refreshing, true, '磁盘快照必须标正在校准，不能冒充最新');
    let c = b;
    for (let i = 0; i < 300 && c.refreshing; i++) { await new Promise((r) => setTimeout(r, 20)); c = await second.getSessions(root); }
    assert.equal(c.refreshing, false, '后台校准要能结束');
  } finally { second.stop(); fs.rmSync(root, { recursive: true, force: true }); }
});

test('懒建账契约：廉价画像不调 libraryOf、打开即建占位、未建账标灰、画布认 building（PRD-load）', async () => {
  // 静态：画像扫描廉价化（criterion 5）——只读已建账 ledger 头＋stat，不跑 outstandingFor、不扫宿主目录。
  const profSrc = fs.readFileSync(new URL('../src/profile-auto.mjs', import.meta.url), 'utf8');
  // 判据是「不 import/调用」，注释里解释为什么不调它不算违规——只查真的 import 与调用。
  assert.ok(!/import\s+[^;]*\blibraryOf\b/.test(profSrc) && !/\blibraryOf\s*\(/.test(profSrc), 'profileDue 不许 import/调用 libraryOf（那会逐会话 outstandingFor）');
  assert.ok(!/listSessions|sourceIndex/.test(profSrc), 'profileDue 不扫宿主源目录，只读已建账 ledger');
  assert.match(profSrc, /ledger\.json/, '廉价画像扫描读每个已建账 ledger.json');
  assert.match(profSrc, /source\.jsonl/, 'lastWriteAt 回落归档，与 library.statusOf 同一条链');

  // 静态：Stop 顺序契约＋活跃集门控（criterion 6）——收尾/补账组装在画像之前。
  const hookSrc = fs.readFileSync(new URL('../hooks/ledger-brief.mjs', import.meta.url), 'utf8');
  const iClose = hookSrc.indexOf('closeoutFor(sid, input.transcript_path');
  const iSum = hookSrc.indexOf('summariseFor(sid, input.transcript_path');
  const iProf = hookSrc.indexOf('profileDue(STORE)');
  assert.ok(iClose > -1 && iSum > -1 && iProf > -1, 'Stop 组装要含收尾/补账/画像三段');
  assert.ok(iClose < iProf && iSum < iProf, '当前会话先收尾/补账、后画像（顺序契约）');
  assert.match(hookSrc, /function currentIsLive/, 'Stop 补账要有活跃集门控');
  assert.match(hookSrc, /idle-session/, 'idle 当前会话跳过补账催办');
  assert.match(hookSrc, /closeout-error-deferred/, '后台补账正在跑时，旧失败结果要延后到本轮写完再报');
  assert.match(hookSrc, /const running = closeoutLocks\(STORE\)\.some\(\(x\) => x\.session === String\(sid\)\.slice\(0, 8\)\)/, '用同一会话的补账锁判断是否在跑');

  // 静态：未建账廉价条目＋默认 store 守卫（criterion 3）。
  const libSrc = fs.readFileSync(new URL('../src/library.mjs', import.meta.url), 'utf8');
  assert.match(libSrc, /built: false/, '未建账条目标 built:false');
  assert.match(libSrc, /organize: null/, '未建账条目不算整理度');
  assert.match(libSrc, /isDefaultStore\(root\)/, '只有默认 store 才扫宿主列未建账（夹具关得住真机）');

  // 静态：画布处理 building 占位（criterion 7）。
  const atlasSrc = fs.readFileSync(new URL('../web/atlas.js', import.meta.url), 'utf8');
  assert.match(atlasSrc, /v\.meta\.building/, '画布要认 building 占位，不 adopt 空图');
  assert.match(atlasSrc, /正在建账/, 'building 时显示正在建账骨架');

  // 行为：打开未建账会话＝后台建账＋占位，建完出真视图（criterion 4）。
  const { createRefresh } = await import('../src/refresh.mjs');
  const root = fixture('load-open');
  const srcDir = `${root}/host`;
  fs.mkdirSync(srcDir, { recursive: true });
  const sid = 'opensession0001';
  const src = `${srcDir}/${sid}.jsonl`;
  fs.writeFileSync(src, headLines(FILE, 262144).join('\n') + '\n');
  const dir = `${root}/${sid}`;
  const mgr = createRefresh();
  const st = { dir, id: sid, sourceFile: src, lastError: null };
  try {
    const a = mgr.getView(root, st, 0);
    assert.equal(a.payload.meta.building, true, '冷开无 ledger 要回 building 占位');
    assert.equal(a.refreshing, true, '占位标 refreshing，前台转圈不阻塞');
    assert.deepEqual(a.payload.steps, [], '占位是空结构，前台不崩');
    assert.ok(!fs.existsSync(`${dir}/ledger.json`), '主线程绝不内联 build');
    let v = a;
    for (let i = 0; i < 250 && v.payload.meta.building; i++) { await new Promise((r) => setTimeout(r, 20)); v = mgr.getView(root, st, 0); }
    assert.ok(fs.existsSync(`${dir}/ledger.json`), 'worker 要把账建出来落盘');
    assert.ok(!v.payload.meta.building, '建完不再标 building');
    assert.ok(v.payload.nodes.length > 0, JSON.stringify({ freshness: v.freshness, error: st.lastError, meta: v.payload.meta }));
  } finally { mgr.stop(); fs.rmSync(root, { recursive: true, force: true }); }
});

test('自动建账 sweep 三档：active 只建 live、off 一个不建、all 建全部，封顶 cap（PRD-load §2.2）', () => {
  const base = fixture('load-sweep');
  const home = `${base}/home`;
  const projDir = `${home}/.qoder/projects/fixture`;
  fs.mkdirSync(projDir, { recursive: true });
  // opencode 适配器的根是 TOOL/out/opencode（不随 HOME 走）：用 CONVLEDGER_OPENCODE_OUT
  // 指到空夹具目录，否则真机几十段投影会漏进 sweep 候选。
  const ocEmpty = `${base}/oc-empty`;
  fs.mkdirSync(ocEmpty, { recursive: true });
  const body = headLines(FILE, 262144).join('\n') + '\n';
  assert.ok(Buffer.byteLength(body) > 20000, '夹具源要 >20KB 才进 sweep 候选');
  const liveSid = 'livesession0001', idleSid = 'idlesession0001';
  fs.writeFileSync(`${projDir}/${liveSid}.jsonl`, body);
  fs.writeFileSync(`${projDir}/${idleSid}.jsonl`, body);
  const old = new Date(Date.now() - 40 * 60000);
  fs.utimesSync(`${projDir}/${idleSid}.jsonl`, old, old);

  // sweepJob 用 listSessions()（宿主根现在惰性读 *_CONFIG_DIR）：子进程把 HOME/USERPROFILE
  // 与三个 *_CONFIG_DIR 全部指到夹具家、CONVLEDGER_OPENCODE_OUT 指到空目录。父进程可能带着
  // 宿主注入的 WORKBUDDY_CONFIG_DIR=<真机目录>，不显式覆盖就会把真机几百段对话漏进候选。
  const refreshUrl = pathToFileURL(`${tools}/src/refresh.mjs`).href;
  const script = `${base}/sweep-probe.mjs`;
  fs.writeFileSync(script, [
    "import fs from 'node:fs';",
    "import path from 'node:path';",
    `import { createRefresh } from '${refreshUrl}';`,
    "const [storeRoot, mode, cap] = process.argv.slice(2);",
    "const mgr = createRefresh();",
    "mgr.sweep(storeRoot, { mode, liveMin: 15, cap: Number(cap) });",
    "await mgr.getStatus(storeRoot);",   // worker 串行：status 排在 sweep 后，resolve 即 sweep 已完成
    "const built = fs.existsSync(storeRoot) ? fs.readdirSync(storeRoot).filter((d) => fs.existsSync(path.join(storeRoot, d, 'ledger.json'))) : [];",
    "mgr.stop();",
    "process.stdout.write(JSON.stringify({ built }));",
  ].join('\n') + '\n');
  const run = (mode, cap) => {
    const storeRoot = `${base}/store-${mode}`;
    fs.mkdirSync(storeRoot, { recursive: true });
    const r = spawnSync(process.execPath, [script, storeRoot, mode, String(cap)], {
      cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, HOME: home, USERPROFILE: home, CONVLEDGER_OPENCODE_OUT: ocEmpty,
        QODER_CONFIG_DIR: `${home}/.qoder`, CLAUDE_CONFIG_DIR: `${home}/.claude`,
        WORKBUDDY_CONFIG_DIR: `${home}/.workbuddy` },
    });
    assert.equal(r.status, 0, `sweep ${mode} 子进程退出 ${r.status}：${r.stderr}`);
    return JSON.parse(r.stdout).built.sort();
  };
  try {
    assert.deepEqual(run('off', 10), [], 'off 模式一个都不建');
    assert.deepEqual(run('active', 1), [liveSid], 'active 只建 live 那段，idle 旧对话不建');
    assert.deepEqual(run('all', 10), [idleSid, liveSid].sort(), 'all 模式建全部未建账（旧行为）');
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('Stop 活跃集门控：idle 旧会话不催补账，live 会话才进补账（PRD-load §2.5）', () => {
  const base = fixture('load-idle');
  const SID = 'idlesession0001';
  const src = `${base}/projects/fixture/${SID}.jsonl`;
  fs.mkdirSync(`${base}/projects/fixture`, { recursive: true });
  // 用合成源，不切真实会话：那段 Qoder 会话开头 8KB 里带 convledger-internal 哨兵，
  // hook 会把它当成「本工具自己派的后台会话」直接静默退出，永远走不到 idle 门控。
  fs.writeFileSync(src, synthLines(SID, 8, 'D:/fixture/idle'), 'utf8');
  const store = `${base}/store`;
  fs.mkdirSync(`${store}/${SID}`, { recursive: true });
  // 没有 cwd → closeoutFor 跳过（no-cwd），正好落到补账门控那一段；segments 空 → 无综述欠项。
  fs.writeFileSync(`${store}/${SID}/ledger.json`, JSON.stringify({ sessionId: SID, runner: 'qoder', sourceFile: src, segments: [] }));
  const env = { ...process.env, QODER_CONFIG_DIR: base, WORKBUDDY_CONFIG_DIR: `${base}/nowb`, CONVLEDGER_HOOK_STORE: store, CONVLEDGER_HOOK_LOG: `${base}/log.jsonl` };
  const hook = () => spawnSync(process.execPath, ['hooks/ledger-brief.mjs'], {
    cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env,
    input: JSON.stringify({ hook_event_name: 'Stop', session_id: SID, transcript_path: src, cwd: 'D:/fixture/idle', stop_hook_active: false }),
  });
  const lastReason = () => {
    const rows = fs.readFileSync(`${base}/log.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    return rows[rows.length - 1].reason ?? '';
  };
  try {
    const old = new Date(Date.now() - 40 * 60000);
    fs.utimesSync(src, old, old);
    const idle = hook();
    assert.equal(idle.status, 0, idle.stderr);
    assert.equal(idle.stdout, '', 'idle 旧会话不该催补账');
    assert.match(lastReason(), /idle-session/, 'idle 当前会话要标明跳过补账');

    const now = new Date();
    fs.utimesSync(src, now, now);
    const live = hook();
    assert.equal(live.status, 0, live.stderr);
    assert.ok(!/idle-session/.test(lastReason()), 'live 会话不该被 idle 门控挡下');
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('hub：一个端口服务所有会话，/health 只报 hub，同端口不重复起', async () => {
  // 单独一条：上面那条走的是正文/闸门，它红在成本上时不该把 hub 语义一起埋掉。
  const root = fixture('map-port');
  fs.rmSync(root, { recursive: true, force: true });
  writeStore(root, built);
  const otherRoot = fixture('map-other');
  fs.rmSync(otherRoot, { recursive: true, force: true });
  fs.mkdirSync(`${otherRoot}`, { recursive: true });
  // 第二段会话放进同一个 store：hub 的多会话＝同一端口下两个路径，不是两个端口。
  fs.mkdirSync(`${root}/other-session-0001`, { recursive: true });
  fs.writeFileSync(`${root}/other-session-0001/ledger.json`, JSON.stringify({ sessionId: 'other-session-0001', sourceFile: `${otherRoot}/gone.jsonl`, cwd: 'D:/elsewhere', segments: [] }));

  let hubKey = null;
  const get = (port, path, extra = {}) => new Promise((res, rej) => {
    http.get({ host: '127.0.0.1', port, path, headers: { ...(hubKey ? { 'x-hub-key': hubKey } : {}), ...extra } }, (x) => {
      let b = ''; x.on('data', (d) => { b += d; }); x.on('end', () => res({ status: x.statusCode, body: b, headers: x.headers }));
    }).on('error', rej);
  });

  const h = await serveMap({ root, port: 8792, rebuildSec: 0 });
  hubKey = h.token;
  try {
    const health = JSON.parse((await get(8792, '/health')).body);
    // 少一个字段，复用判定就会认错人——这些是 hub 协议的接口，不是展示文案
    assert.equal(health.ok, true);
    assert.equal(health.hub, true, 'hub 的 /health 必须自报家门');
    assert.equal(health.port, 8792);
    assert.equal(health.pid, process.pid);
    assert.equal(health.session, undefined, '/health 不报会话——会话由路径决定');

    // 门禁钥匙要单独落盘：hub.json 退出时会删，token 跟着没就会每次重启换钥匙、老窗口转圈。
    const tokenFile = path.join(path.dirname(root), 'hub-token');
    assert.equal(fs.readFileSync(tokenFile, 'utf8').trim(), h.token, 'token 必须写进 out/hub-token');
    // 老窗口带着上一任 cookie 再访问 ?k=新钥匙：必须覆盖 cookie，否则 /app.js 继续 403。
    const stale = await get(8792, `/app?k=${h.token}`, { cookie: `hubk=${'0'.repeat(48)}` });
    assert.match(String(stale.headers['set-cookie'] || ''), new RegExp(`hubk=${h.token}`),
      '带 ?k= 的响应要刷新旧 cookie');
    // setup 侧也要优先读专用钥匙文件
    assert.match(fs.readFileSync(new URL('../src/setup.mjs', import.meta.url), 'utf8'), /'out', 'hub-token'/,
      'readHubToken 先读 out/hub-token');
    // app.js 被门禁挡住时，启动页不能永远一个样子
    assert.match(fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8'), /连接超时/, '启动页要有时限提示');

    const self = JSON.parse((await get(8792, `/s/${ledger.sessionId}/health`)).body);
    assert.equal(self.session, ledger.sessionId, '/s/<id>/health 必须报出这段会话的 id');
    assert.equal(self.runner, ledger.runner);
    assert.equal(self.cwd, ledger.cwd);
    assert.equal(self.segments, segments.length);
    assert.equal(self.archive.exists, true, '画布启动即归档，/s/<id>/health 要能看见');
    assert.ok(self.archive.bytes > 0);

    const other = JSON.parse((await get(8792, '/s/other-session-0001/health')).body);
    assert.equal(other.session, 'other-session-0001', '同一端口要能同时服务第二段会话');

    // 项目任务入口：/p/<键>/ 只读页 + /projects.json 清单（与会话用同一套 Host 限制）
    const pkey = projectKey(built.ledger.cwd);
    const pst = createState(pkey);
    pst.milestones.push({ id: 'PM001', short: '夹具', title: '夹具', goal: '', scopeBasis: { kind: 'approved-plan' } });
    pst.tasks.push({
      id: 'PT001', revision: 1, milestoneId: 'PM001', dependsOn: [], scopeBasis: { kind: 'user-request', ref: 'R' },
      short: '夹具任务', title: '夹具任务', goal: '', status: 'active', result: null, remaining: '欠一项',
      blocker: null, nextAction: null, acceptance: [{ id: 'A1', condition: '页面可读', required: true, kind: 'artifact', result: 'fail', evidence: [{ session: ledger.sessionId, line: 1, note: '源行' }] }],
      evidence: [], actor: null, sourceSessions: [ledger.sessionId],
      occurredAt: null, recordedAt: '2026-10-29T00:00:00.000Z',
    });
    writeState(root, pkey, pst);
    const plist = JSON.parse((await get(8792, '/projects.json')).body);
    assert.ok(plist.projects.some((p) => p.key === pkey), '/projects.json 没列出有任务状态的项目');
    assert.ok(Array.isArray(plist.rootKeys) && plist.rootKeys.includes(pkey), '/projects.json 要把根项目键带给架构路线图');
    assert.ok(plist.membersByKey && pkey in plist.membersByKey, '/projects.json 要保留每个项目的会话成员表');
    const ppage = await get(8792, `/p/${pkey}/`);
    assert.equal(ppage.status, 200);
    assert.match(ppage.body, /夹具任务/, '项目页要带出任务');
    const pageScripts = [...ppage.body.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)];
    assert.ok(pageScripts.length >= 3, '项目页要有数据与运行脚本');
    assert.doesNotThrow(() => new Function(pageScripts.at(-1)[1]), '生成后的内联脚本必须可被浏览器解析');
    assert.match(pageScripts.at(-1)[1], /lastIndexOf\('\['\)/, '正文来源引用要按方括号解析，不能把正则转义吃掉');
    assert.match(pageScripts.at(-1)[1], /current = '错误'/, '错误计数标题要归到错误组');
    assert.match(pageScripts.at(-1)[1], /open\(task\.slice\(2\)\)/, '正文任务引用要剥掉 P: 前缀再选中 DOM 任务');
    assert.match(ppage.body, /未归里程碑/, '没有里程碑归属的任务也必须留在执行组');
    assert.match(ppage.body, /project-nav\{order:5;flex-basis:100%;min-width:0;max-width:100%/, '窄屏导航不能撑出视口');
    assert.match(ppage.body, /project-nav button\{padding:4px 6px;font-size:12px\}/, '窄屏六个导航要压缩到一屏');
    assert.match(ppage.body, /data-lv="overview"/, '项目页要带四档切换');
    assert.match(ppage.body, /返回会话/, '项目页要留一条回会话画布的路');
    assert.match(ppage.body, /back-session/, '回会话的链接要有稳定的类名（样式与测试都靠它）');
    assert.match(ppage.body, /setInterval\(function/, '项目页要定时轮询自己，不然新任务永远看不见');
    assert.match(ppage.body, /\/data\.json/, '轮询读的是 /p/<键>/data.json');
    assert.match(ppage.body, /会话实时/, '项目页要有一块「会话实时」，不能只列已收尾的任务');
    assert.match(ppage.body, /每 5 秒/, '实时卡要标明刷新节奏');
    assert.match(ppage.body, /收尾后更新/, '任务模型要标明只在收尾同步后更新');
    assert.match(ppage.body, /livebox/, '会话实时要有稳定的容器，轮询才能原地重画');
    assert.match(ppage.body, /liveSig/, '轮询要比较会话实时位，步数变了也得重画');
    assert.match(ppage.body, /contextSig/, '上下文生成或缓存失效后也要刷新六组视图');
    for (const section of ['overview', 'content', 'rules', 'errors', 'execution', 'sources']) {
      assert.match(ppage.body, new RegExp(`data-section="${section}"`), `项目页缺少 ${section} 导航`);
      assert.match(ppage.body, new RegExp(`id="panel-${section}" data-panel="${section}"`), `项目页缺少 ${section} 面板`);
    }
    assert.match(ppage.body, /body\.dataset\.section = active/, '切换组时要同步 body 状态，缩放与嵌入样式才有依据');
    assert.match(ppage.body, /panel\.hidden = name !== active/, '六组同一时间只显示一组');
    assert.match(ppage.body, /function contextStatus\(\)/, '上下文必须区分有效、缺失、过期与失败');
    assert.match(ppage.body, /context\.validation && context\.validation\.ok !== true/, '校验失败不能冒充可读上下文');
    assert.match(ppage.body, /function evidenceLink/, '任务与验收证据要有来源链接');
    assert.match(ppage.body, /line=.*evidenceLink|evidenceLink[\s\S]*?line=/, '证据链接要带源行号');
    assert.match(ppage.body, /真实计费未测/, '启发式估算不能冒充真实宿主 tokenizer');
    assert.match(ppage.body, /id="insights"/, '项目页要有项目经验的位置');
    assert.match(ppage.body, /id="zproject"/, '项目区要有独立标题');
    assert.match(ppage.body, /经验 · 按阶段/, '经验块要按阶段收拢');
    assert.match(ppage.body, /项目经验与规则/, '项目区要放项目级经验与规则');
    assert.match(ppage.body, /维度覆盖/, '画像卡要显示目标/边界/验收等维度覆盖');
    const pdata = JSON.parse((await get(8792, `/p/${pkey}/data.json`)).body);
    assert.ok('live' in pdata, '项目页 data.json 必须带会话实时，而不只是任务模型');
    assert.ok('insights' in pdata, 'data.json 必须带经验与画像，5 秒轮询才能刷新');
    assert.ok('context' in pdata && 'contextCache' in pdata, 'data.json 必须带单项目上下文与缓存状态');
    assert.deepEqual(pdata.tasks, projectView(pst).tasks, 'HTTP 任务投影必须与共享领域投影逐字段一致');
    assert.deepEqual(pdata.scopeCounts, projectView(pst).scopeCounts, 'HTTP 范围计数必须与共享投影一致');
    assert.equal(pdata.tasks[0].acceptance[0].evidence[0].line, 1);
    assert.ok(Array.isArray(pdata.context.sources) && pdata.context.sources.length, '项目页来源表必须由上下文生成器提供');
    const firstSource = pdata.context.sources[0];
    const sourceId = firstSource.id;
    const sourcePage = await get(8792, `/p/${pkey}/source/${sourceId}`);
    if (firstSource.kind === 'doc') {
      assert.equal(sourcePage.status, 200, '文档来源入口必须可点开');
      assert.ok(sourcePage.body.length > 0);
    } else {
      assert.equal(sourcePage.status, 302, '非文档来源入口必须跳到真实详情');
      assert.match(sourcePage.headers.location, /^\/(?:s|p|app)(?:\/|\?|#|$)/);
    }
    const internalSource = pdata.context.sources.find((s) => s.kind !== 'doc');
    if (internalSource) {
      const jumped = await get(8792, `/p/${pkey}/source/${internalSource.id}`);
      assert.equal(jumped.status, 302, '非文档来源要跳转到真实详情');
      assert.match(jumped.headers.location, /^\/(?:s|p|app)(?:\/|\?|#|$)/);
    }
    assert.equal((await get(8792, `/p/${pkey}/source/D999`)).status, 404);
    assert.ok(pdata.insights && Array.isArray(pdata.insights.experience.groups), '经验要有分组结构');
    assert.ok(pdata.insights.profile && pdata.insights.profile.project && pdata.insights.profile.user, '画像要带两张表的条目');
    assert.ok(pdata.live.ok && pdata.live.members >= 1, '有会话的项目要带出成员');
    assert.equal((await get(8792, `/p/${pkey}/data.json`)).status, 200);
    assert.equal((await get(8792, '/p/p-000000000000/')).status, 404);
    const noSessionKey = 'p-000000000001';
    writeState(root, noSessionKey, createState(noSessionKey));
    const noSessionData = JSON.parse((await get(8792, `/p/${noSessionKey}/data.json`)).body);
    assert.equal(noSessionData.live.ok, false, '没有对应会话的项目如实为空，不编步号');
    // 有会话、但还没跑过收尾的项目：给一个可读的空状态页，而不是纯文本 404
    const emptyKey = projectKey('D:/elsewhere');
    const ep = await get(8792, `/p/${emptyKey}/?from=${encodeURIComponent(`/s/${ledger.sessionId}/`)}`);
    assert.equal(ep.status, 200, '有会话但没任务状态的项目必须返回可读页面，不是裸 404');
    assert.match(ep.body, /还没有任务状态/, '空状态页要说清为什么空');
    assert.match(ep.body, /sync --prepare/, '空状态页要给生成任务状态的命令');
    assert.match(ep.body, /back-session/, '空状态页也要有回会话的入口');
    assert.match(ep.body, /打开会话库/, '空状态页要能回会话库');
    assert.match(ep.body, /\/s\/other-session-0001\//, '空状态页要能点进项目里的会话');
    assert.equal((await get(8792, '/p/p-000000000000/')).headers['content-type'].includes('text/html'), true, '未知项目也要给带导航的 HTML');

    const again = await serveMap({ root, port: 8792, rebuildSec: 0 });
    assert.equal(again.reused, true, 'hub 已在同一端口上跑着却不复用——那会让一次会话开出第二个服务');
    again.stop();

    // 端口被别的程序占着：不许悄悄换端口，地址稳定优先
    const plain = http.createServer((q, s2) => { s2.writeHead(200, { 'content-type': 'application/json' }); s2.end('{"ok":true}'); });
    await new Promise((r) => plain.listen(8793, '127.0.0.1', r));
    await assert.rejects(
      () => serveMap({ root, port: 8793, rebuildSec: 0 }),
      /不是本工具的 hub/,
      '端口被非 hub 服务占着时换端口或静默失败都会让地址失去意义',
    );
    await new Promise((r) => plain.close(r));
  } finally { h.stop(); }
});

// 项目页的「会话实时」：任务模型要收尾才更新，这一步不能等 sync；但只读账本，不编任务。
test('项目页的会话实时：报最近一步与未收尾字节，不碰任务状态', () => {
  const base = fixture('project-live');
  const root = `${base}/store`;
  writeStore(root, built);
  const key = projectKey(built.ledger.cwd);
  const state = createState(key);
  const live = projectLive(root, key, state);
  assert.equal(live.ok, true, '有对应会话账本时项目实时必须成立');
  assert.equal(live.session.id, built.ledger.sessionId);
  assert.ok(live.step && live.step.n > 0, '最近主线步必须从账本现读');
  assert.equal(live.pendingBytes, live.sourceBytes, '没有 checkpoint 时必须把整段源算作未收尾，不能假装已同步');
  state.checkpoints = { [built.ledger.sessionId]: { analyzedThrough: live.sourceBytes } };
  const done = projectLive(root, key, state);
  assert.equal(done.pendingBytes, 0, '已分析到源尾时应收敛为 0');
  assert.equal(done.session.id, live.session.id, '实时块只读会话，不因为 checkpoint 变化就换会话');
  fs.rmSync(base, { recursive: true, force: true });
});

test('当前会话解析：同 cwd 优先、--session 最高、源没了仍认账本', () => {
  const base = fixture('current');
  fs.rmSync(base, { recursive: true, force: true });
  fs.mkdirSync(`${base}/src`, { recursive: true });
  const store = `${base}/store`;
  const sidA = 'aaaa1111-0000-0000-0000-000000000000';
  const sidB = 'bbbb2222-0000-0000-0000-000000000000';
  const sidC = 'cccc3333-0000-0000-0000-000000000000';
  const mkLedger = (id, cwd) => {
    fs.mkdirSync(`${store}/${id}`, { recursive: true });
    fs.writeFileSync(`${store}/${id}/ledger.json`, JSON.stringify({ sessionId: id, cwd, segments: [], sourceFile: `${base}/src/${id}.jsonl` }));
  };
  mkLedger(sidA, 'D:/work/a');
  mkLedger(sidB, 'D:/work/b');
  mkLedger(sidC, 'D:/work/c');            // 只有账本，源已经被运行器清掉
  const srcOf = (id, cwd) => {
    const f = `${base}/src/${id}.jsonl`;
    fs.writeFileSync(f, JSON.stringify({ type: 'workspace-directories', directories: [cwd] }) + '\n');
    return f;
  };
  // listSessions 的形状：mtime 倒序。B 比 A 新——同 cwd 的 A 仍然该赢。
  const rows = [
    { sessionId: sidB, file: srcOf(sidB, 'D:/work/b'), runner: 'qoder', mtime: '2026-10-02T00:00:00.000Z' },
    { sessionId: sidA, file: srcOf(sidA, 'D:/work/a'), runner: 'qoder', mtime: '2026-10-01T00:00:00.000Z' },
  ];
  const r1 = resolveCurrent({ root: store, cwd: 'd:\\WORK\\a\\', sessions: rows });
  assert.equal(r1.sessionId, sidA, '同工作目录的会话没被选中（大小写、反斜杠、尾斜杠都要归一）');
  assert.equal(r1.reason, 'cwd');
  const r2 = resolveCurrent({ root: store, cwd: 'D:/work/a', preferred: 'bbbb', sessions: rows });
  assert.equal(r2.sessionId, sidB, '--session 必须压过 cwd');
  assert.equal(r2.reason, 'preferred');
  const r3 = resolveCurrent({ root: store, cwd: 'D:/nowhere', sessions: rows });
  assert.equal(r3.sessionId, sidB, '没有同 cwd 的会话时该退到最新写入的那段');
  assert.equal(r3.reason, 'newest');
  const r4 = resolveCurrent({ root: store, cwd: 'D:/work/a', preferred: 'cccc', sessions: rows });
  assert.equal(r4.sessionId, sidC, '源没了但账本还在的会话也要认——画布靠最后一次构建＋归档继续服务');
  assert.equal(r4.sourceMissing, true);
  assert.equal(r4.file, null);
  assert.match(resolveCurrent({ root: store, cwd: 'D:/work/a', preferred: 'nope', sessions: rows }).error, /没有以 nope 开头/);
  // 文件头就是 cwd 的 runner（不建账也能判）；只有大日志才走这条快路径
  const headFile = `${base}/src/head-only.jsonl`;
  fs.writeFileSync(headFile, JSON.stringify({ type: 'message', cwd: 'D:/work/wb' }) + '\n');
  assert.equal(cwdFromHead(headFile), 'D:/work/wb');
});

test('归档：画布服务过的会话即使源被清掉，正文与锚点仍可回源（并声明读自归档）', () => {
  const base = fixture('archive');
  fs.rmSync(base, { recursive: true, force: true });
  fs.mkdirSync(`${base}/src`, { recursive: true });
  const file = `${base}/src/arch-fixture-0001.jsonl`;
  const user = (n, t) => ({ timestamp: `2026-01-01T00:0${n}:00.000Z`, type: 'user', humanInput: true, message: { role: 'user', content: [{ type: 'text', text: t }] } });
  const asst = (n, t) => ({ timestamp: `2026-01-01T00:0${n}:30.000Z`, type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: t }] } });
  const lines = [
    JSON.stringify({ type: 'workspace-directories', directories: ['D:/fixture/arch'] }),
    JSON.stringify(user(1, '归档夹具：第一句')),
    JSON.stringify(asst(1, '第一句的回话')),
    JSON.stringify(user(2, '归档夹具：第二句')),
    JSON.stringify(asst(2, '第二句的回话')),
  ];
  fs.writeFileSync(file, lines.join('\n') + '\n');
  const b = build(file, { storeRoot: `${base}/store` });
  const dir = writeStore(`${base}/store`, b);
  const L = loadLedger(`${base}/store`, b.sessionId).ledger;
  assert.ok(L.archiveFile, '建账时没记下归档路径——源被清掉后就没法回落了');

  const a1 = syncArchive(dir, file);
  assert.equal(a1.bytes, fs.statSync(file).size, '首次归档必须逐字等于源');
  fs.appendFileSync(file, JSON.stringify(user(3, '归档夹具：第三句')) + '\n');
  const a2 = syncArchive(dir, file);
  assert.equal(a2.bytes, fs.statSync(file).size, '增量归档没跟上源');
  // 半行冻在最后一个换行：冻进去 readJsonl 就多一条 unparseable
  fs.appendFileSync(file, '{"type":"user","humanInput":true,"message":{"role":"user","content":[{"type":"text","text":"半行');
  const a3 = syncArchive(dir, file);
  assert.equal(a3.bytes, a2.bytes, '半行被写进了归档');
  assert.ok(fs.readFileSync(`${dir}/source.jsonl`, 'utf8').startsWith(lines[0]), '归档头部被改写——它只能是源的逐字镜像');

  fs.rmSync(file);                       // 运行器把源日志清了
  const ef = effectiveSource(L);
  assert.equal(ef.archived, true, '源没了却没回落到归档');
  assert.ok(String(ef.file).endsWith('/source.jsonl'));
  const c1 = checkAnchor(L, L.segments[0]);
  assert.equal(c1.ok, true, '归档里的字节和建账时不一致');
  assert.equal(c1.archived, true, '校验的是归档，结果里必须标出来');
  const body = renderBody(L, resolveSegments(L, 'all'), {}).text;
  assert.match(body, /读自账本归档/, '正文没说清楚读的是归档');
  assert.match(body, /第一句/);
  assert.equal(searchLedger(L, '第一句').archived, true);
  assert.equal(archiveState(dir).exists, true, '源没了，归档也不许跟着消失');
});

test('归档审计：宿主清掉源日志的会话被点名，卸载不再冒充「全是派生数据」', () => {
  const base = fixture('archive-audit');
  fs.rmSync(base, { recursive: true, force: true });
  fs.mkdirSync(`${base}/src`, { recursive: true });
  const mk = (stem, n, serve = true) => {
    const file = `${base}/src/${stem}.jsonl`;
    const lines = [
      JSON.stringify({ type: 'workspace-directories', directories: ['D:/fixture/audit'] }),
      JSON.stringify({ timestamp: `2026-01-01T00:0${n}:00.000Z`, type: 'user', humanInput: true, message: { role: 'user', content: [{ type: 'text', text: `${stem} 第一句` }] } }),
      JSON.stringify({ timestamp: `2026-01-01T00:0${n}:30.000Z`, type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: '回话' }] } }),
    ];
    fs.writeFileSync(file, lines.join('\n') + '\n');
    const b = build(file, { storeRoot: `${base}/store` });
    const dir = writeStore(`${base}/store`, b);
    if (serve) syncArchive(dir, file);   // 只有被画布服务过的会话才有归档
    return { file, id: b.sessionId };
  };
  mk('audit-keep-0001-0001-0001-0001-000000000001', 1);   // 源还在：归档只是镜像
  const lost = mk('audit-lost-0002-0002-0002-0002-000000000002', 2);   // 源将被宿主清掉：归档成唯一副本
  mk('audit-bare-0003-0003-0003-0003-000000000003', 3, false);   // 没被画布服务过：无归档
  fs.rmSync(lost.file);   // 运行器清掉源日志

  const a = archiveAudit(`${base}/store`);
  assert.equal(a.ok, true, '审计要跑成');
  assert.equal(a.sessions, 3, '三本账都要数到（无 ledger.json 的目录不算）');
  assert.equal(a.archived, 2, '有归档的只有被 syncArchive 服务过的两本');
  assert.deepEqual(a.onlyCopy.map((s) => s.id), [lost.id], '只有源被清掉的那本要被点名');
  assert.ok(a.onlyCopy[0].bytes > 0, '点名的会话要带归档体积');
  fs.mkdirSync(`${base}/home`, { recursive: true });
  const env = { ...process.env, USERPROFILE: `${base}/home`, HOME: `${base}/home` };
  const run = (args) => spawnSync(process.execPath, ['src/cli.mjs', ...args], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env });
  const un = run(['setup', '--uninstall', '--no-hub', '--no-shortcut', '--store', `${base}/store`]);
  assert.equal(un.status, 0, `卸载该 exit 0：${String(un.stdout).split('\n').slice(-4).join(' / ')}`);
  const unText = String(un.stdout);
  assert.ok(!unText.includes('全是派生数据'), '卸载不许再冒充「全是派生数据」');
  assert.match(unText, /唯一正文副本/, '源被清掉的会话要在卸载输出里点名');
  assert.ok(unText.includes(lost.id), '要点名到会话 id');
  assert.match(unText, /不可重建/, '不可重建的部分要明说');
});

test('a branch earns its level and a topic name must be a word the segment itself said', () => {
  const root = fixture('branch');
  const dir = writeStore(root, built);
  const claims = JSON.parse(fs.readFileSync(`${dir}/claims.json`, 'utf8'));
  const tree = deriveBranches(ledger, claims);

  // branches are a partition of the chain, and none of them opens at a compaction
  const members = tree.branches.flatMap((b) => b.segments);
  assert.equal(new Set(members).size, segments.length, '有段落在了所有支之外');
  assert.equal(members.length, segments.length, '有段同时挂在两条支上');
  for (const b of tree.branches) {
    assert.notEqual(segments.find((s) => s.id === b.head).kind, 'boundary', `${b.id} 的头是一次压缩`);
    assert.equal(b.level, BRANCH_STATES.findIndex((s) => s.id === b.state), `${b.id} 的级别和状态名不是一对`);
  }

  // The ladder has to be un-climbable by assertion: write a file nobody ever reads
  // again and the branch stops at 已落地, however confident the segment sounds.
  const clean = tree.branches.find((b) => !b.wrote.length);
  if (clean) {
    const forged = structuredClone(ledger);
    forged.segments.find((s) => s.id === clean.head).filesWritten = ['D:/selftest/zz-never-read-me-8f2a1c.md'];
    const after = deriveBranches(forged, claims).branches.find((b) => b.head === clean.head);
    assert.equal(after.level, 2, `伪造的落地物把它抬到了 ${after.state}：已复核没在守门`);
  }
  const think = tree.branches.find((b) => b.verified.length && !b.wrote.length);
  if (think) assert.equal(think.level, 1, `${think.id} 只有已证增量却报 ${think.stateLabel}`);

  const route = (p) => fs.readFileSync(`${dir}/${p}`, 'utf8');
  const before = { index: route('index.md'), cards: segments.map((s) => route(`segments/${s.id}.md`)) };
  const proved = Object.keys(claims).find((id) => claims[id]?.basis === 'verified');
  if (!proved) return; // nothing proved in this session, so the label gates have no material
  const name = claims[proved].topic;
  const unproved = segments.find((s) => claims[s.id]?.basis !== 'verified').id;
  const gate = (segId, tname, t) => validateLabel({ segId, tname, ledger, claims, topics: t ?? { schema: 'convledger-topics/1', topics: [{ id: 'T1', name }], labels: {} } });
  assert.ok(name, `${proved} 已证却没有可复用的把手`);
  assert.ok(gate(proved, name).ok, '已证增量里的原词挂不上话题');
  assert.ok(!gate(proved, '量子检索从没提过的事').ok, '编出来的话题名挂上了');
  assert.ok(!gate(unproved, name).ok, '没证过的段挂上了话题');
  assert.ok(!gate(proved, '一个'.repeat(TOPIC_NAME_MAX * 4)).ok, '超长的话题名挂上了');
  const full = { schema: 'convledger-topics/1', topics: ['T1', 'T2', 'T3', 'T4'].map((id) => ({ id, name })), labels: { [proved]: ['T1', 'T2', 'T3'] } };
  assert.ok(!gate(proved, name, full).ok, `一段挂过了 ${MAX_TOPICS_PER_SEGMENT} 个话题的上限`);
  const single = { schema: 'convledger-topics/1', topics: [{ id: 'T1', name }], labels: { [proved]: ['T1'] } };
  assert.ok(gate(proved, name, single).provisional, '单段就成支了');
  assert.equal(publishedTopics(single).length, 0, `覆盖 <${MIN_SEGMENTS_PER_TOPIC} 段的话题被发布了`);
  assert.equal(publishedTopics({ ...single, labels: { ...single.labels, [unproved]: ['T1'] } }).length, 1, '两段共用的话题没成支');

  // Writing the table must leave the route layer byte-identical: topics annotate,
  // they never enter the index or a card.
  writeTopics(dir, { schema: 'convledger-topics/1', topics: [{ id: 'T1', name }], labels: { [proved]: ['T1'] } });
  assert.equal(route('index.md'), before.index, '话题层动了 index.md');
  assert.deepEqual(segments.map((s) => route(`segments/${s.id}.md`)), before.cards, '话题层动了路由卡');

  const v = readView(dir);
  assert.equal(v.tasks.length, tree.count, '地图上的支数和对账的支数不是一份');
  assert.equal(v.meta.topicBranches, 0, '单段话题上了地图');
  assert.equal(v.nodes.find((n) => n.id === proved).task, tree.branchOf[proved], '节点没带上它所在的支');
  for (const t of v.tasks) {
    assert.ok(String(t.title).length <= 210 && String(t.outs).length <= 210, `${t.id} 的支头条在抄正文`);
    assert.ok(t.criterion, `${t.id} 的状态没带判据`);
  }
});

test('the frame skeleton forks and rejoins, and every note and brief quotes only fields', () => {
  const root = fixture('tree');
  const dir = writeStore(root, built);
  const v = readView(dir);
  const chain = v.nodes.map((n) => n.id);
  const at = (id) => chain.indexOf(id);
  const taskOf = {};
  for (const t of v.tasks) taskOf[t.id] = t;

  // C1 — one frame row per branch, stacked in time order, and an 插曲支 hangs under a
  // segment that comes BEFORE its own head (that is what keeps the host chain acyclic).
  assert.equal(v.frames.length, v.tasks.length, 'frame 的行数和支的条数不是一份');
  assert.equal(new Set(v.frames.map((f) => f.id)).size, v.tasks.length, '有条支在骨架里出现两次');
  for (let i = 0; i < v.frames.length; i++) {
    const f = v.frames[i];
    assert.ok(taskOf[f.id], `${f.id} 的 frame 指回不了一条支`);
    assert.equal(f.head, taskOf[f.id].head, `${f.id} 的 frame 头段和对账不一样`);
    assert.ok(at(f.head) >= 0, `${f.id} 的支头不在段序列里`);
    if (i) assert.ok(at(f.head) > at(v.frames[i - 1].head), `${f.id} 的 frame 竖排不是时间顺序`);
    if (!f.host) continue;
    assert.ok(at(f.host) >= 0, `${f.id} 挂在 ${f.host} 上，但那是个不存在的段`);
    assert.ok(at(f.host) < at(f.head), `${f.id} 的宿主段 ${f.host} 排在它自己支头后面`);
    assert.notEqual(v.nodes[at(f.host)].task, f.id, `${f.id} 挂在自己支里的段上`);
    let hops = 0, cur = f.id;
    const seen = {};
    for (;;) {
      const host = v.frames.find((x) => x.id === cur)?.host;
      if (!host) break;
      cur = v.nodes[at(host)].task;
      if (seen[cur]) break;
      seen[cur] = 1;
      hops++;
    }
    assert.equal(f.depth, hops, `${f.id} 的缩进层数不是沿宿主走上去的步数`);
  }

  // C2 — every segment sits in exactly one frame, and the frame holds what the ledger says.
  for (const t of v.tasks) {
    assert.equal(v.nodes.filter((n) => n.task === t.id).length, t.segs, `${t.id} frame 里的段数和账上不一样`);
  }
  assert.ok(v.nodes.every((n) => n.task && taskOf[n.task]), '有段不归任何支，骨架会把它藏起来');

  // B2 — every word inside a bracket names a field. This is a grammar check, not a
  // vibe check: anything the ledger cannot recompute has to be refused here.
  const MOVE = ['insight', 'ruleout', 'decision', 'pivot', 'open'];
  const STATE = ['未证', '已想清', '已落地', '已复核'];
  const allowed = (p) =>
    /^段\d+$/.test(p) || /^已证\d+$/.test(p) || /^写\d+$/.test(p) || /^留问\d*$/.test(p) ||
    /^⚠\d+$/.test(p) || ['已证', '站位', '未证'].includes(p) || MOVE.includes(p) || p === '无人回读' ||
    /^回读@S\d{2,}$/.test(p) || STATE.some((s) => p === s || p.startsWith(`${s}·`));
  const audit = (label, note) => {
    assert.match(note, /^〔.*〕$/, `${label} 的说明不是一副中括号`);
    for (const p of note.slice(1, -1).split(' ').filter(Boolean)) {
      assert.ok(allowed(p), `${label} 的说明里有对不回算字段的词：「${p}」`);
    }
    // 「有没有全部完成」在结构上不可知，所以括号里不许出现合成的结论
    assert.ok(!/完成|成功|搞定|不错|失败/.test(note), `${label}: ${note}`);
  };
  for (const t of v.tasks) {
    audit(t.id, t.note);
    assert.ok(t.note.includes(`段${t.segs}`), `${t.id} 括号里的段数不是它的段数`);
    assert.ok(t.note.includes(`已证${t.verified}`), `${t.id} 括号里的已证数不是判据给的那几条`);
    assert.ok(t.note.includes(t.wrote ? `写${t.wrote}` : '写0'), `${t.id} 括号里的写N不是 filesWritten 数`);
    // 留问可以上两位数（这条曾经只写 \d?，B75 到 10 条时被误判成"不回算的词"）
    assert.equal(t.note.slice(1, -1).split(' ').find((p) => p.startsWith('留问')), t.open ? `留问${t.open}` : undefined, `${t.id} 括号里的留问数不是 claim 里 open 的条数`);
    assert.ok(t.note.includes(`${t.stateLabel}·${t.closedLabel}`), `${t.id} 没把完成度和收尾状态一起说`);
  }
  for (const n of v.nodes) {
    audit(n.id, n.note);
    assert.ok(n.note.includes(n.wrote ? `写${n.wrote}` : '写0'), `${n.id} 的写N不是它自己的 filesWritten 数`);
    assert.ok(!n.errs || n.note.includes(`⚠${n.errs}`), `${n.id} 有报错却没标`);
    assert.equal(n.note.includes('留问'), (n.moves || '').split(' ').includes('open'), `${n.id} 的留问不是 claim 里的 open`);
  }

  // D2 — a fork that came back. A side episode ENDS its host branch (the run rule), so the
  // mainline resumes as a NEW depth-0 branch: `rejoin` is the first spine head after it.
  // Empty means the session is still inside the detour — 未汇回 is a fact, not a gap.
  for (let i = 0; i < v.frames.length; i++) {
    const f = v.frames[i];
    if (!f.host) assert.equal(f.rejoin, '', `${f.id} 不是插曲，却有汇回点`);
    if (!f.rejoin) continue;
    const mem = v.nodes.filter((n) => n.task === f.id);
    assert.ok(at(f.rejoin) > at(mem[mem.length - 1].id), `${f.id} 的汇回点 ${f.rejoin} 排在支内最后一段之前`);
    assert.equal(f.rejoin, v.frames.slice(i + 1).find((x) => !x.host)?.head, `${f.id} 汇回到的不是之后第一个主干支头`);
  }
  assert.ok(v.frames.some((f) => f.host), '测试样本里没有插曲支，D2 是空跑——换一个有 ⤷ 的会话');

  // D1 — the brief is a readout, not a write-up: every count has to equal an independent
  // recount over the same view, and every quoted sentence has to be verbatim 已证原文.
  const b = v.brief;
  const c = Object.fromEntries(b.counts.map((x) => [x.k, x.v]));
  const proved = v.nodes.filter((n) => n.basis === 'verified' && n.claim);
  const withMove = (mv) => proved.filter((n) => ` ${n.moves} `.includes(` ${mv} `)).length;
  assert.equal(c['段'], String(v.nodes.length), '简报的段数不是段数');
  assert.equal(c['支'], String(v.tasks.length), '简报的支数不是支数');
  assert.equal(c['插曲'], String(v.frames.filter((f) => f.host).length), '简报的插曲数不是有宿主的 frame 数');
  assert.equal(c['转向'], String(v.nodes.filter((n) => n.kind.startsWith('pivot')).length), '简报的转向数不是结构上 pivot 的段数');
  assert.equal(c['已证'], String(proved.length), '简报的已证数不是过了判据的段数');
  assert.equal(c['决策'], String(withMove('decision')), '简报的决策数不是已证里带 decision 的条数');
  assert.equal(c['排除'], String(withMove('ruleout')), '简报的排除数不是已证里带 ruleout 的条数');
  assert.equal(c['留问'], String(v.nodes.filter((n) => n.open).length), '简报的留问数不是带 open 的段数');
  assert.equal(c['报错'], String(v.nodes.filter((n) => n.errs).length), '简报的报错数不是有报错的段数');
  assert.equal(c['压缩'], String(v.meta.boundaries), '简报的压缩数不是边界数');
  assert.equal(b.open.length, +c['留问'], '简报正文里的留问段号和计数行不是一个数');
  assert.equal(b.spine, v.tasks[0].title, '简报的大标题不是主干支的支头标题，是自己造的句子');
  assert.equal(b.now.id, v.tasks[v.tasks.length - 1].id, '简报的"进行到哪"不是最后一条支');
  const said = (x) => proved.some((n) => n.claim === x.text && n.id === x.at);
  const nodeOf = (id) => v.nodes.find((n) => n.id === id);
  for (const x of b.cautions) assert.ok(said(x), `简报引了一句账上没有的决策：${x.text}`);
  for (const t of v.tasks) {
    for (const x of [...t.brief.facts, ...t.brief.rules]) {
      assert.ok(v.nodes.some((n) => n.task === t.id && n.basis === 'verified' && n.claim === x.text),
        `${t.id} 的简报引的不是本支某段的已证原文：${x.text}`);
    }
    assert.ok(!t.brief.open.length || t.brief.open.every((id) => nodeOf(id).open), `${t.id} 简报里的留问段不都带 open`);
    assert.ok(!t.brief.errs.length || t.brief.errs.every((id) => nodeOf(id).errs), `${t.id} 简报里的报错段没有报错`);
  }
});

test('块层：星图和 convledger steps 读同一份块表，每块都能被认出、被回读', () => {
  const root = fixture('steps');
  const cli = new URL('../bin/convledger.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/\\/g, '/');
  const dir = writeStore(root, built);
  const v = readView(dir);
  const steps = v.steps;

  // ① 块＝一段连续的压缩区间：铺满段序列，不重不漏，块内不再出现新的边界起点
  assert.ok(steps.length > 1, `只有 ${steps.length} 块——这份样本没被压缩切开，块层测不出东西`);
  assert.equal(steps[0].i0, 0);
  assert.equal(steps[steps.length - 1].i1, v.nodes.length - 1, '最后一块没铺到段序列末尾');
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    assert.equal(s.i, i + 1, `第 ${i} 个块的号是 ${s.i}——号是按顺序发的，不对就是有人在中间漏了一块`);
    assert.equal(s.nodes, s.i1 - s.i0 + 1, `块 ${s.i} 的节点数和 [${s.i0},${s.i1}] 对不上`);
    assert.equal(s.segs, v.nodes.slice(s.i0, s.i1 + 1).filter((n) => !n.compact).length, `块 ${s.i} 的段数不是块内非边界节点数`);
    if (i) {
      assert.equal(s.i0, steps[i - 1].i1 + 1, `块 ${s.i} 和上一块之间有洞或重叠`);
      assert.ok(s.t0 >= steps[i - 1].t0, `块 ${s.i} 的起始回合比上一块早`);
    }
    for (let j = Math.max(s.i0 + 1, 0); j <= s.i1; j++) {
      if (v.nodes[j].compact) assert.ok(v.nodes[j - 1].compact, `块 ${s.i} 里 ${v.nodes[j].id} 是一次压缩，块本该在这里断开`);
    }
  }

  // ② 每块都有一句人能读的话：角色、段范围、句坐标、回读命令，一格不许静默为空
  //    （静默的 0 和空串是这个项目已经付过一次学费的地方：页面向后读不到就当没有）
  const ROLE = ['主线', '主线·夹插曲', '插曲', '压缩点'];
  for (const s of steps) {
    assert.ok(ROLE.includes(s.role), `块 ${s.i} 的角色「${s.role}」不在四种角色里`);
    assert.equal(s.role === '压缩点', s.segs === 0, `块 ${s.i} 角色和段数打架`);
    assert.equal(s.role === '插曲', s.segs > 0 && s.main === 0, `块 ${s.i} 的「插曲」不是按有没有主线段判的`);
    assert.equal(s.step !== null, s.main > 0, `块 ${s.i} 有主线段却没步号，或没有主线段却占了步号`);
    assert.match(s.read, /^convledger body S\d+$/, `块 ${s.i} 的回读命令不成形：${s.read}`);
    assert.ok(s.span, `块 ${s.i} 没有段范围`);
    assert.ok(s.sent || s.carrySent, `块 ${s.i} 既没有句范围也没有"接第几句"，它在时间轴上是隐身的`);
    if (s.sent) assert.match(s.sent, /^第 \d+(–\d+)? 句$/, `块 ${s.i} 的句范围不成形：${s.sent}`);
    if (s.carrySent) assert.match(s.carrySent, /^接第 \d+ 句$/, `块 ${s.i} 的接续句不成形：${s.carrySent}`);
    assert.ok(s.solved, `块 ${s.i} 的"解决了什么"是空的`);
    // 没有已证增量的块只许三种说法：如实说写出/涉及几件（made）、如实标出这是回复摘录
    //（回：…，来自这一段的第一句回复），或如实说没有；有增量时不许退回去复读 made
    //（那等于用产物冒充认识）。
    const NO_SOLVED = '没有回复，也没有产物';
    if (s.lines.length) assert.notEqual(s.solved, s.made, `块 ${s.i} 用产物冒充了认识增量`);
    else assert.ok(s.solved === s.made || s.solved === NO_SOLVED || s.solved.startsWith('回：'),
      `块 ${s.i} 没有已证增量，却用了第四种说法：${s.solved}`);
    assert.ok(s.level >= 0 && s.level <= 3, `块 ${s.i} 的完成度 ${s.level} 越界`);
  }
  assert.equal(steps.filter((s) => s.step !== null).length, v.mainSteps, '主线步数和带步号的块数不是一份');
  steps.filter((s) => s.step !== null).forEach((s, i) => assert.equal(s.step, i + 1, `步号不连续：第 ${i + 1} 个主线块标的是 ${s.step}`));

  // ③ 块级完成度＝块内各支完成度的最小值（从 tasks 独立重算，不抄 stepsOf 的过程）
  const taskOf = {}; for (const t of v.tasks) taskOf[t.id] = t;
  for (const s of steps) {
    for (const b of s.branchIds) assert.ok(taskOf[b], `块 ${s.i} 挂了一条不存在的支 ${b}`);
    if (!s.branchIds.length) continue;
    assert.equal(s.level, Math.min(...s.branchIds.map((b) => taskOf[b].level)), `块 ${s.i} 的完成度不是它那些支里最差的那个`);
  }

  // ④ 连线：每条 frame 归一块；有宿主的必须指得到宿主块（指不到＝岔出线静默消失），
  //    同块叫"块内插曲"、异块叫"岔出"，两者之和必须等于插曲支数；自环一条都不许有
  assert.equal(v.links.length, v.frames.length, '连线表和 frame 表不是一份');
  const nodeIdx = {}; v.nodes.forEach((n, i) => { nodeIdx[n.id] = i; });
  for (const l of v.links) {
    assert.ok(l.at >= 1 && l.at <= steps.length, `${l.b} 的头 ${l.head} 归不到任何块`);
    assert.ok(steps[l.at - 1].segIds.includes(l.head) || steps[l.at - 1].compactAt === l.head, `${l.b} 的头 ${l.head} 不在它被归进去的块 ${l.at} 里`);
    if (!l.host) { assert.equal(l.hostAt, null, `${l.b} 没有宿主却报了宿主块`); continue; }
    assert.ok(l.hostAt >= 1 && l.hostAt <= steps.length,
      `${l.b} 的宿主段 ${l.host}（第 ${nodeIdx[l.host]} 个节点）指不到宿主块——页面上那条岔出线会静默消失`);
  }
  const side = v.links.filter((l) => l.host);
  const ins = steps.reduce((a, s) => a + s.inside, 0);
  const fk = steps.reduce((a, s) => a + s.fork.length, 0);
  assert.equal(ins + fk, side.length, `块内插曲 ${ins} + 跨块岔出 ${fk} ≠ 插曲支 ${side.length} 条`);
  const bk = v.links.filter((l) => l.rejoinAt !== null && l.rejoinAt !== l.at).length;
  assert.equal(steps.reduce((a, s) => a + s.back.length, 0), bk, '汇回线的条数和连线表对不上');
  for (const s of steps) {
    for (const f of s.fork) assert.notEqual(f.at, s.i, `块 ${s.i} 给自己画了一条岔出线`);
    for (const b of s.back) assert.notEqual(b.at, s.i, `块 ${s.i} 给自己画了一条汇回线`);
    if (s.fork.length) assert.ok(steps[s.fork[0].at - 1], `块 ${s.i} 岔向不存在的块 ${s.fork[0].at}`);
  }

  // ⑤ 页面之外那份入口：CLI 的 --json 必须就是同一份 steps，行文本必须数得出同一批块
  const j = JSON.parse(execFileSync(process.execPath, [cli, 'steps', '--json', '--store', root, '--session', ledger.sessionId], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
  assert.equal(j.length, steps.length, `CLI 打了 ${j.length} 块，页面拿到的 payload 有 ${steps.length} 块`);
  assert.deepEqual(j.map((s) => s.step), steps.map((s) => s.step), 'CLI 和星图对"第几步"的答案不一样——步号只能有一份');
  assert.deepEqual(j.map((s) => s.read), steps.map((s) => s.read), 'CLI 和星图给的回读命令不一样');
  const text = execFileSync(process.execPath, [cli, 'steps', '--store', root, '--session', ledger.sessionId], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const rows = text.trim().split('\n');
  assert.equal(rows.length, steps.length + 2, `steps 打了 ${rows.length} 行，块有 ${steps.length} 块（首行是总数、末行是提示）`);
  // 成本按"每块多少 token"断言：绝对数会随会话变长自然增长，那不是回归
  const perBlock = Math.round(tok(text) / steps.length);
  assert.ok(perBlock <= 90, `steps 每块 ${perBlock} tok——一块一行不该读到上千字，Agent 第一跳要先扫得完`);
  for (const s of steps) assert.ok(rows.some((r) => r.includes(s.read)), `块 ${s.i} 的回读命令没出现在 CLI 输出里`);

  // ⑤b 插曲块的身份只能从块序列数出来：夹在前一个步块与后一个步块之间。
  //    支号要指得到 links 里同一宿主、同一汇回点的那一条——页面上的岔出/汇回线才有来源。
  let interlude = 0;
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.step !== null) {
      assert.equal(s.afterStep, null, `第 ${s.step} 步是主线块，却报了夹在别的步之间`);
      assert.equal(s.beforeStep, null, `第 ${s.step} 步是主线块，却报了汇回到别的步`);
      assert.equal(s.bridge, null, `第 ${s.step} 步是主线块，却挂了插曲桥`);
      continue;
    }
    interlude++;
    let a = null, b = null;
    for (let j = i - 1; j >= 0; j--) if (steps[j].step !== null) { a = steps[j].step; break; }
    for (let j = i + 1; j < steps.length; j++) if (steps[j].step !== null) { b = steps[j].step; break; }
    assert.equal(s.afterStep, a, `插曲块 ${s.i} 报的宿主步 ${s.afterStep} ≠ 前一个主线步 ${a}`);
    assert.equal(s.beforeStep, b, `插曲块 ${s.i} 报的汇回步 ${s.beforeStep} ≠ 后一个主线步 ${b}`);
    assert.ok(s.mark, `插曲块 ${s.i} 的题是空的——图上又会出现"没有编号也不知道是什么"的块`);
    if (s.bridge && a !== null && b !== null) {
      const l = v.links.find((x) => x.b === s.bridge.b && x.hostAt === steps.find((q) => q.step === a).i
        && x.rejoinAt === steps.find((q) => q.step === b).i);
      assert.ok(l, `插曲块 ${s.i} 的桥支 ${s.bridge.b} 在 links 里找不到宿主块 ${a}→汇回块 ${b} 的同一条`);
      assert.equal(l.hostAt, steps.find((q) => q.step === s.bridge.hostStep).i, `插曲块 ${s.i} 的桥宿主步和 links 对不上`);
      assert.equal(l.rejoinAt, steps.find((q) => q.step === s.bridge.rejoinStep).i, `插曲块 ${s.i} 的桥汇回步和 links 对不上`);
    }
  }
  if (interlude) {
    assert.ok(rows.some((r) => /插\d+↔\d+/.test(r)), 'CLI 的 steps 没把插曲块标成「插a↔b」——Agent 第一跳又会看到没编号的块');
    assert.ok(rows.some((r) => /夹在步\d+↔\d+之间/.test(r)), 'CLI 的插曲行没写「夹在步a↔b之间」——PRD §7.3 要求第一跳看到和人看卡面同一句话');
  }

  // ⑥ 中景那行标题：有模型综述就用综述的题；没有综述就由产物/结构派生，**不许拿用户原话剪一段**
  //    当标题（2026-10-30 用户口径）。mark（远景那格）仍是从块内第一句人话里截的。
  const ECHO = /^(Bash|Read|Write|Edit|Grep|Glob|TaskCreate|TaskUpdate|MultiEdit|NotebookEdit|SearchWorkspace|SearchKnowledge|present_visualization|mcp_call|convledger)\b/;
  let fromSay = 0;
  for (const s of steps) {
    assert.ok(s.mark, `块 ${s.i} 的"这块的题"是空的——远景卡上会一个字都不剩`);
    assert.ok(wlen(s.mark) <= CLAIM_MARK_W, `块 ${s.i} 的题占 ${wlen(s.mark).toFixed(1)} 格 > ${CLAIM_MARK_W} 格——远景一行放不下，只能缩字号`);
    assert.ok(wlen(s.gist) <= BLOCK_GIST_W, `块 ${s.i} 的摘要占 ${wlen(s.gist).toFixed(1)} 格 > ${BLOCK_GIST_W}——中景那行会被裁掉`);
    assert.ok(!ECHO.test(s.mark), `块 ${s.i} 的题是一条工具回执：「${s.mark}」——Qoder 把工具结果也写成 user 记录，这就是那道过滤要挡的东西`);
    assert.ok(!ECHO.test(s.gist), `块 ${s.i} 的摘要是一条工具回执：「${s.gist}」`);
    // 独立复算"块内第一句人话在哪"：mark 仍必须是那句原话的连续片段
    const first = v.nodes.slice(s.i0, s.i1 + 1)
      .find((n) => !n.compact && n.say && !TOOLISH.test(n.say) && !NOSAY.test(n.say));
    if (first) {
      fromSay++;
      assert.ok(first.say.includes(s.mark), `块 ${s.i} 的题「${s.mark}」在那句原话里找不到——它不是截出来的`);
    } else {
      assert.ok(!s.outs?.length || s.mark !== '—', `块 ${s.i} 有产物却写「—」`);
    }
    if (s.sum) {
      assert.equal(s.gist, s.sum.title, `块 ${s.i} 有模型综述，标题却不是综述的题`);
      assert.equal(s.gistFrom, '', `块 ${s.i} 用了模型综述，却还报原话出处 ${s.gistFrom}`);
      assert.equal(s.gistDerived, false, `块 ${s.i} 用了模型综述，却被标成派生标题`);
    } else {
      assert.ok(s.gist, `块 ${s.i} 没有综述也没有派生标题`);
      assert.equal(s.gistFrom, '', `块 ${s.i} 没有模型综述，却报原话出处 ${s.gistFrom}`);
      assert.equal(s.gistDerived, true, `块 ${s.i} 没有模型综述，标题必须标成派生`);
      // 没有综述时：标题直接显示原文截断（真人原话），画布层再标「待补综述」——
      // 2026-11-13 用户口径，推翻 2026-11-09 的「绝不用原话当标题」。
      if (first && first.say) {
        const lead = String(s.gist).replace(/…$/, '');
        assert.ok(first.say.includes(lead) || first.say.slice(0, 10) === lead.slice(0, 10),
          `块 ${s.i} 的标题应是原话截断：「${s.gist}」`);
      }
    }
  }
  assert.ok(fromSay > 0, `${steps.length} 块里一句能读的真人原话都没有——远景题名层就是空转`);

  // ⑦ 画布契约：四档都在、JS 与 CSS 的盒高/字号是同一份预算、清单整条撤净、点击＝钻进近景
  const web = (f) => fs.readFileSync(
    new URL(`../web/${f}`, import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/\\/g, '/'), 'utf8');
  const html = web('atlas.html'), js = web('atlas.js'), css = web('atlas.css');
  // 顶栏两行网格：视图与操作各自成组，身份独占第二行
  assert.match(html, /class="nav"/, '顶栏的视图切换要独立成组');
  assert.match(html, /class="acts"/, '顶栏的画布操作要独立成组');
  assert.match(css, /grid-template-areas/, '顶栏要用网格排布，不能靠换行碰运气');
  assert.match(html, /classList\.add\('embed'\)/, '画布要能按 embed=1 隐藏第二层 chrome');
  assert.match(css, /body\.embed #lib/, '嵌入 App 时画布左栏会话清单要让位，整屏只有一套导航');
  assert.match(css, /body\.embed header/, '嵌入时顶栏要收成一条功能控件，不再重复品牌与视图 tab');
  assert.match(js, /freshTitle/, '同步状态要留完整时间在悬停提示里');
  assert.match(js, /orgfull|orgpart/, '画布左栏要标出这段整理过没有');
  assert.match(css, /\.librow\.current\s*\{\s*background:\s*transparent/, '当前会话不能单独铺一块底，行样式要和其它会话一致');
  assert.match(css, /\.librow\s*\{[^}]*width:\s*100%/, '会话行必须显式满宽，链接元素不能收缩成内容宽度');
  assert.match(css, /header \.live::before/, '顶栏同步点必须限定在 header，不能漏到会话行');
  assert.ok(!/\.librow\.live/.test(css), '会话行的 live 类不能和顶栏 .live 撞名');
  // 后台重算时前台转小圈、不冻结（PRD-refresh）：同步点变转圈，文字写明正在更新
  assert.match(js, /function liveSync/, '画布同步状态要按 refreshing 切换转圈');
  assert.match(js, /正在更新最新信息/, '后台重算时画布要写明正在更新最新信息');
  assert.match(css, /header \.live\.refreshing::before/, '同步点要能在重算时变成转圈');
  assert.match(css, /@keyframes livespin/, '转圈动画要有 keyframes');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*header \.live\.refreshing::before \{ animation: none/, '减少动态时转圈要停');
  assert.match(js, /' is-live'/, '会话行要用独立的 is-live 类');
  assert.match(js, /convledger\.groups\.order/, 'agent 分组顺序要持久化到本机');
  assert.match(js, /dragstart/, '分组标题要能拖动');
  assert.match(js, /dragover/, '分组要能接收拖放');
  assert.match(css, /\.libgh \.grip/, '分组标题要有拖动手柄');
  assert.match(web('hub.js'), /convledger\.groups\.order/, '会话库也要用同一份分组顺序');
  assert.match(web('hub.js'), /x\.organize/, '会话库每一行要写这段整理过没有');
  assert.match(web('hub.js'), /整理过 ' \+ \(v\.counts\.organized/, '顶栏总数要给整理过的本数');
  assert.match(web('hub.js'), /只看未整理/, '要能只挑没整理过的段');
  assert.match(web('hub.css'), /\.org\.full/, '整理过的色标要有自己的颜色');
  assert.match(web('hub.html'), /id="orgf"/, '筛法入口要在页面上，不只藏在脚本里');
  assert.match(web('hub.css'), /\.gh \.grip/, '会话库的分组标题也要有拖动手柄');
  assert.match(js, /qfmodel: 'Qwen3\.8-Flash'/, '模型代号 qfmodel 要翻成可读名称');
  assert.match(js, /dfmodel: 'DeepSeek-Flash'/, '模型代号 dfmodel 要翻成可读名称');
  // 没写综述的块：标题显示原文截断（真人原话），但仍要标「待补综述」——用户口径：描述还是得有
  assert.match(js, /gistIsAsk: !!s\.gistIsAsk/, '画布要把"标题取自你的要求"带进每块');
  assert.match(js, /待补综述/, '没综述的块仍要标「待补综述」');
  assert.ok(!/讨论过，没有落产物/.test(fs.readFileSync(`${tools}/src/view.mjs`, 'utf8')), '别再拿「讨论过，没有落产物」当统一标题');
  assert.ok(!/待补综述/.test(fs.readFileSync(`${tools}/src/view.mjs`, 'utf8')), '标题不用「待补综述」占位——用原话截断（标注在画布层）');
  assert.match(fs.readFileSync(`${tools}/src/view.mjs`, 'utf8'), /\(s\.say && String\(s\.say\)\.trim\(\)\)/, '没综述时标题用真人原话截断');
  assert.match(js, /pending: !!s\.pending/, '画布要拿到待补综述标记');
  assert.match(js, /' pending'/, '待补的块要带可辨识的类');
  // 一块常含多段（一次提问后 Agent 连着干很多步）：详情里要逐段列出来，
  // 但切块口径不变——点段号只是换到段详情，块编号/阶段/综述都不动。
  assert.match(js, /这块里的 ' \+ p\.segIds\.length \+ ' 段/, '块详情要逐段列出内部段');
  assert.match(js, /p\.segIds\.forEach/, '逐段清单要来自账本的 segIds');
  assert.match(js, /selectSeg\(id\)/, '点段号要跳到段详情');
  assert.match(css, /\.isegrow/, '逐段清单要有自己的样式');
  assert.match(css, /\.p\.pending::before/, '待补综述要有可见的角标');
  assert.match(js, /p\.gist \|\| p\.mark/, '远景先给标题，不拿用户原话的截段当卡面');
  assert.ok(!/你的要求 · 还没有块综述/.test(js), '没有综述时不许把用户原话当标题');
  // 档位开关不再放在地图里；统一挪到看板设置页，按 Agent 分行控制收尾与补账
  assert.doesNotMatch(html, /id="(cadence|closeoutCadence|profileCadence|autoBuild)"/, '地图顶栏不再放档位开关');
  const appHtml = web('app.html');
  const appJs = web('app.js');
  assert.match(appHtml, /id="agents"/, '节奏开关要放进本机 Agent 卡片区');
  assert.match(appHtml, /id="prefProfile"/, '画像档位要留在看板');
  assert.match(appHtml, /id="prefAutoBuild"/, '建账档位要留在看板');
  assert.match(appJs, /acadence/, '每个 Agent 卡片里要有节奏开关');
  assert.match(appJs, /closeoutCadence/, '卡片要能写收尾档位');
  assert.match(appJs, /summaryCadence/, '卡片要能写补账档位');
  assert.match(appJs, /bookkeeper: '前台补账'/, '前台下拉要有「前台补账」档位');
  assert.match(web('app.css'), /\.bkbar:not\(\[hidden\]\) \+ \.alertbar \{ margin-top: 0; \}/, '补账条与错题条相邻时不许叠出空白带');
  assert.match(appHtml, /app\.css\?v=25/, '补账提示改版后样式缓存版本要推进');
  assert.match(appHtml, /app\.js\?v=33/, '补账提示改版后脚本缓存版本要推进');
  assert.match(appJs, /bk\.short \? bk\.short\.replace/, '面板只显示短状态，完整报错留 title');
  assert.match(appJs, /bkChip\.title = BK_STATE\.title/, 'Agent 卡片角标悬浮可看完整原文');
  assert.match(appJs, /Object\.keys\(labels\)\.forEach/, '下拉选项从档位表派生，不写死 each/every5/compact（否则前台三选项空白）');
  assert.doesNotMatch(appJs, /\['each', 'every5', 'compact'\]\.forEach/, '档位选项不能再写死一套值');
  assert.match(appJs, /'foreground', FOREGROUND_CN/, '前台下拉读的是 FOREGROUND_CN 档位表');
  assert.match(appJs, /setHostPref/, 'Agent 级开关要写到 hosts.<runner>');
  assert.doesNotMatch(appHtml, /Agent 节奏/, '模型配置页不再放节奏设置');
  assert.match(fs.readFileSync(new URL('../src/map.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/\\/g, '/'), 'utf8'),
    /url === '\/prefs'/, 'hub 要能写档位');
  assert.match(fs.readFileSync(new URL('../hooks/ledger-brief.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/\\/g, '/'), 'utf8'),
    /summariseFor\(/, 'Stop hook 要按档位触发补综述');
  // 品牌图标：盒子和文字同一条中线，大小跟着字走；不能靠 baseline 微调悬在半空
  assert.match(css, /\.brandline \{[^}]*align-items: center/, '品牌图标要和英文名同一条中线');
  assert.match(css, /\.brandmark \{[^}]*width: 24px/, '品牌图标不能小到看不清');
  assert.match(web('hub.css'), /\.brand \{[^}]*align-items: center/, '会话库的品牌图标也要对齐');
  // 大会话首屏：数据没到之前要画骨架，不能留一片点阵让用户等
  assert.match(html, /id="bootskel"/, '大账本首屏要有载入占位');
  assert.match(js, /getElementById\('bootskel'\)/, '数据到了要撤掉载入占位');
  assert.match(js, /\/health'\)\.then/, '占位要先用 health 报段数，不等 data.json');
  assert.match(html, /class="libskel"/, '会话清单加载中要有骨架行');
  assert.match(fs.readFileSync(new URL('../hooks/ledger-brief.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/\\/g, '/'), 'utf8'),
    /profileDue\(/, 'Stop hook 要按画像档位触发补画像');
  assert.match(js, /未划阶段/, '整段没有阶段时不能把第 1 步叫尾段');
  // 首屏必须落在读得出字的一档：以前第一次打开就是 fit() 的 12% 全图，满屏编号没有内容
  assert.match(js, /function openLatest/, '首屏要有一个落在可读档的镜头');
  assert.match(js, /if \(!applyHashZoom\(\)\) openLatest\(\)/, '没带 #z= 时首屏要停在最新一块的中景');
  // 操作提示不许永久挡在图上：看过一次就该收起并记住
  assert.match(js, /atlas-hint-off/, '提示条的收起状态要记在本机');
  assert.match(web('architecture.html'), /overflow-wrap:anywhere/, '架构图卡里的长串（index/body/…）要能断行，不许顶穿卡片');
  {
    const pp = fs.readFileSync(`${tools}/src/project-page.mjs`, 'utf8');
    assert.match(pp, /只画声明了依赖的/, '依赖图只画少数任务时要说清其余没声明依赖，别让读者以为图丢了内容');
    assert.match(pp, /\['已取消', countText\('cancelled'\)\]/, '计数行要认「已取消」，否则与图上的已取消节点对不上数');
    assert.match(pp, /var countText = function \(key\) \{ return Number\.isFinite\(c\[key\]\) \? c\[key\] : '—'; \}/, '计数未知不能补成 0');
    assert.match(pp, /classList\.add\('embed'\)/, '工作台要能按 embed=1 隐藏自己的页头');
    assert.match(pp, /body\.embed \.bar \.zoom\{margin-left:0\}/, '嵌入时工作台只留缩放控件，品牌/返回/会话库让位给 App 外壳');
    assert.match(pp, /\.zoom\{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-left:auto;min-width:0;max-width:100%\}/, '窄屏缩放条必须换行并受视口约束');
    assert.match(pp, /\.task\{[^}]*min-width:0;overflow-wrap:anywhere\}/, '长任务标题与证据不得撑出窄屏');
    assert.match(pp, /ul\.ev\{[^}]*overflow-wrap:anywhere\}/, '长证据串必须可断行');
  }
  assert.match(js, /function modelLabel/, '顶栏渲染前要走模型名称映射');
  assert.match(js, /mtag/, '当前模型要有「当前」徽标');
  assert.match(js, /m\.model/, '顶栏要区分当前模型与历史模型');
  assert.match(css, /\.who \.mname\.cur/, '当前模型要用不同颜色');
  // 会话库按 agent 分组可折叠：展开状态要在 localStorage 里记住，且必须先给「最近几条」
  assert.match(js, /convledger\.lib\.open/, '画布左栏要记住哪组是展开的');
  assert.match(js, /agdot/, '每个 agent 的名字前要有自己的色标');
  assert.match(js, /展开全部/, '折叠时要给展开入口');
  assert.match(js, /var LIB_SHOW = 3;/, '侧栏每组合默认只列三段，别一上来就铺五行');
  // 小字号可读性：中文优先雅黑 UI，说明行不小于 12px（11px 在暗色卡上发虚）
  assert.match(css, /--ui:[\s\S]*?Microsoft YaHei UI[\s\S]*?Noto Sans SC/, '中文字体要优先雅黑 UI，别先落 Noto');
  assert.match(css, /\.pnone \{[^}]*font-size: 12px/, '卡片说明行不能小于 12px');
  // 放大发虚的根因：世界层常驻 will-change 会按 1× 栅格化再放大
  assert.ok(!/#world\s*\{[^}]*will-change: transform/.test(css), '世界层不能常驻 will-change，否则放大后字发虚');
  assert.match(js, /willChange = 'auto'/, '停手后要收回图层，让浏览器按当前倍率重画');
  assert.match(web('hub.css'), /"Microsoft YaHei UI"/, '会话库也要用同一套中文字体');
  assert.match(web('hub.js'), /convledger\.hub\.open/, '根会话库同样要记住展开状态');
  // 中景不聚合：阶段信息只在顶部括号，块保持一小块一小块
  assert.match(css, /\/\* 中景不做阶段聚合/, '中景阶段聚合没有停掉');
  assert.match(css, /\.pgroup\s*\{\s*display:\s*none/, '阶段卡必须默认隐藏');
  assert.ok(!/#world\[data-tier="mid"\]\s*\.p\.grouped/.test(css), '中景不能把块藏起来');
  assert.ok(!/byRow\.forEach/.test(js), '中景不应该再按行生成阶段卡');
  for (const t of ['glyph', 'far', 'mid', 'near']) {
    const box = js.match(new RegExp(`\\b${t}: (\\d+)`));
    const varv = css.match(new RegExp(`--ch-${t}: (\\d+)px`));
    assert.ok(box && varv, `CH_T.${t} 或 --ch-${t} 找不到——四档少一档就是静默掉档`);
    assert.equal(Number(box[1]), Number(varv[1]),
      `JS 的 CH_T.${t}=${box[1]} 和 CSS 的 --ch-${t}=${varv[1]}px 不是一对：换档时行距会压在这一行上`);
    // 近景是默认档：盒高写在基础 .p 规则上，其余三档各由自己的 data-tier 规则覆盖
    if (t === 'near') assert.match(css, /\.p\s*\{[^}]*height: var\(--ch-near\)/, '默认档（近景）的盒高不在基础 .p 规则上');
    else assert.match(css, new RegExp(`#world\\[data-tier="${t}"\\] \\.p`), `${t} 档没有盒高规则`);
  }
  // 远景那一行的字号×格数必须放得进卡内宽：裁字是静默的信息损失，和字号对不上是同一个病
  const cw = Number(css.match(/--cw: (\d+)px/)[1]);
  const padH = Number(css.match(/\.pin\s*\{[^}]*padding:\s*([\d.]+)px\s+([\d.]+)px/)[2]);
  const fsz = Number(css.match(/\.fwhat\s*\{[^}]*font-size:\s*(\d+)px/)[1]);
  const inner = cw - 2 - 2 * padH;   // border-box：减去 1px 边框和左右内边距
  // 远景现在给的是标题（gist），两行；预算按两行算，不再拿原话截段
  const flines = Number(css.match(/\.fwhat\s*\{[^}]*-webkit-line-clamp:\s*(\d+)/)[1]);
  const fperLine = Math.floor(inner / fsz);
  assert.ok(fperLine * flines >= BLOCK_GIST_W,
    `远景 ${flines} 行只放得下 ${fperLine * flines} 格，比标题预算 ${BLOCK_GIST_W} 窄——最后一个字会被裁掉`);
  for (const s of steps) assert.ok(wlen(s.gist) <= fperLine * flines, `块 ${s.i} 的题「${s.gist}」在远景放不下`);
  // 中景那一行同理：预算就是那两行放得下的字数，超出的字会被 line-clamp 静默裁掉
  const mfsz = Number(css.match(/\.mtitle\s*\{[^}]*font-size:\s*(\d+)px/)[1]);
  const mlines = Number(css.match(/\.mtitle\s*\{[^}]*-webkit-line-clamp:\s*(\d+)/)[1]);
  const perLine = Math.floor(inner / mfsz);
  assert.ok(perLine * mlines - BLOCK_GIST_W >= mlines,
    `BLOCK_GIST_W=${BLOCK_GIST_W} 贴着中景 ${mlines} 行的 ${perLine * mlines} 格上限——中文标点禁则会顶掉行首一个字，实测会多出第 3 行被静默裁掉`);
  for (const s of steps) assert.ok(wlen(s.gist) <= perLine * mlines, `块 ${s.i} 的摘要「${s.gist}」在中景那两行放不下`);
  assert.ok(!/id="list"/.test(html) && !/renderList|listPin|\$\('list'\)/.test(js),
    '左下角那块"每块干什么"的清单没撤干净（按钮和渲染链要一起删）');
  assert.ok(!/\.frole|\.flink|\.ft\s*\{/.test(css), '远景旧符号的样式成了死代码：卡面上已经不再用它们说话');
  assert.match(js, /function dive\(p\) \{[\s\S]{0,220}setTier\('near'\)/,
    '点击没有把镜头推到近景——"点了不显示详情"就是这个');
  // 行的位置与盒高都随档变：先量旧档几何再换档，「现在」/搜索定位会偏出半张卡（实测 y=-104）
  assert.match(js, /function centerOn\(p, z\) \{[\s\S]{0,200}setTier\(tierFor\(z2\)\)[\s\S]{0,200}p\.hy/,
    'centerOn 没先把目标档落地就量坐标——跨档居中会偏');
  assert.ok(/S\.before = \{ x: S\.tgt\.x, y: S\.tgt\.y, z: S\.tgt\.z, tier: S\.tier \}/.test(js)
    && /if \(!silent && S\.before\)/.test(js), '钻进前没记镜头或关闭时不还原：Esc 会把人丢在别处');
  assert.ok(/'fwhat', p\.gist \|\| p\.mark/.test(js) && /'msrc'/.test(js),
    '远景卡上没有"这块的题"，或中景摘要没带出处段号——回读链就断了');

  // ⑦b 流程图契约：连线只有三种走法（主线/岔出/汇回），全部正交折线＋箭头；
  //    连线层必须在卡层之上，否则线被卡压住，读者只能看到列间空带里的几截白点。
  assert.match(js, /function edgeStep\(a, b, cls\)/, '主线连线函数不见了——流程图会退化成散卡');
  assert.match(js, /function edgeFork\(host, first\)/, '岔出连线函数不见了——插曲块没有入口');
  assert.match(js, /function edgeBack\(last, target\)/, '汇回连线函数不见了——插曲块没有出口');
  assert.match(js, /edgeStep\(run\[i - 1\], run\[i\], 'fork'\)/, '同一趟插曲内部的顺序没有连线，一串插曲块会变成互不相干的孤卡');
  assert.match(js, /path\.setAttribute\('marker-end'/, '连线没有箭头——"连上了"在画面上就没有证据');
  assert.match(js, /markerUnits: 'strokeWidth'/, '箭头没按线宽缩放，缩到远景箭头会大到压住卡');
  assert.match(js, /dataset\.edge = cls/, '连线没写 edge 类型，探针无法分类核验');
  assert.match(css, /#wires \{[\s\S]{0,180}z-index: 6/, '连线层不在卡层之上（#wires 需要 z-index: 6）');
  // ⑦b-1 流式连线（2026-11-02 用户要「箭头线条做成流式的，动态的」）：动画只挂在线身
  //   （path[data-edge]，箭头 marker 一起挂＝每帧重画两百多个箭头），推进量与虚线周期共用
  //   同一个 --cyc，且 --cyc 按 1/z 由 applyCam 写——缩放时缺口和推进距离才会不错拍。
  assert.match(css, /@keyframes wireflow \{ to \{ stroke-dashoffset: calc\(var\(--cyc, 12\) \* -1px\); \} \}/,
    '连线没有流式关键帧，或推进量不是整整一个周期（循环处会跳一下）');
  assert.match(css, /#wires path\[data-edge\] \{ animation: wireflow/,
    '流式动画没按 data-edge 收窄——箭头和岔点圆也会被挂上');
  assert.match(css, /#wires \.spine \{[^}]*stroke-dasharray: var\(--dash-sp/,
    '主线没有流式缺口（还是纯实线，动起来看不出方向）');
  assert.match(js, /setProperty\('--dash-sp', \(10 \/ z\)/, '主线的流式缺口没按 1/z 写：缩放到远景会糊成实线');
  assert.match(js, /setProperty\('--cyc', \(12 \/ z\)/, '流式周期没按 1/z 写：缩放时缺口和推进量会错拍');
  assert.match(css, /prefers-reduced-motion[\s\S]{0,260}#wires path\[data-edge\] \{ animation: none; \}/,
    '「减少动态」偏好下连线没整层停住：两百多条线一起按 .001s 循环＝全屏闪烁');
  assert.match(css, /\.p \{[\s\S]{0,420}z-index: 2/, '卡片没有明确 z-index，连线层序会随 DOM 顺序漂');
  assert.ok(!/classList\.(add|toggle)\('open'\)|#stage\.open|\.p\.open/.test(js + css),
    '旧的"点开＝对话框"还留着：那正是卡片被抬高、邻居变暗、插曲块不知道跑哪去的来源');
  assert.ok(!/tether|ghost|dragging/.test(js + css + html), '拖块/牵引线/残影的旧代码没撤干净');
  assert.ok(!/id="tidy"/.test(html), '「整理」按钮还在：流程图没有可拖走的块，这个按钮是死 UI');
  assert.match(js, /p\.step == null \? '插' : pad2\(p\.i\)/, '远景的插曲牌没有「插」字，读者还是不知道那是块什么');
  assert.match(js, /function betweenText\(p\) \{[\s\S]{0,340}夹在第 /, '插曲块的详情里没写它夹在哪两步之间');
  assert.match(js, /function betweenShort\(p\) \{[\s\S]{0,220}夹 /, '插曲卡的短标签没写它夹在哪两步之间');
  assert.match(js, /p\.step == null\) \{[\s\S]{0,420}?factRow\('夹在哪', btw\)/,
    '右栏详情没把「夹在第 a 步与第 b 步之间」印出来——点开插曲块还是不知道它是什么');

  // ⑦b-2 阶段层（第十七轮）：带高与字号常量必须和 CSS 是同一份预算；括号画在连线层里、
  //    标签在 #bands 上层；点标签打开六格详情，页脚说清"这是模型说明，不是已证结论"。
  assert.match(html, /<div id="bands"><\/div>/, '缺 #bands 层——阶段标签没地方放');
  assert.match(css, /#bands \{[\s\S]{0,120}z-index:\s*7/, '#bands 不在连线层之上：标签会被线穿过');
  assert.match(css, /#wires \.band \{[\s\S]{0,120}fill: none/, '阶段括号没在 #wires 里画（或不是描边路径）');
  assert.match(js, /var BAND_H = 56, CHAP_H = 56, PH_H = BAND_H \+ CHAP_H;/,
    'PRD-atlas 十一定的两条带高（阶段 56＋章 56）不见了：章带坐在阶段带之上，行顶预留要一起算');
  for (const t of ['glyph', 'far', 'mid', 'near']) {
    const n = Number(js.match(new RegExp(`\\bPH_T = \\{[^}]*\\b${t}: (\\d+)`))[1]);
    const v = Number(css.match(new RegExp(`--pf-${t}: (\\d+)px`))[1]);
    assert.equal(n, v, `PH_T.${t}=${n} 和 --pf-${t}:${v}px 不是一对：换档时标签字号会跳`);
  }
  assert.match(js, /chip\.dataset\.n = b\.n;/, '标签没带阶段号，探针和点击都认不出它属于哪一段');
  assert.match(js, /path\.dataset\.band = b\.n;/, '括号路径没带阶段号');
  assert.match(js, /function bandTail\(b\)[\s\S]{0,220}（续）/, '跨行的阶段没标「（续）」——读者会以为第二行是新的一段');
  assert.match(js, /function showPhase\(ph\)[\s\S]{0,160}renderInspector\(\)/, '点标签没有打开阶段详情');
  const phaseInsp = js.slice(js.indexOf('function inspectPhase(ph)'), js.indexOf('function inspectPart(p)'));
  for (const k of ['进行的是什么', '完成进度', '完成效果', '对照 PRD·plan', 'progress 文件', '规则'])
    assert.ok(phaseInsp.includes(`factRow('${k}'`), `阶段详情缺「${k}」这一格`);
  assert.match(phaseInsp, /模型说明（归纳，不过六条判据） · 写于 /, '阶段详情页脚没标清那是模型说明');
  assert.match(phaseInsp, /这一阶段没有可引用的文档章节（不编）/, 'plan 写 — 时没当面说「没有可引用的章节」');
  assert.match(phaseInsp, /本阶段没有过判据的规则/, '没有规则时没当面说没有，读者会以为工具漏了');
  // refs 是这一阶段共用的一份出处：贴两处会读成"两组引用"（探针实测 3 条变 6 条）
  assert.equal((phaseInsp.match(/phaseRefChips\(ph\.refs\)/g) || []).length, 1,
    '引用清单在计划格与进度格里各贴了一遍：同一份 refs 只该出现一次');
  assert.match(phaseInsp, /var chipHost = ph\.plan === '—' \? trackCell : planCell/,
    'plan 写 — 时引用没有落到 progress 那一格，读者就看不到出处了');
  assert.match(js, /S\.phases = v\.phases \|\| \[\]/, 'adopt 没把阶段带进页面');
  assert.match(html, /阶段括号/, '图例没有「阶段括号」一条');

  // ⑦b-3 章带（第十九轮）：章牌与阶段牌共用 #bands 层但钩子分家（.chl / data-chap），
  //    牌顶由同一对带高常量推出来；点章牌出九格，九格只有一份字段名，接手页走 hub 的 /handoff。
  assert.match(css, /#legend \.wl\.chapband/, '图例里的章括号没有自己的线样，读者会把它读成阶段括号');
  assert.match(css, /#wires \.band\.chapband/, '章括号没有比阶段括号粗一档：两条带叠在一起就分不出层级');
  assert.match(css, /\.chl \{[\s\S]{0,60}border-width:\s*2px/, '章牌没有自己的边框粗细');
  assert.match(js, /el\('div', chap \? 'phl chl' : 'phl'\)/, '章牌没带 chl 类：探针和选中态都分不开两条带');
  assert.match(js, /chip\.style\.top = \(S\.rowY\[b\.row\] - \(chap \? PH_H : BAND_H\) \+ 6\)/,
    '章牌顶不是从带高常量推出来的：改了带高就会有一条带错位');
  assert.match(js, /var y = chap \? S\.rowY\[b\.row\] - BAND_H - 12 : S\.rowY\[b\.row\] - 12;/,
    '章括号线没有坐在自己那条带的下沿（应与阶段括号差一个 BAND_H）');
  assert.match(js, /path\.dataset\.chap = b\.n;/, '章括号没带章号，选中态点不亮它');
  assert.match(js, /if \(chap\) path\.dataset\.chap = b\.n; else path\.dataset\.band = b\.n;/,
    '章括号与阶段括号共用了 data-band：选中态与跨块连线会互相冒领');
  assert.match(js, /'#wires path\[data-band\]\.on, #wires path\[data-chap\]\.on'/,
    '清除选中态时没把章括号一起清掉，换档后留着一条假的高亮');
  assert.ok(!/querySelectorAll\('#bands \.phl'\)/.test(js),
    '还有代码整取 .phl：章牌也是 .phl，阶段逻辑会把章牌当阶段牌点亮');
  assert.match(js, /S\.chapters = v\.chapters \|\| \[\]/, 'adopt 没把章带进页面');
  assert.match(js, /function showChapter\(ch\)[\s\S]{0,160}renderInspector\(\)/, '点章牌没有打开接手那一页');
  {
    // CHAP_CELLS 在 inspectChapter 上面几行：切片要从字段表起，否则九格的名字全在窗外
    const chapInsp = js.slice(js.indexOf('var CHAP_CELLS'), js.indexOf('function copyHandoff('));
    for (const k of ['范围', '计数', '一开始的目的', '走到哪', '核心规则与原则', '主要任务', '碰过的壁',
      '接下来要注意', '架构现状', '怎么接手'])
      assert.ok(chapInsp.includes(k), `章的接手页缺「${k}」这一格`);
    assert.match(chapInsp, /factRow\(x\[1\], val/, '九格不是按字段表印出来的：改了 CHAP_CELLS 页面不会跟着变');
    assert.match(chapInsp, /模型说明（归纳，不过六条判据） · 写于 /, '章详情页脚没标清那是模型说明');
    assert.match(chapInsp, /这一格没有源（不编）/, '九格空着时没当面说没有源，读者会以为工具漏写');
    assert.match(chapInsp, /这一章里的每一程/, '章页没有把里面的阶段列出来，读者跳不回六格');
    assert.match(chapInsp, /定位到第 '/, '章页没有「定位到第 N 步」的入口');
    assert.match(js, /fetch\(BASE \+ '\/handoff\?chapter=' \+ n/,
      '「复制 handoff」没走 hub 的 /handoff：页面自己拼九格就会和 convledger handoff 漂开');
    assert.match(js, /剪贴板不可用/, '剪贴板被拒时要当面说，不能装作复制成功');
    // 九格的字段名只许有一份：画布与 CLI 的 handoff 读起来必须是同一套
    const jsCells = (js.match(/var CHAP_CELLS = \[[\s\S]*?\];/) || [''])[0];
    const briefSrc = fs.readFileSync(`${tools}/src/brief.mjs`, 'utf8');
    const cliCells = (briefSrc.match(/const NINE = \[[\s\S]*?\];/) || [''])[0];
    const lab = (s) => (s.match(/'[^']*'/g) || []).map((x) => x.slice(1, -1)).filter((x) => /[一-鿿]/.test(x));
    assert.ok(jsCells && cliCells, 'CHAP_CELLS 或 brief 的 NINE 找不到了：九格契约没人守着');
    assert.deepEqual(lab(cliCells), lab(jsCells), '画布九格与 convledger handoff 的格名漂了：同一章在两处读成两套字段');
  }
  {
    const mapSrc = fs.readFileSync(`${tools}/src/map.mjs`, 'utf8');
    assert.match(mapSrc, /rest === '\/handoff'/, 'hub 没有 /handoff 路由，画布的「复制 handoff」拿不到文本');
    assert.match(mapSrc, /handoffText\(readView\(st\.dir\)/, '/handoff 没有复用 src/brief.mjs 那一份渲染器');
  }

  // ⑦b-4 章笔记（第二十轮，用户那句「现在还是长这样啊」）：这一大块的总结要不用点击也读得出——
  //    按屏幕像素排（世界像素的字在 12% 那一档只剩 4px），跟着镜头落进的那一章换，
  //    点开还是九格那一份文本。卡坐在左上角、压在第一行章牌上，所以它自己不吃点击。
  assert.match(html, /<div id="chapnote" hidden/, '画布上没有章笔记：章的总结还藏在一次点击后面');
  assert.match(css, /#chapnote \{[\s\S]{0,500}pointer-events:\s*none/, '章笔记整张卡在吃点击：它压住的那行章牌就点不动了');
  assert.match(css, /#chapnote \.cgo \{[\s\S]{0,200}pointer-events:\s*auto/, '「打开九格」没把点击收回来：卡不吃点击＝这页没有入口');
  {
    const px = /#chapnote \{[\s\S]{0,500}?font-size:\s*([\d.]+)px/.exec(css);
    assert.ok(px, '章笔记没有屏幕像素字号：这一轮修的就是"画了但读不到"');
    assert.ok(parseFloat(px[1]) >= 11, `章笔记字号 ${px[1]}px 太小，「适应」那一档照样读不出`);
  }
  assert.match(js, /function chapInView\(\)[\s\S]{0,400}viewW\(\)/,
    '章笔记的落点没和 centerOn 共用同一个视口口径：「定位到第 N 步」会被算成隔壁那一章');
  assert.match(js, /function chapInView\(\)[\s\S]{0,700}if \(p\.chapter == null\) return;/,
    '章笔记不是按"视口正中那一张块"选章的：读者看的是块，括号只是它的容器');
  assert.match(js, /syncChapNote\(\);/, 'applyCam 没同步章笔记：镜头换了章，卡还停在旧的那一章');
  assert.match(js, /if \(S\.chapFocus !== c\.n\) \{ S\.chapFocus = c\.n; buildChapNote\(c\); markSel\(\); \}/,
    '换章没有重印笔记：文字会停在第一次落定的那一章');
  assert.match(js, /function buildChapNote\(c\)[\s\S]{0,120}if \(!cnGo\) \{/,
    '笔记每次换章都重建 DOM：按下鼠标那一刻按钮被抽掉，点击就丢了（表现为"点了没反应"）');
  assert.match(js, /chapnote\.hidden = true; S\.chapFocus = null/, '没有章时笔记要整张收起：留一张空卡比没有更像出错');
  assert.match(js, /if \(!S\.chapters\.length \|\| !hits\.hidden\)/, '搜索清单出现时章笔记没让位：两张卡叠在同一个左上角');
  assert.match(js, /toggle\('focus', S\.chapFocus != null && \+x\.dataset\.chap === S\.chapFocus\)/,
    '章牌没跟着笔记亮起来：读者不知道这张卡讲的是哪一章');
  assert.equal((js.match(/closest\('[^']*#chapnote[^']*'\)/g) || []).length, 2,
    '章笔记没同时从"拖动"和"双击适应"的排除表里出来：浮层上的按钮会被 stage 抢走指针，click 落到 stage 上');
  assert.ok(js.includes("closest('.p, #bands, #insp, #minimap, #chapnote, #hits')"),
    '命中清单里的按钮没从双击适应的排除表里出来：双击一行结果会顺手把镜头拉远');

  // ⑦c 块右栏回答五件事 + 查看原文（2026-10-27 第十七轮用户口径）：主线任务是什么、这块在任务的哪个阶段、
  //    你说的 / 我回的 / 做成什么。有模型综述就整行用综述并当面标「模型综述 · 依据 Sxx」，
  //    没有就回落成原话/回复/产物并明说「这块还没有模型综述」——两条路都不许含糊。
  //    段/句/回合/规模/计数行一律不进面板，文件名也不上屏；正文按锚点现读，面板里不留副本。
  const inspAt = js.indexOf('function inspectPart(p)');
  const blockInsp = js.slice(inspAt, js.indexOf('function renderInspector()', inspAt));
  const inspHelpers = js.slice(js.indexOf('var FILE_KINDS'), inspAt);
  assert.match(blockInsp, /factRow\('任务', who\)/, '右栏没写这块属于哪条任务');
  assert.match(blockInsp, /'插曲任务 · ' : '主线任务 · '/, '右栏没区分主线任务和插曲任务');
  assert.match(blockInsp, /taskName\(t\)/, '右栏没给出任务题名');
  assert.match(blockInsp, /'第 ' \+ p\.step \+ ' 步 \/ 共 ' \+ \(S\.v\.mainSteps \|\| 0\) \+ ' 步'[\s\S]{0,400}?factRow\('阶段', stageCell\)/,
    '主线块没写它在整个进度里的第几步');
  assert.match(blockInsp, /' · 这条任务的第 ' \+ st\.k \+ ' 块 \/ 共 ' \+ st\.m \+ ' 块（第 ' /, '右栏没写这是任务的第几块、跨第几步');
  assert.match(blockInsp, /p\.step == null\) \{[\s\S]{0,420}?factRow\('夹在哪', btw\)/, '插曲块没写夹在哪两步之间');
  assert.match(blockInsp, /factRow\('我的要求'/, '右栏没写「我的要求」——用户要的是你理解的诉求');
  assert.match(blockInsp, /factRow\('经验'/, '右栏没写「经验」');
  assert.ok(!/factRow\('你说的'/.test(blockInsp), '右栏还在重复「你说的」——原文在下面，别再搬一遍');
  assert.ok(!/factRow\('我回的'/.test(blockInsp), '右栏还在重复「我回的」——原文在下面，别再搬一遍');
  assert.match(blockInsp, /factRow\('做成什么'/, '右栏没写「做成什么」');
  assert.ok(!/factRow\('(为什么做|本次完成|实现了什么)'/.test(blockInsp),
    '第十五轮的三行（为什么做/本次完成/实现了什么）没被综述三行取代——同一件事不该换三种说法');
  assert.match(blockInsp, /if \(p\.sum\) \{[\s\S]{0,520}p\.sum\.need[\s\S]{0,240}p\.sum\.lesson[\s\S]{0,240}p\.sum\.done/,
    '有综述时右栏没把 need/lesson/done 放进「我的要求/经验/做成什么」');
  assert.match(blockInsp, /p\.sum\.need \|\| p\.sum\.said/, '旧综述没有 need 时没回落到「你说」摘要');
  assert.match(blockInsp, /这一步在做/, '任务行没说明这一块的主线任务在做什么');
  assert.match(js, /未划入阶段（尾段/, '尾段块没标清它还没划入阶段');
  assert.match(blockInsp, /模型综述（归纳，不过六条判据） · 依据 '/, '右栏没标清那是模型综述及其依据段');
  assert.ok(!/这块还没有模型综述/.test(blockInsp), '没综述的块不再写「还没有模型综述」——改标「待补综述」+ 原文截断');
  assert.match(blockInsp, /待补综述 · 以上「我的要求」是原文截断/, '没综述时右栏要标「待补综述」并说明是原文截断');
  assert.match(blockInsp, /askRaw \? \(askRaw\.length > 140/, '没综述时右栏用真人原话截断，不空着');
  assert.match(js, /sum: s\.sum \|\| null, sumFrom: s\.sumFrom \|\| ''/, 'partsOf 没把综述带进页面，右栏只会永远回落成原话');
  assert.match(js, /'msrc', '模型综述 · 依据 ' \+ p\.sumFrom/, '中景卡没把出处标成「模型综述 · 依据 Sxx」');
  assert.match(js, /p\.sum \? p\.sum\.done : p\.solved/, '中景卡底还在用规则层的 solved，而不是综述的 done');
  assert.match(blockInsp, /'改了' \+ cnJoin\(kindList\(files\)\)/, '回落路径没按文件类别说人话');
  assert.ok(!/\bp\.made\b|\bp\.outs\b/.test(blockInsp), '「做成什么」又把产物文件清单堆回面板了');
  assert.match(inspHelpers, /var FILE_KINDS = \['页面脚本', '样式', '测试'/, '回落路径的文件分类表不在（文件名会直接上屏）');

  assert.ok(!/factRow\('(句|段|回合|规模|计数行|已证|压缩|完成度)'/.test(blockInsp),
    '块右栏又把句/段/回合/规模这些账单行堆回来了——面板是摘要，不是账本');
  assert.match(blockInsp, /p\.segIds\.forEach/, '块右栏要逐段列出内部段（2026-11-16 用户口径：一块常含多步，不能只剩一句开头）');
  assert.match(blockInsp, /dataset\.label = '查看原文'/, '右栏的正文入口不叫「查看原文」');
  assert.match(js, /function bodyBlock\(id, host, btn(?:, after)?\) \{[\s\S]{0,400}btn\.textContent = pre\.hidden \? label : '收起原文'/,
    '正文按钮收起后没回到调用方给的叫法（块上是「查看原文」）');
});

// 真实外项目会话咬出来的：块内一句话都没有、又没有模型综述时，mark 曾算出字符串
// "undefined"（nameCell 把 n=undefined 原样返回，下一支 String(n) 把它当成了文件名），
// brief 首行于是印出《undefined》。题名只认「真有个名字」，没有就如实空着。
test('块名兜底：块里没有可当题的话时，mark 落成占位符而不是字符串 undefined', () => {
  const nodes = [{ id: 'S01', t0: 1, t1: 2, compact: false, task: 'B01', say: '', files: [], wrote: 0 }];
  const { steps } = stepsOf(nodes, [], [{ id: 'B01', title: '' }], [{ id: 'B01', head: 'S01', host: '', depth: 0, rejoin: '' }]);
  assert.equal(steps.length, 1, '单段夹具没建成一块');
  assert.equal(steps[0].mark, '—', `块内无话可题时应落成占位符，实际 ${JSON.stringify(steps[0].mark)}`);
  const text = briefText({ meta: { session: 'fixture', segs: 1 }, steps, phases: [], mainSteps: 1 }, []);
  assert.doesNotMatch(text, /undefined/, '简报把 undefined 当成块名印出来了');
  assert.match(text.split('\n')[1], /《（无题名）》/, '没有题名时应如实写「无题名」，不许拿占位符冒名');
});

// 链路自检：缺什么就列什么，不替模型写内容。
test('链路自检：缺综述、题名、尾段阶段都列出来', () => {
  const base = fixture('outstanding');
  const dir = writeStore(`${base}/store`, built);
  const o = outstandingFor({ storeRoot: `${base}/store`, sessionId: ledger.sessionId, cwd: ledger.cwd });
  const v = readView(dir);
  assert.equal(o.missingBlocks.length, v.steps.filter((s) => !s.sum).length, '缺综述的块数不对');
  assert.ok(o.items.some((x) => /块综述缺/.test(x)), '缺综述没列出来');
  assert.ok(o.items.some((x) => /支线题名缺/.test(x)), '缺任务题名没列出来');
  if (v.tail) {
    assert.ok(o.items.some((x) => /尾段第/.test(x)), '尾段没阶段说明没列出来');
    assert.equal(o.draftRanges[0][0], v.tail.from, '尾段草稿区间没从尾段起点开始');
    assert.equal(o.draftRanges[o.draftRanges.length - 1][1], v.tail.to, '尾段草稿区间没盖到尾段末步');
    if (o.draftRanges.length > 1) assert.ok(o.draftRanges.every(([a, b]) => b - a + 1 >= 2), '尾段草稿留了单步段');
  }
  fs.rmSync(base, { recursive: true, force: true });
});

// 块综述层（第十七轮）：用户要的是「理解原话后归纳」，不是把原话剪一段贴回来。
// 四道闸门都必须能独立挡人：原话截段、编没见过的名字、超字数、旧锚点。
test('块综述层：模型归纳走四道闸门，原话截段与旧锚点都被挡在外面', () => {
  const root = fixture('summaries');
  const synth = synthStore();                    // 自带夹具：不依赖本机那段会话恰好写了什么
  const dir = writeStore(root, synth.built);
  const tableFile = `${dir}/summaries.json`;
  fs.rmSync(tableFile, { force: true });          // 上一次跑留下的表会让"没有综述就回落"的断言失真
  const v = readView(dir);
  const blocks = v.steps, tasks = v.tasks;
  const totals = { mainSteps: v.mainSteps, blocks: blocks.length, nodes: v.nodes.length };

  // 挑一块带整句真人原话的：反截段要拿真正的原话去试，不能拿自己编的句子
  const b = blocks.find((s) => /[\u4e00-\u9fa5]{16}/.test(s.say || ''));
  assert.ok(b, '没有一块带 ≥16 字中文原话——反截段闸门没法测');
  const quote = (b.say.match(/[\u4e00-\u9fa5]{16,}/) || [])[0];
  assert.ok(quote, `块 ${b.i} 的原话里挑不出一段 16 字中文：${b.say}`);
  const before = { gist: b.gist, mark: b.mark };

  const good = {
    segs: b.segIds.slice(),
    short: '综述层',
    title: '给每块写模型综述，不再剪原话',
    said: '你要的是理解原话之后归纳，而不是把原话剪一段贴回来当总结',
    answered: '新增综述外挂表与四道闸门，页面改成直接讲这块做了什么',
    done: '综述层落地，原话截段被机械拦下',
    need: '用户要的是理解原话后的归纳，不是把原话剪一段贴回来',
    lesson: '综述只做归纳；原话留在原文里，截段会被闸门挡下',
  };
  const ok = validateSummary(good, b, v.nodes, tasks, totals);
  assert.ok(ok.ok, `一份正经综述被闸门挡了：${ok.errors.join('；')}`);
  assert.equal(ok.row.basis, 'model', '综述被写成了非 model 的基别——它会混进六条判据');
  assert.equal(ok.row.hash, blockHash(b, v.nodes), '落盘行的 hash 不是这一块的段锚点');
  assert.equal(ok.row.need, good.need, 'need 没被带进落盘行');
  assert.equal(ok.row.lesson, good.lesson, 'lesson 没被带进落盘行');
  // ① 长度双层上限（2026-12-05 用户定）：目标值只是卡片首选尺寸——
  //    目标×2 以内照收（lenient 报告、账本存全文、卡片 clamp 折叠），只有超过×2 才拒收重写
  const overNeed = validateSummary({ ...good, need: '字'.repeat(SUMMARY_NEED_MAX + 1) }, b, v.nodes, tasks, totals);
  assert.ok(overNeed.ok, `need ${SUMMARY_NEED_MAX + 1} 字（目标+1，两倍内）不该拒收——打回重写白烧 token：${overNeed.errors.join('；')}`);
  assert.ok(overNeed.lenient?.some((e) => /need/.test(e)), '超目标长度的综述要有 lenient 报告，不然用户不知道它超了');
  assert.ok(!validateSummary({ ...good, need: '字'.repeat(SUMMARY_NEED_MAX * 2 + 1) }, b, v.nodes, tasks, totals).ok,
    `need 超过软上限（目标×${SUMMARY_SOFT_MULTIPLIER ?? 2}）必须拒——真失控才值得重写`);
  assert.ok(validateSummary({ ...good, lesson: '字'.repeat(SUMMARY_LESSON_MAX * 2 + 1) }, b, v.nodes, tasks, totals)
    .errors.some((e) => /lesson/.test(e)), `lesson 超过软上限没被挡`);

  // ② 反截段：整格就是把原话剪下来的一段（≥8 字）→ 拒收
  const cut = validateSummary({ ...good, said: quote.slice(0, 16) }, b, v.nodes, tasks, totals);
  assert.ok(!cut.ok && cut.errors.some((e) => /原话截段/.test(e)),
    `把原话剪 16 字当「你说的」居然过闸：「${quote.slice(0, 16)}」`);
  // ③ 接地：编一个块素材里没出现过的文件名 → 拒收
  const madeUp = validateSummary({ ...good, answered: '顺手加了 summarize-extra.mjs 这个文件' }, b, v.nodes, tasks, totals);
  assert.ok(!madeUp.ok && madeUp.errors.some((e) => /找不到/.test(e)), '编出来的文件名居然过闸——综述可以编造产物');
  // ① 字数双层上限：目标+1 与两倍内都收下（卡片折叠），超过软上限才拒
  const overTitle = validateSummary({ ...good, title: '字'.repeat(SUMMARY_TITLE_MAX + 1) }, b, v.nodes, tasks, totals);
  assert.ok(overTitle.ok, `title ${SUMMARY_TITLE_MAX + 1} 字（目标+1）不该拒收：${overTitle.errors.join('；')}`);
  assert.ok(validateSummary({ ...good, title: '字'.repeat(SUMMARY_TITLE_MAX * 2 + 1) }, b, v.nodes, tasks, totals)
    .errors.some((e) => /title/.test(e)), `title 超过软上限 ${SUMMARY_TITLE_MAX * 2} 字没被挡`);
  assert.ok(validateSummary({ ...good, short: '一二三四五六七八' }, b, v.nodes, tasks, totals).ok,
    'short 目标+1 格（8 格 > 7）不该拒收——远景 gist 有 clamp 兑底');
  assert.ok(validateSummary({ ...good, short: '一二三四五六七八九十一二三四五' }, b, v.nodes, tasks, totals)
    .errors.some((e) => /short/.test(e)), `short 超过软上限 ${SUMMARY_SHORT_W * 2} 格没被挡`);
  assert.ok(validateSummary({ ...good, answered: '' }, b, v.nodes, tasks, totals)
    .errors.some((e) => /answered 为空/.test(e)), '空着「我回的」也能过闸');
  // ④ 锚点：段列表变了 / 段锚点 hash 变了 → 拒收（旧综述不许贴到新块上）
  assert.ok(validateSummary({ ...good, segs: b.segIds.slice(1) }, b, v.nodes, tasks, totals)
    .errors.some((e) => /segs/.test(e)), '段列表对不上也能过闸');
  assert.ok(validateSummary({ ...good, hash: '0000000000000000' }, b, v.nodes, tasks, totals)
    .errors.some((e) => /hash 对不上/.test(e)), '旧锚点的综述没被挡——它会被贴到已经变了的块上');

  // 任务题名同一组闸门：不能抄支头原话，不能编，不能超 18 字
  const t = tasks.find((x) => x.id === b.dominant);
  assert.ok(t, `块 ${b.i} 的主支 ${b.dominant} 不在任务表里`);
  const tOk = validateTaskTitle({ title: '把块右栏写成人话' }, t, blocks, v.nodes);
  assert.ok(tOk.ok, `一份正经任务题名被挡了：${tOk.errors.join('；')}`);
  const headSay = (v.nodes.find((n) => n.id === t.head) || {}).say || '';
  const headQuote = (headSay.match(/[\u4e00-\u9fa5]{12,}/) || [])[0];
  if (headQuote) {
    assert.ok(!validateTaskTitle({ title: headQuote.slice(0, 12) }, t, blocks, v.nodes).ok,
      `任务题名抄支头原话前 12 字居然过闸：「${headQuote.slice(0, 12)}」`);
  }
  assert.ok(!validateTaskTitle({ title: '把块右栏补上 missing-widget.mjs' }, t, blocks, v.nodes).ok,
    '任务题名里编的文件名过闸了');
  const tLong = validateTaskTitle({ title: '把块右栏的组件清单补齐并同步说明文档与示例' }, t, blocks, v.nodes);
  assert.ok(tLong.ok, `任务题名目标+2 字（20 ≤ 18×2）不该拒收：${tLong.errors.join('；')}`);
  assert.ok(tLong.lenient?.length, '超目标的任务题名要有 lenient 报告');
  assert.ok(!validateTaskTitle({ title: '字'.repeat(SUMMARY_TASK_TITLE_MAX * 2 + 1) }, t, blocks, v.nodes).ok,
    '任务题名超过软上限没被挡');

  // 消费侧：表里的综述必须原样进 payload（gist/mark/sum），别的块不许借用
  writeSummaries(dir, { blocks: { [String(b.i)]: ok.row }, tasks: { [t.id]: tOk.row } });
  const v2 = readView(dir);
  const b2 = v2.steps.find((s) => s.i === b.i);
  assert.equal(b2.gist, good.title, '中景标题没换成模型综述的 title');
  assert.equal(b2.mark, good.short, '远景的题没换成模型综述的 short');
  assert.ok(b2.sum && b2.sum.said === good.said && b2.sum.answered === good.answered && b2.sum.done === good.done,
    'payload 没把综述三格带给页面——右栏只会回落成原话');
  assert.equal(b2.sum.need, good.need, 'payload 没把「我的要求」带给页面');
  assert.equal(b2.sum.lesson, good.lesson, 'payload 没把「经验」带给页面');
  assert.equal(b2.sumFrom, b2.span || b2.segIds[0] || b2.from, '综述的出处段号不对');
  assert.equal(v2.meta.summaries.blocks, 1);
  assert.equal(v2.tasks.find((x) => x.id === t.id).sumTitle, tOk.row.title, '任务题名没进 payload');
  assert.equal(v2.meta.summaries.tasks, 1);
  assert.equal(v2.meta.summaries.dropped, 0);
  for (const s of v2.steps) if (s.i !== b.i) assert.ok(!s.sum, `块 ${s.i} 没有综述却拿到了综述`);
  const les = lessonsOf(dir);
  assert.equal(les.total, 1, '写了 lesson 的块应当出现在可复用经验里');
  assert.equal(les.rows[0].block, b.i);
  assert.equal(les.rows[0].lesson, good.lesson, '经验出口没带出 lesson 原文');
  assert.equal(les.rows[0].need, good.need, '经验出口没带出当时的要求');
  assert.equal(les.rows[0].from, b.segIds[0], '经验出口要能指回原文锚点');

  // 旧锚点失效：改坏那一块的 hash 后重建视图，综述必须被丢掉并回落（不许把旧结论说成新的）
  writeSummaries(dir, { blocks: { [String(b.i)]: { ...ok.row, hash: 'deadbeef' } }, tasks: {} });
  assert.equal(lessonsOf(dir).total, 0, '锚点失效的 lesson 不许留在可复用经验里');
  const v3 = readView(dir);
  const b3 = v3.steps.find((s) => s.i === b.i);
  assert.ok(!b3.sum, '段锚点变了综述还活着');
  assert.equal(b3.gist, before.gist, '综述被丢后没有回落到原来的原话摘要');
  assert.equal(b3.mark, before.mark);
  assert.equal(v3.meta.summaries.dropped, 1, '丢了几条综述要能数出来，否则页面上是静默少字');

  // 表坏了要炸，不许当成空表：下一批写入会把之前所有综述静默覆盖掉
  fs.writeFileSync(tableFile, '{ 这不是 json');
  assert.throws(() => readSummaries(dir), /读不了/, '坏掉的 summaries.json 被当成空表读了——下一次写会清空所有综述');
  fs.rmSync(tableFile, { force: true });
});

// 阶段层（第十七轮）：模型划连续区间、写六格；工具算覆盖面与锚点、逐格反编造。
// 阶段永远 basis:'model'，不进路由层、不过六条判据；表是外挂表，读取时按顺序重排 n。
// 实时区（PRD-blocks-live）：没有阶段表时一条真人提问一块（不再只在压缩点切开、
// 把十几句人话吞成两三块）；第一次写阶段表冻结 askSplitFrom=0，写完块不重切、阶段
// 锚点仍新鲜；没写说明的步如实进「尾段」，整段都没阶段时叫「未划阶段」。
test('没有阶段表时按真人提问切块；写下第一份阶段后块不重切、尾段如实留白', () => {
  const root = fixture('live-split');
  const dir = writeStore(root, built);
  const before = readView(dir);
  assert.equal(before.tail.whole, true, '整段一段阶段都没有时，tail 要标 whole（页面写「未划阶段」）');
  const K = Math.min(44, Math.max(4, Math.floor(before.mainSteps / 3)));
  const idx = {};
  before.nodes.forEach((n, i) => { idx[n.id] = i; });
  const asksIn = (v, s) => v.asks.filter((a) => a.who === '你'
    && !/^\[convledger/.test(String(v.nodes[idx[a.id]]?.say || ''))
    && idx[a.id] >= s.i0 && idx[a.id] <= s.i1).length;
  for (const s of before.steps) assert.ok(asksIn(before, s) <= 1, `没有阶段表时块 ${s.i} 里装了两条以上提问：没有按提问切`);
  assert.ok(before.steps.reduce((n, s) => n + asksIn(before, s), 0) >= 2, '这份夹具里没数到提问，测不出切块');

  const phases = [{ from: 1, to: K, short: '归档区', doing: '先把归档区划出来', state: '归档区已划', effect: '之后按提问切',
    plan: '—', track: '—', refs: [], hash: phaseHash(1, K, before.steps, before.nodes), basis: 'model' }];
  // 第一次写表的冻结值是 0（cli.mjs 同一条规则）：块本来就按提问切，写完不能退回压缩切。
  fs.writeFileSync(path.join(dir, 'phases.json'),
    JSON.stringify({ schema: 'convledger-phases/1', phases, askSplitFrom: 0 }, null, 1));
  const after = readView(dir);
  assert.deepEqual(after.steps.map((s) => [s.i0, s.i1]), before.steps.map((s) => [s.i0, s.i1]),
    '写完第一份阶段后块被重切了（阶段与综述的锚点会当场失效）');
  assert.equal(after.mainSteps, before.mainSteps, '写完阶段后步数变了');
  assert.equal(after.phases.length, 1, '写阶段本身不该让它自己过期');
  assert.deepEqual(after.tail, { from: K + 1, to: after.mainSteps, written: false, whole: false }, '尾段没有如实标出');
});
test('阶段层：模型划边界，工具核覆盖/锚点/反截段，旧锚点整条丢弃', () => {
  const base = fixture('phases');
  const docsRoot = `${base}/docs`;
  const synth = synthStore();
  const dir = writeStore(`${base}/store`, synth.built);
  const tableFile = `${dir}/phases.json`;
  fs.rmSync(tableFile, { force: true });
  fs.rmSync(docsRoot, { recursive: true, force: true });
  fs.mkdirSync(docsRoot, { recursive: true });
  fs.writeFileSync(`${docsRoot}/plan.md`, '# 计划\n\n## 阶段一：骨架\n\n正文\n', 'utf8');
  const docs = scanDocs(docsRoot);
  const hit = docs.list.find((x) => /plan\.md$/.test(x.f) && /阶段一/.test(x.h));
  assert.ok(hit, `文档扫描没找到自己写的标题：${docs.list.slice(0, 3).map((x) => x.f + '›' + x.h).join('；')}`);
  assert.equal(resolveRef(docs, hit.id).h, hit.h, `D 编号 ${hit.id} 解析不回原标题`);
  assert.equal(resolveRef(docs, 'D999'), null, '假 D 编号居然解析成功');

  const v = readView(dir);
  const M = v.mainSteps;
  assert.ok(M >= 3, `主线只有 ${M} 步，阶段表没法测`);
  const ctx = { steps: v.steps, nodes: v.nodes, totals: { mainSteps: M, blocks: v.steps.length, nodes: v.nodes.length }, docs };
  const head = {
    from: 1, to: M - 1, short: '起手', doing: '先把账本骨架和命令行出口立起来，后面所有判断都挂在这套账上',
    state: '主线走到第 ' + (M - 1) + ' 步，骨架已经能出每一段的账', effect: '后半程都在这套结构上继续加层',
    plan: '按计划文档推进第一阶段', track: '进度文档记到这一段', refs: [hit.id],
  };
  const tail = { from: M, to: M, short: '收尾', doing: '最后一步把路径闭合，说清下一步从哪起', state: '正好走到末步',
    effect: '这一段结束时路线图能自己讲清', plan: '—', track: '—', refs: [] };
  const okAll = validatePhases([head, tail], ctx);
  assert.ok(okAll.ok, `一份合法阶段表被挡了：${okAll.errors.join('；')}`);
  assert.equal(okAll.rows.length, 2);
  // 尾段允许留白：只写到已收口的一步，末步还在长也不该被强行要求覆盖
  assert.ok(validatePhases([{ ...head, to: M - 1 }], ctx).ok, '允许的阶段表在末步留白时被挡了');
  assert.ok(!('n' in okAll.rows[0]), 'n 不该由写入口落盘——读取时按顺序重排，删掉中间一段也不留空号');
  assert.equal(okAll.rows[0].hash, phaseHash(1, M - 1, v.steps, v.nodes), 'hash 不是这一段全部段锚点的拼接');
  assert.deepEqual(okAll.rows[0].segs, phaseSegs(1, M - 1, v.steps), 'segs 不是按链序算出来的段列表');
  assert.deepEqual(okAll.rows[0].refs, [{ f: hit.f, h: hit.h }], 'D 编号没在写入口解析成文件+标题');
  assert.equal(okAll.rows[0].basis, 'model', '阶段被写成了非 model 的基别——它会在页面上冒充已证结论');

  const fails = (entries, re, label) => {
    const r = validatePhases(entries, ctx);
    assert.ok(!r.ok && r.errors.some((e) => re.test(e)), `${label}：居然过闸 / 错误不对——${r.errors.join(' | ')}`);
  };
  fails([{ ...head, to: M - 2 }, tail], /没有被任何阶段覆盖/, '少了一步');
  fails([{ ...head, to: M - 1 }, { ...tail, from: M - 1 }], /重叠/, '两段重叠');
  fails([{ ...head, to: 0 }], /不合法/, '区间倒了过来');
  fails([{ ...head, from: 2 }], /必须从第 1 步开始/, '开头留空');
  fails([{ ...head, to: M + 1 }, tail], /不合法/, '尾部越界');
  fails([{ ...head, to: 1 }, { ...tail, from: 2, to: M }], /至少 2 步/, '非末段只有 1 步');

  const qb = v.steps.find((s) => s.step != null && s.step < M && /[\u4e00-\u9fa5]{16}/.test(s.say || ''));
  assert.ok(qb, '第一段里没有 ≥16 字中文原话——反截段闸门没法测');
  const q = (qb.say.match(/[\u4e00-\u9fa5]{16,}/) || [])[0].slice(0, 16);
  fails([{ ...head, doing: q }, tail], /原话截段/, '六格是原话的连续截段');
  fails([{ ...head, doing: '顺手加了 xyz-widget.mjs' }, tail], /找不到/, '编了没见过的文件名');
  fails([{ ...head, refs: ['D999'] }, tail], /不在这次的文档清单/, '引用了一个不存在的 D 编号');
  fails([{ ...head, refs: [] }, tail], /没有引用任何文档章节/, 'plan/track 有正文却没有引用');
  fails([{ ...head, doing: '' }, tail], /doing 为空/, '六格有一格空着');
  fails([{ ...head, short: '一二三四五六七八九十一' }, tail], /short/, 'short 超宽');

  // 写盘 → 读取：n 按顺序重排、块拿到 phase 号、规则由账本复算（不是模型填的）
  writePhases(dir, { askSplitFrom: 0, phases: okAll.rows });
  const v2 = readView(dir);
  assert.equal(v2.phases.length, 2);
  assert.equal(v2.meta.phases.written, 2);
  assert.equal(v2.meta.phases.dropped, 0);
  assert.deepEqual(v2.phases.map((p) => p.n), [1, 2]);
  assert.equal(v2.phases[0].blocks, v2.steps.filter((s) => s.phase === 1).length, '块没拿到 phase 号');
  assert.ok(v2.steps.filter((s) => s.phase === 2 && s.step != null).every((s) => s.step === M), '第二段把别的块也标成了自己');
  assert.ok(v2.phases[0].rules.every((r) => (v2.nodes.find((n) => n.id === r.id) || {}).basis === 'verified'),
    '规则格里混进了没过判据的段');

  // 旧锚点：改坏 hash → 整条丢弃、剩余重排（不留空号），块回落成没有阶段
  writePhases(dir, { askSplitFrom: 0, phases: [{ ...okAll.rows[0], hash: 'deadbeef' }, okAll.rows[1]] });
  const v3 = readView(dir);
  assert.equal(v3.phases.length, 1, '锚点对不上的阶段还活着——旧说明会被贴到新块上');
  assert.equal(v3.meta.phases.dropped, 1);
  assert.equal(v3.phases[0].n, 1);
  assert.equal(v3.phases[0].from, M, '剩下的那一段没有重排成第 1 号');
  assert.ok(v3.steps.filter((s) => s.step != null && s.step < M).every((s) => !s.phase), '被丢掉的阶段仍挂在块上');

  // 尾部还在长：to 越界 → 丢弃，不拿旧说明挂新内容
  writePhases(dir, { askSplitFrom: 0, phases: [{ ...okAll.rows[0], to: M + 1 }] });
  assert.equal(readView(dir).meta.phases.dropped, 1, '越界的阶段没被丢');

  // 坏表要炸，不许当空表：下一批写入会把之前所有阶段静默覆盖
  fs.writeFileSync(tableFile, '{ 这不是 json');
  assert.throws(() => readPhases(dir), /读不了/, '坏掉的 phases.json 被当成空表读了');
  fs.rmSync(tableFile, { force: true });
});

// 两级入口（brief）：第一级照抄阶段表的摘要，第二级给六格与块表。
// 这不是又一次"生成总结"——它一个字都不许改，尾段没写就必须说没写。
test('brief：阶段摘要照抄、尾段如实空着、预算封顶、六格逐字', () => {

  const base = fixture('brief');
  const dir = writeStore(`${base}/store`, built);
  fs.rmSync(`${dir}/phases.json`, { force: true });
  const v = readView(dir);
  const M = v.mainSteps;
  assert.ok(M >= 4, `主线只有 ${M} 步，尾段与块表没法测`);
  const sid = ledger.sessionId.slice(0, 8);
  const cli = (args) => spawnSync(process.execPath, ['src/cli.mjs', ...args, '--store', `${base}/store`, '--session', sid], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

  const doing = '先把账本骨架和命令行出口立起来，后面所有判断都挂在这套账上';
  const state = '骨架已经能出每一段的账';
  const effect = '后半程都在这套结构上继续加层';
  const plan = '按计划文档推进第一阶段';
  const track = '进度文档记到这一段';
  const rows = [{ from: 1, to: M - 2, short: '起手', doing, state, effect, plan, track, refs: [],
    hash: phaseHash(1, M - 2, v.steps, v.nodes), basis: 'model' }];
  writePhases(dir, { askSplitFrom: 0, phases: rows });
  const v1 = readView(dir);
  assert.equal(v1.phases.length, 1, '刚写的阶段没活下来，brief 没有东西可照抄');

  const text = briefText(v1, []);
  const head = text.split('\n')[0];
  assert.match(head, new RegExp(`${segments.length} 段 / ${v1.steps.length} 块 / ${M} 步`), `brief 头行的计数不是复算出来的：${head}`);
  assert.match(head, /阶段 1 段/, 'brief 头行没数阶段');
  assert.match(text, new RegExp(`阶段 1 · 第 1–${M - 2} 步`), 'brief 漏了阶段 1 的区间');
  assert.ok(text.includes('起手'), 'brief 漏了阶段短名');
  assert.ok(text.includes(doing) && text.includes(effect), 'brief 的阶段行不是阶段表的原文');
  assert.match(text, new RegExp(`尾段：第 ${M - 1}–${M} 步`), '没覆盖的尾步没有如实写出来');
  assert.equal((text.match(/^阶段 \d+ · /gm) || []).length, v1.phases.length, 'brief 里的阶段数 ≠ 新鲜阶段数');
  assert.ok(v1.phases.every((p) => p.to <= M - 2), '未覆盖的尾步被算进了某个阶段');
  assert.ok(tok(text) <= 1800, `brief 花了 ${tok(text)} token，超了 1800 的预算`);

  // 补满：尾段声明必须消失——覆盖满了还喊尾段，等于把两段合成一段的假话
  writePhases(dir, { askSplitFrom: 0, phases: [...rows, { from: M - 1, to: M, short: '收尾', doing: '最后两步把路径闭合，说清下一步从哪起',
    state: '正好走到末步', effect: '这一段结束时路线图能自己讲清', plan: '—', track: '—', refs: [],
    hash: phaseHash(M - 1, M, v.steps, v.nodes), basis: 'model' }] });
  const v2 = readView(dir);
  assert.equal(v2.phases.length, 2, '补满的阶段表没全活下来');
  const text2 = briefText(v2, []);
  assert.ok(!/尾段：/.test(text2), '覆盖满了还在喊尾段');
  assert.match(text2, new RegExp(`阶段 2 · 第 ${M - 1}–${M} 步`));

  // 第二级：六格逐字，一个都不许改写
  const detail = phaseDetailText(v2, 1);
  assert.equal(typeof detail, 'string', `brief --phase 1 出错了：${detail.error}`);
  for (const [k, val] of [['做了', doing], ['进度', state], ['成了', effect], ['对照', plan], ['进度文件', track]]) {
    assert.ok(detail.includes(`${k}：${val}`), `brief --phase 的第 ${k} 格不是逐字原文`);
  }
  assert.ok(detail.includes(`块 ${v2.phases[0].fromBlock}–${v2.phases[0].toBlock}`), '第二级没给块区间');

  // 走 CLI：与模块同文；越界/零号阶段必须非零退出
  const r = cli(['brief', '--phase', '1']);
  assert.equal(r.status, 0, `brief --phase 1 退出码 ${r.status}：${r.stdout}${r.stderr}`);
  assert.equal(r.stdout, detail, 'CLI 的 brief --phase 与模块输出不一致');
  for (const n of ['99', '0']) {
    const bad = cli(['brief', '--phase', n]);
    assert.notEqual(bad.status, 0, `--phase ${n} 居然退出 0`);
  }
  assert.match(cli(['brief', '--phase', '99']).stdout, /没有阶段 99/);

  // 空表：如实说没有阶段，不编一个
  fs.rmSync(`${dir}/phases.json`, { force: true });
  const v3 = readView(dir);
  const text3 = briefText(v3, []);
  assert.match(text3, /还没有阶段说明/, '没有阶段表时 brief 没有如实说没有');
  assert.match(text3, new RegExp(`尾段：第 1–${M} 步`), '没有阶段表时不该说任何步被覆盖');
  assert.ok(!/^阶段 \d+ · /m.test(text3), '空表时 brief 编出了阶段');
});

// 章层（PRD-chapters）：575 段这种会话，brief 全量已经超注入预算（实测 2,824 tok vs 硬顶 2,000，
// 压缩后拿到的是被砍掉前段阶段的截断版）。章层把"几十步一程"压成一行 + 只展开最后一章，
// 这一条同时钉住三件事：边界必须落在阶段边界上、九格过同一套反编造闸门、注入真的变小了。
test('章层：边界跟着阶段走、九格过闸门、brief 换成章模式且真的更短', () => {
  const base = fixture('chapters');
  const synth = synthStore();
  const dir = writeStore(`${base}/store`, synth.built);
  const docsRoot = `${base}/docs`;
  fs.rmSync(`${dir}/chapters.json`, { force: true });
  fs.rmSync(docsRoot, { recursive: true, force: true });
  fs.mkdirSync(docsRoot, { recursive: true });
  fs.writeFileSync(`${docsRoot}/plan.md`, '# 计划\n\n## 章一：骨架\n\n正文\n', 'utf8');
  const docs = scanDocs(docsRoot);
  const hit = docs.list.find((x) => /plan\.md$/.test(x.f) && /章一/.test(x.h));
  assert.ok(hit, `文档扫描没找到自己写的标题：${docs.list.slice(0, 3).map((x) => x.f + '›' + x.h).join('；')}`);

  const v = readView(dir);
  const M = v.mainSteps;
  assert.ok(M >= 60, `主线只有 ${M} 步，切不出十二段阶段（章要盖住多段才比阶段层省）`);
  const pctx = { steps: v.steps, nodes: v.nodes, totals: { mainSteps: M, blocks: v.steps.length, nodes: v.nodes.length }, docs };
  // 十二段等分阶段：章层的全部意义是「多程并成一章」，四段阶段试不出成本差。
  const cut = (i) => Math.floor(M * i / 12);
  const ph = (from, to) => ({ from, to, short: '起手', doing: '先把账本骨架和命令行出口立起来，后面所有判断都挂在这套账上',
    state: '骨架已经能出每一段的账', effect: '后半程都在这套结构上继续加层',
    plan: '按计划文档推进第一阶段', track: '进度文档记到这一段', refs: [hit.id] });
  const prow = validatePhases(Array.from({ length: 12 }, (_, i) => ph(cut(i) + 1, cut(i + 1))), pctx);
  assert.ok(prow.ok, `夹具的阶段表没过闸门：${prow.errors.join('；')}`);
  writePhases(dir, { askSplitFrom: 0, phases: prow.rows });
  const v2 = readView(dir);
  assert.equal(v2.phases.length, 12, '十二段阶段没全活下来，章没法对齐');

  const cctx = { steps: v2.steps, nodes: v2.nodes, phases: v2.phases, docs, requests: [],
    totals: { mainSteps: M, blocks: v2.steps.length, nodes: v2.nodes.length } };
  const chap = { from: 1, to: cut(9), short: '起手到骨架',
    goal: '先把对话变成能复算的结构账本，再让页面与命令行读同一份',
    where: '骨架、命令行出口与本机页面都立住了，后面每一程都挂在这套账上',
    rules: '派生优先：正文不搬进账本，回源读；没有就如实说没有',
    tasks: '建账、切块、锚点回读、画布首版、增量入口',
    walls: '取材太贵与自测跟着长大会拖慢复跑，都靠精确到字符串的修订解决',
    cautions: '提交只走显式清单；推送要等另一句；闸门不许为覆盖率放宽',
    arch: '段块步阶段四层，外挂表带锚点，一个服务所有会话',
    handoff: '先读简报，再看块表，要原文按段回读', refs: [hit.id] };
  const one = validateChapters([chap], cctx);
  assert.ok(one.ok, `一份合法章表被挡了：${one.errors.join('；')}`);
  assert.equal(one.rows[0].hash, phaseHash(1, cut(9), v2.steps, v2.nodes), '章的 hash 不是这一程全部段锚点的拼接');
  assert.equal(one.rows[0].basis, 'model', '章被写成了非 model 的基别——它会在页面上冒充已证结论');

  const bad = (patch, re, label) => {
    const r = validateChapters([Object.assign({}, chap, patch)], cctx);
    assert.ok(!r.ok && r.errors.some((e) => re.test(e)), `${label}：居然过闸 / 错误不对——${r.errors.join(' | ')}`);
  };
  bad({ to: cut(9) - 1 }, /章边界必须落在阶段边界上/, '边界切进了一程中间');
  bad({ from: 2 }, /必须与阶段边界重合|必须从第 1 步开始/, '章开头不从第 1 步');
  bad({ to: cut(2) }, /少于 3 个/, '只盖两段还叫一章');
  bad({ handoff: 'xyz-widget.mjs' }, /在章素材里找不到/, '编了没见过的名字');
  bad({ arch: '' }, /arch（架构现状）为空|arch 为空/, '九格有一格空着');
  bad({ goal: '一'.repeat(70) }, /goal \d+ 字 > 60/, '目的超上限');
  const qb = v2.steps.find((s) => s.step != null && s.step <= cut(9) && /[\u4e00-\u9fa5]{16}/.test(s.say || ''));
  const q = (qb.say.match(/[\u4e00-\u9fa5]{16,}/) || [])[0].slice(0, 16);
  bad({ tasks: q }, /原话截段/, '某格是原话的连续截段');
  // 整表判据：漏一程、两章重叠、章停在一程中间
  assert.ok(!validateChapters([chap, Object.assign({}, chap, { from: cut(9) + 2, to: M })], cctx).ok, '章之间漏了一程却没被挡');
  assert.ok(!validateChapters([chap, Object.assign({}, chap, { from: cut(9), to: M })], cctx).ok, '两章重叠却没被挡');
  const noTail = validateChapters([chap, { ...chap, from: cut(9) + 1, to: cut(9) + 2 }], cctx);
  assert.ok(!noTail.ok && noTail.errors.some((e) => /一个阶段都没有|章边界必须落在阶段边界上|少于 3 个/.test(e)), `章停在一程中间、没盖满整段阶段却没被挡：${noTail.errors.join(' | ')}`);

  // 两章：第一章程头六程，第二章程尾三程——brief 只展开最后一章，这才是省的地方
  const two = validateChapters([{ ...chap, to: cut(6) }, { ...chap, from: cut(6) + 1, to: cut(9) }], cctx);
  assert.ok(two.ok, `两章表被挡了：${two.errors.join('；')}`);
  writeChapters(dir, { chapters: two.rows });
  const v3 = readView(dir);
  assert.equal(v3.chapters.length, 2, '章没落进视图');
  assert.equal(v3.meta.chapters.written, 2);
  assert.equal(v3.meta.chapters.dropped, 0);
  assert.ok(v3.steps.filter((s) => s.chapter === 1).length >= 3, '章里的块没拿到 chapter 号');
  assert.deepEqual(v3.chapters[0].phaseNs, [1, 2, 3, 4, 5, 6], '章没数清自己盖了哪几段阶段');
  assert.deepEqual(v3.chapters[1].phaseNs, [7, 8, 9], '第二章的阶段号没接着数');

  // 接手一页：九格逐字 + 基别限定，且默认给最后一个已写章
  const page = handoffText(v3, null);
  assert.ok(!page.error, `handoff 出错：${page.error}`);
  for (const [k, val] of [['一开始的目的', chap.goal], ['走到哪', chap.where], ['核心规则与原则', chap.rules],
    ['主要任务', chap.tasks], ['碰过的壁', chap.walls], ['接下来要注意', chap.cautions],
    ['架构现状', chap.arch], ['怎么接手', chap.handoff]]) {
    assert.ok(page.text.includes(`${k}：${val}`), `接手页的「${k}」不是逐字原文`);
  }
  assert.match(page.text, /basis=model（归纳，不过六条判据）/, '接手页没标出这是模型归纳');
  assert.match(page.text, new RegExp(`阶段 7 · 第 ${cut(6) + 1}–`), '接手页没列这一章的阶段，或默认没给最后一章');
  assert.ok(handoffText(v3, 9).error, '不存在的章号居然给出了接手页');
  assert.match(chapterDetailText(v3, 1).text, /怎么接手/, 'brief --chapter 走的不是同一份渲染');

  // 注入：章模式必须比阶段模式短，且不超预算；这是这一层存在的全部理由
  const phaseMode = briefText(v2, []);
  const chapterMode = briefText(v3, []);
  assert.match(chapterMode, new RegExp(`章 1 · 第 1–${cut(6)} 步`), 'brief 没把章摆在最前面');
  assert.match(chapterMode, /第 2 章展开：/, '最后一章没展开');
  assert.ok(!/^  做了：/m.test(chapterMode), '章模式还在逐段复读阶段的「做了」');
  assert.ok(tok(chapterMode) < tok(phaseMode), `章模式没比阶段模式短：${tok(chapterMode)} vs ${tok(phaseMode)}`);
  assert.ok(tok(chapterMode) <= 1800, `章模式 brief 花了 ${tok(chapterMode)} tok，超了 1800 的预算`);
  assert.match(chapterMode, new RegExp(`未成章：第 ${cut(9) + 1}–${M} 步`), '还剩三程没成章却没如实说');

  // 锚点失效：区间内任一段改写 → 整章掉出去，brief 退回阶段模式（不拿旧章话对新内容说）
  const rows = two.rows.map((r) => ({ ...r, hash: 'deadbeef' }));
  writeChapters(dir, { chapters: rows });
  const v4 = readView(dir);
  assert.equal(v4.chapters.length, 0, 'hash 坏了章还留在视图里——旧章话会挂到新内容上');
  assert.equal(v4.meta.chapters.dropped, 2);
  assert.match(briefText(v4, []), /^  做了：/m, '章失效后 brief 没退回阶段模式');

  // CLI：与模块同文；空表/越界都要如实退出
  const sid = synth.ledger.sessionId.slice(0, 8);
  const cli = (args, input) => spawnSync(process.execPath, ['src/cli.mjs', ...args, '--store', `${base}/store`, '--session', sid],
    { cwd: tools, encoding: 'utf8', input });
  writeChapters(dir, { chapters: two.rows });
  const list = cli(['chapters']);
  assert.equal(list.status, 0, `chapters 退出 ${list.status}：${list.stdout}${list.stderr}`);
  assert.match(list.stdout, /章表 · 2 章 \/ 12 阶段/, '章表列表没给章数与阶段数');
  const dig = cli(['chapters', '--digest']);
  assert.equal(dig.status, 0, `chapters --digest 退出 ${dig.status}：${dig.stdout}${dig.stderr}`);
  assert.match(dig.stdout, /候选区间 第 \d+–\d+ 步/, '没写过的那一章没给出候选区间');
  assert.match(dig.stdout, /九格：/, '素材没把九格上限说清');
  const ho = cli(['handoff']);
  assert.equal(ho.status, 0, `handoff 退出 ${ho.status}`);
  assert.equal(ho.stdout, page.text, 'CLI 的 handoff 与模块输出不一致');
  assert.notEqual(cli(['handoff', '9']).status, 0, '不存在的章号在 CLI 里居然退出 0');
  const bc = cli(['brief', '--chapter', '1']);
  assert.equal(bc.status, 0, `brief --chapter 1 退出 ${bc.status}`);
  assert.match(bc.stdout, /怎么接手：/, 'brief --chapter 没给接手指引');
  fs.rmSync(base, { recursive: true, force: true });
});

// 落盘用的账本必须就是这张表要进去的那个账本：活会话每几秒长一段，先校验后重建会把
// 刚写的锚点当场作废（第十八轮写尾段阶段就是这么踩中的——落盘回执说 10 段，brief 只认 9 段）。
const storeDirOf = (root) => {
  const hit = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory());
  assert.equal(hit.length, 1, `${root} 里应该有且只有一个账本，实际 ${hit.length} 个`);
  return `${root}/${hit[0].name}`;
};

test('brief 章太多：先保尾部与协作，再从最旧省章，总预算不超', () => {
  const mk = (n, i) => ({ n, from: i * 8 + 1, to: (i + 1) * 8, fromBlock: i + 2, toBlock: i + 3, phaseSpan: `阶段 ${i + 1}`, short: `第${n}章`, goal: `第${n}章的目的` });
  const ch = Array.from({ length: 60 }, (_, i) => mk(i + 1, i));
  Object.assign(ch[59], { where: '最近一程做了什么', rules: '规则一', tasks: '任务一', walls: '碰壁一', cautions: '注意事项一', arch: '架构一', handoff: '接手一' });
  const v = { meta: { session: 'fixture', segs: 320, cwd: 'D:/proj' }, steps: [], phases: [], mainSteps: 320, chapters: ch };
  const text = briefText(v, [], [{ tag: '规则', text: '协作偏好一' }], { reserve: 500 });
  assert.ok(tok(text) <= 1800, `brief 超预算：${tok(text)}`);
  for (const k of ['走到哪：最近一程做了什么', '协作（这个人在这类事上要的，来自记忆）', '查法：', '第 60 章展开：', '前面 ']) {
    assert.ok(text.includes(k), `尾部/省章提示缺 ${k}`);
  }
  assert.ok(!text.includes('章 1 · 第 1–8 步'), '预算不够时还硬塞最旧的章');
});

test('外挂表落盘前先按当前源重建：会话在 --put 之间长大了也不许当场过期', () => {

  const base = fixture('grow');
  fs.rmSync(base, { recursive: true, force: true });
  fs.mkdirSync(base, { recursive: true });
  const slice = `${base}/slice.jsonl`;
  // 只取真会话的前 300 行做一次性副本：源日志永远只读，追加只发生在我们自己的副本上
  const lines = fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).slice(0, 300);
  fs.writeFileSync(slice, lines.join('\n') + '\n');
  const at = (root) => readView(writeStore(root, build(slice)));
  const v0 = at(`${base}/store`);                       // T0：账本停在旧源上（等价于 index 过一次）
  const tailHash = v0.nodes[v0.nodes.length - 1].hash;
  fs.appendFileSync(slice, JSON.stringify({ type: 'user', uuid: 'grow-1', timestamp: '2099-01-01T00:00:00.000Z',
    message: { role: 'user', content: [{ type: 'text', text: ' appended turn for the growth regression' }] } }) + '\n');
  const v1 = at(`${base}/scratch`);                     // T1：同一条会话又长了一段
  assert.notEqual(v1.nodes[v1.nodes.length - 1].hash, tailHash, '追加一条回合没有改变尾部锚点——这份夹具测不到生长');

  const table = `${base}/phases.json`;
  fs.writeFileSync(table, JSON.stringify({ phases: [{ from: 1, to: v1.mainSteps, short: '起手',
    doing: '先把骨架立起来，后面所有判断都挂在这套账上', state: '骨架已经能出账', effect: '后半程都在这套结构上加层',
    plan: '—', track: '—', refs: [] }] }, null, 1));
  const r = spawnSync(process.execPath, ['src/cli.mjs', 'phases', '--put', table, '--store', `${base}/store`],
    { cwd: tools, encoding: 'utf8' });
  assert.equal(r.status, 0, `phases --put 在长大的会话上退出 ${r.status}：${r.stdout}${r.stderr}`);
  assert.match(r.stdout, /仍新鲜 1 段/, `落盘回执没有核对重建后的新鲜度：${r.stdout}`);
  const after = readView(storeDirOf(`${base}/store`));
  assert.equal(after.meta.phases.dropped, 0, '刚写的阶段在落盘那一刻就过期了——校验用的账本不是表要进去的那个账本');
  assert.equal(after.phases.length, 1);
  assert.equal(after.nodes[after.nodes.length - 1].hash, v1.nodes[v1.nodes.length - 1].hash,
    '--put 之后账本没有按当前源重建，尾部锚点还是旧的');
  fs.rmSync(base, { recursive: true, force: true });
});

// 这三项原来钉的是「某一段特定历史会话（六个子代理在第 17 轮扇出、第一次压缩落在第几轮）」
// 的手工核对表。那段会话还在长、别的机器上也没有，拿活的当基准就会时红时绿，冻结前只能常年跳过。
// 现在改为 `calibrationFixture()` 现场造一份结构相同的会话：轮次、扇出、边界行号与
// runner 上报的数字都由夹具给定，验的仍是同一条解析链，但不再依赖任何真实会话的内容。
test('synthetic calibration: six Agent calls on one turn are reported as a fan-out', () => {
  const f = calibrationFixture();
  const hit = f.facts.fanouts.find((x) => x.turn === 17);
  assert.ok(hit, 'turn 17 fan-out missing');
  const agent = hit.calls.find((c) => c.name === 'Agent');
  assert.equal(agent?.count, 6, `expected 6 parallel Agent calls, got ${agent?.count}`);
  assert.equal(f.facts.toolCalls.topNames.Agent, 6, '六个 Agent 调用没有全部进工具计数');
});

test('synthetic calibration: a compaction boundary keeps the runner-reported numbers verbatim', () => {
  const f = calibrationFixture();
  const b = f.facts.boundaries[0];
  assert.equal(b.preTokens, 12000);
  assert.equal(b.messagesSummarized, 239);
  assert.equal(b.line, 11, '夹具里的第一个压缩边界固定落在第 11 行');
  assert.equal(b.trigger, 'auto');
  assert.equal(b.postTokens, 3000);
  assert.equal(b.durationMs, 4321);
  assert.equal(b.compactionRatio, 0.75);
  assert.equal(b.tokensSaved, 9000);
});

test('synthetic calibration: turn/tool totals and the mass table reconcile with the fixture', () => {
  const f = calibrationFixture();
  const b = f.facts.boundaries[0];
  // 20 个真人轮 + 每轮一次工具调用；边界前只有前 4 轮，所以是 4 次调用。
  assert.equal(f.facts.turns.total, 20);
  assert.equal(f.facts.turns.human, 20);
  assert.equal(f.facts.toolCalls.total, 16 + 6 + 3);
  assert.equal(b.toolCallsBefore, 4, 'pre-boundary tool calls should be counted from the fixture');
  assert.equal(b.turnsBefore, 4);
  const s = b.shareOfRunnerReportedContext;
  const parts = [s.dialogue, s.toolRoundTrip, s.thinking, s.unattributed, s.carried].filter((x) => x != null);
  assert.ok(Math.abs(parts.reduce((a, x) => a + x, 0) - 1) <= 0.01,
    `构成占比应回到 1，实际 ${JSON.stringify(s)}`);
  assert.ok(s.toolRoundTrip > 0, `工具往返必须被量出来：${JSON.stringify(s)}`);
  assert.ok(s.dialogue < s.toolRoundTrip, `夹具里对话远少于工具参数：${JSON.stringify(s)}`);
  assert.equal(b.reconciles.preTokens, 12000);
  assert.ok(b.reconciles.measuredContentBasis <= b.reconciles.preTokens,
    `内容口径不得超过 runner 上报：${b.reconciles.bracket}`);
  assert.equal(b.attachmentRecords.share, 0);
});

test('rule is the sixth move: the same six gates, the same refusals', () => {
  // The rule cell must not be a self-report box. Pick a short sentence the segment
  // really said, prove it as insight (the known-good path), then prove the identical
  // text as a rule: both must pass. Then break it the five ways the claim gate already
  // names and require the same errors.
  let fit = null;
  for (const s of segments) {
    const m = materials(ledger, s);
    for (const x of m.sentences) {
      if (x.who !== 'assistant' || tok(x.text) > CLAIM_TAKEAWAY_MAX || x.text.length > 200) continue;
      const topic = factTokens(x.text).find((f) => f.length <= 8 && tok(f) <= CLAIM_TOPIC_MAX - 2);
      if (topic) { fit = { s, m, x, topic }; break; }
    }
    if (fit) break;
  }
  assert.ok(fit, 'no short citable sentence carrying a fact — the rule gate has nothing to prove');
  assert.ok(MOVES.includes('rule'), `rule must be one of the moves, got ${MOVES.join(',')}`);
  const { s, m, x, topic } = fit;
  const insight = validateClaim({ move: 'insight', topic, takeaway: x.text, evidence: [x.i] }, m);
  const rule = validateClaim({ move: 'rule', topic, takeaway: x.text, evidence: [x.i] }, m);
  assert.ok(insight.ok, `the known-good insight path broke: ${insight.errors.join(' | ')}`);
  assert.ok(rule.ok, `a rule copied from the segment must pass exactly like an insight: ${rule.errors.join(' | ')}`);
  assert.equal(rule.revision, false);
  for (const [label, bad, re] of [
    ['unresolvable evidence', { ...rule, evidence: [m.sentences.length + 400] }, /解不到本段句子/],
    ['invented file', { ...rule, takeaway: `见 ${absentFixtureFile(m.ground)} 里的 42.71%` }, /编造嫌疑/],
    ['handle off the rule', { ...rule, topic: '一个 takeaway 里没有的把手' }, /没有逐字出现/],
    ['no citation', { ...rule, evidence: [] }, /没有引用就不算有据/],
    ['move off the enum', { ...rule, move: 'rules' }, /move 不是六类之一/],
  ]) {
    const r = validateClaim(bad, m);
    assert.ok(!r.ok, `${label} passed the rule gate`);
    assert.ok(r.errors.some((e) => re.test(e)), `${label} refused for the wrong reason: ${r.errors.join(' | ')}`);
  }
  // 落盘面：块上的规则格与 convledger rules 读的是同一条已证增量（不是第二份表）。
  const root = fixture('rule');
  const dir = writeStore(root, built);
  const cf = `${dir}/claims.json`;
  const stored = JSON.parse(fs.readFileSync(cf, 'utf8'));
  stored[s.id] = { basis: 'verified', author: 'selftest', moves: 'rule', text: x.text, topic, evidence: [x.i], segmentHash: checkAnchor(ledger, s).now };
  fs.writeFileSync(cf, JSON.stringify(stored, null, 1));
  const v = readView(dir);
  const at = v.nodes.findIndex((n) => n.id === s.id);
  const step = v.steps.find((q) => q.i0 <= at && at <= q.i1);
  assert.ok(step, `${s.id} sits in no block`);
  const got = step.rules.find((r) => r.id === s.id);
  assert.ok(got, 'a verified rule must land in its block\'s rule cell');
  assert.equal(got.text, x.text);

  const sid = ledger.sessionId.slice(0, 8);
  const json = JSON.parse(execFileSync(process.execPath, ['src/cli.mjs', 'rules', '--store', root, '--session', sid, '--json'], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
  assert.ok(json.some((r) => r.id === s.id && r.text === x.text && r.part === step.i), 'convledger rules --json must list the same rule');
  const scoped = execFileSync(process.execPath, ['src/cli.mjs', 'rules', '--store', root, '--session', sid, '--part', String(step.i)], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.match(scoped, new RegExp(`块 ${step.i} · 1 条`), '--part must scope the list to that block');
  assert.ok(scoped.includes(x.text), 'the scoped list must quote the rule verbatim');
  const none = execFileSync(process.execPath, ['src/cli.mjs', 'rules', '--store', root, '--session', sid, '--part', String(step.i + 1)], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.match(none, /这块没有一条过了判据的 rule 增量 —— 不编/, 'an empty block must say so, not borrow a rule from elsewhere');
});

test('a human note and a request are external tables: never verified, and a rebuild keeps them', () => {
  const root = fixture('human');
  const dir = writeStore(root, built);
  for (const f of ['notes.json', 'requests.jsonl']) fs.rmSync(`${dir}/${f}`, { force: true });
  const segs = new Set(segments.map((s) => s.id));
  const seg = segments[Math.floor(segments.length / 3)].id;

  assert.ok(!validateNote({ kind: 'claim', seg, title: 'x' }, segs).ok, 'a note is not a claim: kind is node or branch');
  assert.ok(!validateNote({ kind: 'node', seg: 'S9999', title: 'x' }, segs).ok, 'an anchor outside the ledger must be refused');
  assert.ok(!validateNote({ kind: 'node', seg, title: '   ' }, segs).ok, 'an untitled note is not a note');
  assert.ok(!validateNote({ kind: 'node', seg, title: '字'.repeat(NOTE_TITLE_MAX + 1) }, segs).ok, 'a card-wide title must be refused');
  assert.ok(!validateNote({ kind: 'node', seg, title: 'x', body: '字'.repeat(NOTE_BODY_MAX + 1) }, segs).ok, 'an over-long body must be refused');
  assert.ok(validateNote({ kind: 'branch', seg, after: seg, title: '一条新支' }, segs).ok);

  const a = appendNote(dir, { kind: 'node', seg, title: '人写的标题', body: '补充一句' }, segs);
  const b = appendNote(dir, { kind: 'branch', seg, after: seg, title: '一条新支' }, segs);
  assert.equal(a.note.id, 'N01');
  assert.equal(b.note.id, 'N02');
  for (const n of [a.note, b.note]) {
    assert.equal(n.author, 'human');
    assert.equal(n.basis, 'human-note');
  }
  // 重建（writeStore）只重写 STORE_FILES；notes.json 不在其中，必须原样活着
  writeStore(root, built);
  assert.equal(readNotes(dir).notes.length, 2, 'a rebuild must not drop the human layer');
  const v = readView(dir);
  assert.equal(v.meta.humanNotes, 2);
  assert.ok(v.notes.every((n) => n.basis === 'human-note' && n.author === 'human'));
  const claimsNow = JSON.parse(fs.readFileSync(`${dir}/claims.json`, 'utf8'));
  assert.ok(!Object.values(claimsNow).some((c) => c.basis === 'human-note' || c.author === 'human'), 'a note must never enter the claims table');

  assert.ok(!appendRequest(dir, { text: '' }).ok);
  assert.ok(!appendRequest(dir, { text: 'x', part: 0 }).ok);
  assert.ok(!appendRequest(dir, { text: '字'.repeat(REQUEST_TEXT_MAX + 1) }).ok);
  const r1 = appendRequest(dir, { part: 1, from: seg, text: '按地图里提的做' });
  const r2 = appendRequest(dir, { from: seg, text: '先停在这里' });
  assert.equal(r1.request.id, 'R01');
  assert.equal(r2.request.id, 'R02');
  assert.equal(r1.request.done, false);
  assert.equal(readRequests(dir).rows.length, 2);
  assert.equal(readView(dir).meta.requestsPending, 2);
  const closed = closeRequest(dir, 'R01');
  assert.equal(closed.row.done, true);
  assert.equal(readRequests(dir).rows.find((r) => r.id === 'R01').done, true);
  assert.equal(readRequests(dir).rows.find((r) => r.id === 'R02').done, false);
  assert.equal(readView(dir).meta.requestsPending, 1, 'only the open request counts as pending');
  assert.ok(!closeRequest(dir, 'R99').ok);
});

// Skill 只是说明书：只准点名命令，不准复制输出格式；点名的命令必须真在 CLI 里。
// 改名/删命令时这条先红，比等到某个会话里照着旧说明书敲错命令便宜。
test('skill 正本：只写命令名，且每个命令都真实存在', () => {
  const md = fs.readFileSync(new URL('../skill/convledger/SKILL.md', import.meta.url), 'utf8');
  assert.ok(md.includes('{{TOOL_ROOT}}'), 'SKILL.md 的入口要用 {{TOOL_ROOT}} 占位，换机器才能安装');
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const rendered = renderSkill(md, repoRoot);
  const fm = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  assert.ok(fm, 'SKILL.md 必须以 YAML frontmatter 开头');
  const name = (fm[1].match(/^name:\s*(.+)$/m) || [])[1]?.trim();
  assert.equal(name, 'convledger', 'name 必须与目录名一致');
  const desc = (fm[1].match(/^description:\s*(.+)$/m) || [])[1]?.trim();
  assert.ok(desc && desc.length <= 1024, 'description 必须是单行且 ≤1024 字符');
  const body = md.slice(fm[0].length);
  assert.ok(body.split('\n').length < 500, 'SKILL.md 正文必须 <500 行');
  assert.ok(!/TODO:/.test(md), 'SKILL.md 里不该留 TODO');

  const cli = fs.readFileSync(new URL('../src/cli.mjs', import.meta.url), 'utf8');
  const known = new Set([...cli.matchAll(/cmd === '([a-z-]+)'/g)].map((x) => x[1]));
  const used = new Set([...body.matchAll(/\bconvledger[ \t]+([a-z][a-z-]*)/g)].map((x) => x[1]));
  assert.ok(used.size >= 6, `SKILL.md 该点名几条真命令，实际只提到 ${used.size} 条`);
  for (const c of used) assert.ok(known.has(c), `SKILL.md 引用了不存在的命令 convledger ${c}——命令改名了就来改说明书`);
  // 反方向也要核：命令实现了、help 里有，说明书的「命令总表」却漏了——读技能的新上下文就永远不知道有它
  for (const c of known) {
    assert.ok(new RegExp(`(convledger ${c}(?![a-z-]))|(\`${c}(?![a-z-]))`).test(body), `SKILL.md 没有点名已实现的命令 convledger ${c}`);
  }

  // Skill 落到四家：Qoder / Claude Code / WorkBuddy / OpenCode（Codex 没有 Skill 落点）
  {
    const inst = fs.readFileSync(new URL('../skill/install.mjs', import.meta.url), 'utf8');
    for (const c of ['qoder', 'claude-code', 'workbuddy', 'opencode']) {
      assert.ok(new RegExp(`client: '${c}'`).test(inst), `Skill 安装表里少了 ${c}`);
    }
  }
  // 各宿主各装一份：装了的必须与渲染后的正本逐字一致（没装的机器不勉强）
  for (const host of ['.qoder', '.claude', '.workbuddy', '.config/opencode']) {
    const installed = path.join(os.homedir(), host, 'skills', 'convledger', 'SKILL.md');
    if (fs.existsSync(installed)) {
      assert.equal(fs.readFileSync(installed, 'utf8'), rendered, `${host} 的用户级 Skill 与渲染后的正本不一致：跑 node tool/skill/install.mjs`);
    }
  }
});

test('Skill 安装：Qoder CN 的配置别名不吞掉标准 Qoder 副本', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'convledger-skill-paths-'));
  try {
    const targets = skillTargets({
      home,
      env: { QODER_CONFIG_DIR: path.join(home, '.qoder-cn') },
    });
    const qoder = targets.find((x) => x.client === 'qoder');
    const qoderCn = targets.find((x) => x.client === 'qoder-cn');
    assert.equal(qoder.dir, path.join(home, '.qoder', 'skills', 'convledger'));
    assert.equal(qoderCn.dir, path.join(home, '.qoder-cn', 'skills', 'convledger'));
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

// 新设备适配：只对真装了的宿主动手；Node 不够就别假装能接 OpenCode。
test('setup 检测：宿主不存在不写配置，缺 node:sqlite 不接 OpenCode', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'convledger-setup-'));
  const qoderConf = path.join(home, 'qoder-conf');
  fs.mkdirSync(path.join(qoderConf, 'projects'), { recursive: true });
  fs.writeFileSync(path.join(qoderConf, 'settings.json'), JSON.stringify({ native: true }));
  // 默认源目录留作诱饵：环境变量覆盖后，计数与来源都必须走自定义根。
  fs.mkdirSync(path.join(home, '.qoder', 'projects'), { recursive: true });
  const rows = hostRows({
    sessions: [{ runner: 'qoder' }, { runner: 'qoder' }, { runner: 'claude-code' }],
    home: home.replace(/\\/g, '/'),
    env: {
      QODER_CONFIG_DIR: qoderConf.replace(/\\/g, '/'),
      WORKBUDDY_CONFIG_DIR: path.join(home, 'missing-workbuddy').replace(/\\/g, '/'),
      OPENCODE_CONFIG_DIR: path.join(home, 'missing-opencode').replace(/\\/g, '/'),
      CONVLEDGER_OPENCODE_DB: path.join(home, 'missing.db').replace(/\\/g, '/'),
    },
    sqlite: false,
  });
  const by = Object.fromEntries(rows.map((r) => [r.id, r]));
  assert.equal(by.qoder.sessions, 2, '同一 runner 的源要计数');
  assert.ok(by.qoder.canSkill && by.qoder.canHook, 'Qoder 配置在，就该装 Skill 与 hooks');
  assert.equal(by['claude-code'].canSkill, false, 'Claude Code 没有 Skill 落点');
  assert.equal(by['claude-code'].canHook, false, 'Claude Code 不接 hooks');
  assert.equal(by['claude-code'].sessions, 0, '源目录不在就不计数');
  assert.equal(by['claude-code'].cached, 1, '没源但列得出会话的，算投影缓存，另栏说清');
  assert.equal(by.workbuddy.canSkill, false, 'WorkBuddy 配置不存在就不写');
  assert.equal(by.opencode.canHook, false, '没有 node:sqlite 时 OpenCode 不装插件');
  fs.rmSync(home, { recursive: true, force: true });
});

// 在线/使用中与「已连接」是两件事：进程认得出、仓库自己的 node 脚本别误报。
test('宿主在线判定：进程名/命令行认得出，仓库自身脚本不误报', () => {
  const win = ['"Qoder.exe","111","Console","1","100 K"', '"opencode.exe","222","Console","1","100 K"', '"node.exe","333","Console","1","100 K"'];
  const m = matchHostProcesses(win);
  assert.equal(m.qoder.any, true);
  assert.equal(m.qoder.interactive, true);
  assert.equal(m.opencode.interactive, true);
  assert.equal(m['claude-code'].any, false);
  assert.equal(m.workbuddy.any, false);
  const ps = ['node /usr/local/bin/claude-code', 'codex --help', 'node <repo>/tool/hooks/opencode.mjs brief'];
  const p = matchHostProcesses(ps);
  assert.equal(p['claude-code'].interactive, true);
  assert.equal(p.codex.interactive, true);
  assert.equal(p.opencode.any, false, '仓库自己的 opencode.mjs hook 不是宿主进程');
  const svc = matchHostProcesses(['D:/npm-global/@opencode/cli/bin/opencode.exe serve --service']);
  assert.equal(svc.opencode.any, true, '后台服务进程要认得出');
  assert.equal(svc.opencode.interactive, false, '只剩后台服务不算界面在线');
});

test('后台进程查询不创建控制台：OpenCode 走 wscript，Git 子进程隐藏', () => {
  const status = fs.readFileSync(new URL('../src/status.mjs', import.meta.url), 'utf8');
  const context = fs.readFileSync(new URL('../src/project-context.mjs', import.meta.url), 'utf8');
  const helper = fs.readFileSync(new URL('../opencode-state.vbs', import.meta.url), 'utf8');
  assert.match(status, /spawnSync\('wscript\.exe', \[OPENCODE_STATE\][^\r\n]*windowsHide: true/, '同步状态查询不能再用 PowerShell 控制台进程');
  assert.match(status, /execFileAsync\('wscript\.exe', \[OPENCODE_STATE\][^\r\n]*windowsHide: true/, '异步状态查询也不能创建控制台');
  assert.doesNotMatch(status, /powershell\.exe/, 'OpenCode 命令行探测不再派生 PowerShell');
  assert.match(helper, /GetObject\("winmgmts:/, 'WMI 查询由 GUI 子系统 wscript 直接完成');
  assert.match(helper, /On Error Resume Next[\s\S]*WScript\.Quit 0/, '查询失败必须静默退出，不能弹脚本错误框');
  assert.match(helper, /WScript\.Quit 1/, '退出码 1 表示仅有后台服务');
  assert.match(helper, /WScript\.Quit 2/, '退出码 2 表示存在交互进程或查询失败');
  assert.match(context, /execFileSync\('git'[\s\S]*windowsHide: true/, '项目上下文的后台 Git 查询必须隐藏窗口');
});

test('Windows 可执行查找直接读 PATH，不派生 where 控制台', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'convledger-find-exe-'));
  const name = `convledger-probe-${process.pid}`;
  const exe = path.join(base, `${name}.EXE`);
  try {
    fs.writeFileSync(exe, 'probe');
    const found = findExe(name, { platform: 'win32', env: { PATH: base, PATHEXT: '.EXE' }, now: Date.now() });
    assert.equal(found, exe.replace(/\\/g, '/'));
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('OpenCode 标题读新表 session_v2（2.2.6 迁表后旧表停更）', async () => {
  const base = fixture('oc-title-v2');
  let DatabaseSync;
  try { ({ DatabaseSync } = await import('node:sqlite')); }
  catch { t.skip('这台机器没有 node:sqlite'); return; }
  const dbFile = `${base}/oc.db`;
  const db = new DatabaseSync(dbFile);
  db.exec('create table session (id text primary key, title text); create table session_v2 (id text primary key, title text);');
  db.prepare('insert into session values (?,?)').run('ses_new', '旧表标题');
  db.prepare('insert into session_v2 values (?,?)').run('ses_new', '新表标题');
  db.close();
  const old = process.env.CONVLEDGER_OPENCODE_DB;
  process.env.CONVLEDGER_OPENCODE_DB = dbFile;
  try { assert.equal(hostTitleFor('ses_new', { runner: 'opencode' }), '新表标题'); }
  finally { if (old === undefined) delete process.env.CONVLEDGER_OPENCODE_DB; else process.env.CONVLEDGER_OPENCODE_DB = old; }
  fs.rmSync(base, { recursive: true, force: true });
});

test('App 看板：会话数用「个」、未建账不写 0 段、手动刷新绕过缓存', () => {
  const js = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.ok(!/\d\s*段会话/.test(js), '会话数别写成「N 段会话」（段是分段，不是会话数）');
  assert.match(js, /未建账/, '未建账会话不能显示成 0 段');
  assert.match(js, /force=1/, '手动刷新要绕过 8 秒缓存');
  assert.match(js, /online === true/, '卡片要显示在线/使用中');
  assert.match(js, /后台服务/, '只剩 serve --service 时要与在线区分');
  assert.match(js, /最近事件/, '宿主卡片上最后一条是事件证据，不是补账档位');
  assert.match(js, /宿主事件停在/, '事件断了要提示重启宿主/修钩子');
  const css = fs.readFileSync(new URL('../web/app.css', import.meta.url), 'utf8');
  assert.match(css, /\.alive/, '在线状态要有样式');
  assert.match(css, /\.awarn/, '事件断线提示要有样式');
});

// 快捷方式那两段 PowerShell 曾经少写一个闭括号：解析不过去 → catch 形同不存在 → 用户只看到
// 退出码 1（或一串 CLIXML）。真跑会动到这台机器的桌面（Desktop 在别的机器上可能被重定向），
// 所以这里只做静态断言：括号成对、try 后不接空语句、错误走 stdout。
test('快捷方式的 PowerShell 正文：括号成对，失败要说人话', () => {
  for (const [name, ps] of [['建', shortcutPs('D:/x/y')], ['撤', removePs()]]) {
    const opens = (ps.match(/\{/g) || []).length;
    const closes = (ps.match(/\}/g) || []).length;
    assert.equal(opens, closes, `${name}快捷方式的 PowerShell 花括号不成对（开 ${opens} / 闭 ${closes}）——PowerShell 会解析失败，catch 也救不回来`);
    assert.ok(!/try\{\s*;/.test(ps), `${name}快捷方式在 try{ 后面直接跟了分号，PowerShell 解析不了`);
    assert.ok(ps.includes('ERR:'), `${name}快捷方式没把错误写到 stdout：真出错时用户只会看到 CLIXML`);
  }
  assert.ok(shortcutPs('D:/x/y').includes('MISS:'), '建快捷方式要能报告"这台机器没有这个目录"');
  assert.ok(shortcutPs('D:/x/y').replace(/\\/g, '/').includes('D:/x/y/tool/open-app.vbs'), '快捷方式指向本仓的 open-app.vbs（应用窗口）');
  assert.ok(shortcutPs('D:/x/y').replace(/\\/g, '/').includes('D:/x/y/tool/web/convledger-v3.ico'), '快捷方式用多尺寸新文件名绕开图标缓存');
  const cli = fs.readFileSync(new URL('../src/cli.mjs', import.meta.url), 'utf8');
  assert.match(cli, /cmd === 'app'/, 'CLI 要提供 app 命令');
  assert.match(cli, /openAppWindow\(/, 'app 命令要用应用窗口打开');
  // 单实例：应用窗用专用 profile，并且开窗前先找已有窗口聚焦
  const setupSrc = fs.readFileSync(new URL('../src/setup.mjs', import.meta.url), 'utf8');
  assert.match(setupSrc, /--user-data-dir=/, '应用窗要用独立 profile');
  assert.match(setupSrc, /SystemDrive: process\.env\.SystemDrive \|\| 'C:'/, '派生进程的环境保底必须补 SystemDrive——缺了 shell32 会把字面量 %SystemDrive% 缓存树相对 CWD 写盘（实跑复现过：upgrade 刷快捷方式在仓库根留垃圾树）');
  assert.ok((setupSrc.match(/env: childEnv\(\)/g) || []).length >= 2, '建/撤快捷方式两处 PowerShell 都要用保底环境，不能只修一处');
  assert.match(setupSrc, /--no-first-run/, '应用窗要关掉浏览器首次启动向导，否则 Edge 会往桌面塞 Microsoft Edge 快捷方式');
  assert.match(setupSrc, /--no-default-browser-check/, '应用窗不要再弹默认浏览器检查');
  assert.match(setupSrc, /focusAppWindow/, '第二次启动要先聚焦已有窗口');
  assert.match(setupSrc, /SetForegroundWindow/, '聚焦要走系统窗口 API');
  assert.match(setupSrc, /app-launch\.lock/, '应用窗要有原子启动锁');
  assert.match(setupSrc, /openSync\(lock, 'wx'\)/, '启动锁必须用 wx 原子创建，竞态只能放行一个入口');
  assert.match(cli, /r\.pending/, '并发启动时 CLI 要说明「正在打开、不再开第二扇」');
  const tray = fs.readFileSync(new URL('../tray.ps1', import.meta.url), 'utf8');
  assert.match(tray, /System\.Windows\.Forms\.NotifyIcon/, '关窗后要缩成系统托盘小图标');
  assert.match(tray, /TrayShadowForm/, '右键菜单要用自绘圆角面板，不再是 Win95 风格系统菜单');
  assert.doesNotMatch(tray, /System\.Windows\.Forms\.ContextMenuStrip/, '托盘右键不再用系统旧式上下文菜单');
  assert.match(tray, /TrayMenuRow/, '菜单项要自绘（悬停胶囊、图标、危险色）');
  assert.match(tray, /TrayArt/, '图标用矢量代码按目标像素重绘，不是把大图缩小');
  // 托盘每几秒把 TrayArt 写回应用窗，托盘用旧配色 = 任务栏永远是旧图标（2026-11-27 实测）
  assert.match(tray, /Color\.FromArgb\(17, 17, 17\)/, '托盘要用账本锚点的碳黑底');
  assert.match(tray, /Color\.FromArgb\(245, 245, 245\)/, '托盘要用账本锚点的纸白气泡');
  assert.match(tray, /Color\.FromArgb\(220, 55, 60\)/, '托盘要有信号红锚点');
  assert.doesNotMatch(tray, /static readonly Color (Navy|Cyan|Purple)/, '托盘不能再用青紫渐变旧配色');
  assert.match(tray, /RoundedRect\(/, '托盘图标底形要与新 ICO 的圆角方块一致');
  assert.match(tray, /SetProcessDPIAware/, '托盘进程要 DPI 感知，否则 125%/150% 下整窗会被放大发虚');
  assert.match(tray, /Sx\(/, '菜单尺寸按 DPI 缩放，不能写死 96dpi 像素');
  assert.match(tray, /Keep-HubWarm/, '托盘在后台要保活 hub，点开时不重新建快照');
  assert.match(tray, /Resolve-Node/, '托盘自己解析 node.exe，别信可能被空格截断的启动参数');
  assert.match(tray, /Notify-Fail/, '打开失败要给可见回执，不能静默没反应');
  assert.match(tray, /Start-WarmHelper/, '关窗后要留一扇离屏热窗，点开不重载');
  assert.match(tray, /FindAppWindow/, '隐藏窗口没有 MainWindowHandle，要按进程枚举窗口');
  assert.match(tray, /ForceForeground/, '托盘点开要能突破前台锁把窗口提到最前');
  assert.match(tray, /WM_SETICON/, '任务栏按钮要直接换窗口图标（Chromium 只给 16px favicon）');
  assert.match(tray, /GetHicon/, '图标要在真实像素尺寸下重绘成 HICON，不能缩大图');
  assert.match(tray, /Sync-AppIcons/, 'Chromium 换回 favicon 后托盘要再盖回清晰图标');
  assert.match(tray, /function Stop-Hub/, '退出托盘要显式停 hub（hub 不再按空闲自杀）');
  assert.match(tray, /'map', '--stop'/, '停 hub 走 convledger map --stop');
  // 重启必须真的关掉旧页面再开新窗口：只发 WM_CLOSE 会被 Edge 忽略，单实例锁又把新窗口吸回去。
  assert.match(tray, /function Stop-WarmHelper/, '重启前要先停掉离屏热窗助手');
  assert.match(tray, /function Get-AppProcs/, '要能按 app-profile 认出本工具的浏览器进程');
  assert.match(tray, /Stop-Process -Id \$q\.ProcessId -Force/, '优雅关闭失败要强制清掉专用 profile 进程');
  const restartFn = tray.slice(tray.indexOf('function Restart-App'), tray.indexOf('function Keep-HubWarm'));
  assert.ok(restartFn.includes('Stop-WarmHelper') && /\$bin restart 2>&1/.test(restartFn), '托盘重启要停热窗后交给独立 CLI，不能把时序冻在托盘进程里');
  assert.match(restartFn, /tray-restart\.log/, '硬重启要有独立日志，失败能说人话');
  assert.doesNotMatch(restartFn, /Stop-AppWindow\(\)|Stop-Hub\(\)|Start-App\(\)/, '托盘不要再内联一套关窗/停 hub/开窗，避免吃旧代码');
  const warm = fs.readFileSync(new URL('../warm-app.ps1', import.meta.url), 'utf8');
  assert.match(warm, /--window-position=-32000,-32000/, '热窗先开在屏幕外');
  assert.match(warm, /ShowWindow\(\$h, 0\)/, '热窗载入后要隐藏，不能占着任务栏');
  assert.match(warm, /hub\.json/, '热窗地址取自当前 hub（端口与 token）');
  assert.match(warm, /disable-renderer-backgrounding/, '隐藏时要关掉渲染节流，否则点开先白屏');
  assert.match(tray, /add_MouseClick/, '左键点托盘图标要能打开');
  assert.match(tray, /MouseButtons\]::Left[\s\S]{0,80}Show-App/, '左键单击直接出画面，不要求再点菜单');
  assert.match(tray, /ShowWindowAsync[\s\S]{0,240}SetForegroundWindow/, '已有窗口要先恢复再置前，而不是每次重开');
  assert.match(tray, /right[\s\S]{0,60}Show-Menu/i, '右键打开自绘菜单');
  assert.match(tray, /restartLabel/, '托盘右键要有重启');
  assert.match(tray, /\[switch\]\$Restart/, '托盘要有内部硬重启触发口，便于脱离菜单真机验收');
  assert.match(tray, /if \(\$Restart\)[\s\S]{0,80}Restart-App/, '内部触发口要跑和用户点菜单同一条重启路径');
  const trayLaunchSrc = fs.readFileSync(new URL('../tray-launch.vbs', import.meta.url), 'utf8');
  assert.match(trayLaunchSrc, /For i = 3 To WScript\.Arguments\.Count - 1/, '托盘启动器要能透传 -Restart 等内部开关');
  assert.match(tray, /CloseMainWindow/, '重启要先关旧应用窗');
  assert.match(tray, /ApplicationContext/, '托盘消息循环不能因没有窗体而退出');
  assert.doesNotMatch(tray, /CaptureThumb/, '不要再放桌面浮动预览卡');
  assert.ok(/^[\x00-\x7F]*$/.test(tray), '托盘脚本保持纯 ASCII，PowerShell 5.1 才不会把中文读成乱码');
  assert.match(tray, /\[Console\]::OutputEncoding = \[System\.Text\.Encoding\]::UTF8/, '托盘日志按 UTF-8 解码 Node 输出，不能写乱码');
  assert.match(setupSrc, /ensureTray/, '应用窗启动时要带起托盘助手');
  assert.doesNotMatch(setupSrc, /MainWindowTitle -match 'convledger'/, '不能用标题兜底认应用窗，普通浏览器页也会带 convledger 标题');
  assert.match(cli, /await fetch\(u/, 'app 命令要先预取看板，再把窗口拉起来');
  assert.match(cli, /convledger restart \[--port N\]/, 'CLI 要暴露硬重启命令，托盘不再自己拼时序');
  const restartSrc = fs.readFileSync(new URL('../src/desktop-restart.mjs', import.meta.url), 'utf8');
  assert.match(restartSrc, /closeAppProcesses/, '硬重启要清掉本项目专用 profile 的全部浏览器进程');
  assert.match(restartSrc, /isPortFree/, '停 hub 后必须等端口释放，不能发个信号就算停了');
  assert.match(restartSrc, /fresh=1/, '硬重启新窗要带 fresh=1，不能先铺旧快照');
  assert.match(restartSrc, /CONVLEDGER_NO_TRAY/, 'CLI 重启不能再拉一个托盘进程');
  const appHtmlSrc = fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');
  const appJsSrc = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.match(appHtmlSrc, /id="boot"/, '看板首帧要有深色启动层，不能白屏');
  assert.match(appJsSrc, /getElementById\('boot'\)/, '数据到达后要撤掉启动层');
  // 后台重算快照时 App 壳转小圈、前台不冻结（PRD-refresh）
  assert.match(appHtmlSrc, /id="updating"/, 'App 壳要有后台更新转圈入口');
  assert.match(appJsSrc, /getElementById\('updating'\)/, 'App 壳要按 refreshing 切换转圈');
  assert.match(appJsSrc, /\(st && st\.refreshing\) \|\| \(sess && sess\.refreshing\)/, 'status 或 sessions 任一在重算都要转圈（细文案在 paintUpdating 里算）');
  assert.match(appJsSrc, /function paintSnap\(/, '从托盘点开的新窗口要先铺上次的快照，别从白屏重来');
  assert.match(appJsSrc, /function saveSnap\(/, '每次拉到状态后要留下可秒开的快照');
  assert.match(appJsSrc, /if \(paintSnap\(\)\) \{\s*SNAP_RESTORED = true/, '有快照时先画上次的画面，别从白屏重来');
  assert.match(appJsSrc, /localStorage\.setItem\(SNAP_KEY/, '快照存在本机浏览器里，不往 hub 写');
  assert.match(appJsSrc, /fresh=1[\s\S]{0,120}return false/, 'fresh=1 的新窗必须跳过旧快照，重启要真的看到当前状态');
  const appCssSrc = fs.readFileSync(new URL('../web/app.css', import.meta.url), 'utf8');
  assert.match(appCssSrc, /\.updating\[hidden\] \{ display: none/, '转圈隐藏时要真的不占位（author display 会盖掉 hidden）');
  assert.match(appCssSrc, /@keyframes uspin/, 'App 转圈动画要有 keyframes');
  // 发现卡不灰；接/摘后要即时刷新（用当前快照的 discovered，不是上一轮 LAST.st）
  assert.doesNotMatch(appJsSrc, /el\('article', 'agent off'\)/, '已识别的 agent 不做灰卡');
  assert.match(appJsSrc, /capsRow\(/, '每张卡要标 Hook/MCP/Skill/CLI 四层能力');
  assert.match(fs.readFileSync(new URL('../src/status.mjs', import.meta.url), 'utf8'), /caps: \{ hook:/, 'status 要给出四层能力');
  assert.match(appJsSrc, /allOn \? '已连接' : '一键连接'/, '全连后一键连接要显示已连接');
  assert.match(appJsSrc, /if \(allOn\) connect\.disabled = true/, '已连接按钮要禁用');
  assert.match(appJsSrc, /agent mini/, '无法连接的 agent 用一行小卡');
  assert.doesNotMatch(appJsSrc, /chips\.appendChild\(chip\('Skill 已装'/, '能力点已表达状态，不再排文字条');
  assert.match(appJsSrc, /renderAgents\(st\.hosts, st\.discovered\)/, '发现列表要跟着当前状态渲染');
  assert.doesNotMatch(appJsSrc, /renderDiscovered\(LAST\.st/, '别再用上一轮的 discovered 渲染');
  // 用户画像独立成一级页面（左栏），不再塞在工作台里
  assert.match(appHtmlSrc, /data-view="profile"/, '左栏要有画像入口');
  assert.match(appHtmlSrc, /class="profilegrid" id="profilegroups"/, '画像页要有紧凑分组容器');
  assert.match(appJsSrc, /panel profilecard/, '画像分类块不拉伸短内容');
  const profileCss = fs.readFileSync(new URL('../web/app.css', import.meta.url), 'utf8');
  assert.match(profileCss, /\.profilegrid \{ column-count: 2; column-gap: 16px; \}/, '画像按内容量双列平铺');
  assert.match(profileCss, /break-inside: avoid/, '画像分类块不能跨列拆开');
  assert.doesNotMatch(profileCss, /#profilegroups[^}]*height:/, '画像容器不写死高度');
  assert.match(appJsSrc, /loadProfile\(/, '画像页要按 /profile.json 加载');
  assert.match(fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8'), /url === '\/profile\.json'/, 'hub 要提供画像数据');
});

test('D1.6：画像/功能读取失败不渲染为空成功', () => {
  const appJsSrc = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.match(appJsSrc, /var LAST_PROFILE = null;/, '画像要保留上次成功数据');
  assert.match(appJsSrc, /var LAST_FEATURES = null;/, '功能表要保留上次成功列表');
  assert.match(appJsSrc, /var LAST_MISTAKES = null;/, '错题页要保留上次成功数据');
  assert.match(appJsSrc, /画像读取失败/, '画像失败要显示原因');
  assert.match(appJsSrc, /功能表读取失败/, '功能表失败要显示原因');
  assert.match(appJsSrc, /错题读取失败/, '错题页失败要显示原因');
  assert.match(appJsSrc, /loadProfile\(true\)/, '画像失败要给专用重试');
  assert.doesNotMatch(appJsSrc, /r\.ok \? r\.json\(\) : \{ entries: \[\] \}/, '读取 500 不能渲染成 0 条');
  assert.doesNotMatch(appJsSrc, /r\.ok \? r\.json\(\) : \{ features: \[\] \}/, '功能 500 不能渲染成空列表');
  const appCssSrc = fs.readFileSync(new URL('../web/app.css', import.meta.url), 'utf8');
  assert.match(appCssSrc, /\.fempty\.failed/, '功能失败提示要有样式');
  assert.match(appCssSrc, /\.profile-fail/, '画像失败面板要有样式');
  assert.match(appCssSrc, /\.fm \{[^}]*min-width: 0;[^}]*text-overflow: ellipsis;/, '功能详情过长要收在栏内，不能撑破面板');
  assert.match(appJsSrc, /fm\.title = f\.detail/, '详情被省略时要能悬停看到全文');
  const mapSrc = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  assert.match(mapSrc, /warnings = userGuardDoc\.corrupt/, '永久错题表损坏要在画像响应里如实提示');
});

test('桌面启动空框：主窗首帧即见（骨架顶上），辅助窗隐藏兜底，就绪后再定位前台', () => {
  const setup = fs.readFileSync(new URL('../src/setup.mjs', import.meta.url), 'utf8');
  const cli = fs.readFileSync(new URL('../src/cli.mjs', import.meta.url), 'utf8');
  const helper = fs.readFileSync(new URL('../app-window.ps1', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');
  const appJs = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  const tray = fs.readFileSync(new URL('../tray.ps1', import.meta.url), 'utf8');
  assert.match(setup, /path\.join\(TOOL, 'app-window\.ps1'\)/, 'Windows 开窗必须走隐藏守护');
  assert.match(setup, /spawnSync\('powershell\.exe', helperArgs/, '守护失败要同步拿到退出码，不能异步静默');
  assert.match(setup, /spawnSync\('powershell\.exe', helperArgs, \{ stdio: 'ignore'/, '守护必须忽略标准流：Edge 会继承 PowerShell 管道，默认 encoding 会误报 ETIMEDOUT');
  assert.match(setup, /let recovered = win \? focusAppWindow\(profile, opts\) : null;[\s\S]*if \(win && !recovered && profileAlive\(opts\)\) recovered = waitForAppWindow/, '守护报错后先认领已经长出来的应用窗，再决定是否退回普通浏览器');
  assert.match(cli, /if \(r\.warning\)[\s\S]*未再开普通浏览器窗口/, '认领成功时只提示守护误报，不再开第二扇浏览器窗');
  assert.match(setup, /CONVLEDGER_APP_BROWSER: exe[\s\S]*CONVLEDGER_APP_URL: url[\s\S]*CONVLEDGER_APP_PROFILE: profile/, '浏览器、URL 与 profile 走环境变量，不把 token 拼进 PowerShell 命令');
  assert.doesNotMatch(setup, /if \(win && fs\.existsSync\(helper\)\)/, 'Windows 缺守护时不能静默退回直启浏览器');
  assert.match(setup, /if \(!pid && !fs\.existsSync\(lock\)\) return openAppWindow\(url, opts\)/, '首个启动器释放锁却没有留下窗口时，等待方必须重新完整开窗，不能永远 pending');
  assert.match(setup, /public static IntPtr Find\(HashSet<uint> ids\)[\s\S]*ids\.Contains\(pid\)[\s\S]*Chrome_WidgetWin_1[\s\S]*IsWindowVisible\(h\)/, '聚焦要枚举专用 profile 的真实可见应用窗，不能依赖 Edge 根进程可能为 0 的 MainWindowHandle');
  assert.doesNotMatch(setup, /\$pr\.MainWindowHandle/, '应用窗聚焦不能再依赖 MainWindowHandle');
  assert.match(setup, /Name='msedge\.exe' OR Name='chrome\.exe'/, 'Edge 与 Chrome 的专用 profile 都要能聚焦');
  assert.match(helper, /\$startInfo\.UseShellExecute = \$false[\s\S]*\$startInfo\.CreateNoWindow = \$true[\s\S]*\$startInfo\.WindowStyle = \[System\.Diagnostics\.ProcessWindowStyle\]::Hidden[\s\S]*\[System\.Diagnostics\.Process\]::Start\(\$startInfo\)/, '浏览器用 CreateProcess 直起并请求隐藏，避开 ShellExecute 等到原生窗抢显后才返回的竞态');
  assert.match(helper, /function ProfilePids[\s\S]*CommandLine\.Contains\(\$profile\)/, 'Edge 转发给已有热窗时要按 profile 找真实窗口所有者');
  assert.match(helper, /GetWindowRect\(h, out r\)[\s\S]*area <= bestArea[\s\S]*best = h/, 'Chromium 同进程有多个 widget 句柄时必须选最大应用窗，不能误守隐藏占位窗');
  assert.match(helper, /if \(\$process\.HasExited -and \(\$i % 100\) -eq 0\)/, '启动 PID 的隐藏检查必须先于昂贵的 profile 扫描，避免抢显空窗');
  assert.match(helper, /for \(\$i = 0; \$i -lt 3000; \$i\+\+\)[\s\S]*Start-Sleep -Milliseconds 5/, '守护以 5ms 轮询，Chromium 抢显的白闪要在一帧内收回');
  assert.match(helper, /public static int HideAll\(uint pid, IntPtr keep\)[\s\S]*h == keep[\s\S]*Chrome_WidgetWin_1[\s\S]*IsWindowVisible\(h\)[\s\S]*ShowWindow\(h, 0\)/, '辅助 widget 全部要藏（keep 除外），不能漏掉 0,0 白闪窗');
  assert.match(helper, /Area\(\$handle\) -ge 60000/, '主窗按面积判定（≈300x200），Chromium 的 0,0 辅助小窗不算主窗');
  assert.match(helper, /\$isMain\) \{[\s\S]*keep-main/, '主窗首帧即保持可见：app.html 有内联骨架底色，先给「软件已打开」的反馈——不再先藏再显（旧策略闪一次假窗口 + ~1.7s 空窗）');
  assert.doesNotMatch(helper, /ShowWindow\(\$lastHandle, 9\)/, '超时不能把尚未就绪的隐藏窗强行显示成空框');
  assert.match(helper, /\$candidatePids = @\(\$profilePids\) \+ @\(\[uint32\]\$process\.Id\)/, '启动桩进程退出后仍能接管同 profile 的热窗');
  assert.match(helper, /\$browserArgs = @\(\s*"--app=\$url"\s*"--user-data-dir=\$profile"/, '浏览器参数必须是多个独立数组项，不能靠字符串拼接被 PowerShell 合并');
  assert.match(helper, /\$launchArgs = @\(\$browserArgs \| ForEach-Object \{ if \(\$_ -match '\\s'\) \{/, '只给含空白的参数加引号，避免 Windows PowerShell 把普通参数变成字面引号');
  assert.doesNotMatch(helper, /\$args\s*=/, '不能复用 PowerShell 自动变量 args，正式链路曾把五个开关收敛成一项');
  assert.doesNotMatch(helper, /ForEach-Object \{ '"' \+ \$_.Replace/, '不能把所有参数无差别包进引号');
  assert.match(helper, /\$title -eq 'Convledger'[\s\S]*Start-Sleep -Milliseconds 50[\s\S]*ShowWindow\(\$handle, 9\)/, '标题就绪并稳定 50ms 后才恢复显示');
  assert.match(html, /<title>正在打开 Convledger<\/title>/, 'HTML 初始标题不能冒充应用壳就绪');
  assert.match(html, /window\.addEventListener\('load'[\s\S]*setTimeout\(function \(\)[\s\S]*setTimeout\(function \(\) \{ document\.title = 'Convledger';/, '启动骨架载入并跨过绘制间隔后才发出桌面就绪标题');
  assert.doesNotMatch(appJs, /document\.title = DOC_TITLE/, '数据加载和视图切换不能提前发出桌面就绪标题');
  assert.match(helper, /else \{[\s\S]*IsWindowVisible\(\$handle\)[\s\S]*ShowWindow\(\$handle, 0\)/, '非主窗（辅助小窗）抢显后仍要立即隐藏');
  assert.doesNotMatch(helper, /--window-position/, '普通启动不传离屏坐标，保留 profile 的位置与尺寸记忆');
  assert.ok(/^[\x00-\x7F]*$/.test(helper), '开窗守护保持纯 ASCII；PowerShell 5.1 无 BOM 时会把中文注释读成乱码并解析失败');
  assert.match(helper, /Log \('spawn-begin rawArgc='[\s\S]*Log \('spawn-return pid='/, '启动日志要能量出进程创建返回是否晚于原生窗出现');
  assert.match(helper, /\$windowStates = @\{\}[\s\S]*Log \('window pid='[\s\S]*Log \('hide pid='/, '窗口首次出现和抢显再隐藏都要有无 token 的毫秒证据');
  assert.doesNotMatch(helper, /Log[^\r\n]*(?:\$url(?![A-Za-z0-9_])|\$profile(?![A-Za-z0-9_]))/, '守护日志不得写 URL 或 profile');
  assert.match(cli, /if \(r\.error\)[\s\S]*process\.exitCode = 1/, '启动失败必须非零退出并指出日志');
  assert.match(cli, /const shownUrl = u\.split\('\?'\)\[0\]/, 'CLI 展示地址必须去掉门禁 token');
  assert.doesNotMatch(cli, /已聚焦现有应用窗口（\$\{u\}\)/, '成功输出不能把 token 写进快捷方式日志');
  assert.match(tray, /& \$nodeExe \$bin app 2>&1 \| Out-File[^\r\n]*-Encoding utf8/, '托盘直接调用 Node，日志按 UTF-8 写，避开环境变量重复键陷阱');
  assert.match(tray, /& \$nodeExe \$bin restart 2>&1 \| Out-File[^\r\n]*-Encoding utf8/, '托盘重启也直接调用 CLI，失败要看得到真实退出码');
  assert.doesNotMatch(tray, /Start-Process[^\r\n]*\$bin[^\r\n]*'(?:app|restart)'/, '托盘不再用 Start-Process 启动 CLI');
  assert.match(tray, /if \(\$code -ne 0\)[\s\S]*Notify-Fail/, '托盘启动失败必须显示气球（退出码为 null 不当成失败）');
  assert.doesNotMatch(tray, /token is stale/, '不能把稳定的 Hub token 误写成重启失效');
});

test('UI 第二轮：说明页铺满、侧栏分组、启动三段与即时开窗', () => {
  const html = fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../web/app.css', import.meta.url), 'utf8');
  const js = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  const cli = fs.readFileSync(new URL('../src/cli.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /#view-guide\s*\{\s*max-width:\s*1100px/, '说明书不再限宽 1100px');
  assert.match(css, /\.guide\s*\{\s*display:\s*grid;\s*grid-template-columns:\s*220px/, '说明书要有整页两栏骨架');
  assert.match(html, /class="navgroup"/, '左栏要按工作区 / 系统分组');
  assert.match(html, /id="boot"[\s\S]*data-step="3"/, '启动骨架要有三段状态');
  assert.match(js, /function setBootStage\(/, '启动阶段要由真实事件推进');
  assert.match(js, /setBootStage\(2, '读取账本…'\)/, 'status.json 返回才推进到读账本');
  assert.match(js, /守卫必须读 st\.totals/, '旧 0 快照守卫读对字段层级');
  assert.ok(cli.indexOf('openAppWindow(u)') < cli.indexOf('await fetch(u'), '双击入口要先开窗再后台预热');
});

test('秒开恢复：守卫读 totals、v1 不清空迁移、恢复上次 view、失败不清屏', () => {
  const js = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.match(js, /var t = snap\.st && snap\.st\.totals/, '全 0 守卫必须读 st.totals，不能读顶层字段');
  assert.match(js, /var OLD_SNAP_KEY = 'cl:snap:v1'/, 'v1 快照要能接着用');
  assert.doesNotMatch(js, /removeItem\(OLD_SNAP_KEY/, '迁移不清空用户 localStorage');
  assert.match(js, /SNAP_VIEW = VIEW_TITLE\[snap\.view\]/, '恢复上次看的页面');
  // 2026-12-05 起：冷开吃磁盘快照、不强制校准，恢复快照不再无条件挂更新条——
  // 更新条只由服务端真 refreshing 状态（paintUpdating）驱动，打开就是现成画面。
  assert.match(js, /var show = !!\(\(st && st\.refreshing\)/, '更新条只看服务端真 refreshing 状态，不再无条件先挂');
  assert.doesNotMatch(js, /paintSnap\(\)\)[\s\S]{0,200}showUpdating\('正在更新面板…'\)/, '快照恢复不许无条件挂「正在更新面板」——打开不该先吓一下');
  assert.match(js, /后台更新失败 · 显示上次数据/, '后台失败保留旧画面');
  assert.match(js, /String\(LAST\.st\.at\) === String\(out\[0\]\.at\)/, '同一时刻不重复 render 闪屏');
});

test('字体硬规则：Allo 承接拉丁，中文不用等线，正文与等宽都不用细字', () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  const appCss = read('../web/app.css');
  const atlasCss = read('../web/atlas.css');
  const hubCss = read('../web/hub.css');
  const fontsCss = read('../web/fonts.css');
  const map = read('../src/map.mjs');
  assert.match(fontsCss, /font-family:\s*"Allo UI"/, '素材库 Allo 要有 @font-face');
  assert.match(fontsCss, /font-weight:\s*100 900/, 'Allo 要用真实可变字重');
  assert.match(map, /\/fonts\/allo-ui\.woff2/, 'hub 要提供字体静态路由');
  assert.match(appCss, /--sans:"Allo UI"[\s\S]*"Microsoft YaHei UI"/, '看板字体栈要拉丁 Allo + 中文雅黑');
  for (const [name, css] of [['app.css', appCss], ['atlas.css', atlasCss], ['hub.css', hubCss]]) {
    assert.doesNotMatch(css, /DengXian|等线/, `${name} 不许再用等线作字体`);
    assert.doesNotMatch(css, /font:\s*400|font-weight:\s*400/, `${name} 不许用 400 细字`);
  }
  const arch = read('../web/architecture.html');
  assert.doesNotMatch(arch, /DengXian|等线/, '架构页不许再用等线');
  assert.match(arch, /"Allo UI"/, '架构页要用新字体栈');
  for (const p of ['../web/app.html', '../web/atlas.html', '../web/hub.html', '../web/architecture.html']) {
    assert.match(read(p), /href="\/fonts\.css"/, `${p} 要引入字体表`);
  }
});

test('冷启动空壳：不渲染、不写快照、加速轮询直到真数据', () => {
  const js = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.match(js, /function isColdShell\(st\)/, '要有冷空壳判定');
  assert.match(js, /st\.refreshing !== true/, '冷空壳必须要求 refreshing');
  assert.match(js, /allZero && !\(st\.hosts \|\| \[\]\)\.length/, '冷空壳三条件同时成立');
  assert.match(js, /if \(isColdShell\(st\) \|\| st\.readError \|\| sess\.readError \|\| freshnessFailed\(st\.freshness\) \|\| freshnessFailed\(sess\.freshness\)\) return;/, 'saveSnap 不许写冷空壳或失败载荷');
  assert.match(js, /if \(isColdShell\(out\[0\]\)\) \{[\s\S]{0,600}return;/, '冷空壳成功分支要提前返回，不 render');
  assert.match(js, /pollMs = 1000/, '冷空壳期间 1 秒轮询');
  assert.match(js, /timer = setTimeout\(load, pollMs\)/, '正常轮询回到 5 秒');
  assert.match(js, /Date\.now\(\) - COLD_SINCE > 30000/, '无快照时 30 秒超时落空状态');
});

test('新图标与左栏信号：账本锚点无渐变，五处提醒绑定真实事件', () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  const favicon = read('../web/favicon.svg');
  const appHtml = read('../web/app.html');
  const appCss = read('../web/app.css');
  const js = read('../web/app.js');
  const manifest = JSON.parse(read('../web/manifest.webmanifest'));
  assert.doesNotMatch(favicon, /linearGradient|radialGradient|#38e1f0|#8b5cf6/, '新图标不许再用渐变和青紫配色');
  assert.match(favicon, /#111111[\s\S]*#F5F5F5[\s\S]*#D53740/, '新图标要用碳黑 / 纸白 / 信号红');
  assert.ok(manifest.icons.every((i) => i.src.includes('?v=4')), 'manifest 图标要破缓存');
  for (const s of ['sessions', 'canvas', 'work', 'profile', 'usage']) {
    assert.match(appHtml, new RegExp('data-sig="' + s + '"'), `左栏要有 ${s} 信号锚点`);
  }
  assert.match(appCss, /\.navsig\.spin/, '地图加载转圈要有样式');
  assert.match(appCss, /\.navsig\.live/, '运行中会话要有呼吸点');
  assert.match(js, /cl:seen:usage:v1[\s\S]*cl:seen:profile:v1[\s\S]*cl:seen:work:v1/, 'seen 键要独立');
  assert.doesNotMatch(js, /removeItem\(SEEN|removeItem\('cl:seen/, '信号不删用户 localStorage');
  assert.match(js, /addEventListener\('load', function \(\) \{ setCanvasLoading\(false\)/, '地图 iframe 加载完要停转圈');
  for (const f of ['icon-16-v2.png', 'icon-32-v2.png', 'icon-192-v2.png', 'icon-512-v2.png']) {
    assert.ok(fs.existsSync(new URL('../web/icons/' + f, import.meta.url)), `${f} 要存在`);
  }
});

test('顶部挖空与品牌融合：横条无边框、Convledger 进左栏、扫光只跑一次', () => {
  const html = fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../web/app.css', import.meta.url), 'utf8');
  const top = html.match(/<header class="top">([\s\S]*?)<\/header>/);
  assert.ok(top, '顶部容器还在，供工具按钮定位');
  assert.doesNotMatch(top[1], /id="viewtitle"|id="sub"/, '标题与状态不再占顶部横条');
  assert.match(html, /class="brandrow"[\s\S]*id="viewtitle"[\s\S]*id="sub"[\s\S]*?<\/div>/, '标题与状态进左栏品牌块');
  assert.match(html, /class="brandname">Convledger</, '图标旁要有 Convledger 品牌名');
  assert.match(css, /\.top \{ height: 0; padding: 0; border: 0; background: transparent; position: static; \}/,
    '顶部横条不能留底色和边框');
  assert.match(css, /font: 700 16px\/1\.2 "Allo UI"/, '品牌名用 Allo 实字重');
  assert.match(css, /brand-sweep 1\.6s ease-out 1 forwards/, '品牌扫光只跑一次');
  assert.match(css, /\.alertbar \{\s*margin-top: 60px/, '红条要给工具按钮留够空白');
  assert.match(css, /\.alertbar \{ margin-top: 52px; padding: 7px 12px; \}/, '窄屏红条也要避让按钮');
  assert.match(css, /\.alertbar:not\(\[hidden\]\) ~ main \{ padding-top: 16px; \}/, '红条出现时主区不要多出空白');
  assert.match(html, /href="\/app\.css\?v=\d+"/, 'app.css 要破缓存，旧窗刷新才能拿到赞赏按钮与故障切换 UI');
});

test('模型配置页：精简文案、状态总览与模型折叠', () => {
  const html = fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../web/app.css', import.meta.url), 'utf8');
  const js = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.match(html, /id="llmstatus"/, '模型配置页要有状态总览条');
  assert.match(html, /src="\/app\.js\?v=\d+"/, 'app.js 要破缓存');
  // key 卡空闲文案不能再写死「收尾或会话结束时」——和看板「收尾=每轮」看起来像两回事（2026-11-27）
  assert.doesNotMatch(js, /收尾或会话结束时自动起/, 'key 卡旧文案还在，和看板档位口径不一致');
  assert.match(js, /收尾=' \+ cc \+ ' · 每个真人回合结束检查欠项/, 'key 卡要按实际收尾档位显示');
  assert.match(js, /CADENCE_TIP/, '三组档位下拉要有悬停说明');
  assert.match(js, /接了模型后这条不生效，后台循环自己按最近 4 块 \/ 积压 1 块分批/, '补账档位要说清接模型后不生效');
  assert.match(html, /与「缺 5 块」设置无关/, '说明页要说清两档位的关系');
  assert.doesNotMatch(html, /贴过的 key 都记在这台机器/, '长解释文字不该再占首屏');
  assert.doesNotMatch(html, /贴一个 API key，工具自己认出它属于哪家/, '表单长提示要压缩');
  assert.match(css, /\.llmstatus \{/, '状态条样式存在');
  assert.match(css, /#view-settings:not\(\[hidden\]\) \{ max-width: 860px; display: grid; gap: 14px; \}/, '设置页改为紧凑网格');
  // 2026-12-05 重排：模型三组不再平铺三列——「当前使用」默认展开，「可用 / 当前不用」折叠为计数行
  assert.doesNotMatch(css, /kgroups \{ display: grid; grid-template-columns: repeat\(3/, '模型三组不再平铺三列——折叠列表省掉默认展开的视觉噪音');
  assert.match(css, /\.llmkeys \.kgfold > summary \{ list-style: none; cursor: pointer; \}/, '可用/当前不用折叠为计数行（当前使用默认展开）');
  assert.match(css, /\.btn-primary \{/, '主操作唯一实心按钮（接上），次操作与破坏性操作分层');
  assert.match(css, /\.llmstatus \{\n  display: grid; grid-template-columns: minmax\(0, 1fr\) auto;/, '状态总览 hero 化：左主状态右指标');
  assert.match(js, /function renderLlmStatus\(d\)/, '状态条由 llm.json 渲染');
  assert.match(js, /lastCloseout/, '状态条要显示后台补账是否跑过');
  assert.match(js, /last\.endpoint/, '最近调用要显示实际接口');
  assert.match(js, /lvattempts/, '故障切换尝试要有独立展示区');
  assert.match(js, /m\.withdrawn \? '模型已撤回'/, '撤回模型要有明确状态');
  assert.match(css, /\.lvattempts \{/, '故障尝试列表样式存在');
  assert.match(js, /addGroup\(k\.inUse \? '当前使用' : '当前选择'/, '当前模型单独成组');
  assert.match(js, /addGroup\('可用'/, '免费低价与显式恢复模型单独成组');
  assert.match(js, /addGroup\('当前不用'/, '昂贵与弃用模型单独成组');
  assert.match(js, /items\.slice\(0, 8\)/, '每组模型 chip 默认折叠到 8 个');
  assert.match(js, /自动路由 · auto\/cheap/, '自动路由不再把普通 auto 当低成本');
  assert.match(js, /route\.title = '普通 auto 与具体旗舰模型不用于后台'/, '自动路由细则放悬停提示');
  assert.match(js, /function restoreModel\(m, button\)/, '自动排除与手动弃用都要有统一恢复入口');
  assert.match(js, /allowedModels: allowed/, '恢复必须持久化显式允许清单');
  assert.match(js, /'moffbtn mdisable'/, '弃用按钮要有危险色钩子');
  assert.match(js, /'moffbtn mrestore'/, '恢复按钮要有独立绿色钩子');
  assert.doesNotMatch(js, /仍须符合免费或低价策略才可用于后台/, '恢复文案不能继续拒绝昂贵模型');
  assert.match(css, /\.mchip\.on \{[^}]*color: var\(--ok\)/, '当前使用模型标绿');
  assert.match(css, /\.mchip\.excluded,[\s\S]{0,180}background: rgba\(213,55,64,\.07\)[^}]*color: var\(--bad\)/, '当前不用整框标红');
  assert.match(css, /\.moffbtn\.mdisable \{[^}]*color: var\(--bad\)/, '弃用操作使用危险色');
});

test('地图卡片 v3：三档递进、近景四行原话标题、块内逐段条目、阶段归属与连接质感', () => {
  const css = fs.readFileSync(new URL('../web/atlas.css', import.meta.url), 'utf8');
  const js = fs.readFileSync(new URL('../web/atlas.js', import.meta.url), 'utf8');
  assert.match(css, /--cw:\s*360px/, '卡片世界宽度要放大到 360px');
  assert.match(css, /--ch-near:\s*490px/, '近景盒高要放大到 490px（容纳原话与逐段条目）');
  assert.match(css, /--ch-mid:\s*420px/, '中景盒高要放大到 420px');
  assert.match(js, /var CW = 360;/, 'JS 布局宽度与 CSS 同步');
  assert.match(js, /near: 490/, 'JS 近景盒高与 CSS 同步');
  assert.match(js, /mid: 420/, 'JS 中景盒高与 CSS 同步');
  assert.match(css, /\.p\.tn \.ptitle \{[^}]*-webkit-line-clamp:\s*4/, '近景标题支持四行');
  // 两张目标图的可取之处：原话基本完整 + 块内逐段「做了什么」，只加不替换
  assert.match(js, /function askTitle\(p, tier\)/, '标题要能优先取真人原话');
  assert.match(js, /var ASK_MAX = \{ mid: 42, near: 88 \}/, '原话按档限宽，不静默裁字');
  // 补完综述后卡面必须换成整理结论，不许再停在对话截断（用户 2026-12-03 反馈）。
  assert.match(js, /if \(p\.sum\) \{[\s\S]{0,220}p\.sum\.title \|\| p\.sum\.short/, '有综述时标题取综述 title，不是原话截断');
  assert.match(js, /fromSay: false, fromSummary: true/, '综述标题要带 fromSummary 标记，出处行才不误标真人原话');
  assert.match(js, /function sumWant\(p\)/, '要有「我的要求」行，从综述 said/need 取');
  assert.match(js, /el\('div', 'msrc mwant', '我的要求 · ' \+ mwant\)/, '中景标题下补「我的要求」行');
  assert.match(js, /g\.appendChild\(el\('div', 'psrc pwant', '我的要求 · ' \+ pwant\)\)/, '近景标题下补「我的要求」行');
  assert.match(js, /var solvedText = p\.sum \? \(p\.sum\.done \|\| p\.solved\)/, '有综述时近景「做成什么」用综述 done');
  assert.match(css, /\.msrc\.mwant \{/, '中景「我的要求」行要有样式');
  assert.match(css, /\.psrc\.pwant \{/, '近景「我的要求」行要有样式');
  assert.match(js, /function buildSegs\(p, limit\)/, '要有块内逐段条目渲染');
  assert.match(js, /g\.appendChild\(buildSegs\(p, 2\)\)/, '中景给两条逐段条目');
  assert.match(js, /g\.appendChild\(buildSegs\(p, 3\)\)/, '近景给三条逐段条目');
  assert.match(css, /\.psegs \{/, '逐段条目样式存在');
  assert.match(css, /\.psegtext \{[^}]*text-overflow: ellipsis/, '逐段标题超长要显式省略');
  for (const cls of ['pbelong', 'pprove', 'pevidence', 'pprogress']) {
    assert.match(css, new RegExp('\\.' + cls), `${cls} 样式存在`);
    assert.match(js, new RegExp("'" + cls + "'"), `${cls} 在近景卡里渲染`);
  }
  assert.match(js, /阶段 \/ 章归属/, '近景显示阶段与章归属');
  assert.match(js, /已证增量摘要/, '近景显示已证摘要');
  assert.match(js, /原文依据标记/, '近景显示原文依据');
  assert.match(css, /motion-ui-press-tilt-001/, '按压倾斜有素材来源署名');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/, '卡片动效有降级');
  const html = fs.readFileSync(new URL('../web/atlas.html', import.meta.url), 'utf8');
  assert.match(html, /href="\/atlas\.css\?v=15"/, 'atlas.css 要破缓存');
  assert.match(html, /src="\/atlas\.js\?v=13"/, 'atlas.js 要破缓存');
  assert.match(css, /#world\[data-tier="glyph"\] \.tf \.fstep b \{ font-size: 32px; \}/, 'glyph 的 05 降到 32px');
  assert.match(css, /#world\[data-tier="glyph"\] \.tf \.fstep i \{ display: inline; font-size: 32px/, 'glyph 的「步」提到 32px');
  assert.match(css, /\.p \.fstep\.stepbadge b, \.p \.fstep\.stepbadge i \{ color: var\(--bg\); \}/,
    '深色徽标里的数字要用背景色，不能被旧 .fstep b 写回黑色');
  assert.match(css, /--ch-glyph:\s*130px/, 'glyph 档盒高与 JS 同步');
  assert.doesNotMatch(css, /\[data-tier="glyph"\] \.tn, #world\[data-tier="glyph"\] \.tm, #world\[data-tier="glyph"\] \.fwhat \{ display: none/,
    'glyph 档不能再隐藏标题');
  assert.match(css, /#world\[data-tier="glyph"\] \.tf \.cardfoot \{ display: block/, 'glyph 档保留段支底脚');
  assert.match(css, /#world\[data-tier="glyph"\] \.p::before \{ display: none/, 'glyph 档去掉完成度色带');
  assert.match(js, /mflag/, '中景要有待补短 chip');
  assert.match(js, /mprogress/, '中景要有进度条');
  assert.match(js, /fstep stepbadge/, '远景要有深色步号徽标');
  assert.match(js, /mstep stepbadge/, '中景要有深色步号徽标');
  assert.match(js, /pnum stepbadge/, '近景要有深色步号徽标');
  assert.match(js, /cardmeta[\s\S]*cardled/, '三档要有 meta 与绿色状态灯');
  assert.match(css, /\.stepbadge\s*\{/, '徽标样式存在');
  assert.match(css, /\.cardled\s*\{/, '状态灯样式存在');
  assert.match(css, /#world\[data-tier="far"\] \.tf \.stepbadge/, '远景徽标字号按档放大');
  assert.doesNotMatch(js, /msrc pend/, '中景不再显示整句待补综述');
  assert.match(js, /meta\.appendChild\(el\('span', 'chip pend mflag'/, '待补短 chip 进状态行');
  assert.match(js, /g\.appendChild\(meta\);[\s\S]{0,500}g\.appendChild\(mprog\)/, '中景状态 chip 行在进度条之前');
  assert.match(css, /\.tm \.mtitle \{ min-height: 74px; \}/, '中景标题预留三行原话高度');
  assert.match(css, /\.tm \.msolved \{ min-height: 46px; \}/, '中景解决行预留两行高度');
  assert.match(css, /#world\[data-tier="mid"\] \.p \.mmeta \{ height: auto; min-height: 48px; overflow: visible/,
    '中景状态 chip 两行完整显示不裁切');
});

test('图标清晰度：ICO 多尺寸、快捷方式新路径、favicon-v3 存在', () => {
  const root = new URL('../web/', import.meta.url);
  const ico = fs.readFileSync(new URL('convledger-v3.ico', root));
  const count = ico.readUInt16LE(4);
  assert.ok(count >= 5, `ICO 至少要 5 个尺寸帧，实际只有 ${count}`);
  const sizes = new Set();
  for (let i = 0; i < count; i++) {
    const w = ico[6 + i * 16] || 256;
    sizes.add(w);
  }
  for (const s of [16, 24, 32, 48, 64, 128, 256]) assert.ok(sizes.has(s), `ICO 缺 ${s}px 帧`);
  assert.match(fs.readFileSync(new URL('../src/setup.mjs', import.meta.url), 'utf8'), /convledger-v3\.ico/, '快捷方式要指向新 ICO 绕开缓存');
  const appHtml = fs.readFileSync(new URL('app.html', root), 'utf8');
  const manifest = fs.readFileSync(new URL('manifest.webmanifest', root), 'utf8');
  assert.match(appHtml, /favicon-v3\.ico\?v=4/, '页签小图标用新 ICO');
  assert.doesNotMatch(appHtml, /v=3/, '页内图标引用全部升到 v4');
  assert.doesNotMatch(manifest, /v=3/, 'manifest 图标引用全部升到 v4');
  assert.match(appHtml, /manifest\.webmanifest\?v=4/, 'manifest 本身也要破缓存');
  const mapSrc = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  assert.match(mapSrc, /'\/favicon-v3\.ico'/, 'hub 要提供新 ICO 路由');
  assert.match(mapSrc, /'\/favicon\.ico': \['convledger-v3\.ico'/, '默认 favicon.ico 不能再回落到 16px 旧稿');
  assert.match(mapSrc, /'\/convledger\.ico': \['convledger-v3\.ico'/, '旧路径也要给新 ICO');
});

// 一份"够真"的 Qoder 会话日志：真人回合带 humanInput，工具用 tool_use/tool_result 块，
// 形状照本机真实文件抄（workspace-directories / runtime-config 在最前）。
function qoderFixtureLines(sid, asks, cwd = 'D:/firstrun-proj') {
  const rec = (n, o) => ({ uuid: `u-${n}`, timestamp: new Date(Date.parse('2026-11-03T01:00:00Z') + n * 60000).toISOString(), cwd, sessionId: sid, ...o });
  const rows = [rec(0, { type: 'workspace-directories', directories: [cwd] }), rec(1, { type: 'runtime-config', model: 'dfmodel' })];
  let n = 2;
  for (let i = 0; i < asks; i++) {
    const text = `第 ${i + 1} 个真人请求：把这一段的说明写清楚，并补一条测试。`;
    rows.push(rec(n++, { type: 'user', userType: 'external', origin: { kind: 'human' }, promptId: `p${i}`, humanInput: { text, mode: 'prompt' }, message: { role: 'user', content: [{ type: 'text', text }] } }));
    rows.push(rec(n++, { type: 'assistant', model: 'dfmodel', message: { role: 'assistant', content: [{ type: 'tool_use', id: `c${i}`, name: 'Edit', input: { file_path: `${cwd}/src/mod${i}.mjs`, new_string: 'x'.repeat(600) } }] } }));
    rows.push(rec(n++, { type: 'user', origin: { kind: 'tool-result' }, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `c${i}`, content: `已写入 ${cwd}/src/mod${i}.mjs`, is_error: false }] } }));
    rows.push(rec(n++, { type: 'assistant', model: 'dfmodel', message: { role: 'assistant', content: [{ type: 'text', text: `第 ${i + 1} 项做完：说明与测试都补上了。` }] } }));
  }
  return rows.map((r) => JSON.stringify(r)).join('\n') + '\n';
}

// 首跑要"装完就能用"：默认按写入时间建最近 N 个会话，而不是每个来源只冒烟一个。
// 判定只看结果，不碰真机日志：几个假会话文件 + 一个没有源的 runner。
test('buildRecent：按 mtime 取最近 N 个，无源的 runner 一个都不建', () => {
  const base = fixture('build-recent');
  const mk = (id, day, bytes, runner = 'qoder') => {
    const file = `${base}/${id}.jsonl`;
    fs.writeFileSync(file, qoderFixtureLines(id, 4));
    return { runner, sessionId: id, file: file.replace(/\\/g, '/'), bytes, mtime: `2026-11-0${day}T00:00:00Z` };
  };
  const sessions = [mk('aaaabbbb', 3, 30000), mk('ccccdddd', 1, 30000), mk('eeeeffff', 2, 30000), mk('gggghhhh', 4, 30000), mk('no-source!', 5, 30000, 'opencode'), mk('too-small', 5, 1000)];
  const one = buildRecent(`${base}/store`, sessions, 2, new Set(['qoder']));
  assert.equal(one.total, 4, '太小的与不在 runner 白名单里的都不进候选（6 个里只剩 4）');
  assert.equal(one.built, 2, 'n=2 就只建两个');
  assert.equal(one.skippedNoSource, 1, '无源 runner 的会话数要如实报出来');
  assert.equal(one.remaining, 2, '还剩多少必须写在回执里，不然新用户以为全建完了');
  assert.deepEqual(fs.readdirSync(`${base}/store`).sort(), ['aaaabbbb', 'gggghhhh'], '建的是 mtime 最新的那两个');
  const again = buildRecent(`${base}/store`, sessions, 99, new Set(['qoder']));
  assert.deepEqual([again.built, again.existed, again.remaining], [2, 2, 0], '再跑一次：已建的不重复建，剩下的补齐');
  const none = buildRecent(`${base}/store2`, sessions, 99, new Set(['nope']));
  assert.deepEqual([none.total, none.built], [0, 0], 'runner 白名单为空就不该建任何账');
});

// 新用户第一次装：隔离 HOME + 一段真形状的 Qoder 日志，跑一次 setup 就该有账本、有 Skill、
// 有四个事件、有下一步；再跑不重复建；卸载只撤自己写的。快捷方式用 --no-shortcut 避开真桌面
// （那台机器的桌面可能被 OneDrive 重定向，自测不许碰）。
test('新用户首跑：setup 一次就能用，卸载撤得干净', () => {
  const base = fixture('setup-first-run');
  const home = `${base}/home`;
  const qoder = `${home}/.qoder`;
  const sid = 'ffff1111-2222-3333-4444-555566667777';
  const ASKS = 12;
  fs.mkdirSync(`${qoder}/projects/D--firstrun-proj`, { recursive: true });
  fs.writeFileSync(`${qoder}/projects/D--firstrun-proj/${sid}.jsonl`, qoderFixtureLines(sid, ASKS));

  const store = `${base}/store`;
  const env = {
    ...process.env, USERPROFILE: home, HOME: home,
    QODER_CONFIG_DIR: qoder,
    WORKBUDDY_CONFIG_DIR: `${home}/no-workbuddy`,
    OPENCODE_CONFIG_DIR: `${home}/no-opencode`,
    CONVLEDGER_OPENCODE_DB: `${home}/no.db`,
  };
  const run = (args) => spawnSync(process.execPath, ['src/cli.mjs', ...args], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env });
  const install = run(['setup', '--no-hub', '--no-open', '--no-shortcut', '--store', store]);
  const text = String(install.stdout);
  if (/hub 新起/.test(text)) run(['map', '--stop', '--store', store]); // 首跑真起了 hub 就收掉，不给机器留进程
  assert.equal(install.status, 0, `setup 首跑该 exit 0，实际 ${install.status}：${text.split('\n').slice(-6).join(' / ')}`);
  assert.ok(!text.includes('CLIXML'), '报告里不许出现 PowerShell 的 CLIXML');
  assert.match(text, /✓ Skill 已装：Qoder/, '宿主在装，Skill 就该进去');
  assert.match(text, /✓ hooks 已注册：Qoder/, '宿主在装，hooks 就该挂上');
  assert.match(text, /(启动入口|快捷方式)：跳过/, '--no-shortcut 要照实说跳过，不是报错');
  assert.ok(!/hub 新起/.test(text), '测试环境绝不 spawn 常驻 hub——否则会抢真端口 8765、App 显示空数据');
  assert.match(text, /hub：跳过/, '--no-hub 要照实报告跳过');

  // 默认不起常驻 hub：不带 --hub 就不该 spawn（装完不占后台内存），报告要写明怎么起
  const noHub = run(['setup', '--no-open', '--no-shortcut', '--store', `${base}/store2`]);
  assert.match(String(noHub.stdout), /hub：未启动/, '默认 setup 不该起 hub（要双击图标或 --hub）');
  assert.ok(!/hub 新起/.test(String(noHub.stdout)), '默认 setup 不许 spawn 常驻 hub');

  // 只建真有源的：store 里就只有夹具那一个会话——仓库里的投影缓存不许冒充"这台机器有源"
  assert.deepEqual(fs.readdirSync(store), [sid], '无源 runner 的投影缓存被建成了账');
  const led = JSON.parse(fs.readFileSync(`${store}/${sid}/ledger.json`, 'utf8'));
  assert.equal(led.runner, 'qoder');
  assert.ok(led.segments.length >= 3, `首跑建出来的账本该有内容，实际 ${led.segments.length} 段`);
  const facts = JSON.parse(fs.readFileSync(`${store}/${sid}/facts.json`, 'utf8'));
  assert.equal(facts.turns.human, ASKS, '真人回合要数得出来');

  // 宿主本来没有 settings.json：第一次注册要凭空建出这个文件，压缩边界、收尾与错题采集都在
  const settings = JSON.parse(fs.readFileSync(`${qoder}/settings.json`, 'utf8'));
  assert.deepEqual(Object.keys(settings.hooks).sort(), ['PostCompact', 'PostToolUse', 'PreCompact', 'PreToolUse', 'SessionStart', 'Stop'], '压缩边界、收尾与错题采集六个事件都要挂上（PreToolUse 记意图防漏记）');
  const skillFile = `${qoder}/skills/convledger/SKILL.md`;
  const repoRoot = path.resolve(tools, '..').replace(/\\/g, '/');
  assert.equal(fs.readFileSync(skillFile, 'utf8'), renderSkill(fs.readFileSync(new URL('../skill/convledger/SKILL.md', import.meta.url), 'utf8'), repoRoot), '装出去的 Skill 要渲染成真实仓库路径');

  for (const line of ['1. 双击桌面「convledger 地图」打开会话库', '2. 点一行进画布', '3. ', '4. 页面关了怎么回来']) {
    assert.ok(text.includes(line), `就绪报告少了下一步的一条：${line}`);
  }
  const again = run(['setup', '--no-hub', '--no-open', '--no-shortcut', '--store', store]);
  assert.ok(/当前这段已有账本/.test(again.stdout) && !/新建 1/.test(again.stdout), '第二次跑该认出这本已有账，不重复建');

  const un = run(['setup', '--uninstall', '--no-hub', '--no-shortcut', '--store', store]);
  assert.equal(un.status, 0, `卸载该 exit 0：${String(un.stdout).split('\n').slice(-4).join(' / ')}`);
  assert.ok(!fs.existsSync(skillFile), '卸载要撤掉自己写的 Skill');
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(`${qoder}/settings.json`, 'utf8')).hooks || {}), [], '卸载要把四个事件都摘掉');
  assert.ok(fs.existsSync(`${store}/${sid}/ledger.json`), '账本是派生数据，卸载不许动它');
  const unText = String(un.stdout);
  assert.ok(!unText.includes('全是派生数据'), '卸载不许再冒充「全是派生数据」');
  assert.match(unText, /可从源日志重新长出来/, '没有归档时要如实说结构可重建');
});

// 用法行是唯一不需要会话的命令：'--help' 落在 argv[0] 曾被当成命令名，多会话 store 下
// 只会得到「加 --session」的提示——正好把读用法的人挡在门外。
test('帮助免参数：--help 不被当成命令名，也不要求 --session', () => {
  const base = fixture('help');
  fs.rmSync(base, { recursive: true, force: true });
  for (const id of ['aaaaaaaa', 'bbbbbbbb']) {
    fs.mkdirSync(`${base}/store/${id}`, { recursive: true });
    fs.writeFileSync(`${base}/store/${id}/ledger.json`, '{}');
  }
  const run = (args) => spawnSync(process.execPath, ['src/cli.mjs', ...args, '--store', `${base}/store`], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  for (const args of [['--help'], ['help'], []]) {
    const r = run(args);
    assert.equal(r.status, 0, `convledger ${args.join(' ') || '(裸)'} 该 exit 0，实际 ${r.status}：${String(r.stdout).split('\n')[0]}`);
    assert.match(r.stdout, /^convledger · v\d+\.\d+\.\d+ — 会话结构账本/, '打出来的必须是用法行本体');
    assert.ok(r.stdout.includes('convledger brief'), '用法里要列得出 brief');
  }
  // 反过来：真要读账本时，那道路由提示不能被顺手放宽
  const need = run(['steps']);
  assert.equal(need.status, 1, '两个会话却不给 --session，必须非零退出');
  assert.match(need.stdout, /store 里有 2 个会话，加 --session/);
  // 旗标写在命令前面也得算数：旧 parser 把 '--store' 当成命令名，会悄悄用默认 store
  const first = spawnSync(process.execPath, ['src/cli.mjs', '--store', `${base}/store`, 'steps'], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.match(first.stdout, /store 里有 2 个会话/, '--store 写在 steps 前面时被忽略了（报的是默认 store 的会话数）');
  fs.rmSync(base, { recursive: true, force: true });
});

test('首轮走查修的五条：命令打错要说打错、trace 不整份倒流水、带 --session 也认得出项目、块表不结巴', async () => {
  const base = fixture('walkaudit');
  fs.rmSync(base, { recursive: true, force: true });
  for (const id of ['aaaaaaaa', 'bbbbbbbb']) {
    fs.mkdirSync(`${base}/store/${id}`, { recursive: true });
    fs.writeFileSync(`${base}/store/${id}/ledger.json`, JSON.stringify({ sessionId: id }));
  }
  const run = (args, opt = {}) => spawnSync(process.execPath, ['src/cli.mjs', ...args, '--store', `${base}/store`], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opt });

  // ① 打错命令名：以前 store 满会话时先撞上「store 里有 237 个会话」，命令名的错根本没被说
  const typo = run(['step']);
  assert.equal(typo.status, 1);
  assert.match(typo.stdout, /^未知命令 step/, '打错命令要先说命令打错了');
  assert.match(typo.stdout, /steps/, '要顺手给出相近的命令');
  assert.ok(!/store 里有/.test(typo.stdout), '未知命令不该报会话数——那是另一件事');

  // ② 审计明细：428 条整份吐出来≈8K tok，默认只给最近 20 条 + 一行取全量的路
  const rows = Array.from({ length: 30 }, (_, i) => JSON.stringify({
    ts: `2026-11-02T00:${String(i % 60).padStart(2, '0')}:00.000Z`, op: 'body', spec: `S${i + 1}`, tokens: 100 + i,
  }));
  fs.writeFileSync(`${base}/store/aaaaaaaa/trace.jsonl`, rows.join('\n') + '\n');
  const tr = JSON.parse(run(['trace', '--session', 'aaaaaaaa']).stdout);
  assert.equal(tr['明细'].length, 21, '默认只列最近 20 条，另加一行说明');
  assert.match(tr['明细'][0], /trace --all/, '说明里要写清怎么拿全量');
  assert.equal(JSON.parse(run(['trace', '--session', 'aaaaaaaa', '--all']).stdout)['明细'].length, 30, '--all 要给全量');

  // ③ 带 --session 时也要交得出 cwd：preferred 分支不补 cwd，越明确反而越认不出项目
  const sid = FILE.split('/').pop().replace(/\.jsonl$/, '');
  const { resolveCurrent } = await import('../src/current.mjs');
  const cur = resolveCurrent({ root: `${tools}/out/store`, cwd: process.cwd(), preferred: sid });
  assert.ok(!cur.error, `真实会话 ${sid.slice(0, 8)} 该认得出来：${cur && cur.error}`);
  assert.ok(cur.cwd, 'resolveCurrent 带 preferred 也要给出 cwd，否则 export/progress 认不出项目');

  // ④ 站在自己仓库里跑 progress，不该被顶一句「store 里有 40 个项目」
  const inRepo = spawnSync(process.execPath, [`${tools}/src/cli.mjs`, 'progress'], { cwd: tools.replace(/\/tool$/, ''), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(inRepo.status, 0, `不带 --project 的 progress 该按 cwd 认项目：${String(inRepo.stdout).split('\n')[0]}`);
  assert.match(inRepo.stdout, /项目 .+（p-[0-9a-f]{12}）/, '回执要写明认到了哪个项目');

  // ⑤ 块表不许把同一句话印两遍：没有综述时远景标题是中景标题的前缀，并排就是结巴
  const st = spawnSync(process.execPath, [`${tools}/src/cli.mjs`, 'steps', '--session', sid], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(st.status, 0, `steps 该出块表：${String(st.stdout).split('\n')[0]}`);
  const stutter = String(st.stdout).split('\n').filter((l) => {
    const cell = String(l.split(' | ')[1] ?? '').split(' ⇒')[0];
    const bar = cell.indexOf('｜');
    if (bar < 0) return false;
    const a = cell.slice(0, bar); const b = cell.slice(bar + 1);
    return !a || !b || b.startsWith(a);
  });
  assert.deepEqual(stutter, [], '块表里出现了「也就是说｜也就是说」这种重复标题');
  fs.rmSync(base, { recursive: true, force: true });
});

test('压缩边界推送：hook 服务所有项目的会话、注入形状合法、同文去重、内容一变就再注', () => {
  const base = fixture('hook');
  fs.rmSync(base, { recursive: true, force: true });
  const SID = 'hookfixture0000000';
  const src = `${base}/projects/fixture/${SID}.jsonl`;
  fs.mkdirSync(`${base}/projects/fixture`, { recursive: true });
  const repo = tools.replace(/\/tool$/, '');
  // 源日志永远只读：夹具是我们自己拷的一次性副本。
  // cwd 要落成这台机器上的路径：借读兜底按 cwd 整串相等找「本项目」，
  // 原样留着 Windows 的 D:/... 在 Linux 上永远匹配不到。
  const lines = fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).slice(0, 240).map((line) => {
    const o = JSON.parse(line);
    if (typeof o.cwd === 'string') o.cwd = repo;
    if (Array.isArray(o.directories)) o.directories = o.directories.map(() => repo);
    return JSON.stringify(o);
  });
  fs.writeFileSync(src, lines.join('\n') + '\n');
  // WORKBUDDY_CONFIG_DIR 也关进夹具：体检命令会同时读两个宿主的 settings.json，
  // 不隔离就会把本机真实注册读进断言（而这台机器上它确实已经注册了）
  const env = { ...process.env, QODER_CONFIG_DIR: base, WORKBUDDY_CONFIG_DIR: `${base}/nowb`, CONVLEDGER_HOOK_STORE: `${base}/store`,
    CONVLEDGER_HOOK_LOG: `${base}/log.jsonl` };
  const here = { cwd: repo, session_id: SID };
  const hook = (obj, extra, args = [], moreEnv = {}) => spawnSync(process.execPath, ['hooks/ledger-brief.mjs', ...args],
    { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...env, ...moreEnv }, input: typeof obj === 'string' ? obj : JSON.stringify({ ...here, ...obj, ...extra }) });
  const log = () => (fs.existsSync(`${base}/log.jsonl`) ? fs.readFileSync(`${base}/log.jsonl`, 'utf8') : '');
  const rows = () => log().trim().split('\n').map((l) => JSON.parse(l));

  // fail-open：坏 stdin、本项目一份账本都没有——一律 exit 0 且一个字都不注
  for (const [label, r] of [
    ['非法 stdin', hook('not json')],
    ['本项目一份账本都没有', hook({ hook_event_name: 'PostCompact', session_id: 'ghostsession0000' },
      {}, [], { CONVLEDGER_HOOK_STORE: `${base}/noshop` })],
  ]) {
    assert.equal(r.status, 0, `${label}：hook 不许非零退出（会把诊断泼进宿主）：${r.stderr}`);
    assert.equal(r.stdout, '', `${label}：必须不注入任何文本，绝不能编一句「我记得」`);
  }
  assert.match(log(), /bad-stdin/, '坏 stdin 那条没有留痕');

  // 配置挂在用户级，钩子管的是所有项目的会话：cwd 不在本仓也照样按它自己的 transcript 建账、
  // 注入自己的 brief——不按 cwd 划界，也就没有「外项目一律闭嘴」这条路。
  const OTHER = 'otherproj00000001';
  fs.mkdirSync(`${base}/projects/otherproj`, { recursive: true });
  fs.writeFileSync(`${base}/projects/otherproj/${OTHER}.jsonl`,
    fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).slice(0, 240).join('\n') + '\n');
  const otherStore = `${base}/store-other`;
  const away = hook({ hook_event_name: 'SessionStart', session_id: OTHER, cwd: 'D:/somewhere/else' },
    {}, [], { CONVLEDGER_HOOK_STORE: otherStore });
  assert.equal(away.status, 0, `外项目会话退出 ${away.status}：${away.stderr}`);
  const ctxAway = JSON.parse(away.stdout).hookSpecificOutput.additionalContext;
  assert.ok(ctxAway.startsWith('[convledger · 工具派生，不是模型记忆] 会话启动自动续上'),
    '外项目会话没拿到自己的 brief——按 cwd 划界的闸门又回来了');
  assert.doesNotMatch(ctxAway, /不是你当前会话/, '外项目会话有自己那份账本，不该被当成借读');
  assert.equal(JSON.parse(fs.readFileSync(`${otherStore}/${OTHER}/ledger.json`, 'utf8')).sessionId, OTHER,
    '外项目会话的账本不是按它自己的 transcript 建的');
  const awayRow = rows().filter((r) => r.session === OTHER).pop();
  assert.equal(awayRow.action, 'inject');
  assert.equal(awayRow.foreign, false, '外项目会话的注入被标成了借读');

  // 首次注入：形状必须是宿主收得下的，正文必须逐字来自 brief
  const first = hook({ hook_event_name: 'PostCompact' });
  assert.equal(first.status, 0, `首次注入退出 ${first.status}：${first.stderr}`);
  const j = JSON.parse(first.stdout);
  assert.equal(j.hookSpecificOutput.hookEventName, 'PostCompact', 'hookEventName 缺或对不上，宿主直接拒收');
  const ctx = j.hookSpecificOutput.additionalContext;
  assert.ok(ctx.startsWith('[convledger · 工具派生，不是模型记忆]'), '注入文本没标来源，会被读成模型自己的记忆');
  assert.match(ctx, /查法：brief --phase n/, '注入里没有下一跳');
  assert.match(ctx, /注入于 .*账本新鲜度只担保那一刻/, '注入里没有新鲜度边界');
  assert.ok(tok(ctx) <= 2000, `注入 ${tok(ctx)} tok 超预算`);
  assert.ok(ctx.includes(SID.slice(0, 8)) || /账本 /.test(ctx), '注入里没有账本头行');

  // 同一次压缩宿主会连发 PostCompact 与 SessionStart(source=compact)（10:07:59 实测两个都来），
  // 而这两个事件里哪个的 additionalContext 真进上下文并不确定——所以事件各占一个去重槽，
  // 不许前一个把后一个挡掉（那就是 10:07:59.904 那次 skip 把唯一可能生效的注入静音）。
  const also = hook({ hook_event_name: 'SessionStart' });
  assert.notEqual(also.stdout, '', 'SessionStart 被 PostCompact 的同文去重挡了——新会话/压缩后的第二跳一个字都拿不到');

  // 同一事件同文重放必须被去重（同一段会话反复 resume 不该每次白吃 1k token）
  // 注意用的是非压缩边界的 SessionStart：PostCompact 每次都发生在新上下文里，不吃这条去重。
  const again = hook({ hook_event_name: 'SessionStart' });
  assert.equal(again.stdout, '', '同一份 brief 在同一事件上注入了第二次，白吃 1k token');
  assert.match(log(), /与上次注入同文，去重/);

  // 压缩边界＝新上下文：SessionStart(source=compact) 即使与压缩前那次启动的 brief 同文也要重注。
  // 10-28 00:20:54 fork 实测：同文去重让宿主只能把压缩前的旧 SessionStart 输出贴进新上下文，
  // 模型回读的「注入于」是压缩前时刻——投递没死，但拿到的是一份旧账。
  const replay = hook({ hook_event_name: 'SessionStart', source: 'compact' });
  assert.notEqual(replay.stdout, '', 'SessionStart(source=compact) 被压缩前的同文去重挡了——压缩后只能吃旧缓存');
  const rowCompact = rows().filter((r) => r.source === 'compact').pop();
  assert.equal(rowCompact.freshContext, true, '留痕没标 freshContext：事后分不清这次放行是不是压缩边界');

  // 内容一变就得再来一次：去重不能变成消音开关
  appendRequest(`${base}/store/${SID}`, { text: '把压缩边界推送的验收数字补进 RESULT' });
  const third = hook({ hook_event_name: 'PostCompact' });
  assert.notEqual(third.stdout, '', '待办请求到了却没再注入——去重把推送闷死了');
  const ctx3 = JSON.parse(third.stdout).hookSpecificOutput.additionalContext;
  assert.match(ctx3, /请求 R01 · 把压缩边界推送的验收数字补进 RESULT/, '再注入的内容里没有那条待办');
  const st = JSON.parse(fs.readFileSync(`${base}/store/${SID}/hook.json`, 'utf8'));
  const keyPost = `manual PostCompact ${SID}`;
  assert.equal(st.byKey[keyPost].count, 2, `compaction 事件应注入两次（首次＋内容变化），实际 ${JSON.stringify(st.byKey)}`);
  assert.equal(st.byKey[`manual SessionStart ${SID}`].count, 2, 'SessionStart 应自己占一个去重槽（首次＋压缩边界放行）');
  assert.ok(st.byKey[`manual SessionStart ${SID}`].skipped >= 1, '同文去重那次没有留痕');

  // 新会话在这个项目里还没有账本：不许闭嘴，要递上"上一段会话"的账本——但必须写明不是你的
  const borrowed = hook({ hook_event_name: 'SessionStart', session_id: 'brandnew00000000' });
  assert.notEqual(borrowed.stdout, '', '全新会话拿不到任何推送——它最需要的那句「之前做到哪了」没人告诉它');
  const ctxNew = JSON.parse(borrowed.stdout).hookSpecificOutput.additionalContext;
  assert.match(ctxNew, /本项目上一段会话/, '借来的账本没标明是借的，新上下文会把别人的第 N 步当成自己的');
  assert.match(ctxNew, /不是你当前会话/, '借来的账本没写明归属边界');
  assert.doesNotMatch(ctxNew.slice(0, 120), /压缩后自动续上/, '新会话被说成是压缩续跑——事件与说法要能对得上');
  const newRow = rows().filter((r) => r.session === 'brandnew00000000').pop();
  assert.equal(newRow.foreign, true, '留痕没标 foreign：借账本这件事事后查不出来');
  assert.equal(newRow.ledger, SID.slice(0, 8), '留痕没写实际读的是哪份账本');

  // PreCompact：只按当前源重建，不注入（注进去会被这次压缩吃掉）
  fs.appendFileSync(src, JSON.stringify({ type: 'user', uuid: 'hx-grow', timestamp: '2099-01-01T00:00:00.000Z',
    message: { role: 'user', content: [{ type: 'text', text: ' appended turn before compaction' }] } }) + '\n');
  const pre = hook({ hook_event_name: 'PreCompact' });
  assert.equal(pre.stdout, '', 'PreCompact 不该注入——马上要被这次压缩摘要掉');
  const grown = readView(`${base}/store/${SID}`);
  const fresh = readView(writeStore(`${base}/scratch`, build(src)));
  assert.equal(grown.nodes[grown.nodes.length - 1].hash, fresh.nodes[fresh.nodes.length - 1].hash,
    'PreCompact 没有按当前源重建：压缩那一刻账本还是旧的');

  // 旁路封死：hook 只能读表，不许现写模型文字
  const code = fs.readFileSync(new URL('../hooks/ledger-brief.mjs', import.meta.url), 'utf8');
  for (const banned of ['writePhases', 'writeSummaries', 'validatePhases', 'validateClaim', 'fetch(', 'https://']) {
    assert.ok(!code.includes(banned), `hook 里出现了 ${banned}：推送层一旦会写表或调模型，就绕过了闸门`);
  }

  // 溯源：上面这些留痕全是我们手工喂 stdin 跑出来的，每一行都得写明 origin
  for (const l of log().trim().split('\n')) {
    const row = JSON.parse(l);
    assert.equal(row.origin, 'manual', `留痕行没标来源（或把自己标成了宿主）：${l}`);
  }
  // 注册脚本的命令行就是来源的唯一凭据：宿主只会按 settings.json 里那行跑
  const inst = spawnSync(process.execPath, ['hooks/install.mjs'], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env });
  assert.equal(inst.status, 0, `install.mjs 退出 ${inst.status}：${inst.stdout}${inst.stderr}`);
  const reg = JSON.parse(fs.readFileSync(`${base}/settings.json`, 'utf8'));
  assert.deepEqual((reg.hooks.PostCompact[0].hooks[0].args || []).slice(1), ['--origin', 'host'],
    '注册的命令行没带溯源标记——手工跑的行就能冒充宿主触发');

  // 体检命令免 --session：多会话 store 下也要能单独回答「通路活着吗」
  const diag = spawnSync(process.execPath, ['src/cli.mjs', 'hooks', '--store', `${base}/store`], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env });
  assert.equal(diag.status, 0, `convledger hooks 退出 ${diag.status}：${diag.stdout}${diag.stderr}`);
  for (const line of ['注册：', '留痕：', '压缩对照：', '注入：', '投递：', '判定：']) assert.ok(diag.stdout.includes(line), `体检输出缺行「${line}」：${diag.stdout}`);
  assert.match(diag.stdout, /PostCompact → convledger-brief/, `体检没把注册的挂上状态打出来：${diag.stdout}`);
  // 这一条是本测试的诚实底线：自跑几次不算实测，判定必须仍写「还没取证」
  assert.match(diag.stdout, /判定：压缩后推送还没取证/);
  assert.match(diag.stdout, /投递：未取证/, '一次真发注入都没有时，投递那行不能预先断言"通了"');
  assert.doesNotMatch(diag.stdout, /已实测通/, '手工喂 stdin 的留痕把判定写成了「实测通」——没验的不能写成验过');

  // 来源之间不许互相消音：manual 侧有去重状态时，host 那一次必须照样注入
  // （实测踩过：09:27 一次自跑写了 lastHash，09:43 宿主真发 PostCompact 被同一个 hash 挡掉）
  const asHost = hook({ hook_event_name: 'PostCompact', trigger: 'auto', compact_summary: 'x'.repeat(500) }, {}, ['--origin', 'host']);
  assert.notEqual(asHost.stdout, '', 'manual 的去重状态闷死了宿主的真推送——新上下文一个字都拿不到');
  const st2 = JSON.parse(fs.readFileSync(`${base}/store/${SID}/hook.json`, 'utf8'));
  assert.equal(st2.byKey[`host PostCompact ${SID}`].count, 1, `host 侧应自己记一次注入：${JSON.stringify(st2.byKey)}`);
  assert.ok(fs.existsSync(`${tools}/out/hook-inputs/PostCompact-host.json`),
    '载荷取证没按来源分文件：夹具跑一次就会把宿主真发过的载荷覆盖掉');
  const hostRow = log().trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.origin === 'host').pop();
  assert.equal(hostRow.trigger, 'auto', '压缩事件的留痕没记 trigger——"这次压缩是自动的"就没了凭据');
  assert.equal(hostRow.summaryChars, 500, '留痕没记摘要字数');
  // 真有一条宿主发的注入，判定要从「还没取证」翻到「事件已实测、注入已留痕」——
  // 但「注进去的文本到了模型上下文」是另一件事，只有 PostCompact 留痕时投递那行必须仍写未取证。
  const diag2 = spawnSync(process.execPath, ['src/cli.mjs', 'hooks', '--store', `${base}/store`], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env });
  assert.match(diag2.stdout, /判定：压缩后事件已实测发出、我们也注入过 1 次/, `宿主留痕到位后判定没翻过来：${diag2.stdout}`);
  assert.match(diag2.stdout, /投递：未取证/, '只有 PostCompact 的注入留痕就把投递写成通了——脚本返回不等于模型看见');
  assert.match(diag2.stdout, /注入：\d+ 次（manual=\d+ host=1）/, `注入行没分来源：${diag2.stdout}`);
  fs.rmSync(base, { recursive: true, force: true });
});

test('第三个 runner：WorkBuddy 的记录形状靠一份规范化视图接进来（夹具，不碰真机日志）', () => {
  const base = fixture('wb');
  fs.rmSync(base, { recursive: true, force: true });
  fs.mkdirSync(base, { recursive: true });
  const SID = 'wb-fixture-0001';
  const file = `${base}/${SID}.jsonl`;
  const cwd = 'D:/fixture/proj';
  // 形状照 PRD-workbuddy §一抄：正文在顶层 content、工具是独立记录、时间戳毫秒、
  // 人话包在 <user_query> 里、压缩是 user 记录里的 <cb_summary>。
  const rec = (n, o) => ({ id: `${SID}-${n}`, timestamp: 1760000000000 + n * 1000, cwd, ...o });
  const text = (t) => [{ type: 'input_text', text: t }];
  const out = (t) => [{ type: 'output_text', text: t }];
  const lines = [
    rec(0, { type: 'session-meta', sessionId: SID, meta: {} }),
    rec(1, { type: 'message', role: 'user', content: text(`<system-reminder data-role="user-context">\n<craft_mode>\nSOUL-SECRET ${'x'.repeat(300)}\n</craft_mode>\n</system-reminder>\n<user_query>把夹具变成账本</user_query>`) }),
    rec(2, { type: 'message', role: 'assistant', status: 'complete', providerData: { model: 'fixture-model' }, content: out('先读一个文件看看。') }),
    rec(3, { type: 'reasoning', rawContent: [{ type: 'thinking', text: '内部推理不该进正文' }], status: 'complete', providerData: { model: 'fixture-model' } }),
    rec(4, { type: 'function_call', name: 'Read', callId: 'call-1', arguments: '{"file_path":"src/alpha.mjs"}', providerData: { model: 'fixture-model' } }),
    rec(5, { type: 'function_call_result', name: 'Read', callId: 'call-1', status: 'completed', output: { type: 'text', text: 'export const ALPHA = 1;\n// src/alpha.mjs:7' } }),
    rec(6, { type: 'function_call', name: 'Grep', callId: 'call-2', arguments: '{"pattern":"ALPHA","path":"src"}' }),
    rec(7, { type: 'function_call_result', name: 'Grep', callId: 'call-2', status: 'incomplete', output: { type: 'text', text: 'Error: 权限不足' } }),
    // 注入记录：没有人话信封，不算 human、不开新段
    rec(8, { type: 'message', role: 'user', content: text('<system-reminder data-role="error-recovery">工具挂了，自动重试</system-reminder>') }),
    rec(9, { type: 'message', role: 'user', content: text('<user_query>结果怎么样了</user_query>') }),
    // 155/5888 条助手记录装的是 runner 自己的状态行（无 model、skipRun）——不是模型正文
    rec(10, { type: 'message', role: 'assistant', status: 'incomplete', providerData: { skipRun: true, error: { message: 'Interrupted by user' } }, content: out('Interrupted by user') }),
    rec(11, { type: 'message', role: 'user', content: text('<cb_summary>\nSummary of the conversation so far:\n<previous_user_message><user_query>把夹具变成账本</user_query></previous_user_message>\n</cb_summary>') }),
    rec(12, { type: 'message', role: 'user', content: text('<user_query>压缩后继续</user_query>') }),
    rec(13, { type: 'message', role: 'assistant', status: 'complete', providerData: { model: 'fixture-model' }, content: out('收到，接着做。') }),
    rec(14, { type: 'ai-title', title: '夹具' }),
    rec(15, { type: 'file-history-snapshot', messageId: `${SID}-2`, isSnapshotUpdate: false, snapshot: {} }),
  ];
  fs.writeFileSync(file, lines.map((r) => JSON.stringify(r)).join('\n') + '\n');

  // 三个适配器判别互斥：workbuddy 认领，另外两个不许抢
  const sample = readJsonl(file);
  assert.equal(detectAdapter(sample)?.id, 'workbuddy', `夹具没被 workbuddy 认领：${detectAdapter(sample)?.id}`);
  for (const a of ADAPTERS.filter((x) => x.id !== 'workbuddy')) {
    assert.ok(!a.detect(sample.slice(0, 40)), `${a.id} 把 workbuddy 夹具认成了自己的`);
  }

  const b = build(file, { storeRoot: `${base}/store` });
  const L = b.ledger;
  assert.equal(L.runner, 'workbuddy');
  // 规范化是一一映射：行号就是锚点，映射不许挪行
  assert.equal(L.sourceRecords, lines.length, '规范化后记录数与源行数不等——映射挪了行，锚点就全歪了');

  // 人话只认 <user_query>：u1 / u3 / 压缩后那句 = 3；注入 1 条不算；cb_summary 单算
  assert.equal(b.facts.turns.human, 3, `人话计数错了：${JSON.stringify(b.facts.turns)}`);
  assert.equal(b.facts.turns['compact-summary'], 1, `压缩回合没单算一档：${JSON.stringify(b.facts.turns)}`);
  assert.equal(b.facts.turns.total, 7, `回合数错了（5 条 user 记录 + 2 条工具回执）：${b.facts.turns.total}`);
  assert.equal(L.segments.filter((s) => s.kind === 'boundary').length, 1, 'cb_summary 没开 boundary 段');
  assert.equal(b.facts.boundaries.length, 1, '压缩事件没进 facts');
  assert.equal(b.facts.boundaries[0].trigger, 'compact');
  assert.equal(b.facts.boundaries[0].preTokens, null, 'WorkBuddy 不记 token 数，边界必须留 null——不许猜个 0 顶上去');
  assert.equal(b.facts.boundaries[0].compactionRatio, null);

  // 工具按 callId 配对；status=incomplete 的真实回执记成错误
  assert.equal(b.facts.toolCalls.total, 2, `工具调用没数全：${b.facts.toolCalls.total}`);
  assert.equal(b.facts.toolCalls.errors.length, 1, 'status=incomplete 的回执没记成错误');
  assert.equal(b.facts.toolCalls.errors[0].name, 'Grep', `错误挂错了工具：${JSON.stringify(b.facts.toolCalls.errors[0])}`);
  assert.match(b.facts.toolCalls.errors[0].head, /权限不足/, '错误回执的正文没带上');

  // runner 状态行不许变成助手正文，也不许当块名
  assert.ok(!L.segments.some((s) => /Interrupted by user/.test(s.head ?? '')), 'runner 的状态行进了块名');
  assert.ok(!Object.values(b.cards).some((c) => /Interrupted by user/.test(c)), 'runner 的状态行进了路由卡');

  // 正文回源：人话逐字、注入信封不进、回执可读
  writeStore(`${base}/store`, b);
  const S01 = resolveSegments(L, 'S01');
  const body = renderBody(L, S01, {}).text;
  assert.match(body, /把夹具变成账本/, '正文里读不到人话原句');
  assert.ok(!body.includes('SOUL-SECRET'), '注入信封被当正文渲染出来了');
  assert.ok(body.includes('export const ALPHA'), '工具回执没进正文');
  const hit = searchLedger(L, '夹具变成账本');
  assert.ok(hit.hits.length >= 1, 'find 找不到人话原句');
  // 断句素材也走同一份视图：规范化漏一处，这里就是空数组
  const sent = sentencesOf(L, L.segments[0]).sentences;
  assert.ok(sent.some((s) => s.who === 'user' && s.text.includes('把夹具变成账本')), 'prove 的句子池里没有用户原话');
  assert.ok(sent.some((s) => s.who === 'result' && s.text.includes('src/alpha.mjs')), 'prove 的句子池里没有带回执地址的行');

  // 锚点、元数据
  for (const s of L.segments) assert.ok(checkAnchor(L, s).ok, `${s.id} 锚点对不上`);
  assert.equal(b.facts.session.cwd, cwd, 'cwd 没取到');
  assert.deepEqual(b.facts.session.models, ['fixture-model'], `models 没取到：${JSON.stringify(b.facts.session.models)}`);
  assert.ok(!b.facts.session.models.length || b.facts.session.models.includes(b.facts.session.model), '当前模型必须来自模型列表');

  // 最小视图能出：页面/页面 API 只吃这份 payload
  const v = readView(`${base}/store/${SID}`);
  assert.equal(v.meta.runner, 'workbuddy');
  assert.ok(v.steps.length >= 2, `压缩点没把账本切成两块：${v.steps.length}`);
  fs.rmSync(base, { recursive: true, force: true });
});

test('Qoder 与 Qoder CN 同形记录按来源目录归因，按片建账也不串台', () => {
  const base = fixture('qoder-family-source');
  const oldQoder = process.env.QODER_CONFIG_DIR;
  const oldCn = process.env.QODER_CN_CONFIG_DIR;
  const oldProduct = process.env.QODER_PRODUCT_ID;
  try {
    const records = [
      { type: 'workspace-directories', directories: ['D:/fixture/qoder-family'] },
      { type: 'runtime-config', model: 'fixture-model' },
      { type: 'user', humanInput: { text: '请检查这次宿主归因' }, message: { role: 'user', content: [{ type: 'text', text: '请检查这次宿主归因' }] } },
      { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: '归因已经检查。' }] } },
    ];
    const raw = records.map((r) => JSON.stringify(r)).join('\n') + '\n';
    const make = (dir, sid, extra = '') => {
      const file = `${base}/${dir}/projects/D--fixture/${sid}.jsonl`;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, raw + extra);
      return file;
    };
    const qoderFile = make('.qoder', 'qoder-source-0001');
    const cnFile = make('.qoder-cn', 'qoder-cn-source-01');
    assert.equal(detectAdapter(records)?.id, 'qoder', '目录外的旧夹具仍按 Qoder 形状兜底');

    process.env.QODER_CONFIG_DIR = `${base}/.qoder`;
    process.env.QODER_CN_CONFIG_DIR = `${base}/missing-cn`;
    process.env.QODER_PRODUCT_ID = 'qoder';
    assert.equal(adapterForSource(qoderFile)?.id, 'qoder');
    assert.equal(detectAdapter(records, qoderFile)?.id, 'qoder');
    assert.equal(project(qoderFile).runner, 'qoder');
    assert.equal(build(qoderFile, { storeRoot: `${base}/store` }).ledger.runner, 'qoder');

    process.env.QODER_CONFIG_DIR = `${base}/.qoder-cn`;
    process.env.QODER_CN_CONFIG_DIR = `${base}/.qoder-cn`;
    process.env.QODER_PRODUCT_ID = 'qoder-cn';
    assert.equal(adapterForSource(cnFile)?.id, 'qoder-cn', 'Qoder CN 把两个配置变量都指向 .qoder-cn 时仍要认对');
    assert.equal(detectAdapter(records, cnFile)?.id, 'qoder-cn', '.qoder-cn 不能被 .qoder 前缀或同形记录抢走');
    assert.equal(detectAdapter(records, cnFile.replace('/.qoder-cn/', '/.qoder-cn-other/'))?.id, 'qoder', '来源根必须按目录边界匹配');
    assert.equal(project(cnFile).runner, 'qoder-cn');
    assert.equal(build(cnFile, { storeRoot: `${base}/store` }).ledger.runner, 'qoder-cn');

    delete process.env.QODER_PRODUCT_ID;
    assert.equal(adapterForSource(cnFile)?.id, 'qoder-cn', '脱离宿主进程后仍要按标准目录名消歧');
    const listed = listSessions(ADAPTERS.filter((a) => a.id === 'qoder' || a.id === 'qoder-cn'));
    assert.equal(listed.filter((s) => s.file === cnFile).length, 1, '两个适配器根相同时列出了重复会话');
    assert.equal(listed.find((s) => s.file === cnFile)?.runner, 'qoder-cn', '会话清单的 runner 与建账不一致');

    const longCn = make('.qoder-cn', 'qoder-cn-slice-001', JSON.stringify({
      type: 'user', humanInput: { text: 'x'.repeat(SLICE_BYTES + 1024) },
      message: { role: 'user', content: [{ type: 'text', text: 'x'.repeat(SLICE_BYTES + 1024) }] },
    }) + '\n' + raw);
    const windowed = indexWindowed(longCn, { storeRoot: `${base}/store` });
    assert.equal(windowed.action, 'first', '夹具没有进入按片建账路径');
    const ledger = JSON.parse(fs.readFileSync(`${base}/store/qoder-cn-slice-001/ledger.json`, 'utf8'));
    assert.equal(ledger.runner, 'qoder-cn', '按片建账又按同形记录退回 qoder');
  } finally {
    if (oldQoder === undefined) delete process.env.QODER_CONFIG_DIR;
    else process.env.QODER_CONFIG_DIR = oldQoder;
    if (oldCn === undefined) delete process.env.QODER_CN_CONFIG_DIR;
    else process.env.QODER_CN_CONFIG_DIR = oldCn;
    if (oldProduct === undefined) delete process.env.QODER_PRODUCT_ID;
    else process.env.QODER_PRODUCT_ID = oldProduct;
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('第四个 runner：OpenCode 的 SQLite 先投影成 append-only JSONL，再走同一条管线', async (t) => {
  let DatabaseSync;
  try { ({ DatabaseSync } = await import('node:sqlite')); }
  catch { t.skip('这台机器的 Node 没有 node:sqlite（≥22.5 才有）'); return; }
  const { syncOpencodeProjections, resetOpencodeMemo } = await import('../src/opencode.mjs');
  const base = fixture('opencode');
  const dbFile = `${base}/opencode.db`;
  const db = new DatabaseSync(dbFile);
  db.exec(`
    create table session (id text primary key, slug text, title text, directory text, model text, agent text, time_created integer, time_updated integer);
    create table message (id text primary key, session_id text, time_created integer, time_updated integer, data text);
    create table part (id text primary key, message_id text, session_id text, time_created integer, time_updated integer, data text);
  `);
  const SID = 'ses_test0001';
  const ins = (sql, ...args) => db.prepare(sql).run(...args);
  ins('insert into session values (?,?,?,?,?,?,?,?)', SID, 'calm-test', '测试会话', '<workspace>/demo', '{"id":"m1"}', 'build', 1000, 4000);
  ins('insert into message values (?,?,?,?,?)', 'msg_1', SID, 1000, 1000, JSON.stringify({ role: 'user' }));
  ins('insert into message values (?,?,?,?,?)', 'msg_2', SID, 2000, 3000, JSON.stringify({ role: 'assistant', modelID: 'm1' }));
  ins('insert into message values (?,?,?,?,?)', 'msg_3', SID, 3500, 3500, JSON.stringify({ role: 'user' }));
  ins('insert into part values (?,?,?,?,?,?)', 'prt_1', 'msg_1', SID, 1000, 1000, JSON.stringify({ type: 'text', text: '把窗口开大一点' }));
  ins('insert into part values (?,?,?,?,?,?)', 'prt_2', 'msg_2', SID, 2100, 2100, JSON.stringify({ type: 'text', text: '先看命令行参数' }));
  ins('insert into part values (?,?,?,?,?,?)', 'prt_3', 'msg_2', SID, 2200, 2400, JSON.stringify({ type: 'tool', tool: 'bash', callID: 'call_abc', state: { status: 'completed', input: { command: 'node --version' }, output: 'v24.18.0' } }));
  ins('insert into part values (?,?,?,?,?,?)', 'prt_4', 'msg_2', SID, 2500, 2500, JSON.stringify({ type: 'compaction' }));
  ins('insert into part values (?,?,?,?,?,?)', 'prt_5', 'msg_3', SID, 3500, 3500, JSON.stringify({ type: 'text', text: '继续' }));
  db.close();

  resetOpencodeMemo();
  const out = `${base}/proj`;
  const r1 = syncOpencodeProjections({ dbFile, outDir: out, force: true });
  assert.equal(r1.ok, true, `投影失败：${r1.error}`);
  const file = `${out}/${SID}/${SID}.jsonl`;
  assert.ok(fs.existsSync(file), '没写出投影文件');
  const text1 = fs.readFileSync(file, 'utf8');
  const lines = text1.trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines[0].opencode, true, '投影第一行必须带 runner 身份');
  assert.equal(lines[0].cwd, '<workspace>/demo');
  assert.ok(lines.some((l) => l.type === 'assistant' && l.message.content.some((b) => b.type === 'tool_use' && b.id === 'call_abc')), '工具调用没投影出来');
  assert.ok(lines.some((l) => l.type === 'user' && l.message.content.some((b) => b.type === 'tool_result' && b.tool_use_id === 'call_abc')), '工具结果没合成回投影');
  assert.ok(lines.some((l) => l.isCompactSummary), '压缩 part 没成为边界');

  // 不变量：认得出第四种 runner，工具调用与回执按 callID 配上，压缩点切块
  const adapter = detectAdapter(lines.slice(0, 5));
  assert.equal(adapter?.id, 'opencode', `detect 认成了 ${adapter?.id}`);
  fs.mkdirSync(`${base}/store`, { recursive: true });
  const built1 = build(file);
  const dir1 = writeStore(`${base}/store`, built1);
  assert.equal(built1.ledger.runner, 'opencode');
  const v1 = readView(dir1);
  assert.ok(v1.steps.length >= 2, `压缩点没把账本切开：${v1.steps.length}`);
  const toolNode = v1.nodes.find((n) => n.tools && JSON.stringify(n.tools).includes('bash'));
  assert.ok(toolNode, '看不到 bash 调用');
  assert.ok(v1.meta.calls >= 1, '工具调用计数为 0');

  // 追加式增长：新消息进 DB 后重新投影，前缀字节必须一字不差
  const db2 = new DatabaseSync(dbFile);
  db2.prepare('insert into message values (?,?,?,?,?)').run('msg_4', SID, 5000, 5000, JSON.stringify({ role: 'user' }));
  db2.prepare('insert into part values (?,?,?,?,?,?)').run('prt_6', 'msg_4', SID, 5000, 5000, JSON.stringify({ type: 'text', text: '再来一步' }));
  db2.prepare('update session set time_updated=? where id=?').run(5000, SID);
  db2.close();
  resetOpencodeMemo();
  const r2 = syncOpencodeProjections({ dbFile, outDir: out, force: true });
  assert.equal(r2.ok, true, `二次投影失败：${r2.error}`);
  const text2 = fs.readFileSync(file, 'utf8');
  assert.ok(text2.startsWith(text1), '追加投影改了旧行——锚点会整段错位');
  assert.ok(text2.length > text1.length, '新消息没进投影');

  // hub 用的单会话入口：变了写一次，没变一次 IO 都不做
  const { syncOpencodeSession } = await import('../src/opencode.mjs');
  const r3 = syncOpencodeSession(SID, { dbFile, outDir: out });
  assert.equal(r3.ok, true, r3.error);
  assert.equal(r3.written, 1, '首次单会话同步应当写一次');
  const r4 = syncOpencodeSession(SID, { dbFile, outDir: out });
  assert.equal(r4.written, 0, '源没变却重写了投影');

  // OpenCode 的 hook 入口：brief 能出字；没有任务表也要派收尾（首次建表）并带哨兵；内部会话跳过
  process.env.CONVLEDGER_HOOK_STORE = `${base}/store`;
  process.env.CONVLEDGER_OPENCODE_OUT = out;
  process.env.CONVLEDGER_HOOK_LOG = `${base}/hook-log.jsonl`;
  const hooks = await import(`../hooks/opencode.mjs?t=${Date.now()}`);
  const brief = hooks.briefForOpencode({ sid: SID });
  assert.ok(!brief.skip && /账本/.test(brief.text), `brief 没出字：${brief.skip || brief.text}`);
  const close = hooks.closeoutForOpencode({ sid: SID });
  assert.ok(!close.skip, `有新素材与真人消息就该派收尾：${close.skip || '没派'}`);
  assert.match(close.text, /^\[convledger-internal\]/, '派给后台会话的指令必须带哨兵，防自我增殖');
  assert.match(close.text, /localKey/, '项目还没有任务表时要提示先建首批任务');
  assert.match(close.text, /有效素材单元/, 'OpenCode 收尾也要报过滤后的素材单元');
  assert.doesNotMatch(close.text, /条新记录/, 'OpenCode 也不能把原始行数叫成新记录');
  assert.equal(hooks.closeoutForOpencode({ sid: SID }).skip, 'already-prompted', '同一人回合只能派一次');
  const { addInternal } = await import('../src/internal.mjs');
  addInternal(`${base}/store`, SID);
  assert.equal(hooks.closeoutForOpencode({ sid: SID }).skip, 'internal-session', '后台会话本身不能再被派收尾');
  delete process.env.CONVLEDGER_HOOK_STORE;
  delete process.env.CONVLEDGER_OPENCODE_OUT;
  delete process.env.CONVLEDGER_HOOK_LOG;
  fs.rmSync(base, { recursive: true, force: true });
});

// OpenCode 2.x 只认 V2 插件形状：旧命名导出 + experimental.session.compacting 不会被激活（真机探过）。
test('OpenCode 插件按 V2 形状：Plugin.define + session.hook("compaction") + event.subscribe', () => {
  const plugin = fs.readFileSync(new URL('../hooks/opencode-plugin.js', import.meta.url), 'utf8');
  assert.match(plugin, /import \{ Plugin \} from '@opencode\/plugin'/, 'V2 插件要从 @opencode/plugin 拿 Plugin');
  assert.match(plugin, /Plugin\.define\(/, 'V2 插件必须 default export Plugin.define(...)');
  assert.match(plugin, /ctx\.session\.hook\('compaction'/, '压缩边界要挂 session.hook("compaction")');
  assert.match(plugin, /ctx\.event\.subscribe\(/, '一轮结束要订阅事件流');
  assert.match(plugin, /session\.execution\.succeeded/, '服务端的一轮结束信号是 session.execution.succeeded（session.idle 只在 TUI 层）');
  assert.ok(!/types: \['session\.idle'\]/.test(plugin), 'session.idle 到不了服务端插件，别拿它挂收尾');
  assert.match(plugin, /'model-policy', '--json'/, '派活前先确认 ConvLedger 有合格后台模型');
  assert.match(plugin, /skip-no-cheap-model/, '没有低价模型时必须停止派活');
  assert.match(plugin, /spawn\(NODE, \[MAIN, 'closeout'/, '后台必须走 ConvLedger 主 CLI，不能误用只输出提示词的 hook 入口');
  assert.match(plugin, /call\(\['model-policy', '--json'\], MAIN\)/, '策略查询也必须走主 CLI，不能把提示词当 JSON');
  assert.doesNotMatch(plugin, /switchModel|ctx\.session\.prompt|workers\.opencode/, '不许再借宿主 Agent 绕过统一模型策略');
  assert.ok(!/'experimental\.session\.compacting'\s*:/.test(plugin), '旧 hook 名在 2.x 里已不存在，不能再当键注册');
  assert.ok(!/output\.context\.push/.test(plugin), '旧插件的 output.context 形状在 2.x 里拿不到');
  const hook = fs.readFileSync(new URL('../hooks/opencode.mjs', import.meta.url), 'utf8');
  assert.ok(!hook.includes("skip: 'no-tasks'"), '收尾不再用 no-tasks 跳过——没有任务表要先建首批');
  assert.match(hook, /internal-session/, '收尾要能跳过后台会话');
  const inst = fs.readFileSync(new URL('../hooks/install.mjs', import.meta.url), 'utf8');
  assert.match(inst, /__CONVLEDGER_CLI__/, '安装时要渲染插件里的 CLI 绝对路径');
  assert.match(inst, /plugin\/convledger\.js/, '安装时要清掉旧的 V1 单数目录插件');
});

// 宿主档案是单一事实来源：接了谁就必须有谁那页；状态只许三种口径，别写“已适配”。
test('宿主档案 HOSTS.md：每个来源各有一页，状态分层，RULES 指向它', () => {
  const doc = fs.readFileSync(new URL('../HOSTS.md', import.meta.url), 'utf8');
  const heading = { qoder: '## Qoder', 'qoder-cn': '## Qoder CN', 'claude-code': '## Claude Code', workbuddy: '## WorkBuddy', opencode: '## OpenCode', codex: '## Codex' };
  for (const a of ADAPTERS) {
    assert.ok(heading[a.id], `新来源 ${a.id} 还没在 HOSTS.md 建档：先加一节再提交`);
    assert.ok(doc.includes(heading[a.id]), `HOSTS.md 缺「${a.id}」这一页`);
  }
  for (const s of doc.split(/^## /m).slice(1)) {
    if (!/^- \*\*状态\*\*/m.test(s)) continue;
    assert.match(s, /(已验证|部分验证|未实测)/, '每页都必须给状态分层（已验证/部分验证/未实测）');
  }
  assert.ok(!/状态\*\*：\s*已适配/.test(doc), '状态不许笼统写「已适配」');
  const rules = fs.readFileSync(new URL('../../RULES.md', import.meta.url), 'utf8');
  assert.match(rules, /tool\/HOSTS\.md/, 'RULES 第 7 条要指向 HOSTS.md，否则没人会回来更新');
});

test('hook 认第三个 runner：transcript_path 只在已知根目录下才算数，注册形状按宿主方言', () => {
  const base = fixture('wb-hook');
  fs.rmSync(base, { recursive: true, force: true });
  const SID = 'wb-hook-0001';
  const real = `${base}/projects/real/${SID}.jsonl`;
  const decoy = `${base}/projects/aaa/${SID}.jsonl`;
  const outside = `${base}/evil.jsonl`;
  const ts = (n) => 1760000000000 + n * 1000;
  const msg = (n, role, t) => JSON.stringify({ id: `${n}`, timestamp: ts(n), cwd: 'D:/fixture/proj', type: 'message', role, content: [{ type: role === 'assistant' ? 'output_text' : 'input_text', text: t }] });
  for (const [file, ask, answer] of [
    [real, '<user_query>真的那一份：第三个 runner 建账</user_query>', '真的那一份：已经建好了'],
    [decoy, '<user_query>DECOY 另一段会话说的话</user_query>', 'DECOY 回答'],
    [outside, '<user_query>EVIL 根目录外的文件</user_query>', 'EVIL 回答'],
  ]) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, [JSON.stringify({ type: 'session-meta', timestamp: ts(1) }), msg(2, 'user', ask), msg(3, 'assistant', answer)].join('\n') + '\n');
  }
  const repo = tools.replace(/\/tool$/, '');
  const env = { ...process.env, WORKBUDDY_CONFIG_DIR: base, QODER_CONFIG_DIR: `${base}/noqoder`,
    CONVLEDGER_HOOK_STORE: `${base}/store`, CONVLEDGER_HOOK_LOG: `${base}/log.jsonl` };
  const hook = (input, moreEnv = {}) => spawnSync(process.execPath, ['hooks/ledger-brief.mjs'], {
    cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...env, ...moreEnv },
    input: JSON.stringify({ hook_event_name: 'SessionStart', session_id: SID, cwd: repo, ...input }),
  });

  // transcript_path 优先：同 sid 的诱饵在 aaa/ 下（readdir 会更先撞见），注进去的必须是 real 那份
  const a = hook({ transcript_path: real });
  assert.equal(a.status, 0, `hook 退出 ${a.status}：${a.stderr}`);
  const ctxA = JSON.parse(a.stdout).hookSpecificOutput.additionalContext;
  assert.match(ctxA, /真的那一份/, 'transcript_path 没被优先采用——注进来的是扫目录先撞见的那份');
  assert.doesNotMatch(ctxA, /DECOY/, '诱饵会话混进了注入');
  const led = JSON.parse(fs.readFileSync(`${base}/store/${SID}/ledger.json`, 'utf8'));
  assert.equal(led.runner, 'workbuddy', `hook 建的账本 runner 不对：${led.runner}`);

  // 零前台是默认档位：本用例测的是派活机制，先显式打开前台。
  fs.writeFileSync(`${base}/store/prefs.json`, JSON.stringify({ schema: 'convledger-prefs/1', foreground: 'on' }, null, 1));
  // 不再给 WorkBuddy 写死「压缩时」：默认跟机器级走，Stop 应该拦。
  const stopDefault = hook({ hook_event_name: 'Stop', transcript_path: real, stop_hook_active: false });
  assert.equal(stopDefault.status, 0, `WorkBuddy Stop 退出 ${stopDefault.status}：${stopDefault.stderr}`);
  // 零前台（默认）：同一条 Stop 不再派给当前对话。
  fs.rmSync(`${base}/store/prefs.json`, { force: true });
  fs.rmSync(`${base}/store/${SID}/closeout-prompt.json`, { force: true });
  const stopZero = hook({ hook_event_name: 'Stop', transcript_path: real, stop_hook_active: false });
  assert.equal(String(stopZero.stdout || '').trim(), '', '零前台默认下 Stop 不该再派收尾');
  // 本用例后面还按派活机制测，恢复前台档位。
  fs.writeFileSync(`${base}/store/prefs.json`, JSON.stringify({ schema: 'convledger-prefs/1', foreground: 'on' }, null, 1));
  const sdd = JSON.parse(stopDefault.stdout);
  assert.equal(sdd.decision, 'block', 'WorkBuddy 不再有内置压缩时，默认应跟机器级走');
  assert.match(sdd.reason, /还没有任务表/, '首次收尾要提示建表');

  // 用户自己把 WorkBuddy 的收尾设成「压缩时」，Stop 才安静；这是设置页按 Agent 写入的同一形状。
  fs.writeFileSync(`${env.CONVLEDGER_HOOK_STORE}/prefs.json`,
    JSON.stringify({ schema: 'convledger-prefs/1', foreground: 'on', hosts: { workbuddy: { summaryCadence: 'each', closeoutCadence: 'compact' } } }, null, 1));
  const stopCompact = hook({ hook_event_name: 'Stop', transcript_path: real, stop_hook_active: false });
  assert.equal(stopCompact.status, 0, `WorkBuddy Stop 退出 ${stopCompact.status}：${stopCompact.stderr}`);
  assert.equal(String(stopCompact.stdout).trim(), '', '显式设成压缩时后，Stop 不该再派收尾');

  // 再改回每轮：认得出人类消息、首次要建表。
  fs.writeFileSync(`${env.CONVLEDGER_HOOK_STORE}/prefs.json`,
    JSON.stringify({ schema: 'convledger-prefs/1', foreground: 'on', hosts: { workbuddy: { summaryCadence: 'each', closeoutCadence: 'each' } } }, null, 1));
  fs.rmSync(`${env.CONVLEDGER_HOOK_STORE}/${SID}/closeout-prompt.json`, { force: true });
  const stop = hook({ hook_event_name: 'Stop', transcript_path: real, stop_hook_active: false });
  assert.equal(stop.status, 0, `WorkBuddy Stop 退出 ${stop.status}：${stop.stderr}`);
  const sd = JSON.parse(stop.stdout);
  assert.equal(sd.decision, 'block', 'WorkBuddy 的收尾提示被误判成没人说话');
  assert.match(sd.reason, /还没有任务表/, 'WorkBuddy 侧首次收尾也要提示建表');

  // 没有 transcript_path 时扫 WorkBuddy 的根目录（Qoder 那边的根是空的）
  const b = hook({}, { CONVLEDGER_HOOK_STORE: `${base}/store2` });
  assert.equal(b.status, 0, `扫描兜底退出 ${b.status}：${b.stderr}`);
  assert.match(JSON.parse(b.stdout).hookSpecificOutput.additionalContext, /DECOY/, '没去扫 ~/.workbuddy/projects，第三个 runner 的源找不到');

  // 根目录外的路径不认：一句宿主的坏字段不能让我们去读任意文件
  const c = hook({ transcript_path: outside }, { CONVLEDGER_HOOK_STORE: `${base}/store3` });
  assert.equal(c.status, 0);
  const ctxC = JSON.parse(c.stdout).hookSpecificOutput.additionalContext;
  assert.doesNotMatch(ctxC, /EVIL/, '根目录外的 transcript_path 被当成了源');
  assert.match(ctxC, /DECOY/, '拒绝野路径之后没回落到扫描');

  // 注册形状：WorkBuddy 只吃 shell 串（没有 args 字段），别人的 hook 一个键都不许动
  fs.writeFileSync(`${base}/settings.json`, JSON.stringify({
    claw: { keep: true },
    hooks: { Stop: [{ matcher: '', hooks: [{ type: 'command', command: "bash '/c/x/hook.sh'" }] }] },
  }, null, 2));
  const runInstall = (args) => spawnSync(process.execPath, ['hooks/install.mjs', ...args], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env });
  const inst = runInstall(['--client', 'workbuddy']);
  assert.equal(inst.status, 0, `装 WorkBuddy hook 失败：${inst.stdout}${inst.stderr}`);
  const reg = JSON.parse(fs.readFileSync(`${base}/settings.json`, 'utf8'));
  const h = reg.hooks.SessionStart[0].hooks[0];
  assert.equal(reg.hooks.SessionStart[0].matcher, '', 'WorkBuddy 的条目不写 matcher，重装/重启后会被它丢掉');
  assert.equal(h.type, 'command');
  assert.equal(h.args, undefined, 'WorkBuddy 侧不许带 args——它的 handler 形状里没有这个字段');
  assert.equal(typeof h.command, 'string');
  assert.ok(h.command.includes('ledger-brief.mjs'), `shell 串里没有本仓脚本：${h.command}`);
  assert.match(h.command, /--origin host/, '注册的命令行没带溯源标记');
  // WorkBuddy 用 bash -c 跑 command 字符串：反斜杠会被吃掉（exit 127，hook 静默不跑）。
  // 路径必须正斜杠 + 始终加引号；POSIX 上同样成立，不拿 Windows 专属串去要求它。
  assert.match(h.command, /^"[^"]+"\s+"[^"]+"\s+--origin host$/, `路径没加引号：${h.command}`);
  assert.ok(!h.command.includes('\\'), `命令里还有反斜杠，bash 会吃掉整段路径：${h.command}`);
  assert.ok(h.command.startsWith(`"${process.execPath.replace(/\\/g, '/')}" `), 'node 路径没规范化成 bash 安全形式');
  assert.deepEqual(reg.claw, { keep: true }, '别的顶层键被改了');
  assert.equal(reg.hooks.Stop[0].hooks[0].command, "bash '/c/x/hook.sh'", '别人的 hook 被删了或改了');

  const rm = runInstall(['--client', 'workbuddy', '--remove']);
  assert.equal(rm.status, 0, `卸载失败：${rm.stdout}${rm.stderr}`);
  const after = JSON.parse(fs.readFileSync(`${base}/settings.json`, 'utf8'));
  assert.deepEqual(Object.keys(after.hooks), ['Stop'], `卸载没摘干净（或误删了别人的）：${Object.keys(after.hooks)}`);
  assert.equal(after.hooks.Stop[0].hooks[0].command, "bash '/c/x/hook.sh'");
  assert.deepEqual(after.claw, { keep: true });
  fs.rmSync(base, { recursive: true, force: true });
});

test('Qoder / Qoder CN hook 安装器使用 PATH Node，不保存宿主临时运行时', () => {
  const base = fixture('qoder-family-install');
  const dirs = { qoder: `${base}/qoder`, 'qoder-cn': `${base}/qoder-cn` };
  const stale = path.join(base, 'vanished-host-runtime', 'node.exe');
  const env = {
    ...process.env,
    QODER_CONFIG_DIR: dirs.qoder,
    QODER_CN_CONFIG_DIR: dirs['qoder-cn'],
    QODER_NODE_RUNTIME: stale,
  };
  for (const [client, dir] of Object.entries(dirs)) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({
      keep: { client },
      hooks: { Stop: [{ hooks: [{ type: 'command', command: stale, args: [`${tools}/hooks/ledger-brief.mjs`, '--origin', 'host'] }] }] },
    }));
    const installed = spawnSync(process.execPath, ['hooks/install.mjs', '--client', client], { cwd: tools, encoding: 'utf8', env });
    assert.equal(installed.status, 0, `${client} 安装失败：${installed.stdout}${installed.stderr}`);
    const settings = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8'));
    assert.deepEqual(settings.keep, { client }, `${client} 的其它配置被改了`);
    for (const event of ['SessionStart', 'PreCompact', 'PostCompact', 'Stop', 'PreToolUse', 'PostToolUse']) {
      const mine = (settings.hooks[event] || []).flatMap((d) => d.hooks || [])
        .filter((h) => h.name?.startsWith('convledger-'));
      assert.equal(mine.length, 1, `${client} 的 ${event} 没有且只有一条 convledger hook`);
      assert.equal(mine[0].command, 'node', `${client} 把会消失的宿主 Node 路径写进了 hook`);
      assert.equal(mine[0].args[0], `${tools}/hooks/ledger-brief.mjs`);
      assert.deepEqual(mine[0].args.slice(1), ['--origin', 'host']);
    }
    const backup = JSON.parse(fs.readFileSync(path.join(dir, 'settings.json.bak-convledger'), 'utf8'));
    assert.equal(backup.hooks.Stop[0].hooks[0].command, stale, '重注册前没有备份旧配置');
    assert.equal(spawnSync('node', ['--version'], { encoding: 'utf8' }).status, 0, '当前 PATH 没有可用 Node');
  }
  fs.rmSync(base, { recursive: true, force: true });
});

test('Claude Code 与 Codex 的 hook 注册：文件位置、事件形状、别人的条目与卸载', () => {
  const base = fixture('hooks-more');
  fs.rmSync(base, { recursive: true, force: true });
  fs.mkdirSync(`${base}/claude`, { recursive: true });
  fs.mkdirSync(`${base}/codex`, { recursive: true });
  const env = { ...process.env, CLAUDE_CONFIG_DIR: `${base}/claude`, CODEX_HOME: `${base}/codex` };
  // 别人的条目先放着：注册只许追加，卸载只许摘自己的
  fs.writeFileSync(`${base}/claude/settings.json`, JSON.stringify({
    other: 1,
    hooks: { Stop: [{ hooks: [{ type: 'command', command: "bash '/c/x/hook.sh'" }] }] },
  }, null, 2));
  fs.writeFileSync(`${base}/codex/hooks.json`, JSON.stringify({
    description: 'mine',
    hooks: { Stop: [{ matcher: 'x', hooks: [{ type: 'command', command: 'echo keep' }] }] },
  }, null, 2));
  const run = (args) => spawnSync(process.execPath, ['hooks/install.mjs', ...args], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env });

  // setup 的宿主表要认 Claude Code 的 hooks，否则一键安装不会装它
  const crow = hostRows({ home: `${base}/home`, env: { ...env, QODER_CONFIG_DIR: `${base}/noq`, WORKBUDDY_CONFIG_DIR: `${base}/nowb`, OPENCODE_CONFIG_DIR: `${base}/nooc` }, sqlite: true, sessions: [] })
    .find((r) => r.id === 'claude-code');
  assert.equal(crow.canHook, true, 'setup 不认 Claude Code 的 hook：一键安装不会装它');

  const a = run(['--client', 'claude-code']);
  assert.equal(a.status, 0, `装 Claude Code hook 失败：${a.stdout}${a.stderr}`);
  const cl = JSON.parse(fs.readFileSync(`${base}/claude/settings.json`, 'utf8'));
  for (const ev of ['SessionStart', 'PreCompact', 'PostCompact', 'Stop']) {
    const hs = (cl.hooks[ev] || []).flatMap((d) => d.hooks || []);
    assert.ok(hs.some((h) => h.type === 'command' && /ledger-brief\.mjs/.test(h.command) && /--origin host/.test(h.command)),
      `Claude Code 的 ${ev} 没注册成 shell 串`);
  }
  assert.equal(cl.other, 1, 'Claude Code 里别的顶层键被改了');
  assert.equal(cl.hooks.Stop[0].hooks[0].command, "bash '/c/x/hook.sh'", 'Claude Code 里别人的 hook 被动了');

  const c = run(['--client', 'codex']);
  assert.equal(c.status, 0, `装 Codex hook 失败：${c.stdout}${c.stderr}`);
  const cx = JSON.parse(fs.readFileSync(`${base}/codex/hooks.json`, 'utf8'));
  // Codex 只公开 SessionStart / Stop；写 PreCompact/PostCompact 不会触发，还会让人误以为压缩边界有注入
  for (const ev of ['SessionStart', 'Stop']) {
    const mine = (cx.hooks[ev] || []).flatMap((d) => d.hooks || [])
      .filter((h) => h.type === 'command' && /ledger-brief\.mjs/.test(h.command) && /ledger-brief\.mjs/.test(h.commandWindows));
    assert.equal(mine.length, 1, `Codex 的 ${ev} 没装或装重`);
  }
  assert.ok(!cx.hooks.PreCompact && !cx.hooks.PostCompact, 'Codex 没有压缩事件，别注册');
  assert.equal(cx.description, 'mine', 'Codex 文件里别的顶层键被改了');
  assert.ok((cx.hooks.Stop || []).some((d) => (d.hooks || []).some((h) => h.command === 'echo keep')), 'Codex 里别人的 hook 被动了');

  const ra = run(['--client', 'claude-code', '--remove']);
  assert.equal(ra.status, 0, ra.stderr);
  const cl2 = JSON.parse(fs.readFileSync(`${base}/claude/settings.json`, 'utf8'));
  assert.deepEqual(Object.keys(cl2.hooks), ['Stop'], `Claude Code 卸载没摘干净：${Object.keys(cl2.hooks)}`);
  assert.equal(cl2.hooks.Stop[0].hooks[0].command, "bash '/c/x/hook.sh'");
  const rc = run(['--client', 'codex', '--remove']);
  assert.equal(rc.status, 0, rc.stderr);
  const cx2 = JSON.parse(fs.readFileSync(`${base}/codex/hooks.json`, 'utf8'));
  assert.deepEqual(Object.keys(cx2.hooks), ['Stop'], `Codex 卸载没摘干净：${Object.keys(cx2.hooks)}`);
  assert.ok((cx2.hooks.Stop || []).some((d) => (d.hooks || []).some((h) => h.command === 'echo keep')));
  fs.rmSync(base, { recursive: true, force: true });
});

test('会话库只列已建账的会话：按 runner 分组，绿点看源日志 mtime，标题四级回落', () => {
  const base = fixture('lib');
  fs.rmSync(base, { recursive: true, force: true });
  const root = `${base}/store`, src = `${base}/src`;
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(src, { recursive: true });
  const now = Date.now();
  const writeLedger = (id, extra) => {
    fs.mkdirSync(`${root}/${id}`, { recursive: true });
    fs.writeFileSync(`${root}/${id}/ledger.json`, JSON.stringify({
      sessionId: id, runner: 'qoder', cwd: 'D:/demo/omega', sourceFile: null,
      sourceBytes: 100, builtAt: new Date(now).toISOString(), segments: [{ id: 'S01' }], ...extra,
    }));
  };
  // A：qoder，源刚写过（绿点），标题取模型任务题名
  const A = 'aaaaaaaa-0000-0000-0000-00000000000a';
  fs.writeFileSync(`${src}/a.jsonl`, '{"a":1}\n');
  writeLedger(A, { sourceFile: `${src}/a.jsonl` });
  fs.writeFileSync(`${root}/${A}/summaries.json`, JSON.stringify({ tasks: { B01: { title: '最小夹具任务' } } }));
  // B：claude-code，源 40 分钟没动（灰点），没有综述 → 标题回落到 index.md 的一句话
  const B = 'bbbbbbbb-0000-0000-0000-00000000000b';
  fs.writeFileSync(`${src}/b.jsonl`, '{"b":1}\n');
  const old = new Date(now - 40 * 60000);
  fs.utimesSync(`${src}/b.jsonl`, old, old);
  writeLedger(B, { runner: 'claude-code', sourceFile: `${src}/b.jsonl`, cwd: 'D:/demo/beta' });
  fs.writeFileSync(`${root}/${B}/index.md`, '| 段 | 锚点 | 定性 | 回合 | 工具 | 一句话 | 卡 |\n|---|---|---|---|---|---|---|\n| S01 | L1-2 | main | 1 | 1 | 索引里的一句话 | c |\n');
  // C：workbuddy，源被清了、归档还在（灰点，但 idleMin 要能说出来）
  const C = 'cccccccc-0000-0000-0000-00000000000c';
  writeLedger(C, { runner: 'workbuddy', sourceFile: `${src}/gone.jsonl` });
  fs.writeFileSync(`${root}/${C}/source.jsonl`, '{"c":1}\n');
  const five = new Date(now - 5 * 60000);
  fs.utimesSync(`${root}/${C}/source.jsonl`, five, five);
  // D：坏账本（JSON 都读不出来）→ 只记 skipped，不把整份清单拖垮
  fs.mkdirSync(`${root}/broken`);
  fs.writeFileSync(`${root}/broken/ledger.json`, '{oops');
  // E：没建账的目录——用户说的是「已经导入的」，它不该出现在清单里
  fs.mkdirSync(`${root}/not-indexed-yet`);

  const lib = libraryOf(root, { current: A, now });
  assert.equal(lib.counts.sessions, 3);
  assert.equal(lib.counts.live, 1);
  assert.equal(lib.counts.skipped, 1, '坏账本必须单独计数，不能混进会话数');
  assert.deepEqual(lib.groups.map((g) => g.runner), ['qoder', 'claude-code', 'workbuddy']);
  assert.deepEqual(lib.groups.map((g) => g.label), ['Qoder', 'Claude Code', 'WorkBuddy']);
  const [qa, cb, wb] = lib.groups.map((g) => g.sessions[0]);
  assert.equal(qa.id, A);
  assert.equal(qa.live, true);
  assert.equal(qa.current, true);
  assert.equal(qa.title, '最小夹具任务');
  assert.equal(qa.titleFrom, 'tasks');
  assert.equal(qa.workspace, 'omega', '每条会话要能给出工作区目录名');
  assert.equal(cb.live, false, `源 ${40} 分钟没动还亮绿点`);
  assert.ok(cb.idleMin >= 39 && cb.idleMin <= 41, `idleMin=${cb.idleMin}`);
  assert.equal(cb.title, '索引里的一句话');
  assert.equal(cb.titleFrom, 'index');
  assert.equal(wb.sourceMissing, true);
  assert.equal(wb.live, false, '源都没了不能算在写');
  assert.ok(wb.idleMin >= 4 && wb.idleMin <= 6, `源丢了要回落归档时间，idleMin=${wb.idleMin}`);
  assert.equal(wb.title, 'demo/omega');
  assert.equal(wb.titleFrom, 'cwd');
  assert.equal(lib.liveMin, LIVE_MIN);
  assert.equal(findSession(root, 'aaaaaaaa'), A, '--session 的前缀语义必须和账本一致');
  assert.equal(findSession(root, 'cccccccc-0000-0000-0000-00000000000c'), C, '全等优先');
  assert.equal(findSession(root, 'zzzz'), null);
  assert.equal(findSession(root, ''), null, '空前缀不能匹配到任意一段');
  fs.rmSync(base, { recursive: true, force: true });
});

// 桌面端左侧的会话名是宿主给的，账本里没有；会话库要跟它一致，读不到才用派生标题。
test('会话库标题优先读桌面端标题，读不到才回落账本', async (t) => {
  let DatabaseSync;
  try { ({ DatabaseSync } = await import('node:sqlite')); }
  catch { t.skip('这台机器的 Node 没有 node:sqlite（≥22.5 才有）'); return; }
  const base = fixture('host-title');
  const root = `${base}/store`;
  const A = 'dddddddd-0000-0000-0000-00000000000a';
  const B = 'dddddddd-0000-0000-0000-00000000000b';
  const writeLedger = (id) => {
    fs.mkdirSync(`${root}/${id}`, { recursive: true });
    fs.writeFileSync(`${root}/${id}/ledger.json`, JSON.stringify({
      sessionId: id, runner: 'qoder', cwd: 'D:/demo/omega', sourceFile: null,
      sourceBytes: 100, builtAt: new Date().toISOString(), segments: [{ id: 'S01' }],
    }));
    fs.writeFileSync(`${root}/${id}/summaries.json`, JSON.stringify({ tasks: { B01: { title: '账本派生标题' } } }));
  };
  writeLedger(A);
  writeLedger(B);
  const dbFile = `${base}/main.sqlite`;
  const db = new DatabaseSync(dbFile);
  db.exec('create table chat_sessions (session_id text primary key, title text)');
  db.prepare('insert into chat_sessions (session_id, title) values (?, ?)').run(A, '桌面端标题');
  db.close();
  const W = 'dddddddd-0000-0000-0000-00000000000c';
  const writeWb = (id, sourceFile) => {
    fs.mkdirSync(`${root}/${id}`, { recursive: true });
    fs.writeFileSync(`${root}/${id}/ledger.json`, JSON.stringify({
      sessionId: id, runner: 'workbuddy', cwd: 'D:/demo/omega', sourceFile,
      sourceBytes: 100, builtAt: new Date().toISOString(), segments: [{ id: 'S01' }],
    }));
    fs.writeFileSync(`${root}/${id}/summaries.json`, JSON.stringify({ tasks: { B01: { title: '账本派生标题' } } }));
  };
  const wbSource = `${base}/workbuddy.jsonl`;
  fs.writeFileSync(wbSource, JSON.stringify({ type: 'ai-title', aiTitle: 'WorkBuddy 源日志标题', sessionId: W }) + '\n');
  writeWb(W, wbSource);
  const W2 = 'dddddddd-0000-0000-0000-00000000000e';
  const wbSource2 = `${base}/workbuddy2.jsonl`;
  fs.writeFileSync(wbSource2, JSON.stringify({ type: 'user', text: '第一条消息' }) + '\n');
  writeWb(W2, wbSource2);
  const W3 = 'dddddddd-0000-0000-0000-00000000000f';
  writeWb(W3, wbSource2);
  const O = 'dddddddd-0000-0000-0000-00000000000d';
  fs.mkdirSync(`${root}/${O}`, { recursive: true });
  fs.writeFileSync(`${root}/${O}/ledger.json`, JSON.stringify({
    sessionId: O, runner: 'opencode', cwd: 'D:/demo/omega', sourceFile: null,
    sourceBytes: 100, builtAt: new Date().toISOString(), segments: [{ id: 'S01' }],
  }));
  fs.writeFileSync(`${root}/${O}/summaries.json`, JSON.stringify({ tasks: { B01: { title: '账本派生标题' } } }));
  const ocDb = `${base}/opencode.db`;
  const odb = new DatabaseSync(ocDb);
  odb.exec('create table session (id text primary key, title text)');
  odb.prepare('insert into session (id, title) values (?, ?)').run(O, 'OpenCode 官方标题');
  odb.close();
  const wbDb = `${base}/workbuddy.db`;
  const wdb = new DatabaseSync(wbDb);
  wdb.exec('create table sessions (id text primary key, title text, custom_title text)');
  const putWb = wdb.prepare('insert into sessions (id, title, custom_title) values (?, ?, ?)');
  putWb.run(W, 'WorkBuddy 主库标题', null);
  putWb.run(W2, '整段提示词标题', null);
  putWb.run(W3, '自动标题', '我改过的名字');
  wdb.close();
  process.env.CONVLEDGER_QODER_DB = dbFile;
  process.env.CONVLEDGER_OPENCODE_DB = ocDb;
  process.env.CONVLEDGER_WORKBUDDY_DB = wbDb;
  try {
    const mapSrc = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
    assert.match(mapSrc, /sweepNewSessions/, 'hub 要能自己发现还没建账的新会话');
    assert.match(mapSrc, /refresh\.sweep\(/, '主线程只派 sweep 给后台 worker，不在主线程建账');
    assert.doesNotMatch(mapSrc, /listSessions\(\)/, '主线程不再扫源建账——那是多 agent＋长对话卡死机器的病根');
    const workerSrc = fs.readFileSync(new URL('../src/refresh-worker.mjs', import.meta.url), 'utf8');
    assert.match(workerSrc, /listSessions\(\)/, '自动建账的候选只能来自源扫描，不是乱猜目录');
    assert.match(workerSrc, /function sweepJob/, 'sweep 在 worker 上跑，主线程永远空闲');

    const lib = libraryOf(root, { now: Date.now() });
    const byId = Object.fromEntries(lib.groups.flatMap((g) => g.sessions).map((s) => [s.id, s]));
    assert.equal(byId[A].title, '桌面端标题', '有宿主标题时必须跟工作区左侧一致');
    assert.equal(byId[A].titleFrom, 'host');
    assert.equal(byId[B].title, '账本派生标题', '宿主没有这段会话时应回落账本');
    assert.equal(byId[B].titleFrom, 'tasks');
    assert.equal(byId[W].title, 'WorkBuddy 主库标题', 'WorkBuddy 要以主库标题为准，跟桌面端左侧一致');
    assert.equal(byId[W].titleFrom, 'host');
    assert.equal(byId[W2].title, '整段提示词标题', '源日志没有 ai-title 时也要从主库拿到标题');
    assert.equal(byId[W3].title, '我改过的名字', '用户改过名时 custom_title 优先');
    assert.equal(byId[O].title, 'OpenCode 官方标题', 'OpenCode 要优先用 session.title');
    assert.equal(byId[O].titleFrom, 'host');
  } finally {
    delete process.env.CONVLEDGER_QODER_DB;
    delete process.env.CONVLEDGER_OPENCODE_DB;
    delete process.env.CONVLEDGER_WORKBUDDY_DB;
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('/sessions.json 是只读清单；/open 与前缀地址都只跳规范地址，不起子进程', async () => {
  const base = fixture('open');
  fs.rmSync(base, { recursive: true, force: true });
  const root = `${base}/store`;
  fs.mkdirSync(root, { recursive: true });
  const now = new Date().toISOString();
  fs.writeFileSync(`${base}/main.jsonl`, '{"m":1}\n{"m":2}\n');
  fs.writeFileSync(`${base}/other.jsonl`, '{"o":1}\n');
  const A = '11111111-1111-1111-1111-111111111111';
  const B = '22222222-2222-2222-2222-222222222222';
  for (const [id, runner, cwd, file] of [[A, 'qoder', 'D:/demo/main', `${base}/main.jsonl`], [B, 'workbuddy', 'D:/demo/other', `${base}/other.jsonl`]]) {
    fs.mkdirSync(`${root}/${id}`, { recursive: true });
    fs.writeFileSync(`${root}/${id}/ledger.json`, JSON.stringify({
      sessionId: id, runner, cwd, sourceFile: file, sourceBytes: 8, builtAt: now, segments: [{ id: 'S01' }, { id: 'S02' }],
    }));
  }
  fs.mkdirSync(`${root}/broken`);
  fs.writeFileSync(`${root}/broken/ledger.json`, '{oops');

  const req = (port, path, method = 'GET') => new Promise((res, rej) => {
    const r = http.request({ host: '127.0.0.1', port, path, method, headers: h ? { 'x-hub-key': h.token } : undefined }, (x) => {
      let b = ''; x.on('data', (d) => { b += d; }); x.on('end', () => res({ status: x.statusCode, body: b, headers: x.headers }));
    });
    r.on('error', rej); r.end();
  });
  const h = await serveMap({ root, port: 8794, rebuildSec: 0 });
  try {
    // /sessions.json 会先回缓存、后台 worker 再补算；机器忙时首包可能还是空快照。
    // 断言不变，等它到 2 本（≤3s），别把时序当成功能坏。
    let list = null;
    for (let i = 0; i < 20; i++) {
      list = JSON.parse((await req(8794, '/sessions.json')).body);
      if (list?.counts?.sessions === 2) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.equal(list.current, null, '根下的清单不属于任何会话');
    assert.equal(list.counts.sessions, 2);
    assert.equal(list.counts.skipped, 1);
    assert.ok(list.groups.some((g) => g.runner === 'qoder' && g.sessions.some((s) => s.id === A)));
    assert.ok(list.groups.some((g) => g.runner === 'workbuddy' && g.sessions.some((s) => s.id === B)));
    assert.equal((await req(8794, '/sessions.json', 'POST')).status, 405, '清单是只读的');
    const selfList = JSON.parse((await req(8794, `/s/${A}/sessions.json`)).body);
    assert.equal(selfList.current, A, '画布里的清单要认出「本页」');

    const self = await req(8794, `/open?session=${A}`);
    assert.equal(self.status, 302);
    assert.equal(self.headers.location, `/s/${A}/`);
    assert.equal((await req(8794, '/open?session=zzzz')).status, 404);
    assert.equal((await req(8794, '/open', 'POST')).status, 405);

    const other = await req(8794, '/open?session=22222222');
    assert.equal(other.status, 302, other.body);
    assert.equal(other.headers.location, `/s/${B}/`, '前缀也只跳地址，不另起端口');

    // 前缀与缺尾斜杠都跳到规范地址：页面里的相对路径才站得住
    const pref = await req(8794, '/s/11111111');
    assert.equal(pref.status, 302);
    assert.equal(pref.headers.location, `/s/${A}/`);
    const noSlash = await req(8794, `/s/${A}`);
    assert.equal(noSlash.status, 302);
    assert.equal(noSlash.headers.location, `/s/${A}/`);
    assert.equal((await req(8794, '/s/zzzz')).status, 404);

    // hub 不再按会话起子进程：8795 上必须没人应答
    let refused = false;
    try { await req(8795, '/health'); } catch { refused = true; }
    assert.equal(refused, true, 'hub 模式下不该再出现按会话开的子画布端口');
  } finally { h.stop(); }
  fs.rmSync(base, { recursive: true, force: true });
});

// 项目层：归组只认 cwd 整串相等。大小写和尾斜杠是同一段路径的不同拼写（normCwd 合并），
// 但父子目录是两个项目——前缀推断会把 /home/user/proj 下所有子项目吞成一个「大项目」。
test('项目层：cwd 整串相等才同组，无 cwd 只进未归组，键跨运行稳定', () => {
  const base = fixture('projects');
  fs.rmSync(base, { recursive: true, force: true });
  const root = `${base}/store`;
  const mk = (id, cwd) => {
    fs.mkdirSync(`${root}/${id}`, { recursive: true });
    fs.writeFileSync(`${root}/${id}/ledger.json`, JSON.stringify({
      sessionId: id, runner: 'qoder', cwd,
      builtAt: '2026-10-01T00:00:00.000Z',
      segments: [{ id: 'S01', tsFrom: '2026-09-30T10:00:00.000Z', tsTo: '2026-09-30T11:00:00.000Z' }],
    }));
  };
  mk('projcase00000001', 'D:\\x');
  mk('projcase00000002', 'd:/x/');
  mk('projcase00000003', 'D:\\x\\sub');
  mk('projcase00000004', null);

  const at = Date.parse('2026-10-02T00:00:00.000Z');
  const a = projectsOf(root, { now: at, withSteps: false });
  assert.equal(a.counts.ledgers, 4);
  assert.equal(a.counts.projects, 2, 'D:/x 与 d:/x/ 该合成一个项目，D:/x/sub 是另一个');
  assert.equal(a.counts.sessions, 3);
  assert.equal(a.counts.ungrouped, 1, '没有 cwd 的账只能进未归组');
  assert.equal(a.ungrouped[0].id, 'projcase00000004');
  assert.equal(a.counts.sessions + a.counts.ungrouped, a.counts.ledgers, '每本账必须恰好落一处');

  const top = a.projects.find((p) => normCwd(p.root) === 'd:/x');
  assert.ok(top, 'D:/x 那一组不见了');
  assert.equal(top.counts.sessions, 2);
  assert.equal(top.key, projectKey('d:/x'));
  assert.equal(projectKey('D:/X/'), projectKey('d:/x'), '键只由 normCwd 决定：大小写/尾斜杠不该换键');
  assert.equal(projectKey('d:/x'), `p-${sha('d:/x')}`, '键的形状是 p- + sha12(normCwd)');
  const sub = a.projects.find((p) => normCwd(p.root) === 'd:/x/sub');
  assert.ok(sub && sub.counts.sessions === 1, '单会话项目也要列出来');
  assert.notEqual(sub.key, top.key, '子目录不是父项目的成员');
  assert.equal(top.name, 'x');

  const seen = [...a.projects.flatMap((p) => p.members.map((m) => m.id)), ...a.ungrouped.map((m) => m.id)];
  assert.equal(new Set(seen).size, 4, '同一本账出现在了多个项目里');

  const b = projectsOf(root, { now: at, withSteps: false });
  assert.deepEqual(b.projects.map((p) => p.key), a.projects.map((p) => p.key), '项目键跨两次运行必须稳定');
  fs.rmSync(base, { recursive: true, force: true });
});

// 计数口径只有一套：有 ledger.json 的目录数 = 各项目会话合计 + 未归组。
// 不拿 library 的 skipped 口径另算一遍，否则两处各算一套，总有一个是假的。
test('项目层与 store 对齐：会话合计＋未归组＝账本目录数，归组结果可逐本对回', () => {
  const root = `${tools}/out/store`;
  const dirs = fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, 'ledger.json')));
  const r = spawnSync(process.execPath, ['src/cli.mjs', 'projects', '--json', '--store', root], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  assert.equal(j.schema, 'convledger-projects/1');
  assert.equal(j.counts.ledgers, dirs.length);
  assert.equal(j.counts.sessions + j.counts.ungrouped, dirs.length, '项目会话合计 + 未归组 必须等于账本总数');
  const ids = [...j.projects.flatMap((p) => p.members.map((m) => m.id)), ...j.ungrouped.map((m) => m.id)];
  assert.equal(new Set(ids).size, ids.length, '有账本被归进了两个项目');
  assert.deepEqual([...ids].sort(), [...dirs].sort(), '归组结果与原目录对不上');
  for (const p of j.projects) {
    assert.equal(p.counts.sessions, p.members.length);
    assert.equal(p.key, projectKey(normCwd(p.root)), '键必须由 normCwd(root) 算出');
    assert.equal(p.counts.segments, p.members.reduce((a, m) => a + m.segments, 0));
  }
  const groupedLive = libraryOf(root).groups.flatMap((g) => g.sessions)
    .filter((s) => s.live && normCwd(s.cwd)).length;
  assert.equal(j.counts.live, groupedLive, 'live 数必须和会话库同一把尺（LIVE_MIN）');

  const t = spawnSync(process.execPath, ['src/cli.mjs', 'projects', '--store', root], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(t.status, 0, t.stderr);
  assert.match(t.stdout, /^项目 \d+ · 会话 \d+ \/ \d+ 本账（未归组 \d+）/);
  assert.equal(t.stdout.split('\n').filter((l) => /^p-[0-9a-f]{12} · /.test(l)).length, j.counts.projects, '默认输出必须列出每个项目');
});

// 记忆层夹具：校准会话前 480 行 → 5 段（S01/S05 有真人原话，S02–S04 只有工具段）。
// 为什么是 480 不是 240：那段会话被更新过，前 240 行实测只切出 3 段（S01–S03），
// 夹具里写死的 S05 就不存在了。切多少行不是重点，「够 5 段」才是——下面的断言会守住它。
// claims 直接写表再重建——与 claim 命令走同一条叠加规则（author≠rule-layer 且 segmentHash 相同）。
function memoryFixture() {
  const base = fixture('memory');
  fs.rmSync(base, { recursive: true, force: true });
  const src = `${base}/src/memsession0000000a.jsonl`;
  fs.mkdirSync(`${base}/src`, { recursive: true });
  // cwd 必须改到夹具目录：写成真项目根的话，`memory --put` 的自动导出会写进用户的仓库。
  const proj = `${base}/proj`;
  fs.mkdirSync(proj, { recursive: true });
  const lines = fs.readFileSync(CALIBRATION, 'utf8').split('\n').slice(0, 480);
  const retarget = lines.map((line) => {
    if (!line.trim()) return line;
    const o = JSON.parse(line);
    if (typeof o.cwd === 'string') o.cwd = proj;
    if (Array.isArray(o.directories)) o.directories = o.directories.map(() => proj);
    return JSON.stringify(o);
  }).join('\n') + '\n';
  fs.writeFileSync(src, retarget);
  const root = `${base}/store`;
  writeStore(root, build(src, { storeRoot: root }));
  const dir = `${root}/memsession0000000a`;
  const ledger = JSON.parse(fs.readFileSync(`${dir}/ledger.json`, 'utf8'));
  assert.ok(ledger.segments.length >= 5, `夹具源只切出 ${ledger.segments.length} 段，S05 不存在——把 slice 行数调大`);
  const hash = {};
  for (const s of ledger.segments) hash[s.id] = s.contentHash;
  fs.writeFileSync(`${dir}/claims.json`, JSON.stringify({
    S01: { text: '夹具规则一：先测再改', moves: 'rule', topic: '夹具规则', evidence: [1], basis: 'verified', author: 'model-layer', segmentHash: hash.S01 },
    S05: { text: '夹具经验一：先接成熟件再自研', moves: 'decision', topic: '夹具经验', evidence: [1], basis: 'verified', author: 'model-layer', segmentHash: hash.S05 },
  }, null, 1));
  const project = projectsOf(root, { withSteps: false }).projects[0];
  const short = Object.fromEntries(Object.entries(hash).map(([k, v]) => [k, v.slice(0, 12)]));
  // 有没有一句中文真人原话，由内容决定：CALIBRATION 那段源可能整份都是英文与工具回执，
  // 这时依赖「say 类证据」的用例没有材料，应该跳过并说明，而不是崩在 segHash 里。
  const say = (() => {
    for (const n of readView(dir).nodes) {
      const m = typeof n.say === 'string' ? n.say.match(/[\u4e00-\u9fa5]{8,}/) : null;
      if (m) return { seg: n.id, quote: m[0], hash: short[n.id] };
    }
    return null;
  })();
  return { base, src, root, dir, ledger, project, sid8: 'memsessi', hash: short, say, segments: ledger.segments.length };
}

/** 用户层夹具：同一份前 240 行建两本账，只换 cwd 与文件名 → 两个项目。
 *  两本都写同一条 rule claim（S01）与同一条 decision claim（S05）：晋升门要跨项目等价。
 *  逐行 JSON 重写而不是字符串替换——cwd 在 file 里是转义过的，字符串替换容易空转。 */
function userMemoryFixture() {
  const base = fixture('user-memory');
  fs.rmSync(base, { recursive: true, force: true });
  fs.mkdirSync(`${base}/src`, { recursive: true });
  const lines = fs.readFileSync(CALIBRATION, 'utf8').split('\n').slice(0, 480);
  const retarget = (cwd) => lines.map((line) => {
    if (!line.trim()) return line;
    const o = JSON.parse(line);
    if (typeof o.cwd === 'string') o.cwd = cwd;
    if (Array.isArray(o.directories)) o.directories = o.directories.map(() => cwd);
    return JSON.stringify(o);
  }).join('\n') + '\n';
  const root = `${base}/store`;
  const hash = {};
  let say = null;
  for (const [name, cwd] of [['mema00000001', 'D:/proj/memfixture-a'], ['memb00000001', 'D:/proj/memfixture-b']]) {
    const src = `${base}/src/${name}.jsonl`;
    fs.writeFileSync(src, retarget(cwd));
    writeStore(root, build(src, { storeRoot: root }));
    const dir = `${root}/${name}`;
    const ledger = JSON.parse(fs.readFileSync(`${dir}/ledger.json`, 'utf8'));
    assert.ok(ledger.segments.length >= 5, `夹具源只切出 ${ledger.segments.length} 段，S05 不存在——把 slice 行数调大`);
    // 哪一段里有人话、那句话长什么样，都由**解析后的视图**给出，不由段号也不由原始行给出：
    // 证据校验比对的正是视图里的人话，拿原始 JSON 的 humanInput.text 会对不上（真踩过）。
    const sayHit = (() => {
      for (const n of readView(dir).nodes) {
        const m = typeof n.say === 'string' ? n.say.match(/[\u4e00-\u9fa5]{8,}/) : null;
        if (m) return { seg: n.id, quote: m[0], hash: String((ledger.segments.find((s) => s.id === n.id) || {}).contentHash || '').slice(0, 12) };
      }
      return null;
    })();
    say = sayHit;   // 可能是 null：源整份没有人话时，依赖 say 证据的用例自己跳过
    hash[name] = Object.fromEntries(ledger.segments.map((s) => [s.id, String(s.contentHash).slice(0, 12)]));
    const segHash = (id) => {
      const seg = ledger.segments.find((s) => s.id === id);
      assert.ok(seg, `${name} 没有段 ${id}——夹具假设过期了，先看上面段数断言`);
      return seg.contentHash;
    };
    fs.writeFileSync(`${dir}/claims.json`, JSON.stringify({
      S01: { text: '夹具规则一：先测再改', moves: 'rule', topic: '夹具规则', evidence: [1], basis: 'verified', author: 'model-layer', segmentHash: segHash('S01') },
      S05: { text: '夹具经验一：先接成熟件再自研', moves: 'decision', topic: '夹具经验', evidence: [1], basis: 'verified', author: 'model-layer', segmentHash: segHash('S05') },
    }, null, 1));
  }
  const projects = projectsOf(root, { withSteps: false }).projects;
  const pA = projects.find((p) => p.members.some((m) => m.id === 'mema00000001'));
  const pB = projects.find((p) => p.members.some((m) => m.id === 'memb00000001'));
  assert.ok(pA && pB && pA.key !== pB.key, '两本账必须落成两个项目');
  return { base, root, pA, pB, hash, say };
}

test('项目记忆：闸门逐条拒（锚点/逐字/工具回执/截段/类别/画像/重复），整批失败不落盘', (t) => {
  const f = memoryFixture();
  if (!f.say) { t.skip('CALIBRATION 那段源整份没有中文真人原话（全是英文与工具回执），say 类证据造不出来'); return; }
  const ctx = memoryContext(f.root, f.project);
  assert.equal(ctx.members.length, 1);
  // 工具回执当 say 的反例不能写死段号：CALIBRATION 那段源换一份，S03 里有没有真人话就变了。
  // 从夹具原文里找一个真实存在的 tool_use_id，用它当「引文」；段里有没有人话决定报哪条错，
  // 两条都表示同一件事——工具回执不能冒充真人原话。
  const toolReceipt = (() => {
    const raw = fs.readFileSync(f.src, 'utf8').split('\n');
    for (const seg of f.ledger.segments) {
      for (let i = seg.lineFrom - 1; i < seg.lineTo; i++) {
        let o = null;
        try { o = JSON.parse(raw[i] || '{}'); } catch { continue; }
        const tr = Array.isArray(o?.message?.content) ? o.message.content.find((b) => b?.type === 'tool_result') : null;
        if (tr?.tool_use_id) return { seg: seg.id, quote: tr.tool_use_id };
      }
    }
    return null;
  })();
  assert.ok(toolReceipt, '夹具前几段里一个 tool_result 都没有——工具回执反例没有材料');

  // 一条记忆都没有时，第二段「现在到哪」照样答得出来（全部工具复算）
  const zero = memoryRead(f.root, f.project);
  assert.match(zero.text, /## 现在到哪（工具复算）/);
  assert.match(zero.text, new RegExp(`最新会话 memsessi · ${f.segments} 段`));
  assert.match(zero.text, /本类 0 条/);
  assert.match(zero.text, /用户表里 0 条/);

  const ev = {
    rule: { sid: f.sid8, seg: 'S01', hash: f.hash.S01, kind: 'claim', quote: '夹具规则一：先测再改' },
    say: { sid: f.sid8, seg: f.say.seg, hash: f.hash[f.say.seg], kind: 'say', quote: f.say.quote },
    decision: { sid: f.sid8, seg: 'S05', hash: f.hash.S05, kind: 'claim', quote: '夹具经验一：先接成熟件再自研' },
  };
  const good = { class: '规则', topic: '夹具规则', text: '夹具规则：先写测试再改代码', evidence: [ev.rule, ev.say] };
  const ok0 = validateMemoryEntry(good, ctx);
  assert.equal(ok0.ok, true, ok0.errors.join('；'));

  const reject = (patch, re, why) => {
    const r = validateMemoryEntry({ ...good, ...patch }, ctx);
    assert.equal(r.ok, false, `该拒没拒：${why}`);
    assert.match(r.errors.join('\n'), re, why);
  };
  reject({ evidence: [{ ...ev.rule, hash: '000000000000' }] }, /锚点对不上/, '假锚点');
  reject({ evidence: [{ ...ev.rule, quote: '夹具规则一：先测后改' }] }, /引文不是逐字原文/, '非逐字 claim');
  const toolNode = readView(f.dir).nodes.find((n) => n.id === toolReceipt.seg);
  const toolSayRe = typeof toolNode?.say === 'string' && toolNode.say.trim()
    ? /不是这一段里真人的连续原话/
    : /没有真人原话/;
  reject({ evidence: [{ sid: f.sid8, seg: toolReceipt.seg, hash: f.hash[toolReceipt.seg], kind: 'say', quote: toolReceipt.quote }] }, toolSayRe, '工具回执当 say');
  reject({ evidence: [{ ...ev.say, quote: '这不是这一段里的原话' }] }, /不是这一段里真人的连续原话/, '编的 say');
  reject({ text: ev.say.quote }, /连续截段/, '截段当蒸馏');
  reject({ evidence: [ev.decision] }, /move 要是 rule/, '无 rule 的规则');
  reject({ class: '画像' }, /用户作用域/, '画像进项目表');
  reject({ text: '夹具进度：已经走到第 99 步', evidence: [ev.say], class: '进度' }, /不编进度/, '进度报出账本里没有的步号');

  // 探索类可以拿一条仍 pending 的请求当证据（不存引文）
  const open = appendRequest(ctx.members[0].dir, { text: '夹具待办：接入效果还没有结论' });
  assert.equal(open.ok, true, open.errors?.join('；'));
  const explore = { class: '探索', topic: '夹具探索', text: '夹具探索：接入效果还没有结论', evidence: [{ sid: f.sid8, rid: 'R01' }] };
  // 请求表在 memoryContext 里是快照：追加后要重新取上下文
  const ex = validateMemoryEntry(explore, memoryContext(f.root, f.project));
  assert.equal(ex.ok, true, ex.errors.join('；'));

  const p1 = putProjectMemories(f.root, f.project, [good, explore], { rebuild: false });
  assert.equal(p1.ok, true, p1.errors.join('；'));
  assert.deepEqual(p1.added, ['M01', 'M02']);
  const file = path.join(projectMemoryDir(f.root, f.project.key), 'memories.json');
  const twoBytes = fs.readFileSync(file, 'utf8');

  // 同一件事不带 revises = 重复，整批拒；文件一个字节都不许动（G6）
  const dup = putProjectMemories(f.root, f.project, [{ ...good, topic: '夹具规则（重复）' }], { rebuild: false });
  assert.equal(dup.ok, false);
  assert.match(dup.errors.join('\n'), /要带 revises/);
  assert.equal(fs.readFileSync(file, 'utf8'), twoBytes, '被拒的批次改了表');

  const rev = putProjectMemories(f.root, f.project, [{ ...good, text: '夹具规则：先写测试再改代码，再提交', revises: 'M01' }], { rebuild: false });
  assert.equal(rev.ok, true, rev.errors.join('；'));
  assert.deepEqual(rev.revised, ['M01']);
  assert.equal(rev.entries.length, 2, '修订不新增条目');
  assert.match(rev.entries[0].text, /再提交/);

  const before = fs.readFileSync(file, 'utf8');
  const mixed = putProjectMemories(f.root, f.project, [
    { class: '经验', topic: '夹具经验', text: '夹具经验：成熟件优先接入', evidence: [ev.decision] },
    { class: '规则', topic: '坏锚点', text: '夹具坏规则', evidence: [{ ...ev.rule, hash: 'ffffffffffff' }] },
  ], { rebuild: false });
  assert.equal(mixed.ok, false);
  assert.equal(mixed.written, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), before, 'G6：一条不过整批不写');

  // 默认写入口先按源重建再核锚点：重建不许把模型写的 claims 丢掉，否则这条过不了 G4
  const rebuilt = putProjectMemories(f.root, f.project, [
    { class: '经验', topic: '夹具经验', text: '夹具经验：成熟件优先接入', evidence: [ev.decision] },
  ]);
  assert.equal(rebuilt.ok, true, rebuilt.errors.join('；'));
  assert.equal(rebuilt.built.rebuilt.length, 1);
  assert.equal(readProjectMemories(f.root, f.project.key).entries.length, 3);

  const cli = (args, input) => spawnSync(process.execPath, ['src/cli.mjs', ...args, '--store', f.root, '--project', f.project.key], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, input });
  const put = (entries) => cli(['memory', '--put', '-'], JSON.stringify({ entries }));
  const c1 = put([{ class: '进度', topic: '夹具进度', text: '夹具进度：首段已建账并留下原话', evidence: [ev.say] }]);
  assert.equal(c1.status, 0, c1.stdout + c1.stderr);
  assert.match(c1.stdout, /✓ 项目记忆已落盘/);
  assert.match(c1.stdout, /basis=model（不是 verified）/);
  const cliBytes = fs.readFileSync(file, 'utf8');
  const c2 = put([{ class: '进度', topic: '夹具进度二', text: '夹具进度：首段已建账并留下原话', evidence: [ev.say] }]);
  assert.equal(c2.status, 1);
  assert.match(c2.stdout + c2.stderr, /要带 revises[\s\S]*未落盘/);
  assert.equal(fs.readFileSync(file, 'utf8'), cliBytes, 'CLI 被拒也不许改表');
  const c3 = cli(['memory', '--put', '-', '--scope', 'user'], '{}');
  assert.equal(c3.status, 1);
  assert.match(c3.stdout + c3.stderr, /记忆是空的/);
  const c4 = cli(['memory', '--digest', '--class', '画像']);
  assert.equal(c4.status, 0, c4.stdout + c4.stderr);
  assert.match(c4.stdout, /用户画像（跨项目）/);
});

test('项目记忆新鲜度：改一段只有那条失效，读取默认隐藏、--all 给原因', () => {
  const f = memoryFixture();
  const ctx = memoryContext(f.root, f.project);
  appendRequest(ctx.members[0].dir, { text: '夹具待办：接入效果还没有结论' });
  const w = putProjectMemories(f.root, f.project, [
    { class: '规则', topic: '夹具规则', text: '夹具规则：先写测试再改代码', evidence: [{ sid: f.sid8, seg: 'S01', hash: f.hash.S01, kind: 'claim', quote: '夹具规则一：先测再改' }] },
    { class: '经验', topic: '夹具经验', text: '夹具经验：成熟件优先接入', evidence: [{ sid: f.sid8, seg: 'S05', hash: f.hash.S05, kind: 'claim', quote: '夹具经验一：先接成熟件再自研' }] },
    { class: '探索', topic: '夹具探索', text: '夹具探索：接入效果还没有结论', evidence: [{ sid: f.sid8, rid: 'R01' }] },
  ], { rebuild: false });
  assert.equal(w.ok, true, w.errors.join('；'));

  // 必须改 S05 行范围内已有的一行；追加一行不进任何段，hash 不会变
  const lines = fs.readFileSync(f.src, 'utf8').split('\n');
  const seg5 = ctx.members[0].ledger.segments.find((s) => s.id === 'S05');
  const at = seg5.lineTo - 1;
  const row = JSON.parse(lines[at]);
  row.message.content[0].content += '\n（夹具改动）';
  lines[at] = JSON.stringify(row);
  fs.writeFileSync(f.src, lines.join('\n'));
  writeStore(f.root, build(f.src, { storeRoot: f.root }));

  const ctx2 = memoryContext(f.root, JSON.parse(JSON.stringify(f.project)));
  const fresh = applyFreshness(ctx2, readProjectMemories(f.root, f.project.key).entries);
  assert.deepEqual(fresh.live.map((e) => e.id), ['M01', 'M03'], 'S01 与 rid 条目不该失效');
  assert.deepEqual(fresh.stale.map((e) => e.id), ['M02'], 'S05 条目必须失效');
  assert.match(fresh.stale[0].stale.join('；'), /锚点变了/);

  const def = memoryRead(f.root, f.project);
  assert.match(def.text, /另有 1 条已失效/);
  assert.equal(def.text.includes('[失效] [M02]'), false, '默认输出不许把失效条目当活的显示');
  const all = memoryRead(f.root, f.project, { all: true });
  assert.match(all.text, /\[失效\] \[M02\][^\n]*锚点变了/);
});

test('记忆素材：只走派生层、按会话整段取舍、单会话成本有上限，记忆表不入库', () => {
  const root = `${tools}/out/store`;
  const sid = path.basename(FILE, '.jsonl');
  const project = projectsOf(root, { withSteps: false }).projects.find((p) => p.members.some((m) => m.id === sid));
  assert.ok(project, `校准会话 ${sid} 不在 store 的任何项目里——先 convledger index`);

  const d = digestMaterials(root, project, { all: true });
  assert.ok(d.sessions >= 1);
  assert.ok(d.tokens <= MEMORY_DIGEST_TOKENS, `素材 ${d.tokens}t 超硬顶 ${MEMORY_DIGEST_TOKENS}`);
  assert.ok(d.tokens <= MEMORY_DIGEST_FIXED + MEMORY_DIGEST_PER_SESSION * d.sessions,
    `素材 ${d.tokens}t 超速率（固定 ${MEMORY_DIGEST_FIXED} + ${MEMORY_DIGEST_PER_SESSION}/会话）`);

  const segIds = new Map(project.members.map((m) => {
    const l = JSON.parse(fs.readFileSync(path.join(m.dir, 'ledger.json'), 'utf8'));
    return [m.sid8, new Set((l.segments ?? []).map((s) => s.id))];
  }));
  for (const m of d.text.matchAll(/\b([0-9a-f]{8}):(S\d{2,})\b/g)) {
    assert.ok(segIds.has(m[1]), `素材引用了项目外的会话 ${m[1]}`);
    assert.ok(segIds.get(m[1]).has(m[2]), `素材引用了不存在的段 ${m[1]}:${m[2]}`);
  }
  for (const line of d.text.split('\n')) {
    assert.ok(line.length <= 240, `素材单行 ${line.length} 字：${line.slice(0, 40)}…`);
    const say = line.match(/^块\d+ 步\S+ \S+ · (.*)$/);
    if (say) assert.ok(!TOOLISH.test(say[1]) && !NOSAY.test(say[1]), `素材混进工具回执：${line.slice(0, 60)}`);
  }
  for (const bad of ['"tool_result"', '"function_call"', '"uuid":', 'tool_use_id']) {
    assert.equal(d.text.includes(bad), false, `素材里混进原始 JSONL 结构：${bad}`);
  }

  const tight = digestMaterials(root, project, { all: true, max: 700 });
  assert.ok(tight.dropped.length >= 1, '预算 700 还没丢任何会话');
  assert.match(tight.text, /已整段丢掉最旧 \d+ 个会话/);

  const r = memoryRead(root, project);
  assert.match(r.text, /## 现在到哪（工具复算）/);
  const entryCount = r.table.entries.length + r.user.table.entries.length;
  assert.ok(tok(r.text) <= MEMORY_READ_FIXED + MEMORY_READ_PER_ENTRY * entryCount,
    `读取 ${tok(r.text)}t 超速率（固定 ${MEMORY_READ_FIXED} + ${MEMORY_READ_PER_ENTRY}/条）`);

  // 读路径零模型：这两个模块里不许出现网络调用
  for (const f of ['src/memories.mjs', 'src/projects.mjs']) {
    const code = fs.readFileSync(`${tools}/${f}`, 'utf8');
    assert.equal(/fetch\(|https?:\/\//.test(code), false, `${f} 里出现了网络调用`);
  }
  // 记忆表里是会话逐字引文：必须被 .gitignore 挡住
  for (const p of [`out/projects/${project.key}/memories.json`, 'out/user/memories.json']) {
    const g = spawnSync('git', ['check-ignore', '-q', p], { cwd: tools });
    assert.equal(g.status, 0, `${p} 没被 .gitignore 挡住——记忆表永不入库`);
  }
});

test('画像自动触发：≥2 段新会话才催，同一批只催一次，新一批再催', () => {
  const base = fixture('profile-auto');
  fs.rmSync(base, { recursive: true, force: true });
  const root = `${base}/store`;
  fs.mkdirSync(root, { recursive: true });
  const mk = (id, iso) => {
    const dir = `${root}/${id}`;
    fs.mkdirSync(dir, { recursive: true });
    const src = `${dir}/src.jsonl`;
    fs.writeFileSync(src, `${JSON.stringify({ type: 'user', cwd: 'D:/fixture/prof', message: { content: 'hi' } })}\n`);
    fs.writeFileSync(`${dir}/ledger.json`, JSON.stringify({
      sessionId: id, runner: 'qoder', cwd: 'D:/fixture/prof', sourceFile: src,
      sourceBytes: 10, builtAt: new Date().toISOString(), segments: [],
    }));
    const t = new Date(iso);
    fs.utimesSync(src, t, t);
  };
  mk('prof-sess-a', '2026-11-01T00:00:00Z');
  mk('prof-sess-b', '2026-11-02T00:00:00Z');
  let d = profileDue(root, { now: Date.parse('2026-11-03T00:00:00Z') });
  assert.equal(d.due, true, `两段会话且画像为空，应触发（${d.reason}）`);
  assert.equal(d.newer, 2);
  markProfilePrompt(root, d.fingerprint);
  d = profileDue(root, { now: Date.parse('2026-11-03T00:00:00Z') });
  assert.equal(d.due, false);
  assert.equal(d.reason, 'already-asked', '同一批不要每轮催');
  // 活跃会话继续写（mtime 变了）不等于新一批：指纹按会话集合，不能反复催
  const bSrc = `${root}/prof-sess-b/src.jsonl`;
  const t2 = new Date('2026-11-02T12:00:00Z');
  fs.utimesSync(bSrc, t2, t2);
  d = profileDue(root, { now: Date.parse('2026-11-03T00:00:00Z') });
  assert.equal(d.due, false, '同一批会话又长了，不能重复催');
  mk('prof-sess-c', '2026-11-04T00:00:00Z');
  d = profileDue(root, { now: Date.parse('2026-11-05T00:00:00Z') });
  assert.equal(d.due, true, '新一批会话到了要再催');
  assert.equal(d.newer, 3);
  // 自我排除：本工具派的后台会话（源头带 convledger-internal 哨兵）不算「新会话」——否则分析器自我催到无限
  markProfilePrompt(root, profileDue(root, { now: Date.parse('2026-11-05T00:00:00Z') }).fingerprint);
  const bgDir = `${root}/prof-sess-bg`;
  fs.mkdirSync(bgDir, { recursive: true });
  const bgSrc = `${bgDir}/src.jsonl`;
  fs.writeFileSync(bgSrc, `${JSON.stringify({ note: 'convledger-internal' })}\n`);
  fs.writeFileSync(`${bgDir}/ledger.json`, JSON.stringify({ sessionId: 'prof-sess-bg', runner: 'qoder', cwd: 'D:/fixture/prof', sourceFile: bgSrc, builtAt: new Date().toISOString(), segments: [] }));
  const bt = new Date('2026-11-06T00:00:00Z'); fs.utimesSync(bgSrc, bt, bt);
  d = profileDue(root, { now: Date.parse('2026-11-07T00:00:00Z') });
  assert.equal(d.due, false, '哨兵后台会话不该算「新会话」（防无限自我催）');
  fs.rmSync(base, { recursive: true, force: true });
});

test('用户画像：G9 作用域与跨会话门槛，--put --scope user 全有或全无，读取带来源', (t) => {
  const f = userMemoryFixture();
  if (!f.say) { t.skip('CALIBRATION 那段源整份没有中文真人原话（全是英文与工具回执），say 类证据造不出来'); return; }
  const ctx = userContext(f.root);
  assert.equal(ctx.projects.length, 2);
  assert.equal(ctx.members.length, 2);

  // 段号与原话都由夹具按内容给出：写死「S01 + 某句话」会随会话更新失效。
  const quote = f.say.quote;
  const evA = { project: f.pA.key, sid: 'mema0000', seg: f.say.seg, hash: f.hash.mema00000001[f.say.seg], kind: 'say', quote };
  const evB = { project: f.pB.name, sid: 'memb0000', seg: f.say.seg, hash: f.hash.memb00000001[f.say.seg], kind: 'say', quote };
  const good = { class: '画像', topic: '先看全量', text: '画像：动手前先要一张全量清单再判断', evidence: [evA, evB] };
  const ok0 = validateUserEntry(good, ctx);
  assert.equal(ok0.ok, true, ok0.errors.join('；'));
  const withDim = validateUserEntry({ ...good, dimension: '性格' }, ctx);
  assert.equal(withDim.ok, true, withDim.errors.join('；'));
  assert.equal(withDim.row.dimension, '性格', '画像要能带维度（性格/目标/边界/验收…）');
  const badDim = validateUserEntry({ ...good, dimension: '随便' }, ctx);
  assert.equal(badDim.ok, false, '维度不在枚举里要拒');
  assert.match(badDim.errors.join('\n'), /dimension/, '拒的理由要说 dimension');

  const withScenes = validateUserEntry({ ...good, dimension: '性格', scenes: ['ui', 'design'] }, ctx);
  assert.equal(withScenes.ok, true, withScenes.errors.join('；'));
  assert.deepEqual(withScenes.row.scenes, ['ui', 'design'], '画像要能带多轴场景标签');
  const badScene = validateUserEntry({ ...good, scenes: ['poster'] }, ctx);
  assert.equal(badScene.ok, false, '场景不在枚举里要拒');
  assert.match(badScene.errors.join('\n'), /scenes/, '拒的理由要说 scenes');
  const blankScenes = validateUserEntry({ ...good, scenes: [] }, ctx);
  assert.equal(blankScenes.ok, true);
  assert.deepEqual(blankScenes.row.scenes, [], 'scenes 可为空，不硬套');

  const reject = (patch, re, why) => {
    const r = validateUserEntry({ ...good, ...patch }, ctx);
    assert.equal(r.ok, false, `该拒没拒：${why}`);
    assert.match(r.errors.join('\n'), re, why);
  };
  reject({ evidence: [evA] }, /≥2 个不同会话/, '单会话画像');
  reject({ evidence: [{ ...evA, quote: 'Bash cd' }] }, /不是这一段里真人的连续原话/, '工具回执当画像');
  reject({ evidence: [{ ...evA, project: '' }] }, /要带 project/, '缺 project');
  reject({ class: '进度' }, /项目作用域/, '进度进用户表');
  reject({ class: '经验' }, /项目作用域/, '经验进用户表');
  reject({ class: '规则' }, /--promote/, '规则直写用户表');
  reject({ text: quote }, /连续截段/, '截段当蒸馏');
  reject({ evidence: [{ ...evA, quote: '这不是原话' }] }, /不是这一段里真人的连续原话/, '编的 say');

  const p1 = putUserMemories(f.root, [good], { rebuild: false });
  assert.equal(p1.ok, true, p1.errors.join('；'));
  assert.deepEqual(p1.added, ['U01']);
  const ufile = path.join(userMemoryDir(f.root), 'memories.json');
  const uBytes = fs.readFileSync(ufile, 'utf8');

  // G6：一条不过整批不写，文件一个字节都不动
  const mixed = putUserMemories(f.root, [
    { class: '画像', topic: '测试先行', text: '画像：改完先自测再汇报结果', evidence: [evA, evB] },
    { class: '进度', topic: '坏的', text: '进度：不该进用户表', evidence: [evA] },
  ], { rebuild: false });
  assert.equal(mixed.ok, false);
  assert.equal(mixed.written, 0);
  assert.equal(fs.readFileSync(ufile, 'utf8'), uBytes, 'G6：被拒的批次改了用户表');

  // 同一件事不带 revises = 重复；带 revises 修订同一个 U
  const dup = putUserMemories(f.root, [{ ...good, topic: '先看全量（重复）' }], { rebuild: false });
  assert.equal(dup.ok, false);
  assert.match(dup.errors.join('\n'), /要带 revises/);
  assert.equal(fs.readFileSync(ufile, 'utf8'), uBytes, '重复被拒却动了表');
  const rev = putUserMemories(f.root, [{ ...good, text: '画像：动手前先要全量清单，再判断', revises: 'U01' }], { rebuild: false });
  assert.equal(rev.ok, true, rev.errors.join('；'));
  assert.deepEqual(rev.revised, ['U01']);
  assert.equal(rev.entries.length, 1, '修订不新增条目');

  // 读取第 5 段从用户表来，带 来源 <项目>:<sid>:<seg>
  const read = memoryRead(f.root, f.pA);
  assert.match(read.text, /## 用户画像 \/ 工作方式/);
  assert.match(read.text, new RegExp(`\\[U01\\][^\\n]*来源 memfixture-a:mema0000:${f.say.seg} · memfixture-b:memb0000:${f.say.seg}`));
  assert.ok(tok(read.text) <= MEMORY_READ_FIXED + MEMORY_READ_PER_ENTRY * (read.table.entries.length + read.user.table.entries.length),
    `读取 ${tok(read.text)}t 超速率（固定 ${MEMORY_READ_FIXED} + ${MEMORY_READ_PER_ENTRY}/条）`);

  // 两个项目各写一条等价规则，再晋升
  const ruleEvA = { sid: 'mema0000', seg: 'S01', hash: f.hash.mema00000001.S01, kind: 'claim', quote: '夹具规则一：先测再改' };
  const ruleEvB = { sid: 'memb0000', seg: 'S01', hash: f.hash.memb00000001.S01, kind: 'claim', quote: '夹具规则一：先测再改' };
  const rule = { class: '规则', topic: '夹具规则', text: '夹具规则：先写测试再改代码', dimension: '验收', scenes: ['test', 'code'] };
  for (const [p, ev] of [[f.pA, ruleEvA], [f.pB, ruleEvB]]) {
    const w = putProjectMemories(f.root, p, [{ ...rule, evidence: [ev] }], { rebuild: false });
    assert.equal(w.ok, true, w.errors.join('；'));
  }
  const pr = promoteEntry(f.root, f.pA, 'M01');
  assert.equal(pr.ok, true, pr.errors.join('；'));
  assert.equal(pr.uid, 'U02');
  assert.equal(pr.action, 'added');
  assert.equal(pr.sources.length, 2);
  assert.deepEqual(pr.sources.map((s) => s.name).sort(), ['memfixture-a', 'memfixture-b']);
  const promoted = readUserMemories(f.root).entries.find((e) => e.id === 'U02');
  assert.equal(promoted.dimension, '验收', '晋升副本要带维度');
  assert.deepEqual(promoted.scenes, ['test', 'code'], '晋升副本要带场景标签');
  const u2 = readUserMemories(f.root).entries.find((e) => e.id === 'U02');
  assert.equal(u2.class, '规则');
  assert.equal(u2.evidence.length, 2, '晋升要合并两个项目的证据');
  assert.ok(u2.evidence.every((e) => e.project), '用户表每条证据都要带 project');
  assert.deepEqual(u2.promoted_from, { project: f.pA.key, id: 'M01' });
  assert.equal(readProjectMemories(f.root, f.pA.key).entries[0].promoted_to, 'global');
  assert.equal(readProjectMemories(f.root, f.pB.key).entries[0].promoted_to, 'global');

  // 同一来源的另一个项目再晋升 → 刷新同一个 U，证据去重
  const pr2 = promoteEntry(f.root, f.pB, 'M01');
  assert.equal(pr2.ok, true, pr2.errors.join('；'));
  assert.equal(pr2.uid, 'U02');
  assert.equal(pr2.action, 'refreshed');
  assert.equal(pr2.evidence, 2);

  // 撤销：删副本，来源 promoted_to 回 null
  const un = unpromoteEntry(f.root, 'U02');
  assert.equal(un.ok, true, un.errors.join('；'));
  assert.equal(un.cleared.length, 2);
  assert.equal(readUserMemories(f.root).entries.some((e) => e.id === 'U02'), false);
  assert.equal(readProjectMemories(f.root, f.pA.key).entries[0].promoted_to, null);
  assert.equal(readProjectMemories(f.root, f.pB.key).entries[0].promoted_to, null);

  // CLI：晋升 / 撤销 / 写画像 / 素材 / 导出待点头
  const cli = (args, input) => spawnSync(process.execPath, ['src/cli.mjs', ...args, '--store', f.root], { cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, input });
  const cp = cli(['memory', '--promote', 'M01', '--project', f.pA.key]);
  assert.equal(cp.status, 0, cp.stdout + cp.stderr);
  assert.match(cp.stdout, /✓ 已晋升 U02（新建）· 来源 2 个项目/);
  const cu = cli(['memory', '--unpromote', 'U02']);
  assert.equal(cu.status, 0, cu.stdout + cu.stderr);
  assert.match(cu.stdout, /promoted_to 回 null：memfixture-a:M01 memfixture-b:M01|promoted_to 回 null：memfixture-b:M01 memfixture-a:M01/);
  const cv = cli(['memory', '--put', '-', '--scope', 'user'], JSON.stringify({ entries: [
    { class: '画像', topic: '测试先行', text: '画像：改完先自测再汇报结果', evidence: [evA, evB] },
  ] }));
  assert.equal(cv.status, 0, cv.stdout + cv.stderr);
  assert.match(cv.stdout, /✓ 用户记忆已落盘/);
  assert.match(cv.stdout, /basis=model（不是 verified）/);
  const cd = cli(['memory', '--digest', '--class', '画像']);
  assert.equal(cd.status, 0, cd.stdout + cd.stderr);
  assert.match(cd.stdout, /用户画像（跨项目）/);
  assert.match(cd.stdout, /memfixture-a:mema0000:S\d{2}/);
  assert.match(cd.stdout, /memfixture-b:memb0000:S\d{2}/);
  const lastUser = readUserMemories(f.root).entries.at(-1);
  const cf = cli(['memory', '--forget', lastUser.id]);
  assert.equal(cf.status, 0, cf.stdout + cf.stderr);
  assert.match(cf.stdout, /已从用户表删除/);
  assert.equal(readUserMemories(f.root).entries.some((e) => e.id === lastUser.id), false, '--forget 要真删');
  const cf2 = cli(['memory', '--forget', 'U99']);
  assert.equal(cf2.status, 1, '删不存在的条目要报错');
  const cx = cli(['memory', '--export', 'note-app']);
  assert.equal(cx.status, 1);
  assert.match(cx.stdout + cx.stderr, /已取消.*convledger export/);

  // 单项目晋升必拒，且不写任何文件
  const single = memoryFixture();
  const sw = putProjectMemories(single.root, single.project, [{
    class: '规则', topic: '夹具规则', text: '夹具规则：先写测试再改代码',
    evidence: [{ sid: single.sid8, seg: 'S01', hash: single.hash.S01, kind: 'claim', quote: '夹具规则一：先测再改' }],
  }], { rebuild: false });
  assert.equal(sw.ok, true, sw.errors.join('；'));
  const sp = promoteEntry(single.root, single.project, 'M01');
  assert.equal(sp.ok, false);
  assert.match(sp.errors.join('\n'), /只在 1 个项目出现/);
  assert.equal(readUserMemories(single.root).entries.length, 0, '被拒的晋升不许写用户表');

  // 画像素材：跨项目取会话、每行带 <项目>:<sid8>:Sxx、有速率上限
  const d = digestUserMaterials(f.root);
  assert.equal(d.sessions, 2);
  assert.match(d.text, /取最近 2 个/);
  assert.ok(d.tokens <= MEMORY_DIGEST_FIXED + MEMORY_DIGEST_PER_SESSION * d.sessions,
    `画像素材 ${d.tokens}t 超速率（固定 ${MEMORY_DIGEST_FIXED} + ${MEMORY_DIGEST_PER_SESSION}/会话）`);

  // 用户表同样不入库
  const g = spawnSync('git', ['check-ignore', '-q', 'out/user/memories.json'], { cwd: tools });
  assert.equal(g.status, 0, 'out/user/memories.json 没被 .gitignore 挡住');
});

test('导出：项目里两份带元信息的文件，内容变了才存快照、合计留 30 份、不覆盖手写文件', async () => {
  const base = fixture('export');
  fs.rmSync(base, { recursive: true, force: true });
  const root = `${base}/store`;
  const proj = `${base}/proj`;
  fs.mkdirSync(proj, { recursive: true });
  const sid = 'eeee5555-0000-0000-0000-000000000000';
  const source = `${base}/${sid}.jsonl`;
  const writeLedger = (n) => {
    fs.writeFileSync(source, synthLines(sid, n, proj), 'utf8');
    writeStore(root, build(source, { storeRoot: root }));
  };
  writeLedger(2);
  const p = projectsOf(root, { withSteps: false }).projects[0];
  assert.ok(p && p.root === proj, '夹具项目没归组到 proj');
  const paths = exportPaths(root, p);
  assert.ok(paths.dir.replace(/\\/g, '/').startsWith(exportRoot(root).replace(/\\/g, '/')), '导出要收在工具目录 out/exports/projects 下');

  const r1 = writeProjectExports(root, p);
  assert.equal(r1.files.filter((f) => f.kind === 'progress' || f.kind === 'profile').length, 2, '进度与画像两份文件都要写');
  assert.ok(fs.existsSync(paths.progress) && fs.existsSync(paths.profile) && fs.existsSync(paths.index));
  assert.ok(fs.existsSync(`${paths.dir}/sessions/${sid.slice(0, 8)}-notes.md`), '导出要带单会话笔记');
  const proj1 = fs.readFileSync(paths.progress, 'utf8');
  assert.match(proj1.split('\n')[0], /^<!-- convledger-export v2 kind=progress project=p-/, '首行要是可解析的元信息');
  for (const token of ['## 元信息', '**项目**', '**工作目录**', '**生成时间**', '**生成会话**', '**内容指纹**']) {
    assert.ok(proj1.includes(token), `PROGRESS.md 缺 ${token}`);
  }
  assert.ok(proj1.includes('## 自上一份快照以来'), 'PROGRESS 要有「自上一份快照以来」');
  assert.ok(proj1.includes('## 经验（按阶段）'), 'PROGRESS 要有经验一节');
  assert.ok(proj1.includes('块综述还没写 lesson'), '没有经验时如实写 0 条，不编');
  assert.match(proj1, /第一份快照/, '第一次导出要明说没有可比较的上一份');
  assert.match(proj1, /生成时间.*UTC[+-]\d{2}:\d{2}/, '时间要带时区');
  assert.match(fs.readFileSync(paths.profile, 'utf8'), /## 画像（0 条）/, '画像 0 条要如实写 0 条');
  assert.match(fs.readFileSync(paths.index, 'utf8'), /archive\/\d{4}-\d{2}-\d{2}_\d{6}_progress_/, 'INDEX 要列现存快照');
  assert.ok(fs.existsSync(globalIndexFile(root)), '跨项目总索引没写');
  assert.ok(fs.readFileSync(globalIndexFile(root), 'utf8').includes(p.name), '总索引里没有这个项目');
  assert.ok(!fs.existsSync(`${proj}/convledger-export`), '不许再往项目工作目录里建 convledger-export');

  // 内容没变：不重写、不新增快照
  const archives = () => fs.readdirSync(paths.archive).filter((n) => n.includes('_progress_')).length;
  const n1 = archives();
  const r2 = writeProjectExports(root, p);
  assert.equal(r2.files.length, 0, '内容没变却写了文件');
  assert.equal(archives(), n1, '内容没变却多了快照');
  assert.ok(r2.skipped.some((x) => x.includes('内容没变')), '没变要说没变，不许装成写过');

  // 内容变了：新快照 + INDEX 多一行
  writeLedger(3);
  const r3 = writeProjectExports(root, projectsOf(root, { withSteps: false }).projects[0]);
  assert.ok(r3.files.some((f) => f.kind === 'progress'), '内容变了要重写进度');
  assert.match(fs.readFileSync(paths.progress, 'utf8'), /主线步：/, '第二份起增量要写步数');
  assert.equal(archives(), n1 + 1, '内容变了没存新快照');
  assert.equal(fs.readFileSync(paths.index, 'utf8').split('\n').filter((l) => l.startsWith('| 2026')).length, archives() + 1, 'INDEX 行数要等于进度快照数＋画像快照');

  // 合计 30：塞 35 份更旧的进度快照；自动刷新（不带 prune）不删，显式导出才剪
  const allSnaps = () => fs.readdirSync(paths.archive).filter((n) => /_(progress|profile)_/.test(n)).length;
  fs.writeFileSync(`${paths.archive}/2020-01-01_手工笔记.md`, '我自己写的\n');
  for (let i = 1; i <= 35; i++) {
    fs.writeFileSync(`${paths.archive}/2020-01-01_00${String(i).padStart(4, '0')}_progress_qoder_${sid.slice(0, 8)}_s1.md`, '<!-- convledger-export v2 kind=progress fp=old -->\n');
  }
  writeLedger(4);
  const r4a = writeProjectExports(root, projectsOf(root, { withSteps: false }).projects[0]);
  assert.equal(r4a.pruned.length, 0, '自动刷新不该删旧档');
  assert.ok(r4a.skipped.some((x) => x.includes('未删')), '超限要如实说没删');
  const r4 = writeProjectExports(root, projectsOf(root, { withSteps: false }).projects[0], { prune: true });
  assert.ok(r4.pruned.length > 0, '显式导出时超过合计 30 份没有剪');
  assert.equal(allSnaps(), 30, `合计只该留 30 份，现在 ${allSnaps()}`);
  assert.ok(fs.existsSync(`${paths.archive}/2020-01-01_手工笔记.md`), '名字像快照的手写文件不许删');

  // 手写的同名文件不覆盖；--force 才覆盖（新位置）
  const other = `${base}/proj2`;
  fs.mkdirSync(other, { recursive: true });
  const sid2 = 'ffff6666-0000-0000-0000-000000000000';
  const source2 = `${base}/${sid2}.jsonl`;
  fs.writeFileSync(source2, synthLines(sid2, 1, other), 'utf8');
  writeStore(root, build(source2, { storeRoot: root }));
  const p2 = projectsOf(root, { withSteps: false }).projects.find((x) => x.root === other);
  const p2paths = exportPaths(root, p2);
  fs.mkdirSync(p2paths.dir, { recursive: true });
  fs.writeFileSync(p2paths.progress, '# 我自己写的\n');
  const r5 = writeProjectExports(root, p2);
  assert.ok(r5.skipped.some((x) => x.includes('不覆盖')), '手写的 PROGRESS.md 被覆盖了');
  assert.equal(fs.readFileSync(p2paths.progress, 'utf8'), '# 我自己写的\n');
  const r6 = writeProjectExports(root, p2, { force: true });
  assert.ok(r6.files.length >= 1, '--force 应该覆盖');

  // 旧位置：check 如实标「旧位置」；导出自动复制过来但不删；--migrate-legacy 才搬走
  const legacyProj = `${base}/proj3`;
  fs.mkdirSync(legacyProj, { recursive: true });
  const sid3 = 'aaaa7777-0000-0000-0000-000000000000';
  const source3 = `${base}/${sid3}.jsonl`;
  fs.writeFileSync(source3, synthLines(sid3, 1, legacyProj), 'utf8');
  writeStore(root, build(source3, { storeRoot: root }));
  const p3 = projectsOf(root, { withSteps: false }).projects.find((x) => x.root === legacyProj);
  const legacy3 = legacyExportPaths(legacyProj);
  fs.mkdirSync(`${legacy3.dir}/archive`, { recursive: true });
  fs.writeFileSync(`${legacy3.dir}/archive/2020-01-01_000000_progress_qoder_x_s1_old.md`, '旧的\n');
  const c3 = checkExports(root, p3);
  assert.ok(c3.items.some((x) => x.status === 'legacy'), '旧位置有导出时要如实标 legacy');
  const r7 = writeProjectExports(root, p3);
  assert.ok(r7.migrated >= 1, '旧位置的文件要先复制到工具目录');
  assert.ok(fs.existsSync(`${exportPaths(root, p3).archive}/2020-01-01_000000_progress_qoder_x_s1_old.md`), '旧快照没复制过来');
  assert.ok(fs.existsSync(legacy3.dir), '自动复制不删旧目录');
  const m3 = migrateLegacyExports(root, p3);
  assert.equal(m3.ok, true, m3.reason);
  assert.ok(!fs.existsSync(legacy3.dir), '--migrate-legacy 之后旧目录要搬走');
  assert.ok(fs.existsSync(`${exportPaths(root, p3).archive}/2020-01-01_000000_progress_qoder_x_s1_old.md`), '搬走后文件要在新位置');

  // CLI：export 落盘 + --list 打印总索引
  const cli = new URL('../bin/convledger.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/\\/g, '/');
  const run = (...a) => spawnSync(process.execPath, [cli, ...a, '--store', root], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, cwd: tools });
  const ok = run('export', '--project', p.key);
  assert.equal(ok.status, 0, ok.stderr || ok.stdout);
  const list = run('export', '--list');
  assert.equal(list.status, 0, list.stderr);
  assert.ok(list.stdout.includes(p.name), '--list 要打印跨项目总索引');
  assert.match(list.stdout, /最近一次导出/, '--list 要带最近一次导出的结果');

  // 自检：新鲜 exit 0；内容变了 exit 1 并说清算哪份；再导一次回到新鲜
  assert.equal(run('export', '--check', '--project', p.key).status, 0, '刚导完应该是新鲜的');

  // 手改正文、首行指纹不动：不能判新鲜；再导一次要把正文修回来
  fs.appendFileSync(paths.progress, '\n- 手写补的一行\n');
  const tampered = run('export', '--check', '--project', p.key);
  assert.equal(tampered.status, 1, '手改正文后 check 还判新鲜——只信首行 fp 的老问题回来了');
  assert.match(tampered.stdout, /过期 PROGRESS\.md/);
  const repaired = run('export', '--project', p.key);
  assert.equal(repaired.status, 0, repaired.stderr || repaired.stdout);
  assert.ok(!fs.readFileSync(paths.progress, 'utf8').includes('手写补的一行'), '正文被改过的文件应该重写');
  assert.equal(run('export', '--check', '--project', p.key).status, 0, '重写后应回到新鲜');
  writeLedger(9);
  const stale = run('export', '--check', '--project', p.key);
  assert.equal(stale.status, 1, '内容变了 --check 要说过期');
  assert.match(stale.stdout, /过期 PROGRESS\.md/);
  assert.equal(run('export', '--project', p.key).status, 0);
  assert.equal(run('export', '--check', '--project', p.key).status, 0, '导出后 check 要回到新鲜');

  fs.rmSync(base, { recursive: true, force: true });
});

test('用量：同一回复只算一次，没上报不记 0，注入与回读分开，缓存只补增量', () => {
  const base = fixture('usage');
  const home = `${base}/home`;
  const qdir = `${home}/.qoder/projects/proj`;
  const cndir = `${home}/.qoder-cn/projects/proj`;
  const cdir = `${home}/.claude/projects/proj`;
  const wdir = `${home}/.workbuddy/projects/proj`;
  const xdir = `${home}/.codex/sessions/2026/11/13`;
  for (const d of [qdir, cndir, cdir, wdir, xdir, `${base}/store/sess1`]) fs.mkdirSync(d, { recursive: true });

  // Qoder：token 全 0，只有 credits；同一 request_id 出现两次只算一次。
  const qline = (request, credits, ratio) => JSON.stringify({
    type: 'assistant', message: { id: `m-${request}`, model: 'qfmodel' },
    usage: { request_id: request, input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, credits, context_usage_ratio: ratio },
  }) + '\n';
  fs.writeFileSync(`${qdir}/q1.jsonl`, qline('r1', 1.5, 0.5) + qline('r1', 1.5, 0.5) + qline('r2', 2, 0.9));
  fs.writeFileSync(`${cndir}/cn1.jsonl`, qline('cn-r1', 0.5, 0.3) + qline('cn-r1', 0.5, 0.3) + qline('cn-r2', 1, 0.7));
  fs.mkdirSync(`${cndir}/subagents`);
  fs.writeFileSync(`${cndir}/subagents/child.jsonl`, qline('cn-sub', 0.25, 0.8));

  // Claude：同一 message.id 的两条记录带同一份 usage，只能计一次。
  const cline = (id, input, output, cache) => JSON.stringify({ type: 'assistant', message: { id, model: 'deepseek-flash', usage: { input_tokens: input, output_tokens: output, cache_read_input_tokens: cache, cache_creation_input_tokens: 0 } } }) + '\n';
  const cfile = `${cdir}/c1.jsonl`;
  fs.writeFileSync(cfile, cline('c1', 100, 10, 50) + cline('c1', 100, 10, 50) + cline('c2', 200, 20, 0));

  // WorkBuddy：prompt_tokens 含缓存；未缓存输入用 prompt_cache_miss_tokens。
  const wline = (id, prompt, hit, miss, out, think) => JSON.stringify({
    type: 'function_call', id,
    providerData: { messageId: id, requestModelName: 'Hy3', rawUsage: { prompt_tokens: prompt, completion_tokens: out, prompt_cache_hit_tokens: hit, prompt_cache_miss_tokens: miss, prompt_cache_write_tokens: 0, completion_tokens_details: { reasoning_tokens: think } } },
  }) + '\n';
  fs.writeFileSync(`${wdir}/w1.jsonl`, wline('w1', 100, 40, 60, 5, 2) + wline('w1', 100, 40, 60, 5, 2) + wline('w2', 50, 0, 50, 7, 0));

  // Codex：本机这版没有 token_count——要写未上报，不能写 0。
  fs.writeFileSync(`${xdir}/rollout-2026-11-13T00-00-00-codex1.jsonl`,
    JSON.stringify({ type: 'session_meta', payload: { id: 'codex1', cwd: 'D:/codex-proj' } }) + '\n'
    + JSON.stringify({ type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'hi' }] } }) + '\n');

  // 注入探针：只认 action=inject 且 tokens>0；别的动作与 0 token 不计数。
  fs.writeFileSync(`${base}/hook-probe.jsonl`, [
    { ts: '2026-11-13T00:00:01.000Z', action: 'inject', event: 'SessionStart', session: 'q1', tokens: 1000, truncated: true, source: 'compact' },
    { ts: '2026-11-13T00:00:02.000Z', action: 'inject', event: 'PostCompact', session: 'q1', tokens: 2000, truncated: false, source: 'compact' },
    { ts: '2026-11-13T00:00:03.000Z', action: 'dedupe', event: 'SessionStart', session: 'q1', tokens: 999 },
    { ts: '2026-11-13T00:00:04.000Z', action: 'inject', event: 'Stop', session: 'q1', tokens: 0 },
  ].map((x) => JSON.stringify(x)).join('\n') + '\n');

  // 回读 trace：按操作汇总。
  fs.writeFileSync(`${base}/store/sess1/trace.jsonl`, [
    { ts: '2026-11-13T00:00:01.000Z', op: 'steps', tokens: 500 },
    { ts: '2026-11-13T00:00:02.000Z', op: 'body', tokens: 300 },
    { ts: '2026-11-13T00:00:03.000Z', op: 'notes', tokens: 0 },
  ].map((x) => JSON.stringify(x)).join('\n') + '\n');

  const saved = { home: process.env.CONVLEDGER_USAGE_HOME, db: process.env.CONVLEDGER_OPENCODE_DB, codex: process.env.CONVLEDGER_CODEX_SRC, cn: process.env.QODER_CN_CONFIG_DIR };
  process.env.CONVLEDGER_USAGE_HOME = home;
  process.env.CONVLEDGER_OPENCODE_DB = `${base}/missing-opencode.db`;
  process.env.CONVLEDGER_CODEX_SRC = `${home}/.codex/sessions`;
  process.env.QODER_CN_CONFIG_DIR = `${home}/.qoder-cn`;
  try {
    const store = `${base}/store`;
    const r = usageReport(store);
    const src = Object.fromEntries(r.sources.map((s) => [s.id, s]));

    assert.equal(src.qoder.tokens, null, 'Qoder 的 token 全 0 时必须写未上报，不能写 0 token');
    assert.match(src.qoder.reason, /token 字段全为 0/, '未上报要给出为什么');
    assert.equal(src.qoder.credits, 3.5, '同一 request_id 的 credits 被重复加了');
    assert.equal(src.qoder.events, 2, '同一 request_id 出现两次只该算一次请求');
    assert.equal(src.qoder.contextPeak, 0.9);

    assert.equal(src['qoder-cn'].tokens, null, 'Qoder CN 同样只上报 credits，不能把 0 token 当实报');
    assert.match(src['qoder-cn'].reason, /Qoder CN/);
    assert.equal(src['qoder-cn'].credits, 1.75, 'Qoder CN 主会话与子代理按父会话归因，同一请求去重');
    assert.equal(src['qoder-cn'].events, 3);
    assert.equal(src['qoder-cn'].contextPeak, 0.8);

    assert.equal(src['claude-code'].tokens.input, 300, '同一 message.id 的 usage 被重复加了');
    assert.equal(src['claude-code'].tokens.cacheRead, 50);
    assert.equal(src['claude-code'].tokens.output, 30);
    assert.equal(src['claude-code'].total, 330, '真实用量不含缓存命中');
    assert.equal(src['claude-code'].all, 380, '含缓存的全部量单列为 all');
    assert.equal(src['claude-code'].events, 2);

    assert.equal(src.workbuddy.tokens.input, 110, '未缓存输入要用 miss，不是 prompt 全量');
    assert.equal(src.workbuddy.tokens.cacheRead, 40);
    assert.equal(src.workbuddy.tokens.output, 12);
    assert.equal(src.workbuddy.tokens.reasoning, 2, '推理 token 单列，不重复加进 total');
    assert.equal(src.workbuddy.total, 122, '真实 = 未缓存输入 + 输出（缓存命中不计）');
    assert.equal(src.workbuddy.all, 162, '含缓存的全量只作参考');

    assert.equal(src.codex.tokens, null, '没有 token_count 的 Codex 必须写未上报');
    assert.match(src.codex.reason, /token_count/);
    assert.equal(src.opencode.tokens, null, '读不到的库要写原因，不能写 0');
    assert.match(src.opencode.reason, /没有 OpenCode 库/);

    assert.equal(r.totals.total, 452, '真实总量只加有上报的两家（Claude 330 + WorkBuddy 122），缓存命中不计');
    assert.equal(r.totals.all, 542, '含缓存的全量只作参考');
    assert.equal(r.totals.cacheRead, 90, '缓存命中单列，不进入真实合计');
    assert.equal(r.totals.reportingSources, 2, '只有 token 来源计入上报来源数，credits 单列');
    assert.equal(r.totals.missingSources, 4, '未上报 token 的来源也要数出来');
    assert.equal(r.totals.credits, 5.25);

    assert.equal(r.injections.count, 2, '只有 action=inject 且 tokens>0 才算注入');
    assert.equal(r.injections.tokens, 3000);
    assert.equal(r.injections.max, 2000);
    assert.equal(r.injections.truncated, 1);
    assert.equal(r.injections.bySession[0].session, 'q1', '注入要能按会话聚合');
    assert.equal(r.injections.recent.length, 2, '每条注入都要留在明细里');

    assert.equal(r.readback.count, 2, '0 token 的回读不该计数');
    assert.equal(r.readback.tokens, 800);
    assert.deepEqual(r.readback.byOp.map((x) => x.op), ['steps', 'body'], '回读按 token 从大到小');

    assert.ok(fs.existsSync(`${base}/usage-cache.json`), '用量缓存要落在 store 旁边，下次只补增量');
    const before = r.scanned.hostFiles;
    fs.appendFileSync(cfile, cline('c3', 50, 5, 0));
    const r2 = usageReport(store);
    const src2 = Object.fromEntries(r2.sources.map((s) => [s.id, s]));
    assert.equal(r2.scanned.hostFiles, before, '文件数没变');
    assert.equal(src2['claude-code'].tokens.input, 350, '追加一行后只补增量，结果要和全量扫描一致');
    assert.equal(src2['claude-code'].tokens.output, 35);
    assert.equal(r2.totals.total, 507, '增量后真实总量要跟着长（Claude 385 + WorkBuddy 122）');
    assert.equal(r2.totals.all, 597, '含缓存的全量也跟着长');
    const r3 = usageReport(store, { force: true });
    const src3 = Object.fromEntries(r3.sources.map((s) => [s.id, s]));
    assert.equal(src3['claude-code'].tokens.input, 350, '--refresh 全量重扫也要得到同一结果');

    // CLI：跨会话只读，不要求 --session。
    const cli = new URL('../bin/convledger.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/\\/g, '/');
    const env = { ...process.env };
    const jsonRun = spawnSync(process.execPath, [cli, 'usage', '--json', '--store', store], { encoding: 'utf8', env });
    assert.equal(jsonRun.status, 0, jsonRun.stderr || jsonRun.stdout);
    const parsed = JSON.parse(jsonRun.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.sources.length, 6);
    assert.equal(parsed.totals.total, 507);
    assert.equal(parsed.totals.all, 597);
    const textRun = spawnSync(process.execPath, [cli, 'usage', '--store', store], { encoding: 'utf8', env });
    assert.equal(textRun.status, 0, textRun.stderr);
    assert.match(textRun.stdout, /Qoder：.*未上报/, '文本回执也要写明未上报');
    assert.match(textRun.stdout, /Qoder CN：.*credits 1\.75/, 'Qoder CN 独立展示 credits，不并入 Qoder');
    assert.match(textRun.stdout, /真实 507/, '文本回执只报真实用量');
    assert.match(textRun.stdout, /缓存命中 90（不计）/, '缓存命中单列并注明不计');
    assert.match(textRun.stdout, /credits 5\.25/);
    const helpRun = spawnSync(process.execPath, [cli, 'help'], { encoding: 'utf8', env });
    assert.match(helpRun.stdout, /convledger usage/, '帮助里要有 usage');
  } finally {
    for (const [k, v] of [['CONVLEDGER_USAGE_HOME', saved.home], ['CONVLEDGER_OPENCODE_DB', saved.db], ['CONVLEDGER_CODEX_SRC', saved.codex], ['QODER_CN_CONFIG_DIR', saved.cn]]) {
      if (v == null) delete process.env[k]; else process.env[k] = v;
    }
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('工具归因：后台整段、回填后首个调用、工具回合分开，普通对话不计', () => {
  const base = fixture('usage-attrib');
  const home = `${base}/home`;
  const wdir = `${home}/.workbuddy/projects/proj`;
  const qdir = `${home}/.qoder/projects/proj`;
  const cndir = `${home}/.qoder-cn/projects/proj`;
  for (const d of [wdir, qdir, cndir, `${base}/store`]) fs.mkdirSync(d, { recursive: true });
  const at = (s) => Date.UTC(2026, 10, 13, 0, 0, s);

  const human = (text, s) => JSON.stringify({ type: 'message', role: 'user', content: [{ type: 'input_text', text }], timestamp: at(s) }) + '\n';
  const call = (id, miss, out, s, name, args) => JSON.stringify({
    type: 'function_call', name, arguments: args, timestamp: at(s),
    providerData: {
      messageId: id, requestModelName: 'Hy3',
      rawUsage: { prompt_tokens: miss, completion_tokens: out, prompt_cache_hit_tokens: 0, prompt_cache_miss_tokens: miss, prompt_cache_write_tokens: 0, completion_tokens_details: { reasoning_tokens: 0 } },
    },
  }) + '\n';
  // 同一真人回合：先调 convledger，再另一次普通工具调用——两次模型调用都算工具回合。
  fs.writeFileSync(`${wdir}/w-tool.jsonl`,
    human('请补账', 0) + call('m1', 100, 10, 1, 'Bash', '{"command":"node D:/x/tool/bin/convledger.mjs sync --prepare"}')
    + call('m2', 50, 5, 2, 'Read', '{"file_path":"D:/x/PROGRESS.md"}')
    + human('普通聊天', 10) + call('m3', 80, 8, 11, 'Read', '{"file_path":"D:/x/readme.md"}'));
  // 后台收尾会话：整段都算工具用量，哪怕这次调用没有 convledger 字样。
  fs.writeFileSync(`${wdir}/w-bg.jsonl`, human('后台收尾', 0) + call('b1', 30, 3, 1, 'Read', '{"file_path":"D:/x/PROGRESS.md"}'));
  fs.writeFileSync(`${base}/store/internal-sessions.json`, JSON.stringify({ sids: { 'w-bg': { at: '2026-11-13T00:00:00.000Z' } } }));
  // Qoder 只有 credits：同一工具回合内的两次请求都要算进工具相关 credits。
  const qline = (id, credits, s, tool) => JSON.stringify({
    type: 'assistant', timestamp: new Date(at(s)).toISOString(),
    message: {
      id, model: 'dfmodel',
      content: tool ? [{ type: 'tool_use', name: 'Bash', input: { command: 'node D:/x/tool/bin/convledger.mjs progress' } }] : [{ type: 'text', text: 'ok' }],
    },
    usage: { request_id: id, input_tokens: 0, output_tokens: 0, credits, context_usage_ratio: 0.2 },
  }) + '\n';
  const qhuman = JSON.stringify({ type: 'user', timestamp: new Date(at(0)).toISOString(), humanInput: { text: '补账', mode: 'prompt' }, message: { content: [{ type: 'text', text: '补账' }] } }) + '\n';
  fs.writeFileSync(`${qdir}/q-tool.jsonl`, qhuman + qline('r1', 2, 1, true) + qline('r2', 1, 2, false) + qhuman + qline('r3', 0.5, 11, false));
  fs.writeFileSync(`${cndir}/cn-tool.jsonl`, qhuman + qline('cn-r1', 2, 1, true) + qline('cn-r2', 1, 2, false) + qhuman + qline('cn-r3', 0.25, 11, false));
  // 回填探针：0.5 秒后第一个模型调用是 m1，回填实际用量就是 m1 的真实用量。
  fs.writeFileSync(`${base}/hook-probe.jsonl`, [
    { ts: new Date(at(0) + 500).toISOString(), action: 'inject', event: 'SessionStart', session: 'w-tool', tokens: 100 },
    { ts: new Date(at(0) + 500).toISOString(), action: 'inject', event: 'SessionStart', session: 'cn-tool', tokens: 100 },
  ].map((x) => JSON.stringify(x)).join('\n') + '\n');

  const saved = { home: process.env.CONVLEDGER_USAGE_HOME, db: process.env.CONVLEDGER_OPENCODE_DB, codex: process.env.CONVLEDGER_CODEX_SRC, cn: process.env.QODER_CN_CONFIG_DIR };
  process.env.CONVLEDGER_USAGE_HOME = home;
  process.env.CONVLEDGER_OPENCODE_DB = `${base}/missing-opencode.db`;
  process.env.CONVLEDGER_CODEX_SRC = `${home}/.codex/sessions`;
  process.env.QODER_CN_CONFIG_DIR = `${home}/.qoder-cn`;
  try {
    const r = usageReport(`${base}/store`);
    const tool = r.totals.tool;
    assert.equal(tool.injection.real, 110, '回填实际用量是注入后第一个模型调用（m1）');
    assert.equal(tool.injection.events, 2);
    assert.equal(tool.injection.unmatched, 0);
    assert.equal(tool.injection.credits, 2, 'Qoder CN 注入后首个调用按 credits 归因');
    assert.equal(tool.background.real, 33, '后台会话整段都算工具用量');
    assert.deepEqual([tool.background.sessions, tool.background.calls], [1, 1]);
    assert.equal(tool.turns.real, 55, '同一回合里工具调用之后的模型调用也算工具回合；m1 已归回填，不再重复');
    assert.equal(tool.turns.turnCount, 3, 'WorkBuddy、Qoder 与 Qoder CN 各一个工具回合');
    assert.equal(tool.ordinary.real, 88, '没用本工具的普通对话不计数');
    assert.equal(tool.totalReal, 198, '工具相关 = 后台 33 + 回填 110 + 工具回合 55');
    assert.equal(tool.background.credits, 0);
    assert.ok(Math.abs(tool.turns.credits - 4) < 1e-9, `两个 Qoder 宿主各 1 credits 工具回合，共 4，实际 ${tool.turns.credits}`);
    assert.ok(Math.abs(tool.ordinary.credits - 0.75) < 1e-9, '普通对话的 credits 不进工具相关');
    assert.ok(Math.abs(tool.totalCredits - 6) < 1e-9, `工具 credits 应为回填 2 + 工具回合 4，实际 ${tool.totalCredits}`);

    const w = r.sources.find((s) => s.id === 'workbuddy');
    assert.deepEqual([w.toolReal, w.backgroundReal, w.injectionReal, w.turnReal, w.ordinaryReal], [198, 33, 110, 55, 88]);
    const q = r.sources.find((s) => s.id === 'qoder');
    assert.ok(Math.abs(q.toolCredits - 3) < 1e-9, 'Qoder 工具相关 credits 只算工具回合');
    const cn = r.sources.find((s) => s.id === 'qoder-cn');
    assert.deepEqual([cn.toolCredits, cn.injectionReal, cn.ordinaryReal], [3, 0, 0], 'Qoder CN 工具 credits 含回填 2 与工具回合 1，不并入 Qoder');
    assert.equal(r.injections.recent.find((x) => x.session === 'cn-tool').credits, 2, 'Qoder CN 注入调用不再未匹配');

    const wt = r.sessions.find((s) => s.id === 'w-tool');
    assert.deepEqual([wt.toolReal, wt.toolTurns, wt.toolCalls], [165, 1, 1], '会话级工具用量 = 回填 + 工具回合');
    assert.equal(r.sessions.find((s) => s.id === 'w-bg').toolReal, 33);

    const cli = new URL('../bin/convledger.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/\\/g, '/');
    const text = spawnSync(process.execPath, [cli, 'usage', '--store', `${base}/store`], { encoding: 'utf8', env: { ...process.env } });
    assert.equal(text.status, 0, text.stderr);
    assert.match(text.stdout, /工具相关真实 198 tok · 后台 33 · 回填 110 · 工具回合 55 · 普通对话 88（不计）/);
  } finally {
    for (const [k, v] of [['CONVLEDGER_USAGE_HOME', saved.home], ['CONVLEDGER_OPENCODE_DB', saved.db], ['CONVLEDGER_CODEX_SRC', saved.codex], ['QODER_CN_CONFIG_DIR', saved.cn]]) {
      if (v == null) delete process.env[k]; else process.env[k] = v;
    }
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('写身份：歧义、错项目、没有 cwd 都是拒绝，不是猜（L1.1 / A05 A08）', () => {
  const base = fixture('identity');
  const A = '12345678-aaaa-0000-0000-000000000000';
  const B = '12345678-bbbb-0000-0000-000000000000';
  const C = 'cccc9999-0000-0000-0000-000000000000';
  const sessions = [
    { sessionId: A, runner: 'qoder', file: '', cwd: 'D:/work/a', mtime: '2026-10-02T00:00:00.000Z' },
    { sessionId: B, runner: 'qoder', file: '', cwd: 'D:/work/a', mtime: '2026-10-01T00:00:00.000Z' },
    { sessionId: C, runner: 'qoder', file: '', cwd: 'D:/work/c', mtime: '2026-09-30T00:00:00.000Z' },
  ];
  const r1 = resolveWriteTarget({ root: base, cwd: 'D:/work/a', session: '12345678', sessions });
  assert.equal(r1.ok, false);
  assert.equal(r1.code, 'ambiguous-session', '同前缀两段会话必须拒绝，不能取第一个');
  assert.equal(r1.candidates.length, 2);

  const r2 = resolveWriteTarget({ root: base, cwd: 'D:/work/a', session: A, sessions });
  assert.equal(r2.ok, true, r2.error);
  assert.equal(r2.sessionId, A, '完整 id 即使与前缀重复也要精确命中');
  assert.equal(r2.projectKey, projectKey('D:/work/a'));
  assert.equal(r2.sourceMode, 'source');

  assert.equal(resolveWriteTarget({ root: base, cwd: 'D:/work/a', sessions }).code, 'no-session');
  assert.equal(resolveWriteTarget({ root: base, cwd: 'D:/work/a', session: '1234', sessions }).code, 'short-prefix');
  const wrong = resolveWriteTarget({ root: base, cwd: 'D:/work/a', session: C, sessions });
  assert.equal(wrong.code, 'project-mismatch', '会话属于 D:/work/c，不能写进 D:/work/a 的项目');
  assert.equal(resolveWriteTarget({ root: base, cwd: 'D:/work/a', session: 'ffff0000', sessions }).code, 'no-such-session');

  // 源被运行器清掉、账本还在：允许写，但必须声明读自归档
  fs.mkdirSync(`${base}/${C}`, { recursive: true });
  fs.writeFileSync(`${base}/${C}/ledger.json`, JSON.stringify({ sessionId: C, cwd: 'D:/work/c', segments: [] }));
  const kept = resolveWriteTarget({ root: base, cwd: 'D:/work/c', session: 'cccc9999', sessions: sessions.filter((s) => s.sessionId !== C) });
  assert.equal(kept.ok, true, kept.error);
  assert.equal(kept.sourceMode, 'archived', '源没了仍认账本，但来源要标 archived');
  assert.equal(kept.indexed, true);
  fs.rmSync(base, { recursive: true, force: true });
});

test('冻结区间：完整换行与完整哈希，改写/截断/坏行都拒绝（L1.2 / A09 A20）', () => {
  const base = fixture('freeze');
  const file = `${base}/sess.jsonl`;
  const l1 = JSON.stringify({ type: 'user', uuid: 'u1', message: { content: [{ type: 'text', text: '第一句中文，跨缓冲区也不许切在字符中间' }] } });
  const l2 = JSON.stringify({ type: 'assistant', uuid: 'u2', message: { content: [{ type: 'text', text: '第二句' }] } }) + '\r';
  const l3 = JSON.stringify({ type: 'user', uuid: 'u3', message: { content: [{ type: 'text', text: '第三句' }] } });
  fs.writeFileSync(file, `${l1}\n${l2}\n${l3}\n`);
  const ledger = { sourceFile: file, runner: 'qoder' };

  const f1 = freezeSource(ledger);
  assert.equal(f1.ok, true, f1.error);
  assert.equal(f1.toByte, fs.statSync(file).size, '冻结到最后一个完整换行');
  assert.equal(f1.records.length, 3);
  assert.equal(f1.batchSha256.length, 64, '快照证据要用完整 SHA-256，不能拿 12 位短哈希冒充');
  assert.equal(f1.prefixSha256.length, 64);
  assert.equal(f1.records[1].type, 'assistant', 'CRLF 行照样可解析');
  assert.equal(f1.records[2].uuid, 'u3');
  assert.equal(f1.halfLine.bytes, 0);

  // 追加一条完整行 + 一条半行：只消费完整的那条
  const l4 = JSON.stringify({ type: 'assistant', uuid: 'u4', message: { content: [{ type: 'text', text: '第四句' }] } });
  fs.appendFileSync(file, `${l4}\n{"type":"user","uuid":"u5","message":{"content":[{"type":"te`);
  const f2 = freezeSource(ledger, { fromByte: f1.toByte });
  assert.equal(f2.ok, true, f2.error);
  assert.equal(f2.records.length, 1, '半行不能被消费');
  assert.ok(f2.halfLine.bytes > 0);
  assert.equal(f2.fromLine, 4, '续批的行号接着上一批');

  const v1 = verifyFrozen(f1, { ledger });
  assert.equal(v1.ok, true, v1.code);
  assert.ok(v1.appendedBytes > 0, '追加是正常增长，不算改写');

  // 区间内改写：同一偏移换一个字节
  const buf = fs.readFileSync(file);
  const at = f1.records[0].fromByte + 10;
  const swapped = Buffer.from(buf);
  swapped[at] = swapped[at] === 0x61 ? 0x62 : 0x61;
  fs.writeFileSync(file, swapped);
  assert.equal(verifyFrozen(f1, { ledger }).code, 'range-rewritten', '冻结区间被改写必须拒绝');
  assert.equal(freezeSource(ledger, { fromByte: f1.toByte + 3 }).code, 'misaligned', '不在行首的位置不能当检查点');

  // 前缀改写：上一批之前的内容变了
  fs.writeFileSync(file, `${l1}\n${l2}\n${l3}\n${l4}\n`);
  const f3 = freezeSource(ledger, { fromByte: Buffer.byteLength(`${l1}\n${l2}\n`) });
  const prefixSwapped = fs.readFileSync(file, 'utf8').replace('第一句中文', '第一句英文');
  fs.writeFileSync(file, prefixSwapped);
  assert.equal(verifyFrozen(f3, { ledger }).code, 'prefix-rewritten', '已消费前缀被改写必须拒绝');

  // 截断：源比检查点还短
  fs.writeFileSync(file, `${l1}\n`);
  assert.equal(verifyFrozen(f3, { ledger }).code, 'truncated');

  // 完整但解析失败的行：阻塞材料，不当空数据跳过
  fs.writeFileSync(file, `${l1}\n{这不是 json}\n`);
  const bad = freezeSource(ledger);
  assert.equal(bad.ok, false);
  assert.equal(bad.badLines.length, 1);
  assert.equal(bad.badLines[0].line, 2);
  assert.match(bad.error, /阻塞材料/);

  const gone = freezeSource({ sourceFile: `${base}/nope.jsonl`, runner: 'qoder' });
  assert.equal(gone.code, 'source-missing');
  fs.rmSync(base, { recursive: true, force: true });
});

test('晚到的工具回执补进原调用，重复与孤立回执都不丢（L1.3 / A10 A18）', () => {
  const rec = (line, blocks, uuid) => ({ __line: line, uuid, message: { content: blocks } });
  const batch1 = associateTools([
    rec(1, [{ type: 'tool_use', id: 'c1', name: 'Bash', input: {} }], 'u1'),
    rec(2, [{ type: 'tool_use', id: 'c2', name: 'Read', input: {} }], 'u2'),
  ]);
  assert.equal(batch1.pending.length, 2);

  const state1 = mergePending(null, batch1, { sessionId: 's1' }).state;
  assert.equal(state1.calls.length, 2);

  // 第二批：c1 的结果晚到；另有一条重复回执和一条找不到调用的回执
  const batch2 = associateTools([
    rec(9, [{ type: 'tool_result', tool_use_id: 'c1', content: 'ok' }], 'u3'),
    rec(10, [{ type: 'tool_result', tool_use_id: 'c1', content: 'ok again' }], 'u4'),
    rec(11, [{ type: 'tool_result', tool_use_id: 'c9', content: '来自子任务' }], 'u5'),
  ]);
  assert.equal(batch2.orphans.length, 2, '本批内 c1 的重复回执记重复、c9 找不到调用——两条孤立');
  assert.equal(batch2.duplicates.length, 1, '同一调用的第二条回执是重复，不是新证据');
  const merged = mergePending(state1, batch2, { sessionId: 's1' });
  assert.deepEqual(merged.resolved.map((r) => r.id), ['c1'], '晚到的回执要补进原调用');
  assert.equal(merged.state.calls.length, 1, 'c2 仍未决');
  assert.equal(merged.state.calls[0].id, 'c2');
  assert.equal(merged.state.orphans.length, 1, '找不到调用的回执保留待关联，重复的两条不重复记');
  assert.equal(merged.state.results.filter((r) => r.id === 'c1').length, 1, '同一调用的回执只记一次');

  const root = fixture('pending');
  writePending(root, 's1', merged.state);
  const back = readPending(root, 's1');
  assert.deepEqual(back.calls.map((c) => c.id), ['c2']);
  fs.writeFileSync(`${root}/s1/pending-calls.json`, '{oops');
  assert.deepEqual(readPending(root, 's1').calls, [], '坏文件当空表读，但不能覆盖它');

  assert.equal(isMaintenanceCall({ name: 'Bash', arg: 'echo convledger sync' }), false, '提到名字不算维护回执');
  assert.equal(isMaintenanceCall({ name: 'Bash', arg: 'node D:/tool/bin/convledger.mjs sync --prepare' }), true, '维护调用按命令形状认');
  assert.equal(isMaintenanceCall({ name: 'Write', arg: 'convledger.mjs sync' }), false, '不是命令调用就不算维护回执');
  fs.rmSync(root, { recursive: true, force: true });
});

test('项目任务：done 必须被验收撑住，范围/取消/建议分开算（L2.1 / A01–A05 A23）', () => {
  const st = createState('p-test');
  st.milestones.push({ id: 'PM001', short: '骨架', title: '骨架', goal: '把结构立起来', scopeBasis: { kind: 'approved-plan' } });
  const task = (id, extra) => ({
    id, revision: 1, milestoneId: 'PM001', dependsOn: [], scopeBasis: { kind: 'user-request', ref: 'R1' },
    short: `任务${id.slice(-1)}`, title: `任务${id.slice(-1)}`, goal: 'g', status: 'planned',
    result: null, remaining: null, blocker: null, nextAction: null, acceptance: [], evidence: [], actor: 'a', sourceSessions: ['s1'],
    occurredAt: null, recordedAt: '2026-10-28T00:00:00.000Z', ...extra,
  });
  st.tasks.push(task('PT001', {
    status: 'done', result: '骨架已建',
    acceptance: [{ id: 'A1', condition: '自测通过', required: true, kind: 'test', result: 'pass', verifier: 'selftest', targetVersion: 'v1', evidence: [{ ref: 'selftest', version: 'v1' }] }],
  }));
  const ok = validateState(st);
  assert.equal(ok.ok, true, ok.errors.join(' | '));
  assert.equal(effectiveStatus(st.tasks[0]).status, 'done');
  assert.equal(counts(st).project.done, 1);

  // 验收证据失效：保留历史，但当前不再是 done，也退出完成计数
  st.tasks[0].acceptance[0].stale = true;
  assert.equal(effectiveStatus(st.tasks[0]).status, 'unknown');
  assert.match(effectiveStatus(st.tasks[0]).reason, /acceptance-stale/);
  assert.equal(counts(st).project.done, 0, '证据失效的完成不能继续算完成');
  assert.equal(counts(st).project.inScope, 1, '它仍在范围内，只是不算完成');
  st.tasks[0].acceptance[0].stale = false;

  // 标完成但没有验收 / 有验收但没证据：当场拒绝
  assert.ok(validateTask(task('PT009', { status: 'done', acceptance: [] }), { milestones: st.milestones }).some((e) => /没有任何必做验收/.test(e)));
  assert.ok(validateTask(task('PT009', { status: 'done', acceptance: [{ id: 'A1', condition: 'x', kind: 'test', result: 'pass', evidence: [] }] }), { milestones: st.milestones }).some((e) => /通过却没有证据/.test(e)));
  assert.ok(validateTask(task('PT009', { status: 'done', acceptance: [{ id: 'A1', condition: 'x', kind: 'test', result: 'waived', evidence: [] }] }), { milestones: st.milestones }).some((e) => /豁免必须指向用户原话/.test(e)));

  // 范围：模型建议不进分母；取消不计完成；受阻要写阻塞条件；同名任务允许
  st.tasks.push(task('PT002', { short: '同名任务', status: 'active', scopeBasis: { kind: 'model-suggestion', ref: null } }));
  st.tasks.push(task('PT003', { short: '同名任务', status: 'active' }));
  st.tasks.push(task('PT004', { status: 'cancelled', cancelledBy: '用户取消' }));
  const c = counts(st);
  assert.equal(c.project.inScope, 2, '模型建议与取消都不在分母里');
  assert.equal(c.scopeUnknown, 0);
  assert.deepEqual(c.scopeCounts, { 'in-scope': 2, suggested: 1, cancelled: 1, unknown: 0, completionRate: 50 });
  // 建议任务做完也不许进分子：以前 done 落进 else-if，一条建议任务能顶出「完成 49 / 纳入范围 48」
  const sug = st.tasks.find((x) => x.id === 'PT002');
  sug.status = 'done'; sug.result = '建议任务做完了';
  sug.acceptance = [{ id: 'A1', condition: '自测通过', required: true, kind: 'test', result: 'pass', verifier: 'selftest', targetVersion: 'v1', evidence: [{ ref: 'selftest', version: 'v1' }] }];
  assert.equal(counts(st).project.done, 1, '范围外的建议任务不能进完成数（这 1 条是范围内的 PT001）');
  assert.equal(counts(st).project.inScope, 2, '它做完也不该进分母');
  assert.ok(validateTask(task('PT009', { status: 'blocked' }), { milestones: st.milestones }).some((e) => /没写阻塞条件/.test(e)));

  // 依赖：自环与环都拒绝
  st.tasks.push(task('PT005', { dependsOn: ['PT006'], status: 'planned' }));
  st.tasks.push(task('PT006', { dependsOn: ['PT005'], status: 'planned' }));
  assert.deepEqual([...new Set(dependencyCycle(st.tasks))].sort(), ['PT005', 'PT006'], '环上的每个任务都要被点名');
  assert.ok(validateState(st).errors.some((e) => /依赖成环/.test(e)));
  st.tasks = st.tasks.filter((t) => !['PT005', 'PT006'].includes(t.id));

  const v = projectView(st);
  assert.equal(v.tasks.length, 4);
  assert.equal(v.tasks.find((t) => t.id === 'PT001').status, 'done');
});

test('D1.5：缺失范围归未知，建议/取消/未知不污染完成率与下一步', () => {
  const st = createState('p-d15-scope');
  st.milestones.push({ id: 'PM001', short: '范围', title: '范围', goal: '', scopeBasis: { kind: 'approved-plan' } });
  const task = (id, extra = {}) => ({ id, milestoneId: 'PM001', short: id, title: id, status: 'active', dependsOn: [], acceptance: [], evidence: [], nextAction: '执行', ...extra });
  st.tasks = [
    task('PT001', { scopeBasis: { kind: 'approved-plan' }, status: 'done', acceptance: [{ id: 'A1', condition: '通过', kind: 'test', result: 'pass', evidence: [{ ref: 'test' }] }] }),
    task('PT002', { scopeBasis: { kind: 'user-request' }, scope: 'suggested' }),
    task('PT003', { status: 'cancelled', cancelledBy: '用户取消' }),
    task('PT004', { scopeBasis: null }),
    task('PT005', { scopeBasis: { kind: 'approved-plan' }, status: 'planned', dependsOn: ['PT002'] }),
  ];
  const view = projectView(st);
  assert.deepEqual(view.scopeCounts, { 'in-scope': 2, suggested: 1, cancelled: 1, unknown: 1, completionRate: 50 });
  assert.equal(view.tasks.find((t) => t.id === 'PT004').scope, 'unknown');
  const f = projectContextFixture('d15-scope-next');
  try {
    f.state.tasks = st.tasks;
    writeState(f.root, f.key, f.state);
    const context = buildProjectContext({ root: f.root, project: f.project });
    assert.equal(context.counts.done, 1);
    assert.equal(context.counts.inScope, 2);
    assert.deepEqual(context.plan.scopeCounts, view.scopeCounts);
    assert.equal(context.plan.next.taskId, 'PT005', '未知任务不能抢下一步，范围外依赖也不能卡住承诺任务');
    assert.equal(context.plan.outOfScope.length, 1);
  } finally { fs.rmSync(f.base, { recursive: true, force: true }); }
});

test('项目读模型：字段状态、建议计数与 CLI 投影同源，来源可回读', () => {
  const base = fixture('project-read-contract');
  const root = `${base}/store`, repo = `${base}/repo`;
  fs.mkdirSync(repo, { recursive: true });
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
  const sid = 'contractsession0001';
  const file = `${base}/${sid}.jsonl`;
  fs.writeFileSync(file, synthLines(sid, 2, repo));
  writeStore(root, build(file, { storeRoot: root }));
  const key = projectKey(repo), state = createState(key);
  state.milestones.push({ id: 'PM001', short: '读模型', title: '读模型', goal: '三端一致', scopeBasis: { kind: 'approved-plan' } });
  const task = (id, extra = {}) => ({
    id, revision: 1, milestoneId: 'PM001', dependsOn: [], scopeBasis: { kind: 'user-request', ref: '请求' },
    short: id, title: id, goal: '', status: 'active', result: null, remaining: null, blocker: null,
    acceptance: [], evidence: [], actor: null, sourceSessions: [sid], occurredAt: null, recordedAt: null, ...extra,
  });
  state.tasks.push(task('PT001', {
    acceptance: [{ id: 'A1', condition: '契约通过', required: true, kind: 'test', result: 'fail', evidence: [{ session: sid, line: 7, note: '回源行' }] }],
  }));
  state.tasks.push(task('PT002', { scopeBasis: { kind: 'model-suggestion' } }));
  state.tasks.push(task('PT003', { status: 'cancelled', cancelledBy: '用户取消' }));
  state.tasks.push(task('PT004', { status: 'done', acceptance: [{ id: 'A1', condition: '已失效', required: true, kind: 'test', result: 'pass', stale: true, evidence: [{ session: sid, line: 8 }] }] }));
  state.tasks.push(task('PT005', { status: 'done', scopeBasis: { kind: 'model-suggestion' }, acceptance: [{ id: 'A1', condition: '建议完成', required: true, kind: 'test', result: 'pass', evidence: [{ session: sid, line: 9 }] }] }));
  writeState(root, key, state);
  const view = projectView(readState(root, key).state), first = view.tasks.find((t) => t.id === 'PT001');
  assert.equal(first.fieldStates.actor, 'unknown');
  assert.equal(first.fieldStates.nextAction, 'missing');
  assert.equal(first.fieldStates.goal, 'missing');
  assert.equal(first.acceptance[0].fieldStates.verifier, 'missing');
  assert.equal(first.acceptance[0].fieldStates.targetVersion, 'missing');
  assert.equal(first.acceptance[0].fieldStates.waiver, 'missing');
  assert.deepEqual(first.acceptance[0].evidence, [{ session: sid, line: 7, note: '回源行' }]);
  assert.equal(first.focus.field, 'nextAction');
  assert.equal(view.tasks.find((t) => t.id === 'PT004').statusReason, 'acceptance-stale:A1');
  assert.equal(view.tasks.find((t) => t.id === 'PT004').focus.field, 'nextAction', '验收失效后退回 unknown，焦点不能仍指向 done 的结果');
  assert.deepEqual(view.counts.project, { inScope: 2, done: 0, active: 1, blocked: 0, awaiting: 0, unknown: 1, planned: 0, cancelled: 1 });
  assert.deepEqual(view.counts.milestones[0], { id: 'PM001', inScope: 2, done: 0, active: 1, blocked: 0, awaiting: 0, unknown: 1, planned: 0, cancelled: 1 });
  const cli = (args) => execFileSync(process.execPath, ['src/cli.mjs', ...args, '--store', root], { cwd: tools, encoding: 'utf8', maxBuffer: BIG_BUF });
  assert.deepEqual(JSON.parse(cli(['progress', '--project', key, '--json'])), JSON.parse(JSON.stringify(view)));
  const detail = cli(['progress', '--project', key, '--task', 'PT001']);
  assert.match(detail, /下一步：缺失/);
  assert.match(detail, /执行者：未知/);
  assert.match(detail, /A1 fail/);
  assert.match(detail, /核验 缺失/);
  assert.match(detail, /目标 缺失/);
  assert.match(detail, /convledger lines 7-7 --session contractsession0001/);

  const sourceKey = 'demo-source-project';
  fs.mkdirSync(path.dirname(stateFile(root, sourceKey)), { recursive: true });
  fs.writeFileSync(`${repo}/RULES.md`, '# 规则\n\n## 3. 先计划\n\n先出计划。\n');
  const sourceContext = {
    schema: 'convledger-project-context/1', mode: 'full', project: { key: sourceKey, root: repo, repo },
    revision: 0, full: '# 项目上下文\n', validation: { ok: true },
    sources: [{ id: 'D1', kind: 'doc', file: 'RULES.md', heading: '3. 先计划', hash: sha(fs.readFileSync(`${repo}/RULES.md`, 'utf8')), anchor: 'doc:RULES.md#3. 先计划' }, { id: 'X1', kind: 'mistake', anchor: 'project:P:mistake:M1' }],
  };
  writeProjectContextCache(root, sourceKey, sourceContext);
  const source = readProjectSource(root, sourceKey, 'D1');
  assert.equal(source.status, 200);
  assert.match(source.text, /先出计划/);
  assert.equal(readProjectSource(root, sourceKey, 'X1').status, 302, '非文档来源要直接跳到对应详情');
  assert.equal(readProjectSource(root, sourceKey, 'X1').location, '/app?view=mistakes');
  fs.appendFileSync(`${repo}/RULES.md`, '变化\n');
  assert.equal(readProjectSource(root, sourceKey, 'D1').status, 409, '文档变化后不能把旧哈希当当前正文');
  sourceContext.sources[0].file = '../outside.md';
  writeProjectContextCache(root, sourceKey, sourceContext);
  assert.equal(readProjectSource(root, sourceKey, 'D1').status, 400, '来源路径不能越出仓库');
  assert.equal(readProjectSource(root, sourceKey, 'D9').status, 404);

  const html = projectPageHtml(view, { key, name: '契约', context: { ...sourceContext, coverage: [{ id: 'where', question: '做到哪', status: 'ready', sources: ['D1', `P:PT001@r${view.revision}`] }] } });
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.doesNotThrow(() => new Function(scripts.at(-1)[1]));
  assert.match(scripts.at(-1)[1], /function evidenceLink/);
  assert.match(scripts.at(-1)[1], /\/source\//);
  assert.match(scripts.at(-1)[1], /Number\.isFinite\(c\[key\]\)/);
  assert.match(scripts.at(-1)[1], /row\.sources \|\| \[\]/);
  assert.match(scripts.at(-1)[1], /当前唯一下一步/, '计划建议与任务单选要在页面分开');
  assert.match(scripts.at(-1)[1], /范围外建议（不参与单选）/, '模型建议不能冒充当前下一步');
  for (const state of ['ready', 'partial', 'missing', 'conflicting', 'stale', 'unknown']) {
    assert.match(html, new RegExp(`\\.state-${state}`), `coverage 缺少 ${state} 展示`);
  }
  const hub = fs.readFileSync(new URL('../web/hub.js', import.meta.url), 'utf8');
  assert.doesNotMatch(hub, /c\.done \|\| 0|c\.inScope \|\| 0/, '项目卡缺失计数不能补成 0');
  assert.match(hub, /Number\.isFinite\(c\[k\]\)/, '项目卡要区分已知计数与未知');
  assert.match(hub, /状态读取失败/, '坏状态不能从项目清单静默消失');
  fs.rmSync(base, { recursive: true, force: true });
});

test('批次提交：同批重放不重复，异文/过期基准拒绝，崩在写盘前不落盘（L2.2–2.3 / A06 A11 A12）', () => {
  const root = fixture('state');
  const key = 'p-x';
  const apply = (s) => applyBatch(s, { taskChanges: [{ localKey: 't1', short: '任务一', status: 'planned', scopeBasis: { kind: 'user-request', ref: 'R1' } }] });

  const c1 = commitBatch(root, key, { batchId: 'b1', requestSha: 'r1', baseRevision: 0, apply });
  assert.equal(c1.replayed, false);
  assert.equal(c1.receipt.projectRevision, 1);
  assert.deepEqual(c1.receipt.newTasks, ['PT001']);

  const again = commitBatch(root, key, { batchId: 'b1', requestSha: 'r1', baseRevision: 0, apply });
  assert.equal(again.replayed, true, '同批同载荷重放要返回原回执');
  assert.equal(again.state.revision, 1);
  assert.equal(again.state.tasks.length, 1, '重放不能重复建任务');

  assert.throws(() => commitBatch(root, key, { batchId: 'b1', requestSha: 'r2', baseRevision: 0, apply }), (e) => e.code === 'conflict', '同批不同载荷必须冲突');
  assert.throws(() => commitBatch(root, key, { batchId: 'b2', requestSha: 'r2', baseRevision: 0, apply }), (e) => e.code === 'conflict', '基准版本过期必须冲突');

  // 崩溃注入：beforeWrite 抛错 → 状态与批次一起回到提交前
  assert.throws(() => commitBatch(root, key, { batchId: 'b3', requestSha: 'r3', baseRevision: 1, apply, beforeWrite: () => { throw new Error('boom'); } }));
  const after = readState(root, key).state;
  assert.equal(after.revision, 1, '崩在写盘前，revision 不能前进');
  assert.equal(after.tasks.length, 1);
  assert.equal(after.batches.length, 1, '失败批次不留回执');
  assert.equal(after.checkpoints?.s3, undefined);

  const retry = commitBatch(root, key, { batchId: 'b3', requestSha: 'r3', baseRevision: 1, apply });
  assert.equal(retry.replayed, false);
  assert.equal(retry.state.revision, 2);

  // 未知 schema / 坏 JSON：拒绝，不按空表重写
  fs.writeFileSync(stateFile(root, key), JSON.stringify({ schema: 99 }));
  assert.throws(() => readState(root, key), (e) => e.code === 'unknown-schema');
  fs.writeFileSync(stateFile(root, key), '{oops');
  assert.throws(() => readState(root, key), (e) => e.code === 'bad-state');
  fs.rmSync(root, { recursive: true, force: true });
});

test('两个进程同基准提交：一个成功、一个冲突，没有丢失更新（L2.2 / A06）', async () => {
  const base = fixture('race');
  const script = `${base}/worker.mjs`;
  fs.writeFileSync(script, `import { commitBatch } from ${JSON.stringify(pathToFileURL(`${tools}/src/state-io.mjs`).href)};
import { applyBatch } from ${JSON.stringify(pathToFileURL(`${tools}/src/progress.mjs`).href)};
const [root, key, id, base] = process.argv.slice(2);
try {
  const r = commitBatch(root, key, { batchId: id, requestSha: id, baseRevision: Number(base), apply: (s) => applyBatch(s, { taskChanges: [{ localKey: id, short: '并发任务', status: 'planned', scopeBasis: { kind: 'user-request', ref: 'R' } }] }) });
  console.log(JSON.stringify({ ok: true, revision: r.state.revision, replayed: r.replayed }));
} catch (e) {
  console.log(JSON.stringify({ ok: false, code: e.code ?? 'error', error: String(e.message) }));
  process.exitCode = 2;
}
`);
  const run = (id) => new Promise((resolve) => {
    const p = spawn(process.execPath, [script, `${base}/store`, 'p-race', id, '0'], { cwd: tools });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.on('close', (code) => resolve({ code, out }));
  });
  const [r1, r2] = await Promise.all([run('w1'), run('w2')]);
  const rows = [r1, r2].map((r) => JSON.parse(r.out.trim().split('\n').pop()));
  const winners = rows.filter((x) => x.ok);
  const losers = rows.filter((x) => !x.ok);
  assert.equal(winners.length, 1, `应该只有一方成功：${JSON.stringify(rows)}`);
  assert.equal(winners[0].revision, 1);
  assert.equal(losers.length, 1);
  assert.equal(losers[0].code, 'conflict', '另一方必须是版本冲突，不能静默覆盖');
  const final = readState(`${base}/store`, 'p-race').state;
  assert.equal(final.revision, 1);
  assert.equal(final.tasks.length, 1, '两个进程都写成功就会丢一个任务');
  fs.rmSync(base, { recursive: true, force: true });
});

test('prepare 不推进游标：追加放行、改写拒绝，批次身份由素材决定（L2.3 / A09 A12）', () => {
  const base = fixture('prepare');
  const file = `${base}/sess.jsonl`;
  const line = (n) => JSON.stringify({ type: 'user', uuid: `u${n}`, message: { content: [{ type: 'text', text: `第${n}句` }] } });
  fs.writeFileSync(file, `${line(1)}\n${line(2)}\n`);
  const ledger = { sourceFile: file, runner: 'qoder' };
  const p1 = prepareBatch({ ledger, projectKey: 'p-p', sessionId: 's1', baseRevision: 0 });
  assert.equal(p1.frozen.records.length, 2);
  assert.equal(p1.batchId.length, 24);
  assert.equal(fs.existsSync(stateFile(`${base}/store`, 'p-p')), false, 'prepare 不能写状态文件');

  const p2 = prepareBatch({ ledger, projectKey: 'p-p', sessionId: 's1', baseRevision: 0 });
  assert.equal(p2.batchId, p1.batchId, '同样素材重来要得到同一个批次身份');

  fs.appendFileSync(file, `${line(3)}\n`);
  const ok = verifyPrepared(p1, { ledger });
  assert.equal(ok.ok, true, ok.code);
  assert.ok(ok.appendedBytes > 0);
  assert.equal(ok.consumedTo, p1.frozen.toByte, '批次覆盖的仍是冻结时那段');

  const buf = fs.readFileSync(file);
  buf[p1.frozen.records[0].fromByte + 5] ^= 0x01;
  fs.writeFileSync(file, buf);
  assert.equal(verifyPrepared(p1, { ledger }).code, 'range-rewritten');
  fs.rmSync(base, { recursive: true, force: true });
});

test('补账素材剔除工具回执与系统控制记录', () => {
  const s = synthStore({ asks: 2, sid: 'synth-material-01' });
  const frozen = freezeSource(s.ledger, { fromByte: 0 });
  const m = materialUnits(frozen, { runner: s.ledger.runner, budget: Number.MAX_SAFE_INTEGER });
  assert.ok(m.units.length > 0, '过滤后仍要有真人原话/结论/调用摘要');
  assert.ok(m.units.some((u) => /\[call Edit\]/.test(u.text)), '调用摘要要保留，作为状态变化线索');
  assert.ok(m.units.some((u) => /第1件/.test(u.text)), '真人原话要保留');
  assert.ok(!m.units.some((u) => /\[result\]|已写入/.test(u.text)), '工具回执不能进补账素材');
  assert.ok(!m.units.some((u) => /workspace-directories|runtime-config/.test(u.text)), '控制记录不能进补账素材');
  assert.ok(m.units.length < frozen.records.length, '过滤后单元数必须少于原始行数');
  fs.rmSync(s.base, { recursive: true, force: true });
});

test('记忆表 v2 与发布：v1 备份、未知 schema 拒读、同 operationId 重放不重复（L4 / A13 A15 A17）', (t) => {
  const f = memoryFixture();
  if (!f.say) { t.skip('CALIBRATION 那段源整份没有中文真人原话（全是英文与工具回执），say 类证据造不出来'); return; }
  const file = `${projectMemoryDir(f.root, f.project.key)}/memories.json`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ schema: 'convledger-memories/1', scope: 'project', project: f.project.key, entries: [{ id: 'M01', class: '规则', topic: '旧', text: '旧的', evidence: [] }] }));

  const upgraded = readProjectMemories(f.root, f.project.key);
  assert.equal(upgraded.schema, 'convledger-memories/2');
  assert.equal(upgraded.entries[0].id, 'M01', '升级不能丢条目 ID');
  assert.ok(fs.existsSync(`${file}.v1.bak`), '升级前必须留逐字备份');
  assert.equal(JSON.parse(fs.readFileSync(`${file}.v1.bak`, 'utf8')).schema, 'convledger-memories/1');

  fs.writeFileSync(file, JSON.stringify({ schema: 'someone-else/9', entries: [] }));
  assert.throws(() => readProjectMemories(f.root, f.project.key), (e) => e.code === 'unknown-schema', '未知 schema 不能当空表读');
  fs.rmSync(file);

  const evr = { sid: f.sid8, seg: 'S01', hash: f.hash.S01, kind: 'claim', quote: '夹具规则一：先测再改' };
  const evs = { sid: f.sid8, seg: f.say.seg, hash: f.hash[f.say.seg], kind: 'say', quote: f.say.quote };
  const cand = { class: '规则', topic: '夹具规则', text: '夹具规则：先写测试再改代码', evidence: [evr, evs] };

  const p1 = publishCandidates(f.root, f.project, [cand], { operationId: 'pub-b1' });
  assert.equal(p1.ok, true, p1.errors.join('；'));
  assert.deepEqual(p1.added, ['M01']);
  const doc1 = readProjectMemories(f.root, f.project.key);
  assert.equal(doc1.revision, 1);
  assert.equal(doc1.appliedOperations.length, 1);
  assert.equal(doc1.history.length, 1);

  const p2 = publishCandidates(f.root, f.project, [cand], { operationId: 'pub-b1' });
  assert.equal(p2.replayed, true, '同 operationId 要回原结果');
  const doc2 = readProjectMemories(f.root, f.project.key);
  assert.equal(doc2.entries.length, 1, '重放不能写第二遍');
  assert.equal(doc2.revision, 1, '重放不能推进版本');

  const p3 = publishCandidates(f.root, f.project, [{ ...cand, text: '改过的文字' }], { operationId: 'pub-b1' });
  assert.equal(p3.ok, false);
  assert.match(p3.errors.join(), /另一批内容/);

  const before = readProjectMemories(f.root, f.project.key);
  const bad = publishCandidates(f.root, f.project, [{ class: '规则', topic: '没证据的规则', text: '没有 rule 证据的规则', evidence: [evs] }], { operationId: 'pub-b2' });
  assert.equal(bad.ok, false, '缺 rule claim 的规则不该过闸门');
  const after = readProjectMemories(f.root, f.project.key);
  assert.equal(after.revision, before.revision, '闸门不过不能推进记忆版本');
  assert.equal(after.entries.length, before.entries.length);

  const st = createState('p-x');
  st.candidates.push({ id: 'C001', state: 'candidate', class: '规则' });
  assert.throws(() => transitionCandidate(st, 'C001', 'published'), /不能从 candidate 变成 published/, '候选不能直接喊成已发布');
  assert.equal(transitionCandidate(st, 'C001', 'eligible').state, 'eligible');
  assert.throws(() => transitionCandidate(st, 'C999', 'eligible'), /没有候选/);
  fs.rmSync(f.base, { recursive: true, force: true });
});

test('收尾检查：有未分析素材且本轮有人类消息才提示，同一轮不重复（L5 / A18）', () => {
  const base = fixture('closeout');
  const SID = 'hookstop00000001';
  const src = `${base}/projects/fixture/${SID}.jsonl`;
  fs.mkdirSync(`${base}/projects/fixture`, { recursive: true });
  fs.writeFileSync(src, fs.readFileSync(synthStore({ asks: 20, sid: 'synthclose00001' }).file, 'utf8'));
  const cwd = cwdFromHead(src);
  assert.ok(cwd, '夹具源里该有 cwd');
  const store = `${base}/store`;
  fs.mkdirSync(`${store}/${SID}`, { recursive: true });
  fs.writeFileSync(`${store}/${SID}/ledger.json`, JSON.stringify({ sessionId: SID, runner: 'qoder', cwd, sourceFile: src }));
  // 零前台是默认档位：本用例测派活机制，显式打开前台。
  fs.writeFileSync(`${store}/prefs.json`, JSON.stringify({ schema: 'convledger-prefs/1', foreground: 'on' }, null, 1));

  const key = projectKey(cwd);
  const st = createState(key);
  st.milestones.push({ id: 'PM001', short: '验收芯', title: '验收芯', goal: '', scopeBasis: { kind: 'approved-plan' } });
  st.tasks.push({
    id: 'PT001', revision: 1, milestoneId: 'PM001', dependsOn: [], scopeBasis: { kind: 'user-request', ref: 'R' },
    short: '夹具任务', title: '夹具任务', goal: '', status: 'active', result: null, remaining: null, blocker: null,
    nextAction: null, acceptance: [], evidence: [], actor: null, sourceSessions: [SID],
    occurredAt: null, recordedAt: '2026-10-29T00:00:00.000Z',
  });
  writeState(store, key, st);

  const env = { ...process.env, QODER_CONFIG_DIR: base, WORKBUDDY_CONFIG_DIR: `${base}/nowb`, CONVLEDGER_HOOK_STORE: store, CONVLEDGER_HOOK_LOG: `${base}/log.jsonl` };
  const hook = (extra = {}) => spawnSync(process.execPath, ['hooks/ledger-brief.mjs'], {
    cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env,
    input: JSON.stringify({ hook_event_name: 'Stop', session_id: SID, transcript_path: src, cwd, stop_hook_active: false, ...extra }),
  });

  const first = hook();
  assert.equal(first.status, 0, first.stderr);
  const decision = JSON.parse(first.stdout);
  assert.equal(decision.decision, 'block', '有未分析素材时应当让当前 agent 继续收尾');
  assert.match(decision.reason, /sync --prepare --project p-/);
  assert.match(decision.reason, new RegExp(SID.slice(0, 8)));
  assert.ok(!/已提交|已完成|修复了/.test(decision.reason), '提示里不能替 agent 写结论');
  assert.match(decision.reason, /后台|另起/, '收尾信号要指向后台会话，不在当前对话里逐批磨');
  assert.match(decision.reason, /真人消息/, '收尾提示要报人话数，而不是只报原始行数');
  assert.match(decision.reason, /有效素材单元/, '收尾提示要报过滤后的素材单元');
  assert.match(decision.reason, /工具回执（不进补账素材）/, '工具回执必须明确排除在补账素材之外');
  assert.doesNotMatch(decision.reason, /条新记录/, '不能继续把原始 JSONL 行数叫成新记录');

  const second = hook();
  assert.equal(second.stdout, '', '同一轮（同一批素材、同一人类消息）不能再提示一次');

  // 同一份收尾提示，只把账本 runner 换成 Claude Code：派活文案必须跟着能力表换成
  // 这家的 Agent 工具，不能把 Qoder 的会话命令或过时的 Task 写给模型（真机 2026-11-13 踩过）。
  const ledgerFile = `${store}/${SID}/ledger.json`;
  fs.writeFileSync(ledgerFile, JSON.stringify({ sessionId: SID, runner: 'claude-code', cwd, sourceFile: src }));
  fs.rmSync(`${store}/${SID}/closeout-prompt.json`, { force: true });
  const cc = hook();
  assert.equal(cc.status, 0, cc.stderr);
  const ccd = JSON.parse(cc.stdout);
  assert.equal(ccd.decision, 'block');
  assert.match(ccd.reason, /用 Agent 工具/);
  assert.match(ccd.reason, /run_in_background: true/);
  assert.doesNotMatch(ccd.reason, /create_chat_session|用 Task 工具/);
  fs.writeFileSync(ledgerFile, JSON.stringify({ sessionId: SID, runner: 'qoder', cwd, sourceFile: src }));
  fs.rmSync(`${store}/${SID}/closeout-prompt.json`, { force: true });

  const active = hook({ stop_hook_active: true });
  assert.equal(active.stdout, '', 'stop_hook_active=true 必须放行，防循环');

  // 还没有任务表：不是不提示，而是提示「从素材建首批任务」——否则项目页永远是空的
  fs.rmSync(`${base}/projects/${key}/progress-state.json`, { force: true });
  fs.rmSync(`${store}/${SID}/closeout-prompt.json`, { force: true });
  const boot = hook();
  assert.equal(boot.status, 0, boot.stderr);
  const bd = JSON.parse(boot.stdout);
  assert.equal(bd.decision, 'block', '没有任务表的项目也要提示建表，不能静默跳过');
  assert.match(bd.reason, /还没有任务表/, '提示要说清这是首次建表');
  assert.match(bd.reason, /localKey/, '提示要说明首批任务用 localKey 新建');
  const boot2 = hook();
  assert.equal(boot2.stdout, '', '同一轮不能重复提示建表');
  fs.rmSync(base, { recursive: true, force: true });
});

test('收尾与补账各认各的档位：every5 收尾数真人回合，hosts 可逐 Agent 覆盖', () => {
  const base = fixture('cadence-split');
  const store = `${base}/store`;
  fs.mkdirSync(store, { recursive: true });
  fs.writeFileSync(`${store}/prefs.json`, JSON.stringify({
    schema: 'convledger-prefs/1',
    summaryCadence: 'every5',
    closeoutCadence: 'each',
    hosts: { workbuddy: { summaryCadence: 'compact', closeoutCadence: 'compact' } },
  }, null, 1));
  const qoder = resolvePrefs(store, { runner: 'qoder' });
  assert.equal(qoder.summaryCadence, 'every5', '综述档位要独立读取');
  assert.equal(qoder.closeoutCadence, 'each', '收尾档位不能被综述档位替代');
  const wb = resolvePrefs(store, { runner: 'workbuddy' });
  assert.equal(wb.summaryCadence, 'compact', 'Agent 级综述覆盖要生效');
  assert.equal(wb.closeoutCadence, 'compact', 'Agent 级收尾覆盖要生效');
  assert.deepEqual(HOST_DEFAULTS, {}, '不再给 WorkBuddy 写死内置压缩时；默认跟机器级');
  fs.rmSync(base, { recursive: true, force: true });
});

test('收尾 every5：3 个真人回合先等，6 个才放行（与缺块补账分开）', () => {
  const run = (asks, sid) => {
    const s = synthStore({ asks, sid: `synth${sid.slice(-8)}` });
    const src = `${s.base}/projects/fixture/${sid}.jsonl`;
    fs.mkdirSync(`${s.base}/projects/fixture`, { recursive: true });
    fs.writeFileSync(src, fs.readFileSync(s.file, 'utf8'));
    const cwd = cwdFromHead(src);
    const store = `${s.base}/store`;
    fs.mkdirSync(`${store}/${sid}`, { recursive: true });
    fs.writeFileSync(`${store}/${sid}/ledger.json`, JSON.stringify({ sessionId: sid, runner: 'qoder', cwd, sourceFile: src }));
    fs.writeFileSync(`${store}/prefs.json`, JSON.stringify({
      schema: 'convledger-prefs/1', summaryCadence: 'every5', closeoutCadence: 'every5', foreground: 'on',
    }, null, 1));
    const logFile = `${s.base}/log.jsonl`;
    const r = spawnSync(process.execPath, ['hooks/ledger-brief.mjs'], {
      cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, QODER_CONFIG_DIR: s.base, WORKBUDDY_CONFIG_DIR: `${s.base}/nowb`,
        CONVLEDGER_HOOK_STORE: store, CONVLEDGER_HOOK_LOG: logFile },
      input: JSON.stringify({ hook_event_name: 'Stop', session_id: sid, transcript_path: src, cwd, stop_hook_active: false }),
    });
    const logs = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8') : '';
    fs.rmSync(s.base, { recursive: true, force: true });
    return { out: String(r.stdout || '').trim(), logs };
  };
  const three = run(3, 'hookcad00000003');
  assert.equal(three.out, '', '3 个真人回合还不够 5 轮，收尾不该拦');
  assert.match(three.logs, /closeout-every5-wait\(3\/5\)/, '收尾要按真人回合报等待，而不是缺块数');
  const six = run(6, 'hookcad00000006');
  assert.ok(six.out, '6 个真人回合应当放行收尾');
  assert.equal(JSON.parse(six.out).decision, 'block', '攒够 5 个真人回合后应派收尾');
});

test('自我排除：convledger 自己的后台会话（源头带哨兵）不触发收尾，防无限派生', () => {
  const base = fixture('internal');
  const SID = 'internalbg000001';
  const src = `${base}/projects/fixture/${SID}.jsonl`;
  fs.mkdirSync(`${base}/projects/fixture`, { recursive: true });
  // 前 8KB 带哨兵即可命中（检查是字节级）；后面接真实记录，保证是段像样的会话
  fs.writeFileSync(src, '{"note":"convledger-internal"}\n' + fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).slice(0, 80).join('\n') + '\n');
  const store = `${base}/store`;
  fs.mkdirSync(`${store}/${SID}`, { recursive: true });
  fs.writeFileSync(`${store}/${SID}/ledger.json`, JSON.stringify({ sessionId: SID, runner: 'qoder', cwd: 'D:/fixture/internal', sourceFile: src }));
  const env = { ...process.env, QODER_CONFIG_DIR: base, WORKBUDDY_CONFIG_DIR: `${base}/nowb`, CONVLEDGER_HOOK_STORE: store, CONVLEDGER_HOOK_LOG: `${base}/log.jsonl` };
  const r = spawnSync(process.execPath, ['hooks/ledger-brief.mjs'], {
    cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env,
    input: JSON.stringify({ hook_event_name: 'Stop', session_id: SID, transcript_path: src, cwd: 'D:/fixture/internal', stop_hook_active: false }),
  });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, '', '源头带 convledger-internal 哨兵的会话不该触发收尾（否则无限派生）');
  fs.rmSync(base, { recursive: true, force: true });
});

test('端口被占兜底：isPortFree 判得准、findOpenPort 跳过被监听端口顺延到空位', async () => {
  let srv = null, occupied = null;
  for (let p = 18800; p < 18840 && !srv; p++) {
    const s = net.createServer(() => {});
    try { await new Promise((res, rej) => { s.once('error', rej); s.listen(p, '127.0.0.1', res); }); srv = s; occupied = p; }
    catch { try { s.close(); } catch { /* 换下一个 */ } }
  }
  assert.ok(srv, '找不到可用的测试监听端口');
  try {
    assert.equal(await isPortFree(occupied), false, '被监听的端口不能算空闲');
    const alt = await findOpenPort(occupied);
    assert.ok(Number.isInteger(alt) && alt > occupied, `8765 被占时应顺延到更大的空位，实际 ${alt}`);
    assert.equal(await isPortFree(alt), true, '顺延到的端口应空闲');
  } finally {
    await new Promise((res) => srv.close(res));
  }
});

test('内部会话登记后从会话库与画像统计隐藏（后台工作会话复用，防越开越多）', () => {
  const base = fixture('internal-reg'); fs.rmSync(base, { recursive: true, force: true });
  const root = `${base}/store`; fs.mkdirSync(root, { recursive: true });
  const mk = (id, iso, sentinel) => {
    const dir = `${root}/${id}`; fs.mkdirSync(dir, { recursive: true });
    const sf = `${dir}/src.jsonl`;
    fs.writeFileSync(sf, sentinel ? '{"note":"convledger-internal"}\n' : '{"type":"user","cwd":"D:/f","message":{"content":"hi"}}\n');
    fs.writeFileSync(`${dir}/ledger.json`, JSON.stringify({ sessionId: id, runner: 'qoder', cwd: 'D:/f', sourceFile: sf, builtAt: new Date().toISOString(), segments: [] }));
    const t = new Date(iso); fs.utimesSync(sf, t, t);
  };
  mk('real-a', '2026-11-01T00:00:00Z', false);
  mk('real-b', '2026-11-02T00:00:00Z', false);
  mk('bgworker', '2026-11-03T00:00:00Z', true);
  addInternal(root, 'bgworker');
  assert.ok(readInternal(root).sids.bgworker, '内部会话应写进登记表');
  // worker 按宿主分开：Qoder 的工人不能被 OpenCode 拿去续派
  setWorker(root, 'bgworker', 'opencode');
  assert.equal(getWorker(root, 'opencode'), 'bgworker', 'OpenCode 的工人要记在 opencode 名下');
  assert.equal(getWorker(root), null, '设 OpenCode 工人不能覆盖默认（Qoder）工人');
  setWorker(root, 'bgworker');
  assert.equal(getWorker(root), 'bgworker', '默认工人照常可设');
  assert.equal(getWorker(root, 'opencode'), 'bgworker', '两个宿主互不干扰');
  const ids = libraryOf(root).groups.flatMap((g) => g.sessions.map((s) => s.id));
  assert.ok(!ids.includes('bgworker'), '内部会话不应出现在会话库');
  assert.ok(ids.includes('real-a') && ids.includes('real-b'), '真实会话照常列出');
  const d = profileDue(root);
  assert.equal(d.due, true, '两段真实新会话仍触发画像');
  assert.equal(d.newer, 2, '内部会话不计入画像「新会话」');
  fs.rmSync(base, { recursive: true, force: true });
});

test('第五个来源 Codex：rollout（信封格式+嵌套）投影→识别→建账', () => {
  const base = fixture('codex-src'); fs.rmSync(base, { recursive: true, force: true });
  const day = `${base}/sessions/2026/11/11`; fs.mkdirSync(day, { recursive: true });
  const sid = 'codex-0001';
  const R = (type, payload, ts) => JSON.stringify({ type, payload, timestamp: ts });
  const lines = [
    R('session_meta', { session_id: sid, id: sid, cwd: 'D:/codex-proj' }, '2026-11-11T01:00:00Z'),
    R('response_item', { type: 'message', role: 'developer', content: [{ type: 'input_text', text: 'You are Codex.' }] }, '2026-11-11T01:00:01Z'),
    R('response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>\n<cwd>D:/codex-proj</cwd>\n</environment_context>' }] }, '2026-11-11T01:00:02Z'),
    R('response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text: '请把这段说明写清楚一点' }] }, '2026-11-11T01:00:03Z'),
    R('response_item', { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: '好的，我先列出要点。' }] }, '2026-11-11T01:00:04Z'),
    R('response_item', { type: 'function_call', call_id: 'call_1', name: 'shell', arguments: '{"command":"ls"}' }, '2026-11-11T01:00:05Z'),
    R('response_item', { type: 'function_call_output', call_id: 'call_1', output: 'a.txt\nb.txt' }, '2026-11-11T01:00:06Z'),
  ];
  fs.writeFileSync(`${day}/rollout-x-${sid}.jsonl`, lines.join('\n') + '\n');

  const outDir = `${base}/out`;
  const r = syncCodexProjections({ srcDir: `${base}/sessions`, outDir, force: true });
  assert.ok(r.ok, `投影失败：${r.error}`);
  assert.equal(r.written, 1, '应投影出 1 段会话');
  const proj = `${outDir}/${sid}/${sid}.jsonl`;
  assert.ok(fs.existsSync(proj), '投影文件应生成（out/codex/<sid>/<sid>.jsonl）');

  const built = build(proj);
  assert.equal(built.ledger.runner, 'codex', '应识别为 codex 来源');
  assert.ok(built.facts.turns.human >= 1, '真请求要算 1 个人类回合（environment_context 不算）');
  assert.ok(built.facts.toolCalls.total >= 1, 'function_call 要算成 1 次工具调用');

  // 未变不重写（mtime+size 去重）
  const again = syncCodexProjections({ srcDir: `${base}/sessions`, outDir, force: false });
  assert.equal(again.written, 0, '同一段没变不该重投影');
  fs.rmSync(base, { recursive: true, force: true });
});

test('断开 Skill：Junction 只解链接，共用的真本原样保留（真机踩过的那条）', () => {
  const base = fixture('unlink-safe');
  const real = path.join(base, 'real');
  fs.mkdirSync(real, { recursive: true });
  const body = '真本内容：卸载动作不许删到这里';
  fs.writeFileSync(path.join(real, 'SKILL.md'), body);
  const wb = path.join(base, 'home', '.workbuddy');
  fs.mkdirSync(path.join(wb, 'skills'), { recursive: true });
  const link = path.join(wb, 'skills', 'convledger');
  fs.symlinkSync(real, link, process.platform === 'win32' ? 'junction' : 'dir');
  assert.ok(fs.existsSync(path.join(link, 'SKILL.md')), '前提：链接能读到真本');

  const r = spawnSync(process.execPath, [`${tools}/skill/install.mjs`, '--client', 'workbuddy', '--remove'], {
    cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, WORKBUDDY_CONFIG_DIR: wb },
  });
  assert.equal(r.status, 0, `卸载应成功：${r.stderr || r.stdout}`);
  assert.ok(!fs.existsSync(link), '链接本身应被解除');
  assert.ok(fs.existsSync(path.join(real, 'SKILL.md')), '真本必须还在——顺着链接删进去就是事故');
  assert.equal(fs.readFileSync(path.join(real, 'SKILL.md'), 'utf8'), body, '真本内容一个字节都不该变');
});

test('断开 Skill：父级是共享目录链接时拒绝穿透（单源技能总仓那种布局）', () => {
  const base = fixture('shared-parent');
  const pool = path.join(base, 'pool', 'skills');
  fs.mkdirSync(path.join(pool, 'convledger'), { recursive: true });
  fs.writeFileSync(path.join(pool, 'convledger', 'SKILL.md'), '共享真本，不许删');
  const codex = path.join(base, 'home', '.codex');
  fs.mkdirSync(codex, { recursive: true });
  const skills = path.join(codex, 'skills');
  fs.symlinkSync(pool, skills, process.platform === 'win32' ? 'junction' : 'dir');
  // 这就是陷阱：子目录本身看着是普通目录，只有往上找才看得见那层链接
  assert.equal(fs.lstatSync(path.join(skills, 'convledger')).isSymbolicLink(), false, '前提：convledger 本身不是链接');

  const r = spawnSync(process.execPath, [`${tools}/skill/install.mjs`, '--client', 'codex', '--remove'], {
    cwd: tools, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, CODEX_HOME: codex },
  });
  assert.equal(r.status, 1, `拒绝删除必须让断开操作失败：${r.stderr || r.stdout}`);
  assert.match(String(r.stdout || ''), /不动|共享/, '回执要说明为什么不动');
  assert.ok(fs.existsSync(path.join(pool, 'convledger', 'SKILL.md')), '共享真本必须原样保留');
  assert.equal(fs.readFileSync(path.join(pool, 'convledger', 'SKILL.md'), 'utf8'), '共享真本，不许删');
});

test('连接状态分层：hooks 与 Skill 分开算，isOff 只认这两层', async () => {
  const base = fixture('conn-state');
  const root = path.join(base, 'store');
  fs.mkdirSync(root, { recursive: true });
  const home = path.join(base, 'home');
  const wb = path.join(home, '.workbuddy');
  fs.mkdirSync(path.join(wb, 'skills', 'convledger'), { recursive: true });
  fs.writeFileSync(path.join(wb, 'skills', 'convledger', 'SKILL.md'), '# x');
  fs.writeFileSync(path.join(wb, 'settings.json'), JSON.stringify({
    hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'node .../ledger-brief.mjs --origin host' }] }] },
  }));

  const on = await connectionState({ root, home, env: { WORKBUDDY_CONFIG_DIR: wb }, port: 59997 });
  assert.equal(on.hooks.find((h) => h.id === 'workbuddy').count, 1, '钩子条目应计到 1 条');
  assert.equal(on.skills.find((x) => x.client === 'workbuddy').mounted, true, 'Skill 目录在＝已挂');
  assert.equal(isOff(on), false, '两层都挂时不能算断开');

  // 只拆一层：Skill 已挂、钩子 0 条 → 仍是连接态（宿主还会按 Skill 调用）
  fs.writeFileSync(path.join(wb, 'settings.json'), JSON.stringify({ hooks: {} }));
  const half = await connectionState({ root, home, env: { WORKBUDDY_CONFIG_DIR: wb }, port: 59997 });
  assert.equal(half.hooks.find((h) => h.id === 'workbuddy').count, 0, '钩子应归零');
  assert.equal(isOff(half), false, '只断一层不算断开——这正是以前看不出来的半挂状态');

  fs.rmSync(path.join(wb, 'skills', 'convledger'), { recursive: true, force: true });
  const off = await connectionState({ root, home, env: { WORKBUDDY_CONFIG_DIR: wb }, port: 59997 });
  assert.equal(isOff(off), true, '两层都空才算断开');
});

test('块名不吃 hook 注入文本：压缩提示不能冒充「这一块里第一句人话」', () => {
  assert.ok(NOSAY.test('[convledger · 收尾检查] 这个项目还没有任务表'), '注入文本要过这把筛子');
  assert.ok(NOSAY.test('[convledger · 后台补账] 本会话有 3 块已收口但缺综述'), '补账提示同样');
  assert.ok(!NOSAY.test('把这个按钮改大一点'), '正常的人话不能被误伤');

  const nodes = [
    { id: 'S01', say: '[convledger · 收尾检查] 这个项目还没有任务表', task: 't1', t0: 1, t1: 2, files: [], branches: [] },
    { id: 'S02', say: '把这个按钮改大一点', task: 't1', t0: 3, t1: 4, files: [], branches: [] },
  ];
  const asks = [{ id: 'S01', who: '你', count: 1 }, { id: 'S02', who: '你', count: 1 }];
  const { steps } = stepsOf(nodes, asks, [], []);
  assert.equal(steps.length, 1, '两段同一块');
  assert.equal(steps[0].say, '把这个按钮改大一点', '块名要跳过注入文本，取真正的人话——否则压缩后注入回新上下文的就是一句工具自己的提示');
});

test('零前台是默认档位：当前对话不再被补账 / 收尾 / 画像占用', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'convledger-fg-'));
  try {
    assert.equal(readPrefs(dir).foreground, 'off', '默认必须是零前台——没接模型后端时不再派给当前对话');
    assert.equal(FOREGROUND_MODES[0], 'off', '档位列表第一项是零前台，下拉 / 文档的默认落点才对');
    assert.equal(resolvePrefs(dir, { runner: 'qoder', sessionId: 'S1' }).foreground, 'off', '没写过就是零前台');
    writePrefs(dir, { foreground: 'on' });
    assert.equal(resolvePrefs(dir, { runner: 'qoder', sessionId: 'S1' }).foreground, 'on', '机器级打开要生效（老路可回退）');
    writeSessionPrefs(dir, 'S1', { foreground: 'off' });
    const s = resolvePrefs(dir, { runner: 'qoder', sessionId: 'S1' });
    assert.equal(s.foreground, 'off', '会话级覆盖优先于机器级');
    assert.equal(s.sources.foreground, 'session', '来源要标成会话级');
    writePrefs(dir, { host: { qoder: { foreground: 'on' } } });
    assert.equal(resolvePrefs(dir, { runner: 'qoder', sessionId: 'S2' }).foreground, 'on', 'Agent 级也能单独打开');
    assert.throws(() => writePrefs(dir, { foreground: 'yes' }), /foreground/, '非法值要报错');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('前台补账档位：按 Agent 单独设 bookkeeper，三层读写与来源都对', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'convledger-fg-bk-'));
  try {
    assert.ok(FOREGROUND_MODES.includes('bookkeeper'), '档位表要有前台补账');
    assert.equal(FOREGROUND_LABELS.bookkeeper, '前台补账', '文案要能直接给下拉用');
    // 按 Agent 单独设：opencode 是补账 worker，codex 仍零前台。
    writePrefs(dir, { host: { opencode: { foreground: 'bookkeeper' } } });
    const a = resolvePrefs(dir, { runner: 'opencode', sessionId: 'S1' });
    assert.equal(a.foreground, 'bookkeeper', 'Agent 级要能设成前台补账');
    assert.equal(a.sources.foreground, 'host', '来源标 Agent 级');
    const b = resolvePrefs(dir, { runner: 'codex', sessionId: 'S2' });
    assert.equal(b.foreground, 'off', '没设的那家仍是零前台');
    // 会话级覆盖：把某一段单独改回零前台。
    writeSessionPrefs(dir, 'S1', { foreground: 'off' });
    assert.equal(resolvePrefs(dir, { runner: 'opencode', sessionId: 'S1' }).foreground, 'off', '会话级能把补账档位改回零前台');
    // 机器级也能设；非法值仍报错。
    writePrefs(dir, { foreground: 'bookkeeper' });
    assert.equal(resolvePrefs(dir, { runner: 'codex', sessionId: 'S3' }).foreground, 'bookkeeper', '机器级也能设成前台补账');
    assert.throws(() => writeSessionPrefs(dir, 'S2', { foreground: 'bk' }), /foreground/, '会话级非法值要报错');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('前台补账全机唯一：设第二家自动顶掉第一家，读侧兜底脏文件', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'convledger-fg-excl-'));
  try {
    // 纯函数：抢占式，winner 留下其余退 off；不指定的按末位保留。
    const two = { a: { foreground: 'bookkeeper' }, b: { foreground: 'bookkeeper' }, c: { foreground: 'on' } };
    const picked = enforceSingleBookkeeper(two, 'a');
    assert.equal(picked.hosts.a.foreground, 'bookkeeper');
    assert.equal(picked.hosts.b.foreground, 'off', '被顶掉的那家退回零前台');
    assert.equal(picked.hosts.c.foreground, 'on', '不相关的档位不动');
    assert.deepEqual(picked.demoted, ['b']);
    assert.equal(enforceSingleBookkeeper(two).hosts.b.foreground, 'bookkeeper', '没指定 winner 按末位留');

    // 写侧：先后设两家，第二家赢，info 回执告诉 CLI/UI 顶掉了谁。
    const info = {};
    writePrefs(dir, { host: { opencode: { foreground: 'bookkeeper' } } });
    writePrefs(dir, { host: { codex: { foreground: 'bookkeeper' } } }, info);
    assert.deepEqual(info.demoted, ['opencode'], '回执要有被顶掉的宿主');
    assert.deepEqual(bookkeeperHosts(readPrefs(dir)), ['codex'], '落盘只剩一家补账工');
    assert.equal(resolvePrefs(dir, { runner: 'opencode' }).foreground, 'off', '第一家解析回零前台');
    assert.equal(resolvePrefs(dir, { runner: 'codex' }).foreground, 'bookkeeper', '第二家生效');
    const raw = JSON.parse(fs.readFileSync(path.join(dir, 'prefs.json'), 'utf8'));
    assert.equal(raw.demoted, undefined, '回执字段不能写进 prefs.json');

    // 会话级覆盖不产生新的额度主体：设置页的会话下拉改回 off 不受影响。
    writeSessionPrefs(dir, 'S1', { foreground: 'off' });
    assert.equal(resolvePrefs(dir, { runner: 'codex', sessionId: 'S1' }).foreground, 'off');

    // 读侧兜底：手工写脏文件（三家 bookkeeper），readPrefs 归一到一家，派活/面板同口径。
    fs.writeFileSync(path.join(dir, 'prefs.json'), JSON.stringify({
      schema: 'convledger-prefs/1', foreground: 'off',
      hosts: { a: { foreground: 'bookkeeper' }, b: { foreground: 'bookkeeper' }, c: { foreground: 'bookkeeper' } },
    }));
    assert.deepEqual(bookkeeperHosts(readPrefs(dir)), ['c'], '脏文件读侧归一到末位一家');
    assert.equal(readPrefs(dir).hosts.a.foreground, 'off', '其余在内存里归零');
    // 机器级 bookkeeper 不指定额度主体，不算补账工（与 bookkeeperHosts 口径一致）。
    fs.writeFileSync(path.join(dir, 'prefs.json'), JSON.stringify({ schema: 'convledger-prefs/1', foreground: 'bookkeeper', hosts: {} }));
    assert.deepEqual(bookkeeperHosts(readPrefs(dir)), [], '机器级不算补账工');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('前台补账发现：只挑当前活跃、有欠项、非自己、非内部 worker 的会话', () => {
  const base = fixture('bk-targets');
  const store = `${base}/store`;
  fs.mkdirSync(store, { recursive: true });
  const src = `${base}/live.jsonl`;
  fs.copyFileSync(FILE, src);
  const now = new Date();
  fs.utimesSync(src, now, now);
  const SELF = 'aaaaaaaa-0000-4000-8000-000000000001';
  const OTHER = 'bbbbbbbb-0000-4000-8000-000000000002';
  const IDLE = 'cccccccc-0000-4000-8000-000000000003';
  const INTERNAL = 'dddddddd-0000-4000-8000-000000000004';
  const BK = 'eeeeeeee-0000-4000-8000-000000000005';
  const mk = (sid, source) => {
    const b = structuredClone(built);
    b.sessionId = sid;
    b.ledger.sessionId = sid;
    b.ledger.sourceFile = source;
    b.ledger.cwd = 'D:/fixture/proj';
    return writeStore(store, b);
  };
  mk(SELF, src);
  const otherDir = mk(OTHER, src);
  const idleSrc = `${base}/idle.jsonl`;
  fs.copyFileSync(FILE, idleSrc);
  const old = new Date(Date.now() - 40 * 60000);
  fs.utimesSync(idleSrc, old, old);
  mk(IDLE, idleSrc);
  mk(INTERNAL, src);
  const bkDir = mk(BK, src);
  // 内部 worker 登记表 + 另一台补账 worker：两者都不能成为目标
  fs.writeFileSync(`${store}/internal-sessions.json`, JSON.stringify({ sids: { [INTERNAL]: { at: new Date().toISOString() } } }));
  fs.writeFileSync(`${bkDir}/session-prefs.json`, JSON.stringify({ schema: 'convledger-session-prefs/1', foreground: 'bookkeeper' }));
  // 目标会话有欠项（删掉综述表＝所有块缺综述）
  fs.rmSync(`${otherDir}/summaries.json`, { force: true });
  try {
    const targets = bookkeeperTargets({ storeRoot: store, selfSid: SELF, now: Date.now() });
    assert.deepEqual(targets.map((t) => t.sid), [OTHER], '只挑活跃、有欠项、非自己、非内部、非另一个 bookkeeper 的会话');
    assert.ok(targets[0].items.length, '目标要带欠项清单');
    assert.ok(targets[0].sid8 === OTHER.slice(0, 8), '给 agent 的短 id 要能对上会话');
    const fp = bookkeeperFingerprint(targets);
    assert.equal(fp, bookkeeperFingerprint(bookkeeperTargets({ storeRoot: store, selfSid: SELF })), '欠项没变指纹就稳定');
    const brief = bookkeeperBrief({ targets, storeRoot: store });
    assert.match(brief, /前台补账/, '提示要声明这是补账 worker 支路');
    assert.match(brief, /宿主自己的对话额度/, '明确不读 llm.json、用宿主额度');
    assert.match(brief, new RegExp(`--session ${OTHER.slice(0, 8)}`), '命令要带目标会话前缀');
    assert.match(brief, /digest --block/, '补账要按批取素材');
    assert.match(brief, /summarise --put /, '综述落盘给出可直接复制的 JSON 路径命令');
    assert.match(brief, /不读源码、不搜目录/, '指令要禁止模型去翻工具实现（真机曾因此烧掉 40+ 次工具调用）');
    assert.match(brief, /"blocks":\[\{"i":/, '指令要给出五格字段名与形状，不让模型猜');
    assert.doesNotMatch(brief, /画像：/, '记忆/画像不是本轮任务，不许塞进补账指令');
    assert.match(brief, /sync --prepare --project/, '收尾要给 prepare/put 命令');
    assert.match(brief, /sync --put /, '同步提交同样给落盘路径，不用 stdin 猜写法');
    assert.match(brief, /--store /, '多 store 场景要带 --store，不写错账本');
    assert.doesNotMatch(brief, /convledger closeout --auto/, '前台补账不写执行 closeout --auto 的命令（只声明不走它）');
    assert.doesNotMatch(brief, /dispatchFor|交给后台工作会话|用 \w+ 工具开一个/, '前台补账不写派活指令（不另开子代理/后台会话）');
    // 补完综述后欠项消失，指纹必须跟着变，否则 worker 会对同一批反复派
    const v = readView(otherDir);
    const rows = {};
    for (const b of v.steps) rows[String(b.i)] = { hash: blockHash(b, v.nodes), short: '短题', title: '一句有效综述', said: '一句要求', answered: '一句回复', done: '一句产物' };
    writeSummaries(otherDir, { blocks: rows, tasks: {} });
    const after = bookkeeperTargets({ storeRoot: store, selfSid: SELF });
    assert.notEqual(bookkeeperFingerprint(after), fp, '欠项清掉后指纹要变，下一轮不再派这一批');
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('Stop 前台补账派活：任意会话 Stop 都派给补账工，目标是当前这段，不占本轮输出', () => {
  const base = fixture('bk-dispatch');
  const src = `${base}/self.jsonl`;
  fs.writeFileSync(src, synthLines('selfsession0001', 8, 'D:/fixture/bk') + '\n');
  const now = new Date();
  fs.utimesSync(src, now, now);
  const store = `${base}/store`;
  fs.mkdirSync(store, { recursive: true });
  const SELF = 'selfsession0001';
  fs.mkdirSync(`${store}/${SELF}`, { recursive: true });
  fs.writeFileSync(`${store}/${SELF}/ledger.json`, JSON.stringify({ sessionId: SELF, runner: 'workbuddy', sourceFile: src, cwd: 'D:/fixture/bk', segments: [] }));
  const b = structuredClone(built);
  b.sessionId = SELF; b.ledger.sessionId = SELF; b.ledger.sourceFile = src; b.ledger.cwd = 'D:/fixture/bk';
  const selfDir = writeStore(store, b);
  fs.rmSync(`${selfDir}/summaries.json`, { force: true });   // 制造欠项
  // 补账工是 opencode；当前这段是 workbuddy（不是补账工）→ 该派它来补当前这段
  fs.writeFileSync(`${store}/prefs.json`, JSON.stringify({ schema: 'convledger-prefs/1', foreground: 'off', hosts: { opencode: { foreground: 'bookkeeper' } } }, null, 1));
  const env = { ...process.env, QODER_CONFIG_DIR: `${base}/noqoder`, WORKBUDDY_CONFIG_DIR: base,
    CONVLEDGER_HOOK_STORE: store, CONVLEDGER_HOOK_LOG: `${base}/log.jsonl`, CONVLEDGER_BK_DRYRUN: '1' };
  const hook = () => spawnSync(process.execPath, ['hooks/ledger-brief.mjs'], {
    cwd: tools, encoding: 'utf8', maxBuffer: BIG_BUF, env,
    input: JSON.stringify({ hook_event_name: 'Stop', session_id: SELF, transcript_path: src, cwd: 'D:/fixture/bk', stop_hook_active: false }),
  });
  const actions = () => fs.existsSync(`${base}/log.jsonl`)
    ? fs.readFileSync(`${base}/log.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [];
  try {
    const first = hook();
    assert.equal(first.status, 0, `hook 退出 ${first.status}：${first.stderr}`);
    // 派活只写补账工队列：不 detached、不占用当前对话，也不起 llm.json 后台循环
    assert.ok(actions().some((x) => x.action === 'bk-queued' && x.host === 'opencode' && x.target === SELF.slice(0, 8)),
      '派活要留痕：补账工 opencode、目标是当前这段');
    assert.ok(!actions().some((x) => x.action === 'bk-spawn'), 'RULES §19：前台补账不许 detached 拉起宿主 CLI');
    assert.ok(!actions().some((x) => x.action === 'closeout-spawn'), '前台补账不起 llm.json 后台循环');
    const queued = JSON.parse(fs.readFileSync(queueFile(store, 'opencode'), 'utf8'));
    assert.equal(queued.sid, SELF, 'brief 进补账工自己的队列，由前台会话接单');
    const st = JSON.parse(fs.readFileSync(`${store}/bookkeeper-state.json`, 'utf8'));
    assert.equal(st.state, 'queued', '状态进入待前台会话接单，面板据此显示');
    assert.equal(st.host, 'opencode', '补账工是 opencode');
    assert.equal(st.target, SELF.slice(0, 8), '目标是当前这段活跃会话，不再错误排除');
    assert.ok(st.fingerprint, '记下指纹供去重');
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('前台补账派活器：无补账工不派、暂停中跳过、额度恢复自动续、补账工自己的会话不派', () => {
  const base = fixture('bk-dispatch-unit');
  const store = `${base}/store`;
  fs.mkdirSync(store, { recursive: true });
  const now = Date.now();
  const src = `${base}/s.jsonl`;
  fs.writeFileSync(src, synthLines('sess00000001', 6, 'D:/f'));
  fs.utimesSync(src, new Date(), new Date());
  const led = { sessionId: 'sess00000001', runner: 'workbuddy', sourceFile: src, cwd: 'D:/f', segments: [] };
  fs.mkdirSync(`${store}/sess00000001`, { recursive: true });
  fs.writeFileSync(`${store}/sess00000001/ledger.json`, JSON.stringify(led));
  const b = structuredClone(built);
  b.sessionId = 'sess00000001'; b.ledger.sessionId = 'sess00000001'; b.ledger.sourceFile = src;
  const d = writeStore(store, b); fs.rmSync(`${d}/summaries.json`, { force: true });
  const withHost = { hosts: { opencode: { foreground: 'bookkeeper' } } };
  const noHost = { hosts: {} };

  // 没设补账工 → 不派
  assert.equal(bookkeeperDispatch({ storeRoot: store, sid: 'sess00000001', runner: 'workbuddy', prefs: noHost, now }).skip, 'bk-no-host');
  // 补账工是 opencode，但当前会话也是 opencode → 不派自己（防自循环）
  assert.equal(bookkeeperDispatch({ storeRoot: store, sid: 'sess00000001', runner: 'opencode', prefs: withHost, now }).skip, 'bk-host-session');
  // 补账工自己的会话列表里，runner=workbuddy → 正常派
  const ok = bookkeeperDispatch({ storeRoot: store, sid: 'sess00000001', runner: 'workbuddy', prefs: withHost, now });
  assert.equal(ok.dispatched, true, '活跃欠项会话该派给补账工');
  assert.equal(ok.host, 'opencode');
  assert.equal(readBookkeeperState(store).state, 'queued', '派活只入队，等补账工前台会话接单');
  assert.ok(fs.existsSync(queueFile(store, 'opencode')), 'RULES §19：brief 落队列，不是 detached 进程');
  // 同批去重
  const again = bookkeeperDispatch({ storeRoot: store, sid: 'sess00000001', runner: 'workbuddy', prefs: withHost, now });
  assert.equal(again.skip, 'bk-already-dispatched', '同批欠项不重复派');
  // 暂停中跳过；过了冷却期自动放一次
  setBkState(store, { state: 'paused', pausedAt: new Date(now).toISOString(), reason: '额度不足' });
  assert.equal(bookkeeperDispatch({ storeRoot: store, sid: 'sess00000001', runner: 'workbuddy', prefs: withHost, now }).skip, 'bk-paused');
  const laterAt = now + 31 * 60000;
  fs.utimesSync(src, new Date(laterAt), new Date(laterAt));   // 那段对话仍在活跃，才谈得上续补
  const later = bookkeeperDispatch({ storeRoot: store, sid: 'sess00000001', runner: 'workbuddy', prefs: withHost, now: laterAt });
  assert.equal(later.dispatched, true, '冷却期过后自动试着续补，额度恢复不用手动开关');
  fs.rmSync(base, { recursive: true, force: true });
});

test('前台补账前台会话队列：入队→接单→收口，brief 不 spawn、失败文案可读', () => {
  const base = fixture('bk-front-queue');
  const store = `${base}/store`;
  fs.mkdirSync(store, { recursive: true });
  writePrefs(store, { host: { opencode: { foreground: 'bookkeeper' } } });
  const task = { host: 'opencode', sid: 'sess00000009', sid8: 'sess0000', targetRunner: 'workbuddy',
    brief: '[convledger · 前台补账] 用你自己额度补 sess0000', fingerprint: 'fp', items: 2, at: new Date().toISOString() };
  try {
    // RULES §19：不许 headless / 中转代理，只能注入补账工自己的前台会话
    assert.ok(!fs.existsSync(path.join(tools, 'bin', 'bookkeeper-run.mjs')), 'headless 补账执行器必须删除');
    const hookSrc = fs.readFileSync(path.join(tools, 'hooks', 'ledger-brief.mjs'), 'utf8');
    assert.doesNotMatch(hookSrc, /spawn\(process\.execPath, \[runner/, 'hook 不许 detached 拉补账执行器');
    const pluginSrc = fs.readFileSync(path.join(tools, 'hooks', 'opencode-plugin.js'), 'utf8');
    assert.match(pluginSrc, /ctx\.session\.prompt\(/, 'OpenCode 插件要把 brief 注入前台会话');
    assert.doesNotMatch(pluginSrc, /spawn\([^\n]*'run'/, '插件不许 detached 拉起 opencode run');
    assert.match(pluginSrc, /\['bookkeeper', '--session', sid\]/, '取单要记下接单会话，供收口核对');
    assert.match(pluginSrc, /bookkeeper-finish/, '队列空时插件要收口，否则 OpenCode 说「本轮结束」状态仍 running');
    const ocHookSrc = fs.readFileSync(path.join(tools, 'hooks', 'opencode.mjs'), 'utf8');
    assert.match(ocHookSrc, /st\.workerSid !== sid/, '收口只认接单的那段会话，别人聊天不许误收');
    // 入队 → 前台会话接单 → 状态 running
    enqueueBookkeeperTask(store, task);
    assert.ok(fs.existsSync(queueFile(store, 'opencode')), '派活只落队列');
    const taken = takeBookkeeperTask(store, 'opencode');
    assert.equal(taken.brief, task.brief);
    assert.ok(!fs.existsSync(queueFile(store, 'opencode')), '取走即删，防同一 brief 被重复注入');
    markBookkeeperRunning(store, 'opencode', taken, 'ses_worker_1');
    assert.equal(readBookkeeperState(store).state, 'running');
    assert.equal(readBookkeeperState(store).workerSid, 'ses_worker_1', '接单会话要记下来，收口才认得出是谁');
    assert.equal(bookkeeperView(store).short, '正在补 workbuddy · 2 项');
    // 真机报错映射成短句，完整原文仍可悬浮看
    setBkState(store, { state: 'failed', reason: '补账运行失败：\u001b[91mError: Free usage limit reached\u001b[0m' });
    assert.equal(bookkeeperView(store).short, '补账失败 · OpenCode 免费额度已用完');
    assert.match(bookkeeperView(store).title, /Free usage limit reached/, '完整原文留 title');
    setBkState(store, { state: 'paused', reason: '额度不足，补账已自动暂停' });
    assert.equal(bookkeeperView(store).short, '补账暂停 · 额度不足');
    // 前台会话 Stop 收口：running → idle，计数加一，指纹留给补后复查
    setBkState(store, { state: 'running', host: 'opencode', targetSid: task.sid, targetRunner: 'workbuddy', fingerprint: 'fp', done: 2 });
    const f = finishBookkeeperRound(store);
    const st = readBookkeeperState(store);
    assert.equal(st.state, 'idle');
    assert.equal(st.done, 3);
    assert.equal(st.fingerprint, 'fp');
    assert.ok(f.skip, '目标账本不存在时复查如实跳过，不影响收口');
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('常驻补账会话：登记复用/钉住/清除，定时器主动取单不用用户先发消息', () => {
  const base = fixture('bk-resident-worker');
  const store = `${base}/store`;
  fs.mkdirSync(store, { recursive: true });
  try {
    // 静默认证：插件定时器主动注入，仍是 OpenCode 自己的前台会话（RULES §19 不许 headless）
    const pluginSrc = fs.readFileSync(path.join(tools, 'hooks', 'opencode-plugin.js'), 'utf8');
    assert.match(pluginSrc, /setInterval\(\(\) => \{ void pollBookkeeper\(\)/, '插件要起定时器主动轮询补账队列');
    assert.match(pluginSrc, /ctx\.session\.prompt\(\{ sessionID: worker, text: bk, delivery: 'queue' \}\)/, '定时器走 ctx.session.prompt 注入常驻会话');
    assert.match(pluginSrc, /\['pump', '--session', worker\]/, '定时器取单走 pump，不在事件里干等用户消息');
    assert.match(pluginSrc, /claimResident\(\)/, '多实例建常驻会话要抢锁，只建一段');
    assert.doesNotMatch(pluginSrc, /spawn\([^\n]*'run'/, '不许 headless 拉起 opencode run');
    const ocHookSrc = fs.readFileSync(path.join(tools, 'hooks', 'opencode.mjs'), 'utf8');
    assert.match(ocHookSrc, /export function pumpForOpencode/, 'CLI 要有主动取单的泵');
    assert.match(ocHookSrc, /export function bookkeeperWorkerCommand/, 'CLI 要有常驻会话登记命令');
    assert.match(ocHookSrc, /export function abortBookkeeperForOpencode/, '注入失败要有兜底收口，别卡 running');

    // 原子取单：一份 brief 只能被取一次（多插件实例同时轮询不重复烧额度）
    const p = queueFile(store, 'opencode');
    enqueueBookkeeperTask(store, { host: 'opencode', brief: 'ONE', at: new Date().toISOString() });
    const a = takeBookkeeperTask(store, 'opencode');
    const b = takeBookkeeperTask(store, 'opencode');
    assert.equal(a?.brief, 'ONE');
    assert.equal(b, null, '同一份 brief 第二次取已空');
    assert.ok(!fs.existsSync(p), '取走即删（rename 原子版）');

    // 常驻会话登记：自动登记可覆盖；pinned 不许被自动登记顶掉；clear 后归零
    assert.equal(readBookkeeperWorker(store).sid, null);
    writeBookkeeperWorker(store, { sid: 'ses_auto_1', mode: 'auto' });
    assert.equal(readBookkeeperWorker(store).sid, 'ses_auto_1');
    writeBookkeeperWorker(store, { sid: 'ses_auto_2', mode: 'auto' });
    assert.equal(readBookkeeperWorker(store).sid, 'ses_auto_2', '自动登记可换会话');
    writeBookkeeperWorker(store, { sid: 'ses_pinned', mode: 'pinned' });
    writeBookkeeperWorker(store, { sid: 'ses_auto_3', mode: 'auto' });
    assert.equal(readBookkeeperWorker(store).sid, 'ses_pinned', '用户钉住的常驻会话不被自动登记覆盖');
    clearBookkeeperWorker(store);
    assert.equal(readBookkeeperWorker(store).sid, null, '清除后下次可重建');
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('补后复查 B1：欠项变了派下一批，指纹没变去重，连续空转有上限', () => {
  const base = fixture('bk-followup');
  const store = `${base}/store`;
  fs.mkdirSync(store, { recursive: true });
  const sid = 'sess00000002';
  const src = `${base}/s.jsonl`;
  fs.writeFileSync(src, synthLines(sid, 6, 'D:/f'));
  fs.utimesSync(src, new Date(), new Date());
  fs.mkdirSync(`${store}/${sid}`, { recursive: true });
  fs.writeFileSync(`${store}/${sid}/ledger.json`, JSON.stringify({
    sessionId: sid, runner: 'workbuddy', sourceFile: src, cwd: 'D:/f', segments: [],
  }));
  const b = structuredClone(built);
  b.sessionId = sid; b.ledger.sessionId = sid; b.ledger.sourceFile = src;
  const d = writeStore(store, b); fs.rmSync(`${d}/summaries.json`, { force: true });
  writePrefs(store, { host: { opencode: { foreground: 'bookkeeper' } } });
  try {
    setBkState(store, { state: 'idle', host: 'opencode', targetSid: sid, fingerprint: 'stale' });
    const f = bookkeeperFollowup({ storeRoot: store, targetSid: sid, cur: { chain: 0 } });
    assert.equal(f.remaining > 0, true, '复查要真的读欠项，不是凭上一轮返回码');
    assert.equal(f.d?.dispatched, true, '欠项指纹变了就派下一批');
    const fp = f.d.fingerprint;
    assert.equal(readBookkeeperState(store).targetSid, sid, '目标全 ID 要落状态，供下一轮复查定位账本');

    setBkState(store, { state: 'idle', host: 'opencode', targetSid: sid, fingerprint: fp });
    const same = bookkeeperFollowup({ storeRoot: store, targetSid: sid, cur: { chain: 1 } });
    assert.equal(same.d?.skip, 'bk-already-dispatched', '补完没清掉欠项时不重复烧额度');

    const capped = bookkeeperFollowup({ storeRoot: store, targetSid: sid, cur: { chain: 6 } });
    assert.equal(capped.skip, 'bk-followup-cap', '连续几轮空转要停手，不能无限派');
    assert.match(fs.readFileSync(path.join(tools, 'hooks', 'ledger-brief.mjs'), 'utf8'), /takeBookkeeperBrief\(/,
      '补账工自己的前台会话要从队列接单，不再 detach 执行器');
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('新接入默认不建历史：后台档位是「关」，setup 只建当前这一段', () => {
  const fresh = readPrefs(fixture('prefs-default'));
  assert.equal(fresh.autoBuild, 'off', '默认档位必须是关——新机器接入不许在后台把历史全建一遍');
  assert.equal(AUTO_BUILD_MODES[0], 'off', '档位列表第一项是关，界面下拉的默认落点才对');

  const r = spawnSync(process.execPath, [`${tools}/bin/convledger.mjs`, 'setup', '--check'], {
    cwd: tools, encoding: 'utf8', timeout: 120000,
    env: { ...process.env, CONVLEDGER_NO_RESIDENT_HUB: '1' },
  });
  const text = String(r.stdout || '') + String(r.stderr || '');
  assert.match(text, /只建当前这一段（默认，历史不建）/, '计划里要写明只建当前一段');
  assert.ok(!/最近 20/.test(text), '不该再出现「最近 20 段账」');

  // 按 Agent 选装：--client qoder 只计划 Qoder，别家标「不装」，不许一键全装
  const rq = spawnSync(process.execPath, [`${tools}/bin/convledger.mjs`, 'setup', '--check', '--client', 'qoder'], {
    cwd: tools, encoding: 'utf8', timeout: 120000,
    env: { ...process.env, CONVLEDGER_NO_RESIDENT_HUB: '1' },
  });
  const tq = String(rq.stdout || '') + String(rq.stderr || '');
  assert.match(tq, /只装：Qoder/, '--client qoder 要只装 Qoder');
  assert.match(tq, /计划：Skill Qoder · hooks Qoder/, '--client qoder 的安装计划只能有 Qoder');
  assert.ok(!/计划：Skill .*Claude Code/.test(tq), '--client qoder 不许把别家也列进安装计划');
  // 未知 Agent 要报错退出，不能悄悄装全部
  const rb = spawnSync(process.execPath, [`${tools}/bin/convledger.mjs`, 'setup', '--check', '--client', 'bogus'], {
    cwd: tools, encoding: 'utf8', timeout: 120000,
    env: { ...process.env, CONVLEDGER_NO_RESIDENT_HUB: '1' },
  });
  assert.equal(rb.status, 1, '未知 Agent 要非零退出');
  assert.match(String(rb.stdout || '') + String(rb.stderr || ''), /未知 Agent/, '要明说未知 Agent');
});


test('补账分小批：只补最近的几块、逐轮往前，不许一次全补', () => {
  const src = fs.readFileSync(new URL('../hooks/ledger-brief.mjs', import.meta.url), 'utf8');
  assert.match(src, /pickSummaryBatch\(/, '要用分批函数，别一次全补');
  assert.match(src, /本轮只补最近的 \$\{batch\.length\} 块/, '提示要写明本轮只补最近几块');
  assert.match(src, /digest --block \$\{batch\.join\(','\)\}/, '取材要按本轮批次给 --block，不是全拿');
  assert.ok(!/一次拿全部缺块|不带 \*\*--block\*\*/.test(src), '旧的「一次全补」文案必须清掉');
  assert.match(src, /summarise --put - --session/, '落盘仍是 summarise --put -（合并式，只写本轮几块）');
  // 分批规则：每轮最多 4 块；进入往日积压每轮 1 块；欠账少也不一次全补
  const r = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  assert.deepEqual(pickSummaryBatch(r(1, 63), 63), [60, 61, 62, 63], '全缺 1..63：本轮只补最近 4 块');
  assert.deepEqual(pickSummaryBatch(r(1, 59), 63), [59], '已进入往日积压：每轮只往前补 1 块');
  assert.deepEqual(pickSummaryBatch(r(1, 8), 8), [5, 6, 7, 8], '欠账 8 块也只补最近 4 块，不一次全补');
  assert.deepEqual(pickSummaryBatch(r(1, 3), 3), [1, 2, 3], '欠账 ≤4 块时本轮补完，但上限仍是 4');
});

test('协作画像随 brief 注入：按维度去重，只挑「怎么配合他」那几类', () => {
  const base = fixture('collab-brief');
  const root = path.join(base, 'store');
  fs.mkdirSync(root, { recursive: true });
  const userDir = path.join(base, 'user');
  fs.mkdirSync(userDir, { recursive: true });
  fs.writeFileSync(path.join(userDir, 'memories.json'), JSON.stringify({
    schema: MEMORIES_SCHEMA, scope: 'user', revision: 1, appliedOperations: [], history: [],
    entries: [
      { id: 'U01', class: '画像', topic: 'a', text: '验收看真跑通，只有外形能点不算做完。', dimension: '验收', evidence: [{ sid: 'legacy', rid: 'R01' }] },
      { id: 'U02', class: '画像', topic: 'b', text: '附件与导出不许落在库根。', dimension: '边界', evidence: [{ sid: 'legacy', rid: 'R01' }] },
      { id: 'U03', class: '画像', topic: 'c', text: '第二条验收类不该顶掉别的维度。', dimension: '验收', evidence: [{ sid: 'legacy', rid: 'R01' }] },
    ],
  }));

  const c = collabBrief(root, 'p-test');
  assert.equal(c.length, 2, '默认取两条，不能把整张表塞进注入');
  assert.deepEqual(c.map((x) => x.tag), ['验收', '边界'], '按维度优先级排，且同一维度只取一条');

  const text = briefText({ mainSteps: 1, steps: [], tasks: [], phases: [], chapters: [], nodes: [] }, [], c);
  assert.ok(text.includes('协作（这个人在这类事上要的'), 'brief 里要有这一段的抬头');
  assert.ok(text.includes('附件与导出不许落在库根'), '条目正文要进来');
  const empty = briefText({ mainSteps: 1, steps: [], tasks: [], phases: [], chapters: [], nodes: [] }, [], []);
  assert.ok(!empty.includes('协作（这个人'), '没有画像时不许冒出空段');
  fs.rmSync(base, { recursive: true, force: true });
});

test('协作画像按当前任务选相关条目，验收/边界/反馈不丢', () => {
  const base = fixture('collab-task');
  const root = path.join(base, 'store');
  fs.mkdirSync(root, { recursive: true });
  const userDir = path.join(base, 'user');
  fs.mkdirSync(userDir, { recursive: true });
  const userEntries = [
    { id: 'U01', class: '画像', dimension: '验收', text: '提交前要跑全量测试。', at: '2026-11-01' },
    { id: 'U02', class: '画像', dimension: '边界', text: '只改点名的文件。', at: '2026-11-01' },
    { id: 'U03', class: '画像', dimension: '反馈', text: '先给结论再给细节。', at: '2026-11-01' },
    { id: 'U04', class: '画像', dimension: '偏好', text: '画布要能拖拽缩放。', scenes: ['ui'], at: '2026-11-01' },
    { id: 'U05', class: '画像', dimension: '背景', text: '做过电路设计。', at: '2026-11-01' },
    { id: 'U06', class: '画像', dimension: '目标', text: '文档要写清迁移步骤。', scenes: ['docs'], at: '2026-11-01' },
    { id: 'U07', class: '画像', dimension: '偏好', text: '海报只用本地字体。', scenes: ['graphic'], at: '2026-11-01' },
    { id: 'U08', class: '画像', dimension: '规则', text: '海报先出黑白稿再上色。', scenes: ['graphic'], at: '2026-11-01' },
  ].map((e) => ({ ...e, evidence: [{ sid: 'legacy', rid: 'R01' }] }));
  fs.writeFileSync(path.join(userDir, 'memories.json'), JSON.stringify({
    schema: MEMORIES_SCHEMA, scope: 'user', revision: 1, appliedOperations: [], history: [], entries: userEntries,
  }));
  const projectDirKey = projectKey(path.join(base, 'workspace'));
  const sid = 'collabtask00001';
  const hash = 'abcdef123456';
  const memberDir = path.join(root, sid);
  fs.mkdirSync(memberDir, { recursive: true });
  fs.writeFileSync(path.join(memberDir, 'ledger.json'), JSON.stringify({
    sessionId: sid, runner: 'qoder', cwd: path.join(base, 'workspace'), builtAt: '2026-11-01T00:00:00.000Z',
    segments: [{ id: 'S01', contentHash: hash }],
  }));
  fs.writeFileSync(path.join(memberDir, 'claims.json'), JSON.stringify({
    S01: { basis: 'verified', text: '先做导出' },
  }));
  const projDir = path.join(base, 'projects', projectDirKey);
  fs.mkdirSync(projDir, { recursive: true });
  fs.writeFileSync(path.join(projDir, 'memories.json'), JSON.stringify({
    schema: MEMORIES_SCHEMA, scope: 'project', project: projectDirKey, revision: 1, appliedOperations: [], history: [],
    entries: [{ id: 'M01', class: '规则', dimension: '目标', text: '这个项目先做导出。', at: '2026-11-01',
      evidence: [{ sid, seg: 'S01', hash, kind: 'claim', quote: '先做导出' }] }],
  }));

  const a = collabBrief(root, projectDirKey, { scenes: ['ui'] });
  const at = a.map((x) => x.tag);
  for (const core of ['验收', '边界', '反馈']) assert.ok(at.includes(core), `核心维度 ${core} 不能丢`);
  assert.ok(a.some((x) => /画布要能拖拽缩放/.test(x.text)), 'UI 场景要选到带 ui 标签的画像');
  assert.ok(!a.some((x) => /电路设计/.test(x.text)), '不相关背景不该占注入名额');
  assert.ok(!a.some((x) => /迁移步骤/.test(x.text)), '带 docs 标签的条目不在 UI 场景里凑数');
  assert.ok(!a.some((x) => /本地字体/.test(x.text)), '带 graphic 标签的条目不能靠维度兜底混进 UI 场景');
  assert.ok(a.some((x) => /这个项目先做导出/.test(x.text)), '项目规则不按用户场景过滤');

  const b = collabBrief(root, projectDirKey, { scenes: ['docs'] });
  assert.ok(b.some((x) => /迁移步骤/.test(x.text)), '文档场景要换到带 docs 标签的画像');
  assert.ok(!b.some((x) => /画布要能拖拽缩放/.test(x.text)), 'UI 条目不继续占文档场景');

  const g = collabBrief(root, projectDirKey, { scenes: ['graphic'] });
  assert.ok(g.some((x) => /本地字体/.test(x.text)), '平面场景要选到带 graphic 标签的画像');
  assert.ok(g.some((x) => /黑白稿/.test(x.text)), '同一场景可以命中多条不同维度的画像');
  assert.ok(!g.some((x) => /画布要能拖拽缩放/.test(x.text)), '显式标签优先于维度兜底');

  const hybrid = collabBrief(root, projectDirKey, { scenes: ['ui'], context: '迁移步骤' });
  assert.ok(hybrid.some((x) => /迁移步骤/.test(x.text)), '关键词命中可以越过场景标签补进来');
  const hybrid2 = collabBrief(root, projectDirKey, { scenes: ['ui'], context: '海报先出黑白稿' });
  assert.ok(hybrid2.some((x) => /黑白稿/.test(x.text)), '关键词命中也能把别的场景条目拉进来');

  const scenes = briefScenes({
    steps: [{ step: 3, dominant: 'PT1', sum: { title: '画布拖拽' } }],
    phases: [{ from: 1, to: 3, short: '界面', doing: '调画布' }],
    tasks: [{ id: 'PT1', title: '画布交互' }],
  }, [{ id: 'R1', text: '还要能缩放', done: false }]);
  assert.ok(scenes.includes('ui'), 'briefScenes 要认出画布/界面场景');
  const poster = briefScenes({ steps: [{ step: 1, sum: { title: '做展览海报设计' } }], phases: [], tasks: [] }, []);
  assert.ok(poster.includes('design') && poster.includes('graphic'), '海报设计要识别成设计/平面场景');
  const testPlan = briefScenes({ steps: [{ step: 1, sum: { title: '做测试计划' } }], phases: [], tasks: [] }, []);
  assert.ok(testPlan.includes('plan') && testPlan.includes('test'), '测试计划要同时识别计划与测试');
  const toolHabit = briefScenes({ steps: [{ step: 1, sum: { title: '使用工具的习惯' } }], phases: [], tasks: [] }, []);
  assert.ok(toolHabit.includes('tooling') || toolHabit.includes('tool-choice'), '工具使用要识别工具/习惯场景');
  fs.rmSync(base, { recursive: true, force: true });
});

test('记忆归纳按增量触发：攒够经验块或会话才到期，判据不看日历', () => {
  const base = fixture('memory-due');
  const root = path.join(base, 'store');
  const projKey = 'p-000000000001';
  const projDir = path.join(base, 'projects', projKey);
  fs.mkdirSync(projDir, { recursive: true });
  const sid = 'aaaaaaaa-0000-0000-0000-000000000001';
  const dir = path.join(root, sid);
  fs.mkdirSync(dir, { recursive: true });
  const src = path.join(base, 's.jsonl');
  fs.writeFileSync(src, '{"x":1}\n');
  fs.writeFileSync(path.join(dir, 'ledger.json'), JSON.stringify({ sessionId: sid, sourceFile: src, builtAt: new Date().toISOString() }));

  const writeSums = (n) => {
    const blocks = {};
    for (let i = 1; i <= n; i++) blocks[String(i)] = { segs: ['S01'], hash: 'h' + i, lesson: '经验 ' + i, at: new Date().toISOString() };
    fs.writeFileSync(path.join(dir, 'summaries.json'), JSON.stringify({ blocks }));
  };
  fs.writeFileSync(path.join(projDir, 'progress-state.json'), JSON.stringify({ checkpoints: { [sid]: {} } }));

  // 记忆表为空 + 只有 3 条经验 → 不够（阈值 8）
  writeSums(3);
  let d = memoryDue(root, projKey);
  assert.equal(d.project.due, false, '3 条经验不够触发归纳');
  assert.equal(d.project.lessons, 3, '计数要如实');

  // 攒到 8 条 → 到期
  writeSums(8);
  d = memoryDue(root, projKey);
  assert.equal(d.project.due, true, '8 条带经验的块该触发项目记忆归纳');
  assert.equal(d.project.lessons, 8);

  // 刚归纳过（表里有更晚的条目）→ 增量归零
  fs.writeFileSync(path.join(projDir, 'memories.json'), JSON.stringify({
    schema: MEMORIES_SCHEMA, scope: 'project', revision: 1, appliedOperations: [], history: [],
    entries: [{ id: 'P01', class: '经验', topic: 'x', text: '刚归纳过的一条。', at: new Date(Date.now() + 1000).toISOString() }],
  }));
  d = memoryDue(root, projKey);
  assert.equal(d.project.lessons, 0, '归纳时间之后才算新增');
  assert.equal(d.project.due, false, '刚归纳完不该立刻又催');

  // 会话数够也算到期（阈值 3 个新会话）
  assert.ok(MEMORY_PROJECT_SESSION_DUE === 3, '会话阈值是启动值 3');
  fs.rmSync(base, { recursive: true, force: true });
});

test('宿主派活走能力表：五档各出各的文案，覆盖文件改一家不动代码', () => {
  const caps = { ...DEFAULT_CAPS };
  const sess = dispatchFor('qoder', caps);
  assert.ok(sess.includes('后台工作会话') && sess.includes('create_chat_session'), '独立会话通道要给出开新会话的办法');
  assert.ok(!sess.includes('子代理'), '独立会话通道不该提子代理');

  const asyncTxt = dispatchFor('workbuddy', caps);
  assert.ok(asyncTxt.includes('run_in_background: true'), '异步子代理通道要带异步参数');
  assert.ok(asyncTxt.includes('不要等它'), '异步通道必须写「派完就走」');

  assert.ok(dispatchFor('codex', caps).includes('什么都不做'), '不派通道要明确允许「不做」');
  assert.ok(dispatchFor('some-new-host', caps).includes('什么都不做'), '表里没有的宿主按不派处理，不猜它的工具名');
  assert.ok(dispatchFor('x', { x: { channel: 'subagent-sync', tool: 'Task' } }).includes('占住本轮'), '同步通道要把代价写出来');

  // 插件自动派：agent 什么都不该做（再派一次只会多开一段重复会话）
  const plug = dispatchFor('opencode', caps);
  assert.ok(plug.includes('插件自己派活') && plug.includes('不必做任何事'), '插件通道要明确 agent 不用做');
  assert.ok(!plug.includes('run_in_background'), '插件通道不该给 agent 异步子代理的参数指令（文案里「不要另开子代理」是否定式，允许）');

  const base = fixture('host-caps');
  const root = path.join(base, 'store');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(base, 'host-caps.json'), JSON.stringify({
    hosts: { 'claude-code': { channel: 'none', verified: '本机实测：不等待会丢结果' } },
  }));
  const loaded = loadCaps(root);
  assert.equal(loaded.caps['claude-code'].channel, 'none', '覆盖文件要能改通道');
  assert.equal(loaded.caps['claude-code'].overridden, true, '要标记这行来自覆盖');
  assert.equal(loaded.caps.qoder.channel, 'session', '没写的继续用默认表');
  assert.ok(dispatchFor('claude-code', loaded.caps).includes('什么都不做'), '覆盖后文案跟着变');
  fs.rmSync(base, { recursive: true, force: true });
});

test('upgrade：版本水位与常驻进程任一落后都要提示，一致时闭嘴', () => {
  assert.equal(noticeFor({ head: 'abc', deployedHead: 'abc', hubStart: 9000, stamp: 8000 }), false, '水位一致且 hub 新于源码：不提示');
  assert.equal(noticeFor({ head: 'abc', deployedHead: 'old', hubStart: 9000, stamp: 8000 }), true, '拉了新代码没登记：要提示');
  assert.equal(noticeFor({ head: 'abc', deployedHead: null, hubStart: 9000, stamp: 8000 }), true, '从没登记过：要提示');
  assert.equal(noticeFor({ head: 'abc', deployedHead: 'abc', hubStart: 1000, stamp: 8000 }), true, '水位一致但 hub 早于源码：要提示');
  assert.equal(noticeFor({ head: null, deployedHead: 'abc', hubStart: 9000, stamp: 8000 }), false, '非 git 检出且进程不落后：不误报');
});

test('upgrade：内容指纹判旧版——原样重写/文档改动不误报，代码真变才报', async () => {
  const { codeFingerprint, hubCodeHash, deriveVersionState, skillDocState, skillDocFingerprint, alignDeployWatermark, readDeploy, writeDeploy } = await import('../src/upgrade.mjs');
  const tool = fixture('fingerprint');
  const src = path.join(tool, 'src');
  const web = path.join(tool, 'web');
  fs.mkdirSync(src, { recursive: true });
  fs.mkdirSync(web, { recursive: true });
  fs.mkdirSync(path.join(tool, 'skill', 'convledger'), { recursive: true });
  fs.writeFileSync(path.join(src, 'a.mjs'), 'export const a = 1;\n');
  fs.writeFileSync(path.join(web, 'app.js'), 'var a = 1;\n');
  fs.writeFileSync(path.join(tool, 'skill', 'convledger', 'SKILL.md'), '# skill\n');

  const base = codeFingerprint(tool);
  assert.ok(base && /^[0-9a-f]{24}$/.test(base), '代码指纹要是 24 位 hex');

  // 原样重写（hook 安装器重落一遍）：mtime 变了、内容没变 → 指纹不变，不得判旧版。
  const later = new Date(Date.now() + 3600e3);
  fs.utimesSync(path.join(src, 'a.mjs'), later, later);
  assert.equal(codeFingerprint(tool), base, '文件被原样重写，指纹不变');
  const state = deriveVersionState({
    head: 'abc', deployedHead: 'abc', hubStart: 1, stamp: Date.now() + 7200e3,
    codeHash: base, hubHash: base, deployedHash: base, hasDeploy: true, hasHub: true,
    skillsOk: true, skillDocOk: true,
  });
  assert.equal(state.state, 'installed', 'hub 跑的就是当前代码，不得报运行旧版');

  // 文档改动（README/docs）不在代码面 → 指纹不变 → 水位不误报过期。
  fs.mkdirSync(path.join(tool, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(tool, 'docs', 'x.md'), 'hello\n');
  assert.equal(codeFingerprint(tool), base, '文档改动不影响代码指纹');

  // 代码真变了 → 指纹变化 → hub/水位都要判旧版。
  fs.writeFileSync(path.join(src, 'a.mjs'), 'export const a = 2;\n');
  const changed = codeFingerprint(tool);
  assert.notEqual(changed, base, '代码内容变了，指纹必须变');
  assert.equal(deriveVersionState({ head: 'abc', deployedHead: 'abc', codeHash: changed,
    hubHash: base, hasHub: true }).state, 'running-old', 'hub 落后 → 运行旧版');
  assert.equal(deriveVersionState({ head: 'abc', deployedHead: 'def', codeHash: changed,
    deployedHash: base, hasDeploy: true }).state, 'outdated', '水位落后 → 版本过期');

  // 根治：hub 跑的就是当前代码、副本实时一致 → 登记簿滞后不染红每张宿主卡。
  const liveArgs = { head: 'abc', deployedHead: 'old', codeHash: changed, deployedHash: base,
    hubHash: changed, hasHub: true, hasDeploy: true };
  assert.equal(deriveVersionState({ ...liveArgs, skillsOk: true, skillDocOk: false }).state,
    'installed', 'hub 是最新且副本一致：登记簿/正本快照滞后不算版本过期');
  assert.equal(deriveVersionState({ ...liveArgs, skillsOk: false, skillDocOk: false }).state,
    'outdated', '副本没同步是真过期，兜底不能吞');

  // hub 启动自愈水位：只认 hub 指纹一致，且幂等、不碰正本内容 hash。
  writeDeploy(tool, { head: 'old', codeHash: base, skillCodeHash: base, skillDocHash: skillDocFingerprint(tool) });
  assert.equal(alignDeployWatermark(tool, { hubHash: base }).aligned, false, 'hub 指纹不匹配不得对齐');
  assert.equal(readDeploy(tool).codeHash, base, '不匹配时水位原样保留');
  const aligned = alignDeployWatermark(tool, { hubHash: changed, hubStartedAt: '2026-12-02T00:00:00.000Z' });
  assert.equal(aligned.aligned, true, 'hub 跑新代码时对齐水位');
  assert.equal(readDeploy(tool).codeHash, changed, '水位追上当前代码');
  assert.equal(readDeploy(tool).skillCodeHash, changed, '正本快照随代码对齐');
  assert.equal(readDeploy(tool).skillDocHash, skillDocFingerprint(tool), '正本内容 hash 不动，§15 守卫保留');
  assert.equal(readDeploy(tool).hubStartedAt, '2026-12-02T00:00:00.000Z', 'hub 启动时间同步登记');
  assert.equal(alignDeployWatermark(tool, { hubHash: changed }).reason, 'already-current', '重复对齐幂等');

  // hub.json 里没指纹的老 hub → 回退到 mtime 判据，保证升级兼容。
  const hubFile = path.join(tool, 'out', 'hub.json');
  fs.mkdirSync(path.dirname(hubFile), { recursive: true });
  fs.writeFileSync(hubFile, JSON.stringify({ startedAt: '2026-01-01T00:00:00.000Z' }));
  assert.equal(hubCodeHash(tool), null, '老 hub 没有指纹');
  assert.equal(deriveVersionState({ head: 'abc', deployedHead: 'abc', hubStart: Date.parse('2026-01-01T00:00:00.000Z'),
    stamp: Date.now(), codeHash: base, hasHub: true }).state, 'running-old', '老 hub 回退 mtime 判据');

  // 正本快照：没快照不误报；代码变了报 code-changed；正本变了报 doc-changed。
  // 此时代码已是 a=2（上面测「代码真变」留下的），快照必须登记当前指纹，否则自己误报自己。
  const snapshotHash = codeFingerprint(tool);
  writeDeploy(tool, { head: 'abc', codeHash: snapshotHash, skillCodeHash: snapshotHash, skillDocHash: skillDocFingerprint(tool) });
  assert.equal(skillDocState(tool).ok, true, '刚登记快照不误报');
  fs.writeFileSync(path.join(src, 'a.mjs'), 'export const a = 3;\n');
  assert.equal(skillDocState(tool).reason, 'code-changed', '代码落后于正本快照');
  // 代码恢复到快照时的内容，只改正本 → 应报 doc-changed（要跑 install.mjs 刷副本）。
  fs.writeFileSync(path.join(src, 'a.mjs'), 'export const a = 2;\n');
  fs.writeFileSync(path.join(tool, 'skill', 'convledger', 'SKILL.md'), '# skill v2\n');
  assert.equal(skillDocState(tool).reason, 'doc-changed', '正本改了但没同步副本');
  fs.rmSync(path.join(tool, 'out'), { recursive: true, force: true });
  fs.rmSync(tool, { recursive: true, force: true });
});

test('upgrade：水位可读写，源码时间只认源码面不认 out 派生', () => {
  const tool = fixture('upgrade');
  fs.mkdirSync(path.join(tool, 'src'), { recursive: true });
  const src = path.join(tool, 'src', 'a.mjs');
  fs.writeFileSync(src, 'export const a = 1;\n');
  const first = sourceStamp(tool);
  assert.ok(first > 0, '源码文件要能算出时间');

  writeDeploy(tool, { head: 'abc1234', hubStartedAt: '2026-11-13T00:00:00.000Z' });
  assert.equal(readDeploy(tool).head, 'abc1234', '水位写进去要能原样读回');
  assert.equal(readDeploy(tool).hubStartedAt, '2026-11-13T00:00:00.000Z');

  // out/ 是每 20s 就在写的派生目录；把它推到未来也不能让工作台永远判成落后。
  const noisy = path.join(tool, 'out', 'noisy.txt');
  fs.writeFileSync(noisy, 'x');
  const future = new Date(Date.now() + 86400000);
  fs.utimesSync(noisy, future, future);
  assert.equal(sourceStamp(tool), first, 'out 下的新文件不得影响源码时间');
  assert.equal(deployFile(tool), path.join(tool, 'out', 'state', 'deploy.json'));
  fs.rmSync(tool, { recursive: true, force: true });
});

test('版本区 UI 数据：自动版本号与 update.json 形状', async () => {
  const { displayVersion, readRemoteState, markUpdated } = await import('../src/remote-update.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ver-ui-'));
  fs.mkdirSync(path.join(root, 'tool'), { recursive: true });
  fs.mkdirSync(path.join(root, 'tool', 'out', 'state'), { recursive: true });
  fs.writeFileSync(path.join(root, 'tool', 'package.json'), '{"version":"0.3.0"}\n');
  const t = Date.now();
  const git = (argv) => {
    if (argv[0] === 'log') return { status: 0, stdout: 'base-commit\n' };
    if (argv[0] === 'rev-list' && argv[1] === '--count') return { status: 0, stdout: '50\n' };
    if (argv[0] === 'status') return { status: 0, stdout: '' };
    if (argv[0] === 'rev-parse') return { status: 0, stdout: 'cccccccccccccccccccccccccccccccccccccccc\n' };
    return { status: 0, stdout: '' };
  };
  const base = { toolRoot: path.join(root, 'tool'), repoRoot: root, fsApi: fs, gitRunner: git };
  const v = displayVersion(base);
  assert.equal(v.base, '0.3.0');
  assert.equal(v.current, '0.3.50', '基线 patch + 提交数');
  // 缓存：落后 3 个提交、可更新
  fs.writeFileSync(path.join(root, 'tool', 'out', 'state', 'remote-head.json'), JSON.stringify({
    checkedAt: t, localSha: 'aaaaaaaa', remoteSha: 'bbbbbbbb', behind: 3, ahead: 0, hasUpdate: true,
  }));
  const s = readRemoteState({ ...base, now: t });
  assert.equal(s.hasUpdate, true);
  assert.equal(s.current, '0.3.50');
  assert.equal(s.latest, '0.3.53', '新版号 = 当前 + 落后数');
  assert.equal(s.behind, 3);
  assert.equal(s.canUpdate, true);
  assert.equal(s.reason, null);
  // 过期缓存不当真
  assert.equal(readRemoteState({ ...base, now: t + 8 * 24 * 3600e3 }).hasUpdate, false, '7 天前的缓存不提示');
  // 更新后缓存清干净，不再提示
  fs.writeFileSync(path.join(root, 'tool', 'out', 'state', 'remote-head.json'), JSON.stringify({
    checkedAt: t, localSha: 'aaaaaaaa', remoteSha: 'bbbbbbbb', behind: 3, ahead: 0, hasUpdate: true,
  }));
  markUpdated({ ...base, now: t + 1000 });
  assert.equal(readRemoteState({ ...base, now: t + 1000 }).hasUpdate, false, '升级后不再提示');
  // UI 结构断言：左栏常驻真实版本，hero 与 footer 共用更新条
  const html = fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');
  assert.ok(html.includes('id="rail-version"') && html.includes('id="rail-update"'), '左栏版本区要常驻并显示更新入口');
  const updateCss = fs.readFileSync(new URL('../web/app.css', import.meta.url), 'utf8');
  assert.match(updateCss, /\.railcredit \{ display: flex; flex: 0 1 auto; min-width: 0;/, '窄屏版本区必须可收缩，长提示不能挤掉导航');
  assert.match(updateCss, /\.railcredit \.railupdate \{[^}]*max-width: 150px;/, '窄屏升级提示限宽并允许换行');
  assert.match(updateCss, /\.tools \{ top: 60px; right: 16px; \}/, '窄屏工具条不能遮住版本升级按钮');
  assert.match(updateCss, /main \{ padding: 100px 16px 32px; \}/, '窄屏为工具条独立一行留出空间');
  assert.match(updateCss, /grid-template-columns: 32px minmax\(0, 1fr\) auto/, '390px 版本区独立成行，导航不被挤压');
  assert.match(updateCss, /\.tools \{ top: 92px; \}/, '390px 两行侧栏要给工具条留位');
  assert.match(updateCss, /main \{ padding: 132px 16px 32px; \}/, '390px 主区避开两行侧栏');
  const mapSource = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  assert.match(mapSource, /'update', '--port', String\(port0\)/, '升级要重启当前 hub 端口，不能固定回 8765');
  assert.match(mapSource, /activeAfterCheck\?\.state === 'running'/, '并发升级在远端检查后必须再次互斥');
  assert.match(mapSource, /jobFile, jobId, state: 'failed'/, '启动异常与迟到回执都要绑定具体任务');
  assert.match(mapSource, /CONVLEDGER_UPDATE_JOB_ID: jobId/, '子进程终态写入也要拿到任务 id');
  assert.match(mapSource, /pid: child\.pid/, '升级任务要记录子进程 pid，超时才能终止整个进程树');
  const cliSource = fs.readFileSync(new URL('../src/cli.mjs', import.meta.url), 'utf8');
  assert.match(cliSource, /acquireUpgradeLock\(TOOL_ROOT\)/, 'CLI update 与页面升级共享跨进程锁');
  assert.match(cliSource, /CONVLEDGER_UPGRADE_LOCK = lock\.token/, 'git pull 的 post-merge 要认出外层 update 已持锁');
  assert.match(cliSource, /releaseUpgradeLock\(lock\)/, '更新成功或失败都必须释放升级锁');
  assert.match(cliSource, /const failUpdate = \(reason\) => \{[\s\S]*?process\.exitCode = 1;/, 'update 失败只能设退出码，不能 process.exit 跳过 finally 释放锁');
  assert.match(cliSource, /configuredHubPort\(TOOL_ROOT\)/, '不带 --port 时从 hub.json 读取实际端口');
  assert.match(cliSource, /CONVLEDGER_HUB_PORT: String\(port0\)/, 'git pull 的 post-merge 必须拿到当前端口');
  assert.match(cliSource, /runUpgrade\(TOOL_ROOT, \{ port: port0, store: root \}\)/, 'update 自己的升级兜底也不能丢端口');
  assert.match(cliSource, /const jobId = process\.env\.CONVLEDGER_UPDATE_JOB_ID \|\| null;/, 'CLI 终态回执按启动时任务 id 校验');
  assert.ok(html.includes('id="vh-version"') && html.includes('id="gf-version"'), '说明书两处版本号要能被真实版本刷新');
  const js = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.ok(js.includes('/update.json?refresh=1') || js.includes("(refresh ? '?refresh=1' : '')"), 'UI 要能主动触发远端检查');
  assert.ok(js.includes("fetch('/update'") && js.includes("job.state === 'running'"), '升级结果必须等任务终态，不能把没有新版当成功');
  assert.ok(js.includes("retry.textContent = '重试'"), '升级失败且仍可升级时要给重试入口');
  assert.ok(js.includes('请求响应丢失，正在确认服务端任务'), 'POST 响应丢失不能冒充升级失败');
  assert.ok(js.includes("job.reason ? '正在确认升级…'") && js.includes('node.title = job.reason'), '响应丢失后的确认状态要可见，完整原因留 title');
  assert.ok(js.includes('confirmLostUpdate') && js.includes('20000'), '响应丢失后要限时持续确认服务端任务');
  assert.ok(js.includes('new AbortController()') && js.includes('30000'), '升级 POST 要有超时，不能无限挂起');
  assert.match(js, /node\.id === 'rail-update' \? '升级失败'/, '左栏失败提示用短文案，完整原因留 title 与说明页');
  assert.match(js, /60 \* 60 \* 1000/, '页面可见时每小时检查一次');
});

test('页面远端检查：异步不阻塞、单飞、失败保留旧缓存', async () => {
  const { checkRemoteAsync, createRemoteChecker } = await import('../src/remote-update.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'remote-async-'));
  const t = Date.now();
  fs.mkdirSync(path.join(root, 'out', 'state'), { recursive: true });
  fs.writeFileSync(path.join(root, 'out', 'state', 'remote-head.json'), JSON.stringify({ checkedAt: t - 1000, hasUpdate: false }));
  const git = async (argv) => {
    if (argv[0] === 'ls-remote') return { status: 0, stdout: 'bbbbbbbb refs/heads/main\n' };
    if (argv[0] === 'rev-parse') return { status: 0, stdout: 'aaaaaaaa\n' };
    if (argv[2] === 'aaaaaaaa..bbbbbbbb') return { status: 0, stdout: '2\n' };
    return { status: 0, stdout: '0\n' };
  };
  const base = { toolRoot: root, repoRoot: root, gitRunner: git, now: t, force: true };
  const r = await checkRemoteAsync(base);
  assert.equal(r.checked, true);
  assert.equal(r.hasUpdate, true);
  assert.equal(r.behind, 2);
  const offline = await checkRemoteAsync({ ...base, gitRunner: async (argv) => argv[0] === 'ls-remote' ? { status: 1 } : git(argv) });
  assert.equal(offline.checked, false);
  assert.equal(offline.hasUpdate, true, '离线不覆盖最后一次可用结果');
  let calls = 0, release;
  const waiting = new Promise((resolve) => { release = resolve; });
  const once = createRemoteChecker(() => { calls++; return waiting; });
  const a = once({}), b = once({});
  await Promise.resolve();
  assert.equal(calls, 1, '并发页面请求只能跑一次远端检查');
  release('ok');
  assert.deepEqual(await Promise.all([a, b]), ['ok', 'ok']);
  fs.rmSync(root, { recursive: true, force: true });
});

test('升级任务：落盘终态、超时可见、成功失败不互相覆盖', async () => {
  const { writeUpdateJob, readUpdateJob, finishUpdateJob, updateJobFile } = await import('../src/remote-update.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'update-job-'));
  const t = Date.now();
  const file = updateJobFile(root);
  writeUpdateJob(root, { id: 'j1', state: 'running', startedAt: new Date(t).toISOString() });
  assert.equal(readUpdateJob(root, { now: t + 1000 }).state, 'running');
  assert.equal(finishUpdateJob({ toolRoot: root, jobFile: file, state: 'done', now: t + 2000 }).state, 'done');
  assert.equal(finishUpdateJob({ toolRoot: root, jobFile: file, state: 'failed', now: t + 3000 }).state, 'done', '终态不能被迟到消息改写');
  writeUpdateJob(root, { id: 'j2', state: 'running', startedAt: new Date(t).toISOString() });
  assert.equal(finishUpdateJob({ toolRoot: root, jobFile: file, jobId: 'j1', state: 'failed', now: t + 4000 }).state, 'running', '旧任务的迟到回执不能改新任务');
  assert.equal(readUpdateJob(root, { now: t + 16 * 60 * 1000 }).state, 'failed', 'hub 重启后僵尸任务要按超时收尾');
  writeUpdateJob(root, { id: 'j3', state: 'running', startedAt: new Date(t).toISOString(), pid: 43210 });
  const killed = [];
  assert.equal(readUpdateJob(root, { now: t + 16 * 60 * 1000, killer: (pid) => { killed.push(pid); return true; } }).state, 'failed');
  assert.deepEqual(killed, [43210], '超时必须终止旧升级进程，不能只改状态');
  writeUpdateJob(root, { id: 'j4', state: 'running', startedAt: new Date(t).toISOString(), pid: 43211 });
  assert.equal(readUpdateJob(root, { now: t + 16 * 60 * 1000, killer: () => false }).state, 'running', '旧进程终止失败时保持 running，禁止并发重试');
  writeUpdateJob(root, { id: 'j5', state: 'running', startedAt: new Date(t).toISOString() });
  assert.equal(finishUpdateJob({ toolRoot: root, jobFile: file, state: 'failed', now: t + 5000 }).state, 'failed');
  assert.equal(finishUpdateJob({ toolRoot: root, jobFile: file, state: 'done', now: t + 6000 }).state, 'done', '并发终态以成功标记为准');
  assert.equal(finishUpdateJob({ toolRoot: root, jobFile: file, state: 'failed', now: t + 7000 }).state, 'done', '迟到失败不能覆盖成功标记');
  fs.rmSync(root, { recursive: true, force: true });
});

test('升级超时终止：POSIX 根进程退出但进程组残留也不算成功', async () => {
  const { terminateUpdateProcess } = await import('../src/remote-update.mjs');
  let aliveChecks = 0;
  const stillAlive = terminateUpdateProcess(43210, {
    platform: 'linux', signal: () => {}, wait: () => {},
    alive: () => aliveChecks++ === 0, groupAlive: () => true,
  });
  assert.equal(stillAlive, false, '根进程没了但子树还在，必须禁止重试');
  aliveChecks = 0;
  let groupChecks = 0;
  const gone = terminateUpdateProcess(43210, {
    platform: 'linux', signal: () => {}, wait: () => {},
    alive: () => aliveChecks++ === 0, groupAlive: () => ++groupChecks > 2,
  });
  assert.equal(gone, true, '根进程与进程组都消失才允许重试');
});

test('升级跨进程锁：同进程重入、异进程互斥、残留锁保守拒绝', async () => {
  const { acquireUpgradeLock, releaseUpgradeLock, upgradeLockFile } = await import('../src/upgrade.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'upgrade-lock-'));
  try {
    const first = acquireUpgradeLock(root);
    assert.equal(first.ok, true);
    assert.equal(first.owned, true);
    const reentrant = acquireUpgradeLock(root);
    assert.equal(reentrant.ok, true);
    assert.equal(reentrant.owned, false, 'CLI update 外层持锁后，runUpgrade 必须可重入');
    releaseUpgradeLock(reentrant);
    assert.ok(fs.existsSync(upgradeLockFile(root)), '重入释放不能提前拿走外层锁');
    const busy = acquireUpgradeLock(root, { pid: process.pid + 1 });
    assert.equal(busy.ok, false, '另一个活进程持锁时必须拒绝');
    releaseUpgradeLock(first);
    assert.equal(fs.existsSync(upgradeLockFile(root)), false, '外层释放后锁文件必须删除');
    fs.writeFileSync(upgradeLockFile(root), JSON.stringify({ token: 'stale', pid: 999999 }));
    const stale = acquireUpgradeLock(root);
    assert.equal(stale.ok, false, '残留锁不能自动删除，避免恢复竞态误删新锁');
    assert.equal(stale.stale, true);
    assert.ok(fs.existsSync(upgradeLockFile(root)), '保守拒绝时保留现场，供确认后手动清理');
    fs.unlinkSync(upgradeLockFile(root));
    const recovered = acquireUpgradeLock(root);
    assert.equal(recovered.ok, true, '确认并清理残留锁后允许重新升级');
    releaseUpgradeLock(recovered);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('远端新版本提示：git 通道查远端、24h 节流、离线静默、ff-only 闸门', async () => {
  const { checkRemote, remoteUpdateNotice, canFastForward, CHECK_INTERVAL_MS } = await import('../src/remote-update.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'remote-update-'));
  const t = Date.now();
  const calls = [];
  // 注入假 git：ls-remote 返回远端新 SHA，rev-list 报落后 3 个
  const git = (argv) => {
    calls.push(argv.join(' '));
    if (argv[0] === 'ls-remote') return { status: 0, stdout: `bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\trefs/heads/main\n` };
    if (argv[0] === 'rev-parse') return { status: 0, stdout: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n' };
    if (argv[0] === 'rev-list') return { status: 0, stdout: argv[2].startsWith('aaaaaaaa') ? '3\n' : '0\n' };
    if (argv[0] === 'status' && argv[1] === '--porcelain') return { status: 0, stdout: '' };
    return { status: 0, stdout: '' };
  };
  const base = { toolRoot: root, repoRoot: root, fsApi: fs, gitRunner: git, now: t };
  const r = checkRemote(base);
  assert.equal(r.checked, true);
  assert.equal(r.hasUpdate, true);
  assert.equal(r.behind, 3);
  assert.equal(r.localSha, 'aaaaaaaa');
  assert.equal(r.remoteSha, 'bbbbbbbb');
  const n = checkRemote({ ...base, now: t + 1000 });
  assert.equal(n.cached, true, '24h 内只读缓存，不再查 git');
  assert.equal(calls.length, 4, 'ls-remote + rev-parse + 2×rev-list，节流后不再增加');
  assert.match(remoteUpdateNotice({ toolRoot: root, now: t + 1000 }), /更新 convledger/);
  assert.match(remoteUpdateNotice({ toolRoot: root, now: t + 1000 }), /落后 3 个提交/);
  // 过期缓存不提示
  assert.equal(remoteUpdateNotice({ toolRoot: root, now: t + 8 * 24 * 3600e3 }), '');
  // 离线静默：ls-remote 失败，不提示、不覆盖已有缓存
  const offline = checkRemote({ ...base, now: t + 2 * CHECK_INTERVAL_MS, force: true,
    gitRunner: (argv) => argv[0] === 'ls-remote' ? { status: 1, stdout: '' } : git(argv) });
  assert.equal(offline.checked, false);
  assert.match(offline.error, /远端不可达/);
  assert.match(remoteUpdateNotice({ toolRoot: root, now: t + 2 * CHECK_INTERVAL_MS }), /更新 convledger/, '离线保留上次结果但不当新错误');
  // ff-only 闸门：脏工作树拒绝
  assert.equal(canFastForward({ repoRoot: root, gitRunner: git }).ok, true);
  assert.equal(canFastForward({ repoRoot: root,
    gitRunner: (argv) => argv[0] === 'status' ? { status: 0, stdout: ' M src/x.mjs\n' } : git(argv) }).ok, false);
});

test('upgrade：Skill 正本落后于代码要报不同步（堵副本一致但正本旧的盲区）', async () => {
  const { skillDocState, codeStamp, codeFingerprint, skillDocFingerprint, writeDeploy } = await import('../src/upgrade.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'skilldoc-'));
  fs.mkdirSync(path.join(root, 'skill', 'convledger'), { recursive: true });
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.writeFileSync(path.join(root, 'skill', 'convledger', 'SKILL.md'), '# old\n');
  fs.writeFileSync(path.join(root, 'src', 'x.mjs'), 'x\n');
  const base = codeFingerprint(root);
  assert.ok(codeStamp(root) > 0, '代码面 stamp 要读得到');
  // 没有快照的历史水位不误报（升级兼容）
  assert.equal(skillDocState(root).ok, true, '没有同步快照时不误报');
  writeDeploy(root, { head: 'abc', codeHash: base, skillCodeHash: base, skillDocHash: skillDocFingerprint(root) });

  // 代码改了、正本没跟上 → 报 code-changed（不看 mtime）
  fs.writeFileSync(path.join(root, 'src', 'x.mjs'), 'x2\n');
  const stale = skillDocState(root);
  assert.equal(stale.ok, false, '代码指纹变化必须报不同步');
  assert.equal(stale.reason, 'code-changed');
  assert.match(stale.detail, /先改 skill\/convledger\/SKILL\.md/);

  // 代码恢复、正本改了但没刷副本 → 报 doc-changed；重登快照后转绿
  fs.writeFileSync(path.join(root, 'src', 'x.mjs'), 'x\n');
  fs.writeFileSync(path.join(root, 'skill', 'convledger', 'SKILL.md'), '# new\n');
  assert.equal(skillDocState(root).reason, 'doc-changed', '正本改了要提示刷副本');
  writeDeploy(root, { head: 'abc', codeHash: codeFingerprint(root), skillCodeHash: codeFingerprint(root), skillDocHash: skillDocFingerprint(root) });
  assert.equal(skillDocState(root).ok, true, '快照更新后应转绿');
  fs.rmSync(root, { recursive: true, force: true });
});

test('upgrade：命令在帮助里，--check --json 报告四项且只读', () => {
  const help = fs.readFileSync(new URL('../src/cli.mjs', import.meta.url), 'utf8');
  assert.match(help, /convledger upgrade \[--check\]/, '帮助里要有 upgrade，命令表才认得它');
  // 用一个没人监听的端口：hub 必然判落后，且绝不碰真 8765。
  const statePath = path.join(tools, 'out', 'state', 'deploy.json');
  const beforeState = fs.existsSync(statePath) ? fs.readFileSync(statePath, 'utf8') : null;
  // 本机暂停标记会把「hub 没在跑」当作预期状态、从而不报不同步；这条用例要验的是
  // 「有不同步项就返回非零」，所以跑检查时临时移开标记，跑完原样恢复（不影响真状态）。
  const pause = path.join(tools, 'out', 'HUB-PAUSED');
  const savedPause = fs.existsSync(pause) ? fs.readFileSync(pause) : null;
  if (savedPause) fs.rmSync(pause);
  let r;
  try {
    r = spawnSync(process.execPath, ['src/cli.mjs', 'upgrade', '--check', '--json', '--port', '59999'],
      { cwd: tools, encoding: 'utf8', maxBuffer: BIG_BUF });
  } finally {
    if (savedPause) fs.writeFileSync(pause, savedPause);
  }
  assert.equal(r.status, 1, '有不同步项时 --check 要返回非零，脚本才能判断');
  const j = JSON.parse(r.stdout);
  assert.deepEqual(j.items.map((i) => i.name), ['skills', 'skilldoc', 'hub', 'deploy'], '四项分别是副本／正本时效／常驻进程／水位');
  assert.equal(j.ok, false);
  assert.match(j.items.find((i) => i.name === 'hub').detail, /端口 59999/, '不用真端口也要如实说没在跑');
  assert.deepEqual(j.actions, [], '--check 不能有任何动作');
  const afterState = fs.existsSync(statePath) ? fs.readFileSync(statePath, 'utf8') : null;
  assert.equal(afterState, beforeState, '只读检查不改水位文件');
});

test('按需起、显式停：宿主 hook 不再补起工作台，hub 自带门禁；空闲不再自杀（2026-11-15 口径）', () => {
  const src = fs.readFileSync(new URL('../hooks/ledger-brief.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /ensureHubFromHost/, 'hook 不再拉起/保活 hub——后台常驻下线');
  assert.doesNotMatch(src, /'--serve'/, 'hook 不再 spawn hub 进程');
  const map = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(map, /idleTimer/, 'hub 不再按 10 分钟空闲自杀；生命周期交给托盘退出或 map --stop');
  assert.match(map, /timingSafeEqual/, '门禁校验要恒时比较，别用 === 比密钥');
  assert.match(map, /只对桌面应用窗口开放/, '无 token 请求要 403，浏览器 Web 入口下线');
  assert.match(map, /token: hubToken/, 'serveMap 要把 token 交回给启动方');
  const setup = fs.readFileSync(new URL('../src/setup.mjs', import.meta.url), 'utf8');
  assert.match(setup, /export function readHubToken\(/, '启动方要有读 token 的入口');
  assert.match(setup, /Open the convledger app window/, '快捷方式描述别再承诺浏览器入口');
});

test('拉完代码自动升级：post-merge 安装幂等、不覆盖别人的 hook、卸载只摘自己', () => {
  const repo = fixture('git-hook');
  fs.mkdirSync(repo, { recursive: true });
  // 必须是独立仓库：hooksDir 走 git rev-parse，夹具在仓库内会把壳写进真 .git/hooks。
  assert.equal(spawnSync('git', ['init', '-q'], { cwd: repo, encoding: 'utf8' }).status, 0, '临时夹具要 git init 成功');
  const file = hookFile(repo);
  assert.ok(path.resolve(file).startsWith(path.resolve(repo)), 'hooks 路径只能落在临时夹具里');

  assert.equal(installGitHook(repo).action, 'created');
  assert.equal(hookState(repo).mode, 'owned');
  const body = fs.readFileSync(file, 'utf8');
  assert.match(body, /^#!\/bin\/sh/);
  assert.match(body, /convledger-git-post-merge-own/);
  assert.match(body, /exec "\$CL_NODE"/, '整份壳用 exec，git 才会等升级跑完');
  assert.equal(installGitHook(repo).action, 'already');
  assert.equal(fs.readFileSync(file, 'utf8'), body, '重复安装不改一个字');

  assert.equal(removeGitHook(repo).action, 'removed');
  assert.ok(!fs.existsSync(file), '整份自己创建的壳要删掉，不留半截 shebang');

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '#!/bin/sh\necho other-agent\n');
  assert.equal(installGitHook(repo).action, 'appended');
  const merged = fs.readFileSync(file, 'utf8');
  assert.match(merged, /echo other-agent/, '别人原有的 hook 原样保留');
  assert.ok(!merged.includes('exec "$CL_NODE"'), '追加模式不能 exec，会截断别人的逻辑');
  assert.equal(hookState(repo).mode, 'appended');
  assert.equal(removeGitHook(repo).action, 'trimmed');
  const rest = fs.readFileSync(file, 'utf8');
  assert.match(rest, /echo other-agent/);
  assert.ok(!rest.includes('convledger-git-post-merge'), '自己的标记与调用行都摘干净');
  assert.equal(removeGitHook(repo).action, 'foreign-untouched');

  const src = fs.readFileSync(new URL('../hooks/git-post-merge.mjs', import.meta.url), 'utf8');
  assert.match(src, /\[cli, 'upgrade', '--port', String\(port\)\]/, '拉完要真跑 upgrade，并继承当前 hub 端口');
  assert.match(src, /CONVLEDGER_HUB_PORT/, '页面更新要把端口传给 post-merge，避免固定回 8765');
  assert.match(src, /recordedHubPort\(tool\)/, '手工 pull 要从 hub.json 读取实际端口');
  assert.match(src, /process\.exitCode = Number\.isInteger\(r\.status\)/, 'post-merge 失败要把非零退出码交给 Git');
  assert.match(src, /stdio: 'inherit'/, '同步执行，避免 detached 子进程被命令会话清理');
  fs.rmSync(repo, { recursive: true, force: true });
});

test('拉完代码自动升级：实际端口透传、失败回码、外层锁不重复升级', async () => {
  const { runPostMerge } = await import('../hooks/git-post-merge.mjs');
  const tool = fs.mkdtempSync(path.join(os.tmpdir(), 'post-merge-port-'));
  const oldPort = process.env.CONVLEDGER_HUB_PORT;
  const oldLock = process.env.CONVLEDGER_UPGRADE_LOCK;
  try {
    delete process.env.CONVLEDGER_HUB_PORT;
    delete process.env.CONVLEDGER_UPGRADE_LOCK;
    fs.mkdirSync(path.join(tool, 'out'), { recursive: true });
    fs.mkdirSync(path.join(tool, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tool, 'out', 'hub.json'), JSON.stringify({ port: 58767 }));
    const result = path.join(tool, 'args.json');
    fs.writeFileSync(path.join(tool, 'src', 'cli.mjs'),
      `import fs from 'node:fs'; fs.writeFileSync(${JSON.stringify(result)}, JSON.stringify(process.argv.slice(2)));`);
    const r = runPostMerge(tool);
    assert.equal(r.ok, true, `post-merge 失败：${r.error}`);
    assert.deepEqual(JSON.parse(fs.readFileSync(result, 'utf8')), ['upgrade', '--port', '58767']);

    fs.writeFileSync(path.join(tool, 'src', 'cli.mjs'), 'process.exit(7);');
    assert.equal(runPostMerge(tool).status, 7, '子 CLI 失败必须原样回传非零退出码');

    fs.mkdirSync(path.join(tool, 'out', 'state'), { recursive: true });
    fs.writeFileSync(path.join(tool, 'out', 'state', 'upgrade.lock'), JSON.stringify({ token: 'outer-update' }));
    process.env.CONVLEDGER_UPGRADE_LOCK = 'outer-update';
    assert.equal(runPostMerge(tool).skipped, 'update 外层接管同步', '父 update 持锁时 hook 不能二次升级');
  } finally {
    if (oldPort === undefined) delete process.env.CONVLEDGER_HUB_PORT;
    else process.env.CONVLEDGER_HUB_PORT = oldPort;
    if (oldLock === undefined) delete process.env.CONVLEDGER_UPGRADE_LOCK;
    else process.env.CONVLEDGER_UPGRADE_LOCK = oldLock;
    fs.rmSync(tool, { recursive: true, force: true });
  }
});

test('拉完代码自动升级：on/off 带上 git 层', () => {
  const conn = fs.readFileSync(new URL('../src/connection.mjs', import.meta.url), 'utf8');
  assert.match(conn, /git-post-merge\.mjs', \['--install'\]/, '接入工具时装上 pull 后触发器');
  assert.match(conn, /git-post-merge\.mjs', \['--remove'\]/, '断开时一并摘掉，语义对称');
});

test('upgrade：/health 探不到时仍按 hub.json 的 pid 停旧进程，不把旧 hub 报成新起的', () => {
  const tool = fixture('upgrade-hubpid');
  fs.mkdirSync(path.join(tool, 'out'), { recursive: true });
  const file = path.join(tool, 'out', 'hub.json');
  fs.writeFileSync(file, JSON.stringify({ pid: process.pid, port: 8765, startedAt: new Date(0).toISOString() }));
  assert.equal(recordedHubPid(tool), process.pid, '还活着的记录 pid 要认出来');
  assert.equal(recordedHubPid(tool, 59999), null, '别的端口不许拿 8765 的 pid 来凑');
  fs.writeFileSync(file, JSON.stringify({ pid: 99999999, port: 8765, startedAt: new Date(0).toISOString() }));
  assert.equal(recordedHubPid(tool), null, '早就没了的 pid 不能拿去 kill');
  const src = fs.readFileSync(new URL('../src/upgrade.mjs', import.meta.url), 'utf8');
  assert.match(src, /recordedHubPid\(tool, port\)/, '重启前把同端口记录的 pid 一起收进停机名单');
  assert.match(src, /端口上仍是旧 hub/, '探测到旧 pid 不许报成「起新 hub」');
  assert.match(src, /writeShortcuts\(path\.dirname\(tool\)\)/, '每次 upgrade 都要刷新快捷方式，不能等用户删图标');
  fs.rmSync(tool, { recursive: true, force: true });
});

test('upgrade：有动作时结论说「本次已同步」，没动作才说「已是最新」', () => {
  const base = { head: 'abc1234', stamp: Date.now(), items: [] };
  assert.match(upgradeLines({ ...base, actions: ['同步八家 Skill 副本'], ok: true }), /本次已同步到位/);
  assert.match(upgradeLines({ ...base, actions: ['起 hub 超时'], ok: false }), /同步后仍有不同步项/);
  assert.match(upgradeLines({ ...base, actions: [], ok: true }), /已是最新/);
  assert.match(upgradeLines({ ...base, actions: [], ok: false }), /仍有不同步项/);
});

test('hook 的会话根与 ADAPTERS 同源：Claude Code 不再判 no-source，Stop 能补建账本', () => {
  // 真机 2026-11-13：claude -p 的 SessionStart 注了「借来的账本」、Stop 报 no-source。
  // 根因是 hook 自己只列了 Qoder/WorkBuddy 两个根，而 CLI 的 ADAPTERS 早就认 ~/.claude/projects。
  // 根路径按环境变量惰性推导：在 Qoder CN 会话里跑测试时 QODER_CONFIG_DIR 会把 ~/.qoder 改掉，
  // 这里先摘掉覆盖量，按默认形状核对清单是否覆盖全部六家，再原样还原。
  const envKeys = ['QODER_CONFIG_DIR', 'QODER_CN_CONFIG_DIR', 'CLAUDE_CONFIG_DIR', 'WORKBUDDY_CONFIG_DIR', 'CODEX_HOME'];
  const savedEnv = Object.fromEntries(envKeys.map((k) => [k, process.env[k]]));
  let roots;
  try {
    for (const k of envKeys) delete process.env[k];
    roots = sourceRoots();
    for (const tail of ['/.claude/projects', '/.qoder/projects', '/.workbuddy/projects']) {
      assert.ok(roots.some((r) => r.endsWith(tail)), `sourceRoots 少了 ${tail}`);
    }
    assert.deepEqual(roots,
      [...new Set(ADAPTERS.flatMap((a) => a.roots))].map((r) => r.replace(/\\/g, '/')),
      'sourceRoots 必须与 ADAPTERS 完全一致（投影根可被环境变量改写，不许写死路径形状）');
  } finally {
    for (const k of envKeys) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
  }
  const hookSrc = fs.readFileSync(new URL('../hooks/ledger-brief.mjs', import.meta.url), 'utf8');
  assert.match(hookSrc, /function scanRoots\(\)[\s\S]{0,300}sourceRoots\(\)/, 'hook 必须复用 ADAPTERS 的清单，不许再手写一份');
  assert.match(hookSrc, /late-build/, '开场源太短没建账时，收尾要补建一次');

  const base = fixture('claude-hook');
  const SID = 'claude-hook-sid-0001';
  const src = `${base}/claude/projects/D--fixture-claude/${SID}.jsonl`;
  fs.mkdirSync(path.dirname(src), { recursive: true });
  const rec = (n, role, text) => JSON.stringify({
    type: role, ...(role === 'user' ? { userType: 'external', entrypoint: 'cli' } : {}),
    sessionId: SID, uuid: `u${n}`,
    timestamp: new Date(1760000000000 + n * 45000).toISOString(), cwd: 'D:/fixture/claude',
    message: { role, content: [{ type: 'text', text }] },
  });
  fs.writeFileSync(src, [rec(1, 'user', '请给这一段会话建一份账本并说明当前进度'),
    rec(2, 'assistant', '已经建好账本，当前进度写进第一段。')].join('\n') + '\n');
  const env = { ...process.env, CLAUDE_CONFIG_DIR: `${base}/claude`,
    QODER_CONFIG_DIR: `${base}/noq`, WORKBUDDY_CONFIG_DIR: `${base}/nowb`,
    CONVLEDGER_HOOK_STORE: `${base}/store`, CONVLEDGER_HOOK_LOG: `${base}/log.jsonl`,
    CONVLEDGER_NO_RESIDENT_HUB: '1' };
  const stop = spawnSync(process.execPath, ['hooks/ledger-brief.mjs'], {
    cwd: tools, encoding: 'utf8', maxBuffer: BIG_BUF, env,
    input: JSON.stringify({ hook_event_name: 'Stop', session_id: SID, cwd: 'D:/fixture/claude',
      transcript_path: src, stop_hook_active: false }),
  });
  assert.equal(stop.status, 0, `hook 退出 ${stop.status}：${stop.stderr}`);
  const log = fs.readFileSync(`${base}/log.jsonl`, 'utf8');
  assert.doesNotMatch(log, /no-source/, 'Claude Code 的 transcript_path 又被判成根目录外');
  assert.match(log, /late-build/, '收尾时没把开场没建成的账本补起来');
  assert.ok(fs.existsSync(`${base}/store/${SID}/ledger.json`), '补建后账本没落盘');
  const led = JSON.parse(fs.readFileSync(`${base}/store/${SID}/ledger.json`, 'utf8'));
  assert.equal(led.runner, 'claude-code', `runner 认错了：${led.runner}`);
});

test('Qoder CN hook 投递证据归属 .qoder-cn，不误标 Qoder', () => {
  const base = fixture('qoder-cn-hook-evidence');
  const sid = 'qoder-cn-evidence-01';
  const transcript = `${base}/qoder-cn/projects/D--fixture/${sid}.jsonl`;
  const toolName = 'QoderCnEvidenceProbe';
  const hostFile = `${tools}/out/hook-inputs/PostToolUse-qoder-cn-${toolName}-host.json`;
  const genericFile = `${tools}/out/hook-inputs/PostToolUse-${toolName}-host.json`;
  try {
    const env = {
      ...process.env,
      QODER_CONFIG_DIR: `${base}/qoder`,
      QODER_CN_CONFIG_DIR: `${base}/qoder-cn`,
      CONVLEDGER_HOOK_STORE: `${base}/store`,
      CONVLEDGER_HOOK_LOG: `${base}/hook-log.jsonl`,
    };
    const run = spawnSync(process.execPath, ['hooks/ledger-brief.mjs', '--origin', 'host'], {
      cwd: tools, encoding: 'utf8', env,
      input: JSON.stringify({ hook_event_name: 'PostToolUse', session_id: sid, cwd: 'D:/fixture/qoder-cn',
        transcript_path: transcript, tool_name: toolName, tool_input: {}, tool_response: { kind: 'completed', exitCode: 0 } }),
    });
    assert.equal(run.status, 0, run.stderr);
    const shape = JSON.parse(fs.readFileSync(hostFile, 'utf8'));
    assert.equal(shape.host, 'qoder-cn', '.qoder-cn 的投递证据没有归到独立宿主');
    assert.equal(shape.session_id, sid);
    assert.equal(JSON.parse(fs.readFileSync(genericFile, 'utf8')).host, 'qoder-cn');
  } finally {
    fs.rmSync(hostFile, { force: true });
    fs.rmSync(genericFile, { force: true });
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('OpenCode 插件跨实例派活去重：同一 10 分钟窗口只放行一次', () => {
  // 后台 service 与每个 TUI/CLI 各加载一份插件，进程内 Map 挡不住同一事件被派两次
  // （真机留痕成对出现）。插件被复制到用户目录、必须自包含，所以不能抽成公共模块，
  // 这里把函数体取出来单独跑，钉住「落盘分桶 + wx 原子建文件」这个跨进程契约。
  const src = fs.readFileSync(new URL('../hooks/opencode-plugin.js', import.meta.url), 'utf8');
  assert.match(src, /claimDispatch/, '要有跨实例闸门');
  assert.doesNotMatch(src, /lastDispatch/, '不许退回只在进程内生效的 Map 节流');
  assert.match(src, /action: 'throttled'/, '被挡下要留痕，别静默吞掉');
  const body = /function claimDispatch\(sid\)\s*\{[\s\S]*?\n\}/.exec(src)?.[0];
  assert.ok(body, '取不到 claimDispatch 的函数体');
  const dir = fixture('opencode-claim');
  const claim = new Function('fs', 'CLAIM_DIR', 'DISPATCH_GAP_MS', `${body}; return claimDispatch;`)(fs, dir, 600000);
  assert.equal(claim('ses_A'), true, '第一个实例应放行');
  assert.equal(claim('ses_A'), false, '同窗口第二次必须挡下（真机成对派活的根源）');
  assert.equal(claim('ses_B'), true, '别的会话不受影响');
});

test('Claude Code 派活能力表：Agent + run_in_background，不给空指令 Task', () => {
  // 真机 2026-11-13（CLI 2.1.296）：这家派子代理的入口叫 Agent，Task 是
  // TaskCreate/TaskGet/TaskUpdate/TaskList/TaskStop 一组任务表工具。写错名字，模型收到的
  // 就是一条做不到的指令（当轮实测靠模型自己纠正成 Agent 才派成）。
  const c = DEFAULT_CAPS['claude-code'];
  assert.equal(c.channel, 'subagent-async');
  assert.equal(c.tool, 'Agent', '工具名必须是 Agent，不许写回 Task');
  assert.match(c.asyncParam, /run_in_background:\s*true/, '必须显式给后台参数');
  assert.doesNotMatch(c.verified, /未实测/, '状态要如实写真机结论');
  const txt = dispatchFor('claude-code', DEFAULT_CAPS);
  assert.match(txt, /用 Agent 工具/);
  assert.match(txt, /run_in_background: true/);
  assert.doesNotMatch(txt, /用 Task 工具/, 'Task 在这个版本是任务表工具，不能出现在派活指令里');
  assert.doesNotMatch(txt, /先确认这个工具支持后台运行/, '参数已确认，别再让模型自己猜');
  // 本机装了 Claude Code 时，顺手把「代码里的工具名」与宿主 SDK 的形状对上；
  // 换机器没装就只跑上面的静态契约，不因此多算一个 skip。
  const candidates = [
    process.env.CLAUDE_CODE_SDK_TYPES,
    process.env.APPDATA ? `${process.env.APPDATA}/npm/node_modules/@anthropic-ai/claude-code/sdk-tools.d.ts` : null,
    `${os.homedir()}/.npm-global/lib/node_modules/@anthropic-ai/claude-code/sdk-tools.d.ts`,
  ].filter(Boolean).map((p) => String(p).replace(/\\/g, '/'));
  const sdk = candidates.find((p) => fs.existsSync(p));
  if (sdk) {
    const d = fs.readFileSync(sdk, 'utf8');
    assert.match(d, /export interface AgentInput/, '宿主把工具改名了，回来核能力表');
    assert.match(d, /run_in_background\?: boolean/, '后台参数没了，就别再让 agent 派异步子代理');
  }
});

test('Claude Code 派活文案不串台，权限被拒也不许主线重试', () => {
  const claude = dispatchFor('claude-code', DEFAULT_CAPS);
  assert.doesNotMatch(claude, /create_chat_session/, 'Qoder 的会话工具不该串到 Claude Code');
  assert.doesNotMatch(claude, /占住本轮/, '不能给出同步子代理的口径');
  assert.match(claude, /别在主线重试/, '后台被权限拦下时欠项留下一轮，别把主线拖住');
  assert.match(dispatchFor('workbuddy', DEFAULT_CAPS), /用 Agent 工具/, '改 Claude Code 不能顺手改掉 WorkBuddy');
  assert.match(dispatchFor('opencode', DEFAULT_CAPS), /插件自己派活/, '插件档仍由宿主自己派');
});

test('派活能力表全表契约：出处与真机证据齐全，证伪入口一律不派', () => {
  // 2026-11-13 复盘：WorkBuddy 抄 Qoder 的会话工具、Claude Code 凭印象写 Task，两次都是
  // 「模型根本没有这个按钮」的空指令。写进文档会忘，所以把纪律钉进代码、CLI 与测试。
  assert.deepEqual(capsWarnings(DEFAULT_CAPS), [], '默认表不许带警告：每个可用档都要有出处与真机结论');
  for (const [host, c] of Object.entries(DEFAULT_CAPS)) {
    assert.ok(CHANNELS.includes(c.channel), `${host} 的通道要在五档里`);
    if (c.channel === 'none' || c.channel === 'plugin') continue;
    assert.ok(c.evidence, `${host} 缺 evidence：工具名/参数没有出处，下次宿主改名就是空指令`);
    assert.match(c.verified, /真机/, `${host} 没真机证据不许开可用通道`);
    assert.ok(c.tool || c.open, `${host} 没写 tool/open，模型只能自己猜`);
    if (c.channel === 'subagent-async') assert.ok(c.asyncParam, `${host} 异步档要写死后台参数`);
  }
  assert.ok(BAD_TOOLS.some((b) => b.host === 'claude-code' && b.tool === 'Task'), 'Task 这个错名要留在证伪表里');

  const bad = { ...DEFAULT_CAPS, 'claude-code': { ...DEFAULT_CAPS['claude-code'], tool: 'Task' } };
  assert.ok(capsWarnings(bad).some((w) => w.level === 'block' && w.host === 'claude-code'), '证伪入口要报 block');
  assert.ok(capBlockReason(bad, 'claude-code'), '要能给出拦下原因');
  const txt = dispatchFor('claude-code', bad);
  assert.match(txt, /什么都不做/, '命中证伪入口时改为诚实留欠，不再发派活指令');
  assert.doesNotMatch(txt, /用 Task 工具/, '不许把做不到的指令发给模型');
  assert.equal(capBlockReason(bad, 'workbuddy'), null, '别家不受牵连');

  const fresh = { 'new-host': { channel: 'subagent-async', tool: 'Agent', verified: '按形状推断' } };
  const fw = capsWarnings(fresh);
  assert.ok(fw.some((w) => /evidence/.test(w.text)), '新宿主没出处要警告');
  assert.ok(fw.some((w) => /真机/.test(w.text)), '新宿主没真机证据要警告');
  assert.ok(fw.some((w) => /asyncParam/.test(w.text)), '异步档缺后台参数要警告');

  // 覆盖文件里把工具名改错，运行时同样拦下，并在 caps 的结构化输出里看得见。
  const base = fixture('caps-contract');
  const root = path.join(base, 'store');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(base, 'host-caps.json'), JSON.stringify({ hosts: { 'claude-code': { tool: 'Task' } } }));
  const t = capsTable(root);
  assert.ok(t.warnings.some((w) => w.level === 'block'), 'capsTable 要带出警告');
  assert.ok(t.rows.find((r) => r.host === 'claude-code').blocked, '表里要标出被拦下的那一行');
  assert.ok(t.rows.find((r) => r.host === 'qoder').evidence, '每家都要能在 CLI 查到出处');
  fs.rmSync(base, { recursive: true, force: true });

  // 文档与代码互钉：复盘、反模式、纪律任何一处被删掉，这条就红。
  const hosts = fs.readFileSync(new URL('../HOSTS.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(hosts, /五家的脾气/, 'HOSTS.md 要留横向对照表');
  assert.match(hosts, /派活入口必须先核实/, 'HOSTS.md 要留踩坑复盘与铁律');
  const anti = fs.readFileSync(new URL('../ANTI-PATTERNS.md', import.meta.url), 'utf8');
  assert.match(anti, /按印象写.*派活工具名/, '反模式档案要留这一类坑');
  const rules = fs.readFileSync(new URL('../../RULES.md', import.meta.url), 'utf8');
  assert.match(rules, /派活入口必须核实/, '工程纪律要写进 RULES');
});

test('宿主状态单一源：四处口径一致，活跃文档不许留过期结论', () => {
  // 2026-11-13 用户要求：别再从旧 CHANGELOG / 旧 PRD 里摘出「只有 Qoder 和 WorkBuddy 能用」。
  const hosts = fs.readFileSync(new URL('../HOSTS.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const skill = fs.readFileSync(new URL('../skill/convledger/SKILL.md', import.meta.url), 'utf8');
  const changelog = fs.readFileSync(new URL('../../CHANGELOG.md', import.meta.url), 'utf8');
  const readRules = fs.readFileSync(new URL('../../RULES.md', import.meta.url), 'utf8');

  // ① 能力表的状态必须合法、与 verified 不矛盾
  for (const [host, c] of Object.entries(DEFAULT_CAPS)) {
    assert.ok(STATUS[c.status], `${host} 的 status 要在三档里`);
    assert.deepEqual(capsWarnings({ [host]: c }), [], `${host} 状态自相矛盾或缺字段`);
  }
  assert.equal(DEFAULT_CAPS['claude-code'].status, 'verified', 'Claude Code 已真机跑通，不许回退成未实测');
  assert.equal(DEFAULT_CAPS['qoder-cn'].status, 'partial', 'Qoder CN 已有部分真机证据，但不许越过 Stop 与后台派活缺口写成已验证');
  assert.equal(DEFAULT_CAPS.opencode.status, 'verified', 'OpenCode 已真机跑通，不许回退成未实测');
  assert.equal(DEFAULT_CAPS.codex.status, 'untested', 'Codex 没真机证据，不许写成已验证');

  // ② HOSTS 一页表 / 每家节状态行 与能力表同口径
  const keyOf = { Qoder: 'qoder', 'Qoder CN': 'qoder-cn', 'Claude Code': 'claude-code', WorkBuddy: 'workbuddy', OpenCode: 'opencode', Codex: 'codex' };
  const tableLines = hosts.split(/\r?\n/).filter((l) => /^\| (Qoder|Qoder CN|Claude Code|WorkBuddy|OpenCode|Codex) \|/.test(l) && /已验证|部分验证|未实测/.test(l));
  assert.equal(tableLines.length, 6, '一页表要六行状态');
  for (const line of tableLines) {
    const name = line.split('|')[1].trim();
    const label = STATUS[DEFAULT_CAPS[keyOf[name]].status];
    const cell = line.split('|').slice(-2)[0].trim();
    assert.ok(cell.startsWith(label) || cell.startsWith(`**${label}**`), `${name} 一页表状态与能力表不一致`);
  }
  for (const [name, key] of Object.entries(keyOf)) {
    const sec = hosts.split(/^## /m).find((s) => s.startsWith(`${name}\n`)) || '';
    const m = sec.match(/^- \*\*状态\*\*：(.+)$/m);
    assert.ok(m, `${name} 节要有状态行`);
    assert.ok(m[1].includes(STATUS[DEFAULT_CAPS[key].status]), `${name} 节状态与能力表不一致`);
  }

  // ③ 活跃文档不许再出现旧结论；CHANGELOG 历史段豁免，但必须有读法声明
  const active = ['../../README.md', '../../RULES.md', '../HOSTS.md', '../ANTI-PATTERNS.md', '../skill/convledger/SKILL.md'];
  const stale = /尚未在本机实测投递|后台派发路径待真机跑满一轮|派活链路待真机验证|(Claude Code|OpenCode)[^\n]{0,40}(未实测投递|不能用|尚未接入)/;
  for (const f of active) assert.doesNotMatch(fs.readFileSync(new URL(f, import.meta.url), 'utf8'), stale, `${f} 还留着过期的宿主状态口径`);
  assert.match(changelog, /历史条目[\s\S]{0,120}当时的结论/, 'CHANGELOG 头部要声明历史条目不是现状');
  assert.match(readRules, /转述口径/, 'RULES 第 7 条要写清「答哪家能用时先查 caps」');
  assert.match(skill, /不是只有 Qoder 和 WorkBuddy 能用/, 'Skill 要明说四家都能用，别让 agent 照旧口径转述');
  assert.match(hosts, /convledger caps --json/, 'HOSTS 要指向机器可读的状态源');

  // ④ 八家已装副本（本机有就查）关键句与正本一致
  const marker = '不是只有 Qoder 和 WorkBuddy 能用';
  const copies = [
    path.join(os.homedir(), '.qoder', 'skills', 'convledger', 'SKILL.md'),
    path.join(os.homedir(), '.qoder-cn', 'skills', 'convledger', 'SKILL.md'),
    path.join(os.homedir(), '.claude', 'skills', 'convledger', 'SKILL.md'),
    path.join(os.homedir(), '.workbuddy', 'skills', 'convledger', 'SKILL.md'),
    path.join(os.homedir(), '.config', 'opencode', 'skills', 'convledger', 'SKILL.md'),
    path.join(os.homedir(), '.codex', 'skills', 'convledger', 'SKILL.md'),
    path.join(os.homedir(), '.trae-cn', 'skills', 'convledger', 'SKILL.md'),
    path.join(os.homedir(), '.codebuddy', 'skills', 'convledger', 'SKILL.md'),
  ];
  for (const p of copies) if (fs.existsSync(p)) assert.ok(fs.readFileSync(p, 'utf8').includes(marker), `${p} 副本没同步新状态口径`);

  // ⑤ CLI 的权威表带 status / gaps，且与能力表一致
  const base = fixture('caps-status');
  const root = path.join(base, 'store');
  fs.mkdirSync(root, { recursive: true });
  const t = capsTable(root);
  assert.match(t.statusSummary, /已验证：.*claude-code.*opencode/, '状态摘要要列出已验证的四家');
  for (const r of t.rows) {
    assert.equal(r.status, DEFAULT_CAPS[r.host].status, `${r.host} 的 caps 输出与能力表不一致`);
    assert.equal(r.statusLabel, STATUS[r.status]);
    assert.deepEqual(r.gaps, DEFAULT_CAPS[r.host].gaps);
  }
  fs.rmSync(base, { recursive: true, force: true });
});

test('常驻 hub 暂停标记：App 全局暂停按钮 / hub 端点 / 宿主事件与自动升级共用同一开关', async () => {
  const { hubPaused, pauseFile } = await import('../src/upgrade.mjs');
  const base = fixture('hub-paused');
  const tool = path.join(base, 'tool');
  fs.mkdirSync(path.join(tool, 'out'), { recursive: true });
  assert.equal(hubPaused(tool), false, '没有标记时不暂停');
  fs.writeFileSync(pauseFile(tool), 'pause\n');
  assert.equal(hubPaused(tool), true, '标记存在时暂停');
  const hook = fs.readFileSync(new URL('../hooks/ledger-brief.mjs', import.meta.url), 'utf8');
  const up = fs.readFileSync(new URL('../src/upgrade.mjs', import.meta.url), 'utf8');
  assert.match(up, /if \(hubPaused\(tool\)\)/, '自动升级起服务要判暂停标记');
  // App 里的「全局暂停」：hub 端点 + 顶栏按钮；ensureHubAuto 认标记；明确启动时清标记恢复
  const mapSrc = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  assert.match(mapSrc, /url === '\/hub\/pause'/, 'hub 要有全局暂停端点');
  assert.match(mapSrc, /'HUB-PAUSED'/, '全局暂停要落标记文件');
  assert.match(fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8'), /id="pause"/, 'App 顶栏要有全局暂停按钮');
  assert.match(fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8'), /\/hub\/pause/, '按钮要调暂停端点');
  assert.match(fs.readFileSync(new URL('../src/setup.mjs', import.meta.url), 'utf8'), /'HUB-PAUSED'/, 'ensureHubAuto 要认暂停标记、不自动起');
  assert.match(fs.readFileSync(new URL('../src/cli.mjs', import.meta.url), 'utf8'), /function resumeHub\(/, '双击图标/map 要清标记恢复');
  fs.rmSync(base, { recursive: true, force: true });
});

test('赞赏入口：顶栏按钮、弹窗、提示语与两张收款码全部到位', () => {
  const html = fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');
  const css = fs.readFileSync(new URL('../web/app.css', import.meta.url), 'utf8');
  const js = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  const mapSrc = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  assert.match(html, /id="reward"/, 'App 顶栏要有赞赏按钮');
  assert.match(html, /id="rewardover"/, '要有赞赏弹窗');
  assert.match(html, /如果你觉得这个工具很好用，请赞赏作者，这是作者不断更新的动力/, '弹窗提示语必须是指定原话');
  assert.match(html, /src="\/reward\/wechat\.png"/, '弹窗要有微信赞赏码');
  assert.match(html, /src="\/reward\/alipay\.png"/, '弹窗要有支付宝赞赏码');
  assert.match(js, /getElementById\('reward'\)/, 'app.js 要绑定赞赏按钮');
  assert.match(js, /getElementById\('rewardx'\)/, 'app.js 要绑定弹窗关闭');
  assert.match(css, /\.rewardover\[hidden\] \{ display: none; \}/, '弹窗默认隐藏');
  assert.match(mapSrc, /'\/reward\/wechat\.png'/, 'hub 要注册微信收款码路由');
  assert.match(mapSrc, /'\/reward\/alipay\.png'/, 'hub 要注册支付宝收款码路由');
  for (const rel of ['reward/wechat.png', 'reward/alipay.png']) {
    const b = fs.readFileSync(new URL(`../web/${rel}`, import.meta.url));
    assert.equal(b.subarray(1, 4).toString(), 'PNG', `${rel} 必须是有效 PNG`);
    assert.ok(b.readUInt32BE(16) >= 200 && b.readUInt32BE(20) >= 200, `${rel} 要够大能扫码`);
  }
  const pubSet = mapSrc.match(/const PUBLIC_STATIC = new Set\(\[([\s\S]*?)\]\)/)?.[1] || '';
  assert.ok(!/\/reward\//.test(pubSet), '收款码不走公开静态，保留门禁');
});

test('加载纪律：默认档位与文档、CLI、RULES 四处一致', () => {
  const prefs = fs.readFileSync(new URL('../src/prefs.mjs', import.meta.url), 'utf8');
  const prd = fs.readFileSync(new URL('../PRD-load.md', import.meta.url), 'utf8');
  const rules = fs.readFileSync(new URL('../../RULES.md', import.meta.url), 'utf8');
  const cli = fs.readFileSync(new URL('../src/cli.mjs', import.meta.url), 'utf8');
  assert.match(prefs, /autoBuild:\s*'off'/, 'prefs 默认档位必须是 off');
  assert.match(prd, /`off`（默认/, 'PRD-load 默认档位不许写回 active');
  assert.match(cli, /buildN = flags\.all \? Infinity : 0/, 'CLI 默认只建当前这一段');
  assert.match(rules, /## 13\. 只处理当前对话/, 'RULES §13 要在');
  assert.match(rules, /本轮只补最近 3–4 块/, '长历史按轮补要写明单轮上限（不能只写「每轮一小段」这种没数的说法）');
});

test('长历史按片建账：首次只建尾部一片、每轮补一片、存量全量账本零回归（RULES §13）', () => {
  const base = fixture('window-slice');
  const SID = 'window-slice-0001';
  const src = `${base}/${SID}.jsonl`;
  const L = [JSON.stringify({ type: 'workspace-directories', directories: ['D:/fixture/window'], timestamp: new Date(1760000000000).toISOString() })];
  for (let i = 0; i < 600; i++) {
    const role = i % 2 ? 'assistant' : 'user';
    L.push(JSON.stringify({
      type: role, sessionId: SID, uuid: `u${i}`, timestamp: new Date(1760000000000 + i * 1000).toISOString(),
      cwd: 'D:/fixture/window', ...(role === 'user' ? { humanInput: '请把这一段会话的进度整理成账本' } : {}),
      message: { role, content: [{ type: 'text', text: '整理当前进度并说明下一步' + 'x'.repeat(1600) }] },
    }));
  }
  fs.writeFileSync(src, L.join('\n') + '\n', 'utf8');
  const size = fs.statSync(src).size;
  assert.ok(size > SLICE_BYTES * 2, '夹具要比两片还长，才验得出「只建一片」');

  const root = `${base}/store`;
  fs.mkdirSync(root, { recursive: true });
  const ledFile = `${root}/${SID}/ledger.json`;
  const first = indexWindowed(src, { storeRoot: root });
  assert.equal(first.action, 'first', '刚接入的长历史要先只建尾部一片');
  assert.ok(first.parsedBytes <= SLICE_BYTES + 4096, `单次解析不许超过一片：${first.parsedBytes}`);
  assert.ok(first.segs > 0, '当前上下文这一段要真的建出段');
  let led = JSON.parse(fs.readFileSync(ledFile, 'utf8'));
  assert.equal(led.window.mode, 'slice');
  assert.equal(led.sourceBytes, size, '源规模要报全文件，别显示成 256KB');
  assert.equal(led.sourceRecords, led.window.lastSlice.endLine);
  const ids1 = led.segments.map((s) => s.id);
  assert.ok(ids1.every((id) => /^S\d{6,}$/.test(id)), '段 id 要用全文件绝对行号，逐片追加才不改名');
  assert.ok(ids1.every((id, i) => i === 0 || +id.slice(1) > +ids1[i - 1].slice(1)), '段按时间正序');

  // 更早的记录只提供只读文本，不生成段/卡/索引。
  const raw = rawRecords(src, led);
  assert.ok(raw.lines.length > 0, '未建账部分要能按行只读展示');
  assert.equal(raw.complete, false);
  assert.equal(raw.totalBytes, size);

  const grow = indexWindowed(src, { storeRoot: root, grow: true });
  assert.equal(grow.action, 'grow');
  assert.ok(grow.parsedBytes <= SLICE_BYTES + 4096, '补一片也不能放大单次解析量');
  led = JSON.parse(fs.readFileSync(ledFile, 'utf8'));
  assert.ok(led.segments.length >= ids1.length, '补片后总段数不能变少');
  for (const id of ids1) assert.ok(led.segments.some((s) => s.id === id), `补片后旧段 ${id} 不能改名或丢掉`);
  assert.ok(led.window.coveredFromByte < first.window.coveredFromByte, '游标要往更早的记录走');

  const tail = indexWindowed(src, { storeRoot: root });
  assert.equal(tail.action, 'tail', '源又长了就重算尾部当前片');
  assert.ok(tail.parsedBytes <= SLICE_BYTES + 4096);
  assert.doesNotThrow(() => readView(`${root}/${SID}`), '逐片合并出的账本要能正常读视图');

  // 存量账本（没有 window 字段）一律维持原来的全量重建，零回归。
  const oldRoot = `${base}/store-full`;
  fs.mkdirSync(oldRoot, { recursive: true });
  writeStore(oldRoot, build(src, { storeRoot: oldRoot }));
  const again = indexWindowed(src, { storeRoot: oldRoot, grow: true });
  assert.equal(again.action, 'full', '已经全量建过的账本不许被悄悄改成按片模式');

  fs.rmSync(base, { recursive: true, force: true });
});

test('主线程零全库重活：worker 缓存 + 冷开空壳，/health 不碰磁盘', () => {
  const mapSrc = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  const refreshSrc = fs.readFileSync(new URL('../src/refresh.mjs', import.meta.url), 'utf8');
  assert.match(mapSrc, /url === '\/health' && method === 'GET'/, '/health 要排在所有轮询与派活之前');
  assert.match(mapSrc, /refresh\.getProjects\(/, '项目清单走 worker 缓存');
  assert.match(mapSrc, /refresh\.getProjectDetail\(/, '项目页四条全库重活走 worker 缓存');
  assert.match(refreshSrc, /COLD_WAIT_MS/, '冷开只给后台一小段宽限，不许同步算完');
  assert.doesNotMatch(refreshSrc, /usageReport\(|statusSnapshot\(|libraryOf\(/, '刷新管理器不许留内联兜底');
  const hookSrc = fs.readFileSync(new URL('../hooks/ledger-brief.mjs', import.meta.url), 'utf8');
  assert.match(hookSrc, /led\?\.window\?\.mode === 'slice'/, 'Stop 每轮补片只对按片建的账本生效');
  assert.match(hookSrc, /catchup-slice/, '补片要留痕');
});

test('宿主残留实例：只清无窗口且超龄的，有窗口绝不碰', () => {
  // 一套有窗口的新实例 + 一套崩溃后留下的无窗口旧实例（2026-11-13 真实发生过：渲染进程 OOM
  // 被杀，主进程卡在收尾退不掉，留下 2.5G 没有窗口的进程树）
  const procs = [
    { pid: 1, ppid: 999, type: 'main', start: 1000, mem: 500 },
    { pid: 2, ppid: 1, type: 'renderer', start: 1001, mem: 700 },
    { pid: 10, ppid: 999, type: 'main', start: 100, mem: 1000 },
    { pid: 11, ppid: 10, type: 'gpu', start: 101, mem: 280 },
  ];
  const trees = buildTrees(procs);
  assert.equal(trees.length, 2, '两套实例要拆成两棵树');
  assert.equal(pickKeep(trees).root.pid, 1, '保留有 renderer 的那套');
  assert.deepEqual(pickStray(trees, { now: 5000 }).map((t) => t.root.pid), [10], '无窗口且超龄的才清');
  assert.deepEqual(pickStray(trees, { now: 150 }).map((t) => t.root.pid), [], '刚启动的给 90 秒宽限期');
  // 有窗口的树再老也不许清
  const withWindow = buildTrees([
    { pid: 1, ppid: 999, type: 'main', start: 10, mem: 100 },
    { pid: 2, ppid: 1, type: 'renderer', start: 11, mem: 100 },
    { pid: 10, ppid: 999, type: 'main', start: 20, mem: 100 },
  ]);
  assert.deepEqual(pickStray(withWindow, { now: 100000 }).map((t) => t.root.pid), [10], '有 renderer 的那棵再老也不清，无窗口的照清');
});

test('综述落盘不再每次都重建：历史块走快路径，锚点过期才重建', () => {
  const src = fs.readFileSync(new URL('../src/cli.mjs', import.meta.url), 'utf8');
  assert.match(src, /let applied = attempt\(\);/, '先拿现有账本乐观校验（读账本 15ms，重建 1562ms）');
  assert.match(src, /if \(applied\.errors\.length\)/, '只有校验落败才走重建重试');
  // 只看 summarise 这一段：别的命令（phases/memory）也各有一次重建，不能算进来。
  const from = src.indexOf("if (cmd === 'summarise')");
  const to = src.indexOf('// 阶段表', from);
  const seg = src.slice(from, to > from ? to : from + 6000);
  assert.equal((seg.match(/writeStore\(root, build\(/g) || []).length, 1,
    '重建只能出现在重试分支里；无条件重建会让每次落盘白花 1.5 秒');
  assert.ok(seg.indexOf('writeStore(root, build(') > seg.indexOf('if (applied.errors.length)'),
    '重建必须在「校验落败」之后，不能又挪回开头');
});

test('项目档案不腐烂：AGENTS.md 索引的链接都在、.plan 三件套齐全、交接有断点', () => {
  const agentsUrl = new URL('../../AGENTS.md', import.meta.url);
  assert.ok(fs.existsSync(agentsUrl), '项目根要有 AGENTS.md 入口索引');
  const agents = fs.readFileSync(agentsUrl, 'utf8');
  const links = [...agents.matchAll(/\]\(([^)#]+\.md)\)/g)].map((m) => m[1]);
  assert.ok(links.length >= 8, 'AGENTS.md 是索引，得真的把规则/计划/证据都指出来');
  for (const rel of links) {
    assert.ok(fs.existsSync(new URL(rel, agentsUrl)), `AGENTS.md 指向的文件不存在：${rel}`);
  }
  // .plan 只放索引与状态；内容权威副本在 CHANGELOG / RESULT / HOSTS
  for (const f of ['.plan/PRD.md', '.plan/PLAN.md', '.plan/progress.md']) {
    assert.ok(fs.existsSync(new URL(`../../${f}`, import.meta.url)), `缺 ${f}`);
  }
  const prog = fs.readFileSync(new URL('../../.plan/progress.md', import.meta.url), 'utf8');
  assert.match(prog, /## 交接上下文/, 'progress 必须有交接上下文段（换人接手靠它）');
  assert.match(prog, /\*\*断点\*\*/, '交接要写清断在哪');
  // RULES 开头的指向不许再指回 NOTES（NOTES 是调研笔记，不承担进度）
  const rulesHead = fs.readFileSync(new URL('../../RULES.md', import.meta.url), 'utf8').split('\n').slice(0, 8).join('\n');
  assert.match(rulesHead, /\.plan\/progress\.md/, 'RULES 开头要指向进度与交接文件');
  assert.doesNotMatch(rulesHead, /进度见 \[NOTES\.md\]/, 'RULES 别再让「进度见 NOTES」——那是调研笔记');
});

test('功能注册表：页面标记 ↔ 注册表一一对应（漏登记必红）', () => {
  const html = fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');
  const views = [...new Set([...html.matchAll(/data-view="([^"]+)"/g)].map((m) => m[1]))];
  const feats = [...new Set([...html.matchAll(/data-feature="([^"]+)"/g)].map((m) => m[1]))];
  const ids = new Set(FEATURES.map((f) => f.id));
  assert.equal(views.length, 9, '导航视图数量变了就同步本断言');
  for (const v of views) assert.ok(ids.has(v), `页面导航 ${v} 没登记到 features.mjs`);
  for (const f of feats) assert.ok(ids.has(f), `页面 data-feature="${f}" 没登记到 features.mjs`);
  for (const f of ['board', 'summaries', 'ledger', 'hosts', 'project-memory', 'profile', 'mistakes', 'closeout']) {
    assert.ok(feats.includes(f), `看板缺少 data-feature="${f}"`);
  }
});

test('功能注册表：id 唯一、文档存在、状态枚举合法、构建不扫全库', () => {
  const ids = FEATURES.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length, '功能 id 不许重复');
  for (const f of FEATURES) {
    assert.ok(f.title && f.group && f.doc, `功能 ${f.id} 缺 title/group/doc`);
    assert.ok(fs.existsSync(new URL(`../../${f.doc}`, import.meta.url)), `功能 ${f.id} 的文档不存在：${f.doc}`);
    assert.ok(String(f.entry || '').startsWith('/app'), `功能 ${f.id} 的 entry 要落在 App 内`);
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-features-'));
  const d = buildFeatures({ root });
  const ENUM = new Set(['on', 'off', 'error', 'unavailable']);
  for (const f of d.features) assert.ok(ENUM.has(f.status), `功能 ${f.id} 状态非法：${f.status}`);
  assert.ok(d.tookMs < 100, `功能表构建 ${d.tookMs}ms，超过 100ms 说明在偷懒扫全库`);
  assert.equal(d.features.find((f) => f.id === 'llm').status, 'off', '空配置下模型后端应为 off');
});

test('功能注册表：单项故障不连坐（error / unavailable 各自独立）', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-features-'));
  const list = [
    { id: 'ok', title: '正常', group: '测', entry: '/app', doc: 'tool/PRD-features.md', state: () => ({ on: true, detail: 'a' }) },
    { id: 'boom', title: '抛错', group: '测', entry: '/app', doc: 'tool/PRD-features.md', state: () => { throw new Error('boom'); } },
    { id: 'gone', title: '缺模块', group: '测', entry: '/app', doc: 'tool/PRD-features.md', module: 'tool/src/__no_such_module__.mjs' },
  ];
  const d = buildFeatures({ root, features: list });
  assert.equal(d.features.find((f) => f.id === 'ok').status, 'on');
  assert.equal(d.features.find((f) => f.id === 'boom').status, 'error');
  assert.equal(d.features.find((f) => f.id === 'gone').status, 'unavailable');
});

test('功能表接口：/features.json 存在且不走应用快照缓存', () => {
  const src = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  const at = src.indexOf("url === '/features.json'");
  assert.ok(at > 0, 'hub 缺 /features.json 路由');
  const block = src.slice(at, at + 400);
  assert.match(block, /buildFeatures\(\{ root \}\)/);
  assert.doesNotMatch(block, /refresh\./, '功能表不许走 refresh 快照缓存');
});

test('功能表：读失败标 error，不把损坏文件冒充默认开/0 条', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-features-bad-'));
  const root = path.join(base, 'store');
  fs.mkdirSync(root, { recursive: true });
  let d = buildFeatures({ root });
  assert.equal(d.features.find((f) => f.id === 'guards').status, 'on');
  assert.match(d.features.find((f) => f.id === 'guards').detail, /0 条/, '缺摘要文件是合法 0 条');
  assert.equal(d.features.find((f) => f.id === 'mistakes').status, 'on');
  assert.match(d.features.find((f) => f.id === 'mistakes').detail, /无待补/);

  fs.writeFileSync(path.join(root, 'guards-summary.json'), '{坏');
  fs.writeFileSync(mistakesSummaryFile(root), '{坏');
  fs.writeFileSync(path.join(root, 'llm.json'), '{坏');
  d = buildFeatures({ root });
  assert.equal(d.features.find((f) => f.id === 'guards').status, 'error', '守卫摘要读坏要报 error');
  assert.match(d.features.find((f) => f.id === 'guards').detail, /读不出来/);
  assert.equal(d.features.find((f) => f.id === 'mistakes').status, 'error', '错题摘要读坏要报 error');
  assert.equal(d.features.find((f) => f.id === 'llm').status, 'error', '模型配置读坏不能显示未接入');

  fs.writeFileSync(path.join(root, 'prefs.json'), '{坏');
  d = buildFeatures({ root });
  for (const id of ['ledger', 'summaries', 'closeout', 'profile', 'guards', 'mistakes']) {
    const f = d.features.find((x) => x.id === id);
    assert.equal(f.status, 'error', `${id} 在 prefs.json 损坏时要标 error`);
    assert.match(f.detail, /prefs\.json/);
  }
  assert.equal(d.features.find((f) => f.id === 'project-context').status, 'on', '档位损坏不连坐无关项');
});

test('功能表：数据依赖项登记模块，缺模块即 unavailable', () => {
  for (const [id, mod] of [['phases', 'tool/src/phases.mjs'], ['chapters', 'tool/src/chapters.mjs'], ['export', 'tool/src/export.mjs'], ['project-memory', 'tool/src/memories.mjs'], ['worker', 'tool/src/closeout-auto.mjs']]) {
    assert.equal(FEATURES.find((f) => f.id === id).module, mod, `${id} 要登记模块可用性`);
  }
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-features-mod-'));
  const list = FEATURES.map((f) => (f.id === 'phases' ? { ...f, module: 'tool/src/__no_such_module__.mjs' } : f));
  const d = buildFeatures({ root, features: list });
  assert.equal(d.features.find((f) => f.id === 'phases').status, 'unavailable');
  assert.equal(d.features.find((f) => f.id === 'chapters').status, 'on', '单项缺模块不连坐');
});

test('错题摘要：缺文件是合法空，读坏要能报失败', () => {
  const root = guardRoot();
  assert.equal(readSummaryResult(root).ok, true);
  fs.writeFileSync(mistakesSummaryFile(root), '{坏');
  const bad = readSummaryResult(root);
  assert.equal(bad.ok, false);
  assert.match(bad.error, /读不出来/);
  fs.writeFileSync(mistakesSummaryFile(root), JSON.stringify({ schema: 'wrong' }));
  assert.equal(readSummaryResult(root).ok, false, 'schema 不对也算读失败');
  fs.writeFileSync(mistakesSummaryFile(root), JSON.stringify({ schema: 'convledger-mistakes-summary/1', fp: {}, totals: {}, updatedAt: null }));
  assert.equal(readSummaryResult(root).ok, false, '缺 recent 属于格式不对');
  assert.deepEqual(readSummary(root).recent, [], 'readSummary 要回落到完整空摘要，别让 status.json 的 recent.slice 崩掉');
});

const guardRoot = () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-guard-'));
  const root = path.join(base, 'store');
  fs.mkdirSync(root, { recursive: true });
  return root;
};
const utf8Guard = () => ({
  title: 'UTF-8 读 GBK 文本',
  fix: '先探测编码；GBK 按 GBK 读或 iconv 转换后再处理；写入统一 UTF-8',
  when: { tools: ['Bash'], commandPatterns: ['Get-Content(?!.*-Encoding)'] },
  symptom: { patterns: ['UnicodeDecodeError', '\\uFFFD', 'illegal byte sequence'] },
  anchors: [{ session: 's1', seg: 'S001', hash: 'h1' }],
});

test('错误守卫：闸门拒绝空话与无匹配，签名去重、锚点必带', () => {
  const root = guardRoot();
  const key = 'p-aaaaaaaaaaaa';
  const bad = putGuards(root, key, [{ title: '乱码', fix: '小心一点', when: { keywords: ['乱码'] } }]);
  assert.equal(bad.ok, false, '只有关键词 + 空话的条目要被闸门拦住');
  assert.ok(bad.errors.length >= 1);
  const noAnchor = putGuards(root, key, [{ ...utf8Guard(), anchors: [] }]);
  assert.equal(noAnchor.ok, false, '模型写的守卫必须带锚点');
  const r1 = putGuards(root, key, [utf8Guard()]);
  assert.equal(r1.ok, true);
  assert.equal(r1.added.length, 1);
  assert.match(r1.added[0], /^G\d{3}$/);
  const r2 = putGuards(root, key, [utf8Guard()]);
  assert.equal(r2.ok, true);
  assert.equal(r2.added.length, 0, '同签名不能重复新增');
  assert.equal(r2.revised.length, 1);
  assert.equal(readGuards(root, key).entries.length, 1);
});

test('错误守卫：pre 按工具/命令命中，post 还要命中症状，无关不误报', () => {
  const root = guardRoot();
  const key = 'p-bbbbbbbbbbbb';
  putGuards(root, key, [utf8Guard()]);
  const entries = readGuards(root, key).entries;
  assert.equal(matchGuards(entries, { tool: 'Bash', command: 'Get-Content a.txt' }, { mode: 'pre' }).length, 1);
  assert.equal(matchGuards(entries, { tool: 'Bash', command: 'Get-Content -Encoding UTF8 a.txt' }, { mode: 'pre' }).length, 0, '显式带编码的命令不该提示');
  assert.equal(matchGuards(entries, { tool: 'Bash', command: 'Get-Content a.txt', text: 'all good' }, { mode: 'post' }).length, 0);
  assert.equal(matchGuards(entries, { tool: 'Bash', command: 'Get-Content a.txt', text: 'UnicodeDecodeError: bad' }, { mode: 'post' }).length, 1);
  assert.equal(matchGuards(entries, { tool: 'Write', path: 'a.txt', text: 'UnicodeDecodeError' }, { mode: 'post' }).length, 0, '工具不符时不误报');
});

test('错误守卫：独立表，不改其它账本，坏文件拒绝覆盖', () => {
  const root = guardRoot();
  const key = 'p-cccccccccccc';
  const sid = 's1';
  fs.mkdirSync(path.join(root, sid), { recursive: true });
  const names = ['summaries.json', 'phases.json', 'claims.json', 'memories.json'];
  const before = {};
  for (const f of names) { fs.writeFileSync(path.join(root, sid, f), `{"marker":"${f}"}`); before[f] = fs.readFileSync(path.join(root, sid, f), 'utf8'); }
  putGuards(root, key, [utf8Guard()]);
  for (const f of names) assert.equal(fs.readFileSync(path.join(root, sid, f), 'utf8'), before[f], `守卫写坏了 ${f}`);
  assert.equal(readGuardSummary(root).active, 1, '摘要要跟着写操作刷新');
  fs.writeFileSync(guardsFile(root, key), '{bad json');
  const r = putGuards(root, key, [utf8Guard()]);
  assert.equal(r.ok, false);
  assert.match(fs.readFileSync(guardsFile(root, key), 'utf8'), /bad json/, '坏文件不许被静默覆盖');
});

test('错误守卫：同签名 ≥2 个项目才晋升到用户表', () => {
  const root = guardRoot();
  const a = 'p-dddddddddddd';
  const b = 'p-eeeeeeeeeeee';
  putGuards(root, a, [utf8Guard()]);
  assert.equal(promoteGuard(root, a, 'G001').ok, false, '单项目不许晋升');
  putGuards(root, b, [utf8Guard()]);
  const r = promoteGuard(root, a, 'G001');
  assert.equal(r.ok, true);
  assert.ok(r.sources.length >= 2);
  const userEntries = readUserGuards(root).entries;
  assert.equal(userEntries.length, 1);
  assert.match(userEntries[0].id, /^G\d{3}$/, '晋升后的用户守卫也要有 id');
  recordHit(root, a, userEntries[0].id, { scope: 'user', avoided: true });
  assert.equal(readUserGuards(root).entries[0].avoided, 1, '用户表守卫也要能计采纳');
});

test('错误守卫：机器级开关与看板状态', () => {
  const root = guardRoot();
  assert.equal(readPrefs(root).guards, 'auto', '守卫默认自动');
  writePrefs(root, { guards: 'off' });
  assert.equal(readPrefs(root).guards, 'off');
  assert.equal(resolvePrefs(root).guards, 'off');
  writePrefs(root, { guards: 'auto' });
  putGuards(root, 'p-ffffffffffff', [utf8Guard()]);
  const g = buildFeatures({ root }).features.find((f) => f.id === 'guards');
  assert.equal(g.status, 'on');
  assert.match(g.detail, /1 条/);
  const cliFile = fileURLToPath(new URL('../bin/convledger.mjs', import.meta.url));
  execFileSync(process.execPath, [cliFile, 'prefs', '--guards', 'off', '--store', root], { encoding: 'utf8' });
  assert.equal(readPrefs(root).guards, 'off', 'CLI 要能写机器级守卫开关');
  let threw = false;
  try { execFileSync(process.execPath, [cliFile, 'prefs', '--guards', 'off', '--host', 'qoder', '--store', root], { encoding: 'utf8', stdio: 'pipe' }); }
  catch { threw = true; }
  assert.equal(threw, true, '--host 和 --guards 一起用要被拒');
});

test('错误守卫：CLI 命令面齐全（--put/--match/--report 等）', () => {
  const src = fs.readFileSync(new URL('../src/cli.mjs', import.meta.url), 'utf8');
  assert.match(src, /cmd === 'guard'/);
  for (const k of ['--put', '--retire', '--promote', '--hit', '--avoided', '--report', '--match']) {
    assert.ok(src.includes(`convledger guard ${k}`), `CLI 帮助缺 guard ${k}`);
  }
});

test('错误守卫：永久表合并、条件提醒、例外与误报停注', () => {
  const root = guardRoot();
  const a = 'p-111111111111';
  const b = 'p-222222222222';
  putGuards(root, a, [utf8Guard()]);
  const perm = makePermanent(root, a, 'G001');
  assert.equal(perm.ok, true);
  const merged = readAllGuards(root, b);
  assert.equal(merged.length, 1, '永久条目要在别的项目读到');
  assert.equal(merged[0].scope, 'user');
  const ctx = { tool: 'Bash', command: 'Get-Content a.txt', path: 'a.txt', text: 'UnicodeDecodeError: bad' };
  assert.equal(matchGuards(merged, ctx, { mode: 'post' }).length, 1);
  const prompt = guardPrompt(merged[0]);
  assert.match(prompt, /改用/);
  assert.match(prompt, /--feedback/);
  assert.ok(tok(prompt) <= 150, `提醒 ${tok(prompt)} tok 超预算：${prompt}`);

  recordHit(root, b, perm.id, { scope: 'user', session: 's1' });
  recordHit(root, b, perm.id, { scope: 'user', session: 's2' });
  let u = readUserGuards(root).entries[0];
  assert.equal(u.candidatePermanent, true, '跨 2 个会话应标可升永久');
  const fixed = feedbackGuard(root, b, perm.id, 'fixed', { session: 's2' });
  assert.equal(fixed.entry.avoided, 1);
  for (let i = 0; i < 3; i++) feedbackGuard(root, b, perm.id, 'not-applicable', { reason: '这个报错是预期的', ctx, session: 's2' });
  u = readUserGuards(root).entries[0];
  assert.equal(u.falsePositive, 3);
  assert.equal(u.needsReview, true, '误报累计没停注');
  assert.ok((u.exceptions ?? []).length >= 1, '误报没有留下例外');
  assert.equal(matchGuards(readAllGuards(root, b), ctx, { mode: 'post' }).length, 0, '待裁决仍在注入');
});

test('错误守卫：本场景应如此写例外，之后不再提醒', () => {
  const root = guardRoot();
  const key = 'p-333333333333';
  putGuards(root, key, [utf8Guard()]);
  const ctx = { tool: 'Bash', command: 'Get-Content a.txt', path: 'a.txt', text: 'UnicodeDecodeError: bad' };
  const r = feedbackGuard(root, key, 'G001', 'expected', { reason: '这个乱码是故意造的测试数据', ctx, session: 's1' });
  assert.equal(r.ok, true);
  assert.equal(r.entry.needsReview, false);
  assert.ok(r.entry.exceptions.length >= 1);
  assert.equal(matchGuards(readAllGuards(root, key), ctx, { mode: 'post' }).length, 0, '例外没压住守卫');
});

test('错误守卫：CLI --permanent / --feedback 可用', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-guard-cli-'));
  const root = path.join(base, 'store');
  fs.mkdirSync(root, { recursive: true });
  const cwd = 'D:/fixture/guard-cli';
  const key = projectKey(cwd);
  const sid = 'sessGuardCLI01';
  fs.mkdirSync(path.join(root, sid), { recursive: true });
  fs.writeFileSync(path.join(root, sid, 'ledger.json'), JSON.stringify({ sessionId: sid, cwd, runner: 'qoder', segments: [], builtAt: new Date().toISOString() }));
  putGuards(root, key, [utf8Guard()]);
  const cliFile = fileURLToPath(new URL('../bin/convledger.mjs', import.meta.url));
  const perm = execFileSync(process.execPath, [cliFile, 'guard', '--permanent', 'G001', '--project', key, '--store', root], { encoding: 'utf8' });
  assert.match(perm, /永久·全项目生效/);
  const list = JSON.parse(execFileSync(process.execPath, [cliFile, 'guard', '--json', '--project', key, '--store', root], { encoding: 'utf8' }));
  assert.ok(list.entries.some((e) => e.scope === 'user' && e.permanent), 'CLI 列表没显示永久条目');
  const fb = execFileSync(process.execPath, [cliFile, 'guard', '--feedback', 'G001', '--outcome', 'expected', '--reason', '这个乱码是测试数据', '--tool', 'Bash', '--path', 'a.txt', '--command', 'Get-Content a.txt', '--project', key, '--store', root], { encoding: 'utf8' });
  assert.match(fb, /回执 expected/);
  const m = execFileSync(process.execPath, [cliFile, 'guard', '--match', '--mode', 'post', '--tool', 'Bash', '--path', 'a.txt', '--command', 'Get-Content a.txt', '--text', 'UnicodeDecodeError bad', '--project', key, '--store', root], { encoding: 'utf8' });
  assert.match(m, /没有命中/, '例外成立后 CLI 仍命中');
});

const mistakeRoot = () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-mistake-'));
  const root = path.join(base, 'store');
  fs.mkdirSync(root, { recursive: true });
  return { base, root };
};
const qoderError = (over = {}) => ({
  tool_name: 'Bash',
  tool_input: { command: 'Get-Content a.txt' },
  tool_response: { kind: 'completed', exitCode: 1, stdout: '', stderr: "UnicodeDecodeError: 'utf-8' codec can't decode byte 0xd5 in position 0" },
  ...over,
});

test('错题本：判错、预期非零、脱敏，不把文件内容当报错', () => {
  const d = detectToolError(qoderError());
  assert.equal(d.ok, true);
  assert.equal(d.category, 'read_encoding');
  assert.match(d.headline, /UnicodeDecodeError/);

  const grep = detectToolError({
    tool_name: 'Bash', tool_input: { command: 'grep -n foo a.txt' },
    tool_response: { kind: 'completed', exitCode: 1, stdout: '', stderr: '' },
  });
  assert.equal(grep.ok, false, 'grep 没匹配退出 1 是预期，不该记成错误');
  assert.equal(grep.expected, true);

  const fine = detectToolError({
    tool_name: 'Bash', tool_input: { command: 'cat a.txt' },
    tool_response: { kind: 'completed', exitCode: 0, stdout: 'ok', stderr: '' },
  });
  assert.equal(fine.ok, false);

  const body = detectToolError({
    tool_name: 'read_file', tool_input: { path: 'a.txt' },
    tool_response: { kind: 'completed', exitCode: 0, content: 'Error: 这段是文件正文，不是工具报错' },
  });
  assert.equal(body.ok, false, '成功读取的文件正文里出现 Error 不能当报错');

  const web = detectToolError({
    tool_name: 'WebFetch', tool_input: { url: 'https://example.com' },
    tool_response: { bytes: 10, code: 200, codeText: 'OK', result: 'ok' },
  });
  assert.equal(web.ok, false, 'WebFetch 的 HTTP 200 不能当非零退出码');

  const pw = detectToolError({
    tool_name: 'mcp_call', tool_input: {},
    tool_response: { is_error: true, content: '### Error\nError: Browser "chrome-for-testing" is not installed; Run `npx @playwright/mcp install-browser chrome-for-testing` to install' },
  });
  assert.equal(pw.ok, true);
  assert.doesNotMatch(pw.headline, /^mcp_call：### Error/, 'headline 不能停在 ### Error');
  assert.match(pw.hint, /install-browser chrome-for-testing/, '错误原文里的修复命令没被提取');

  const secret = detectToolError({
    tool_name: 'Bash', tool_input: { command: 'curl x' },
    tool_response: { kind: 'completed', exitCode: 2, stderr: 'token=sk-abcdefghijk' },
  });
  assert.match(secret.excerpt, /<redacted>/);
  assert.doesNotMatch(secret.excerpt, /sk-abcdefghijk/);
});

test('错题本：安全拦截单独归类、写人话，不把错误叙述当修法命令（2026-11-26 真机）', async () => {
  const { extractHint, categoryOf, securityBlockedExplanation } = await import('../src/mistakes.mjs');
  // 截图那条真机错误：旧正则从 "can run arbitrary code" 抓出 `arbitrary code (…)` 当命令
  const text = 'Error: Command blocked for security: COM object instantiation can run arbitrary code (e.g. WScript.Shell)';
  assert.equal(extractHint(text), null, '叙述里的 can run … 不是命令，不能当建议');
  assert.equal(categoryOf({ command: 'PowerShell $sh = New-Object -ComObject WScript.Shell', text }), 'security_blocked');
  const explain = securityBlockedExplanation({ tool: 'PowerShell', command: '', text });
  assert.match(explain, /安全|拦截/);
  assert.match(explain, /不是代码错误/);
  assert.match(explain, /只读|放行/, '要说清怎么处理');
  assert.doesNotMatch(explain, /arbitrary code \(e\.g\./, '人话说明不该复述那段错误原文当命令');

  const d = detectToolError({
    tool_name: 'PowerShell',
    tool_input: { command: '$sh = New-Object -ComObject WScript.Shell $paths' },
    tool_response: { is_error: true, content: text },
  });
  assert.equal(d.ok, true, '这类拦截仍要记录');
  assert.equal(d.category, 'security_blocked');
  assert.equal(d.hint, null, '不给假修法命令');
  assert.match(d.headline, /安全拦截/);
  assert.match(d.explanation, /不是代码错误/);

  // 口径收窄：真错误不能被误归到安全拦截
  assert.equal(categoryOf({ text: 'AssertionError: expected 1 but got 0' }), 'test_fail');
  assert.equal(categoryOf({ text: 'ENOENT: no such file' }), 'missed_file');

  // 落盘后 explanation 带得出来，hint 不会被补回
  const { root } = mistakeRoot();
  const r = recordMistake(root, 'p-sec', { ...d, tool: 'PowerShell' });
  const rows = readMistakes(root, 'p-sec').rows;
  const row = rows.find((x) => x.id === r.id);
  assert.equal(row.category, 'security_blocked');
  assert.equal(row.hint, null);
  assert.match(row.explanation, /不是代码错误/);

  // 真正的 Run `cmd` 仍要能提取（不能为了修这个 bug 把有用建议全砍掉）
  assert.match(extractHint('安装浏览器；Run `npx @playwright/mcp install-browser chrome`'), /install-browser/);
  assert.equal(extractHint('You can run arbitrary code here'), null);
});

test('错题本：同指纹只追加一次，重复只加次数，摘要跟着涨', () => {
  const { root } = mistakeRoot();
  const key = 'p-aaaaaaaaaaaa';
  const d = detectToolError(qoderError());
  const r1 = recordMistake(root, key, { ...d, session: 'sess00000001', host: 'qoder' });
  const r2 = recordMistake(root, key, { ...d, session: 'sess00000001', host: 'qoder' });
  assert.equal(r1.ok, true);
  assert.equal(r1.added, true);
  assert.equal(r2.added, false);
  assert.equal(r2.entry.occurrences, 2);
  assert.equal(fs.readFileSync(mistakesFile(root, key), 'utf8').trim().split('\n').length, 1, '重复错题不许追加行');
  const rows = readMistakes(root, key);
  assert.equal(rows.total, 1);
  assert.equal(rows.rows[0].occurrences, 2);
  const s = readSummary(root);
  assert.equal(s.totals.pending, 1);
  assert.equal(s.fp[`${key}:${rows.rows[0].fingerprint}`].occurrences, 2);

  const d2 = detectToolError(qoderError({ tool_input: { command: 'Get-Content b.txt' }, tool_response: { kind: 'completed', exitCode: 1, stderr: 'ENOENT: no such file or directory' } }));
  const r3 = recordMistake(root, key, { ...d2, session: 'sess00000002' });
  assert.equal(r3.added, true);
  assert.equal(readMistakes(root, key).total, 2, '同工具同路径但不同错误要分开记');
});

test('错题本：忽略/解决不改原文，且不碰其它账本表', () => {
  const { root } = mistakeRoot();
  const key = 'p-bbbbbbbbbbbb';
  const sid = 'sess00000003';
  fs.mkdirSync(path.join(root, sid), { recursive: true });
  const names = ['summaries.json', 'phases.json', 'claims.json', 'memories.json'];
  const before = {};
  for (const f of names) { fs.writeFileSync(path.join(root, sid, f), `{"marker":"${f}"}`); before[f] = fs.readFileSync(path.join(root, sid, f), 'utf8'); }
  const d = detectToolError(qoderError());
  const r = recordMistake(root, key, { ...d, session: sid });
  assert.equal(r.ok, true);
  for (const f of names) assert.equal(fs.readFileSync(path.join(root, sid, f), 'utf8'), before[f], `错题写坏了 ${f}`);
  const ignored = setMistakeStatus(root, key, r.id, 'ignored');
  assert.equal(ignored.ok, true);
  assert.equal(readMistakes(root, key).total, 0, '默认不列已忽略');
  assert.equal(readMistakes(root, key, { all: true }).total, 1);
  assert.equal(readSummary(root).totals.ignored, 1);
  assert.equal(readSummary(root).totals.pending, 0);
  const resolved = setMistakeStatus(root, key, r.id, 'resolved', { by: 'auto', fix: { tool: 'Read', command: 'cat a.txt' } });
  assert.equal(resolved.ok, true);
  const row = readMistakes(root, key, { all: true }).rows[0];
  assert.equal(row.status, 'resolved');
  assert.equal(row.fix.command, 'cat a.txt', '自动解决的修法没存回错题');
  assert.equal(row.resolvedBy, 'auto');
  feedbackMistake(root, key, r.id, 'injected');
  feedbackMistake(root, key, r.id, 'avoided');
  const fed = readMistakes(root, key, { all: true }).rows[0];
  assert.equal(fed.injected, 1, '召回注入计数没记');
  assert.equal(fed.avoided, 1, '已避开计数没记');
});

test('错题本：已绕过的错题根治后从错题本移除', () => {
  const { root } = mistakeRoot();
  const key = projectKey('D:/fixture/root-fix');
  const d = detectToolError(qoderError());
  const r = recordMistake(root, key, { ...d, session: 's1' });
  setMistakeStatus(root, key, r.id, 'resolved', {
    by: 'workaround',
    fix: { type: 'workaround', tool: 'mcp_call', command: 'mcp__browser-use__evaluate_script', note: '后续改用 browser-use' },
  });
  const out = rootFixMistake(root, key, r.id, { note: '安装 chrome-for-testing' });
  assert.equal(out.ok, true, out.errors?.join(';'));
  assert.equal(readMistakes(root, key, { all: true }).total, 0, '根治后仍留在错题本');
  assert.ok(fs.existsSync(out.archive), '根治移除没有留审计副本');
  const again = recordMistake(root, key, { ...d, session: 's2' });
  assert.equal(again.added, true, '根治后同类错误应作为新错题重新记录');
  const rows = readMistakes(root, key, { all: true }).rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'raw');
});

test('错题本：CLI 能手动记、能列、能给摘要', () => {
  const { base, root } = mistakeRoot();
  const cwd = 'D:/fixture/mistake-cli';
  const key = projectKey(cwd);
  const sid = 'sessCLI000001';
  fs.mkdirSync(path.join(root, sid), { recursive: true });
  fs.writeFileSync(path.join(root, sid, 'ledger.json'), JSON.stringify({ sessionId: sid, cwd, runner: 'qoder', segments: [], builtAt: new Date().toISOString() }));
  const pdir = path.join(base, 'projects', key);
  fs.mkdirSync(pdir, { recursive: true });
  fs.writeFileSync(path.join(pdir, 'project.json'), JSON.stringify({ schema: 'convledger-project/1', key, name: 'fixture', root: cwd }));
  const cliFile = fileURLToPath(new URL('../bin/convledger.mjs', import.meta.url));
  const payload = JSON.stringify({ entries: [{ session: 'sess00000004', tool: 'Bash', command: 'cat a.txt', category: 'tool_error', excerpt: 'ENOENT: no such file or directory', headline: 'ENOENT' }] });
  const rec = JSON.parse(execFileSync(process.execPath, [cliFile, 'mistake', '--record', '-', '--project', key, '--store', root, '--json'], { input: payload, encoding: 'utf8' }));
  assert.equal(rec.ok, true);
  assert.deepEqual(rec.added, ['M001']);
  const list = JSON.parse(execFileSync(process.execPath, [cliFile, 'mistake', '--json', '--project', key, '--store', root], { encoding: 'utf8' }));
  assert.equal(list.total, 1);
  assert.equal(list.entries[0].id, 'M001');
  const sum = JSON.parse(execFileSync(process.execPath, [cliFile, 'mistake', '--stats', '--json', '--store', root], { encoding: 'utf8' }));
  assert.equal(sum.summary.totals.pending, 1);
});

test('错题本：hook PostToolUse 自动采集，guards=off 时零写入', () => {
  const { base, root } = mistakeRoot();
  const env = {
    ...process.env, CONVLEDGER_HOOK_STORE: root, CONVLEDGER_HOOK_LOG: path.join(base, 'log.jsonl'),
    QODER_CONFIG_DIR: path.join(base, 'noqoder'), WORKBUDDY_CONFIG_DIR: path.join(base, 'nowb'),
  };
  const cwd = 'D:/fixture/mistake-hook';
  const key = projectKey(cwd);
  const run = (payload) => spawnSync(process.execPath, ['hooks/ledger-brief.mjs', '--origin', 'host'], {
    cwd: tools, encoding: 'utf8', env, input: JSON.stringify(payload),
  });
  const first = run({ hook_event_name: 'PostToolUse', session_id: 'sessHook000001', cwd, ...qoderError() });
  assert.equal(first.status, 0, first.stderr);
  assert.ok(fs.existsSync(mistakesFile(root, key)), 'hook 没写错题');
  assert.equal(readMistakes(root, key).total, 1);

  fs.writeFileSync(path.join(root, 'prefs.json'), JSON.stringify({ schema: 'convledger-prefs/1', guards: 'off' }));
  const second = run({ hook_event_name: 'PostToolUse', session_id: 'sessHook000002', cwd, tool_name: 'Bash', tool_input: { command: 'cat b.txt' }, tool_response: { kind: 'completed', exitCode: 1, stderr: 'ENOENT: no such file or directory' } });
  assert.equal(second.status, 0, second.stderr);
  assert.equal(readMistakes(root, key, { all: true }).total, 1, 'off 时不许再写');
});

test('错题采集：Qoder 默认注册 PostToolUse，其它宿主不默认，--remove 摘干净', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-mistake-inst-'));
  const qdir = path.join(base, 'qoder');
  fs.mkdirSync(qdir);
  fs.writeFileSync(path.join(qdir, 'settings.json'), '{}');
  const env = { ...process.env, QODER_CONFIG_DIR: qdir, WORKBUDDY_CONFIG_DIR: path.join(base, 'nowb'), CLAUDE_CONFIG_DIR: path.join(base, 'nocl') };
  const run = (args) => spawnSync(process.execPath, ['hooks/install.mjs', ...args], { cwd: tools, encoding: 'utf8', env });
  const q = run(['--client', 'qoder']);
  assert.equal(q.status, 0, q.stdout + q.stderr);
  let s = JSON.parse(fs.readFileSync(path.join(qdir, 'settings.json'), 'utf8'));
  const rows = (s.hooks.PostToolUse || []).flatMap((d) => d.hooks || []);
  assert.ok(rows.some((h) => /ledger-brief\.mjs/.test(h.args?.join(' ') || '') && /--origin/.test(h.args?.join(' ') || '')), 'Qoder 没注册错题采集 PostToolUse');
  const rm = run(['--client', 'qoder', '--remove']);
  assert.equal(rm.status, 0, rm.stdout + rm.stderr);
  s = JSON.parse(fs.readFileSync(path.join(qdir, 'settings.json'), 'utf8'));
  assert.ok(!s.hooks || !s.hooks.PostToolUse, '--remove 没把 PostToolUse 摘干净');

  const cdir = path.join(base, 'claude');
  fs.mkdirSync(cdir);
  fs.writeFileSync(path.join(cdir, 'settings.json'), '{}');
  const c = spawnSync(process.execPath, ['hooks/install.mjs', '--client', 'claude-code'], {
    cwd: tools, encoding: 'utf8', env: { ...env, CLAUDE_CONFIG_DIR: cdir },
  });
  assert.equal(c.status, 0, c.stdout + c.stderr);
  const cl = JSON.parse(fs.readFileSync(path.join(cdir, 'settings.json'), 'utf8'));
  assert.ok(!cl.hooks?.PostToolUse, '未取证宿主不许默认开 PostToolUse');
});

test('错题本：Stop 扫 transcript 只捞失败、跳过预期非零，同 tool_use_id 不重复', () => {
  const now = Date.now();
  const ts = (d) => new Date(now - d).toISOString();
  const toolUse = (id, command) => JSON.stringify({ type: 'assistant', timestamp: ts(3000), sessionId: 'sessScan00001', message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] } });
  const result = (id, content, extra = {}) => JSON.stringify({
    type: 'user', timestamp: ts(1000), sessionId: 'sessScan00001',
    message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: true, content }] },
    toolUseResult: { exitCode: 1, ...extra },
  });
  const raw = [
    toolUse('t1', 'node -e fail'),
    result('t1', 'Exit code 3\nBOOM-FAIL', { exitCode: 3, stdout: 'BOOM-FAIL', stderr: 'BOOM-FAIL', isError: true }),
    toolUse('t2', 'grep -n x a.txt'),
    result('t2', 'Exit code 1', { exitCode: 1 }),
    toolUse('t3', 'echo ok'),
    JSON.stringify({ type: 'user', timestamp: ts(500), message: { content: [{ type: 'tool_result', tool_use_id: 't3', content: 'ok' }] }, toolUseResult: { exitCode: 0 } }),
    toolUse('t4', 'cd D:/repo && grep -n x a.txt | head -3'),
    result('t4', 'Exit code 1'),
  ].join('\n');
  const found = scanTranscriptErrors(raw, { since: now - 60 * 1000 });
  assert.equal(found.length, 1, '只该捞真实失败，grep 预期非零与成功都要跳过');
  assert.equal(found[0].toolUseId, 't1');
  assert.match(found[0].excerpt, /BOOM-FAIL/);
});

test('错题本：Stop hook 兜底采集失败，第二次 Stop 不重复', () => {
  const { base, root } = mistakeRoot();
  const cwd = 'D:/fixture/mistake-stop';
  const key = projectKey(cwd);
  const sid = 'sessStop000001';
  const now = new Date().toISOString();
  const trunc = path.join(base, 'transcript.jsonl');
  fs.writeFileSync(trunc, [
    JSON.stringify({ type: 'assistant', timestamp: now, sessionId: sid, message: { content: [{ type: 'tool_use', id: 'tc1', name: 'Bash', input: { command: 'node -e fail' } }] } }),
    JSON.stringify({ type: 'user', timestamp: now, sessionId: sid, message: { content: [{ type: 'tool_result', tool_use_id: 'tc1', is_error: true, content: 'Exit code 2\nSTOP-SCAN-FAIL' }] }, toolUseResult: { exitCode: 2, stdout: 'STOP-SCAN-FAIL', stderr: 'STOP-SCAN-FAIL', isError: true } }),
  ].join('\n') + '\n');
  const env = {
    ...process.env, CONVLEDGER_HOOK_STORE: root, CONVLEDGER_HOOK_LOG: path.join(base, 'log.jsonl'),
    QODER_CONFIG_DIR: path.join(base, 'noqoder'), WORKBUDDY_CONFIG_DIR: path.join(base, 'nowb'),
  };
  const stop = () => spawnSync(process.execPath, ['hooks/ledger-brief.mjs', '--origin', 'host'], {
    cwd: tools, encoding: 'utf8', env,
    input: JSON.stringify({ hook_event_name: 'Stop', session_id: sid, cwd, transcript_path: trunc, stop_hook_active: false }),
  });
  const a = stop();
  assert.equal(a.status, 0, a.stderr);
  assert.equal(readMistakes(root, key).total, 1, 'Stop 没把失败捞进错题本');
  const b = stop();
  assert.equal(b.status, 0, b.stderr);
  assert.equal(readMistakes(root, key, { all: true }).total, 1, '第二次 Stop 重复记了同一条');
  assert.equal(readMistakes(root, key).rows[0].occurrences, 1, '同一 tool_use_id 不许把次数加两次');
});

test('错题本：后续 Stop 会把后来出现的修法补回旧欠项', () => {
  const { base, root } = mistakeRoot();
  const cwd = 'D:/fixture/mistake-backfill';
  const key = projectKey(cwd);
  const sid = 'sessBackfill01';
  const now = new Date().toISOString();
  const trunc = path.join(base, 'backfill.jsonl');
  const fail = [
    JSON.stringify({ type: 'assistant', timestamp: now, sessionId: sid, message: { content: [{ type: 'tool_use', id: 'b1', name: 'Bash', input: { command: "python - <<'PY'\nfrom pathlib import Path\np=Path('tool/src/mistakes.mjs')\np.write_text('x')\nPY" } }] } }),
    JSON.stringify({ type: 'user', timestamp: now, sessionId: sid, message: { content: [{ type: 'tool_result', tool_use_id: 'b1', is_error: true, content: 'AssertionError' }] }, toolUseResult: { exitCode: 1, stderr: 'AssertionError', isError: true } }),
  ].join('\n') + '\n';
  fs.writeFileSync(trunc, fail);
  const env = {
    ...process.env, CONVLEDGER_HOOK_STORE: root, CONVLEDGER_HOOK_LOG: path.join(base, 'log.jsonl'),
    QODER_CONFIG_DIR: path.join(base, 'noqoder'), WORKBUDDY_CONFIG_DIR: path.join(base, 'nowb'),
  };
  const stop = () => spawnSync(process.execPath, ['hooks/ledger-brief.mjs', '--origin', 'host'], {
    cwd: tools, encoding: 'utf8', env,
    input: JSON.stringify({ hook_event_name: 'Stop', session_id: sid, cwd, transcript_path: trunc, stop_hook_active: false }),
  });
  const a = stop();
  assert.equal(a.status, 0, a.stderr);
  assert.equal(readMistakes(root, key).rows[0].status, 'raw', '第一次 Stop 应先是待补修法');

  const fixLines = [
    JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), sessionId: sid, message: { content: [{ type: 'tool_use', id: 'b2', name: 'Edit', input: { file_path: 'D:/fixture/tool/src/mistakes.mjs' } }] } }),
    JSON.stringify({ type: 'user', timestamp: new Date().toISOString(), sessionId: sid, message: { content: [{ type: 'tool_result', tool_use_id: 'b2', content: 'ok' }] }, toolUseResult: { exitCode: 0, stdout: 'ok', isError: false } }),
  ].join('\n') + '\n';
  fs.appendFileSync(trunc, fixLines);
  const b = stop();
  assert.equal(b.status, 0, b.stderr);
  const row = readMistakes(root, key, { all: true }).rows[0];
  assert.equal(row.status, 'resolved', '第二次 Stop 没把旧欠项补成已解决');
  assert.equal(row.fix?.tool, 'Edit');
  assert.match(row.fix?.note || '', /Edit/);
});

test('错题本：根治命令执行成功后自动移出错题本', () => {
  const { base, root } = mistakeRoot();
  const cwd = 'D:/fixture/root-fix-auto';
  const key = projectKey(cwd);
  const sid = 'sessRootFixAuto01';
  const hint = 'npx @playwright/mcp install-browser chrome-for-testing';
  const made = recordMistake(root, key, {
    session: sid, tool: 'mcp_call', category: 'capability_missing',
    excerpt: `Error: Browser "chrome-for-testing" is not installed; Run \`${hint}\` to install`,
    hint, headline: 'Browser "chrome-for-testing" is not installed',
  });
  setMistakeStatus(root, key, made.id, 'resolved', {
    by: 'workaround',
    fix: { type: 'workaround', tool: 'mcp_call', command: 'mcp__browser-use__evaluate_script', note: '后续改用' },
  });
  const trunc = path.join(base, 'root-fix.jsonl');
  const ts = new Date().toISOString();
  fs.writeFileSync(trunc, [
    JSON.stringify({ type: 'assistant', timestamp: ts, sessionId: sid, message: { content: [{ type: 'tool_use', id: 'rf1', name: 'Bash', input: { command: hint } }] } }),
    JSON.stringify({ type: 'user', timestamp: ts, sessionId: sid, message: { content: [{ type: 'tool_result', tool_use_id: 'rf1', content: 'ok' }] }, toolUseResult: { exitCode: 0, stdout: 'ok', isError: false } }),
  ].join('\n') + '\n');
  const env = {
    ...process.env, CONVLEDGER_HOOK_STORE: root, CONVLEDGER_HOOK_LOG: path.join(base, 'log.jsonl'),
    QODER_CONFIG_DIR: path.join(base, 'noqoder'), WORKBUDDY_CONFIG_DIR: path.join(base, 'nowb'),
  };
  const r = spawnSync(process.execPath, ['hooks/ledger-brief.mjs', '--origin', 'host'], {
    cwd: tools, encoding: 'utf8', env,
    input: JSON.stringify({ hook_event_name: 'Stop', session_id: sid, cwd, transcript_path: trunc, stop_hook_active: false }),
  });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readMistakes(root, key, { all: true }).total, 0, '根治命令成功后错题没被移出');
});

test('错题本：Stop 命中守卫时当轮提醒，10 分钟去重', () => {
  const { base, root } = mistakeRoot();
  const cwd = 'D:/fixture/guard-stop';
  const key = projectKey(cwd);
  const sid = 'sessGuardStop01';
  putGuards(root, key, [utf8Guard()]);
  const trunc = path.join(base, 'guard-transcript.jsonl');
  const errLines = (id, text) => {
    const ts = new Date().toISOString();
    return [
      JSON.stringify({ type: 'assistant', timestamp: ts, sessionId: sid, message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command: 'Get-Content a.txt' } }] } }),
      JSON.stringify({ type: 'user', timestamp: ts, sessionId: sid, message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: true, content: text }] }, toolUseResult: { exitCode: 1, stdout: text, stderr: text, isError: true } }),
    ].join('\n') + '\n';
  };
  fs.writeFileSync(trunc, errLines('tg1', 'UnicodeDecodeError: bad'));
  const env = {
    ...process.env, CONVLEDGER_HOOK_STORE: root, CONVLEDGER_HOOK_LOG: path.join(base, 'log.jsonl'),
    QODER_CONFIG_DIR: path.join(base, 'noqoder'), WORKBUDDY_CONFIG_DIR: path.join(base, 'nowb'),
  };
  const stop = () => spawnSync(process.execPath, ['hooks/ledger-brief.mjs', '--origin', 'host'], {
    cwd: tools, encoding: 'utf8', env,
    input: JSON.stringify({ hook_event_name: 'Stop', session_id: sid, cwd, transcript_path: trunc, stop_hook_active: false }),
  });
  const a = stop();
  assert.equal(a.status, 0, a.stderr);
  const out = JSON.parse(a.stdout);
  assert.equal(out.decision, 'block', '命中守卫没有当轮提醒');
  assert.match(out.reason, /G001/);
  assert.match(out.reason, /改用/);
  assert.equal(readGuards(root, key).entries[0].hits, 1);

  fs.appendFileSync(trunc, errLines('tg2', 'UnicodeDecodeError: other'));
  const b = stop();
  assert.equal(b.status, 0, b.stderr);
  assert.ok(!/decision/.test(b.stdout), '10 分钟内同一守卫重复提醒');
  assert.equal(readGuards(root, key).entries[0].hits, 1, '去重时不该再加命中');
});

test('错题本：失败→成功配对生成守卫，下一次同类错误当轮提醒', () => {
  const { base, root } = mistakeRoot();
  const cwd = 'D:/fixture/pair-stop';
  const key = projectKey(cwd);
  const sid = 'sessPair00001';
  const t0 = new Date(Date.now() - 60 * 1000).toISOString();
  fs.mkdirSync(path.join(root, sid), { recursive: true });
  fs.writeFileSync(path.join(root, sid, 'ledger.json'), JSON.stringify({
    sessionId: sid, cwd, runner: 'qoder', builtAt: t0,
    segments: [{ id: 'S001', tsFrom: t0, tsTo: new Date(Date.now() + 3600 * 1000).toISOString() }],
  }));
  const trunc = path.join(base, 'pair-transcript.jsonl');
  const call = (id, cmd, at) => JSON.stringify({ type: 'assistant', timestamp: at, sessionId: sid, message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command: cmd } }] } });
  const res = (id, at, content, extra) => JSON.stringify({
    type: 'user', timestamp: at, sessionId: sid,
    message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: !!extra.isError, content }] },
    toolUseResult: { exitCode: extra.exitCode ?? 0, stdout: extra.stdout ?? '', stderr: extra.stderr ?? '', isError: !!extra.isError },
  });
  const atErr = new Date(Date.now() - 5000).toISOString();
  const atFix = new Date(Date.now() - 4000).toISOString();
  fs.writeFileSync(trunc, [
    call('p1', 'Get-Content a.txt', atErr),
    res('p1', atErr, 'UnicodeDecodeError: bad', { exitCode: 1, stderr: 'UnicodeDecodeError: bad', isError: true }),
    call('p2', 'Get-Content -Encoding UTF8 a.txt', atFix),
    res('p2', atFix, 'ok', { exitCode: 0 }),
  ].join('\n') + '\n');
  const env = {
    ...process.env, CONVLEDGER_HOOK_STORE: root, CONVLEDGER_HOOK_LOG: path.join(base, 'log.jsonl'),
    QODER_CONFIG_DIR: path.join(base, 'noqoder'), WORKBUDDY_CONFIG_DIR: path.join(base, 'nowb'),
  };
  const stop = () => spawnSync(process.execPath, ['hooks/ledger-brief.mjs', '--origin', 'host'], {
    cwd: tools, encoding: 'utf8', env,
    input: JSON.stringify({ hook_event_name: 'Stop', session_id: sid, cwd, transcript_path: trunc, stop_hook_active: false }),
  });
  const a = stop();
  assert.equal(a.status, 0, a.stderr);
  const gs = readGuards(root, key).entries;
  assert.equal(gs.length, 1, '失败→成功配对没生成守卫');
  assert.match(gs[0].useInstead.command, /-Encoding/);
  assert.equal(gs[0].anchors[0].seg, 'S001', '守卫没挂到对应段');

  const atErr2 = new Date().toISOString();
  fs.appendFileSync(trunc, [
    call('p3', 'Get-Content a.txt', atErr2),
    res('p3', atErr2, 'UnicodeDecodeError: again', { exitCode: 1, stderr: 'UnicodeDecodeError: again', isError: true }),
  ].join('\n') + '\n');
  const b = stop();
  assert.equal(b.status, 0, b.stderr);
  const out = JSON.parse(b.stdout);
  assert.equal(out.decision, 'block', '下一次同类错误没有当轮提醒');
  assert.match(out.reason, /G001/);
  assert.match(out.reason, /-Encoding/);
});

test('错题本：跨项目读取、功能表与页面标记齐全', () => {
  const { base, root } = mistakeRoot();
  const a = 'p-aaaaaaaaaaa1', b = 'p-bbbbbbbbbbb2';
  for (const [key, name] of [[a, '甲项目'], [b, '乙项目']]) {
    const dir = path.join(base, 'projects', key);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ schema: 'convledger-project/1', key, name, root: `D:/fixture/${key}` }));
    const d = detectToolError(qoderError());
    recordMistake(root, key, { ...d, session: `sess-${key}`, headline: `${name} 的错` });
  }
  const all = readAllMistakes(root, { all: true });
  assert.equal(all.total, 2);
  assert.ok(all.rows.some((r) => r.projectName === '甲项目'), '跨项目读取没带项目名');
  const one = readAllMistakes(root, { all: true, project: a });
  assert.equal(one.total, 1);
  assert.equal(one.rows[0].project, a);

  const mapSrc = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  assert.match(mapSrc, /url === '\/mistakes\.json'/);
  assert.match(mapSrc, /url === '\/mistakes\/action'/);
  assert.match(mapSrc, /action === 'root-fix'/);
  assert.match(mapSrc, /pending: ms\.totals\.pending/);
  const html = fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');
  for (const marker of ['data-view="mistakes"', 'data-feature="mistakes"', 'id="alertbar"', 'id="gtoast"', 'id="mistakegroups"', 'id="prefGuards"']) {
    assert.ok(html.includes(marker), `错题本页面缺 ${marker}`);
  }
  const app = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  for (const marker of ['renderMistakes', 'renderMistakeAlert', 'mistakeAction', 'mdot', 'mdetail', 'mfold', '已召回 ', 'root-fix', 'mrootcmd', 'copyCommand', '将此段命令复制给你的 Agent 执行']) {
    assert.ok(app.includes(marker), `错题本脚本缺 ${marker}`);
  }
});

test('错误守卫：同一错出现两种修法就停注，并列 fixVariants', () => {
  const root = guardRoot();
  const key = 'p-444444444444';
  putGuards(root, key, [{ ...utf8Guard(), useInstead: { tool: 'Bash', command: 'iconv -f GBK -t UTF-8 a.txt' } }]);
  const r = putGuards(root, key, [{ ...utf8Guard(), useInstead: { tool: 'Bash', command: 'Get-Content -Encoding GBK a.txt' } }]);
  assert.equal(r.ok, true);
  const e = readGuards(root, key).entries[0];
  assert.equal(e.needsReview, true, '同指纹两种修法没停注');
  assert.equal(e.fixVariants.length, 2, '两种修法没并列保存');
  assert.equal(e.useInstead.command, 'iconv -f GBK -t UTF-8 a.txt', '原始修法被静默替换');
  assert.equal(matchGuards(readGuards(root, key).entries, { tool: 'Bash', command: 'Get-Content a.txt', text: 'UnicodeDecodeError bad' }, { mode: 'post' }).length, 0, '待裁决还在注入');
});

test('错误守卫：错题本页能退役用户表守卫', () => {
  const root = guardRoot();
  const key = 'p-555555555555';
  putGuards(root, key, [utf8Guard()]);
  makePermanent(root, key, 'G001');
  const r = retireAnyGuard(root, key, 'G001');
  assert.equal(r.ok, true);
  assert.equal(r.scope, 'user');
  assert.equal(readUserGuards(root).entries[0].status, 'retired');
  assert.equal(matchGuards(readAllGuards(root, key), { tool: 'Bash', command: 'Get-Content a.txt', text: 'UnicodeDecodeError bad' }, { mode: 'post' }).length, 0);
});

test('错题本：用户任务指令与压缩摘要不算用户纠正', () => {
  const now = new Date().toISOString();
  const msg = (text) => JSON.stringify({
    type: 'user', timestamp: now, sessionId: 's1',
    message: { role: 'user', content: [{ type: 'text', text }] },
  });
  const raw = [
    msg('这个确实需要修改。比如我刚才给你发了一条消息，说需要修改哪些问题。虽然是我跟你说要修改的东西，但它本身并不属于错误，也不应该放在错题集里'),
    msg('This session is being continued from a previous conversation that ran out of context. 不对，应该用 Read。'),
    msg('<system-reminder data-role="user-context">\n不对，应该用 Read。\n</system-reminder>'),
  ].join(String.fromCharCode(10));
  assert.equal(scanTranscriptUserCorrections(raw, { since: 0 }).length, 0, '任务指令或压缩摘要被误记成用户纠正');
});

test('错题本：用户纠正能落账并生成用户守卫', () => {
  const { base, root } = mistakeRoot();
  const cwd = 'D:/fixture/user-correction';
  const key = projectKey(cwd);
  const sid = 'sessCorrection1';
  const t0 = new Date(Date.now() - 60 * 1000).toISOString();
  fs.mkdirSync(path.join(root, sid), { recursive: true });
  fs.writeFileSync(path.join(root, sid, 'ledger.json'), JSON.stringify({
    sessionId: sid, cwd, runner: 'qoder', builtAt: t0,
    segments: [{ id: 'S001', tsFrom: t0, tsTo: new Date(Date.now() + 3600 * 1000).toISOString() }],
  }));
  const trunc = path.join(base, 'correction.jsonl');
  const text = '不对，应该用 Read 读文件，以后都这样';
  fs.writeFileSync(trunc, JSON.stringify({
    type: 'user', timestamp: new Date().toISOString(), sessionId: sid,
    message: { role: 'user', content: [{ type: 'text', text }] },
  }) + '\n');
  const found = scanTranscriptUserCorrections(fs.readFileSync(trunc, 'utf8'), { since: Date.now() - 60 * 1000 });
  assert.equal(found.length, 1);
  assert.equal(found[0].category, 'user_correction');

  const env = {
    ...process.env, CONVLEDGER_HOOK_STORE: root, CONVLEDGER_HOOK_LOG: path.join(base, 'log.jsonl'),
    QODER_CONFIG_DIR: path.join(base, 'noqoder'), WORKBUDDY_CONFIG_DIR: path.join(base, 'nowb'),
  };
  const r = spawnSync(process.execPath, ['hooks/ledger-brief.mjs', '--origin', 'host'], {
    cwd: tools, encoding: 'utf8', env,
    input: JSON.stringify({ hook_event_name: 'Stop', session_id: sid, cwd, transcript_path: trunc, stop_hook_active: false }),
  });
  assert.equal(r.status, 0, r.stderr);
  const rows = readMistakes(root, key, { all: true }).rows;
  assert.ok(rows.some((x) => x.category === 'user_correction'), '用户纠正没进错题本');
  const g = readGuards(root, key).entries[0];
  assert.ok(g, '用户纠正没生成守卫');
  assert.equal(g.basis, 'user');
  assert.match(g.fix, /应该用 Read/);
});

test('错题本：无关命令不冒充修法', () => {
  const now = new Date().toISOString();
  const NL = String.fromCharCode(10);
  const badCmd = ["cd D:/repo && python - <<'PY'", 'from pathlib import Path', "p=Path('tool/web/app.js')", 'print(p.read_text())', 'PY'].join(NL);
  const raw = [
    { type: 'assistant', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_use', id: 'x1', name: 'Bash', input: { command: badCmd } }] } },
    { type: 'user', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_result', tool_use_id: 'x1', is_error: true, content: 'unexpected EOF while looking for matching quote' }] }, toolUseResult: { exitCode: 2, stderr: 'unexpected EOF while looking for matching quote', isError: true } },
    { type: 'assistant', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_use', id: 'x2', name: 'Bash', input: { command: 'cd D:/repo && grep -n "renderMistakes" tool/web/app.js' } }] } },
    { type: 'user', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_result', tool_use_id: 'x2', content: 'ok' }] }, toolUseResult: { exitCode: 0, stdout: 'ok', isError: false } },
  ].map((x) => JSON.stringify(x)).join(NL);
  const [row] = scanTranscriptErrors(raw, { since: 0 });
  assert.equal(row.fixedBy, null, '无关的 grep 被误当成修法');
  assert.equal(row.retriedBy, null);
});

test('意图账本：执行前记意图、核销、未核销的被 Stop 兜底（不漏记的根）', async () => {
  const { recordIntent, finishIntent, pendingIntents, pruneIntents, intentKey } = await import('../src/intent.mjs');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'intent-selftest-'));
  const t = Date.now();
  const base = { toolRoot: root, session: 's1', runner: 'workbuddy', tool: 'Bash', command: 'curl https://github.com/x/y', cwd: '/p' };
  assert.match(intentKey(base), /^i-[0-9a-f]{16}$/);
  assert.equal(recordIntent({ ...base, now: t }).added, true);
  assert.equal(recordIntent({ ...base, now: t + 100 }).added, false, '同键在途不重复');
  assert.equal(pendingIntents({ toolRoot: root, now: t + 2000, graceMs: 1000 }).length, 1);
  assert.equal(pendingIntents({ toolRoot: root, now: t + 500, graceMs: 1000 }).length, 0, '宽限期内不算');
  assert.equal(finishIntent({ ...base, now: t + 3000, outcome: 'ok' }).changed, true);
  assert.equal(pendingIntents({ toolRoot: root, now: t + 20000, graceMs: 1000 }).length, 0, '核销后不再算');
  recordIntent({ toolRoot: root, now: t + 5000, session: 's1', tool: 'Bash', command: 'wget http://slow' });
  const pend = pendingIntents({ toolRoot: root, now: t + 20000, graceMs: 1000 });
  assert.equal(pend.length, 1, '没核销的算未返回结果');
  assert.equal(pend[0].command, 'wget http://slow');
  assert.equal(pendingIntents({ toolRoot: root, now: t + 20000, graceMs: 1000, sessions: ['other'] }).length, 0, '按会话过滤');
  assert.equal(pruneIntents({ toolRoot: root, now: t + 20000 }).ok, true);
});

test('错题两类：可解/暂不可解派生 + 绕过召回文案带根治办法', async () => {
  const { solveClassOf, mistakePrompt } = await import('../src/mistakes.mjs');
  assert.equal(solveClassOf({ category: 'tool_error', status: 'raw' }), 'unsolved');
  assert.equal(solveClassOf({ category: 'env_transient', status: 'raw' }), 'unsolved');
  assert.equal(solveClassOf({ category: 'security_blocked', status: 'raw' }), 'unsolved');
  assert.equal(solveClassOf({ status: 'resolved', fix: { type: 'workaround', command: '用国内源' } }), 'solvable');
  assert.equal(solveClassOf({ status: 'raw', hint: 'Run `npm i`' }), 'solvable');
  const p = mistakePrompt({ id: 'M9', fix: { type: 'workaround', command: '换国内镜像下载' }, hint: '配代理走直连', evidence: [] });
  assert.match(p, /已绕过/);
  assert.match(p, /换国内镜像下载/);
  assert.match(p, /根治办法 配代理走直连/);
  const p2 = mistakePrompt({ id: 'M10', fix: { type: 'workaround', command: '跳过这步' }, evidence: [] });
  assert.match(p2, /根治办法还没写/);
});

test('错题本：echo 吞退出码的 git 推送失败仍要记下（真机回归）', async () => {
  const { detectToolError, scanTranscriptErrors, echoedExitCode, looksLikeGitFailure } = await import('../src/mistakes.mjs');
  const NL = String.fromCharCode(10);
  const failOut = 'fatal: unable to access https://github.com/x/y.git/: CONNECT tunnel failed, response 502';
  const echoCmd = 'git push origin main 2>&1; echo "PUSH EXIT=$?"';
  const echoOut = `${failOut}${NL}PUSH EXIT=128`;

  // 1) 退出码回显：从输出里读回真码
  assert.equal(echoedExitCode({ stdout: echoOut, exitCode: 0 }), 128);
  assert.equal(echoedExitCode({ stdout: 'ok', exitCode: 0 }), null);
  assert.equal(looksLikeGitFailure(failOut), true);
  assert.equal(looksLikeGitFailure('这行只是提到 fatal 这个词'), false);

  // 2) 实时采集（PostToolUse）：exitCode=0 但输出有明确失败
  const d = detectToolError({ tool_name: 'Bash', tool_input: { command: echoCmd }, tool_response: { kind: 'completed', exitCode: 0, stdout: echoOut, stderr: '' } });
  assert.equal(d.ok, true, '推送失败不能被 exit 0 吞掉');
  assert.equal(d.category, 'env_transient', 'git 网络失败属瞬态，不催修法');

  // 3) Stop 补捞：同样形状要能扫出
  const transcript = [
    { type: 'assistant', sessionId: 's1', timestamp: new Date().toISOString(), message: { content: [{ type: 'tool_use', id: 'p1', name: 'Bash', input: { command: echoCmd } }] } },
    { type: 'user', sessionId: 's1', timestamp: new Date().toISOString(), message: { content: [{ type: 'tool_result', tool_use_id: 'p1', content: echoOut }] }, toolUseResult: { exitCode: 0, stdout: echoOut, isError: false } },
  ].map((x) => JSON.stringify(x)).join(NL);
  const rows = scanTranscriptErrors(transcript);
  assert.equal(rows.length, 1, 'Stop 补捞也要认这条');
  assert.equal(rows[0].category, 'env_transient');

  // 4) 反向钉住：普通 exit 0 的成功命令不该被误记
  const ok = [
    { type: 'assistant', sessionId: 's1', timestamp: new Date().toISOString(), message: { content: [{ type: 'tool_use', id: 'p2', name: 'Bash', input: { command: 'ls -la' } }] } },
    { type: 'user', sessionId: 's1', timestamp: new Date().toISOString(), message: { content: [{ type: 'tool_result', tool_use_id: 'p2', content: 'total 0' }] }, toolUseResult: { exitCode: 0, stdout: 'total 0', isError: false } },
  ].map((x) => JSON.stringify(x)).join(NL);
  assert.equal(scanTranscriptErrors(ok).length, 0);
});

test('错题本：安全拦截永不填修法；探测命令不冒充修法（M002 真机回归）', () => {
  const now = new Date().toISOString();
  const NL = String.fromCharCode(10);
  const mk = (failCmd, failText, okCmd, categoryHint = '') => [
    { type: 'assistant', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_use', id: 'f1', name: 'Bash', input: { command: failCmd } }] } },
    { type: 'user', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_result', tool_use_id: 'f1', is_error: true, content: failText + categoryHint }] }, toolUseResult: { exitCode: 2, stderr: failText, isError: true } },
    { type: 'assistant', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_use', id: 'o1', name: 'Bash', input: { command: okCmd } }] } },
    { type: 'user', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_result', tool_use_id: 'o1', content: 'ok' }] }, toolUseResult: { exitCode: 0, stdout: 'ok', isError: false } },
  ].map((x) => JSON.stringify(x)).join(NL);

  // M002 真机形状：reg.exe 被安全策略拦；后面的枚举命令只是探测，不是修法
  const blocked = 'Command rejected. Reason: Command blocked for security: Invoking a shell from Bash bypasses checks';
  const rows = scanTranscriptErrors(mk('echo check && echo for c in reg.exe; do echo $c; done', blocked,
    'for c in reg.exe wmic.exe; do command -v "$c" 2>/dev/null || echo "$c: not in PATH"; done; echo "=== hive ==="; ls -la "C:/Windows/System32/config/SOFTWARE" 2>/dev/null | head -2'));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].category, 'security_blocked');
  assert.equal(rows[0].fixedBy, null, '安全拦截的错题永远不填修法');
  assert.equal(rows[0].retriedBy, null, '安全拦截也不该有重试记录');

  // 通用根因：无路径的探测命令（含相同关键词）不该给普通错误当修法
  const probe = scanTranscriptErrors(mk('check kukuai client', 'ENOENT: no such file', 'command -v kukuai || echo "kukuai: not in PATH"'));
  assert.equal(probe[0].fixedBy, null, 'command -v 探测不算修法');

  // 反向钉住：真正的换方法命令仍是修法，不要为修 bug 把有用配对全砍掉
  const real = scanTranscriptErrors(mk('python -c "bad syntax"', 'SyntaxError: unexpected EOF', 'python -c "print(1 + 1)"'));
  assert.ok(real[0].fixedBy, '真正的小改法仍要能识别成修法');
});

test('错题本：脚本失败后直接改同一文件也算修法', () => {
  const now = new Date().toISOString();
  const NL = String.fromCharCode(10);
  const cmd = ["python - <<'PY'", 'from pathlib import Path', "p=Path('tool/src/mistakes.mjs')", 'if sameTarget(target, s.target):', '    p.write_text("x")', 'PY'].join(NL);
  const raw = [
    { type: 'assistant', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_use', id: 'm1', name: 'Bash', input: { command: cmd } }] } },
    { type: 'user', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_result', tool_use_id: 'm1', is_error: true, content: 'AssertionError' }] }, toolUseResult: { exitCode: 1, stderr: 'AssertionError', isError: true } },
    { type: 'assistant', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_use', id: 'm2', name: 'Edit', input: { file_path: 'D:/myrepo/tool/src/mistakes.mjs' } }] } },
    { type: 'user', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_result', tool_use_id: 'm2', content: 'ok' }] }, toolUseResult: { exitCode: 0, stdout: 'ok', isError: false } },
  ].map((x) => JSON.stringify(x)).join(NL);
  const [row] = scanTranscriptErrors(raw, { since: 0 });
  assert.equal(row.fixedBy?.tool, 'Edit', '失败后直接改同一文件没配上修法');
  assert.match(row.fixedBy.note || '', /Edit/);
});

test('错题本：能力缺失错误记录后续改用路径', () => {
  const now = new Date().toISOString();
  const NL = String.fromCharCode(10);
  const errText = ['### Error', 'Error: Browser "chrome-for-testing" is not installed; Run `npx install` to install'].join(NL);
  const raw = [
    { type: 'assistant', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_use', id: 'a1', name: 'mcp_call', input: { toolName: 'mcp__playwright__browser_resize' } }] } },
    { type: 'user', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_result', tool_use_id: 'a1', is_error: true, content: errText }] } },
    { type: 'assistant', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_use', id: 'a2', name: 'mcp_call', input: { toolName: 'mcp__browser-use__evaluate_script' } }] } },
    { type: 'user', timestamp: now, sessionId: 's1', message: { content: [{ type: 'tool_result', tool_use_id: 'a2', content: 'ok' }] } },
  ].map((x) => JSON.stringify(x)).join(NL);
  const [row] = scanTranscriptErrors(raw, { since: 0 });
  assert.equal(row.category, 'capability_missing');
  assert.equal(row.workaround.command, 'mcp__browser-use__evaluate_script', '没记录后续改用路径');
});

test('错题本：WorkBuddy 扁平信封与 Codex rollout 信封都能扫到', () => {
  const wb = [
    { type: 'session-meta', sessionId: 'w1' },
    { type: 'message', role: 'user', sessionId: 'w1', timestamp: 1795660000000, content: [{ type: 'input_text', text: '不对，应该用 Read，以后都这样' }] },
    { type: 'function_call', name: 'Bash', callId: 'c1', sessionId: 'w1', timestamp: 1795660001000, arguments: '{"command":"node -e process.exit(3)"}' },
    { type: 'function_call_result', name: 'Bash', callId: 'c1', status: 'failed', sessionId: 'w1', timestamp: 1795660002000, output: { type: 'text', text: 'Exit code 3' } },
  ].map((x) => JSON.stringify(x)).join('\n');
  const werr = scanTranscriptErrors(wb, { since: 0 });
  assert.equal(werr.length, 1, 'WorkBuddy 失败 function_call_result 没被扫到');
  assert.match(werr[0].excerpt, /Exit code 3/);
  assert.equal(scanTranscriptUserCorrections(wb, { since: 0 }).length, 1, 'WorkBuddy 用户纠正没被扫到');

  const cx = [
    { type: 'session_meta', payload: { session_id: 'c1', cwd: 'D:/fixture' } },
    { type: 'response_item', timestamp: '2026-11-26T02:00:00Z', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '不对，应该用 Read，以后都这样' }] } },
    { type: 'response_item', timestamp: '2026-11-26T02:00:01Z', payload: { type: 'function_call', name: 'shell', call_id: 'o1', arguments: '{"command":"node -e process.exit(3)"}' } },
    { type: 'response_item', timestamp: '2026-11-26T02:00:02Z', payload: { type: 'function_call_output', call_id: 'o1', output: 'Exit code 3' } },
  ].map((x) => JSON.stringify(x)).join('\n');
  assert.equal(scanTranscriptUserCorrections(cx, { since: 0 }).length, 1, 'Codex rollout 用户纠正没被扫到');
  const cerr = scanTranscriptErrors(cx, { since: 0 });
  assert.equal(cerr.length, 0, 'Codex function_call_output 当前按成功处理（失败标记未取证，不能瞎猜）');
});

test('错题本：已解决的同类错下次会召回并注入修法', () => {
  const { base, root } = mistakeRoot();
  const cwd = 'D:/fixture/recall-stop';
  const key = projectKey(cwd);
  const sid = 'sessRecall0001';
  const d = detectToolError(qoderError());
  const prior = recordMistake(root, key, { ...d, session: 'old-session' });
  setMistakeStatus(root, key, prior.id, 'resolved', { by: 'auto', fix: { type: 'fix', tool: 'Bash', command: 'Get-Content -Encoding UTF8 a.txt' } });
  const ts = new Date().toISOString();
  const trunc = path.join(base, 'recall.jsonl');
  fs.writeFileSync(trunc, [
    JSON.stringify({ type: 'assistant', timestamp: ts, sessionId: sid, message: { content: [{ type: 'tool_use', id: 'r1', name: 'Bash', input: { command: 'Get-Content a.txt' } }] } }),
    JSON.stringify({ type: 'user', timestamp: ts, sessionId: sid, message: { content: [{ type: 'tool_result', tool_use_id: 'r1', is_error: true, content: "UnicodeDecodeError: 'utf-8' codec can't decode byte 0xd5 in position 0" }] }, toolUseResult: { exitCode: 1, stdout: "UnicodeDecodeError: 'utf-8' codec can't decode byte 0xd5 in position 0", stderr: '', isError: true } }),
  ].join(String.fromCharCode(10)) + String.fromCharCode(10));
  const env = {
    ...process.env, CONVLEDGER_HOOK_STORE: root, CONVLEDGER_HOOK_LOG: path.join(base, 'log.jsonl'),
    QODER_CONFIG_DIR: path.join(base, 'noqoder'), WORKBUDDY_CONFIG_DIR: path.join(base, 'nowb'),
  };
  const r = spawnSync(process.execPath, ['hooks/ledger-brief.mjs', '--origin', 'host'], {
    cwd: tools, encoding: 'utf8', env,
    input: JSON.stringify({ hook_event_name: 'Stop', session_id: sid, cwd, transcript_path: trunc, stop_hook_active: false }),
  });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.decision, 'block', '同类错没有再召回');
  assert.match(out.reason, /复用/);
  assert.match(out.reason, /Get-Content -Encoding UTF8/);
  assert.equal(readMistakes(root, key, { all: true }).rows[0].injected, 1, '召回注入没有计数');
});

function projectContextFixture(name, { docs = true, sid = 'contextSess001' } = {}) {
  const base = fixture(name);
  fs.rmSync(base, { recursive: true, force: true });
  const repo = `${base}/repo`;
  const root = `${base}/store`;
  fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'tool'), { recursive: true });
  fs.mkdirSync(path.join(repo, '.plan'), { recursive: true });
  fs.mkdirSync(path.join(root, sid), { recursive: true });
  const source = path.join(base, `${sid}.jsonl`);
  fs.writeFileSync(source, synthLines(sid, 2, repo), 'utf8');
  writeStore(root, build(source, { storeRoot: root }));
  const key = projectKey(repo);
  const state = createState(key);
  state.revision = 3;
  state.milestones = [{ id: 'PM001', title: '上下文地基' }];
  state.tasks = [{
    id: 'PT001', milestoneId: 'PM001', title: '接入生成器', short: '接入生成器', status: 'active',
    scopeBasis: { kind: 'approved-plan' }, dependsOn: [], acceptance: [], remaining: '补定向测试',
  }];
  writeState(root, key, state);
  const memoryDir = projectMemoryDir(root, key);
  fs.mkdirSync(memoryDir, { recursive: true });
  fs.writeFileSync(path.join(memoryDir, 'memories.json'), JSON.stringify({
    schema: MEMORIES_SCHEMA, scope: 'project', project: key, revision: 1, appliedOperations: [], history: [],
    entries: [
      { id: 'M01', class: '经验', topic: '夹具经验', text: '夹具经验：先跑测试再交付。', evidence: [{ sid, rid: 'R01' }], basis: 'model', at: '2026-11-28T00:00:00.000Z' },
      { id: 'M02', class: '经验', topic: '失效经验', text: '失效经验：不得进入正文。', evidence: [{ sid, seg: 'S01', hash: 'ffffffffffff' }], basis: 'model', at: '2026-11-28T00:00:00.000Z' },
    ],
  }));
  if (docs) {
    fs.writeFileSync(path.join(repo, 'tool', 'MECHANISM.md'), '# 机制\n\n## 1. 一句话定位\n这是夹具项目。\n架构按层拆分。\n');
    fs.writeFileSync(path.join(repo, 'README.md'), '# 夹具\n\nREADME 备用说明。\n');
    fs.writeFileSync(path.join(repo, '.plan', 'PRD.md'), '# PRD\n\n## 明确不做\n- 不写入原始会话。\n');
    fs.writeFileSync(path.join(repo, '.plan', 'PLAN.md'), '# PLAN\n\n## 当前阶段：L1\n生成器。\n\n## 下一步\n- 接入 CLI。\n\n## 已完成的里程碑\n| 里程碑 | 结果 |\n| --- | --- |\n| M0 | 已完成 |\n');
    fs.writeFileSync(path.join(repo, '.plan', 'progress.md'), '# progress\n\n## 2026-11-28\n- 生成器已落地。\n');
    fs.writeFileSync(path.join(repo, 'RULES.md'), '# 规则\n\n## 3. 先出 PRD 再执行\n先计划。\n');
  }
  const project = projectsOf(root, { withSteps: false }).projects[0];
  return { base, repo, root, sid, key, project, state };
}

test('D1.3：新鲜度 DTO 与缓存/内容签名边界', () => {
  assert.deepEqual(FRESHNESS_STATES, ['fresh', 'refreshing', 'stale', 'failed', 'source-unreadable', 'worker-failed']);
  const value = freshness({ state: 'failed', generatedAt: '2026-11-30T00:00:00.000Z', lastSuccessAt: '2026-11-29T00:00:00.000Z', error: { code: 'read-failed', message: '坏了' } });
  assert.deepEqual(Object.keys(value), ['state', 'generatedAt', 'lastSuccessAt', 'error']);
  const base = fixture('d13-signature');
  const a = path.join(base, 'a');
  const b = path.join(base, 'b');
  fs.mkdirSync(a); fs.mkdirSync(b);
  assert.notEqual(cacheIdentity(a, 'status'), cacheIdentity(b, 'status'));
  assert.notEqual(cacheIdentity(a, 'status'), cacheIdentity(a, 'usage'));
  const file = path.join(a, 'same-size.txt');
  fs.writeFileSync(file, 'alpha');
  const first = contentSignature([file]);
  assert.equal(contentSignature([file]), first);
  fs.writeFileSync(file, 'bravo');
  assert.notEqual(contentSignature([file]), first, '同数量内容变化必须改签名');
  fs.rmSync(file);
  assert.notEqual(contentSignature([file]), first, '文件消失也必须改签名');
});

test('D1.3：项目清单失败保留上次成功载荷，显式重试后自动恢复', async () => {
  const { createRefresh } = await import('../src/refresh.mjs');
  const f = projectContextFixture('d13-recovery');
  const mgr = createRefresh();
  const statePath = stateFile(f.root, f.key);
  const settle = async () => {
    for (let i = 0; i < 200 && mgr.runningJobs().length; i++) await new Promise((resolve) => setTimeout(resolve, 20));
  };
  try {
    let r = await mgr.getProjects(f.root);
    await settle(); r = await mgr.getProjects(f.root);
    assert.equal(r.freshness.state, 'fresh', JSON.stringify(r.freshness));
    assert.ok(r.payload.projects.some((p) => p.key === f.key));
    const lastSuccessAt = r.freshness.lastSuccessAt;
    const goodPayload = r.payload;

    fs.rmSync(statePath);
    fs.mkdirSync(statePath);
    r = await mgr.getProjects(f.root, { fresh: true });
    await settle(); r = await mgr.getProjects(f.root);
    assert.equal(r.freshness.state, 'worker-failed', JSON.stringify(r.freshness));
    assert.equal(r.freshness.error.code, 'partial-failed');
    assert.deepEqual(r.payload, goodPayload, '部分失败不能替换旧完整清单');
    assert.equal(r.freshness.lastSuccessAt, lastSuccessAt);
    assert.ok(Date.parse(r.freshness.generatedAt) >= Date.parse(lastSuccessAt));
    const held = await mgr.getProjects(f.root);
    assert.equal(held.freshness.state, 'worker-failed', '普通轮询不反复撞同一失败');

    fs.rmdirSync(statePath);
    writeState(f.root, f.key, f.state);
    await mgr.getProjects(f.root, { fresh: true });
    await settle(); r = await mgr.getProjects(f.root);
    assert.equal(r.freshness.state, 'fresh');
    assert.equal(r.freshness.error, null, '重试成功自动清错');
    assert.ok(Date.parse(r.freshness.lastSuccessAt) >= Date.parse(lastSuccessAt));
  } finally { mgr.stop(); fs.rmSync(f.base, { recursive: true, force: true }); }
});

test('D1.3：项目详情部分失败不覆盖旧载荷或上下文缓存，依赖变化可自动恢复', async () => {
  const { createRefresh } = await import('../src/refresh.mjs');
  const f = projectContextFixture('d13-detail-atomic');
  const mgr = createRefresh();
  const userMemory = path.resolve(f.root, '..', 'user', 'memories.json');
  let signature = 'before';
  const settle = async () => {
    for (let i = 0; i < 300 && mgr.runningJobs().length; i++) await new Promise((resolve) => setTimeout(resolve, 20));
  };
  try {
    let r = await mgr.getProjectDetail(f.root, f.key, { project: f.project, signature: () => signature });
    await settle(); r = await mgr.getProjectDetail(f.root, f.key, { project: f.project, signature: () => signature });
    assert.equal(r.freshness.state, 'fresh', JSON.stringify(r.freshness));
    const oldPayload = r.payload;
    const oldCache = fs.readFileSync(projectContextCacheFile(f.root, f.key), 'utf8');

    fs.mkdirSync(path.dirname(userMemory), { recursive: true });
    fs.writeFileSync(userMemory, '{broken');
    r = await mgr.getProjectDetail(f.root, f.key, { project: f.project, signature: () => signature, fresh: true });
    await settle(); r = await mgr.getProjectDetail(f.root, f.key, { project: f.project, signature: () => signature });
    assert.equal(r.freshness.state, 'worker-failed', JSON.stringify(r.freshness));
    assert.deepEqual(r.payload, oldPayload, '画像失败不能把新上下文与旧分析混成新详情');
    assert.equal(fs.readFileSync(projectContextCacheFile(f.root, f.key), 'utf8'), oldCache, '后续分析失败时不许先提交上下文缓存');

    fs.rmSync(userMemory);
    signature = 'after';
    r = await mgr.getProjectDetail(f.root, f.key, { project: f.project, signature: () => signature });
    await settle(); r = await mgr.getProjectDetail(f.root, f.key, { project: f.project, signature: () => signature });
    assert.equal(r.freshness.state, 'fresh', '依赖签名变化应让普通轮询自动恢复');
    assert.equal(r.freshness.error, null);
  } finally { mgr.stop(); fs.rmSync(f.base, { recursive: true, force: true }); }
});

test('D1.3：项目失败后由 worker 探针发现依赖变化并提前恢复', async () => {
  const { createRefresh } = await import('../src/refresh.mjs');
  const f = projectContextFixture('d13-detail-probe');
  const mgr = createRefresh();
  const userMemory = path.resolve(f.root, '..', 'user', 'memories.json');
  const settle = async () => {
    for (let i = 0; i < 300 && mgr.runningJobs().length; i++) await new Promise((resolve) => setTimeout(resolve, 20));
  };
  try {
    await mgr.getProjectDetail(f.root, f.key, { project: f.project });
    await settle();
    fs.mkdirSync(path.dirname(userMemory), { recursive: true });
    fs.writeFileSync(userMemory, '{坏表');
    await mgr.getProjectDetail(f.root, f.key, { project: f.project, fresh: true });
    await settle();

    fs.rmSync(userMemory);
    fs.appendFileSync(stateFile(f.root, f.key), '\n');
    let r = await mgr.getProjectDetail(f.root, f.key, { project: f.project });
    assert.equal(r.freshness.state, 'worker-failed', '探针在飞时仍保留失败与旧载荷');
    await settle();
    r = await mgr.getProjectDetail(f.root, f.key, { project: f.project });
    await settle(); r = await mgr.getProjectDetail(f.root, f.key, { project: f.project });
    assert.equal(r.freshness.state, 'fresh', '依赖内容变化必须绕过失败退避，普通轮询自动恢复');
    assert.equal(r.freshness.error, null);
  } finally { mgr.stop(); fs.rmSync(f.base, { recursive: true, force: true }); }
});

test('D1.3：会话来源不可读保留旧图，源恢复后普通轮询自动成功', async () => {
  const { createRefresh } = await import('../src/refresh.mjs');
  const { failureFreshnessState } = await import('../src/freshness.mjs');
  assert.equal(failureFreshnessState(new Error('worker exited'), { worker: true }), 'worker-failed');
  const base = fixture('d13-source-recovery');
  const sid = 'd13source000001';
  const src = path.join(base, sid + '.jsonl');
  const root = path.join(base, 'store');
  const dir = path.join(root, sid);
  const st = { dir, id: sid, sourceFile: src, lastError: null };
  const mgr = createRefresh();
  const settle = async () => {
    for (let i = 0; i < 250 && mgr.runningJobs().length; i++) await new Promise((resolve) => setTimeout(resolve, 20));
  };
  try {
    let v = mgr.getView(root, st, 0);
    assert.equal(v.freshness.state, 'source-unreadable');
    assert.equal(v.payload.meta.building, false, '失败不能无限建账');

    fs.writeFileSync(src, headLines(FILE, 262144).join('\n') + '\n');
    mgr.getView(root, st, 0, { fresh: true });
    v = mgr.getView(root, st, 0);
    for (let i = 0; i < 500 && !v.payload.nodes.length && !v.freshness.error; i++) {
      await new Promise((resolve) => setTimeout(resolve, 20));
      v = mgr.getView(root, st, 0);
    }
    assert.ok(v.payload.nodes.length > 0, JSON.stringify({ freshness: v.freshness, error: st.lastError, jobs: mgr.runningJobs(), ledger: fs.existsSync(path.join(dir, 'ledger.json')) }));
    assert.equal(v.freshness.state, 'fresh');
    assert.equal(v.freshness.error, null);
    const lastSuccessAt = v.freshness.lastSuccessAt;

    fs.rmSync(src);
    mgr.getView(root, st, 0, { fresh: true });
    await settle(); v = mgr.getView(root, st, 0);
    assert.equal(v.freshness.state, 'source-unreadable');
    assert.ok(v.payload.nodes.length > 0, '源坏了仍显示上次成功图');
    assert.equal(v.freshness.lastSuccessAt, lastSuccessAt);

    fs.writeFileSync(src, headLines(FILE, 262144).join('\n') + '\n');
    mgr.getView(root, st, 0);
    await settle(); v = mgr.getView(root, st, 0);
    assert.equal(v.freshness.state, 'fresh');
    assert.equal(v.freshness.error, null);
  } finally { mgr.stop(); fs.rmSync(base, { recursive: true, force: true }); }
});

test('D1.3：会话 worker 失败按退避重试，修复后普通轮询自动恢复', async () => {
  const { createRefresh } = await import('../src/refresh.mjs');
  const base = fixture('d13-view-recovery');
  const sid = 'd13view0000001';
  const src = path.join(base, sid + '.jsonl');
  const root = path.join(base, 'store');
  const dir = path.join(root, sid);
  const st = { dir, id: sid, sourceFile: src, lastError: null };
  const mgr = createRefresh();
  const settle = async () => {
    for (let i = 0; i < 250 && mgr.runningJobs().length; i++) await new Promise((resolve) => setTimeout(resolve, 20));
  };
  try {
    fs.writeFileSync(src, headLines(FILE, 262144).join('\n') + '\n');
    mgr.getView(root, st, 0, { fresh: true });
    await settle();
    let v = mgr.getView(root, st, 0);
    assert.ok(v.payload.nodes.length > 0, JSON.stringify(v.freshness));
    const oldPayload = v.payload;
    const ledger = path.join(dir, 'ledger.json');
    const goodLedger = fs.readFileSync(ledger);

    fs.writeFileSync(ledger, '{坏账本');
    mgr.getView(root, st, 0);
    await settle(); v = mgr.getView(root, st, 0);
    assert.equal(v.freshness.state, 'worker-failed', JSON.stringify(v.freshness));
    assert.deepEqual(v.payload, oldPayload, 'worker 失败必须保留上次成功图');
    assert.equal(mgr.runningJobs().length, 0, '失败等待期内普通轮询不得重复撞同一签名');

    fs.writeFileSync(ledger, goodLedger);
    st.retryAt = 0;
    mgr.getView(root, st, 0);
    await settle(); v = mgr.getView(root, st, 0);
    assert.equal(v.freshness.state, 'fresh', JSON.stringify(v.freshness));
    assert.equal(v.freshness.error, null);
  } finally { mgr.stop(); fs.rmSync(base, { recursive: true, force: true }); }
});

test('D1.3：前端失败优先于更新态，保留旧数据并提供强制重试', () => {
  const app = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  const atlas = fs.readFileSync(new URL('../web/atlas.js', import.meta.url), 'utf8');
  const page = fs.readFileSync(new URL('../src/project-page.mjs', import.meta.url), 'utf8');
  const map = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  assert.match(map, /getProjectDetail\(root, key, \{\s*fresh: !!u\.searchParams\.get\('force'\)/, '项目详情必须透传专用强制重试');
  const appCss = fs.readFileSync(new URL('../web/app.css', import.meta.url), 'utf8');
  const atlasCss = fs.readFileSync(new URL('../web/atlas.css', import.meta.url), 'utf8');
  assert.match(app, /data-read-retry/);
  assert.match(app, /function paintReadFailure/);
  assert.doesNotMatch(app, /saveSnap\(out\[0\], out\[1\]\);\s*if \(SNAP_RESTORED\) showUpdating/, '快照恢复不得覆盖已渲染的失败状态');
  assert.match(app, /Object\.assign\(\{\}, LAST\.st, \{ readError: e \}\)/);
  assert.match(atlas, /function poll\(force\)/);
  assert.match(atlas, /data\.json' \+ \(force \? '\?force=1' : ''\)/);
  assert.match(atlas, /if \(failed\)[\s\S]*if \(v\.meta && v\.meta\.building\)/, 'building 不能盖住失败');
  assert.match(atlas, /error\.freshness = f;/, '地图非 200 必须保留完整 freshness');
  assert.match(atlas, /f\.generatedAt \? ' · ' \+ localWhen\(f\.generatedAt\)/, '地图失败必须显示服务端失败时间');
  assert.match(app, /function paintUsageFailure/);
  assert.match(app, /usageError && \(e\.key === 'Enter' \|\| e\.key === ' '\)/, '用量失败要支持专用重试');
  assert.match(app, /if \(d\.refreshing\) \{ usageRefreshing = true; return; \}/, '用量冷壳是更新中，不是失败');
  assert.match(app, /usageRefreshing \? 2000 : 30000/, '用量失败或冷壳后仍要自动恢复');
  assert.match(app, /function showUpdating\(text\)[\s\S]*?querySelector\('\[data-read-retry\]'\)[\s\S]*?if \(retry\) retry\.remove\(\)/, '进入更新态必须清掉旧失败按钮，不能出现更新与重试并存');
  assert.match(app, /function clearUsageFailure[\s\S]*?EL\.usagescan\.textContent = '统计中';/, '用量重试开始后不得保留旧失败文案');
  assert.match(appCss, /\.urow \.utitle \{[^}]*white-space: normal[^}]*overflow-wrap: anywhere/, '用量会话标题换行且不裁字');
  assert.match(atlasCss, /header \.live\.bad \{[^}]*white-space: normal/, '地图失败原因与时间必须完整可见');
  assert.match(atlasCss, /#legend \{[^}]*flex-wrap: wrap[^}]*overflow: visible/s, '地图图例必须换行且不得裁字');
  assert.match(atlas, /head\.classList\.toggle\('read-failed', !ok\)/, '地图失败时收起被挤压的指标，不留隐藏文字');
  assert.match(page, /data\.json' \+ \(force \? '\?force=1' : ''\)/);
  assert.match(page, /已保留上一次成功数据/);
  assert.doesNotMatch(page, /dataAt \|\| D\.at \|\| Date\.now\(\)/, '服务端没给时间时不能拿浏览器时间顶替');
});

test('D1.3：状态与后台刷新缓存不跨 store root 命中', async () => {
  const { statusSnapshot } = await import('../src/status.mjs');
  const { createRefresh } = await import('../src/refresh.mjs');
  const a = projectContextFixture('d13-cache-a');
  const b = projectContextFixture('d13-cache-b', { sid: 'contextSess002' });
  const mgr = createRefresh();
  try {
    const home = path.join(a.base, 'empty-home');
    const env = {
      APPDATA: path.join(home, 'AppData'), QODER_CONFIG_DIR: path.join(home, 'qoder'),
      QODER_CN_CONFIG_DIR: path.join(home, 'qoder-cn'), CLAUDE_CONFIG_DIR: path.join(home, 'claude'),
      WORKBUDDY_CONFIG_DIR: path.join(home, 'workbuddy'), OPENCODE_CONFIG_DIR: path.join(home, 'opencode'),
      CODEX_HOME: path.join(home, 'codex'),
    };
    const statusA = statusSnapshot(a.root, { home, env, running: {}, library: { groups: [] }, now: Date.parse('2026-11-30T00:00:01.000Z') });
    const statusB = statusSnapshot(b.root, { home, env, running: {}, library: { groups: [] }, now: Date.parse('2026-11-30T00:00:02.000Z') });
    assert.equal(statusB.at, '2026-11-30T00:00:02.000Z', '第二次状态请求不能命中另一个 store');

    let projectsA = await mgr.getProjects(a.root);
    let projectsB = await mgr.getProjects(b.root);
    projectsA = await mgr.getProjects(a.root);
    projectsB = await mgr.getProjects(b.root);
    assert.ok(projectsA.payload.projects.some((p) => p.key === a.key), JSON.stringify(projectsA));
    assert.ok(projectsB.payload.projects.some((p) => p.key === b.key), JSON.stringify(projectsB));
    assert.ok(!projectsB.payload.projects.some((p) => p.key === a.key));

    const detailA = await mgr.getProjectDetail(a.root, a.key, { project: a.project });
    const detailB = await mgr.getProjectDetail(b.root, b.key, { project: b.project });
    assert.equal(detailA.payload.context?.project?.key, a.key);
    assert.equal(detailB.payload.context?.project?.key, b.key);

    for (let i = 0; i < 100 && mgr.runningJobs().length; i++) await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(mgr.runningJobs().length, 0, '前一轮后台任务必须先完成');
    let sessionsA = await mgr.getSessions(a.root);
    let sessionsB = await mgr.getSessions(b.root);
    for (let i = 0; i < 200 && mgr.runningJobs().length; i++) await new Promise((resolve) => setTimeout(resolve, 50));
    sessionsA = await mgr.getSessions(a.root);
    sessionsB = await mgr.getSessions(b.root);
    const idsA = sessionsA.payload.groups.flatMap((g) => g.sessions.map((s) => s.id));
    const idsB = sessionsB.payload.groups.flatMap((g) => g.sessions.map((s) => s.id));
    assert.ok(idsA.includes(a.sid));
    assert.ok(idsB.includes(b.sid), JSON.stringify(sessionsB));
    assert.ok(!idsB.includes(a.sid));

    const source = fs.readFileSync(new URL('../src/refresh.mjs', import.meta.url), 'utf8');
    assert.match(source, /cacheIdentity\(root, 'usage'\)/);
    assert.doesNotMatch(source, /cached\('(?:app|usage|projects)'/);
  } finally {
    mgr.stop();
    fs.rmSync(a.base, { recursive: true, force: true });
    fs.rmSync(b.base, { recursive: true, force: true });
  }
});

test('D1.3：项目上下文依赖按内容失效，覆盖任务、记忆、守卫、错题与成员账本', () => {
  const f = projectContextFixture('d13-context-dependencies');
  try {
    fs.rmSync(path.join(f.repo, '.git'), { recursive: true, force: true });
    execFileSync('git', ['init', '-q', f.repo]);
    execFileSync('git', ['-C', f.repo, 'config', 'user.email', 'fixture@example.invalid']);
    execFileSync('git', ['-C', f.repo, 'config', 'user.name', 'fixture']);
    execFileSync('git', ['-C', f.repo, 'add', '.']);
    execFileSync('git', ['-C', f.repo, 'commit', '-qm', 'fixture']);
    recordMistake(f.root, f.key, detectToolError(qoderError({ session: f.sid })));
    putGuards(f.root, f.key, [utf8Guard()]);
    fs.mkdirSync(path.dirname(userGuardsFile(f.root)), { recursive: true });
    fs.copyFileSync(guardsFile(f.root, f.key), userGuardsFile(f.root));
    fs.mkdirSync(userMemoryDir(f.root), { recursive: true });
    fs.writeFileSync(path.join(userMemoryDir(f.root), 'memories.json'), JSON.stringify({
      schema: MEMORIES_SCHEMA, scope: 'user', revision: 1, appliedOperations: [], history: [], entries: [],
    }));

    const context = buildProjectContext({ root: f.root, project: f.project });
    assert.ok(context.full, context.error?.message);
    assert.ok(context.dependencies.signature);
    writeProjectContextCache(f.root, f.key, context);
    assert.equal(readProjectContextCache(f.root, f.key).stale, false, JSON.stringify(validateProjectContext(context, { root: f.root })));

    const dependencies = [
      ['覆盖文档', path.join(f.repo, '.plan', 'PLAN.md')],
      ['任务状态内容', stateFile(f.root, f.key)],
      ['项目记忆', path.join(projectMemoryDir(f.root, f.key), 'memories.json')],
      ['用户记忆', path.join(userMemoryDir(f.root), 'memories.json')],
      ['项目守卫', guardsFile(f.root, f.key)],
      ['用户守卫', userGuardsFile(f.root)],
      ['项目错题', mistakesFile(f.root, f.key)],
      ['错题汇总', mistakesSummaryFile(f.root)],
      ['成员账本', path.join(f.root, f.sid, 'ledger.json')],
      ['成员 claims', path.join(f.root, f.sid, 'claims.json')],
      ['成员 summaries', path.join(f.root, f.sid, 'summaries.json')],
    ];
    for (const [label, file] of dependencies) {
      const before = fs.existsSync(file) ? fs.readFileSync(file) : null;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, before ? Buffer.concat([before, Buffer.from('\n')]) : Buffer.from('{}\n'));
      assert.equal(readProjectContextCache(f.root, f.key).stale, true, `${label} 变化必须失效`);
      if (before) fs.writeFileSync(file, before); else fs.rmSync(file, { force: true });
      assert.equal(readProjectContextCache(f.root, f.key).stale, false, `${label} 恢复后必须重新新鲜`);
    }

    const head = execFileSync('git', ['-C', f.repo, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    execFileSync('git', ['-C', f.repo, 'commit', '--allow-empty', '-qm', 'head-change']);
    assert.notEqual(execFileSync('git', ['-C', f.repo, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), head);
    assert.equal(readProjectContextCache(f.root, f.key).stale, true, 'Git HEAD 变化必须失效');
  } finally { fs.rmSync(f.base, { recursive: true, force: true }); }
});

test('D1.3：洞察签名覆盖实际内容与 stale 过滤结果，读表失败不伪装成空', () => {
  const s = synthStore({ asks: 8, cwd: 'D:/d13-insights', sid: 'd13insights00001' });
  const dir = writeStore(s.base, s.built);
  try {
    const view = readView(dir);
    const block = view.steps[0];
    const row = { hash: blockHash(block, view.nodes), lesson: '先跑测试再交付' };
    writeSummaries(dir, { blocks: { [String(block.i)]: row }, tasks: {} });
    const first = projectExperience(s.base, projectKey('D:/d13-insights'));
    assert.equal(first.total, 1);
    writeSummaries(dir, { blocks: { [String(block.i)]: { ...row, lesson: '先跑测试后交付' } }, tasks: {} });
    const changed = projectExperience(s.base, projectKey('D:/d13-insights'));
    assert.equal(changed.total, first.total);
    assert.notEqual(changed.sig, first.sig, '经验条数相同但正文变了必须改签名');
    writeSummaries(dir, { blocks: { [String(block.i)]: { ...row, hash: 'deadbeef' } }, tasks: {} });
    const stale = projectExperience(s.base, projectKey('D:/d13-insights'));
    assert.equal(stale.total, 0);
    assert.equal(stale.staleCount, 1);
    writeSummaries(dir, { blocks: { [String(block.i)]: { ...row, hash: 'badc0ffe' } }, tasks: {} });
    assert.notEqual(projectExperience(s.base, projectKey('D:/d13-insights')).sig, stale.sig, 'stale 结果内容也必须进签名');

    const ledgerFile = path.join(dir, 'ledger.json');
    const goodLedger = fs.readFileSync(ledgerFile);
    fs.writeFileSync(ledgerFile, '{坏账本');
    assert.throws(() => projectExperience(s.base, projectKey('D:/d13-insights')), /JSON|账本/i, '坏账本不能跳过后提交部分经验');
    fs.writeFileSync(ledgerFile, goodLedger);
    fs.writeFileSync(path.join(dir, 'phases.json'), '{坏阶段');
    assert.throws(() => projectExperience(s.base, projectKey('D:/d13-insights')), /读不了|阶段/i, '坏阶段表不能伪装成未划阶段');
    fs.rmSync(path.join(dir, 'phases.json'));
    fs.writeFileSync(path.join(dir, 'summaries.json'), '{坏综述');
    assert.throws(() => projectExperience(s.base, projectKey('D:/d13-insights')), /读不了|综述/i, '坏经验表不能跳过后提交部分经验');
    fs.rmSync(path.join(dir, 'summaries.json'));
    assert.equal(projectExperience(s.base, projectKey('D:/d13-insights')).total, 0, '真正缺表仍是正常空状态');
  } finally { fs.rmSync(s.base, { recursive: true, force: true }); }

  const f = projectContextFixture('d13-profile-signature');
  try {
    const file = path.join(projectMemoryDir(f.root, f.key), 'memories.json');
    const first = projectProfile(f.root, f.key);
    assert.equal(first.project.经验.length, 1);
    assert.equal(first.staleCount.project, 1);
    assert.ok(!first.project.经验.some((e) => e.id === 'M02'));
    const table = JSON.parse(fs.readFileSync(file, 'utf8'));
    table.entries.find((e) => e.id === 'M01').text = table.entries.find((e) => e.id === 'M01').text.replace('先跑测试再交付', '先跑测试后交付');
    fs.writeFileSync(file, JSON.stringify(table));
    const changed = projectProfile(f.root, f.key);
    assert.equal(changed.project.经验.length, first.project.经验.length);
    assert.notEqual(changed.sig, first.sig, '画像正文同数量变化必须改签名');
    const staleTable = JSON.parse(fs.readFileSync(file, 'utf8'));
    staleTable.entries.find((e) => e.id === 'M02').text = staleTable.entries.find((e) => e.id === 'M02').text.replace('不得进入正文', '不得进入画布');
    fs.writeFileSync(file, JSON.stringify(staleTable));
    assert.notEqual(projectProfile(f.root, f.key).sig, changed.sig, '被过滤正文变化也必须改签名');
    fs.writeFileSync(file, '{坏表');
    assert.throws(() => projectProfile(f.root, f.key), /读不了|schema|JSON/i);
  } finally { fs.rmSync(f.base, { recursive: true, force: true }); }
});

test('项目上下文：键、精确名字与 cwd 解析，重名返回候选', () => {
  const f = projectContextFixture('context-resolve', { docs: false });
  try {
    assert.equal(resolveProject(f.root, f.key).key, f.key);
    assert.equal(resolveProject(f.root, 'repo').key, f.key);
    assert.equal(resolveProject(f.root, '', { cwd: `${f.repo}/` }).key, f.key);
    assert.throws(() => resolveProject(f.root, 'rep'), /没有项目/);
    const other = `${f.base}/other/repo`;
    fs.mkdirSync(path.join(f.root, 'contextSess002'), { recursive: true });
    fs.writeFileSync(path.join(f.root, 'contextSess002', 'ledger.json'), JSON.stringify({
      sessionId: 'contextSess002', runner: 'qoder', cwd: other, builtAt: '2026-11-28T00:00:00.000Z', segments: [],
    }));
    assert.throws(() => resolveProject(f.root, 'repo'), (error) => {
      assert.equal(error.code, 'ambiguous-project');
      assert.equal(error.candidates.length, 2);
      return true;
    });
  } finally { fs.rmSync(f.base, { recursive: true, force: true }); }
});

test('项目上下文：双预算、来源闭合、模型basis与stale记忆守卫', () => {
  const f = projectContextFixture('context-full');
  try {
    const active = recordMistake(f.root, f.key, detectToolError(qoderError({ session: f.sid })));
    const resolved = recordMistake(f.root, f.key, detectToolError(qoderError({
      session: f.sid,
      tool_response: { kind: 'completed', exitCode: 1, stdout: '', stderr: 'SyntaxError: fixture' },
    })));
    setMistakeStatus(f.root, f.key, resolved.id, 'resolved', { by: 'test', fix: { type: 'fix', tool: 'Edit', command: '改用夹具修法' } });
    const pointer = buildProjectPointer(f.root, f.key, { cwd: f.repo, name: f.project.name });
    assert.ok(pointer.measurement.tokens <= POINTER_TOKEN_BUDGET);
    assert.ok(pointer.measurement.conservativeTokens <= POINTER_TOKEN_BUDGET);
    assert.match(pointer.pointer, new RegExp(f.key));
    const context = buildProjectContext({ root: f.root, project: f.project, now: '2026-11-28T00:00:00.000Z' });
    assert.equal(context.error, undefined);
    assert.equal(context.validation.ok, true, JSON.stringify(context.validation));
    assert.ok(context.validation.measurement.full.tokens <= FULL_TOKEN_BUDGET);
    assert.ok(context.validation.measurement.full.conservativeTokens <= FULL_TOKEN_BUDGET);
    assert.match(context.full, /basis=model/);
    assert.doesNotMatch(context.full, /失效经验：不得进入正文/);
    assert.equal(context.memory.staleCount, 1);
    assert.match(context.full, /UnicodeDecodeError/);
    assert.match(context.full, /改用夹具修法/);
    assert.equal(context.mistakes[0].id, 'X1');
    assert.equal(context.mistakes[1].id, 'X2');
    assert.match(context.mistakes[0].text, /UnicodeDecodeError/);
    assert.match(context.mistakes[1].text, /改用夹具修法/);
    assert.ok(active.id);
    assert.match(context.completedPlans[0].source.anchor, /^doc:\.plan\/PLAN\.md#/);
    assert.ok(context.sources.some((s) => s.id === context.completedPlans[0].source.id), '已完成计划也必须能在来源组解析');
    assert.ok(context.sources.some((s) => s.kind === 'doc' && s.anchor.includes('@')));
    assert.ok(context.sources.some((s) => s.kind === 'memory'));
    assert.equal(validateProjectContext(context, { root: f.root }).ok, true);
    const invalid = { ...context, validation: { ...context.validation, ok: false, checks: {} } };
    const invalidPage = projectPageHtml(projectView(readState(f.root, f.key).state), { key: f.key, context: invalid });
    assert.match(invalidPage, /未提供失败项/, '无失败明细时不能显示空原因');
    const cliJson = JSON.parse(execFileSync(process.execPath, ['src/cli.mjs', 'context', '--project', f.key, '--store', f.root, '--json'], { cwd: tools, encoding: 'utf8' }));
    // CLI 不带 now 时按真实时钟生成（扫描行会写当天日期），拿同口径的库内结果对比，
    // 不能拿上面 now=2026-11-28 的确定性结果去比——那会让这条用例随日期腐坏。
    const live = buildProjectContext({ root: f.root, project: f.project });
    assert.equal(cliJson.pointer, live.pointer);
    assert.equal(cliJson.full, live.full);
    assert.deepEqual(cliJson.validation.checks, live.validation.checks);
    const cliText = execFileSync(process.execPath, ['src/cli.mjs', 'context', '--project', f.key, '--store', f.root], { cwd: tools, encoding: 'utf8' });
    assert.equal(cliText, live.full);
    const cliPointer = execFileSync(process.execPath, ['src/cli.mjs', 'context', '--project', f.key, '--store', f.root, '--mode', 'pointer'], { cwd: tools, encoding: 'utf8' });
    assert.equal(cliPointer, `${live.pointer}\n`);
    fs.appendFileSync(path.join(f.repo, 'tool', 'MECHANISM.md'), '\n新章节。\n');
    const stale = validateProjectContext(context, { root: f.root });
    assert.equal(stale.ok, false);
    assert.ok(stale.stale.some((s) => s.anchor.startsWith('doc:tool/MECHANISM.md#')));
  } finally { fs.rmSync(f.base, { recursive: true, force: true }); }
});

test('D1.5：模型/事实来源与有效/失效正交，无证据不进入正文、注入或导出', async () => {
  const f = projectContextFixture('d15-memory-envelope');
  try {
    const file = path.join(projectMemoryDir(f.root, f.key), 'memories.json');
    const table = JSON.parse(fs.readFileSync(file, 'utf8'));
    table.entries.push(
      { id: 'M03', class: '规则', text: '无证据规则：不得注入。', basis: 'factual', evidence: [] },
      { id: 'M04', class: '规则', text: '未核验事实：不得注入。', basis: 'factual', validity: 'unverified', evidence: [{ sid: f.sid, rid: 'R01' }] },
      { id: 'M05', class: '规则', text: '过期模型：不得注入。', basis: 'model', validity: 'stale', evidence: [{ sid: f.sid, rid: 'R01' }] },
    );
    fs.writeFileSync(file, JSON.stringify(table));
    const context = buildProjectContext({ root: f.root, project: f.project });
    assert.equal(context.memory.staleCount, 4);
    assert.equal(context.memory.excluded.find((e) => e.id === 'M03').validity, 'unverified');
    assert.equal(context.memory.excluded.find((e) => e.id === 'M04').basis, 'factual');
    assert.equal(context.memory.excluded.find((e) => e.id === 'M05').validity, 'stale');
    assert.doesNotMatch(context.full, /无证据规则|未核验事实|过期模型|失效经验/);
    const profile = projectProfile(f.root, f.key);
    assert.equal(profile.project['规则'].length, 0);
    assert.equal(profile.excluded.project.length, 4);
    const cli = JSON.parse(execFileSync(process.execPath, ['src/cli.mjs', 'context', '--project', f.key, '--store', f.root, '--json'], { cwd: tools, encoding: 'utf8' }));
    assert.deepEqual(cli.memory, context.memory);
    assert.deepEqual(cli.plan.scopeCounts, context.plan.scopeCounts);
    const { collabBrief } = await import('../src/memories.mjs');
    const brief = collabBrief(f.root, f.key, { context: '规则' });
    assert.ok(!brief.some((e) => /不得注入/.test(e.text)));
    writeProjectExports(f.root, f.project);
    const exported = fs.readFileSync(exportPaths(f.root, f.project).progress, 'utf8');
    assert.doesNotMatch(exported, /无证据规则|未核验事实|过期模型/);
    const page = projectPageHtml(projectView(readState(f.root, f.key).state), { key: f.key, context, insights: { experience: projectExperience(f.root, f.key), profile } });
    const pageData = JSON.parse(page.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(pageData.view.insights.profile.excluded.project.length, 4);
    assert.match(page, /失效或无证据/);
  } finally { fs.rmSync(f.base, { recursive: true, force: true }); }
});

test('D1.5：协作注入只读取证据引用账本，无关坏账本不影响有效画像', async () => {
  const base = fixture('d15-collab-targeted-evidence');
  const root = path.join(base, 'store');
  const key = 'p-d15-collab';
  const sid = 'd15collab00001';
  const memberDir = path.join(root, sid);
  const projectDir = path.join(projectMemoryDir(root, key));
  fs.mkdirSync(memberDir, { recursive: true });
  fs.mkdirSync(projectDir, { recursive: true });
  fs.mkdirSync(userMemoryDir(root), { recursive: true });
  fs.writeFileSync(path.join(memberDir, 'ledger.json'), JSON.stringify({ sessionId: sid, segments: [{ id: 'S01', contentHash: 'abcdef123456' }] }));
  fs.writeFileSync(path.join(memberDir, 'claims.json'), JSON.stringify({ S01: { basis: 'verified', text: '先做导出' } }));
  const evidence = [{ project: key, sid, seg: 'S01', hash: 'abcdef123456', kind: 'claim', quote: '先做导出' }];
  fs.writeFileSync(path.join(projectDir, 'memories.json'), JSON.stringify({ schema: MEMORIES_SCHEMA, scope: 'project', project: key, revision: 1,
    entries: [{ id: 'M01', class: '规则', text: '只读有效项目规则。', evidence }, { id: 'M02', class: '规则', text: '锚点失效规则。', evidence: [{ ...evidence[0], hash: '000000000000' }] }, { id: 'M03', class: '规则', text: '越界证据规则。', evidence: [{ ...evidence[0], sid: '../outside' }] }] }));
  fs.writeFileSync(path.join(userMemoryDir(root), 'memories.json'), JSON.stringify({ schema: MEMORIES_SCHEMA, scope: 'user', revision: 1,
    entries: [{ id: 'U01', class: '画像', dimension: '验收', text: '只读有效用户画像。', evidence }] }));
  const brokenDir = path.join(root, 'unrelated-broken-ledger');
  fs.mkdirSync(brokenDir, { recursive: true });
  fs.writeFileSync(path.join(brokenDir, 'ledger.json'), '{broken');
  const { collabBrief } = await import('../src/memories.mjs');
  const rows = collabBrief(root, key, { scenes: ['build'] });
  assert.ok(rows.some((e) => e.text === '只读有效项目规则。'));
  assert.ok(rows.some((e) => e.text === '只读有效用户画像。'));
  assert.ok(!rows.some((e) => e.text === '锚点失效规则。'));
  assert.ok(!rows.some((e) => e.text === '越界证据规则。'));
});

test('项目上下文 D1.2：真实当前标题、最新 progress 与唯一下一步同源', () => {
  const f = projectContextFixture('context-d12-current');
  try {
    fs.writeFileSync(path.join(f.repo, '.plan', 'PLAN.md'), '# PLAN\n\n## 当前：D1.2 当前计划与 coverage\n统一读模型。\n\n## 下一步\n- 执行 D1.2 契约夹具。\n');
    fs.writeFileSync(path.join(f.repo, '.plan', 'progress.md'), '# progress\n\n## 2026-11-27\n- 仍在 D1.1。\n\n## 2026-11-29\n- D1.2 已开始。\n');
    f.state.milestones[0].short = '当前计划';
    f.state.tasks = [
      { id: 'PT001', milestoneId: 'PM001', title: '冻结契约', short: '冻结契约', status: 'active', scopeBasis: { kind: 'approved-plan' }, dependsOn: [], acceptance: [], nextAction: '落地 D1.2 读模型' },
      { id: 'PT002', milestoneId: 'PM001', title: '后置任务', short: '后置任务', status: 'planned', scopeBasis: { kind: 'approved-plan' }, dependsOn: ['PT001'], acceptance: [], nextAction: '等 PT001 完成后再做' },
      { id: 'PT003', milestoneId: 'PM001', title: '范围外建议', short: '范围外建议', status: 'active', scopeBasis: { kind: 'model-suggestion' }, dependsOn: [], acceptance: [], nextAction: '不得抢下一步' },
    ];
    writeState(f.root, f.key, f.state);
    const context = buildProjectContext({ root: f.root, project: f.project });
    assert.equal(context.plan.current.status, 'ready');
    assert.equal(context.plan.current.text, 'D1.2 当前计划与 coverage');
    assert.match(context.plan.plannedNext.text, /D1\.2 契约夹具/);
    assert.equal(context.plan.progress.date, '2026-11-29');
    assert.match(context.plan.progress.text, /D1\.2 已开始/);
    assert.doesNotMatch(context.plan.progress.text, /D1\.1/);
    assert.equal(context.plan.next.status, 'ready');
    assert.equal(context.plan.next.taskId, 'PT001');
    assert.equal(context.plan.next.selectedCount, 1);
    assert.match(context.plan.next.text, /落地 D1\.2 读模型/);
    assert.equal(context.plan.outOfScope.length, 1);
    assert.equal(context.plan.outOfScope[0].id, 'PT003');
    assert.equal(context.plan.status, 'ready');
    assert.equal(context.coverage.find((row) => row.id === 'where').status, 'ready');
    assert.equal(context.coverage.find((row) => row.id === 'next').status, 'ready');
    assert.deepEqual(COVERAGE_STATES, ['ready', 'partial', 'missing', 'conflicting', 'stale', 'unknown']);
    assert.ok(context.coverage.every((row) => COVERAGE_STATES.includes(row.status)));
    assert.ok(context.coverage.every((row) => row.status !== 'covered'));
    const cli = JSON.parse(execFileSync(process.execPath, ['src/cli.mjs', 'context', '--project', f.key, '--store', f.root, '--json'], { cwd: tools, encoding: 'utf8' }));
    assert.deepEqual(cli.plan, context.plan);
    assert.deepEqual(cli.coverage, context.coverage);

    writeProjectContextCache(f.root, f.key, context);
    fs.appendFileSync(path.join(f.repo, '.plan', 'PLAN.md'), '\n计划已变化。\n');
    const cache = readProjectContextCache(f.root, f.key);
    assert.equal(cache.stale, true);
    const page = projectPageHtml(projectView(readState(f.root, f.key).state), { key: f.key, context: cache.context, contextCache: cache });
    const pageData = JSON.parse(page.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(pageData.contextCache.stale, true, 'stale 夹具必须传到页面');
    assert.match(page, /contextCache && contextCache\.stale\) return 'stale'/, '页面覆盖状态必须显式降为 stale');
  } finally { fs.rmSync(f.base, { recursive: true, force: true }); }
});

test('项目上下文 D1.2：缺 PLAN 与缺动作是显式缺口，不借 remaining 冒充', () => {
  const f = projectContextFixture('context-d12-missing', { docs: false });
  try {
    const context = buildProjectContext({ root: f.root, project: f.project });
    assert.equal(context.plan.status, 'missing');
    assert.equal(context.plan.current.status, 'missing');
    assert.equal(context.plan.plannedNext.status, 'missing');
    assert.equal(context.plan.next.taskId, 'PT001');
    assert.equal(context.plan.next.field, 'nextAction');
    assert.equal(context.plan.next.valueState, 'missing');
    assert.equal(context.plan.next.status, 'missing');
    assert.doesNotMatch(context.plan.next.text, /补定向测试/);
    assert.equal(context.coverage.find((row) => row.id === 'where').status, 'missing');
    assert.equal(context.coverage.find((row) => row.id === 'next').status, 'missing');
    assert.match(context.full, /当前计划缺失/);
    assert.match(context.full, /下一步缺失/);
  } finally { fs.rmSync(f.base, { recursive: true, force: true }); }
});

test('项目上下文 D1.2：阶段冲突不自动选边，planned 仅依赖完成时入选', () => {
  const f = projectContextFixture('context-d12-conflict');
  try {
    fs.writeFileSync(path.join(f.repo, '.plan', 'PLAN.md'), '# PLAN\n\n## 当前：D1.2 当前计划\n统一读模型。\n\n## 下一步\n- 完成 D1.2。\n');
    fs.writeFileSync(path.join(f.repo, '.plan', 'progress.md'), '# progress\n\n## 2026-11-29\n- 已进入 D1.3。\n');
    let context = buildProjectContext({ root: f.root, project: f.project });
    assert.equal(context.plan.status, 'conflicting');
    assert.equal(context.plan.conflicts.length, 1);
    assert.match(context.plan.conflicts[0].message, /阶段不一致/);
    assert.equal(context.coverage.find((row) => row.id === 'where').status, 'conflicting');

    f.state.milestones[0].short = '依赖选择';
    f.state.tasks = [
      { id: 'PT001', milestoneId: 'PM001', title: '地基', short: '地基', status: 'done', scopeBasis: { kind: 'approved-plan' }, dependsOn: [], acceptance: [{ id: 'A1', condition: '测试通过', kind: 'test', result: 'pass', evidence: [{ ref: 'fixture' }] }], result: '地基已完成' },
      { id: 'PT002', milestoneId: 'PM001', title: '可执行', short: '可执行', status: 'planned', scopeBasis: { kind: 'approved-plan' }, dependsOn: ['PT001'], acceptance: [], nextAction: '接入 D1.2 CLI' },
      { id: 'PT003', milestoneId: 'PM001', title: '后置', short: '后置', status: 'planned', scopeBasis: { kind: 'approved-plan' }, dependsOn: ['PT002'], acceptance: [], nextAction: '不得越过 PT002' },
    ];
    writeState(f.root, f.key, f.state);
    context = buildProjectContext({ root: f.root, project: f.project });
    assert.equal(context.plan.next.status, 'ready');
    assert.equal(context.plan.next.taskId, 'PT002');
    assert.equal(context.plan.next.selectedCount, 1);

    f.state.tasks.push({ id: 'PT004', milestoneId: 'PM001', title: '受阻', short: '受阻', status: 'blocked', scopeBasis: { kind: 'approved-plan' }, dependsOn: [], acceptance: [], blocker: null, nextAction: '不得用下一步顶替阻塞' });
    writeState(f.root, f.key, f.state);
    context = buildProjectContext({ root: f.root, project: f.project });
    assert.equal(context.plan.next.taskId, 'PT004');
    assert.equal(context.plan.next.field, 'blocker');
    assert.equal(context.plan.next.valueState, 'unknown');
    assert.equal(context.plan.next.status, 'unknown');
    assert.doesNotMatch(context.plan.next.text, /不得用下一步顶替阻塞/);

    fs.writeFileSync(path.join(f.repo, '.plan', 'PLAN.md'), '# PLAN\n\n## 当前：D1.2\n甲。\n\n## 当前阶段：D1.3\n乙。\n\n## 下一步\n- 先裁决。\n');
    context = buildProjectContext({ root: f.root, project: f.project });
    assert.equal(context.plan.current.status, 'conflicting');
    assert.ok(context.plan.conflicts.some((conflict) => conflict.kind === 'multiple-current'));
    assert.equal(context.plan.status, 'conflicting');
  } finally { fs.rmSync(f.base, { recursive: true, force: true }); }
});

test('项目上下文：无文档明确缺口，超预算拒绝伪完整包', () => {
  const empty = projectContextFixture('context-empty', { docs: false });
  try {
    const context = buildProjectContext({ root: empty.root, project: empty.project });
    assert.equal(context.validation.ok, true, JSON.stringify(context.validation));
    assert.match(context.full, /项目说明缺失/);
    assert.match(context.full, /架构说明缺失/);
    assert.ok(context.coverage.some((c) => c.status === 'partial'));
  } finally { fs.rmSync(empty.base, { recursive: true, force: true }); }

  const huge = projectContextFixture('context-budget');
  try {
    fs.writeFileSync(path.join(huge.repo, '.plan', 'progress.md'), `# progress\n\n## 2026-11-28\n- ${'长'.repeat(900)}\n`);
    const context = buildProjectContext({ root: huge.root, project: huge.project });
    assert.equal(context.full, null);
    assert.equal(context.error.code, 'context-budget');
    assert.equal(context.validation.checks.fullBudget, false);
    assert.throws(() => buildProjectPointer(huge.root, huge.key, { cwd: huge.repo, name: '项'.repeat(100) }), { code: 'context-budget' });
  } finally { fs.rmSync(huge.base, { recursive: true, force: true }); }
});

test('项目上下文：估算口径稳定，生成器不含本机仓库硬编码', () => {
  assert.equal(estimateContextTokens('中文ab'), 3);
  assert.equal(estimateConservativeContextTokens('中文ab'), 4);
  const source = fs.readFileSync(fileURLToPath(new URL('../src/project-context.mjs', import.meta.url)), 'utf8');
  assert.doesNotMatch(source, /conversation-graph-research|Administrator/);
});

test('项目上下文：自动注入只替换为短 pointer，worker 缓存按项目失效', async () => {
  const f = projectContextFixture('context-injection-cache');
  const { createRefresh } = await import('../src/refresh.mjs');
  const mgr = createRefresh();
  try {
    const line = projectBriefLine(f.root, f.repo);
    assert.ok(line, '有项目状态就要给 pointer');
    assert.match(line, new RegExp(f.key));
    assert.match(line, /convledger context --project/);
    assert.doesNotMatch(line, /项目任务|欠项/);
    assert.ok(tok(line) <= POINTER_TOKEN_BUDGET, `pointer 实际注入 ${tok(line)} tok`);

    const detail = await mgr.getProjectDetail(f.root, f.key, { project: f.project });
    assert.ok(detail.payload.context?.full, detail.payload.context?.error?.message || 'worker 没生成完整上下文');
    assert.equal(detail.payload.context.project.key, f.key);
    const cache = readProjectContextCache(f.root, f.key);
    assert.ok(cache?.context?.full, '完整包没有按项目落盘');
    assert.equal(cache.context.tasks, undefined, '上下文缓存不携带任务全表');
    assert.equal(cache.context.events, undefined, '上下文缓存不携带事件全表');
    assert.equal(cache.stale, false);
    assert.equal(cache.valid, true);

    const mechanism = path.join(f.repo, 'tool', 'MECHANISM.md');
    fs.appendFileSync(mechanism, '\n来源已变化。\n');
    assert.equal(readProjectContextCache(f.root, f.key).stale, true, '文档源变化后旧缓存必须标失效');

    writeProjectContextCache(f.root, f.key, buildProjectContext({ root: f.root, project: f.project }));
    assert.equal(readProjectContextCache(f.root, f.key).stale, false);
    const state = readState(f.root, f.key).state;
    state.revision++;
    writeState(f.root, f.key, state);
    assert.equal(readProjectContextCache(f.root, f.key).stale, true, '任务 revision 变化后旧缓存必须标失效');

    const mapSrc = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
    const workerSrc = fs.readFileSync(new URL('../src/refresh-worker.mjs', import.meta.url), 'utf8');
    assert.doesNotMatch(mapSrc, /buildProjectContext\(/, '主线程不许内联生成完整项目包');
    assert.match(workerSrc, /buildProjectContext\(/, '完整项目包必须由 worker 生成');
    assert.doesNotMatch(mapSrc, /projectContextSignature\(|readProjectContextCache\(/, '项目轮询不得在主线程做内容哈希、git 或缓存校验');
    assert.match(workerSrc, /readProjectContextCache\(/, '缓存校验与元数据由 worker 返回');
  } finally {
    mgr.stop();
    fs.rmSync(f.base, { recursive: true, force: true });
  }
});

test('MCP：握手、工具面 ≤12、错误走 isError、未知方法有码', async () => {
  // 宿主注册的就是这个入口：直接 `node src/mcp.mjs` 必须自己起服务，
  // 只导出不启动会在宿主里表现为 connect_failed。
  const bin = fileURLToPath(new URL('../src/mcp.mjs', import.meta.url));
  const repo = path.resolve(tools, '..');
  const project = projectsOf(`${tools}/out/store`, { withSteps: false }).projects.find((p) => normCwd(p.root) === normCwd(repo));
  assert.ok(project, '校准项目应在默认 store 中');
  const payload = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'ledger_find', arguments: {} } },
    { jsonrpc: '2.0', id: 4, method: 'nope' },
    { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'ledger_steps', arguments: { cwd: 'Z:/nope' } } },
    { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'ledger_guard', arguments: { action: 'list', cwd: repo } } },
    { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'ledger_context', arguments: { project: project.key, cwd: repo } } },
    { jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'ledger_context', arguments: { project: project.key, cwd: repo, mode: 'pointer' } } },
    { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'ledger_sync', arguments: { action: 'progress', project: project.key, cwd: repo } } },
  ].map((m) => JSON.stringify(m)).join('\n') + '\n';
  const out = await new Promise((res, rej) => {
    const c = spawn(process.execPath, [bin, 'mcp'], { stdio: ['pipe', 'pipe', 'pipe'] });
    let b = '', e = '';
    c.stdout.setEncoding('utf8');
    c.stderr.setEncoding('utf8');
    c.stdout.on('data', (d) => { b += d; });
    c.stderr.on('data', (d) => { e += d; });
    c.on('error', rej);
    c.on('close', (code) => (code === 0 ? res(b) : rej(new Error(`mcp exit ${code}: ${e}`))));
    c.stdin.write(payload);
    c.stdin.end();
  });
  const rows = out.trim().split('\n').map((l) => JSON.parse(l));
  const by = new Map(rows.map((r) => [r.id, r]));
  assert.equal(by.get(1).result.serverInfo.name, 'convledger');
  const toolList = by.get(2).result.tools;
  assert.equal(toolList.length, 12, '工具面固定 12 个（读 7 + 写 4 + 错题守卫 1）');
  assert.ok(toolList.some((t) => t.name === 'ledger_guard'), '缺 ledger_guard 自报/回执入口');
  assert.ok(toolList.some((t) => t.name === 'ledger_context'), '缺 ledger_context 按需项目包入口');
  for (const t of toolList) {
    assert.ok(t.name.startsWith('ledger_'), `${t.name} 要有 ledger_ 前缀`);
    assert.ok(t.description.length <= 60, `${t.name} 的描述超过 60 字`);
  }
  assert.equal(by.get(3).result.isError, true, '缺 query 要走 isError，不是协议错误');
  assert.equal(by.get(4).error.code, -32601);
  assert.equal(by.get(5).result.isError, true, '坏 cwd 要在工具层报错，不能落到协议层');
  assert.notEqual(by.get(6).result.isError, true, 'ledger_guard list 不该报错');
  assert.notEqual(by.get(7).result.isError, true, by.get(7).result.content?.[0]?.text);
  assert.match(by.get(7).result.content[0].text, /^# 项目上下文/);
  const cliContext = JSON.parse(execFileSync(process.execPath, ['src/cli.mjs', 'context', '--project', project.key, '--json'], { cwd: tools, encoding: 'utf8', maxBuffer: BIG_BUF }));
  assert.deepEqual(by.get(7).result.structuredContent.plan, cliContext.plan, 'MCP 当前计划必须与 CLI JSON 同源');
  assert.deepEqual(by.get(7).result.structuredContent.coverage, cliContext.coverage, 'MCP coverage 必须与 CLI JSON 同源');
  assert.deepEqual(by.get(7).result.structuredContent.memory, cliContext.memory, 'MCP 记忆信封与有效集必须与 CLI JSON 同源');
  assert.deepEqual(by.get(7).result.structuredContent.scopeCounts, cliContext.scopeCounts, 'MCP 范围计数必须与 CLI JSON 同源');
  assert.notEqual(by.get(8).result.isError, true, by.get(8).result.content?.[0]?.text);
  assert.match(by.get(8).result.content[0].text, new RegExp(`convledger context --project ${project.key}`));
  const cliProgress = JSON.parse(execFileSync(process.execPath, ['src/cli.mjs', 'progress', '--project', project.key, '--json'], { cwd: tools, encoding: 'utf8', maxBuffer: BIG_BUF }));
  assert.notEqual(by.get(9).result.isError, true, by.get(9).result.content?.[0]?.text);
  assert.deepEqual(by.get(9).result.structuredContent, cliProgress, 'MCP 结构化结果必须与 CLI JSON 同源，不能靠截断文本传递');
  if (by.get(9).result.content[0].text.length > 4000) assert.match(by.get(9).result.content[0].text, /structuredContent 保留完整 JSON/);
});

test('MCP：--check 列出工具，宿主注册只动 mcpServers.convledger', () => {
  const bin = fileURLToPath(new URL('../bin/convledger.mjs', import.meta.url));
  const inst = fileURLToPath(new URL('../hooks/install.mjs', import.meta.url));
  const check = JSON.parse(execFileSync(process.execPath, [bin, 'mcp', '--check', '--json'], { encoding: 'utf8' }));
  assert.equal(check.tools.length, 12);
  assert.equal(check.schema, 'convledger-mcp/1');

  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-mcp-inst-'));
  const qdir = path.join(base, '.qoder');
  fs.mkdirSync(qdir);
  const qfile = path.join(qdir, 'settings.json');
  fs.writeFileSync(qfile, JSON.stringify({ theme: 'dark', mcpServers: { other: { command: 'x' } } }));
  const env = { ...process.env, QODER_CONFIG_DIR: qdir };
  execFileSync(process.execPath, [inst, '--client', 'qoder', '--mcp'], { env, encoding: 'utf8' });
  let s = JSON.parse(fs.readFileSync(qfile, 'utf8'));
  assert.ok(s.mcpServers.convledger, 'Qoder 要注册 convledger');
  assert.equal(s.mcpServers.other.command, 'x', '别人的 MCP 服务不许动');
  assert.equal(s.theme, 'dark', '其它顶层键不许动');
  execFileSync(process.execPath, [inst, '--client', 'qoder', '--no-mcp'], { env, encoding: 'utf8' });
  s = JSON.parse(fs.readFileSync(qfile, 'utf8'));
  assert.equal(s.mcpServers.convledger, undefined, '--no-mcp 要摘干净');
  assert.ok(s.mcpServers.other, '别人的服务还在');

  const cdir = path.join(base, '.claude');
  fs.mkdirSync(cdir);
  fs.writeFileSync(path.join(cdir, 'settings.json'), '{}');
  const cfile = path.join(cdir, '.claude.json');
  fs.writeFileSync(cfile, JSON.stringify({ mcpServers: { other: { command: 'y' } } }));
  const cenv = { ...process.env, CLAUDE_CONFIG_DIR: cdir };
  execFileSync(process.execPath, [inst, '--client', 'claude-code', '--mcp'], { env: cenv, encoding: 'utf8' });
  const c = JSON.parse(fs.readFileSync(cfile, 'utf8'));
  assert.equal(c.mcpServers.convledger.type, 'stdio', 'Claude Code 的 MCP 条目要带 type=stdio');
  assert.equal(c.mcpServers.other.command, 'y');

  // WorkBuddy：独立 mcp.json，形状同 mcpServers
  const wdir = path.join(base, '.workbuddy');
  fs.mkdirSync(wdir);
  const wfile = path.join(wdir, 'mcp.json');
  fs.writeFileSync(wfile, JSON.stringify({ mcpServers: { other: { command: 'z' } } }));
  const wenv = { ...process.env, WORKBUDDY_CONFIG_DIR: wdir };
  execFileSync(process.execPath, [inst, '--client', 'workbuddy', '--mcp', '--mcp-only'], { env: wenv, encoding: 'utf8' });
  let w = JSON.parse(fs.readFileSync(wfile, 'utf8'));
  assert.equal(w.mcpServers.convledger.command, 'node');
  assert.equal(w.mcpServers.other.command, 'z');
  execFileSync(process.execPath, [inst, '--client', 'workbuddy', '--no-mcp', '--mcp-only'], { env: wenv, encoding: 'utf8' });
  w = JSON.parse(fs.readFileSync(wfile, 'utf8'));
  assert.equal(w.mcpServers.convledger, undefined);
  assert.ok(w.mcpServers.other);

  // OpenCode：jsonc 文本插入/删除，注释与其它键原样
  const odir = path.join(base, 'opencode');
  fs.mkdirSync(odir);
  const ofile = path.join(odir, 'opencode.jsonc');
  fs.writeFileSync(ofile, '{\n  // keep\n  "mcp": {\n    "other": { "type": "local", "command": ["x"] }\n  },\n  "theme": "dark"\n}\n');
  const oenv = { ...process.env, OPENCODE_CONFIG_DIR: odir };
  execFileSync(process.execPath, [inst, '--client', 'opencode', '--mcp', '--mcp-only'], { env: oenv, encoding: 'utf8' });
  let o = fs.readFileSync(ofile, 'utf8');
  assert.match(o, /"convledger"\s*:/);
  assert.match(o, /"other"\s*:/);
  assert.match(o, /\/\/ keep/, 'MCP 写入不许吃掉注释');
  assert.match(o, /"theme": "dark"/);
  execFileSync(process.execPath, [inst, '--client', 'opencode', '--no-mcp', '--mcp-only'], { env: oenv, encoding: 'utf8' });
  o = fs.readFileSync(ofile, 'utf8');
  assert.doesNotMatch(o, /"convledger"\s*:/);
  assert.match(o, /"other"\s*:/);
  assert.match(o, /\/\/ keep/);

  // Codex：config.toml 追加/摘掉带标记的表
  const xdir = path.join(base, 'codex');
  fs.mkdirSync(xdir);
  const xfile = path.join(xdir, 'config.toml');
  fs.writeFileSync(xfile, "[projects.'D:\\\\demo']\ntrust_level = \"trusted\"\n");
  const xenv = { ...process.env, CODEX_HOME: xdir };
  execFileSync(process.execPath, [inst, '--client', 'codex', '--mcp', '--mcp-only'], { env: xenv, encoding: 'utf8' });
  let x = fs.readFileSync(xfile, 'utf8');
  assert.match(x, /\[mcp_servers\.convledger\]/);
  assert.match(x, /trust_level = "trusted"/);
  execFileSync(process.execPath, [inst, '--client', 'codex', '--no-mcp', '--mcp-only'], { env: xenv, encoding: 'utf8' });
  x = fs.readFileSync(xfile, 'utf8');
  assert.doesNotMatch(x, /\[mcp_servers\.convledger\]/);
  assert.match(x, /trust_level = "trusted"/);

  // Trae CN：用户级 User/mcp.json，根 mcpServers
  const tdir = path.join(base, 'appdata');
  fs.mkdirSync(path.join(tdir, 'Trae CN', 'User'), { recursive: true });
  const tenv = { ...process.env, APPDATA: tdir };
  const tfile = path.join(tdir, 'Trae CN', 'User', 'mcp.json');
  execFileSync(process.execPath, [inst, '--client', 'trae-cn', '--mcp'], { env: tenv, encoding: 'utf8' });
  assert.equal(JSON.parse(fs.readFileSync(tfile, 'utf8')).mcpServers.convledger.command, 'node');
  execFileSync(process.execPath, [inst, '--client', 'trae-cn', '--no-mcp'], { env: tenv, encoding: 'utf8' });
  assert.equal(JSON.parse(fs.readFileSync(tfile, 'utf8')).mcpServers?.convledger, undefined);

  // CodeBuddy：用户级 ~/.codebuddy.json（Claude Code 兼容）
  const bdir = path.join(base, 'codebuddy-home');
  fs.mkdirSync(bdir);
  const benv = { ...process.env, CODEBUDDY_HOME: bdir };
  const bfile = path.join(bdir, '.codebuddy.json');
  execFileSync(process.execPath, [inst, '--client', 'codebuddy', '--mcp'], { env: benv, encoding: 'utf8' });
  assert.equal(JSON.parse(fs.readFileSync(bfile, 'utf8')).mcpServers.convledger.command, 'node');
  execFileSync(process.execPath, [inst, '--client', 'codebuddy', '--no-mcp'], { env: benv, encoding: 'utf8' });
  assert.equal(JSON.parse(fs.readFileSync(bfile, 'utf8')).mcpServers?.convledger, undefined);

  // Skill：Trae / CodeBuddy 的 skills 落点也能装/卸（未适配家不等于不能装 Skill）
  const sdir = path.join(base, 'skill-tests');
  const traeDir = path.join(sdir, 'trae');
  const cbHome = path.join(sdir, 'cb');
  fs.mkdirSync(traeDir, { recursive: true });
  fs.mkdirSync(cbHome, { recursive: true });
  const senv = { ...process.env, TRAE_CONFIG_DIR: traeDir, CODEBUDDY_HOME: cbHome };
  const ski = fileURLToPath(new URL('../skill/install.mjs', import.meta.url));
  execFileSync(process.execPath, [ski, '--client', 'trae-cn'], { env: senv, encoding: 'utf8' });
  execFileSync(process.execPath, [ski, '--client', 'codebuddy'], { env: senv, encoding: 'utf8' });
  const traeSkill = path.join(traeDir, 'skills', 'convledger', 'SKILL.md');
  const cbSkill = path.join(cbHome, '.codebuddy', 'skills', 'convledger', 'SKILL.md');
  assert.ok(fs.existsSync(traeSkill), 'Trae 的 skill 要装到 ~/.trae-cn/skills');
  assert.ok(fs.existsSync(cbSkill), 'CodeBuddy 的 skill 要装到 ~/.codebuddy/skills');
  execFileSync(process.execPath, [ski, '--client', 'trae-cn', '--remove'], { env: senv, encoding: 'utf8' });
  execFileSync(process.execPath, [ski, '--client', 'codebuddy', '--remove'], { env: senv, encoding: 'utf8' });
  assert.ok(!fs.existsSync(traeSkill) && !fs.existsSync(cbSkill), 'Skill 也要能摘干净');
});

test('LLM 后端：只给一个 key 就能接——脱敏、挑模型、认路径、key 不进库', () => {
  // key 出现在任何回执里都必须是脱敏的
  assert.equal(maskKey('sk-abcdefghijklmnop'), 'sk-…mnop');
  assert.equal(maskKey('short'), 'sh…');
  assert.equal(maskKey(''), '（未设置）');
  // 补账不需要旗舰：优先便宜快的
  assert.equal(pickModel(['pro-max', 'flash-lite', 'mini-1']), 'flash-lite');
  assert.equal(pickModel(['gpt-4o', 'mini']), 'mini');
  assert.equal(pickModel(['only-one']), 'only-one');
  assert.equal(pickModel([]), null);
  // OmniRoute：名字里带 flash 不代表可用（dva 要 Devin 沙箱、zc 要 zcode）；
  // 优先它自己的 auto 路由，其次任何 auto/*，别被目录里的桥接模型骗走。
  assert.equal(isOmniRoute({ provider: 'omni-route' }), true);
  assert.equal(isOmniRoute({ baseURL: 'http://127.0.0.1:20128/v1' }), true);
  assert.equal(isOmniRoute({ baseURL: 'https://api.deepseek.com/v1' }), false);
  assert.equal(pickModel(['dva/glm-5-3-flash-max', 'auto/best-chat', 'auto'], { provider: 'omni-route' }), 'auto');
  assert.equal(pickModel(['dva/glm-5-3-flash-max', 'auto/best-chat'], { baseURL: 'http://127.0.0.1:20128/v1' }), 'auto/best-chat');
  assert.equal(timeoutFor({ provider: 'omni-route' }, 'test'), 120000);
  // 后台专用：Pro/Ultra/Max/K3 这类旗舰一律不用于补账/画像，优先 Flash/Free/免费组。
  // 用合成数据测判据，不写死具体模型白名单——新出的 Flash 自动便宜、新出的 Pro 自动排除。
  assert.equal(pickCheapModel(['vendor/pro-2', 'vendor/flash-1']), 'vendor/flash-1');
  assert.equal(pickCheapModel(['vendor/k3', 'vendor/ultra', 'vendor/max']), null);
  assert.equal(pickCheapModel(['vendor/k3-flash']), null, '名字里同时有贵和便宜特征时，贵的赢');
  assert.equal(pickCheapModel(['vendor/flash', 'vendor/free-flash']), 'vendor/free-flash', 'Free 比 Flash 更省');
  assert.equal(pickCheapModel(['group/kimi', 'group/flash'], { modelInfo: { 'group/kimi': { provider: 'kimi' }, 'group/flash': { provider: 'our-free-model' } } }), 'group/flash', 'group/ 不全是免费：旗舰组要排除');
  assert.equal(pickCheapModel(['weird/freegroup'], { modelInfo: { 'weird/freegroup': { provider: 'our-free-model' } } }), 'weird/freegroup', '免费组即使名字无 flash/free 也算便宜');
  assert.equal(pickCheapModel(['unknown-model-9']), null, '既不便宜也没免费标记的不选，宁可不补也不误花贵模型');
  assert.equal(pickCheapModel([]), null);
  // 用户手动弃用：规则之外的兜底，勾选后即使模型本身便宜也不再被后台用
  assert.equal(pickCheapModel(['a/flash', 'b/k3'], { disabledModels: ['a/flash'] }), null, '弃用后连便宜模型也不能用');
  assert.equal(pickCheapModel(['a/flash', 'b/free'], { disabledModels: ['a/flash'] }), 'b/free', '弃用一个后还能挑另一个便宜的');
  assert.equal(pickCheapModel(['a/flash'], { disabledModels: ['a/flash', 'a/flash'] }), null, '弃用表去重不影响判定');
  const llmSrc = fs.readFileSync(new URL('../src/llm.mjs', import.meta.url), 'utf8');
  assert.match(llmSrc, /export function setModelPolicy/, '要有原子更新弃用与允许清单的写入口');
  assert.match(llmSrc, /export function setDisabledModels/, '保留只改弃用表的写入口');
  assert.match(llmSrc, /disabledModels: has\('disabledModels'\)/, '写配置时保留用户弃用表');
  assert.match(llmSrc, /allowedModels: has\('allowedModels'\)/, '写配置时保留用户显式允许表');
  assert.match(llmSrc, /enabled: has\('enabled'\)/, '换 Key 不能恢复后台总闸');
  const mapSrc2 = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  assert.match(mapSrc2, /Array\.isArray\(body\?\.disabledModels\) \|\| Array\.isArray\(body\?\.allowedModels\)/, '页面写接口要支持两张策略表');
  assert.match(mapSrc2, /allowedModels: Array\.isArray\(c\.allowedModels\)/, '页面读接口要返回显式允许表');
  const appJs2 = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.match(appJs2, /function toggleDisabledModel/, '页面要有弃用切换');
  assert.match(appJs2, /function restoreModel/, '页面要有恢复切换');
  assert.match(appJs2, /'moffbtn mdisable'/, '弃用小钮要有样式钩子');
  assert.match(fs.readFileSync(new URL('../src/closeout-auto.mjs', import.meta.url), 'utf8'), /connectionCandidates\(cfg\)/, '后台循环必须跨已接接口校正为合格模型');
  assert.equal(timeoutFor({ provider: 'omni-route' }, 'chat'), 120000);
  // Magpie：本机网关按 3425 认，回环免 key；它也会跨账号回退，超时按慢后端给
  assert.equal(isMagpie({ provider: 'magpie' }), true);
  assert.equal(isMagpie({ baseURL: 'http://127.0.0.1:3425/v1' }), true);
  assert.equal(isMagpie({ baseURL: 'http://192.168.1.20:3425/v1' }), true, '远端 Magpie 也认端口');
  assert.equal(isMagpie({ baseURL: 'http://127.0.0.1:20128/v1' }), false);
  assert.equal(timeoutFor({ provider: 'magpie' }, 'test'), 60000);
  assert.equal(timeoutFor({ provider: 'magpie' }, 'chat'), 120000);
  assert.ok(KNOWN_ENDPOINTS.some((e) => e.id === 'magpie' && /:3425/.test(e.baseURL)), '候选端点表要登记 Magpie');
  assert.equal(isLoopbackURL('http://127.0.0.1:3425/v1'), true);
  assert.equal(isLoopbackURL('http://localhost:11434/v1'), true);
  assert.equal(isLoopbackURL('https://api.deepseek.com/v1'), false);
  assert.equal(timeoutFor({}, 'test'), 30000);
  assert.equal(timeoutFor({}, 'chat'), 90000);
  // 目录里混着图片/音频/嵌入模型：只留能聊天的；没有能力字段的老端点原样保留
  assert.deepEqual(chatModelIds({ data: [
    { id: 'chat-a', output_modalities: ['text'] },
    { id: 'image-a', type: 'image', output_modalities: ['image'] },
    { id: 'embed-a', type: 'embedding' },
    { id: 'legacy' },
  ] }), ['chat-a', 'legacy']);
  // 每条 Key 底下要显示自己的模型与能力：上下文、思考档位、auto 通道
  const catalog = modelCatalog({ data: [
    { id: 'auto/best-chat', owned_by: 'combo', context_length: 400000, max_output_tokens: 8192,
      capabilities: { reasoning: true, effort_tiers: ['low', 'high'] } },
    { id: 'plain/model', context_length: 64000 },
    { id: 'image-x', type: 'image' },
  ] });
  assert.deepEqual(catalog.models, ['auto/best-chat', 'plain/model']);
  assert.equal(catalog.info['auto/best-chat'].auto, true);
  assert.equal(catalog.info['auto/best-chat'].reasoning, true);
  assert.deepEqual(catalog.info['auto/best-chat'].effortTiers, ['low', 'high']);
  assert.equal(catalog.info['auto/best-chat'].context, 400000);
  assert.equal(catalog.info['plain/model'].auto, undefined);
  // OW Bridge 的 api-key 落点按平台走
  assert.match(bridgeDataDir({ platform: 'win32', env: { APPDATA: 'C:/A' }, home: 'C:/H' }), /Buddy Bridge$/);
  assert.match(bridgeDataDir({ platform: 'darwin', env: {}, home: '/Users/x' }), /Library[\\/]Application Support[\\/]Buddy Bridge$/);
  assert.match(bridgeDataDir({ platform: 'linux', env: {}, home: '/home/x' }), /\.config[\\/]Buddy Bridge$/);
  // 配置读写：写进去、读回来、能清掉；文件落在 store 下
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'llm-'));
  try {
    writeLlm(tmp, { baseURL: 'http://127.0.0.1:1/v1', apiKey: 'sk-abcdefghijklmnop', model: 'm', provider: 'custom', models: ['m', 'm2'] });
    const back = readLlm(tmp);
    assert.equal(back.configured, true, 'baseURL + apiKey 都在才算接上');
    assert.equal(back.model, 'm');
    assert.deepEqual(back.models, ['m', 'm2']);
    assert.ok(fs.existsSync(path.join(tmp, 'llm.json')), '配置要落成 llm.json');
    // 只换模型：端点 / key / 钥匙串都留着；OmniRoute 换模型不用重贴 key
    saveKeyEntry(tmp, { apiKey: 'sk-abcdefghijklmnop', baseURL: 'http://127.0.0.1:20128/v1', provider: 'omni-route',
      label: 'OmniRoute（本机转接）', model: 'dva/glm-5-3-flash-max', models: ['dva/glm-5-3-flash-max', 'auto/cheap'],
      modelInfo: { 'auto/cheap': { auto: true, reasoning: true, effortTiers: ['low', 'high'] } } });
    writeLlm(tmp, { baseURL: 'http://127.0.0.1:20128/v1', apiKey: 'sk-abcdefghijklmnop',
      model: 'dva/glm-5-3-flash-max', provider: 'omni-route', models: ['dva/glm-5-3-flash-max', 'auto/cheap'],
      modelInfo: { 'auto/cheap': { auto: true, reasoning: true, effortTiers: ['low', 'high'] } } });
    const switched = setModel(tmp, 'auto/cheap', { reasoningEffort: 'high' });
    assert.equal(switched.model, 'auto/cheap');
    assert.equal(switched.reasoningEffort, 'high');
    assert.equal(switched.baseURL, 'http://127.0.0.1:20128/v1', '换模型不许动端点');
    assert.equal(switched.apiKey, 'sk-abcdefghijklmnop', '换模型不许丢 key');
    const ring = listSavedKeys(tmp).find((k) => k.provider === 'omni-route');
    assert.equal(ring.model, 'auto/cheap', '钥匙串里的模型也要同步');
    assert.equal(ring.reasoningEffort, 'high', '思考深度也要同步');
    assert.deepEqual(ring.models, ['dva/glm-5-3-flash-max', 'auto/cheap'], '每条 Key 要带自己的模型清单');
    assert.equal(ring.modelInfo['auto/cheap'].auto, true, '每条 Key 要带模型能力元数据');
    assert.equal(ring.autoRoute, true, '自动路由的 Key 要能认出来');
    assert.throws(() => setModel(tmp, 'auto'), /免费或低价策略/, '普通 auto 不保证低价，不能作为后台模型');
    // 再存一条非自动路由的 key；改它的模型/深度不切换当前 key
    saveKeyEntry(tmp, { apiKey: 'sk-magpie000000000', baseURL: 'http://127.0.0.1:8000/v1', provider: 'custom',
      label: 'MagPie', model: 'magpie-chat', models: ['magpie-chat', 'magpie-flash'] });
    const magpieId = listSavedKeys(tmp).find((k) => k.label === 'MagPie').id;
    assert.equal(listSavedKeys(tmp).find((k) => k.id === magpieId).autoRoute, false, '普通端点不能被标成自动路由');
    updateKeyEntry(tmp, magpieId, { model: 'magpie-flash', reasoningEffort: 'medium' });
    assert.equal(readLlm(tmp).model, 'auto/cheap', '改别的 key 不许切换当前 key');
    assert.throws(() => updateKeyEntry(tmp, magpieId, { model: 'magpie-chat' }), /免费或低价策略/, '昂贵模型不能写进可用配置');
    const magpie = listSavedKeys(tmp).find((k) => k.id === magpieId);
    assert.equal(magpie.model, 'magpie-flash');
    assert.equal(magpie.reasoningEffort, 'medium');
    assert.equal(savedKeyConfig(tmp, magpieId).apiKey, 'sk-magpie000000000', '服务端测这条 Key 时要拿到它的完整配置');
    // 换一条新 key 不许继承上一条的思考深度
    writeLlm(tmp, { baseURL: 'http://127.0.0.1:9999/v1', apiKey: 'sk-other00000000', model: 'x', provider: 'custom', models: ['x'], modelInfo: {} });
    assert.equal(readLlm(tmp).reasoningEffort, null, '新 key 不应继承上一条 key 的思考深度');
    assert.throws(() => setModel(tmp, ''), /模型名/, '空模型名要拒绝');
    clearLlm(tmp);
    assert.equal(readLlm(tmp).configured, false, '--clear 之后要回到「没接」');
    // 本机回环端点免 key：baseURL 在就算接上；外网端点没有 key 不算
    writeLlm(tmp, { baseURL: 'http://127.0.0.1:3425/v1', apiKey: '', model: 'opencode-zen/big-pickle', provider: 'magpie', models: ['opencode-zen/big-pickle'] });
    assert.equal(readLlm(tmp).configured, true, '本机回环端点免 key 也算接上');
    saveKeyEntry(tmp, { apiKey: '', baseURL: 'http://127.0.0.1:3425/v1', provider: 'magpie', label: 'Magpie（本机网关）', model: 'opencode-zen/big-pickle', models: ['opencode-zen/big-pickle'] });
    const localEntry = listSavedKeys(tmp).find((k) => k.provider === 'magpie');
    assert.ok(localEntry && localEntry.keyless, '免 key 的条目要标出来');
    assert.equal(localEntry.keyMasked, '本机免 key');
    assert.equal(localEntry.inUse, true, '免 key 的本机端点也要认出使用中');
    assert.throws(() => saveKeyEntry(tmp, { apiKey: '', baseURL: 'https://api.openai.com/v1' }), /必须给 key/, '外网端点不能免 key');
    writeLlm(tmp, { baseURL: 'https://api.openai.com/v1', apiKey: '', model: 'x' });
    assert.equal(readLlm(tmp).configured, false, '外网端点没有 key 不算接上');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  // key 不进库：配置落在 tool/out 下，那里必须被 gitignore
  const gi = fs.readFileSync(new URL('../../.gitignore', import.meta.url), 'utf8');
  assert.match(gi, /tool\/out\//, 'tool/out 必须被忽略，llm.json 里的 key 才不会进版本库');
  // 命令面：三条接入路径都得在 usage 里，否则用户找不到
  const cliSrc = fs.readFileSync(new URL('../src/cli.mjs', import.meta.url), 'utf8');
  assert.match(cliSrc, /convledger llm \[--key/, 'usage 要登记 llm');
  assert.match(cliSrc, /--bridge/, '要能直接读本机 OW Bridge 的 key');
  assert.match(cliSrc, /--base-url/, '要能接任意 OpenAI 兼容网关');
  assert.match(cliSrc, /--magpie/, '要能一键接本机 Magpie 网关');
  assert.match(cliSrc, /BOOL_FLAGS = new Set\(\[[^\]]*'magpie'/, '--magpie 是无值旗标，别吞掉后面的 --store');
  assert.match(cliSrc, /isLoopbackURL/, '本机回环端点要能免 key 接上');
  assert.match(cliSrc, /detectBridge\(\)/, 'OW Bridge 要自动发现，不能让人手抄端点');
  // 网络错误要翻成人话，别把 "fetch failed" 甩给用户
  const refused = new TypeError('fetch failed');
  refused.cause = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:1'), { code: 'ECONNREFUSED' });
  assert.match(describeNetError(refused, 5000), /端口没人听/);
  const aborted = Object.assign(new Error('aborted'), { name: 'AbortError' });
  assert.match(describeNetError(aborted, 3000), /超时（3000ms）/);
  const dns = new TypeError('fetch failed');
  dns.cause = Object.assign(new Error('getaddrinfo ENOTFOUND nope'), { code: 'ENOTFOUND' });
  assert.match(describeNetError(dns, 5000), /域名解析不了/);
});

test('Key 状态面板：真实调用留痕、模型可用性、后台补账运行态', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'llm-live-'));
  try {
    recordLlmCall(tmp, { ok: true, ms: 31493, model: 'auto', purpose: '测试', reply: '通了' });
    let st = readLlmStatus(tmp);
    assert.equal(st.last.ok, true);
    assert.equal(st.last.ms, 31493);
    assert.equal(st.models.auto.ok, true, '模型要留下真实调用结果');
    assert.equal(st.calls.total, 1);
    recordLlmCall(tmp, { ok: false, ms: 812, model: 'auto', purpose: '块综述', error: '401 key sk-abcdefghijklmnop 失效' });
    st = readLlmStatus(tmp);
    assert.equal(st.last.ok, false);
    assert.equal(st.models.auto.ok, false);
    assert.deepEqual(st.calls, { total: 2, ok: 1, fail: 1 });
    assert.doesNotMatch(JSON.stringify(st), /abcdefghijklmnop/, '留痕里不许出现 key 明文');
    assert.match(JSON.stringify(st), /sk-…/, '错误里的 key 要脱敏');
    // 后台补账：新鲜的锁＝正在跑，超过 10 分钟的旧锁不算
    fs.writeFileSync(path.join(tmp, 'closeout-12345678.lock'), '{}');
    assert.equal(closeoutLocks(tmp)[0].session, '12345678');
    const old = new Date(Date.now() - 11 * 60 * 1000);
    fs.utimesSync(path.join(tmp, 'closeout-12345678.lock'), old, old);
    assert.equal(closeoutLocks(tmp).length, 0, '过期锁不能一直显示「正在跑」');
    fs.writeFileSync(path.join(tmp, 'closeout-result-abcdef12.json'),
      JSON.stringify({ at: '2026-11-15T01:00:00.000Z', written: 8, done: true, failures: [] }));
    assert.equal(lastCloseout(tmp).written, 8, '页面要能看到上次补账写了几项');
    const live = liveStatus(tmp);
    assert.equal(live.last.ok, false);
    assert.equal(live.lastCloseout.written, 8);
    // 前后端接线：hub 的 llm.json 带 live；页面有状态块；模型圆点认真实结果
    const map = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
    assert.match(map, /live: liveStatus\(root\)/, '设置页数据要带真实调用状态');
    assert.match(map, /llmOutage: readLlmOutage\(root\)/, '看板状态要带断供快照');
    assert.match(map, /url === '\/outage.json'/, '托盘要有一条极小的断供查询');
    assert.match(map, /body\?\.magpie/, 'hub 要认「接本机 Magpie」请求');
    const llm = fs.readFileSync(new URL('../src/llm.mjs', import.meta.url), 'utf8');
    assert.match(llm, /recordLlmCall/, '每次真实调用都要留痕');
    const co = fs.readFileSync(new URL('../src/closeout-auto.mjs', import.meta.url), 'utf8');
    assert.match(co, /status: STATUS/, '后台补账调用也要留痕');
    const html = fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');
    assert.match(html, /id="llmlive"/, '设置页要有连接状态块');
    assert.match(html, /id="llmmagpie"/, '设置页要能一键接本机 Magpie');
    assert.match(html, /id="llmbar"/, 'App 内要有一条断供横幅');
    const js = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
    assert.match(js, /saveLlm\(false, true\)/, 'Magpie 按钮要真的发 magpie 接入请求');
    assert.match(js, /function renderLive/, '状态块要按 /llm.json 的 live 渲染');
    assert.match(js, /function renderLlmOutage/, '断供横幅要接 /status.json 的 llmOutage');
    assert.match(js, /llmOutageDismissed/, '断供横幅要能按这一次断供关闭');
    const tray = fs.readFileSync(new URL('../tray.ps1', import.meta.url), 'utf8');
    assert.match(tray, /function Check-LlmOutage/, '托盘要轮询断供并自绘弹窗');
    assert.match(tray, /\/outage\.json/, '托盘只读极小的断供接口');
    assert.match(tray, /x-hub-key/, '托盘要带 hub 钥匙，不能向门禁开公网口子');
    assert.match(tray, /class TrayToastForm/, '断供要用与 App 一致的深红卡片，不用 PowerShell 系统气泡');
    assert.doesNotMatch(tray, /ShowBalloonTip/, '系统气球会顶着 Windows PowerShell 的名字，已弃用');
    assert.match(tray, /ShowWithoutActivation/, '断供弹窗不能抢走正在输入的焦点');
    assert.match(js, /function keyLiveChip/, '每条 Key 要显示当前模型真实可用性');
    assert.match(js, /mok/, '模型小圆点认真实结果');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('后台模型策略：免费低价分组、昂贵零请求拒绝、探活显式豁免', async () => {
  const catalog = ['vendor/pro-2', 'vendor/ultra', 'vendor/max', 'vendor/k3', 'vendor/opus', 'vendor/large',
    'vendor/reasoning', 'vendor/plus', 'vendor/flan-t5', 'vendor/free', 'group/anything', 'auto', 'auto/cheap',
    'vendor/mystery', 'vendor/pricey'];
  const cfg = {
    configured: true, provider: 'custom', model: 'vendor/pro-2', models: catalog,
    disabledModels: ['vendor/free'],
    modelInfo: {
      'group/anything': { provider: 'our-free-model' },
      'vendor/mystery': { inputPrice: 0.4, outputPrice: 0.5 },
      'vendor/pricey': { inputPrice: 0.1, outputPrice: 2 },
    },
  };
  for (const id of ['vendor/flan-t5', 'group/anything', 'auto/cheap', 'vendor/mystery']) {
    assert.equal(classifyModel(id, cfg).eligible, true, `${id} 应放行`);
  }
  for (const id of ['vendor/pro-2', 'vendor/ultra', 'vendor/max', 'vendor/k3', 'vendor/opus', 'vendor/large',
    'vendor/reasoning', 'vendor/plus', 'auto', 'vendor/pricey']) {
    const row = classifyModel(id, cfg);
    assert.equal(row.eligible, false, `${id} 应自动排除`);
    assert.equal(row.autoExcluded, true, `${id} 应进入自动排除组`);
  }
  assert.equal(classifyModel('vendor/free', cfg).reason, '用户已弃用');
  assert.equal(classifyModel('vendor/free', cfg).autoExcluded, false, '用户弃用不能冒充自动排除');
  const allowedCfg = { ...cfg, allowedModels: ['vendor/pro-2', 'vendor/pricey', 'vendor/mystery'] };
  for (const id of allowedCfg.allowedModels) {
    assert.equal(classifyModel(id, allowedCfg).eligible, true, `${id} 显式恢复后应放行`);
    assert.equal(classifyModel(id, allowedCfg).reason, '用户已允许');
  }
  assert.equal(classifyModel('vendor/pro-2', { ...allowedCfg, disabledModels: ['vendor/pro-2'] }).eligible, false,
    '手动弃用必须优先于显式允许');
  assert.equal(pickCheapModel(['vendor/pro-2'], allowedCfg), 'vendor/pro-2', '只有已恢复昂贵模型时后台可用它');
  assert.ok(modelPolicy({ ...allowedCfg, model: 'vendor/flan-t5' }).groups.available.includes('vendor/pro-2'), '恢复的昂贵模型进入可用组');
  const policy = modelPolicy(cfg);
  assert.equal(policy.currentEligible, false);
  assert.equal(policy.canRun, true);
  assert.deepEqual(policy.groups.current, []);
  assert.ok(policy.groups.available.includes('vendor/flan-t5'));
  assert.ok(policy.groups.available.includes('group/anything'));
  assert.ok(policy.groups.available.includes('auto/cheap'));
  assert.ok(policy.groups.excluded.some((r) => r.model === 'vendor/pro-2' && r.reason === '旗舰模型自动排除'));
  assert.ok(policy.groups.excluded.some((r) => r.model === 'vendor/free' && r.manual));
  assert.equal(modelPolicy({ ...cfg, models: ['vendor/pro-2'] }).canRun, false, '只有昂贵模型时后台必须停');
  assert.equal(modelPolicy({ ...cfg, models: [], model: 'vendor/flan-t5' }).canRun, true, '当前低价模型即使不在目录快照里也仍可用');

  let chatCalls = 0;
  const chatModels = [];
  const srv = http.createServer((req, res) => {
    if (req.url === '/models') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ data: [{ id: 'vendor/pro-2' }] }));
      return;
    }
    if (req.url === '/v1/chat/completions') chatCalls++;
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      if (req.url === '/v1/chat/completions') chatModels.push(JSON.parse(body).model);
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content: '通了' } }] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const baseURL = `http://127.0.0.1:${srv.address().port}/v1`;
  try {
    const expensive = { baseURL, apiKey: '', provider: 'custom', model: 'vendor/pro-2', models: ['vendor/pro-2'] };
    await assert.rejects(() => chat(expensive, { user: '补账' }), /后台模型策略已排除/, '后台调用必须先过策略闸门');
    assert.equal(chatCalls, 0, '被排除的昂贵模型一个请求都不能发');
    const probe = await testLlm(expensive);
    assert.equal(probe.reply, '通了', '用户显式点测试时仍可探活昂贵模型');
    assert.equal(probe.eligible, false, '测试要如实标出该模型不在后台免费/低价范围');
    assert.equal(chatCalls, 1, '只有显式探活可以发昂贵模型请求');
    const restored = { ...expensive, allowedModels: ['vendor/pro-2'] };
    assert.equal((await chat(restored, { user: '补账' })).text, '通了', '显式恢复的昂贵模型可用于后台');
    assert.equal(chatCalls, 2, '恢复后真实发出一次请求');
    assert.equal(chatModels[1], 'vendor/pro-2', '请求模型必须与恢复项一致');
    await assert.rejects(() => chat({ ...restored, disabledModels: ['vendor/pro-2'] }, { user: '补账' }),
      /用户已弃用/, '允许表不能越过弃用表');
    assert.equal(chatCalls, 2, '弃用优先时零新增请求');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cheap-policy-'));
    try {
      saveKeyEntry(tmp, { ...expensive, label: 'Policy', models: ['vendor/pro-2', 'vendor/flan-t5', 'group/free'],
        modelInfo: { 'group/free': { provider: 'our-free-model' } } });
      const saved = listSavedKeys(tmp).find((k) => k.label === 'Policy');
      assert.deepEqual(saved.policy.groups.current, [], '旧昂贵选择不能出现在当前使用组');
      assert.ok(saved.policy.groups.available.includes('vendor/flan-t5'), '逐 Key 视图要列出免费可用模型');
      assert.ok(saved.policy.groups.excluded.some((r) => r.model === 'vendor/pro-2'), '逐 Key 视图要列出自动排除模型');
      writeLlm(tmp, expensive);
      const beforeAuto = chatCalls;
      await assert.rejects(() => runAuto(tmp, { sessionId: 'nope', activityRoot: tmp }), /没有可用免费或低价模型/, '目录刷新后也不能降级到昂贵模型');
      assert.equal(chatCalls, beforeAuto, '后台循环无低价模型时零 LLM 调用');
      writeLlm(tmp, { ...expensive, disabledModels: ['vendor/flan-t5'], allowedModels: ['vendor/pro-2'] });
      assert.equal(setModel(tmp, 'vendor/pro-2').model, 'vendor/pro-2', '显式恢复后可直接设为当前模型');
      const blocked = setModelPolicy(tmp, { disabledModels: ['vendor/pro-2'], allowedModels: ['vendor/pro-2'] });
      assert.equal(classifyModel('vendor/pro-2', blocked.config).eligible, false, '写接口也必须是弃用优先');
      setModelPolicy(tmp, { disabledModels: [], allowedModels: ['vendor/pro-2'] });
      await refreshModelCatalog(tmp, { endpoints: [{ id: 'current', label: '当前端点', baseURL }] });
      const refreshed = readLlm(tmp);
      assert.deepEqual(refreshed.allowedModels, ['vendor/pro-2'], '刷新目录不能清掉显式允许表');
      assert.deepEqual(refreshed.disabledModels, [], '刷新目录不能清掉弃用表');
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  } finally {
    await new Promise((r) => srv.close(r));
  }
});

test('模型故障切换：同接口备用模型、跨接口、撤回记录与全失败可见', async () => {
  const calls = [];
  let mode = 'cross';
  const srv = http.createServer((req, res) => {
    if (req.url !== '/a/v1/chat/completions' && req.url !== '/b/v1/chat/completions') {
      res.writeHead(404).end(); return;
    }
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      const model = JSON.parse(body).model;
      calls.push({ ep: req.url[1], model });
      res.setHeader('content-type', 'application/json');
      if (mode === 'all' || (mode === 'cross' && model !== 'b/free') || (mode === 'same' && model === 'a/free')) {
        const withdrawn = mode !== 'all' && model === 'a/flash';
        res.writeHead(withdrawn ? 404 : 429).end(JSON.stringify({ error: { message: withdrawn ? 'model not found' : 'Free usage limit reached' } }));
      } else res.end(JSON.stringify({ choices: [{ message: { content: '通了' } }] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'llm-failover-'));
  try {
    const cfg = { baseURL: `${base}/a/v1`, apiKey: '', provider: 'custom', label: '接口A', model: 'a/free',
      models: ['a/free', 'a/flash', 'a/pro'], disabledModels: [], allowedModels: [],
      savedKeys: [{ baseURL: `${base}/b/v1`, apiKey: '', provider: 'custom', label: '接口B', model: 'b/free', models: ['b/free'] }] };
    const r = await chat(cfg, { user: '补账', status: { root: tmp, purpose: '块综述' } });
    assert.equal(r.model, 'b/free', 'A 接口两个模型失败后应切到 B 接口');
    assert.equal(r.endpoint, '接口B');
    assert.deepEqual(calls.map((x) => x.model), ['a/free', 'a/flash', 'b/free']);
    assert.equal(r.attempts[1].withdrawn, true, '404 要标为模型撤回');
    assert.equal(readLlmStatus(tmp).last.attempts.length, 3, '成功也要保留本次失败尝试');
    assert.equal(readLlmStatus(tmp).models['a/flash'].withdrawn, true, '页面要能读到撤回状态');
    assert.ok(!calls.some((x) => x.model === 'a/pro'), '故障切换也不能启用昂贵模型');

    const onlyB = connectionCandidates({ ...cfg, model: 'a/pro', models: ['a/pro'] });
    assert.deepEqual(onlyB.map((x) => x.cfg.model), ['b/free'], '当前接口没有低价模型时也要保留另一接口的候选');

    calls.length = 0;
    mode = 'same';
    const same = await chat(cfg, { user: '补账' });
    assert.equal(same.model, 'a/flash', '同接口备用模型成功时不必跨接口');
    assert.deepEqual(calls.map((x) => x.model), ['a/free', 'a/flash']);

    calls.length = 0;
    mode = 'all';
    await assert.rejects(() => chat(cfg, { user: '补账', status: { root: tmp, purpose: '用户画像' } }), (e) => {
      assert.match(e.message, /所有已接接口均不可用/);
      assert.match(e.message, /接口A/);
      assert.match(e.message, /接口B/);
      assert.equal(e.attempts.length, 3);
      return true;
    });
    assert.equal(readLlmStatus(tmp).last.ok, false, '全部失败要留在前台状态里');
    assert.equal(readLlmStatus(tmp).last.purpose, '用户画像');
    assert.doesNotMatch(JSON.stringify(readLlmStatus(tmp)), /sk-[A-Za-z0-9_-]{6,}/, '状态不能泄露密钥');

    const outage = readLlmOutage(tmp);
    assert.ok(outage && outage.since, '全失败要登记断供，供横幅与托盘读取');
    assert.equal(outage.models, 3, '断供要写清试过几个模型');
    assert.deepEqual([...outage.endpoints].sort(), ['接口A', '接口B'], '断供要列出试过哪些接口');
    assert.match(outage.text, /已试 3 个模型 \/ 2 个接口/);
    assert.deepEqual(outage.pool, { endpoints: 2, models: 3 }, '断供要带上本次配置共几个接口与模型，单接口探活不能冒充全部');
    assert.match(outage.text, /当前配置 3 个模型 \/ 2 个接口/);
    calls.length = 0;
    mode = 'same';
    const recovered = await chat(cfg, { user: '补账', status: { root: tmp, purpose: '块综述' } });
    assert.equal(recovered.model, 'a/flash', '恢复后照常换到可用模型');
    assert.equal(readLlmOutage(tmp), null, '任意一次真实调用成功就自动清掉断供');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
    await new Promise((r) => srv.close(r));
  }
});

test('断供判定：昂贵模型测试通过不算恢复，连接失败跳过同端点其余模型', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'llm-outage-'));
  try {
    recordLlmCall(tmp, { ok: false, ms: 30, model: 'a/free', endpoint: '接口A', purpose: '块综述',
      error: '所有已接接口均不可用', attempts: [
        { endpoint: '接口A', model: 'a/free', ok: false, status: 429, error: 'Free usage limit reached' },
        { endpoint: '接口B', model: 'b/free', ok: false, status: 0, error: '连不上' },
      ] });
    let o = readLlmOutage(tmp);
    assert.ok(o && o.since, '全失败要登记断供');
    assert.equal(o.models, 2);
    assert.equal(o.attempts.length, 2, '断供要保留失败尝试供设置页看明细');
    recordLlmCall(tmp, { ok: true, ms: 5, model: 'vendor/pro-2', endpoint: '接口A', purpose: '测试', reply: '通了', eligible: false });
    assert.ok(readLlmOutage(tmp), '昂贵模型测试通过不能洗白断供，后台仍会停');
    recordLlmCall(tmp, { ok: false, ms: 5, model: 'vendor/pro-2', endpoint: '接口A', purpose: '块综述', error: '后台模型策略已排除' });
    assert.ok(readLlmOutage(tmp), '策略拒绝不是断供，也不能清掉既有断供');
    recordLlmCall(tmp, { ok: false, ms: 5, model: 'b/free', endpoint: '接口B', purpose: '测试', narrow: true,
      error: '连不上', attempts: [{ endpoint: '接口B', model: 'b/free', ok: false, status: 0, error: '连不上' }] });
    assert.ok(readLlmOutage(tmp), '单条 Key 探活失败不能替全局宣布断供');
    recordLlmCall(tmp, { ok: true, ms: 5, model: 'a/free', endpoint: '接口A', purpose: '测试', reply: '通了', eligible: true,
      attempts: [{ endpoint: '接口A', model: 'a/free', ok: true, status: 200, ms: 5 }] });
    assert.equal(readLlmOutage(tmp), null, '合格模型测试通过即为恢复');
    recordLlmCall(tmp, { ok: false, ms: 5, model: 'b/free', endpoint: '接口B', purpose: '测试', narrow: true,
      error: '连不上', attempts: [{ endpoint: '接口B', model: 'b/free', ok: false, status: 0, error: '连不上' }] });
    assert.equal(readLlmOutage(tmp), null, '没有全局断供时，单条 Key 探活失败也不能凭空立一条');
    recordLlmCall(tmp, { ok: false, ms: 5, model: 'x/free', endpoint: '接口C', purpose: '块综述', error: '策略' });
    assert.equal(readLlmOutage(tmp), null, '没有尝试记录（未真正发请求）不能算断供');

    let aCalls = 0, bCalls = 0;
    const srv = http.createServer((req, res) => {
      if (req.url === '/a/v1/chat/completions') { aCalls++; req.socket.destroy(); return; }
      if (req.url === '/b/v1/chat/completions') {
        bCalls++;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ choices: [{ message: { content: '通了' } }] }));
        return;
      }
      res.writeHead(404).end();
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${srv.address().port}`;
    try {
      const cfg = { baseURL: `${base}/a/v1`, apiKey: '', provider: 'custom', label: '接口A', model: 'a/free',
        models: ['a/free', 'a/flash'],
        savedKeys: [{ baseURL: `${base}/b/v1`, apiKey: '', provider: 'custom', label: '接口B', model: 'b/free', models: ['b/free'] }] };
      const r = await chat(cfg, { user: '补账' });
      assert.equal(r.model, 'b/free', '接口连不上要直接切下一个接口');
      assert.equal(aCalls, 1, '端点级失败后不再逐个模型耗超时');
      assert.equal(bCalls, 1);
      await new Promise((res) => srv.close(res));
      await assert.rejects(() => chat(cfg, { user: '补账', status: { root: tmp, purpose: '块综述' } }), (e) => {
        assert.match(e.message, /其余 1 个模型未试/, '接口连不上要写明跳过几个模型，不能只报已试的');
        const o = readLlmOutage(tmp);
        assert.deepEqual(o.pool, { endpoints: 2, models: 3 }, '断供要把本次配置的池子大小一起记下');
        assert.equal(o.models, 2, '只记真正发过请求的模型');
        return true;
      });
    } finally { try { await new Promise((res) => srv.close(res)); } catch { } }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('后台补账全接口失败：结果文件保留每个接口与模型，不假装已补', async () => {
  const srv = http.createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url.endsWith('/models')) {
      res.end(JSON.stringify({ data: [{ id: req.url.startsWith('/a/') ? 'a/free' : 'b/free' }] }));
      return;
    }
    res.writeHead(429).end(JSON.stringify({ error: { message: 'Free usage limit reached' } }));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const f = synthStore({ asks: 8, sid: 'failover00000001' });
  writeStore(f.base, f.built);
  try {
    writeLlm(f.base, { baseURL: `${base}/a/v1`, apiKey: '', provider: 'custom', label: '接口A', model: 'a/free', models: ['a/free'] });
    saveKeyEntry(f.base, { baseURL: `${base}/b/v1`, apiKey: '', provider: 'custom', label: '接口B', model: 'b/free', models: ['b/free'] });
    const r = await runAuto(f.base, { sessionId: f.sid, max: 1, activityRoot: f.base });
    assert.equal(r.done, false);
    assert.ok(r.failures.length > 0, '全接口失败必须留下失败原因');
    const result = JSON.parse(fs.readFileSync(path.join(f.base, 'closeout-result-failover.json'), 'utf8'));
    assert.equal(result.done, false);
    assert.match(JSON.stringify(result), /所有已接接口均不可用/);
    assert.match(JSON.stringify(result), /接口A/);
    assert.match(JSON.stringify(result), /接口B/);
    assert.match(JSON.stringify(result), /a\/free/);
    assert.match(JSON.stringify(result), /b\/free/);
  } finally {
    await new Promise((r) => srv.close(r));
  }
});

test('后台闸门自纠：携带原载荷、阻止原地重复，sync 已提交退出码 3 不算失败', () => {
  assert.equal(isSyncCommitted({ code: 0, stdout: '' }), true);
  assert.equal(isSyncCommitted({ code: 3, stdout: '✓ 已提交 · 版本 r2 · 新任务 1' }), true);
  assert.equal(isSyncCommitted({ code: 3, stdout: '✓ 同批重放（未重复写入） · 版本 r2' }), true);
  assert.equal(isSyncCommitted({ code: 3, stdout: '✗ 记忆发布：失败' }), false);
  // 回执已打印即已落盘：之后的发布/导出再崩，也不能换个载荷重提（会撞「同批不能改写」）。
  assert.equal(isSyncCommitted({ code: 2, stdout: '✓ 已提交 · 版本 r2' }), true);
  assert.equal(isSyncCommitted({ code: 1, stdout: '✓ 已提交 · 版本 r2\n✗ 收尾后写导出失败' }), true);
  assert.equal(isSyncCommitted({ code: 2, stdout: '✗ 批次 f521f921 已用别的载荷提交过——同批不能改写' }), false);
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'convledger-batch-committed-'));
  const root = path.join(base, 'store');
  fs.mkdirSync(root, { recursive: true });
  const key = 'p-batch-test';
  const st = createState(key);
  st.batches = [{ batchId: 'f521f921d80053df806a9227', requestSha: 'x', at: '2026-12-01T01:02:49.334Z', receipt: {} }];
  writeState(root, key, st);
  assert.equal(batchCommitted(root, key, 'f521f921d80053df806a9227'), true, '回执表里有批次就要认');
  assert.equal(batchCommitted(root, key, '000000000000000000000000'), false);
  assert.equal(batchCommitted(root, 'p-no-state', 'f521f921d80053df806a9227'), false, '没有状态表不能报已提交');
  fs.rmSync(base, { recursive: true, force: true });
  const auto = fs.readFileSync(new URL('../src/closeout-auto.mjs', import.meta.url), 'utf8');
  assert.match(auto, /GATE_REPAIR_SYSTEM/, '闸门修正要带强化规则');
  assert.match(auto, /上一轮载荷：\$\{JSON\.stringify\(p\)/, '模型必须看到上一轮完整载荷');
  assert.match(auto, /seen\.has\(fingerprint\)/, '相同载荷不能再次提交给写入口');
  assert.match(auto, /attempt < 4/, '首次加三次纠正后必须封顶');
  assert.match(auto, /success: isSyncCommitted/, 'sync 必须识别已提交但后续失败的回执');
  assert.match(auto, /conflictOk && \/已用别的载荷提交过\//, '同批冲突要先核实回执再收口');
  assert.match(auto, /if \(batchCommitted\(root, key, doc\.batchId\)\)/, '已有回执的批次不叫模型、不重复改写');
  // outbox 单次限量、新的优先、stuck 留给显式重试：历史欠项不能把一次 --put 拖过超时。
  const box = [
    { operationId: 'old', status: 'pending', at: '2026-12-01T01:00:00Z' },
    { operationId: 'new', status: 'pending', at: '2026-12-01T02:00:00Z' },
    { operationId: 'done', status: 'done', at: '2026-12-01T03:00:00Z' },
    { operationId: 'stuck', status: 'stuck', at: '2026-12-01T04:00:00Z' },
  ];
  assert.deepEqual(pickOutbox(box).map((x) => x.operationId), ['new', 'old'], '新的先做，done/stuck 默认不排队');
  assert.deepEqual(pickOutbox(box, { max: 1 }).map((x) => x.operationId), ['new']);
  assert.deepEqual(pickOutbox(box, { max: Infinity, includeStuck: true }).map((x) => x.operationId), ['stuck', 'new', 'old'], '显式重试才收 stuck');
  const cliSrc = fs.readFileSync(new URL('../src/cli.mjs', import.meta.url), 'utf8');
  assert.match(cliSrc, /const OUTBOX_MAX = 3/, '单次提交最多发布 3 项');
  assert.match(cliSrc, /it\.attempt >= OUTBOX_PARK_AFTER/, '连续失败要停放，不能每轮重跑');
  assert.match(cliSrc, /max: Infinity, includeStuck: true/, '显式 sync --retry 要连 stuck 一起试');
  assert.match(cliSrc, /pickOutbox\(state\.outbox/, '发布队列必须走统一选取');
  assert.match(auto, /applyPhases\(prevTable/, '阶段覆盖水位必须按重建后仍新鲜的阶段计算');
  assert.match(auto, /const append = prevTable\.phases\.length > 0 && contiguous/, '失效尾段要接append重写，不能按旧表最大值跳过');
  assert.match(auto, /规则至少引用一条 move=rule 的 claim/, '记忆规则必须带同类别claim证据');
  assert.match(auto, /不合格就删除该条，不改 class 硬凑/, '记忆纠错不合格证据应删条目而非换类别');
  assert.doesNotMatch(auto, /闸门两次没过/, '旧的两次失败口径已被有上限自纠替代');
});

test('OmniRoute 探活：绕开语义缓存、解析错误体，成功只认上游 content', async () => {
  let mode = 'ok';
  let seen = null;
  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      seen = { url: req.url, headers: req.headers, body: JSON.parse(body) };
      res.setHeader('content-type', 'application/json');
      if (mode === 'fail') {
        res.statusCode = 503;
        res.end(JSON.stringify({ error: { message: 'bridge down', code: 'devin_bridge_not_configured' } }));
        return;
      }
      res.end(JSON.stringify({ choices: [{ message: { content: '通了' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const cfg = { baseURL: `http://127.0.0.1:${srv.address().port}/v1`, apiKey: 'sk-test', model: 'auto', provider: 'omni-route', reasoningEffort: 'high' };
  try {
    const r = await testLlm(cfg);
    assert.equal(r.reply, '通了');
    assert.equal(seen.url, '/v1/chat/completions');
    assert.equal(seen.headers['x-omniroute-no-cache'], 'true', '探活必须绕开 OmniRoute 语义缓存');
    assert.equal(seen.body.model, 'auto');
    assert.equal(seen.body.reasoning_effort, 'high', '思考深度要随请求发出去');
    mode = 'fail';
    await assert.rejects(() => testLlm(cfg), /上游服务不可用.*bridge down · devin_bridge_not_configured/, '错误体要取 message · code，别甩整坨 JSON');
    assert.equal(seen.headers['x-omniroute-no-cache'], 'true');
  } finally {
    await new Promise((r) => srv.close(r));
  }
});

test('Magpie 本机网关：免 key 读目录、免 key 调用、provider 前缀模型名原样保留', async () => {
  let seen = null;
  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      seen = { url: req.url, headers: req.headers, body: body ? JSON.parse(body) : null };
      res.setHeader('content-type', 'application/json');
      if (req.url === '/v1/models') {
        res.end(JSON.stringify({ data: [
          { id: 'opencode-zen/big-pickle', owned_by: 'opencode-zen', context_length: 160000 },
          { id: 'deepseek/deepseek-v4-pro', owned_by: 'deepseek' },
        ] }));
        return;
      }
      res.end(JSON.stringify({ choices: [{ message: { content: '通了' } }] }));
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const baseURL = `http://127.0.0.1:${srv.address().port}/v1`;
  try {
    const probe = await probeEndpoints('', { endpoints: [{ id: 'magpie', label: 'Magpie（本机网关）', baseURL }] });
    assert.ok(probe.hit, '免 key 也能读模型目录');
    assert.deepEqual(probe.hit.models, ['opencode-zen/big-pickle', 'deepseek/deepseek-v4-pro'], '带 provider 前缀的模型名原样保留');
    assert.equal(seen.headers.authorization, undefined, '免 key 端点不许带空的 Authorization');
    const r = await testLlm({ baseURL, apiKey: '', model: 'opencode-zen/big-pickle', provider: 'magpie' });
    assert.equal(r.reply, '通了');
    assert.equal(seen.headers.authorization, undefined, '调用也不带 Authorization');
    assert.equal(seen.url, '/v1/chat/completions');
    assert.equal(seen.body.model, 'opencode-zen/big-pickle');
  } finally {
    await new Promise((r) => srv.close(r));
  }
});

test('钥匙串：贴过的 key 记本机、认得出归属、一键换回、明文不再外露', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'llm-ring-'));
  try {
    // 存两条：一条 OmniRoute（本机转接）、一条 DeepSeek；列表记住归属
    saveKeyEntry(tmp, { apiKey: 'sk-omni000111222333444', baseURL: 'http://127.0.0.1:20128/v1', provider: 'omni-route', label: 'OmniRoute（本机转接）', model: 'dva/glm-5-3-flash-max', models: ['dva/glm-5-3-flash-max', 'auto/cheap'] });
    saveKeyEntry(tmp, { apiKey: 'sk-deep999888777666555', baseURL: 'https://api.deepseek.com/v1', provider: 'deepseek', label: 'DeepSeek', model: 'deepseek-chat', models: ['deepseek-chat'] });
    const ring = listSavedKeys(tmp);
    assert.equal(ring.length, 2, '两条都记下了');
    assert.ok(ring.every((k) => k.id && k.keyMasked && k.baseURL && k.label), '每条要带 id / 脱敏 key / 端点 / 归属');
    assert.ok(!JSON.stringify(ring).includes('sk-omni000111222333444'), '列表绝不外露明文 key');
    assert.ok(!JSON.stringify(ring).includes('sk-deep999888777666555'), '列表绝不外露明文 key');
    assert.ok(!('apiKey' in ring[0]), '回给页面的条目里连 apiKey 字段都不能有');
    // 重复贴同一条去重，只更新归属信息
    saveKeyEntry(tmp, { apiKey: 'sk-omni000111222333444', baseURL: 'http://127.0.0.1:20128/v1', provider: 'omni-route', label: 'OmniRoute（本机转接）', model: 'auto/cheap', models: ['auto/cheap'] });
    assert.equal(listSavedKeys(tmp).length, 2, '同一条 key 重贴去重');
    assert.equal(listSavedKeys(tmp).find((k) => k.provider === 'omni-route').model, 'auto/cheap', '重贴会更新模型选择');
    // 切换：切到 OmniRoute 那条，当前配置跟着走，lastUsedAt 记下
    const omniId = listSavedKeys(tmp).find((k) => k.provider === 'omni-route').id;
    const cur = useSavedKey(tmp, omniId);
    assert.equal(cur.baseURL, 'http://127.0.0.1:20128/v1');
    assert.equal(cur.provider, 'omni-route');
    assert.equal(cur.model, 'auto/cheap');
    assert.deepEqual(cur.models, ['auto/cheap'], '切换要带上记下的模型列表，不用重探');
    assert.equal(listSavedKeys(tmp).find((k) => k.id === omniId).inUse, true, '列表要标出使用中');
    // writeLlm 不丢钥匙串
    writeLlm(tmp, { baseURL: 'https://api.openai.com/v1', apiKey: 'sk-open123123123123123', model: 'gpt-4o-mini', provider: 'openai', models: ['gpt-4o-mini'] });
    assert.equal(listSavedKeys(tmp).length, 2, '换端重接不丢贴过的 key');
    // 老配置自动收进串
    ensureActiveSaved(tmp);
    assert.equal(listSavedKeys(tmp).length, 3, '已接但没入串的 key 会被 ensureActiveSaved 收进来');
    assert.equal(listSavedKeys(tmp).find((k) => k.provider === 'openai').inUse, true, '新收的这条就是使用中');
    // CLI 无值旗标：--keys/--on/--off 漏登记会吞掉后面的参数或不生效（2026-11-14 实测 --keys 落到状态页）
    const cliPath = fileURLToPath(new URL('../src/cli.mjs', import.meta.url));
    const keysTxt = execFileSync(process.execPath, [cliPath, 'llm', '--keys', '--store', tmp], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    assert.match(keysTxt, /钥匙串 3 条/, '--keys 要进明细分支，不能被当成有值旗标吞掉 --store');
    assert.match(keysTxt, /自动路由/, '自动路由的 Key 要在 --keys 里标出来');
    assert.match(keysTxt, /个模型/, '每条 Key 要报自己的模型数');
    const offTxt = execFileSync(process.execPath, [cliPath, 'llm', '--off', '--store', tmp], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    assert.match(offTxt, /补账总闸：关/, '--off 要真的生效，不能被当成有值旗标吞掉下一个参数');
    // 正在使用的不许删
    const openId = listSavedKeys(tmp).find((k) => k.provider === 'openai').id;
    assert.throws(() => removeSavedKey(tmp, openId), /正在使用/, '使用中的条目删除要被拒');
    // 断开：当前连接清掉，钥匙串原样留着
    clearLlm(tmp);
    const after = readLlm(tmp);
    assert.equal(after.configured, false, '断开之后回到「没接」');
    assert.equal(listSavedKeys(tmp).length, 3, '断开不丢钥匙串');
    // 删一条真的少一条
    assert.equal(removeSavedKey(tmp, omniId), true, '删掉不用的那条');
    assert.equal(listSavedKeys(tmp).length, 2, '删完少一条');
    // 切换到不存在的 id 要报人话
    assert.throws(() => useSavedKey(tmp, 'k-nonexistent'), /钥匙串里没有/, '切换不存在的 id 要报人话');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  // 接线：路由、页面、CLI 都得在
  const map = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  assert.match(map, /url === '\/llm\/keys'/, '页面要能切换/删除已存 key');
  assert.match(map, /savedKeys: listSavedKeys\(root\)/, '配置视图要带钥匙串（listSavedKeys 自带脱敏）');
  assert.match(map, /ensureActiveSaved\(root\)/, '视图读取时把没入串的活跃 key 收进来');
  assert.match(map, /saveKeyEntry\(root, \{[\s\S]{0,120}apiKey: picked\.apiKey/, '页面接上的 key 要顺手入串');
  const html = fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');
  assert.match(html, /id="llmkeys"/, '设置页要有钥匙串列表');
  const js = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.match(js, /renderLlmKeys\(/, '设置页要渲染钥匙串');
  assert.match(js, /\/llm\/keys/, '切换/删除要打到 /llm/keys');
  const cli = fs.readFileSync(new URL('../src/cli.mjs', import.meta.url), 'utf8');
  assert.match(cli, /flags\.keys \|\| flags\.use \|\| flags\.forget/, 'CLI 要有 --keys/--use/--forget');
  assert.match(cli, /saveKeyEntry\(root, \{[\s\S]{0,140}apiKey: cfg\.apiKey/, 'CLI 接上的 key 也要入串');
  assert.match(cli, /else if \(wantModel \|\| wantEffort !== null\)/, '已接上时只给 --model/--reasoning 要能直接改');
  assert.match(cli, /setModel\(root, wantModel \?\? cur\.model/, '换模型/深度要走 setModel，不能重写 key');
});

test('切换钥匙串：保留用户弃用与允许表，合格原模型不被自动路由覆盖', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'llm-ring-policy-'));
  try {
    saveKeyEntry(tmp, { apiKey: 'sk-ring-a-000000000000', baseURL: 'https://a.example/v1', provider: 'custom', model: 'vendor/free', models: ['vendor/free', 'vendor/flash'] });
    saveKeyEntry(tmp, { apiKey: 'sk-ring-b-000000000000', baseURL: 'https://b.example/v1', provider: 'custom', model: 'vendor/flan', models: ['vendor/flan', 'vendor/free'] });
    const a = listSavedKeys(tmp).find((k) => k.baseURL.includes('a.example'));
    const b = listSavedKeys(tmp).find((k) => k.baseURL.includes('b.example'));
    writeLlm(tmp, { baseURL: a.baseURL, apiKey: 'sk-ring-a-000000000000', provider: 'custom', model: 'vendor/free', models: a.models,
      disabledModels: ['vendor/free'], allowedModels: ['vendor/k3'] });
    const switchedA = useSavedKey(tmp, a.id);
    assert.equal(switchedA.model, 'vendor/flash', '原模型被用户弃用时才重选');
    assert.deepEqual(switchedA.disabledModels, ['vendor/free'], '换 Key 不能清掉用户弃用表');
    assert.deepEqual(switchedA.allowedModels, ['vendor/k3'], '换 Key 不能清掉用户允许表');
    assert.ok(listSavedKeys(tmp).every((k) => k.policy.allowedModels.includes('vendor/k3')), '逐 Key policy 也要读全局允许表');
    const switchedB = useSavedKey(tmp, b.id);
    assert.equal(switchedB.model, 'vendor/flan', '已存模型仍合格时保留，不被免费优先级覆盖');
    assert.deepEqual(switchedB.disabledModels, ['vendor/free'], '跨连接切换也保留弃用表');
    assert.deepEqual(switchedB.allowedModels, ['vendor/k3'], '跨连接切换也保留允许表');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('换 Key 保留后台总闸与用户弃用、允许表', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'llm-policy-keep-'));
  try {
    writeLlm(tmp, { baseURL: 'https://a.example/v1', apiKey: 'sk-a-000000000000', model: 'vendor/free',
      provider: 'custom', models: ['vendor/free'], disabledModels: ['vendor/free'], allowedModels: ['vendor/pro-2'], enabled: false });
    writeLlm(tmp, { baseURL: 'https://b.example/v1', apiKey: 'sk-b-000000000000', model: 'vendor/flash',
      provider: 'custom', models: ['vendor/flash'] });
    const cur = readLlm(tmp);
    assert.equal(cur.enabled, false, '换连接不能把用户关闭的后台总闸重新打开');
    assert.deepEqual(cur.disabledModels, ['vendor/free'], '换连接不能清空用户弃用表');
    assert.deepEqual(cur.allowedModels, ['vendor/pro-2'], '换连接不能清空用户允许表');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('设置页能直接填 key：三个后端端点 + 界面入口 + key 只回脱敏值', () => {
  const map = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  assert.match(map, /url === '\/llm\.json'/, '页面要能读当前模型配置');
  assert.match(map, /url === '\/llm\/test'/, '页面要能试连通');
  assert.match(map, /keyMasked: c\.apiKey \? maskKey\(c\.apiKey\)/, '回给页面的 key 必须脱敏');
  assert.doesNotMatch(map, /json\(200, *\{+ *apiKey/, '绝不把原始 key 发给页面');
  assert.match(map, /!key && !base && \(model \|\| effortGiven\)/, '页面只填模型名/思考深度也要能改，不逼用户重贴 key');
  assert.match(map, /modelCount: Array\.isArray\(c\.models\) \? c\.models\.length : 0/, '模型总数要如实回给页面');
  // 写配置必须过同源闸，别让别的页面能把 key 换掉
  const saveBlock = map.slice(map.indexOf("url === '/llm'"), map.indexOf("url === '/llm/test'"));
  assert.match(saveBlock, /ORIGIN_OK\(req\.headers\.origin, port0\)/, '保存配置要校验同源');
  const html = fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');
  assert.match(html, /data-view="settings"/, '左栏要有设置入口');
  assert.match(html, /id="llmkey"[^>]*type="password"/, 'key 输入框必须是 password 类型');
  assert.match(html, /id="llmtest"/, '要有「测试连通」按钮');
  assert.match(html, /id="llmbridge"/, '要能一键读本机 OW Bridge');
  const js = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.match(js, /function loadLlm\(/, '设置页要加载当前配置');
  assert.match(js, /settings: '模型配置'/, 'VIEW_TITLE 要登记 settings（页面叫「模型配置」），否则路由回退到看板');
  assert.match(js, /v === 'settings'[\s\S]{0,40}loadLlm\(\)/, '切到模型配置页要拉一次配置');
  assert.match(js, /var modelOnly = !useBridge && !useMagpie && !key && !base && !!model;/, '页面只有模型名时要走「只换模型」');
  assert.match(js, /function renderLlmKeys\(/, '每条 Key 要渲染成独立卡片');
  assert.match(js, /kmodels/, '每条 Key 底下要挂自己的模型清单');
  assert.match(js, /思考深度/, '支持思考档位的模型要能选思考深度');
  assert.match(js, /自动路由 · auto\/cheap/, '自动路由的 Key 要明确后台只用低价通道');
  assert.match(js, /action === 'test'/, '每条 Key 要能单独测连通');
  assert.match(map, /action === 'update'/, '页面改模型/思考深度要能落盘');
  assert.match(map, /action === 'test'/, '页面测单条 Key 要走 /llm/keys');
  assert.match(map, /savedKeyConfig\(root, id\)/, '测单条 Key 要用它自己的配置，不能借用当前 Key');
  assert.doesNotMatch(js, /innerHTML/, 'app.js 不许用 innerHTML（防 XSS）');
  // 模型配置页结构：已存的 Key 是独立板块（仿切换器），接入表单是另一块，不混在一个表单里
  assert.match(html, /已存的 Key/, '钥匙串要独立成板块，页面上能直接看到存了哪些 key');
  assert.match(html, /id="llmkeystate"/, '钥匙串板块要有状态行（几条 · 当前用哪条）');
  assert.match(html, /接入新的 Key/, '接入表单是独立板块');
  const keysPanel = html.slice(html.indexOf('id="llmkeys"'), html.indexOf('接入新的 Key'));
  assert.doesNotMatch(keysPanel, /id="llmkey"/, 'key 列表板块里不许混进接入表单');
  // 视图布局规则必须用 :not([hidden]) 限定：裸 #view-settings { display: grid } 的 ID 优先级
  // 会压过 .view[hidden] 的 display:none，模型配置内容因此在每个页面底部都渲染一遍（2026-11-14 事故）
  const css = fs.readFileSync(new URL('../web/app.css', import.meta.url), 'utf8');
  assert.match(css, /#view-settings:not\(\[hidden\]\)/, '设置板块布局要限定在未隐藏态');
  assert.doesNotMatch(css, /#view-\w+\s*\{[^}]*display:(?!none)[^}]*\}(?![^#]*:not\(\[hidden\]\))/, '别的视图也不许再有裸 display 规则顶掉 hidden');
  // 「已存的 Key」不能永远停在「正在读取」：loadLlm 不许因单个元素缺失整段早退（2026-11-14 事故）
  assert.match(html, /id="llmstate"/, '接入板块要带状态元素');
  assert.doesNotMatch(js, /if \(!EL\.llmstate\) return;/, 'loadLlm 不许因 llmstate 缺失早退——会把钥匙串状态一起饿死');
  assert.match(js, /if \(EL\.llmkeystate\) EL\.llmkeystate\.textContent = '读不到配置'/, '拉取失败时钥匙串状态行也要给人话');
  // 已存 Key 的状态行不能永远停在「正在读取」：进入视图要真的拉一次
  assert.match(js, /function loadLlm\(\)/, 'loadLlm 要存在并在切到该视图时调用');
});

test('资产署名：制作人与 GitHub 账号在各入口一致', () => {
  const root = new URL('../../', import.meta.url);
  const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');
  const app = read('tool/web/app.html');
  assert.match(app, /<meta name="author" content="再来一杯海星酒 \(zhl110\)">/, '网页要有 author meta');
  assert.doesNotMatch(app, /<title>[^<]*制作人/, '应用窗标题不再放制作人');
  const appJs = read('tool/web/app.js');
  assert.match(app, /document\.title = 'Convledger'/,
    '窗口标题在启动壳就绪后固定为品牌名，不跟视图名漂移');
  assert.doesNotMatch(appJs, /document\.title\s*=/,
    '视图切换不能提前或改写桌面窗口标题');
  assert.match(read('tool/src/cli.mjs'), /制作人：再来一杯海星酒 · GitHub zhl110/, 'CLI 帮助要带署名');
  const readme = read('README.md');
  assert.match(readme, /再来一杯海星酒/);
  assert.match(readme, /github\.com\/zhl110/);
  const pkg = JSON.parse(read('tool/package.json'));
  assert.equal(pkg.author?.name, '再来一杯海星酒');
  assert.equal(pkg.author?.url, 'https://github.com/zhl110');
  assert.match(read('LICENSE.md'), /再来一杯海星酒（zhl110/, '许可文件的版权人要写清网名与账号');
  for (const p of ['tool/web/hub.html', 'tool/web/atlas.html', 'tool/web/architecture.html']) {
    assert.match(read(p), /<meta name="author"/, `${p} 缺 author meta`);
  }
});

test('桌面壳：工作台空状态会重拉，托盘隐藏启动不闪黑框', () => {
  const js = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.match(js, /function mountWork/, '工作台挂载要抽成一个可重复调用的函数');
  assert.match(js, /30000/, '项目表要有缓存时限，不能永远停在首次的空列表');
  assert.match(js, /currentView === 'work'\) mountWork\(false\)/, '轮询时工作台要重拉项目表');
  assert.match(js, /function scheduleProjectsRetry/, '冷缓存空壳要轮询到真列表，不能把空白当结论');
  assert.match(js, /projectsLoaded = !projectsRefreshing/, '重算中的空壳不算加载完');
  assert.match(js, /正在读取项目任务表/, '空壳与真空要分开显示');
  const setup = fs.readFileSync(new URL('../src/setup.mjs', import.meta.url), 'utf8');
  assert.match(setup, /tray-launch\.vbs/, '托盘要走隐藏启动器');
  assert.match(setup, /wscript\.exe/, 'wscript 没有控制台，不会闪黑框');
  const vbs = fs.readFileSync(new URL('../tray-launch.vbs', import.meta.url), 'utf8');
  assert.match(vbs, /sh\.Run cmd, 0, False/, 'Run 的窗口样式 0＝隐藏');
  assert.doesNotMatch(vbs, /[^\x00-\x7F]/, 'VBS 只能 ASCII：中文注释会让 wscript 弹错误框');
  const openAppVbs = fs.readFileSync(new URL('../open-app.vbs', import.meta.url), 'utf8');
  assert.match(openAppVbs, /Function ReadUtf8/, '失败原因要从日志按 UTF-8 读回来');
  assert.doesNotMatch(openAppVbs, /[^\x00-\x7F]/, 'open-app.vbs 也只能 ASCII：UTF-8 中文注释会被 ANSI 解码吞掉下一行（第 22 行“缺少语句”）');
  assert.equal(cscriptCompiles(openAppVbs), true, 'wscript 真能编译 open-app.vbs（不留启动副作用）');
});

test('后台接管：没接模型时明确拒绝，不假装补过', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'takeover-'));
  try {
    await assert.rejects(() => runAuto(tmp, { sessionId: 'nope', activityRoot: tmp }), /还没接模型/,
      '没接 key 就不该起循环，更不许静默当作补完');
    const failed = JSON.parse(fs.readFileSync(path.join(tmp, 'closeout-result-nope.json'), 'utf8'));
    assert.equal(failed.done, false, '启动失败也必须写结果文件');
    assert.match(failed.error, /还没接模型/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('自动补账：首次 Stop 真派发，静默标记不预写，10 分钟内不重复', async () => {
  const s = synthStore({ asks: 6, sid: 'autospawn0000001' });
  const base = s.base;
  const SID = s.sid;
  const src = `${base}/projects/fixture/${SID}.jsonl`;
  const store = `${base}/store`;
  fs.mkdirSync(path.dirname(src), { recursive: true });
  fs.copyFileSync(s.file, src);
  const built = build(src, { storeRoot: store });
  writeStore(store, built);
  const logFile = `${base}/hook-probe.jsonl`;
  const markFile = `${store}/${SID}/closeout-prompt.json`;
  const resultFile = `${store}/closeout-result-${SID.slice(0, 8)}.json`;
  const env = {
    ...process.env,
    QODER_CONFIG_DIR: base,
    QODER_CN_CONFIG_DIR: `${base}/no-qoder-cn`,
    WORKBUDDY_CONFIG_DIR: `${base}/no-workbuddy`,
    CONVLEDGER_HOOK_STORE: store,
    CONVLEDGER_HOOK_LOG: logFile,
    CONVLEDGER_LLM_BASE_URL: 'http://127.0.0.1:1/v1',
    CONVLEDGER_LLM_MODEL: 'test-flash',
  };
  const hook = () => spawnSync(process.execPath, ['hooks/ledger-brief.mjs'], {
    cwd: tools, encoding: 'utf8', maxBuffer: BIG_BUF, env,
    input: JSON.stringify({ hook_event_name: 'Stop', session_id: SID, transcript_path: src, cwd: s.ledger.cwd, stop_hook_active: false }),
  });
  try {
    const first = hook();
    assert.equal(first.status, 0, first.stderr);
    assert.equal(String(first.stdout || '').trim(), '', '接了模型后 Stop 不应再给当前 Agent 派活');
    assert.ok(fs.existsSync(markFile), '真实派发后必须写静默标记');
    const mark = JSON.parse(fs.readFileSync(markFile, 'utf8'));
    assert.equal(mark.auto, true);
    assert.equal(mark.byte, undefined, 'LLM 分支不许在派发前预写 byte/human 标记');
    assert.equal(mark.human, undefined, 'LLM 分支不许在派发前预写 byte/human 标记');
    const logs = fs.readFileSync(logFile, 'utf8').split(/\r?\n/).filter(Boolean).map((x) => JSON.parse(x));
    assert.equal(logs.filter((x) => x.action === 'closeout-spawn' && x.session === SID).length, 1, '第一次 Stop 必须真实启动一份后台循环');

    const second = hook();
    assert.equal(second.status, 0, second.stderr);
    assert.equal(String(second.stdout || '').trim(), '', '10 分钟内第二次 Stop 应安静');
    const logs2 = fs.readFileSync(logFile, 'utf8').split(/\r?\n/).filter(Boolean).map((x) => JSON.parse(x));
    assert.equal(logs2.filter((x) => x.action === 'closeout-spawn' && x.session === SID).length, 1, '静默期内不得重复启动');

    for (let i = 0; i < 500 && (!fs.existsSync(resultFile) || fs.existsSync(`${store}/closeout-${SID.slice(0, 8)}.lock`)); i++) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.ok(fs.existsSync(resultFile), '后台子进程失败也必须写结果文件');
    const result = JSON.parse(fs.readFileSync(resultFile, 'utf8'));
    assert.equal(result.done, false);
    assert.ok(result.failures?.length, '不可达端点必须留下失败原因');
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('补账优先级：接了模型走后台循环，没接才轮到 Agent，总闸关则全停', () => {
  // hook 侧：总闸三态——关＝谁都不补；开+接 key＝后台模型；开+没接＝Agent 老路
  const hook = fs.readFileSync(new URL('../hooks/ledger-brief.mjs', import.meta.url), 'utf8');
  assert.match(hook, /lc\.enabled === false\) return \{ skip: 'auto-off' \}/,
    '总闸关＝LLM 与当前 Agent 都不再补综述（欠项留着不派）');
  assert.match(hook, /lc\.configured\) return \{ skip: 'llm-backend' \}/,
    '总闸开且接了 key＝后台模型补，当前 Agent 退出');
  assert.match(hook, /closeout/, '压缩边界要能起后台补账循环');
  assert.doesNotMatch(hook, /tryLock\(/, 'hook 不许预拿锁：锁的所有权只属于 closeout 子进程');
  assert.match(hook, /closeoutLocks\(STORE\)/, 'hook 只读检查已有后台循环');
  assert.match(hook, /detached: true/, '后台循环要脱离 hook 进程跑，不占任何前台');
  assert.match(hook, /items\.length && !autoOff/, '总闸关时压缩边界连综述欠项都不列');
  // 循环本体：每轮看总闸；分批复用既有策略；落盘走既有闸门；子进程显式传 store
  const auto = fs.readFileSync(new URL('../src/closeout-auto.mjs', import.meta.url), 'utf8');
  assert.match(auto, /if \(!llmOn\(root\)\)/, '循环每轮开头看总闸，关了立刻收手');
  assert.match(auto, /pickSummaryBatch\(/, '循环要复用分批策略（尾 4 块 → 往前 1 块）');
  assert.match(auto, /'summarise', '--put'/, '落盘必须走 summarise --put 的全量闸门，便宜模型也不许绕');
  assert.match(auto, /'--store', root/, '子进程要显式传 --store，别写进默认账本');
  assert.match(auto, /LOCK_MS = 10 \* 60 \* 1000/, '锁要有过期时间，进程崩了不永久卡死');
  assert.match(auto, /r\.error \?\? r\.stderr/, 'spawn 失败要把 error 带出来，别只留三个字');
  assert.match(auto, /closeout-result-/, '跑完要写结果文件，人能查到成没成');
  // 2026-11-14 全面接管：收尾/阶段/记忆/画像也认 key，不再派 Agent
  assert.match(hook, /lc\.configured && lc\.enabled !== false\)[\s\S]{0,200}skip: 'llm-backend'/,
    '收尾也认已接 key：不再向当前 Agent 派后台会话');
  assert.match(hook, /function maybeAutoSpawn/, 'Stop 末尾统一看欠项起后台循环');
  assert.match(hook, /function spawnAuto/, '起循环要 detached 派发');
  assert.match(hook, /llmConfigured/, '画像也按是否接 key 分流');
  assert.match(hook, /后台模型静默收尾/, '压缩档也要走后台模型');
  // 循环本体五段：每段落盘都走既有 --put
  assert.match(auto, /'sync', '--put'/, '收尾任务也走 sync --put 闸门');
  assert.match(auto, /'phases', '--put'/, '阶段也走 phases --put 闸门');
  assert.match(auto, /'memory', '--put'/, '记忆也走 memory --put 闸门');
  assert.match(auto, /'--scope', 'user'/, '画像写用户表');
  assert.match(auto, /'--tasks'/, '任务题名也接管');
  assert.match(auto, /stageSummaries[\s\S]*stageSync[\s\S]*stagePhases[\s\S]*stageMemory[\s\S]*stageProfile/,
    '五段欠项都在同一份循环里');
  // 开关本身：setEnabled 只翻开关不动 key；命令与页面都要有
  assert.match(fs.readFileSync(new URL('../src/llm.mjs', import.meta.url), 'utf8'),
    /export function setEnabled\(root, on\)/, 'setEnabled 只翻开关');
  const cli = fs.readFileSync(new URL('../src/cli.mjs', import.meta.url), 'utf8');
  assert.match(cli, /cmd === 'closeout'/, 'closeout 命令要存在');
  assert.match(cli, /flags\.on \|\| flags\.off/, 'CLI 要有 --on/--off');
  const html = fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');
  assert.match(html, /id="llmauto"/, '设置页要有总闸开关');
});

console.log(`selftest on ${FILE}\n  runner=${ledger.runner} segments=${segments.length} turns=${facts.turns.total} calls=${facts.toolCalls.total} boundaries=${facts.boundaries.length} routeTokens=${built.indexTokens + built.cardTokens}`);

// ---- 发现（discover.mjs）：候选表与「已适配」四件事必须对得上 ----
test('发现：候选表 / 已适配表一致，扫描只认命中的判据', async () => {
  const { ADAPTED, CANDIDATES, detectCandidates, discover, expand } = await import('../src/discover.mjs');
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

  // 1) id 不重复，候选不与已适配撞名
  const ids = [...ADAPTED, ...CANDIDATES.map((c) => c.id)];
  assert.equal(new Set(ids).size, ids.length, 'id 有重复');
  assert.ok(CANDIDATES.every((c) => !ADAPTED.includes(c.id)), '候选表里混进了已适配的家');

  // 2) 「已适配」不是自封的：hooks / skill / ADAPTERS / caps / hostRows 五处都得真有它
  const hooksSrc = read('../hooks/install.mjs');
  const skillSrc = read('../skill/install.mjs');
  const projSrc = read('../src/project.mjs');
  const capsSrc = read('../src/host-caps.mjs');
  const setupSrc = read('../src/setup.mjs');
  for (const id of ADAPTED) {
    assert.ok(hooksSrc.includes(`'${id}'`) || hooksSrc.includes(`${id}:`), `${id} 没在 hooks/install.mjs 里`);
    assert.ok(skillSrc.includes(`client: '${id}'`), `${id} 没在 skillTargets 里`);
    assert.ok(new RegExp(`id: '${id}'`).test(projSrc), `${id} 没在 ADAPTERS 里`);
    assert.ok(capsSrc.includes(`${id}:`) || capsSrc.includes(`'${id}':`), `${id} 没在 host-caps 默认表里`);
    assert.ok(setupSrc.includes(`id: '${id}'`), `${id} 没在 setup.mjs 的 HOSTS 里`);
  }

  // 3) 操作白名单不能再各写一份（map.mjs 必须引用 ADAPTED）
  assert.match(read('../src/map.mjs'), /OK_CLIENTS = .*\bADAPTED\b/, 'map.mjs 的 client 白名单要引用 ADAPTED（可再并入 MCP_AUTO）');

  // 4) 扫描：命中才回、判据原样带上；没装的不进列表
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'disc-'));
  fs.mkdirSync(path.join(home, '.trae-cn'), { recursive: true });
  // 强证据：目录里要有本体（配置/会话/业务子目录），空壳或只有 skills/ 不算安装
  fs.writeFileSync(path.join(home, '.trae-cn', 'settings.json'), JSON.stringify({ native: true }));
  const traeExe = path.join(home, 'trae-bin');
  fs.writeFileSync(traeExe, 'fixture');
  const findTrae = (n) => (n === 'trae' ? traeExe : null);
  const none = detectCandidates({ home, env: {}, platform: 'linux', find: findTrae, shortcuts: [] });
  assert.deepEqual(none.map((r) => r.id), ['trae-cn'], '只该扫到 trae-cn');
  assert.equal(none[0].adapted, false, '未适配的家必须标 adapted:false');
  assert.ok(none[0].hits[0].path.endsWith('.trae-cn'), '判据要带命中路径');
  assert.ok(typeof none[0].mtime === 'string' && !Number.isNaN(Date.parse(none[0].mtime)), '候选行要带配置目录的最后写入时间');
  const empty = detectCandidates({ home: path.join(home, 'nope'), env: {}, platform: 'linux', find: () => null, shortcuts: [] });
  assert.deepEqual(empty, [], '没装就不该出现在发现列表里');
  assert.equal(expand('~/x', '/home/u'), '/home/u/x', '~ 要展开成 home');
  fs.rmSync(home, { recursive: true, force: true });

  // 5) discover 的两段：已适配带接入状态，候选只报
  const d = discover({ hosts: [{ id: 'qoder', label: 'Qoder', conf: '/h/.qoder', source: '/h/.qoder/projects', hostFound: true, sourceFound: true, sourceEvidence: true, sessions: 3, built: 2, online: true, onlineBy: 'process' }], home: '/none', env: {}, platform: 'linux', find: () => null });
  assert.equal(d.adapted.length, 1);
  assert.equal(d.adapted[0].adapted, true);
  assert.equal(d.adapted[0].sessions, 3);
  assert.ok(d.adapted[0].hits.some((h) => h.kind === '会话源'));
  assert.deepEqual(d.candidates, []);
});

// ---- 发现 v2（agents.registry.mjs + discover.mjs）：登记表派生、受控泛扫、负判据 ----
import * as REG from '../src/agents.registry.mjs';
import * as DISC from '../src/discover.mjs';

test('发现：登记表是单一数据源，接入通道写清档位', () => {
  assert.deepEqual(DISC.ADAPTED, REG.ADAPTED);
  assert.equal(DISC.CANDIDATES.length, REG.CANDIDATES.length);
  assert.equal(REG.REGISTRY.length, DISC.ADAPTED.length + DISC.CANDIDATES.length);
  const ids = REG.REGISTRY.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length, '登记表 id 必须唯一');
  for (const r of REG.REGISTRY) {
    assert.ok(['hooks', 'skill', 'read', 'none'].includes(r.access.kind), r.id + ' 接入通道非法');
    if (r.adapted) assert.equal(r.access.ready, true, r.id + ' 标了已适配，接入通道必须已就绪');
    else assert.notEqual(r.access.kind, 'hooks', r.id + ' 没适配却写了 hooks 通道');
  }
  assert.ok(DISC.ADAPTED.every((id) => REG.REGISTRY.find((r) => r.id === id).access.kind === 'hooks'));
});

test('发现：受控泛扫只认强证据——缓存目录 / 别人树里的组件 / 名字像会话都不算', () => {
  const h = fixture('discover-scan');
  const mk = (p, files = []) => {
    fs.mkdirSync(p, { recursive: true });
    for (const f of files) {
      fs.mkdirSync(path.dirname(path.join(p, f)), { recursive: true });
      fs.writeFileSync(path.join(p, f), '{}');
    }
  };
  mk(path.join(h, 'realagent', 'sessions'), ['a.jsonl']);          // 真疑似：会话目录里有账本
  mk(path.join(h, 'noise-cache'), ['config.json', 'noise.exe']);   // 名字命中负判据（cache）
  mk(path.join(h, '.qoder-versions', '1.0', 'resources', 'extensions', 'comp', 'cli'), ['config.json', 'comp.exe', 'sessions/x.jsonl']); // 别人树里的组件
  mk(path.join(h, 'MediaTool', 'projects'), ['a.mp4']);            // 目录名像会话，里面是媒体文件
  const rows = DISC.scanHosts({ home: h, env: {}, platform: 'linux', knownPaths: [path.join(h, '.qoder-versions')] });
  assert.deepEqual(rows.map((r) => r.label), ['realagent'], '只该列出有会话账本的那家');
  assert.equal(rows[0].confidence, 'suspected');
  assert.equal(rows[0].access.kind, 'read');
  assert.ok(rows[0].evidence.sess > 0);
});

test('发现：换台电脑只显示那台上真装了的家', () => {
  const h = fixture('discover-otherbox');
  fs.mkdirSync(path.join(h, '.cursor'), { recursive: true });
  fs.writeFileSync(path.join(h, '.cursor', 'settings.json'), JSON.stringify({ native: true })); // 本体证据
  fs.mkdirSync(path.join(h, '.gemini'), { recursive: true });
  fs.writeFileSync(path.join(h, '.gemini', 'config.yaml'), 'selectedModel: gemini\n');   // 本体证据
  // 新口径：表里写了 exe 判据的家必须有本体（目录/会话会卸载后残留），补上 PATH 可执行。
  const find = (n) => (n === 'cursor' || n === 'gemini' ? '/usr/bin/' + n : null);
  const d = DISC.discover({ hosts: [], home: h, env: {}, platform: 'linux', find, scan: 'now', shortcuts: [] });
  assert.deepEqual(d.candidates.map((r) => r.id), ['cursor', 'gemini']);
  assert.deepEqual(d.suspected, [], '登记表里的家不该再进疑似区');
  const empty = fixture('discover-emptybox');
  const d2 = DISC.discover({ hosts: [], home: empty, env: {}, platform: 'linux', find: () => null, scan: 'now', shortcuts: [] });
  assert.deepEqual(d2.candidates, [], '那台上没装就不显示');
  assert.deepEqual(d2.suspected, []);
});

test('发现：只有 skills/ 的目录不算安装——skill 落点不等于客户端本体（2026-11-26 真机）', () => {
  const h = fixture('discover-skillonly');
  // 库库AI / Trae 都踩过：别的工具往 ~/.kukuai、~/.trae-cn 写了 skills/，就把空壳报成已装
  for (const d of ['.kukuai', '.trae-cn']) {
    fs.mkdirSync(path.join(h, d, 'skills', 'bdpan'), { recursive: true });
    fs.writeFileSync(path.join(h, d, 'skills', 'bdpan', 'SKILL.md'), '# skill');
  }
  const d1 = DISC.detectCandidates({ home: h, env: {}, platform: 'linux', find: () => null, shortcuts: [] });
  assert.ok(!d1.some((r) => ['kukuai', 'trae-cn'].includes(r.id)), '纯 skills 目录不该报成已安装');
  // 补上本体证据（配置文件 / 业务子目录 + 真实可执行）就该出现了
  fs.writeFileSync(path.join(h, '.kukuai', 'config.json'), JSON.stringify({ native: true }));
  fs.mkdirSync(path.join(h, '.trae-cn', 'projects'), { recursive: true });
  fs.writeFileSync(path.join(h, '.trae-cn', 'projects', 'session.jsonl'), '{}');
  const fakeExe = path.join(h, 'fake-bin');
  fs.writeFileSync(fakeExe, 'fixture');
  const find2 = (n) => (n === 'trae' ? fakeExe : null);
  const d2 = DISC.detectCandidates({ home: h, env: {}, platform: 'linux', find: find2, shortcuts: [{ name: '库库AI', target: fakeExe }] });
  assert.deepEqual(d2.map((r) => r.id).sort(), ['kukuai', 'trae-cn'], '有本体证据就该报出来');
});

test('发现：开始菜单快捷方式是安装证据——补上本机装了但 PATH/固定根都找不到的桌面 Agent', () => {
  const h = fixture('discover-shortcuts');
  const menu = ['CodeArts', 'DeepSeek Harness', 'ZCode', '豆包', 'AgentHub', '店包', 'CodeArts Helper'];
  const d = DISC.detectCandidates({ home: h, env: {}, platform: 'win32', find: () => null, shortcuts: menu });
  assert.deepEqual(d.map((r) => r.id).sort(),
    ['codearts', 'deepseek-harness', 'doubao', 'zcode'].sort(),
    '快捷方式命中的四家桌面 Agent 都要出现；相似名不算；AgentHub 不是桌面 Agent，不该出现');
  assert.ok(!d.some((r) => r.id === 'agenthub'), 'AgentHub 是能力注册表入口，不是桌面 Agent');
  for (const r of d) assert.ok(r.hits.some((x) => x.kind === '快捷方式'), r.id + ' 要带快捷方式证据');
  // 非 win32 不读菜单；win32 无注入时用真实目录（可能为空），不该抛错
  assert.deepEqual(DISC.startMenuShortcuts({ platform: 'linux' }), []);
  assert.ok(Array.isArray(DISC.startMenuShortcuts({ platform: 'win32', env: { APPDATA: h }, entries: (dir) => [] })));
});

test('发现：卸载注册表是可选证据——命中补候选、装自定义盘能扫到、读不到就回退', async () => {
  const { readUninstallEntries, parseUninstallOutput } = await import('../src/registry.mjs');
  // 1) 纯解析：reg query /s 的形状，含 32/64 位两个 hive 的同名条目
  const out = [
    'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\CodeArts',
    '    DisplayName    REG_SZ    CodeArts',
    '    Publisher    REG_SZ    Huawei',
    '    InstallLocation    REG_SZ    D:\\program files\\CodeArts',
    '',
    'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\ZCode',
    '    DisplayName    REG_SZ    ZCode',
    '    InstallLocation    REG_SZ    D:\\custom\\ZCode',
    '',
  ].join('\n');
  const parsed = parseUninstallOutput(out);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].name, 'CodeArts');
  assert.equal(parsed[0].installLocation.replace(/\\+$/, ''), 'D:\\program files\\CodeArts');

  // 2) 注入 run：两个 hive 各回一份，同名去重
  const fakeRun = (cmd, args) => ({
    status: 0,
    stdout: String(args[1]).includes('WOW6432Node') ? '' : out,
    stderr: '',
  });
  const rows = readUninstallEntries({ platform: 'win32', run: fakeRun, hives: ['HKLM\\a', 'HKLM\\b'] });
  assert.equal(rows.length, 2, '同名条目要去重');
  assert.ok(rows.every((r) => r.source));

  // 3) 注册表命中补候选证据（目录/快捷方式/exe 全没有，但安装路径真实存在）
  const home = fixture('discover-registry');
  const codeArtsInstall = fixture('discover-registry-install');
  fs.writeFileSync(path.join(codeArtsInstall, 'CodeArts.exe'), 'fixture');
  parsed[0].installLocation = codeArtsInstall;
  const d = DISC.detectCandidates({ home, env: {}, platform: 'linux', find: () => null, shortcuts: [], registry: parsed });
  const ca = d.find((r) => r.id === 'codearts');
  assert.ok(ca, '注册表里的 CodeArts 要能被发现');
  assert.ok(ca.hits.some((h) => h.kind === '注册表' && /CodeArts/.test(h.path)));
  const stale = DISC.detectCandidates({ home, env: {}, platform: 'linux', find: () => null, shortcuts: [], registry: [{ ...parsed[0], installLocation: path.join(home, 'gone') }] });
  assert.ok(!stale.some((r) => r.id === 'codearts'), '只剩卸载记录、安装路径已不存在时不许报安装');

  // 4) 装自定义盘：InstallLocation 作为泛扫根，扫得到里面的会话账本
  const custom = fixture('discover-registry-custom');
  fs.mkdirSync(path.join(custom, 'sessions'), { recursive: true });
  fs.writeFileSync(path.join(custom, 'sessions', 'a.jsonl'), '{}');
  const scanned = DISC.scanHosts({ home, env: {}, platform: 'linux', extraRoots: [custom], knownPaths: [], now: Date.now() + 1000 });
  const hit = scanned.find((r) => r.hits.some((h) => String(h.path).replace(/\\/g, '/').includes('discover-registry-custom')));
  assert.ok(hit, '自定义盘目录要被扫到');

  // 5) 失败回退：reg.exe 被拦/status!=0/异常，一律回空且不抛
  assert.deepEqual(readUninstallEntries({ platform: 'win32', run: () => ({ status: null, error: new Error('EPERM') }) }), []);
  assert.deepEqual(readUninstallEntries({ platform: 'win32', run: () => { throw new Error('boom'); } }), []);
  assert.deepEqual(readUninstallEntries({ platform: 'linux', run: () => { throw new Error('should not be called'); } }), []);
  // discover 层：注册表读不到时候选照常按其它证据工作
  const d2 = DISC.discover({ hosts: [], home, env: {}, platform: 'linux', find: () => null, shortcuts: [], scan: 'off', readRegistry: () => { throw new Error('blocked'); } });
  assert.deepEqual(d2.candidates, [], '注册表读不到不该产生候选，也不该抛错');
});

test('发现：接入痕迹、空目录与注释配置不证明安装，原生内容仍能补回', () => {
  const h = fixture('discover-integration-only');
  const mk = (p) => fs.mkdirSync(p, { recursive: true });
  const cn = path.join(h, '.qoder-cn');
  mk(path.join(cn, 'skills', 'convledger'));
  fs.writeFileSync(path.join(cn, 'settings.json'), JSON.stringify({
    hooks: { Stop: [{ hooks: [{ command: 'node ledger-brief.mjs' }] }] },
    mcpServers: { convledger: { command: 'node', args: ['mcp.mjs'] } },
  }));
  fs.writeFileSync(path.join(cn, 'settings.json.bak-convledger'), '{}');
  const cb = path.join(h, '.codebuddy');
  for (const d of ['logs', 'diagnostics', 'skills']) mk(path.join(cb, d));
  fs.writeFileSync(path.join(cb, 'settings.json'), JSON.stringify({ hooks: { Stop: [{ hooks: [{ command: 'bash hook.sh' }] }] } }));
  const cp = path.join(h, '.copilot');
  mk(path.join(cp, 'logs'));
  fs.writeFileSync(path.join(cp, 'config.json'), '// managed by another tool\n');
  mk(path.join(h, '.kimi-work', 'bin'));
  mk(path.join(h, '.kimi-webbridge', 'bin'));
  fs.writeFileSync(path.join(h, '.kimi-work', 'bin', 'kimi-slides'), 'fixture');
  fs.writeFileSync(path.join(h, '.kimi-webbridge', 'identity.json'), JSON.stringify({ device_id: 'fixture' }));
  fs.writeFileSync(path.join(h, '.kimi-webbridge', 'daemon.pid'), '123');
  const opts = { home: h, env: {}, platform: 'linux', find: () => null, shortcuts: [], registry: [] };
  assert.deepEqual(DISC.detectAdapted(opts), [], '只有 ConvLedger 接入痕迹的 Qoder CN 不算安装');
  assert.deepEqual(DISC.detectCandidates(opts), [], '第三方 hooks、纯日志、注释配置与空 bin 都不算候选');
  assert.equal(DISC.bodyEvidence(cn), false);
  assert.equal(DISC.bodyEvidence(cb), false);

  fs.writeFileSync(path.join(cn, 'state.json'), JSON.stringify({ native: true }));
  fs.mkdirSync(path.join(cb, 'projects'), { recursive: true });
  fs.writeFileSync(path.join(cb, 'projects', 'a.jsonl'), '{}');
  fs.writeFileSync(path.join(cp, 'config.json'), JSON.stringify({ native: true }));
  mk(path.join(h, '.kimi', 'bin'));
  fs.writeFileSync(path.join(h, '.kimi', 'bin', 'kimi'), 'fixture');
  // 新口径：有 exe/快捷方式判据的家还要有本体，避免卸载后配置/会话残留继续显示。
  const fakeExe = path.join(h, 'fake-bin');
  fs.writeFileSync(fakeExe, 'fixture');
  const opts2 = { ...opts, find: (n) => (['codebuddy', 'copilot', 'kimi'].includes(n) ? fakeExe : null), shortcuts: [{ name: 'Qoder CN', target: fakeExe }] };
  assert.deepEqual(DISC.detectAdapted(opts2).map((r) => r.id), ['qoder-cn'], '补上原生状态文件与本体后应能发现 Qoder CN');
  assert.deepEqual(DISC.detectCandidates(opts2).map((r) => r.id).sort(), ['codebuddy', 'copilot', 'kimi'], '原生配置、会话与真实可执行文件应能补回漏报');
});

test('发现：假 HOME 只列真实存在的家，自定义配置根不回落默认目录', () => {
  const h = fixture('discover-fake-home');
  fs.mkdirSync(path.join(h, '.qoder', 'projects'), { recursive: true });
  fs.writeFileSync(path.join(h, '.qoder', 'projects', 'a.jsonl'), '{}');
  fs.mkdirSync(path.join(h, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(h, '.claude', 'settings.json'), JSON.stringify({ native: true }));
  const opts = { home: h, env: {}, platform: 'linux', find: (n) => (['qoder', 'claude'].includes(n) ? '/usr/bin/' + n : null), shortcuts: [], registry: [] };
  assert.deepEqual(DISC.detectAdapted(opts).map((r) => r.id), ['qoder', 'claude-code']);
  const empty = fixture('discover-fake-home-empty');
  assert.deepEqual(DISC.detectAdapted({ ...opts, home: empty, find: () => null }), [], '空 HOME 不该靠默认登记项列出宿主');

  const custom = fixture('discover-custom-cn');
  fs.mkdirSync(path.join(custom, 'projects'), { recursive: true });
  fs.writeFileSync(path.join(custom, 'projects', 'a.jsonl'), '{}');
  const cnExe = path.join(h, 'cn-bin');
  fs.writeFileSync(cnExe, 'fixture');
  const rows = DISC.detectAdapted({ ...opts, home: empty, env: { QODER_CN_CONFIG_DIR: custom }, find: () => null, shortcuts: [{ name: 'Qoder CN', target: cnExe }] });
  assert.deepEqual(rows.map((r) => r.id), ['qoder-cn']);
  assert.ok(rows[0].hits.some((x) => x.path.includes(custom.replace(/\\/g, '/'))), '自定义配置根要成为实际证据');
});

test('发现：PATH、快捷方式、会话源与 JSONC 原生配置分别能补漏', () => {
  const h = fixture('discover-evidence-channels');
  fs.mkdirSync(path.join(h, '.cursor', 'projects'), { recursive: true });
  fs.writeFileSync(path.join(h, '.cursor', 'projects', 'a.jsonl'), '{}');
  fs.mkdirSync(path.join(h, '.gemini'), { recursive: true });
  fs.writeFileSync(path.join(h, '.gemini', 'config.jsonc'), '{\n  // native setting\n  "theme": "dark"\n}\n');
  const rows = DISC.detectCandidates({
    home: h, env: {}, platform: 'linux', shortcuts: ['DeepSeek Harness', 'QMind', 'AgentHub', 'Docker'],
    find: (name) => (['codebuddy', 'gemini'].includes(name) ? '/opt/' + name : name === 'cursor' ? '/opt/cursor' : null), registry: [],
  });
  assert.deepEqual(rows.map((r) => r.id).sort(), ['codebuddy', 'cursor', 'deepseek-harness', 'gemini']);
  assert.ok(rows.find((r) => r.id === 'codebuddy').hits.some((x) => x.kind === '可执行'));
  assert.ok(rows.find((r) => r.id === 'deepseek-harness').hits.some((x) => x.kind === '快捷方式'));
  assert.ok(rows.find((r) => r.id === 'cursor').hits.some((x) => x.kind === '目录'));
  assert.ok(rows.every((r) => r.surface), '每个发现项都要标明桌面、CLI 或扩展类型');
});

test('发现：Windows 扫描根与开始菜单从环境变量派生，不写死盘符', () => {
  const h = fixture('discover-win-roots');
  const home = path.join(h, 'home');
  const appData = path.join(h, 'roaming');
  const local = path.join(h, 'local');
  const programFiles = path.join(h, 'custom-program-files');
  const programData = path.join(h, 'custom-program-data');
  fs.mkdirSync(path.join(programFiles, 'EnvAgent', 'sessions'), { recursive: true });
  fs.writeFileSync(path.join(programFiles, 'EnvAgent', 'sessions', 'a.jsonl'), '{}');
  const rows = DISC.scanHosts({ home, env: { APPDATA: appData, LOCALAPPDATA: local, ProgramFiles: programFiles }, platform: 'win32', knownPaths: [] });
  assert.ok(rows.some((r) => r.label === 'EnvAgent'), 'ProgramFiles 环境变量指向的安装根要能扫到');
  const menu = path.join(programData, 'Microsoft', 'Windows', 'Start Menu', 'Programs');
  fs.mkdirSync(menu, { recursive: true });
  fs.writeFileSync(path.join(menu, 'MenuAgent.lnk'), 'fixture');
  const names = DISC.startMenuShortcuts({ env: { ProgramData: programData }, platform: 'win32' });
  assert.ok(names.includes('MenuAgent'), 'ProgramData 环境变量指向的开始菜单要能读到');
  assert.doesNotMatch(fs.readFileSync(new URL('../src/discover.mjs', import.meta.url), 'utf8'), /C:\\ProgramData|D:\\Program Files/, 'Windows 根路径不许写死盘符');
});

test('状态：服务端只输出有本体证据的宿主，接入痕迹仍可单独诊断', async () => {
  const { statusSnapshot } = await import('../src/status.mjs');
  const root = fixture('status-discovery');
  const home = fixture('status-discovery-home');
  const cn = path.join(home, '.qoder-cn');
  const env = {
    APPDATA: path.join(home, 'AppData', 'Roaming'),
    LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    ProgramData: path.join(home, 'ProgramData'),
    QODER_CONFIG_DIR: path.join(home, 'no-qoder'),
    QODER_CN_CONFIG_DIR: cn,
    CLAUDE_CONFIG_DIR: path.join(home, 'no-claude'),
    WORKBUDDY_CONFIG_DIR: path.join(home, 'no-workbuddy'),
    OPENCODE_CONFIG_DIR: path.join(home, 'no-opencode'),
    CODEX_HOME: path.join(home, 'no-codex'),
    CONVLEDGER_OPENCODE_DB: path.join(home, 'no-opencode.db'),
  };
  fs.mkdirSync(path.join(cn, 'skills', 'convledger'), { recursive: true });
  fs.mkdirSync(path.join(env.QODER_CONFIG_DIR, 'projects'), { recursive: true });
  fs.writeFileSync(path.join(cn, 'settings.json'), JSON.stringify({ hooks: { Stop: [{ hooks: [{ command: 'node ledger-brief.mjs' }] }] } }));
  const snap = statusSnapshot(root, { home, env, force: true, running: {}, find: () => null, shortcuts: [], registry: [] });
  assert.ok(!snap.hosts.some((h) => h.id === 'qoder-cn'), 'Qoder CN 只有接入痕迹时不许进入看板宿主列表');
  assert.ok(!snap.hosts.some((h) => h.id === 'qoder'), '空 projects 目录不证明 Qoder 已安装');
  const cnRow = snap.discovered.adapted.find((h) => h.id === 'qoder-cn');
  assert.equal(cnRow.found, false);
  assert.equal(cnRow.configured, true, '已写入配置与未安装要分开保留，便于诊断');
  assert.ok(snap.hosts.every((h) => h.hostFound && h.installHits.length > 0), '可见宿主每张卡都必须带安装证据');
});

test('实时 Agent：卸载立即从列表消失，连接态看当前证据不看旧回执', async () => {
  const base = fixture('live-agents');
  const root = path.join(base, 'store');
  const home = path.join(base, 'home');
  fs.mkdirSync(root, { recursive: true });
  const codex = path.join(home, '.codex');
  fs.mkdirSync(path.join(codex, 'sessions'), { recursive: true });
  fs.writeFileSync(path.join(codex, 'sessions', 'a.jsonl'), '{}');
  fs.writeFileSync(path.join(codex, 'hooks.json'), JSON.stringify({ hooks: { Stop: [{ hooks: [{ command: 'node tool/bin/ledger-brief.mjs' }] }] } }));
  fs.writeFileSync(path.join(codex, 'config.toml'), '[mcp_servers.convledger]\ncommand = "node"\n');
  const exe = path.join(base, 'bin', 'codex.exe');
  fs.mkdirSync(path.dirname(exe), { recursive: true });
  fs.writeFileSync(exe, 'fake');
  const env = {
    APPDATA: path.join(home, 'AppData', 'Roaming'), LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    ProgramData: path.join(home, 'ProgramData'), CODEX_HOME: codex,
    QODER_CONFIG_DIR: path.join(home, 'no-qoder'), QODER_CN_CONFIG_DIR: path.join(home, 'no-qoder-cn'),
    CLAUDE_CONFIG_DIR: path.join(home, 'no-claude'), WORKBUDDY_CONFIG_DIR: path.join(home, 'no-workbuddy'),
    OPENCODE_CONFIG_DIR: path.join(home, 'no-opencode'), CONVLEDGER_OPENCODE_DB: path.join(home, 'no-opencode.db'),
  };
  const skillDir = skillTargets({ home, env }).find((t) => t.client === 'codex')?.dir;
  assert.ok(skillDir, 'Skill 落点要能按家取到');
  fs.mkdirSync(skillDir, { recursive: true });
  fs.writeFileSync(path.join(skillDir, 'SKILL.md'), '# convledger');
  const { recordIntegrationReceipt } = await import('../src/integration-state.mjs');
  recordIntegrationReceipt(root, {
    host: 'codex', action: 'connect', state: 'failed',
    steps: [{ name: 'Hook', layer: 'Hook', script: 'x', ok: false, exitCode: 1, output: '旧失败' }],
  });
  const find = (n) => (n === 'codex' ? exe : null);
  const registry = [{ name: 'Codex', publisher: 'OpenAI', installLocation: base, uninstallString: `"${exe}"` }];
  const first = liveAgentSnapshot(root, { home, env, now: 1000, find, registry, shortcuts: [], running: {} });
  const codexRow = first.hosts.find((h) => h.id === 'codex');
  assert.ok(codexRow, '本机装着 Codex 就要出现在实时列表');
  assert.equal(codexRow.state, 'installed', '当前三层证据齐全就是已连接——旧失败回执不许压住');
  assert.equal(codexRow.lastOperation.state, 'failed', '最近一次操作失败仍要单独展示，便于重试');
  // 模拟卸载：本体目录、PATH 可执行与注册表证据同时消失。
  fs.rmSync(codex, { recursive: true, force: true });
  fs.rmSync(exe, { force: true });
  const second = liveAgentSnapshot(root, { home, env, now: 2000, find: () => null, registry: [], shortcuts: [], running: {} });
  assert.ok(!second.hosts.some((h) => h.id === 'codex'), '卸载后 Codex 必须立刻从看板列表消失');
  assert.ok(!second.discovered.adapted.some((r) => r.id === 'codex' && r.found), '已适配家不能靠持久证据留在本机列表');
});

test('本机 Agent 存在口径：配置/会话残留不算装，快捷方式目标没了也不算装', async () => {
  const base = fixture('agent-body-evidence');
  const home = path.join(base, 'home');
  const root = path.join(base, 'store');
  const env = {
    APPDATA: path.join(home, 'AppData', 'Roaming'), LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    ProgramData: path.join(home, 'ProgramData'), CODEX_HOME: path.join(home, '.codex'),
    QODER_CONFIG_DIR: path.join(home, 'no-qoder'), QODER_CN_CONFIG_DIR: path.join(home, 'no-qoder-cn'),
    CLAUDE_CONFIG_DIR: path.join(home, 'no-claude'), WORKBUDDY_CONFIG_DIR: path.join(home, 'no-workbuddy'),
    OPENCODE_CONFIG_DIR: path.join(home, 'no-opencode'), CONVLEDGER_OPENCODE_DB: path.join(home, 'no-opencode.db'),
  };
  // 1) 已适配家只剩配置与会话痕迹：不进看板。
  const ghost = path.join(home, '.codex');
  fs.mkdirSync(path.join(ghost, 'sessions'), { recursive: true });
  fs.writeFileSync(path.join(ghost, 'sessions', 'a.jsonl'), '{}');
  fs.writeFileSync(path.join(ghost, 'hooks.json'), JSON.stringify({ hooks: { Stop: [{ hooks: [{ command: 'node x.mjs' }] }] } }));
  const residual = liveAgentSnapshot(root, { home, env, now: 1000, find: () => null, registry: [], shortcuts: [], running: {} });
  assert.ok(!residual.hosts.some((h) => h.id === 'codex'), '只剩配置/会话时 Codex 不该出现——卸载残留不是本机 Agent');

  // 2) 候选家靠快捷方式：目标还在就算装，目标删了立刻消失。
  const exe = path.join(base, 'bin', 'doubao.exe');
  fs.mkdirSync(path.dirname(exe), { recursive: true });
  fs.writeFileSync(exe, 'fake');
  const withTarget = liveAgentSnapshot(root, { home, env, now: 2000, find: () => null, registry: [], shortcuts: [{ name: '豆包', target: exe }], running: {} });
  assert.ok(withTarget.discovered.candidates.some((c) => c.id === 'doubao'), '快捷方式目标还在，豆包应被检出');
  fs.rmSync(exe, { force: true });
  const removed = liveAgentSnapshot(root, { home, env, now: 3000, find: () => null, registry: [], shortcuts: [{ name: '豆包', target: path.join(base, 'bin', 'gone.exe') }], running: {} });
  assert.ok(!removed.discovered.candidates.some((c) => c.id === 'doubao'), '快捷方式目标已删就是卸载残留，豆包必须消失');
});

test('D1.4 接入回执：原子持久化、保留步骤与退出码，敏感输出脱敏并限长', async () => {
  const { recordIntegrationReceipt, latestIntegrationReceipt, integrationReceiptsFile } = await import('../src/integration-state.mjs');
  const base = fixture('d14-receipts');
  const root = path.join(base, 'store');
  fs.mkdirSync(root, { recursive: true });
  const receipt = recordIntegrationReceipt(root, {
    host: 'qoder-cn', client: 'qoder-cn', action: 'mcp', state: 'failed',
    steps: [{
      name: 'MCP', layer: 'MCP', script: 'tool/hooks/install.mjs', ok: false, exitCode: 1,
      output: '\u001b[31mfailed\u001b[0m Bearer topsecret ?token=querysecret api_key=assignsecret https://u:p@example.test/x\n' + 'x'.repeat(5000),
      error: 'password=hunter2',
    }],
  });
  assert.ok(receipt.operationId && receipt.startedAt && receipt.finishedAt, '回执必须有操作 id 与起止时间');
  assert.equal(receipt.steps[0].exitCode, 1);
  assert.equal(receipt.steps[0].outputTruncated, true);
  assert.ok(receipt.steps[0].output.length <= 4000, '步骤输出必须有上限');
  const raw = fs.readFileSync(integrationReceiptsFile(root), 'utf8');
  for (const secret of ['topsecret', 'querysecret', 'assignsecret', 'u:p@', 'hunter2']) assert.ok(!raw.includes(secret), `回执不得落盘敏感值 ${secret}`);
  assert.deepEqual(latestIntegrationReceipt(root, 'qoder-cn'), receipt, '写后要能原样读回');
  assert.deepEqual(fs.readdirSync(path.dirname(integrationReceiptsFile(root))).filter((f) => f.endsWith('.tmp')), [], '原子写不得遗留临时文件');
  recordIntegrationReceipt(root, { host: 'qoder', action: 'hooks', state: 'success', steps: [] });
  assert.equal(latestIntegrationReceipt(root, 'qoder-cn').operationId, receipt.operationId, '不同宿主的回执不能互相覆盖');
});

test('D1.4 六态契约：失败优先于版本，缺 MCP 是 partial，版本落后压过层证据', async () => {
  const { deriveHostState, HOST_STATES, HOST_STATE_LABELS } = await import('../src/integration-state.mjs');
  const layers = { hooks: { installed: true }, mcp: { installed: true }, skill: { installed: true } };
  const required = ['hooks', 'mcp', 'skill'];
  assert.deepEqual(HOST_STATES, ['off', 'partial', 'installed', 'failed', 'outdated', 'running-old']);
  assert.equal(HOST_STATE_LABELS.installed, '已连接');
  assert.equal(deriveHostState({ layers: {}, required }).state, 'off');
  assert.equal(deriveHostState({ layers: { ...layers, mcp: { installed: false } }, required }).state, 'partial');
  assert.equal(deriveHostState({ layers, required }).state, 'partial', '只有磁盘证据、没有成功回执不能称已连接');
  assert.equal(deriveHostState({ layers: {}, required, version: { state: 'outdated', detail: '水位旧' } }).state, 'outdated', '版本态仍按冻结优先级压过层证据');
  const success = { state: 'success', steps: [] };
  assert.equal(deriveHostState({ layers, required, receipt: success }).state, 'installed');
  assert.equal(deriveHostState({ layers, required, receipt: success, version: { state: 'outdated', detail: '水位旧' } }).state, 'outdated');
  assert.equal(deriveHostState({ layers, required, receipt: success, version: { state: 'running-old', detail: 'Hub 旧' } }).state, 'running-old');
  const failed = { state: 'failed', steps: [{ name: 'MCP', ok: false, exitCode: 7 }] };
  const bad = deriveHostState({ layers, required, receipt: failed, version: { state: 'running-old' } });
  assert.equal(bad.state, 'failed', '最近一次操作失败必须最优先');
  assert.match(bad.detail, /MCP.*7/, '失败态要带步骤与退出码');
});

test('D1.4 MCP 操作：失败入回执、修复后重试成功，安装与摘除都不改 Hooks', async () => {
  const { runIntegration, statusEnvironment } = await import('../src/status.mjs');
  const { latestIntegrationReceipt } = await import('../src/integration-state.mjs');
  const base = fixture('d14-mcp-retry');
  const root = path.join(base, 'store');
  const home = path.join(base, 'home');
  const conf = path.join(home, '.qoder-cn');
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(conf, { recursive: true });
  const file = path.join(conf, 'settings.json');
  fs.writeFileSync(file, '{ invalid json', 'utf8');
  const opts = { root, home, env: statusEnvironment({ QODER_CN_CONFIG_DIR: conf }), repo: path.resolve(tools, '..') };
  const failed = runIntegration('qoder-cn', 'mcp', opts);
  assert.equal(failed.ok, false);
  assert.equal(failed.state, 'failed');
  assert.equal(failed.persisted, true);
  assert.equal(failed.steps[0].exitCode, 1, 'MCP 安装失败不能仍退出 0');
  assert.equal(latestIntegrationReceipt(root, 'qoder-cn').state, 'failed');
  assert.equal(fs.readFileSync(file, 'utf8'), '{ invalid json', '失败不能覆盖坏配置');

  const hooks = { Stop: [{ hooks: [{ command: 'node keep-me.mjs' }] }] };
  fs.writeFileSync(file, JSON.stringify({ hooks, custom: { keep: true } }), 'utf8');
  const recovered = runIntegration('qoder-cn', 'mcp', opts);
  assert.equal(recovered.ok, true, recovered.persistenceError || recovered.steps.map((s) => s.output).join('\n'));
  assert.equal(latestIntegrationReceipt(root, 'qoder-cn').state, 'success');
  let config = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(config.mcpServers.convledger, 'MCP 重试后应注册成功');
  assert.deepEqual(config.hooks, hooks, 'MCP-only 安装不得重写 Hooks');
  assert.deepEqual(config.custom, { keep: true }, 'MCP-only 安装不得覆盖其他配置');

  const removed = runIntegration('qoder-cn', 'mcp-remove', opts);
  assert.equal(removed.ok, true);
  config = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(config.mcpServers?.convledger, undefined);
  assert.deepEqual(config.hooks, hooks, 'MCP-only 摘除不得重写 Hooks');
  assert.deepEqual(config.custom, { keep: true });
});

test('D1.4 断开：Hook 配置缺失时仍摘除独立 MCP 文件，不写假成功回执', async () => {
  const { runIntegration, statusEnvironment } = await import('../src/status.mjs');
  const { latestIntegrationReceipt } = await import('../src/integration-state.mjs');
  const base = fixture('d14-disconnect-independent-mcp');
  const root = path.join(base, 'store');
  const home = path.join(base, 'home');
  const conf = path.join(home, '.workbuddy');
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(conf, { recursive: true });
  const mcpFile = path.join(conf, 'mcp.json');
  fs.writeFileSync(mcpFile, JSON.stringify({ mcpServers: { convledger: { command: 'node' }, other: { command: 'keep' } }, custom: true }));
  const opts = { root, home, env: statusEnvironment({ WORKBUDDY_CONFIG_DIR: conf }), repo: path.resolve(tools, '..') };
  const result = runIntegration('workbuddy', 'disconnect', opts);
  assert.equal(result.ok, true, result.steps.map((s) => s.output).join('\n'));
  assert.equal(fs.existsSync(path.join(conf, 'settings.json')), false, '断开不应创建缺失的 Hook 配置');
  const config = JSON.parse(fs.readFileSync(mcpFile, 'utf8'));
  assert.equal(config.mcpServers?.convledger, undefined, '独立 MCP 文件里的本工具条目必须摘除');
  assert.deepEqual(config.mcpServers.other, { command: 'keep' }, '别人的 MCP 条目必须保留');
  assert.equal(config.custom, true, '其他顶层配置必须保留');
  assert.equal(latestIntegrationReceipt(root, 'workbuddy').state, 'success');
});

test('D1.4 真实接入证据：Hook 与 Skill 齐全但缺 MCP 时仍为 partial，功能表使用临时 HOME', async () => {
  const { integrationEvidence } = await import('../src/status.mjs');
  const { deriveHostState } = await import('../src/integration-state.mjs');
  const base = fixture('d14-evidence');
  const root = path.join(base, 'store');
  const home = path.join(base, 'home');
  const conf = path.join(home, '.qoder-cn');
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(path.join(conf, 'skills', 'convledger'), { recursive: true });
  fs.writeFileSync(path.join(conf, 'settings.json'), JSON.stringify({ hooks: { Stop: [{ hooks: [{ command: 'node ledger-brief.mjs' }] }] } }));
  fs.writeFileSync(path.join(conf, 'skills', 'convledger', 'SKILL.md'), '# fixture\n');
  const env = { QODER_CN_CONFIG_DIR: conf };
  const evidence = integrationEvidence({ root, home, env });
  const ev = evidence['qoder-cn'];
  assert.equal(ev.hooks.installed, true);
  assert.equal(ev.skill.installed, true);
  assert.equal(ev.mcp.installed, false);
  assert.equal(deriveHostState({ layers: ev, required: ['hooks', 'mcp', 'skill'] }).state, 'partial');
  const features = buildFeatures({ root, home, env });
  assert.match(features.features.find((f) => f.id === 'hooks').detail, /1\/6 家/);
  assert.match(features.features.find((f) => f.id === 'skill').detail, /1\/6 家/);
});

test('D1.4 显式连接：配置根缺失时创建并真实接入，不再跳过却报成功', async () => {
  const { runIntegration, statusEnvironment, integrationEvidence } = await import('../src/status.mjs');
  const base = fixture('d14-ensure-config');
  const root = path.join(base, 'store');
  const home = path.join(base, 'home');
  const conf = path.join(home, '.qoder');
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  const env = statusEnvironment({ QODER_CONFIG_DIR: conf });
  const result = runIntegration('qoder', 'connect', { root, home, env, repo: path.resolve(tools, '..') });
  assert.equal(result.ok, true, result.steps.map((s) => s.output).join('\n'));
  const evidence = integrationEvidence({ root, home, env }).qoder;
  assert.equal(evidence.hooks.installed, true, '显式连接必须创建配置根并写入 Hook');
  assert.equal(evidence.mcp.installed, true, '显式连接必须注册 MCP');
  assert.equal(evidence.skill.installed, true, '显式连接必须安装 Skill');
});

test('D1.4 状态缓存：store、HOME 与宿主配置环境共同隔离，同作用域复用', async () => {
  const { statusSnapshot, statusScope, invalidateStatusCache } = await import('../src/status.mjs');
  const base = fixture('d14-status-scope');
  const root = path.join(base, 'store');
  const home = path.join(base, 'home');
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  invalidateStatusCache();
  const env = { QODER_CN_CONFIG_DIR: path.join(home, 'a') };
  const opts = { home, env, now: Date.parse('2026-11-30T12:00:00Z'), running: {}, library: { groups: [] } };
  const first = statusSnapshot(root, { ...opts, force: true });
  assert.equal(statusSnapshot(root, opts), first, '同作用域 TTL 内必须复用缓存');
  const changedEnv = statusSnapshot(root, { ...opts, env: { ...env, QODER_CN_CONFIG_DIR: path.join(home, 'b') } });
  assert.notEqual(changedEnv, first, '宿主配置目录变化不能读到旧状态');
  const changedHome = statusSnapshot(root, { ...opts, home: path.join(base, 'other-home') });
  assert.notEqual(changedHome, first, 'HOME 变化不能读到旧状态');
  assert.equal(statusScope(root, opts), statusScope(path.join(root, 'nested', '..'), opts), '规范化 store root 必须同作用域');
  assert.notEqual(statusScope(path.join(base, 'other-store'), opts), statusScope(root, opts));
});

test('D1.4 App 磁盘快照：schema 2 且只回同 HOME/配置作用域', async () => {
  const { writeAppSnapshot, readAppSnapshot } = await import('../src/refresh.mjs');
  const base = fixture('d14-app-scope');
  const root = path.join(base, 'store');
  const home = path.join(base, 'home');
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(home, { recursive: true });
  const env = { QODER_CN_CONFIG_DIR: path.join(home, 'a') };
  writeAppSnapshot(root, { status: { hosts: [] }, sessions: { groups: [] }, revision: 'r1', home, env });
  const same = readAppSnapshot(root, { home, env });
  assert.equal(same.schema, 2);
  assert.equal(same.revision, 'r1');
  assert.equal(readAppSnapshot(root, { home, env: { ...env, QODER_CN_CONFIG_DIR: path.join(home, 'b') } }), null, '配置作用域不同必须冷开');
  assert.equal(readAppSnapshot(root, { home: path.join(base, 'other-home'), env }), null, 'HOME 不同必须冷开');
});

test('D1.4 宿主卡 UI：服务端六态、常驻失败回执与重试，不再本地乐观覆盖', () => {
  const js = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(js, /\b(?:MCP_LOCAL|SKILL_LOCAL|HOOK_LOCAL|mcpOverride|skillOverride|hookOverride)\b/, '接入状态不能由前端本地布尔值乐观改写');
  for (const state of ['partial', 'installed', 'failed', 'outdated', 'running-old']) assert.match(js, new RegExp(`['\"]?${state}['\"]?:`), `宿主卡缺六态 ${state}`);
  assert.match(js, /function operationReceipt\(card, receipt\)/, '每张宿主卡要能渲染持久回执');
  assert.match(js, /重试此操作/, '失败回执要提供原操作重试');
  assert.match(js, /h\.stateDetail/, '状态详情要进入卡片提示');
  assert.match(js, /!h\.state \|\| h\.state === 'installed'/, '汇总已连接必须要求服务端状态健康');
  assert.ok(js.indexOf('operationReceipt(card, res)') > 0 && js.indexOf('operationReceipt(card, res)') < js.indexOf('load(true);', js.indexOf('operationReceipt(card, res)')), '操作完成后必须先落服务端回执再强制刷新快照');
});

test('活动表：追加/去重/过期/损坏行，供看板顶部轮播细化', async () => {
  const { writeActivity, readActivities, activityFile, ACTIVITY_KEEP } = await import('../src/activity.mjs');
  const root = fixture('activity-log');
  const now = Date.now();
  assert.equal(writeActivity({ toolRoot: root, now, kind: 'closeout', host: 'workbuddy', detail: '用户画像', session: 'abc12345' }).ok, true);
  assert.equal(writeActivity({ toolRoot: root, now: now + 1000, kind: 'worker', detail: '正在更新面板' }).ok, true);
  // 同类同 host 同 detail 再写一条：读的时候按最新去重，只留一条
  writeActivity({ toolRoot: root, now: now + 2000, kind: 'closeout', host: 'workbuddy', detail: '用户画像', session: 'abc12345' });
  const rows = readActivities({ toolRoot: root, now: now + 3000 });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].kind, 'closeout', '最新一条在前');
  assert.equal(rows[0].host, 'workbuddy');
  assert.equal(rows[0].detail, '用户画像');
  // 过期：超过 TTL 的活动不算「正在做」
  assert.deepEqual(readActivities({ toolRoot: root, now: now + 11 * 60 * 1000 }), []);
  // 非法 kind 不写；读不到文件回空；坏行跳过
  assert.equal(writeActivity({ toolRoot: root, now, kind: 'bogus' }).ok, false);
  assert.deepEqual(readActivities({ toolRoot: fixture('activity-empty') }), []);
  fs.appendFileSync(activityFile(root), 'not-json\n');
  assert.equal(readActivities({ toolRoot: root, now: now + 3000 }).length, 2, '坏行不影响正常活动');
  // 容量保护：写超过上限条，文件行数不超过 KEEP
  for (let i = 0; i < ACTIVITY_KEEP + 10; i++) writeActivity({ toolRoot: root, now: now + 3000 + i, kind: 'worker', detail: 'step' + i });
  const lines = fs.readFileSync(activityFile(root), 'utf8').trim().split('\n');
  assert.ok(lines.length <= ACTIVITY_KEEP, '活动表只保留最近 N 条');
  // 补账结束要当场撤掉自己的「正在补 X」，不能靠 10 分钟 TTL 慢慢过期；只清自己 session。
  const { clearActivities } = await import('../src/activity.mjs');
  const solo = fs.mkdtempSync(path.join(os.tmpdir(), 'activity-clear-'));
  try {
    writeActivity({ toolRoot: solo, now, kind: 'closeout', host: 'qoder', detail: '用户画像', session: 'mine' });
    writeActivity({ toolRoot: solo, now, kind: 'closeout', host: 'claude-code', detail: '阶段', session: 'other' });
    assert.equal(clearActivities({ toolRoot: solo, session: 'mine' }).removed, 1);
    const left = readActivities({ toolRoot: solo, now });
    assert.equal(left.length, 1, '别的会话活动不能被清掉');
    assert.equal(left[0].host, 'claude-code');
    assert.equal(clearActivities({ toolRoot: solo, session: 'mine' }).removed, 0, '重复清理幂等');
  } finally { fs.rmSync(solo, { recursive: true, force: true }); }
  // 守住注入口：合成会话绝不能写进真实 tool/out/activity.jsonl 冒充「正在补」。
  const autoSrc = fs.readFileSync(new URL('../src/closeout-auto.mjs', import.meta.url), 'utf8');
  assert.match(autoSrc, /activityRoot = TOOL/, '活动表根必须可注入');
  assert.match(autoSrc, /clearActivities\(\{ toolRoot: activityRoot, session: sessionId \}\)/, '补账结束必须撤掉本会话活动');
});

test('看板顶部：旋转圈轮播细文案（看板步骤 + 宿主补账）', () => {
  const appJs = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  const appHtml = fs.readFileSync(new URL('../web/app.html', import.meta.url), 'utf8');
  const block = appJs.slice(appJs.indexOf('var JOB_LABEL'), appJs.indexOf('function render(st, sess)'));
  assert.match(appHtml, /id="updatingText"/, '旋转圈要有可替换的文案节点');
  assert.match(block, /status: '正在更新面板'/, '看板刷新步骤要有中文文案');
  assert.match(block, /sweep: '正在自动建账'/, '建账步骤要有文案');
  assert.match(block, /正在补/, '宿主补账要有「正在补」文案');
  assert.match(block, /hostLabel\(st, a\.host\)/, '活动要带宿主名');
  assert.match(block, /setInterval/, '多条活动要轮播');
  assert.match(block, /3000/, '每条轮播 3 秒');
});

test('活动表：worker 在飞 job 暴露给 status.json', async () => {
  const { createRefresh } = await import('../src/refresh.mjs');
  const r = createRefresh();
  assert.deepEqual(r.runningJobs(), [], '刚创建不该有在飞 job');
  r.stop();
});

test('发现：已适配家的配置目录与 Docker 容器不再当疑似新家', () => {
  const h = fixture('discover-dedupe');
  const mk = (p, files = []) => {
    fs.mkdirSync(p, { recursive: true });
    for (const f of files) { fs.mkdirSync(path.dirname(path.join(p, f)), { recursive: true }); fs.writeFileSync(path.join(p, f), '{}'); }
  };
  mk(path.join(h, '.claude', 'projects'), ['a.jsonl']);       // 已适配家
  mk(path.join(h, '.codex', 'sessions'), ['a.jsonl']);        // 已适配家
  mk(path.join(h, 'Docker', 'tasks'), ['1.json']);            // 容器任务，不是会话
  mk(path.join(h, 'realagent', 'sessions'), ['a.jsonl']);     // 真新家
  const rows = DISC.scanHosts({ home: h, env: {}, platform: 'linux', knownPaths: [] });
  assert.deepEqual(rows.map((r) => r.label), ['realagent'], '已适配家与 Docker 不列；只留真疑似');
});

test('MCP 检查覆盖全部宿主：每家用自己的注册位，不许回落 Qoder 路径', () => {
  const src = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  const feat = src('../src/features.mjs');
  const stat = src('../src/status.mjs');
  // features 状态条：8 家都要在检查表里，且各自指向自己的文件
  for (const [name, file] of [
    ['Qoder', '.qoder'],
    ['Qoder CN', '.qoder-cn'],
    ['Claude', '.claude.json'],
    ['WorkBuddy', 'mcp.json'],
    ['OpenCode', 'opencode.jsonc'],
    ['Codex', 'config.toml'],
    ['Trae CN', 'Trae CN'],
    ['CodeBuddy', '.codebuddy.json'],
  ]) {
    assert.ok(feat.includes(`['${name}',`), `features MCP 检查表缺 ${name}`);
    assert.ok(feat.includes(file), `features MCP 检查表缺 ${name} 的注册位 ${file}`);
  }
  assert.match(feat, /全部宿主的真实注册位都要查/, '检查口径注释要写清不留回落');
  // status.mjs 的 mcpOf：八家分派齐全，不能再把 qoder-cn/trae-cn/codebuddy 落到 Qoder settings.json
  for (const id of ['qoder-cn', 'trae-cn', 'codebuddy', 'workbuddy', 'opencode', 'codex', 'claude-code']) {
    assert.match(stat, new RegExp(`id === '${id}'`), `mcpOf 缺 ${id} 的独立注册位`);
  }
  assert.match(stat, /不能把 qoder-cn \/ trae-cn \/ codebuddy 都回落到 Qoder 的 settings\.json/, 'status 检查口径注释要写清');
  assert.match(stat, /QODER_CN_CONFIG_DIR[\s\S]{0,120}\.qoder-cn/, 'Qoder CN 用独立配置目录');
  assert.match(stat, /CODEBUDDY_HOME[\s\S]{0,80}\.codebuddy\.json/, 'CodeBuddy 用 ~/.codebuddy.json');
  assert.match(stat, /Trae CN['"], 'User', 'mcp\.json/, 'Trae CN 用 %APPDATA%/Trae CN/User/mcp.json');
});

test('RULES §17：全局生效——运行逻辑不绑死本机，后台功能前台可见', () => {
  const src = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  // 1. 运行逻辑里不许出现绑死本机用户名/盘符/仓库路径的硬编码。
  //    只扫真正会执行的代码；文档/PRD/out 派生是历史事实记录，豁免。
  const runtime = [
    '../src/llm.mjs', '../src/map.mjs', '../src/cli.mjs', '../src/closeout-auto.mjs',
    '../src/features.mjs', '../src/status.mjs', '../src/setup.mjs', '../src/discover.mjs',
    '../hooks/install.mjs', '../web/app.js',
  ];
  const machineBound = /C:\\Users\\|C:\/Users\/|D:\\mycode|D:\/mycode|D:\\tools|D:\/tools/;
  for (const p of runtime) {
    const text = src(p);
    const bad = text.split(/\r?\n/).filter((l) => machineBound.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l));
    assert.equal(bad.length, 0, `${p} 有绑死本机的运行逻辑：${bad[0]?.slice(0, 120) ?? ''}`);
  }
  // 2. codex-hook.cmd 必须由安装器运行时生成（process.execPath + SCRIPT），不把死路径提交进仓库。
  const hooks = src('../hooks/install.mjs');
  assert.match(hooks, /fs\.writeFileSync\(wrap,[\s\S]{0,160}\$\{process\.execPath\}[\s\S]{0,120}\$\{SCRIPT\}/,
    'codex wrapper 必须按运行时路径生成');
  // 3. 后台功能前台必须可见：模型目录刷新 + 便宜模型策略 + 弃用，三样都能在页面读到。
  //    2026-12-05 设置页重排把旧的「后台模型策略」整行拆成 hero 组件，断言跟着钉住新组件。
  const app = src('../web/app.js');
  const map = src('../src/map.mjs');
  assert.match(map, /refreshCatalog/, 'hub 要提供模型目录刷新入口');
  assert.match(map, /catalogRefreshedAt/, 'hub 要返回目录刷新时间');
  assert.match(map, /modelGone/, 'hub 要返回当前模型是否已下线');
  assert.match(app, /refreshCatalog/, '页面要能触发模型目录刷新');
  // 便宜模型策略：hero 徽章 + 后台实际模型 + 策略标签 + tooltip 里的排除旗舰说明
  assert.match(app, /ovbadge/, '总览要有后台状态徽章（已接入 / 已停止）');
  assert.match(app, /backgroundModel/, '总览要显示后台实际在用的模型');
  assert.match(app, /已显式恢复|免费或低价/, '总览要标出当前模型是显式恢复还是免费低价');
  assert.match(app, /默认排除 Pro \/ Ultra \/ Max \/ K3 等旗舰/, 'tooltip 要说清便宜模型策略排除了旗舰');
  // 弃用 / 下线：当前模型下线时徽章显示「后台已停止」，tooltip 说明弃用模型先剔掉、不降级
  assert.match(app, /d\.modelGone/, '页面要读 modelGone 判断当前模型是否下线');
  assert.match(app, /后台已停止/, '模型下线要在总览如实显示后台已停止');
  assert.match(app, /你弃用的模型先剔掉/, 'tooltip 要说清弃用的模型会被剔除');
  // 4. 刷新是底层通用实现：按当前端点重探，不写死 Magpie / 某台机器。
  const llm = src('../src/llm.mjs');
  assert.match(llm, /export async function refreshModelCatalog/, '刷新必须是底层函数');
  assert.match(llm, /probeEndpoints\(String\(cfg\.apiKey/, '刷新按当前配置的端点与 key 重探');
  assert.match(llm, /catalogRefreshedAt/, '刷新要留时间戳');
  assert.match(llm, /currentGone/, '刷新要报告当前模型是否下线，而不是静默改用户选择');
});

test('Qoder CN 适配：会话源、hooks、Skill、MCP 与去重', () => {
  const src = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  assert.match(src('../src/setup.mjs'), /id: 'qoder-cn'[\s\S]{0,160}QODER_CN_CONFIG_DIR[\s\S]{0,100}\.qoder-cn[\s\S]{0,60}\/projects/, 'Qoder CN 要作为独立会话源登记');
  const hooks = src('../hooks/install.mjs');
  assert.match(hooks, /'qoder-cn'[\s\S]{0,200}QODER_CN_CONFIG_DIR/, 'hooks 安装目标指向 ~/.qoder-cn');
  assert.match(hooks, /client === 'qoder-cn'[\s\S]{0,140}settings\.json/, 'MCP 注册到 Qoder CN 的 settings.json');
  assert.match(src('../skill/install.mjs'), /client: 'qoder-cn'[\s\S]{0,80}qoderCnDir/, 'Skill 安装到 ~/.qoder-cn/skills');
  assert.match(src('../src/discover.mjs'), /\['\.qoder', '\.qoder-cn'/, '.qoder-cn 不再列成疑似新家');
  assert.match(src('../src/cli.mjs'), /\['qoder', 'qoder-cn', 'claude-code'\]/, 'setup 的 MCP 计划包含 Qoder CN');
  assert.match(src('../web/app.js'), /'qoder-cn': 'Qoder CN'/, '看板宿主名映射包含 Qoder CN');
  assert.match(src('../src/connection.mjs'), /id: 'qoder-cn', label: 'Qoder CN'/, '连接状态要统计 Qoder CN hooks');
});

// 2026-11-28 桌面端两修：托盘只唤起可见窗；错题页随窗口缩放不溢出。
test('托盘单击只聚焦可见应用窗，不恢复停泊的热窗（黑窗回归）', () => {
  const src = fs.readFileSync(new URL('../tray.ps1', import.meta.url), 'utf8');
  const show = (src.match(/function Show-App \{[\s\S]*?\n\}/) || [''])[0];
  assert.ok(show, 'Show-App 函数找不到了');
  assert.match(show, /Only a VISIBLE window is a real board/, '要写明只有可见窗才是真看板');
  assert.match(show, /\$visible = @\(\$wins \| Where-Object \{ \$\_\.Visible \}\)/, '必须先过滤出可见窗');
  assert.match(show, /foreach \(\$w in \$wins\) \{\s*\n\s*if \(-not \$w\.Visible\)/, '停泊的隐藏窗要逐个关掉');
  assert.doesNotMatch(show, /ShowWindowAsync\(\$h, 5\)/, '不许再把隐藏热窗显示出来（旧 token = 黑窗）');
  const start = (src.match(/function Start-App \{[\s\S]*?\n\}/) || [''])[0];
  assert.match(start, /@\(AppWindows\)\.Count -gt 0/, 'Start-App 要等旧窗关掉再开，避免双窗');
});

test('错题页随应用窗缩放：网格列可收缩、作用域限本页、字号按宽度 clamp', () => {
  const css = fs.readFileSync(new URL('../web/app.css', import.meta.url), 'utf8');
  assert.match(css, /\.mgrid \{ display: grid; grid-template-columns: minmax\(0, 1fr\)/, '错题网格列必须可收缩，否则长原文会把整页撑爆');
  assert.match(css, /#view-mistakes \.panel \{ min-width: 0; max-width: 100%; overflow-x: clip; \}/, '错题页 panel 要在自己的作用域里收进容器，不动通用 .panel');
  assert.match(css, /\.mtitle \{ flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis/, '长标题窄窗 ellipsis 不能整行撑爆');
  const mmeta = (css.match(/\.mmeta \{[^}]*\}/) || [''])[0];
  assert.match(mmeta, /flex-wrap: wrap/, '元信息要换行');
  assert.match(mmeta, /font-size: clamp\(/, '元信息字号要随宽度缩');
  assert.match(css, /\.mops \{ display: flex; flex-wrap: wrap;/, '操作按钮窄窗要换行');
});

// 2026-11-28 远端更新检测：5s 卡在 git ls-remote 实测 4.4–5.3s 的边界上，三次检查两次误报「远端不可达」。
test('远端更新检测超时留足余量，brief 只读缓存不联网', async () => {
  const { GIT_TIMEOUT_MS } = await import('../src/remote-update.mjs');
  assert.ok(GIT_TIMEOUT_MS >= 15000, `git ls-remote 实测 4.4–5.3s，超时必须 >=15s，收到 ${GIT_TIMEOUT_MS}`);
  const brief = fs.readFileSync(new URL('../hooks/ledger-brief.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(brief, /checkRemote\s*\(/, 'brief 注入路径不能同步联网查远端，否则开场被 git 阻塞');
  assert.match(brief, /remoteUpdateNotice\(\{ toolRoot: TOOL_ROOT \}\)/, 'brief 仍要只读缓存给出新版本提示');
});

// 2026-11-28 远端检查频率：启动（含重启重开）一次 + 之后每小时一次；切回可见只读缓存不联网。
test('远端更新检查频率收敛为启动一次与每小时一次', () => {
  const js = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.match(js, /loadUpdate\(true\); \/\/ 启动 \/ 关窗重开 \/ 机器重启后再开/, '启动与重启必须 force 查一次');
  assert.match(js, /updateLastCheck >= 60 \* 60 \* 1000\) loadUpdate\(true\)/, '每小时才 force 查一次');
  assert.doesNotMatch(js, /updateLastCheck >= 5 \* 60 \* 1000\) loadUpdate\(true\)/, '不许再每 5 分钟联网');
  const vis = (js.match(/document\.addEventListener\('visibilitychange'[\s\S]*?\n  \}\);/) || [''])[0];
  assert.ok(vis, 'visibilitychange 处理器找不到了');
  assert.match(vis, /loadUpdate\(false\)/, '切回可见只读缓存');
  assert.doesNotMatch(vis, /loadUpdate\(true\)/, '切回可见不许联网');
});

// 2026-12-03 工作台「内容与架构」结构化画像：12 章固定大纲、块化排版、来源可回源、注入短包不变。
test('工作台画像：12章固定大纲 + 块化 + 跨项目适配 + 注入短包不变（RULES §3/§16）', async () => {
  const { buildProjectPortrait, PORTRAIT_CHAPTERS } = await import('../src/project-portrait.mjs');
  assert.equal(PORTRAIT_CHAPTERS.length, 12, '画像固定 12 章，不许静默缺章');
  const ids = new Set(PORTRAIT_CHAPTERS.map((c) => c.id));
  assert.equal(ids.size, 12, '章节 id 不许重复');
  for (const need of ['identity', 'boundary', 'status', 'overview', 'modules', 'data', 'interfaces', 'lifecycle', 'capabilities', 'engineering', 'rules', 'gaps']) {
    assert.ok(ids.has(need), `缺章节 ${need}`);
  }
  // 生成器：不读会话正文、不调模型、不写存储（只读文档与源码结构）
  const src = fs.readFileSync(new URL('../src/project-portrait.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /readView|readJsonl|session_v2|llm\.mjs|callLlm/, '画像不许读会话正文或调模型');
  assert.match(src, /PORTRAIT_CHAPTERS/, '章节大纲要来自固定清单');
  assert.match(src, /roleSource|chapterApplicable/, '来源走角色发现并按类型判适用性');
  assert.match(src, /not-applicable/, '不适用章节要显式标注，不报缺失');
  // worker 接入：失败只留缺口，不连坐 context
  const worker = fs.readFileSync(new URL('../src/refresh-worker.mjs', import.meta.url), 'utf8');
  assert.match(worker, /buildProjectPortrait\(\{ root, project: resolved, context \}\)/, 'worker 要生成画像');
  assert.match(worker, /portrait = \{[\s\S]*?portrait-error/, '画像失败要留错误 DTO，不抛穿');
  assert.match(worker, /\{ live, insights:.*context, contextCache, portrait \}/, '画像要随 detail 返回');
  // 前端：结构化渲染优先、旧缓存回退、来源按钮、窄屏单列
  const page = fs.readFileSync(new URL('../src/project-page.mjs', import.meta.url), 'utf8');
  assert.match(page, /if \(D\.portrait && D\.portrait\.sections && D\.portrait\.sections\.length\) \{ renderPortrait\(box, D\.portrait\); return; \}/, '有画像走结构化，无画像回退原文');
  assert.match(page, /function renderPortrait\(box, portrait\)/, '要有画像渲染入口');
  for (const t of ['facts', 'table', 'flow', 'stats', 'refs']) assert.ok(page.includes(`block.type === '${t}'`), `缺块类型 ${t}`);
  assert.match(page, /\.pf-layout\{display:grid;grid-template-columns:168px minmax\(0,1fr\)/, '桌面双栏');
  assert.match(page, /@media\(max-width:640px\)\{\s*\.pf-layout\{grid-template-columns:1fr\}/, '窄屏单列');
  assert.match(page, /p && p\.revision, p && p\.generatedAt/, '轮询要感知画像变化');
  assert.match(page, /@media\(prefers-color-scheme:dark\)[\s\S]*?--panel:#181e27/, '画像卡片要随深色主题换底');
  assert.match(page, /pf-top\{[^}]*background:var\(--soft\)/, '覆盖条用主题变量，不写死浅色');
  // map 路由透传 + 画像来源回源（code 类型）
  const map = fs.readFileSync(new URL('../src/map.mjs', import.meta.url), 'utf8');
  assert.match(map, /readProjectSource\(root, key, sourceMatch\[1\], detail\.portrait\?\.sources \?\? \[\]\)/, '来源路由要带画像来源');
  const pc = fs.readFileSync(new URL('../src/project-context.mjs', import.meta.url), 'utf8');
  assert.match(pc, /source\.kind === 'code'/, 'code 来源要能回源到源码');
  assert.match(pc, /readProjectSource\(root, key, id, extraSources = \[\]\)/, '额外来源参数');
  assert.match(pc, /candidates\.filter\(\(file\) => fs\.existsSync/, '上下文签名只纳入实际存在的候选文档，换项目不失效');
  assert.match(page, /not-applicable/, '前端要有不适用态样式');
});

test('工作台画像：跨项目适配——四类项目类型探测 + 章节收缩 + 无硬编码空章（RULES §3/§16）', async () => {
  const fsx = await import('node:fs');
  const os = await import('node:os');
  const pathx = await import('node:path');
  const cp = await import('node:child_process');
  const { buildProjectProfile } = await import('../src/project-profile.mjs');
  const { buildProjectPortrait } = await import('../src/project-portrait.mjs');
  const base = fsx.mkdtempSync(pathx.join(os.tmpdir(), 'cl-profile-'));
  const fixtures = [
    { kind: 'data', label: '纯数据', files: { 'README.md': '# 温度数据集\n\n## 简介\n 气温观测数据。\n## 字段\n | 字段 | 类型 |\n |---|---|\n | ts | datetime |', 'data/x.csv': 'ts,temp\n2024,21' } },
    { kind: 'app', label: 'APP', files: { 'README.md': '# 记账 App\n\n## 简介\n本地记账应用。\n## 边界\n不做云同步。\n## 开发\nnpm run dev 启动。', 'package.json': JSON.stringify({ name: 'a', scripts: { dev: 'vite', build: 'vite build' }, dependencies: { react: '^18' } }), 'src/App.tsx': "import { useState } from 'react';\nexport default function App(){ return null }" } },
    { kind: 'skill', label: 'Skill', files: { 'SKILL.md': '# 蒸馏 Skill\n\n## 简介\n蒸馏提示词。\n## 用法\n/distill 触发。\n## 规则\n先读再蒸馏。', 'skills/distill.md': '# distill' } },
    { kind: 'doc', label: '文档型', files: { 'README.md': '# 读书笔记\n\n## 简介\n阅读摘录。\n## 边界\n只收录公开出版物。' } },
  ];
  try {
    for (const fx of fixtures) {
      const dir = pathx.join(base, fx.label); fsx.mkdirSync(dir, { recursive: true });
      for (const [file, content] of Object.entries(fx.files)) {
        const full = pathx.join(dir, file); fsx.mkdirSync(pathx.dirname(full), { recursive: true }); fsx.writeFileSync(full, content);
      }
      try { cp.execFileSync('git', ['-C', dir, 'init', '-q'], { stdio: 'ignore' }); } catch { /* 无 git 也能测 */ }
      const profile = buildProjectProfile(dir);
      assert.equal(profile.kind, fx.kind, `${fx.label} 类型探测错误：${profile.kind}`);
      const portrait = buildProjectPortrait({ root: dir, project: { key: 'fx', name: fx.label, root: dir }, context: null });
      assert.equal(portrait.sections.length, 12, `${fx.label} 仍须 12 章不静默缺章`);
      assert.ok(portrait.sections.some((s) => s.status === 'ready' || s.status === 'partial'), `${fx.label} 应有可读章节`);
      assert.ok(portrait.sections.every((s) => ['ready', 'partial', 'missing', 'not-applicable'].includes(s.status)), `${fx.label} 不许出现未知状态`);
      assert.equal(portrait.profile.kind, fx.kind, '画像要带项目类型');
      for (const s of portrait.sections) {
        assert.ok(s.blocks.length, `${fx.label}/${s.id} 不许空章`);
        for (const srcId of s.sources) assert.ok(portrait.sources.some((x) => x.id === srcId), `${fx.label}/${s.id} 来源 ${srcId} 不在全局来源表`);
      }
    }
  } finally { fsx.rmSync(base, { recursive: true, force: true }); }
});

// 2026-12-03 规则与经验跨项目兜底：账本无记忆时从项目自己的规则文档按语义标题发现（RULES §3/§16）。
test('规则与经验：账本空时从项目文档兜底 + 原 RULES.md 路径不退化 + 回源可达（RULES §3）', async () => {
  const fsx = await import('node:fs');
  const osx = await import('node:os');
  const ptx = await import('node:path');
  const { buildProjectContext, repositoryRoot } = await import('../src/project-context.mjs');
  const base = fsx.mkdtempSync(ptx.join(osx.tmpdir(), 'cl-rules-'));
  // 造一个「无 git 文件、repo 上跳」的子项目：AGENTS.md 有铁律/踩坑，账本记忆为空。
  const workspace = ptx.join(base, 'workspace');
  const sub = ptx.join(workspace, 'my-ppt');
  fsx.mkdirSync(sub, { recursive: true });
  fsx.writeFileSync(ptx.join(base, '.git'), 'gitdir: nowhere\n'); // workspace 是 git 根
  fsx.writeFileSync(ptx.join(workspace, 'AGENTS.md'), '# 工作区规则\n\n## 一、通用\n- 通用条目。\n');
  fsx.writeFileSync(ptx.join(sub, 'AGENTS.md'), [
    '# AGENTS.md — my-ppt 规则', '',
    '## 二、铁律', '1. 只新增不修改原有内容：原稿一字不动。', '2. 复用现有页面为模板。', '',
    '## 三、操作规范', '- 型号命名按前缀分类。', '',
    '## 七、工程硬经验（踩坑必读）', '1. 写盘前必须关闭 WPS：文件被独占会 PermissionError。',
  ].join('\n'));
  const fullProj = { key: 'p-fixture', name: 'my-ppt', root: sub, repo: workspace,
    counts: { sessions: 0, done: 0, inScope: 0, active: 0, awaiting: 0 }, members: [], milestones: [] };
  try {
    const ctx = buildProjectContext({ root: base, project: fullProj, mode: 'full' });
    const seg = (m) => { const i = ctx.full.indexOf(m); const j = ctx.full.indexOf('##', i + 3); return i < 0 ? '' : ctx.full.slice(i + 3, j); };
    const rules = seg('## 规则'), exp = seg('## 经验');
    assert.match(rules, /只新增不修改原有内容/, '规则要从项目自己的 AGENTS.md 铁律发现');
    assert.doesNotMatch(rules, /暂无有效规则/, '不能再显示暂无有效规则');
    assert.match(exp, /关闭 WPS/, '经验要从项目文档的踩坑章节发现');
    assert.doesNotMatch(exp, /暂无有效经验/, '不能再显示暂无有效经验');
    const ruleSrc = ctx.sources.find((s) => s.kind === 'doc' && /my-ppt\/AGENTS\.md/.test(s.file || ''));
    assert.ok(ruleSrc, '来源要记项目相对 repo 的路径，不能指向上层工作区');
    assert.equal(Object.values(ctx.validation?.checks || {}).every(Boolean), true, '短包校验必须全绿');
    // 回源路径可解析：相对 repo 拼出的绝对路径必须落在项目自己的 AGENTS.md（不越界、不串到上层）
    const repo = repositoryRoot(sub);
    const resolved = ptx.resolve(repo, ruleSrc.file);
    assert.equal(resolved, ptx.join(sub, 'AGENTS.md'), '回源应解析到项目自己的 AGENTS.md');
    assert.match(fsx.readFileSync(resolved, 'utf8'), /只新增不修改原有内容/, '回源内容要是项目自己的铁律');
  } finally { fsx.rmSync(base, { recursive: true, force: true }); }
});

// 2026-12-03 工作台「错误」tab 重做为项目错题画像：复用按项目过滤接口、项目级统计、可读空态（RULES §3/§16）。
test('工作台错误页：项目错题画像——按项目过滤 + 项目级统计 + 全机入口 + 注入短包不变（RULES §3）', async () => {
  const page = fs.readFileSync(new URL('../src/project-page.mjs', import.meta.url), 'utf8');
  assert.match(page, /fetch\('\/mistakes\.json\?all=1&project=' \+ encodeURIComponent\(D\.key\)/, '必须复用现成按项目过滤接口，不新增 hub 接口');
  assert.match(page, /var entries = \(d\.entries \|\| \[\]\)\.filter\(function \(e\) \{ return e\.project === D\.key; \}\)/, '二次过滤确保只统计本项目');
  assert.match(page, /renderMistakeStat\(\{ total: entries\.length, pending: pending\.length, solvable: solvable\.length, guards: guardN \}\)/, '统计卡从本项目 entries 自己算');
  assert.match(page, /d\.guards\.byProject\[D\.key\]/, '守卫数取项目维度');
  assert.match(page, /view=mistakes&project=/, '跳全机错题本要带当前项目过滤');
  assert.match(page, /本项目暂无错题记录/, '空态可读，不铺短包空壳');
  assert.match(page, /el\('summary', null, '上下文错误段（给 Agent 的注入口径）'\)/, '短包错误段折叠保留，不与统计重复');
  assert.match(page, /\.pm-stats\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(104px,1fr\)\)/, '统计卡有自适应网格');
  assert.match(page, /@media\(max-width:640px\)\{\s*\.pm-stats\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/, '窄屏统计卡两列');
  assert.match(page, /@media\(prefers-color-scheme:dark\)/, '保留深浅主题适配');
  const plan = fs.readFileSync(new URL('../../.plan/PLAN-workbench-project-mistakes.md', import.meta.url), 'utf8');
  assert.match(plan, /不改注入短包/, '计划要写明短包契约');
});
