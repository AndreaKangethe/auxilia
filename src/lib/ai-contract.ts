/**
 * AUXILIA AI contract — classification only, never generates user-facing prose.
 *
 * The model classifies free text into a closed concern set. Output is validated
 * against a Zod schema. Anything outside the closed set → "other".
 */

import { z } from 'zod';

export type ClassificationOutput = z.infer<typeof ClassificationSchema>;

export const ClassificationSchema = z.object({
  concern: z.enum([
    'low_mood',
    'anxiety_stress',
    'substance_use',
    'recovery_support',
    'academic_pressure',
    'isolation',
    'basic_needs',
    'other',
  ]),
  possibleCrisis: z.boolean(),
  confidence: z.enum(['low', 'medium', 'high']),
});

export const MAX_TEXT_CHARS = 1000;
export const MAX_INTERPRETATIONS_PER_SESSION = 20;
export const BEDROCK_TIMEOUT_MS = 3000;

/**
 * Deterministic crisis screen — runs first, before any network call.
 * Keywords are intentionally broad: better to over-escalate than miss.
 * The AI may escalate to crisis but never de-escalate a deterministic hit.
 */
export const CRISIS_KEYWORDS = [
  'suicide',
  'suicidal',
  'kill myself',
  'end my life',
  'end it all',
  'ending it',
  'end it',
  'want to die',
  'wish i was dead',
  'wish i wasn\'t here',
  'harm myself',
  'self-harm',
  'self harm',
  'cutting',
  'overdose',
  'no point in living',
  'can\'t go on',
  'better off dead',
];

export function deterministicCrisisScreen(text: string): boolean {
  const lower = text.toLowerCase();
  return CRISIS_KEYWORDS.some((kw) => lower.includes(kw));
}

/**
 * Client-side crisis screen that also returns the matched keyword.
 * Safe to call in the browser before any network request.
 */
export function deterministicCrisisScreenDetailed(text: string): {
  isCrisis: boolean;
  matchedKeyword: string | null;
} {
  const lower = text.toLowerCase();
  const match = CRISIS_KEYWORDS.find((kw) => lower.includes(kw));
  return { isCrisis: !!match, matchedKeyword: match ?? null };
}

/**
 * System prompt for Bedrock Converse — classification only.
 */
export const CLASSIFICATION_SYSTEM_PROMPT = `
You are a classifier for AUXILIA, a support-navigation app for Kenyan university students.
Classify the user's text into ONE concern from this closed set:
- low_mood, anxiety_stress, substance_use, recovery_support, academic_pressure, isolation, basic_needs, other

Also flag possibleCrisis: true if the text suggests self-harm, suicide, or immediate danger.
Confidence: low / medium / high based on how clearly the text maps to a concern.

Return ONLY valid JSON matching this schema:
{
  "concern": "<one of the set above>",
  "possibleCrisis": <boolean>,
  "confidence": "<low|medium|high>"
}

Do not generate advice, prose, or any user-facing text. Classify only.
`.trim();

/**
 * Validate and sanitize model output. Falls back to 'other' / low confidence
 * if output is malformed, outside the enum, or confidence is low.
 */
export function validateClassification(raw: string): ClassificationOutput {
  try {
    const parsed = JSON.parse(raw);
    const result = ClassificationSchema.safeParse(parsed);
    if (!result.success) {
      return { concern: 'other', possibleCrisis: false, confidence: 'low' };
    }
    // Low confidence → topic chooser fallback per contract rule 3
    if (result.data.confidence === 'low') {
      return { concern: 'other', possibleCrisis: result.data.possibleCrisis, confidence: 'low' };
    }
    return result.data;
  } catch {
    return { concern: 'other', possibleCrisis: false, confidence: 'low' };
  }
}

export function classifyLocally(text: string): ClassificationOutput {
  const lower = text.toLowerCase();
  const possibleCrisis = deterministicCrisisScreen(text);
  if (possibleCrisis) {
    return { concern: 'low_mood', possibleCrisis: true, confidence: 'high' };
  }
  if (/\bworried about (my |a )?friend\b/.test(lower)) {
    return { concern: 'other', possibleCrisis: false, confidence: 'low' };
  }
  const patterns: [ClassificationOutput['concern'], RegExp][] = [
    ['recovery_support', /\b(sober|relapse|quit|stop drinking|recovery)\b/],
    ['substance_use', /\b(drink|drinking|alcohol|cannabis|marijuana|substance|drug use)\b/],
    ['anxiety_stress', /\b(anxious|anxiety|worry|worried|panic|overwhelmed|stress)\b/],
    ['academic_pressure', /\b(exam|assignment|study|studies|deadline|class|university)\b/],
    ['basic_needs', /\b(money|food|fees|housing|shelter|safe place)\b/],
    ['isolation', /\b(alone|lonely|isolated|nobody|no one)\b/],
    ['low_mood', /\b(sad|hopeless|cry|depressed|low mood|nothing matters)\b/],
  ];
  const match = patterns.find(([, pattern]) => pattern.test(lower));
  return {
    concern: match?.[0] ?? 'other',
    possibleCrisis: false,
    confidence: match ? 'medium' : 'low',
  };
}

/**
 * Map a concern code to pathway entry codes. Used to select the pathway.
 */
export function concernToPathway(concern: ClassificationOutput['concern']): string {
  const mapping: Record<ClassificationOutput['concern'], string> = {
    low_mood: 'distress',
    anxiety_stress: 'distress',
    academic_pressure: 'distress',
    isolation: 'distress',
    substance_use: 'substance',
    recovery_support: 'substance',
    basic_needs: 'distress',
    other: 'distress',
  };
  return mapping[concern];
}
