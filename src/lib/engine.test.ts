/**
 * AUXILIA pathway engine unit tests.
 *
 * Key invariants (spec §8):
 *  - Engine is a pure function: same inputs → byte-identical plan
 *  - Determinism enforced via planHash
 *  - Every transition appends to audit array
 */

import { describe, it, expect } from 'vitest';
import { advance, start, planHash, type Pathway } from './engine';

const clock = () => 1000000;

const testPathway: Pathway = {
  id: 'test',
  version: 1,
  title: 'Test pathway',
  category: 'low_mood',
  reviewedBy: 'test',
  reviewedAt: '2026-12-08',
  crisis: false,
  entry: ['low_mood'],
  steps: [
    { id: 'a', kind: 'info', body: 'Step A', next: 'b' },
    { id: 'b', kind: 'choice', prompt: 'Choose?', options: [{ label: 'Yes', next: 'c' }, { label: 'No', next: 'end' }] },
    { id: 'c', kind: 'info', body: 'Step C', next: 'end' },
    { id: 'end', kind: 'end', summary: 'Done' },
  ],
};

describe('engine', () => {
  it('starts at the first step', () => {
    const state = start(testPathway, clock);
    expect(state.currentStepId).toBe('a');
    expect(state.visited).toEqual(['a']);
    expect(state.audit).toHaveLength(1);
    expect(state.audit[0].ruleId).toBe('start:test');
  });

  it('advances info steps deterministically', () => {
    const state = start(testPathway, clock);
    const original = JSON.stringify(state);
    const result = advance(testPathway, state, null, clock);
    expect(result.step?.id).toBe('b');
    expect(result.transitions).toContain('→ b');
    expect(JSON.stringify(state)).toBe(original);
  });

  it('advances choice steps based on input', () => {
    const state = start(testPathway, clock);
    const r1 = advance(testPathway, state, null, clock);
    const r2 = advance(testPathway, r1.state, 'Yes', clock);
    expect(r2.step?.id).toBe('c');

    const stateB = start(testPathway, clock);
    const r3 = advance(testPathway, stateB, null, clock);
    const r4 = advance(testPathway, r3.state, 'No', clock);
    expect(r4.step).toBeNull();
    expect(r4.state.ended).toBeDefined();
    expect(r4.state.ended?.summary).toBe('Done');
  });

  it('every transition appends to audit', () => {
    const state = start(testPathway, clock);
    const r1 = advance(testPathway, state, null, clock);
    const r2 = advance(testPathway, r1.state, 'Yes', clock);
    const r3 = advance(testPathway, r2.state, null, clock);
    expect(r3.state.audit).toHaveLength(5); // start + a + b + c + end (chained)
  });

  it('same inputs produce byte-identical plan hash (determinism)', () => {
    const run = () => {
      const state = start(testPathway, clock);
      const r1 = advance(testPathway, state, null, clock);
      const r2 = advance(testPathway, r1.state, 'Yes', clock);
      const r3 = advance(testPathway, r2.state, null, clock);
      return planHash(r3.state);
    };
    expect(run()).toBe(run());
  });

  it('ended state stops further transitions', () => {
    const state = start(testPathway, clock);
    const r1 = advance(testPathway, state, null, clock);
    const r2 = advance(testPathway, r1.state, 'No', clock);
    expect(r2.state.ended).toBeDefined();

    const r3 = advance(testPathway, r2.state, null, clock);
    expect(r3.step).toBeNull();
    expect(r3.state.ended).toBe(r2.state.ended);
  });

  it('planHash changes when state differs', () => {
    const stateYes1 = advance(testPathway, start(testPathway, clock), null, clock);
    const rYes = advance(testPathway, stateYes1.state, 'Yes', clock);

    const stateNo1 = advance(testPathway, start(testPathway, clock), null, clock);
    const rNo = advance(testPathway, stateNo1.state, 'No', clock);

    expect(planHash(rYes.state)).not.toBe(planHash(rNo.state));
  });

  it('throws on missing step', () => {
    const state = start(testPathway, clock);
    expect(() => advance(testPathway, { ...state, currentStepId: 'missing' }, null, clock)).toThrow();
  });

  it('throws when a pathway points to a missing step', () => {
    const invalid = { ...testPathway, steps: [{ id: 'a', kind: 'info' as const, body: 'A', next: 'missing' }] };
    expect(() => advance(invalid, start(invalid, clock), null, clock)).toThrow(/not found/);
  });
});
