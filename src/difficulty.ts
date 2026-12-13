import type { LogicResult, Rule } from './logic.js';

export const DIFFICULTY_VERSION = 'logic-v1';
const weights: Record<Rule,number> = { 'no-triple':1, balance:1, uniqueness:3, 'line-consensus':5, contradiction:8 };
export interface Difficulty {
  readonly version: string;
  readonly level: 'easy' | 'medium' | 'hard' | 'ungraded';
  readonly steps: number;
  readonly score: number;
  readonly normalizedScore: number;
  readonly maxAssumptionDepth: number;
  readonly probeSteps: number;
  readonly rules: Readonly<Record<Rule,number>>;
}
/** Derives metrics from a real trace; clue count never determines the level. */
export function rateDifficulty(result: LogicResult): Difficulty {
  const rules: Record<Rule,number> = { 'no-triple':0,balance:0,uniqueness:0,'line-consensus':0,contradiction:0 };
  let score=0, probeSteps=0;
  for (const step of result.steps) {
    rules[step.rule]++;
    const probe=step.proof?.steps.length ?? 0;
    probeSteps+=probe;
    score+=weights[step.rule]+probe;
  }
  const level = result.status!=='solved' ? 'ungraded' : rules.contradiction ? 'hard' :
    rules.uniqueness || rules['line-consensus'] ? 'medium' : 'easy';
  return { version:DIFFICULTY_VERSION,level,steps:result.steps.length,score,
    normalizedScore:result.steps.length ? score/result.steps.length : 0,
    maxAssumptionDepth:rules.contradiction?1:0,probeSteps,rules };
}
