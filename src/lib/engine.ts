/**
 * AUXILIA pathway engine — pure function.
 * advance(pathway, state, input, clock) → state'
 *
 * No network, no Date.now() (clock injected), no randomness.
 * Same inputs → byte-identical plan (determinism test enforce this).
 * Every transition appends to audit array { stepId, ruleId, at }.
 */

export type ConcernCode =
  | 'low_mood'
  | 'anxiety_stress'
  | 'substance_use'
  | 'recovery_support'
  | 'academic_pressure'
  | 'isolation'
  | 'basic_needs'
  | 'other';

export type PathwayStep =
  | { id: string; kind: 'info'; body: string; bodySw?: string; next: string }
  | { id: string; kind: 'choice'; prompt: string; promptSw?: string; options: { label: string; labelSw?: string; next: string }[] }
  | { id: string; kind: 'action'; body: string; bodySw?: string; next: string }
  | { id: string; kind: 'resource'; filter: ResourceFilter; next: string }
  | { id: string; kind: 'script'; body: string; bodySw?: string; whatsappScript?: string; whatsappScriptSw?: string; next: string }
  | { id: string; kind: 'end'; summary: string; summarySw?: string };

export type ResourceFilter = {
  kinds?: ('counselling' | 'clinic' | 'recovery' | 'crisis' | 'peer')[];
  campus?: string;
};

export type Pathway = {
  id: string;
  version: number;
  title: string;
  category: ConcernCode;
  reviewedBy: string;
  reviewedAt: string | null;
  crisis: boolean;
  entry: ConcernCode[];
  steps: PathwayStep[];
};

export type StepState =
  | { stepId: string; completedAt?: number }
  | { kind: 'ended'; summary: string; completedAt: number };

export type PathwayState = {
  currentStepId: string;
  visited: string[];
  audit: { stepId: string; ruleId: string; at: number }[];
  state: Record<string, unknown>;
  ended?: StepState;
};

export type EngineResult = {
  state: PathwayState;
  step: PathwayStep | null;
  transitions: string[];
};

/**
 * Advance the pathway by one step given an input.
 * input depends on step kind:
 *  - choice: the label of the selected option
 *  - info/action/resource/script: any (ignored, proceeds to next)
 */
export function advance(
  pathway: Pathway,
  state: PathwayState,
  input: string | null,
  clock: () => number,
): EngineResult {
  const transitions: string[] = [];

  // If already ended, no further transitions
  if (state.ended) {
    return { state, step: null, transitions };
  }

  const step = pathway.steps.find((s) => s.id === state.currentStepId);
  if (!step) {
    throw new Error(`Step "${state.currentStepId}" not found in pathway "${pathway.id}"`);
  }

  let nextId: string | null = null;
  let ruleId: string;
  const now = clock();

  switch (step.kind) {
    case 'info':
    case 'action':
    case 'resource':
    case 'script':
      nextId = step.next;
      ruleId = `advance:${step.kind}:${step.id}`;
      transitions.push(`→ ${step.next}`);
      break;

    case 'choice': {
      if (!input) {
        throw new Error(`Choice step "${step.id}" requires an input (selected option label)`);
      }
      const option = step.options.find((o) => o.label === input);
      if (!option) {
        throw new Error(`No option "${input}" on choice step "${step.id}"`);
      }
      nextId = option.next;
      ruleId = `choice:${step.id}:${input}`;
      transitions.push(`→ ${option.next} (${input})`);
      break;
    }

    case 'end': {
      const nextState: PathwayState = {
        ...state,
        ended: { kind: 'ended', summary: step.summary, completedAt: now },
        audit: [...state.audit, { stepId: step.id, ruleId: `end:${step.id}`, at: now }],
      };
      ruleId = `end:${step.id}`;
      transitions.push('→ ended');
      return { state: nextState, step, transitions };
    }
  }

  const nextState: PathwayState = {
    ...state,
    visited: state.visited.includes(step.id) ? state.visited : [...state.visited, step.id],
    audit: [...state.audit, { stepId: step.id, ruleId, at: now }],
  };

  if (nextId) {
    const nextStep = pathway.steps.find((s) => s.id === nextId);
    if (!nextStep) {
      throw new Error(`Step "${nextId}" not found in pathway "${pathway.id}"`);
    }

    // If the destination is an end step, process it immediately so the
    // caller receives a completed plan in a single transition.
    if (nextStep.kind === 'end') {
      const endedState: PathwayState = {
        ...nextState,
        currentStepId: nextId,
        ended: { kind: 'ended', summary: nextStep.summary, completedAt: now },
        audit: [...nextState.audit, { stepId: nextId, ruleId: `end:${nextId}`, at: now }],
      };
      transitions.push('→ ended');
      return { state: endedState, step: null, transitions };
    }

    return {
      state: { ...nextState, currentStepId: nextId },
      step: nextStep,
      transitions,
    };
  }

  return { state: nextState, step: null, transitions };
}

/**
 * Start a pathway — return the initial state pointing at the first step.
 */
export function start(pathway: Pathway, clock: () => number): PathwayState {
  const firstStep = pathway.steps[0];
  if (!firstStep) {
    throw new Error(`Pathway "${pathway.id}" has no steps`);
  }
  return {
    currentStepId: firstStep.id,
    visited: [firstStep.id],
    audit: [{ stepId: firstStep.id, ruleId: `start:${pathway.id}`, at: clock() }],
    state: {},
  };
}

/**
 * Hash a plan for determinism testing — same inputs → same hash.
 */
export function planHash(state: PathwayState): string {
  const payload = JSON.stringify({
    currentStepId: state.currentStepId,
    visited: state.visited,
    audit: state.audit,
    ended: state.ended,
  });
  let hash = 0;
  for (let i = 0; i < payload.length; i++) {
    const char = payload.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return hash.toString(16);
}
