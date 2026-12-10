/**
 * AUXILIA — Interpretation Lambda function construct.
 *
 * POST /api/interpret — classify free text via Bedrock Converse.
 * Deterministic crisis screen runs first; AI classifies only, never writes prose.
 */

import { defineFunction } from '@aws-amplify/backend';

export const interpretFunction = defineFunction({
  name: 'auxilia-interpret',
  entry: './interpret.ts',
  timeoutSeconds: 10,
  memoryMB: 256,
  environment: {
    SESSIONS_TABLE_NAME: '',
    INTERPRETATIONS_TABLE_NAME: '',
    BEDROCK_MODEL_ID: '',
  },
});
