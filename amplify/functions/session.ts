import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';
import { createHash, randomBytes } from 'crypto';
import { jsonResponse, noStoreResponse, sessionFromRequest } from './lib/http';

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const sessionsTable = process.env.SESSIONS_TABLE_NAME!;
const plansTable = process.env.PLANS_TABLE_NAME!;
const interpretationsTable = process.env.INTERPRETATIONS_TABLE_NAME!;
const ttlSeconds = 24 * 60 * 60;
const sessionCookie = (id: string, maxAge = ttlSeconds) =>
  `auxilia_sid=${id}; Max-Age=${maxAge}; Path=/api; HttpOnly; Secure; SameSite=Strict`;

export const handler = async (event: any) => {
  if (event.requestContext?.http?.method !== 'POST') {
    return noStoreResponse(405, JSON.stringify({ error: 'Method not allowed' }));
  }

  let body: { action?: string };
  try {
    const parsed: unknown = JSON.parse(event.body || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse(400, { error: 'Invalid request body' });
    }
    body = parsed as { action?: string };
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON' });
  }

  if (event.rawPath === '/api/session/end' || body.action === 'end') {
    const session = sessionFromRequest(event);
    if (session) {
      await Promise.all([
        doc.send(new DeleteCommand({ TableName: sessionsTable, Key: { sessionHash: session.hash } })),
        doc.send(new DeleteCommand({ TableName: plansTable, Key: { sessionHash: session.hash } })),
        deleteInterpretationCounters(session.hash),
      ]);
    }
    return jsonResponse(200, { message: 'Session ended' }, [sessionCookie('', 0)]);
  }

  if (body.action !== 'create') return jsonResponse(400, { error: 'Invalid action' });

  const existing = sessionFromRequest(event);
  if (existing) {
    const result = await doc.send(new GetCommand({
      TableName: sessionsTable,
      Key: { sessionHash: existing.hash },
      ConsistentRead: true,
    }));
    const expiresAt = result.Item?.expiresAt as number | undefined;
    if (expiresAt && expiresAt > Math.floor(Date.now() / 1000)) {
      return jsonResponse(200, { message: 'Session active' });
    }
  }

  const id = randomBytes(16).toString('hex');
  const sessionHash = sessionFromId(id);
  const now = Math.floor(Date.now() / 1000);
  await doc.send(new PutCommand({
    TableName: sessionsTable,
    Item: {
      sessionHash,
      createdAt: now,
      expiresAt: now + ttlSeconds,
      concernCode: null,
      pathwayId: null,
      stepState: null,
    },
  }));
  return jsonResponse(201, { message: 'Anonymous session created' }, [sessionCookie(id)]);
};

async function deleteInterpretationCounters(sessionHash: string) {
  let lastKey: Record<string, unknown> | undefined;
  do {
    const page = await doc.send(new QueryCommand({
      TableName: interpretationsTable,
      KeyConditionExpression: '#sessionHash = :sessionHash',
      ExpressionAttributeNames: { '#sessionHash': 'sessionHash' },
      ExpressionAttributeValues: { ':sessionHash': sessionHash },
      ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
    }));
    await Promise.all((page.Items ?? []).map((item) =>
      doc.send(new DeleteCommand({
        TableName: interpretationsTable,
        Key: { sessionHash, kind: item.kind },
      })),
    ));
    lastKey = page.LastEvaluatedKey;
  } while (lastKey);
}

function sessionFromId(id: string) {
  return createHash('sha256').update(id).digest('hex');
}
