/**
 * AUXILIA — Session Lambda function construct.
 *
 * POST /api/session — create an anonymous session.
 * The random session token is returned once; at rest only its SHA-256 hash is
 * stored. TTL is 24h.
 */

import { defineFunction } from '@aws-amplify/backend';

export const sessionFunction = defineFunction({
  name: 'auxilia-session',
  entry: './session.ts',
  timeoutSeconds: 10,
  memoryMB: 256,
  environment: {
    SESSIONS_TABLE_NAME: '', // set via backend.ts resource mapping
    SESSION_TTL_SECONDS: '86400',
  },
});
