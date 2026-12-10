import type { Pathway, PathwayState } from './engine';

export function createSavedPathwaySnapshot(pathway: Pathway, state: PathwayState) {
  const completedStepIds = new Set(state.visited);
  if (state.ended) completedStepIds.add(state.currentStepId);
  return {
    currentStepId: state.currentStepId,
    completedStepIds: [...completedStepIds],
    audit: state.audit.map(({ stepId, ruleId, at }) => ({ stepId, ruleId, at })),
    steps: pathway.steps.filter((step) => completedStepIds.has(step.id)),
    summary: state.ended?.summary ?? null,
  };
}
