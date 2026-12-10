/**
 * AUXILIA plan Lambda (API Gateway HTTP API).
 *
 * POST /api/plan — advance pathway state for anonymous session.
 *
 * Pathways are data, not code (spec §8). Engine is pure:
 * advance(pathway, state, input, clock) → state'
 * Same inputs → byte-identical plan.
 */

import { DynamoDBClient, DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import { advance, start } from './lib/engine';

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const SESSIONS_TABLE = process.env.SESSIONS_TABLE_NAME!;
const PLANS_TABLE = process.env.PLANS_TABLE_NAME!;
const PATHWAYS_DIR = join(__dirname, '..', '..', 'pathways');

interface Request {
  sessionId: string;
  pathwayId?: string;
  input?: string;
}

interface Response {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

function noStoreHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    'Cache-Control': 'no-store',
    ...extra,
  };
}

function loadPathway(id: string): any {
  const path = join(PATHWAYS_DIR, `${id}.json`);
  return JSON.parse(readFileSync(path, 'utf8'));
}

const clock = () => Math.floor(Date.now() / 1000);

export const handler = async (event: any): Promise<Response> => {
  const headers = noStoreHeaders();

  if (event.requestContext.http.method === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.requestContext.http.method !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  let body: Request;
  try {
    body = JSON.parse(event.body || '{}') as Request;
  } catch {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Invalid JSON' }) };
  }
  if (!body.sessionId) {
    return { statusCode: 401, headers, body: JSON.stringify({ error: 'No session' }) };
  }

  const sessionHash = createHash('sha256').update(body.sessionId).digest('hex');

  try {
    const { input } = body;
    let pathwayId = body.pathwayId;

    // Load existing plan state or start new
    let planState: any;
    const existing = await doc.send(
      new GetCommand({
        TableName: PLANS_TABLE,
        Key: { sessionHash },
      }),
    );

    if (existing.Item && (!pathwayId || existing.Item.pathwayId === pathwayId)) {
      planState = JSON.parse(existing.Item.state as string);
      // Restore pathwayId from stored state if not in body
      if (!pathwayId && planState.pathwayId) {
        pathwayId = planState.pathwayId;
      }
    } else {
      if (!pathwayId) {
        return { statusCode: 400, headers, body: JSON.stringify({ error: 'pathwayId required' }) };
      }
      const pathway = loadPathway(pathwayId);
      planState = start(pathway, clock);
      planState.pathwayId = pathwayId;
    }

    const pathway = loadPathway(planState.pathwayId || pathwayId!);
    const result = advance(pathway, planState, input ?? null, clock);

    // Persist updated state (structured only — no free text)
    await doc.send(
      new PutCommand({
        TableName: PLANS_TABLE,
        Item: {
          sessionHash,
          pathwayId: pathway.id,
          pathwayVersion: pathway.version,
          state: JSON.stringify(result.state),
          updatedAt: Math.floor(Date.now() / 1000),
          ttl: Math.floor(Date.now() / 1000) + 24 * 60 * 60,
        },
      }),
    );

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        pathwayId: pathway.id,
        step: result.step,
        transitions: result.transitions,
        ended: result.state.ended,
        audit: result.state.audit,
      }),
    };
  } catch (err) {
    console.error('Plan error:', err);
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Internal server error' }) };
  }
};
