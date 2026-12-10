import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { createHash } from 'crypto';
import { handler as sessionHandler } from './session';
import { handler as interpretHandler } from './interpret';
import { handler as planHandler } from './plan';
import { handler as servicesHandler } from './services';
import { sessionFromRequest } from './lib/http';

type Handler = (event: any) => Promise<{
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  cookies?: string[];
}>;

const routes: Record<string, Handler> = {
  '/api/session': sessionHandler,
  '/api/session/end': sessionHandler,
  '/api/interpret': interpretHandler,
  '/api/plan': planHandler,
};
const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const rateLimitTable = process.env.INTERPRETATIONS_TABLE_NAME!;

export const handler = async (event: any) => {
  const method = event.requestContext?.http?.method;
  if (method === 'OPTIONS') return { statusCode: 204, headers: { 'Cache-Control': 'no-store' }, body: '' };

  const origin = event.headers?.origin ?? event.headers?.Origin;
  if (!process.env.APP_ORIGIN || origin !== process.env.APP_ORIGIN) {
    return response(403, { error: 'Origin not allowed' });
  }

  if (method === 'GET') {
    if (event.rawPath !== '/api/services') return response(404, { error: 'Route not found' });
    try {
      const sourceIp = event.requestContext?.http?.sourceIp ?? 'unknown';
      const ipHash = createHash('sha256').update(sourceIp).digest('hex');
      const now = Math.floor(Date.now() / 1000);
      const day = new Date(now * 1000).toISOString().slice(0, 10);
      await consumeLimit(`ip:${ipHash}`, `services#${day}`, 200, now + 24 * 60 * 60);
      return await servicesHandler();
    } catch (error) {
      if (error instanceof Error && error.name === 'ConditionalCheckFailedException') {
        return response(429, { error: 'Request limit reached; try again tomorrow.' });
      }
      console.error('Service directory request failed', errorName(error));
      return response(500, { error: 'Service directory is unavailable.' });
    }
  }

  if (method !== 'POST') return response(405, { error: 'Method not allowed' });
  const route = routes[event.rawPath];
  if (!route) return response(404, { error: 'Route not found' });
  try {
    if (event.rawPath !== '/api/session/end' && event.rawPath !== '/api/interpret') {
      const sourceIp = event.requestContext?.http?.sourceIp ?? 'unknown';
      const ipHash = createHash('sha256').update(sourceIp).digest('hex');
      const now = Math.floor(Date.now() / 1000);
      const day = new Date(now * 1000).toISOString().slice(0, 10);
      const ttl = now + 24 * 60 * 60;
      await consumeLimit(`ip:${ipHash}`, `api#${day}`, 200, ttl);
      const session = sessionFromRequest(event);
      if (session) await consumeLimit(session.hash, `api#${day}`, 400, ttl);
    }
    return await route(event);
  } catch (error) {
    if (error instanceof Error && error.name === 'ConditionalCheckFailedException') {
      return response(429, { error: 'Request limit reached; try again tomorrow.' });
    }
    console.error('API request failed', errorName(error));
    return response(500, { error: 'The request could not be completed.' });
  }
};

async function consumeLimit(sessionHash: string, kind: string, limit: number, ttl: number) {
  await doc.send(new UpdateCommand({
    TableName: rateLimitTable,
    Key: { sessionHash, kind },
    UpdateExpression: 'SET #ttl = :ttl ADD #count :one',
    ConditionExpression: 'attribute_not_exists(#count) OR #count < :limit',
    ExpressionAttributeNames: { '#ttl': 'ttl', '#count': 'count' },
    ExpressionAttributeValues: { ':ttl': ttl, ':one': 1, ':limit': limit },
  }));
}

function response(statusCode: number, body: Record<string, string>) {
  return {
    statusCode,
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function errorName(error: unknown) {
  return error instanceof Error ? error.name : 'UnknownError';
}
