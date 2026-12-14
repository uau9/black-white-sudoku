import { createBoard, validate, puzzleId, verifyPublished } from '../dist/index.js';
import { newSession, play, undo, redo, restoreSession, dailyPuzzle, utcDate, recordCompletion } from './session.mjs';
import { explainHint, cellName, colourName } from './hint-view.mjs';

const $ = id => document.getElementById(id);
const storageKey = 'takuzu.web.v1';
const mobileHintQuery = '(max-width:700px), (max-width:1000px) and (max-height:500px)';
const levels = { easy: '轻松入门', medium: '细致推理', hard: '深度思考' };
const names = { 'no-triple': '从「不能三连」出发', balance: '从「黑白平衡」出发', uniqueness: '从「行列互异」出发',
  'line-consensus': '看看所有合法的行列补全', contradiction: '试一个假设，排除不可能' };
let bank, puzzle, session, records = {}, display = 'pieces', selected = -1, pending = null, busy = null;
let lastTick = performance.now(), lastSave = 0, storageAvailable = true, wasVisible = !document.hidden;
let corruptSaveProtected = false;
let hintOpen = false, hintScrollY = 0;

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
  if (corruptSaveProtected) { $('saved').textContent = '旧存档未覆盖，本局暂不保存'; storageAvailable = false; return; }
  try {
    localStorage.setItem(storageKey, JSON.stringify({ schemaVersion: 1, puzzle, session, display, records }));
    $('saved').textContent = '进度已保存在本机'; storageAvailable = true;
  } catch {
    storageAvailable = false; $('saved').textContent = '无法保存，请保持页面打开';
  }
}
function resetHint() {
  pending = null; $('hint-title').textContent = '卡住了，也没关系。';
  $('hint-text').textContent = '点击「逻辑提示」，从一条规则出发，看看下一步为什么能这样填。';
  $('hint-target').hidden = true; $('apply-hint').hidden = true;
  $('hint-details').hidden = true; $('hint-details').replaceChildren();
}
function setHintMode(open) {
  if (open === hintOpen) return;
  const mobile = matchMedia(mobileHintQuery).matches;
  if (open) hintScrollY = window.scrollY;
  hintOpen = open;
  document.body.classList.toggle('hint-mode', open);
  document.documentElement.classList.toggle('hint-mode', open);
  $('close-hint').hidden = !open;
  if (mobile) window.scrollTo(0, open ? 0 : hintScrollY);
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
  container.append(element('p', 'diagram-legend', '边框高亮是待填格，浅绿色是推理依据；上方数字对应原棋盘位置。'), steps);
  if (model.proof.length) {
    const details = element('details', 'hint-proof'); details.open = !!proofOpen;
    details.append(element('summary', '', `展开反证详解（${pending.proof.steps.length} 步）`));
    const ol = element('ol', ''); model.proof.forEach(text => ol.append(element('li', '', text))); details.append(ol); container.append(details);
  }
  scroll.scrollTop = scrollTop;
}
function showWin() {
  setHintMode(false);
  $('win-time').textContent = formatTime(session.elapsedMs);
  $('win-hints').textContent = `${session.hints} 次`;
  $('win-size').textContent = `${session.size} × ${session.size}`;
  $('win-summary').textContent = session.kind === 'daily' ? `${session.date} 的每日挑战，完成了！` : '棋盘已填满，所有规则均满足。这份专注值得庆祝。';
  $('win-next').textContent = session.kind === 'daily' ? '回到自由练习 →' : '再来一局 →';
  if (!$('win-dialog').open) $('win-dialog').showModal();
}
function render() {
  if (!session) return;
  const n = session.size, checked = validate(createBoard(n, session.cells));
  const conflicts = new Set(checked.violations.flatMap(v => v.indices));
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
  $('board-title').textContent = `${n} × ${n}`;
  $('puzzle-meta').textContent = session.kind === 'daily' ? `${session.date} · 每日挑战（UTC）` : `${levels[puzzle.difficulty.level] ?? '逻辑练习'} · #${puzzle.provenance.seed.toString(16).toUpperCase().padStart(8, '0')}`;
  $('filled').textContent = `${filled} / ${n * n}`;
  $('progress-label').textContent = session.complete ? '圆满完成 ✓' : `还有 ${n * n - filled} 格，慢慢来`;
  $('undo').disabled = !session.history.length || !!busy; $('redo').disabled = !session.future.length || !!busy;
  $('restart').disabled = !!busy || !session.history.length;
  $('hint-button').disabled = !!busy || session.complete;
  $('new-game').disabled = !!busy || session.kind === 'daily';
  $('new-game').innerHTML = session.kind === 'daily' ? '今日挑战' : '换一题 <span aria-hidden="true">↗</span>';
  $('size').value = n; $('size').disabled = session.kind === 'daily' || !!busy;
  $('practice').disabled = !!busy; $('daily').disabled = !!busy;
  for (const kind of ['practice', 'daily']) {
    $(kind).classList.toggle('active', session.kind === kind); $(kind).setAttribute('aria-pressed', String(session.kind === kind));
  }
  $('display-mode').setAttribute('aria-pressed', String(display === 'digits'));
  $('display-mode').setAttribute('aria-label', display === 'digits' ? '切换为黑白棋子显示' : '切换为01数字显示');
  $('hint-count').textContent = `${session.hints} 次提示`;
  $('win-banner').hidden = !session.complete;
  if (pending) renderExplanation();
  const entries = Object.values(records);
  $('completed-count').textContent = entries.length;
  const times = entries.filter(r => r.size === n && r.hints === 0).map(r => r.elapsedMs);
  $('best-time').textContent = times.length ? `${n}阶无提示最佳 ${formatTime(Math.min(...times))}` : '慢慢来，也很好。';
  if (session.complete) status(`完成了！用时 ${formatTime(session.elapsedMs)}，${session.hints} 次提示。每一步思考，都值得。`, 'success');
  else if (conflicts.size) status('有格子发生冲突：检查浅红色区域，或撤销上一步。', 'error');
  else status(storageAvailable ? '填满棋盘，寻找唯一的答案。' : '本次进度无法保存，请保持页面打开。');
  tick();
}
function start(p, kind = 'practice', date = null) {
  setHintMode(false);
  tick(); puzzle = p; session = newSession(p, kind, date);
  selected = p.clues.cells.indexOf(-1); resetHint(); render(); save();
}
function update(next) {
  if (next === session) return;
  const won = !session.complete && next.complete;
  session = next; resetHint(); records = recordCompletion(records, session); render(); save();
  if (won) showWin();
}
function enter(index, value) {
  if (busy) return;
  tick(); selected = index;
  const next = play(session, puzzle, index, value);
  if (next === session) {
    render();
    if (puzzle.clues.cells[index] !== -1) status('这是初始线索，不需要更改。');
  } else update(next);
}
async function confirmChange(title = '开始新的一局？', copy = '当前棋盘的进度将被替换。') {
  if (!session?.history.length || session.complete) return true;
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
    $('loading-title').textContent = type === 'generate' ? '正在准备新的思考…' : '正在寻找下一步的依据…';
    $('loading-copy').textContent = type === 'generate' ? '逐一检查规则和唯一解。大棋盘可能需要几十秒。' : '检查你的落子，再用逻辑推导，不直接读取答案。';
    $('loading').hidden = false; render();
    const finish = () => { if (busy?.worker !== worker) return false; tick(); worker.terminate(); busy = null; $('loading').hidden = true; render(); return true; };
    worker.onmessage = ({ data }) => { if (!finish()) return; data.error ? reject(Error(data.error)) : resolve(data); };
    worker.onerror = () => { if (finish()) reject(Error('后台推理未能完成，请再试一次。')); };
    worker.postMessage({ id: 1, type, ...payload });
  });
}
async function generate() {
  if (!(await confirmChange())) return;
  try {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const result = await runWork('generate', { size: session.size, seed }); start(result.puzzle);
  } catch (error) { if (error.message !== 'cancelled') status('这次出题未能完成，原进度已保留。请换一个种子再试。', 'error'); }
}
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
  if (!session || busy || $('confirm-dialog').open || $('win-dialog').open || !event.ctrlKey && !event.metaKey || event.key.toLowerCase() !== 'z') return;
  event.preventDefault(); event.shiftKey ? repeatPiece() : removePiece();
});
function removePiece() { tick(); selected = session.history.at(-1)?.index ?? selected; update(undo(session)); }
function repeatPiece() { tick(); selected = session.future.at(-1)?.index ?? selected; update(redo(session)); }
$('undo').onclick = removePiece;
$('redo').onclick = repeatPiece;
$('display-mode').onclick = () => { display = display === 'pieces' ? 'digits' : 'pieces'; render(); save(); };
$('restart').onclick = async () => { if (await confirmChange('重新开始这一题？', '棋盘将恢复到初始线索，计时和提示次数归零。')) start(puzzle, session.kind, session.date); };
$('new-game').onclick = generate;
$('size').onchange = async event => {
  const size = Number(event.target.value); $('size').value = session.size;
  if (size !== session.size && await confirmChange('换一个尺寸？')) start(bank.practice[size][0]);
};
$('practice').onclick = async () => { if (session.kind !== 'practice' && await confirmChange('回到自由练习？')) start(bank.practice[6][0]); };
$('daily').onclick = async () => {
  const date = utcDate();
  if (session.kind === 'daily' && session.date === date) return;
  if (await confirmChange('开始每日挑战？', '所有人今天都会遇到同一题。日期按 UTC 计算，当前练习进度将被替换。')) start(dailyPuzzle(bank.daily, date), 'daily', date);
};
$('cancel-work').onclick = stopWork;
$('hint-button').onclick = async () => {
  setHintMode(true);
  try {
    const { result } = await runWork('hint', { size: session.size, cells: session.cells });
    if (result.status === 'hint') {
      pending = result.hint; session.hints++; $('hint-title').textContent = names[pending.rule];
      $('hint-text').textContent = pending.explanation;
      $('hint-target').textContent = `第 ${pending.target.row + 1} 行 · 第 ${pending.target.column + 1} 列 → ${pending.value === 0 ? '白色（0）' : '黑色（1）'}`;
      $('hint-target').hidden = false; $('apply-hint').hidden = false; render(); save();
    } else {
      resetHint(); $('hint-title').textContent = '先回头检查一下。';
      $('hint-text').textContent = ['contradiction', 'impossible'].includes(result.status) ? '当前落子无法补成合法棋盘。试着撤销最近的落子，回到确定的一步，再继续推理。' : '现有逻辑规则暂时找不到确定的一步。可以重新检查条件，或稍后再来。';
    }
  } catch (error) { if (error.message !== 'cancelled') status(error.message, 'error'); }
};
$('apply-hint').onclick = () => { if (pending) enter(pending.target.row * session.size + pending.target.column, pending.value); };
$('close-hint').onclick = () => { if (busy?.type === 'hint') stopWork(); resetHint(); setHintMode(false); render(); };
$('view-result').onclick = showWin;
$('win-dismiss').onclick = () => $('win-dialog').close();
$('win-next').onclick = () => {
  $('win-dialog').close();
  if (session.kind === 'daily') start(bank.practice[6][0]); else generate();
};
document.addEventListener('visibilitychange', () => { tick(); save(); });
window.addEventListener('pagehide', () => { tick(); save(); });
window.addEventListener('resize', () => { if (hintOpen && matchMedia(mobileHintQuery).matches) window.scrollTo(0, 0); });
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
      records = recordCompletion(records, session); resumed = true;
    }
  } catch {
    // Keep the original corrupt payload before replacing the active save.
    try { const bad = localStorage.getItem(storageKey); if (bad) localStorage.setItem(`${storageKey}.backup.${Date.now()}`, bad); }
    catch { storageAvailable = false; corruptSaveProtected = true; }
    recovered = true;
  }
  if (!resumed) start(bank.practice[6][0]);
  else { resetHint(); lastTick = performance.now(); render(); status('已恢复上次的思考，欢迎回来。'); }
  if (recovered) status('旧进度无法读取，已尝试保留备份。你可以开始新的一局。');
} catch (error) { $('puzzle-meta').textContent = '暂时无法开始'; status(error.message, 'error'); }
