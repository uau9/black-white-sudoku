import { createBoard, lineIndices, positionOf } from '../dist/index.js';
import { linePatterns } from '../dist/patterns.js';

export const colourName = bit => bit === 0 ? '白色（0）' : '黑色（1）';
export const cellName = p => `第 ${p.row + 1} 行第 ${p.column + 1} 列`;
const lineName = (axis, line) => `第 ${line + 1} ${axis === 'row' ? '行' : '列'}`;

/** Presentation derived solely from the current board and the engine's real proof. */
export function explainHint(board, hint) {
  createBoard(board.size, board.cells);
  const n = board.size, target = hint.target.row * n + hint.target.column;
  const axis = hint.axis ?? 'row', line = hint.line ?? hint.target.row;
  const indices = lineIndices(n, axis, line), evidence = new Set(hint.evidence);
  const values = indices.map(i => board.cells[i]);
  const where = lineName(axis, line), destination = `${cellName(hint.target)}必须填${colourName(hint.value)}。`;
  const diagrams = [], steps = [];
  function diagram(label, cells, bits = cells.map(i => board.cells[i]), assumed = false) {
    diagrams.push({ label, cells: cells.map((index, k) => ({ index, position: positionOf(n, index), value: bits[k],
      target: index === target, evidence: evidence.has(index), assumed })) });
  }
  let focus = indices;
  if (hint.rule === 'no-triple') {
    const start = indices.findIndex((_, k) => k <= n - 3 && indices.slice(k, k + 3).includes(target) && hint.evidence.every(i => indices.slice(k, k + 3).includes(i)));
    if (start < 0) throw Error('Hint evidence does not match a triple');
    focus = indices.slice(start, start + 3);
    steps.push(`观察${where}里相邻的这三个格子，已有两个${colourName(1 - hint.value)}。`,
      '如果空格也填同色，就会出现三个连续同色；隔在中间的空格也遵守同一条规则。', destination);
  } else if (hint.rule === 'balance') {
    const whites = values.filter(v => v === 0).length, blacks = values.filter(v => v === 1).length;
    steps.push(`${where}一共 ${n} 格，因此白、黑各需要 ${n / 2} 个。现在白色 ${whites} 个，黑色 ${blacks} 个。`,
      `${colourName(1 - hint.value)}已经达到 ${n / 2} 个，剩余空格不能再填这一色。`, destination);
  } else if (hint.rule === 'uniqueness') {
    const reference = Array.from({ length: n }, (_, l) => ({ l, cells: lineIndices(n, axis, l) })).find(({ l, cells }) =>
      l !== line && cells.every(i => board.cells[i] !== -1) && indices.every((i, k) => board.cells[i] === -1 || board.cells[i] === board.cells[cells[k]]));
    if (!reference) throw Error('Missing uniqueness reference');
    diagram(`${lineName(axis, reference.l)} · 对照`, reference.cells);
    steps.push(`${where}已填的格子与${lineName(axis, reference.l)}完全一致，只剩两个空格。`,
      '这两个空格需要一黑一白；照抄对照行列会完全重复，所以两色的位置必须交换。', destination);
  } else if (hint.rule === 'line-consensus') {
    const completed = Array.from({ length: n }, (_, l) => l).filter(l => l !== line).map(l => lineIndices(n, axis, l).map(i => board.cells[i])).filter(v => !v.includes(-1));
    const candidates = linePatterns(n).filter(p => values.every((v, k) => v === -1 || v === ((p >> k) & 1)) &&
      !completed.some(v => v.every((bit, k) => bit === ((p >> k) & 1))));
    if (candidates.length !== hint.candidateCount || !candidates.every(p => ((p >> indices.indexOf(target)) & 1) === hint.value)) throw Error('Candidate explanation disagrees with hint');
    steps.push(`固定${where}已经填入的格子，只保留黑白平衡、无三连且不与已完成行列重复的补全。`,
      `共有 ${candidates.length} 种合法补全，在高亮位置都只能出现${colourName(hint.value)}。`, destination);
    candidates.slice(0, 6).forEach((p, k) => diagram(`合法补全 ${k + 1}`, indices, indices.map((_, j) => (p >> j) & 1)));
    if (candidates.length > 6) steps[1] += ' 图中展示前 6 种，结论已核对全部补全。';
  } else if (hint.rule === 'contradiction' && hint.proof) {
    const proof = hint.proof;
    steps.push(`先假设${cellName(proof.assumption.target)}填${colourName(proof.assumption.value)}。`,
      `沿着这个假设推理 ${proof.steps.length} 步后：${proof.contradiction.explanation}`, `假设导致矛盾，只能选择另一色。${destination}`);
    diagram('待排除的假设', focus, focus.map(i => i === target ? proof.assumption.value : board.cells[i]), true);
  } else throw Error('Unsupported hint');
  diagram(`${where}${axis === 'column' ? ' · 从上往下' : ''} · 当前`, focus);
  diagram('因此，这一格可以确定', focus, focus.map(i => i === target ? hint.value : board.cells[i]));
  return { steps, diagrams, proof: hint.proof ? [
    `假设：${cellName(hint.proof.assumption.target)}填${colourName(hint.proof.assumption.value)}。`,
    ...hint.proof.steps.map(h => `${cellName(h.target)}填${colourName(h.value)}：${h.explanation}`),
    `矛盾：${hint.proof.contradiction.explanation}`
  ] : [] };
}
