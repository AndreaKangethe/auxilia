/**
 * AUXILIA — Plan Lambda function construct.
 *
 * POST /api/plan — advance pathway state for anonymous session.
 * Pure engine: advance(pathway, state, input, clock) → state'
 */

import { defineFunction } from '@aws-amplify/backend';

export const planFunction = defineFunction({
  name: 'auxilia-plan',
  entry: './plan.ts',
  timeoutSeconds: 10,
  memoryMB: 256,
  environment: {
    SESSIONS_TABLE_NAME: '',
    PLANS_TABLE_NAME: '',
  },
});
