import { describe, expect, it } from 'vitest';
import distress from '../../pathways/distress.json';
import { start, type Pathway, type PathwayState } from './engine';
import { createSavedPathwaySnapshot } from './saved-plan';

describe('saved pathway promotion', () => {
  it('copies only reviewed pathway content and structured state', () => {
    const pathway = distress as Pathway;
    const initial = start(pathway, () => 1);
    const state: PathwayState = {
      ...initial,
      state: { originalDescription: 'private free text' },
    };

    const saved = createSavedPathwaySnapshot(pathway, state);
    const serialized = JSON.stringify(saved);

    expect(saved.steps.map((step) => step.id)).toEqual([pathway.steps[0].id]);
    expect(serialized).not.toContain('private free text');
    expect(serialized).not.toContain('originalDescription');
  });
});
