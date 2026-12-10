/**
 * AUXILIA anonymous session Lambda (API Gateway HTTP API).
 *
 * POST /api/session       → create or restore an anonymous session
 * POST /api/session/end   → delete the anonymous session
 *
 * The client keeps the session token in sessionStorage. At rest: SHA-256 of
 * the token as DynamoDB key, never the raw session ID.
 * No free text stored. TTL via expiresAt.
 */

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
} from '@aws-sdk/lib-dynamodb';
import { createHash, randomBytes } from 'crypto';

const client = new DynamoDBClient({});
const doc = DynamoDBDocumentClient.from(client);

const TABLE_NAME = process.env.SESSIONS_TABLE_NAME!;
const SESSION_TTL_SECONDS = 24 * 60 * 60; // 24 hours

interface Request {
  action: 'create' | 'end';
  sessionId?: string;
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

export const handler = async (event: any): Promise<Response> => {
  const headers = noStoreHeaders();

  // CORS preflight
  if (event.requestContext.http.method === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.requestContext.http.method !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  let body: Request;
  try {
    body = JSON.parse(event.body || '{}') as Request;
  } catch {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Invalid JSON' }) };
  }

  try {
    if (body.action === 'create') {
      // If a valid session already exists, return it (idempotent)
      if (body.sessionId) {
        const existing = await doc.send(
          new GetCommand({
            TableName: TABLE_NAME,
            Key: { sessionHash: createHash('sha256').update(body.sessionId).digest('hex') },
          }),
        );
        if (existing.Item) {
          return {
            statusCode: 200,
            headers,
            body: JSON.stringify({ sessionId: body.sessionId, message: 'Session restored' }),
          };
        }
      }

      // Create new anonymous session
      const sessionId = randomBytes(16).toString('hex'); // 128-bit random
      const sessionHash = createHash('sha256').update(sessionId).digest('hex');
      const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;

      await doc.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: {
            sessionHash,
            createdAt: Math.floor(Date.now() / 1000),
            expiresAt,
            // Only structured fields — no free text
            concernCode: null,
            pathwayId: null,
            stepState: null,
          },
        }),
      );

      return {
        statusCode: 201,
        headers,
        body: JSON.stringify({ sessionId, message: 'Anonymous session created' }),
      };
    }

    if (body.action === 'end') {
      const sessionId = body.sessionId;
      if (sessionId) {
        await doc.send(
          new DeleteCommand({
            TableName: TABLE_NAME,
            Key: { sessionHash: createHash('sha256').update(sessionId).digest('hex') },
          }),
        );
      }

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ message: 'Session ended' }),
      };
    }

    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: 'Invalid action' }),
    };
  } catch (err) {
    console.error('Session error:', err);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Internal server error' }),
    };
  }
};
