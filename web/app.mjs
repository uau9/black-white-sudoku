import { createBoard, validate, puzzleId, verifyPublished } from '../dist/index.js';
import { newSession, play, undo, redo, restoreSession, dailyPuzzle, utcDate, recordCompletion } from './session.mjs';
import { explainHint, cellName, colourName } from './hint-view.mjs';

import { initControls, applyTheme, readSettings } from './controls.mjs';
import { levels, practiceChoice } from './practice.mjs';
import { conflictLabel, briefReason } from './feedback.mjs';
import { renderViewport, resetViewport } from './viewport.mjs';

const $ = id => document.getElementById(id);
const storageKey = 'takuzu.web.v1';
const mobileHintQuery = '(max-width:700px), (max-width:1000px) and (max-height:500px)';
let preferences = readSettings({}), practice = { size: 6, level: 'easy' };
let bank, puzzle, session, records = {}, display = 'pieces', selected = -1, pending = null, busy = null;
let lastTick = performance.now(), lastSave = 0, wasVisible = !document.hidden;
let corruptSaveProtected = false;
let detailed = false, hintScrollY = 0;

function formatTime(ms) {
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
function status(text, kind = '') { $('status').textContent = text; $('status').className = `status ${kind}`; }
function tick() {
  const now = performance.now();
  if (session && !session.complete && wasVisible && busy?.type !== 'generate') session.elapsedMs += now - lastTick;
  lastTick = now; wasVisible = !document.hidden;
  if (session) $('timer').textContent = formatTime(session.elapsedMs);
}
function save() {
  if (!session) return;
  $('saved').classList.remove('error');
  if (corruptSaveProtected) { $('saved').textContent = '旧存档未覆盖，本局暂不保存'; $('saved').classList.add('error'); return; }
  try {
    localStorage.setItem(storageKey, JSON.stringify({ schemaVersion: 1, puzzle, session, display, records, practice, ...preferences }));
    $('saved').textContent = '进度已保存在本机';
  } catch {
    $('saved').classList.add('error'); $('saved').textContent = '无法保存，请保持页面打开';
  }
}
function setHint(hint) {
  if (hint) hintScrollY = window.scrollY;
  const restoreScroll = pending && !hint;
  pending = hint;
  detailed = false;
  $('hint-panel').hidden = !hint;
  $('hint-details').replaceChildren();
  $('hint-details').hidden = true;
  document.body.classList.remove('detailed');
  document.body.classList.toggle('hint-mode', !!hint);
  document.documentElement.classList.toggle('hint-mode', !!hint);
  if ((hint || restoreScroll) && matchMedia(mobileHintQuery).matches) window.scrollTo(0, hint ? 0 : hintScrollY);
}
function renderHint() {
  const answer = display === 'digits' ? pending.value : pending.value ? '黑' : '白';
  $('hint-title').textContent = cellName(pending.target) + ' · 填' + answer;
  $('hint-text').textContent = briefReason(pending, session.size, display === 'digits');
  $('toggle-details').textContent = detailed ? '收起详解' : '查看详解';
  $('toggle-details').setAttribute('aria-expanded', String(detailed));
  $('hint-details').hidden = !detailed;
  if (detailed) renderExplanation();
}
function element(tag, className, text) {
  const node = document.createElement(tag); node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function renderExplanation() {
  const model = explainHint(createBoard(session.size, session.cells), pending);
  const container = $('hint-details'), proofOpen = container.querySelector('details')?.open;
  const scroll = document.querySelector('.hint-scroll'), scrollTop = scroll.scrollTop;
  container.replaceChildren(); container.hidden = false;
  const steps = element('ol', 'hint-steps');
  model.steps.forEach((text, i) => {
    const li = element('li', ''); li.append(element('strong', '', ['观察条件', '一步推理', '确定答案'][i]), element('p', '', text)); steps.append(li);
  });
  // Put the suggested piece diagram first, so a short phone viewport shows an
  // actual illustration immediately; the complete derivation remains scrollable.
  const diagrams = [model.diagrams.at(-1), ...model.diagrams.slice(0, -1)];
  for (const [i, d] of diagrams.entries()) {
    const figure = element('figure', `hint-diagram${d.cells[0]?.assumed ? ' assumption' : ''}`);
    figure.append(element('figcaption', '', i === 0 ? '图示 · 高亮格是这一步的答案' : d.label));
    const strip = element('div', 'hint-strip'); strip.style.setProperty('--count', d.cells.length);
    for (const c of d.cells) {
      const mini = element('span', `mini-cell${c.target ? ' mini-target' : ''}${c.evidence ? ' mini-evidence' : ''}`);
      mini.setAttribute('aria-label', `${cellName(c.position)}，${c.value === -1 ? '空格' : colourName(c.value)}`);
      mini.append(element('small', 'mini-coordinate', String((pending.axis === 'column' ? c.position.row : c.position.column) + 1)));
      mini.append(element('span', c.value === -1 ? 'mini-empty' : `mini-piece ${c.value === 0 ? 'white' : 'black'}`, c.value === -1 ? (c.target ? '?' : '·') : display === 'digits' ? String(c.value) : ''));
      strip.append(mini);
    }
    figure.append(strip); container.append(figure);
  }
  container.append(element('p', 'diagram-legend', '边框标出待填格，底色标出推理依据。上方数字对应棋盘位置。'), steps);
  if (model.proof.length) {
    const details = element('details', 'hint-proof'); details.open = !!proofOpen;
    details.append(element('summary', '', `展开反证详解（${pending.proof.steps.length} 步）`));
    const ol = element('ol', ''); model.proof.forEach(text => ol.append(element('li', '', text))); details.append(ol); container.append(details);
  }
  scroll.scrollTop = scrollTop;
}
function showWin() {
  setHint(null);
  $('win-time').textContent = formatTime(session.elapsedMs);
  $('win-hints').textContent = String(session.hints);
  $('win-size').textContent = `${session.size} × ${session.size}`;
  $('win-level').textContent = session.kind === 'daily' ? session.date + ' · 每日一题' : levels[puzzle.difficulty.level];
  $('win-next').textContent = session.kind === 'daily' ? '自由练习' : '下一题 ›';
  if (!$('win-dialog').open) $('win-dialog').showModal();
}
function render() {
  if (!session) return;
  const n = session.size, checked = validate(createBoard(n, session.cells));
  const violations = preferences.check || checked.complete ? checked.violations : [];
  const conflicts = new Set(violations.flatMap(v => v.indices));
  const panning = renderViewport(n, violations, preferences.zoom, !!pending || session.complete);
  const evidence = new Set(pending?.evidence ?? []);
  const target = pending ? pending.target.row * n + pending.target.column : -1;
  const board = $('board'); board.style.setProperty('--size', n);
  board.setAttribute('aria-label', `${n}乘${n}黑白数独棋盘`);
  board.setAttribute('aria-busy', String(!!busy));
  if (board.children.length !== n * n) {
    board.replaceChildren(...Array.from({ length: n * n }, (_, i) => {
      const button = document.createElement('button'); button.type = 'button'; button.dataset.index = i;
      button.className = 'cell'; return button;
    }));
  }
  [...board.children].forEach((button, i) => {
    const value = session.cells[i], given = puzzle.clues.cells[i] !== -1;
    button.className = ['cell', given ? 'given' : '', i === selected ? 'selected' : '',
      conflicts.has(i) ? 'conflict' : '', evidence.has(i) ? 'evidence' : '', i === target ? 'hint-cell' : ''].filter(Boolean).join(' ');
    button.setAttribute('aria-label', `第${Math.floor(i / n) + 1}行第${i % n + 1}列，${given ? '初始线索，' : ''}${value === -1 ? '空格' : value === 0 ? '白色，0' : '黑色，1'}`);
    button.setAttribute('aria-disabled', String(given || session.complete || !!busy));
    button.tabIndex = i === selected ? 0 : -1;
    button.replaceChildren();
    if (value !== -1) {
      const piece = document.createElement('span'); piece.className = `piece ${value === 0 ? 'white' : 'black'}`;
      piece.textContent = display === 'digits' ? String(value) : ''; button.append(piece);
    }
  });
  const filled = session.cells.filter(v => v !== -1).length;
  $('board-title').textContent = n + '×' + n;
  $('puzzle-meta').textContent = levels[puzzle.difficulty.level];
  $('date').textContent = session.kind === 'daily' ? session.date : '';
  $('filled').textContent = filled + ' / ' + n * n;
  $('undo').disabled = !session.history.length || !!busy;
  $('redo').disabled = !session.future.length || !!busy;
  $('restart').disabled = !!busy || !(session.history.length || session.future.length || session.hints);
  $('hint-button').disabled = !!busy || session.complete || !!pending;
  $('new-game').disabled = !!busy || session.kind === 'daily';
  $('size').disabled = session.kind === 'daily' || !!busy;
  for (const kind of ['practice', 'daily']) {
    $(kind).disabled = !!busy;
    $(kind).setAttribute('aria-pressed', String(session.kind === kind));
  }
  $('display-mode').disabled = false;
  $('settings').disabled = false;
  $('display-mode').setAttribute('aria-pressed', String(display === 'digits'));
  $('display-mode').setAttribute('aria-label', display === 'digits' ? '切换为黑白棋子显示' : '切换为01数字显示');
  $('hint-count').textContent = session.hints;
  $('win-banner').hidden = !session.complete;
  $('status').hidden = session.complete;
  if (pending) renderHint();
  const entries = Object.values(records);
  $('completed-count').textContent = entries.length;
  const times = entries.filter(r => r.kind === session.kind && r.size === n && r.level === puzzle.difficulty.level && r.hints === 0).map(r => r.elapsedMs);
  $('best-time').textContent = times.length ? n + '×' + n + ' · ' + levels[puzzle.difficulty.level] + ' · 无提示最佳 ' + formatTime(Math.min(...times)) : '';
  if (violations.length) status(conflictLabel(violations), 'error');
  else status(panning ? '拖动查看棋盘' : display === 'digits' ? '点击格子　0 → 1 → 空' : '点击格子　白 → 黑 → 空');
  tick();
}
function recordResult() {
  const next = recordCompletion(records, session);
  if (next === records) return;
  const key = session.kind === 'daily' ? 'daily:' + session.date : session.puzzleId;
  records = { ...next, [key]: { ...next[key], level: puzzle.difficulty.level } };
}
function start(p, kind = 'practice', date = null) {
  setHint(null);
  tick(); puzzle = p; session = newSession(p, kind, date);
  if (kind === 'practice') practice = { size: session.size, level: p.difficulty.level };
  selected = p.clues.cells.indexOf(-1);
  resetViewport(); render(); save();
}
function update(next) {
  if (next === session) return;
  const won = !session.complete && next.complete;
  session = next; setHint(null); recordResult(); render(); save();
  if (won) showWin();
}
function enter(index, value) {
  if (busy) return;
  tick(); selected = index;
  const next = play(session, puzzle, index, value);
  if (next === session) {
    render();
    if (puzzle.clues.cells[index] !== -1 && !$('status').classList.contains('error')) status('初始线索不能修改');
  } else update(next);
}
async function confirmChange(title = '开始新的一局？', copy = '当前棋盘的进度将被替换。') {
  if ((!session.history.length && !session.future.length && !session.hints) || session.complete) return true;
  $('confirm-title').textContent = title; $('confirm-copy').textContent = copy;
  const dialog = $('confirm-dialog'), form = dialog.querySelector('form');
  return new Promise(resolve => {
    // Capture the chosen value during submit/cancel. The native close event is queued,
    // so reading returnValue there races with an immediately reopened dialog.
    const finish = accepted => {
      form.removeEventListener('submit', submit); dialog.removeEventListener('cancel', cancel);
      dialog.close(accepted ? 'confirm' : 'cancel'); resolve(accepted);
    };
    const submit = event => { event.preventDefault(); finish(event.submitter?.value === 'confirm'); };
    const cancel = event => { event.preventDefault(); finish(false); };
    form.addEventListener('submit', submit); dialog.addEventListener('cancel', cancel);
    dialog.showModal();
  });
}
function stopWork() {
  if (!busy) return;
  tick();
  const previous = busy; busy = null; previous.worker.terminate(); $('loading').hidden = true; render();
  previous.reject(new Error('cancelled'));
}
function runWork(type, payload) {
  if (busy) return Promise.reject(Error('busy'));
  return new Promise((resolve, reject) => {
    tick();
    const worker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' });
    busy = { type, worker, reject };
    $('loading-title').textContent = type === 'generate' ? '正在审核新题…' : '正在寻找下一步的依据…';
    $('loading-copy').textContent = type === 'generate' ? '逐一检查规则和唯一解。大棋盘可能需要几十秒。' : '正在检查当前落子。';
    $('loading').hidden = false; render();
    const finish = () => { if (busy?.worker !== worker) return false; tick(); worker.terminate(); busy = null; $('loading').hidden = true; render(); return true; };
    worker.onmessage = ({ data }) => { if (!finish()) return; data.error ? reject(Error(data.error)) : resolve(data); };
    worker.onerror = () => { if (finish()) reject(Error('后台推理未能完成，请再试一次。')); };
    try { worker.postMessage({ id: 1, type, ...payload }); }
    catch (error) { if (finish()) reject(error); }
  });
}
function openPractice(spec = practice) {
  const next = practiceChoice(bank, spec, puzzle.id, records);
  if (next) start(next);
  else status('该难度暂时没有可用的题目。', 'error');
}
async function generate() {
  if (session.kind !== 'practice' || busy || !(await confirmChange())) return;
  const fallback = practiceChoice(bank, practice, puzzle.id, records);
  if (practice.size >= 10 && fallback && !records[fallback.id]) return start(fallback);
  try {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const result = await runWork('generate', { ...practice, seed, excludeId: puzzle.id });
    const next = result.puzzle ?? fallback;
    if (!next || next.clues.size !== practice.size || next.difficulty.level !== practice.level || next.id === puzzle.id) throw Error('No match');
    start(next);
  } catch (error) { if (error.message !== 'cancelled') status('出题未完成，已保留原进度。', 'error'); }
}
initControls({
  getSettings: () => preferences,
  saveSettings(next) {
    preferences = next;
    applyTheme(next.theme);
    render(); save();
  },
  getPractice: () => practice,
  async changePractice(spec) { if (await confirmChange()) openPractice(spec); }
});
$('board').addEventListener('click', event => {
  const button = event.target.closest('button[data-index]'); if (!button || !session) return;
  const index = Number(button.dataset.index); enter(index, session.cells[index] === -1 ? 0 : session.cells[index] === 0 ? 1 : -1);
});
$('board').addEventListener('keydown', event => {
  if (!session || busy) return;
  const i = Number(event.target.dataset.index); if (!Number.isInteger(i)) return;
  const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -session.size, ArrowDown: session.size };
  if (event.key in moves) {
    event.preventDefault(); selected = Math.max(0, Math.min(session.cells.length - 1, i + moves[event.key])); render(); $('board').children[selected].focus();
  } else if (['0', '1', 'Backspace', 'Delete'].includes(event.key)) {
    event.preventDefault(); enter(i, event.key === '0' ? 0 : event.key === '1' ? 1 : -1);
  }
});
document.addEventListener('keydown', event => {
  if (!session || busy || document.querySelector('dialog[open]') || !event.ctrlKey && !event.metaKey || event.key.toLowerCase() !== 'z') return;
  event.preventDefault(); event.shiftKey ? repeatPiece() : removePiece();
});
function removePiece() { tick(); selected = session.history.at(-1)?.index ?? selected; update(undo(session)); }
function repeatPiece() { tick(); selected = session.future.at(-1)?.index ?? selected; update(redo(session)); }
$('undo').onclick = removePiece;
$('redo').onclick = repeatPiece;
$('display-mode').onclick = () => { display = display === 'pieces' ? 'digits' : 'pieces'; render(); save(); };
$('restart').onclick = async () => {
  $('menu-dialog').close();
  if (await confirmChange('重新开始本题？', '清空落子，计时和提示次数归零。')) start(puzzle, session.kind, session.date);
};
$('new-game').onclick = generate;
$('practice').onclick = async () => { if (session.kind !== 'practice' && await confirmChange('回到自由练习？')) openPractice(); };
$('daily').onclick = async () => {
  const date = utcDate();
  if (session.kind === 'daily' && session.date === date) return;
  if (await confirmChange('开始每日挑战？', '所有人今天都会遇到同一题。日期按 UTC 计算，当前练习进度将被替换。')) start(dailyPuzzle(bank.daily, date), 'daily', date);
};
$('cancel-work').onclick = stopWork;
$('hint-button').onclick = async () => {
  if (busy || pending || session.complete) return;
  try {
    const { result } = await runWork('hint', { size: session.size, cells: session.cells });
    if (result.status === 'hint') {
      session.hints++;
      setHint(result.hint); render(); save();
      document.querySelector('.hint-scroll').scrollTop = 0;
      $('toggle-details').focus({ preventScroll: true });
    } else if (['contradiction', 'impossible'].includes(result.status)) {
      status(conflictLabel(validate(createBoard(session.size, session.cells)).violations) || '当前棋盘无解，请检查落子。', 'error');
    } else status('暂未找到可确定的落子。');
  } catch (error) { if (error.message !== 'cancelled') status('未能获取提示，请重试。', 'error'); }
};
$('toggle-details').onclick = () => {
  detailed = !detailed;
  document.body.classList.toggle('detailed', detailed);
  renderHint();
  document.querySelector('.hint-scroll').scrollTop = 0;
};
$('apply-hint').onclick = () => { if (pending) enter(pending.target.row * session.size + pending.target.column, pending.value); };
$('close-hint').onclick = () => { setHint(null); render(); $('hint-button').focus({ preventScroll: true }); };
$('view-result').onclick = showWin;
$('win-dismiss').onclick = () => $('win-dialog').close();
$('win-next').onclick = () => {
  $('win-dialog').close();
  if (session.kind === 'daily') openPractice(); else generate();
};
document.addEventListener('visibilitychange', () => { tick(); save(); });
window.addEventListener('pagehide', () => { tick(); save(); });
window.addEventListener('resize', () => {
  if (pending && matchMedia(mobileHintQuery).matches) window.scrollTo(0, 0);
  if (preferences.zoom && !pending && session) render();
});
setInterval(() => { tick(); if (performance.now() - lastSave > 5000) { save(); lastSave = performance.now(); } }, 1000);

try {
  const response = await fetch(new URL('./puzzles.json', import.meta.url));
  if (!response.ok) throw Error('题库加载失败，请刷新页面。');
  bank = await response.json();
  let resumed = false, recovered = false;
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      const raw = JSON.parse(saved);
      if (raw.schemaVersion !== 1 || raw.puzzle?.id !== puzzleId(raw.puzzle.clues)) throw Error('Invalid save');
      verifyPublished(raw.puzzle);
      session = restoreSession(raw.session, raw.puzzle); puzzle = raw.puzzle;
      display = raw.display === 'digits' ? 'digits' : 'pieces';
      records = Object.fromEntries(Object.entries(raw.records ?? {}).filter(([, r]) => r && Number.isFinite(r.elapsedMs) && r.elapsedMs >= 0 && Number.isSafeInteger(r.hints) && r.hints >= 0 && [4, 6, 8, 10, 12, 14, 16].includes(r.size)));
      selected = puzzle.clues.cells.findIndex((v, i) => v === -1 && session.cells[i] === -1);
      if (selected < 0) selected = puzzle.clues.cells.indexOf(-1);
      preferences = readSettings(raw);
      if (session.kind === 'practice') practice = {size: session.size, level: puzzle.difficulty.level};
      else if (Number.isInteger(raw.practice?.size) && bank.practice[raw.practice.size]?.some(p => p.difficulty.level === raw.practice.level)) {
        practice = { size: raw.practice.size, level: raw.practice.level };
      }
      recordResult(); resumed = true;
    }
  } catch {
    // Keep the original corrupt payload before replacing the active save.
    try { const bad = localStorage.getItem(storageKey); if (bad) localStorage.setItem(`${storageKey}.backup.${Date.now()}`, bad); }
    catch { corruptSaveProtected = true; }
    recovered = true;
  }
  applyTheme(preferences.theme);
  if (!resumed) start(bank.practice[6][0]);
  else { lastTick = performance.now(); render(); save(); }
  if (recovered) status('旧进度无法读取，已尝试保留备份。');
} catch (error) { $('puzzle-meta').textContent = '暂时无法开始'; status(error.message, 'error'); }
