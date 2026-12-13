import { assertBoard, createBoard, lineIndices, positionOf } from './board.js';
import type { Axis, Bit, Board, Position } from './board.js';
import { validate } from './rules.js';
import type { Violation } from './rules.js';
import { linePatterns } from './patterns.js';
import { positiveInteger } from './random.js';

export type Rule = 'no-triple' | 'balance' | 'uniqueness' | 'line-consensus' | 'contradiction';
export interface Contradiction {
  readonly kind: 'rule-violation' | 'no-line-candidate';
  readonly explanation: string;
  readonly indices: readonly number[];
  readonly violations?: readonly Violation[];
}
export interface Hint {
  readonly rule: Rule;
  readonly target: Position;
  readonly value: Bit;
  readonly axis?: Axis;
  readonly line?: number;
  readonly evidence: readonly number[];
  readonly explanation: string;
  readonly candidateCount?: number;
  readonly proof?: { readonly assumption: { readonly target: Position; readonly value: Bit };
    readonly steps: readonly Hint[]; readonly contradiction: Contradiction };
}
export interface LogicOptions { readonly allowContradiction?: boolean; readonly maxSteps?: number; readonly maxProbeSteps?: number }
export type HintResult = { readonly status: 'hint'; readonly hint: Hint } |
  { readonly status: 'solved' } | { readonly status: 'stalled' } |
  { readonly status: 'contradiction'; readonly contradiction: Contradiction };
export interface LogicResult {
  readonly status: 'solved' | 'stalled' | 'contradiction' | 'limit';
  readonly board: Board;
  readonly steps: readonly Hint[];
  readonly contradiction?: Contradiction;
}
interface LineInfo { axis: Axis; line: number; indices: number[]; candidates: number[]; excluded: number[] }
type PatternCache = Map<string, readonly number[]>;

function infos(board: Board, cache: PatternCache): LineInfo[] {
  const n = board.size, result: LineInfo[] = [];
  for (const axis of ['row', 'column'] as const) {
    const complete: { line: number; mask: number }[] = [];
    for (let l = 0; l < n; l++) {
      const values = lineIndices(n, axis, l).map(i => board.cells[i]!);
      if (!values.includes(-1)) complete.push({ line: l, mask: values.reduce<number>((m,v,k)=>m | (v << k),0) });
    }
    for (let line = 0; line < n; line++) {
      const indices = lineIndices(n, axis, line);
      let ones = 0, zeros = 0;
      indices.forEach((i,k) => { if (board.cells[i] === 1) ones |= 1 << k; if (board.cells[i] === 0) zeros |= 1 << k; });
      const excluded = complete.filter(v => v.line !== line);
      const forbidden = new Set(excluded.map(v => v.mask));
      const key = `${n}:${ones}:${zeros}`;
      let matching = cache.get(key);
      if (!matching) {
        matching = linePatterns(n).filter(p => (p & ones) === ones && (p & zeros) === 0);
        // Per-operation bounded cache, no hidden cross-call state or unbounded bank-build memory.
        if (cache.size >= 1024) cache.delete(cache.keys().next().value!);
        cache.set(key,matching);
      }
      const candidates = matching.filter(p => !forbidden.has(p));
      result.push({ axis, line, indices, candidates, excluded: excluded.flatMap(v=>lineIndices(n,axis,v.line)) });
    }
  }
  return result;
}
function conflict(board: Board, lines?: LineInfo[]): Contradiction | undefined {
  const checked = lines ? undefined : validate(board);
  if (checked && !checked.valid) return { kind: 'rule-violation', explanation: '当前推理棋盘违反数量平衡、无三连或行列互异规则。',
    indices: [...new Set(checked.violations.flatMap(v=>v.indices))], violations: checked.violations };
  const impossible = (lines ?? infos(board,new Map())).find(l => !l.candidates.length);
  if (impossible) return { kind: 'no-line-candidate', explanation: `${label(impossible.axis,impossible.line)}没有合法补全。`,
    indices: [...impossible.indices, ...impossible.excluded] };
  return undefined;
}
function label(axis: Axis, line: number): string { return `第${line+1}${axis === 'row' ? '行' : '列'}`; }
function basic(board: Board, cache: PatternCache): HintResult {
  const invalid = validate(board);
  if (!invalid.valid) return { status: 'contradiction', contradiction: conflict(board)! };
  if (invalid.complete) return { status: 'solved' };
  const n = board.size;
  const lines = infos(board,cache);
  const impossible = conflict(board, lines);
  if (impossible) return { status: 'contradiction', contradiction: impossible };
  function hint(rule: Rule, l: LineInfo, index: number, value: Bit, evidence: number[], explanation: string, candidateCount?: number): HintResult {
    const h: Hint = { rule, target: positionOf(n,index), value, axis: l.axis, line: l.line,
      evidence: [...new Set(evidence)], explanation, ...(candidateCount === undefined ? {} : { candidateCount }) };
    return { status: 'hint', hint: h };
  }
  for (const l of lines) for (let k=0;k<n-2;k++) {
    const window = l.indices.slice(k,k+3);
    const empty = window.filter(i=>board.cells[i]===-1), filled = window.filter(i=>board.cells[i]!==-1);
    if (empty.length === 1 && board.cells[filled[0]!] === board.cells[filled[1]!]) {
      return hint('no-triple',l,empty[0]!, (1-board.cells[filled[0]!]!) as Bit,filled,
        `${label(l.axis,l.line)}这三个相邻格中已有两个同色，剩余格必须填另一色以避免三连。`);
    }
  }
  for (const l of lines) for (const bit of [0,1] as const) {
    const filled = l.indices.filter(i=>board.cells[i]===bit), empty = l.indices.filter(i=>board.cells[i]===-1);
    if (filled.length === n/2 && empty.length) return hint('balance',l,empty[0]!, (1-bit) as Bit,filled,
      `${label(l.axis,l.line)}已有${n/2}个${bit}，其余格只能填${1-bit}。`);
  }
  for (const l of lines) {
    const empty = l.indices.filter(i=>board.cells[i]===-1);
    if (empty.length !== 2) continue;
    for (let other=0;other<n;other++) {
      if (other === l.line) continue;
      const reference = lineIndices(n,l.axis,other);
      if (reference.some(i=>board.cells[i]===-1)) continue;
      if (!l.indices.every((i,k)=>board.cells[i]===-1 || board.cells[i]===board.cells[reference[k]!])) continue;
      const k = l.indices.indexOf(empty[0]!), q=l.indices.indexOf(empty[1]!);
      // Two unknowns must swap the two different reference bits, by balance + distinctness.
      if (board.cells[reference[k]!] === board.cells[reference[q]!]) continue;
      return hint('uniqueness',l,empty[0]!, (1-board.cells[reference[k]!]!) as Bit,
        [...l.indices.filter(i=>board.cells[i]!==-1),...reference],
        `${label(l.axis,l.line)}若照抄${label(l.axis,other)}会完全重复；剩余两个异色格必须交换位置。`);
    }
  }
  for (const l of lines) for (let k=0;k<n;k++) {
    const index = l.indices[k]!;
    if (board.cells[index]!==-1) continue;
    const first = (l.candidates[0]! >> k) & 1;
    if (l.candidates.every(p=>((p >> k)&1)===first)) return hint('line-consensus',l,index,first as Bit,
      [...l.indices.filter(i=>board.cells[i]!==-1),...l.excluded],
      `${label(l.axis,l.line)}满足平衡、无三连且不重复已完成行列的${l.candidates.length}种补全，在此格全部为${first}。`,l.candidates.length);
  }
  return { status: 'stalled' };
}
function apply(board: Board, hint: Hint): Board {
  const cells = [...board.cells];
  cells[hint.target.row * board.size + hint.target.column] = hint.value;
  return createBoard(board.size,cells);
}
function optionsChecked(options: LogicOptions): { maxSteps: number; maxProbeSteps: number } {
  return { maxSteps: positiveInteger(options.maxSteps ?? 256,'maxSteps'),
    maxProbeSteps: positiveInteger(options.maxProbeSteps ?? 256,'maxProbeSteps') };
}
/** Single explainable step; a depth-one contradiction uses only the basic rule closure. */
export function nextHint(board: Board, options: LogicOptions = {}): HintResult {
  assertBoard(board);
  optionsChecked(options);
  return findHint(board,options,new Map());
}
function findHint(board: Board, options: LogicOptions, cache: PatternCache): HintResult {
  const { maxProbeSteps } = optionsChecked(options);
  const direct = basic(board,cache);
  if (direct.status !== 'stalled' || options.allowContradiction === false) return direct;
  for (let i=0;i<board.cells.length;i++) if (board.cells[i]===-1) for (const bit of [0,1] as const) {
    const target = positionOf(board.size,i);
    let probe = apply(board,{ rule:'contradiction', target, value:bit, evidence:[], explanation:'' });
    const steps: Hint[] = [];
    for (let depth=0;depth<=maxProbeSteps;depth++) {
      const check = basic(probe,cache);
      if (check.status==='contradiction') {
        return { status:'hint', hint:{ rule:'contradiction', target, value:(1-bit) as Bit,
          evidence:[...new Set([i,...steps.flatMap(h=>h.evidence),...check.contradiction.indices])],
          explanation:`假设第${target.row+1}行第${target.column+1}列为${bit}，经${steps.length}步基础推理导致矛盾，因此必须填${1-bit}。`,
          proof:{assumption:{target,value:bit},steps,contradiction:check.contradiction} } };
      }
      if (check.status!=='hint' || depth===maxProbeSteps) break;
      steps.push(check.hint); probe=apply(probe,check.hint);
    }
  }
  return direct;
}
export function solveLogic(board: Board, options: LogicOptions = {}): LogicResult {
  assertBoard(board);
  const { maxSteps } = optionsChecked(options);
  let current = createBoard(board.size,board.cells);
  const steps: Hint[] = [];
  const cache: PatternCache = new Map();
  while (true) {
    // At the step cap, inspect completion/contradiction without starting new probes.
    const check = steps.length >= maxSteps ? basic(current,cache) : findHint(current,options,cache);
    if (check.status==='contradiction') return {status:'contradiction',board:current,steps,contradiction:check.contradiction};
    if (check.status==='solved') return {status:'solved',board:current,steps};
    if (steps.length>=maxSteps) return {status:'limit',board:current,steps};
    if (check.status==='stalled') return {status:'stalled',board:current,steps};
    steps.push(check.hint); current=apply(current,check.hint);
  }
}
