import { describe, expect, it } from 'vitest';
import {
  classifyLocally,
  deterministicCrisisScreen,
  validateClassification,
} from './ai-contract';

describe('classification safeguards', () => {
  it('detects crisis locally before any AI fallback', () => {
    expect(deterministicCrisisScreen('I want to kill myself')).toBe(true);
    expect(classifyLocally('I want to kill myself')).toMatchObject({
      possibleCrisis: true,
      confidence: 'high',
    });
  });

  it('sends low-confidence classifications to the static topic chooser', () => {
    expect(validateClassification(JSON.stringify({
      concern: 'anxiety_stress',
      possibleCrisis: false,
      confidence: 'low',
    }))).toEqual({ concern: 'other', possibleCrisis: false, confidence: 'low' });
  });

  it('does not accept model values outside the closed enum', () => {
    expect(validateClassification(JSON.stringify({
      concern: 'diagnosis',
      possibleCrisis: false,
      confidence: 'high',
    }))).toEqual({ concern: 'other', possibleCrisis: false, confidence: 'low' });
  });
});
