import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from '@aws-sdk/lib-dynamodb';
import distressPathway from '../../pathways/distress.json' with { type: 'json' };
import substancePathway from '../../pathways/substance.json' with { type: 'json' };
import crisisPathway from '../../pathways/crisis.json' with { type: 'json' };
import { advance, start, type Pathway } from './lib/engine';
import { jsonResponse, sessionFromRequest } from './lib/http';

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const sessionsTable = process.env.SESSIONS_TABLE_NAME!;
const plansTable = process.env.PLANS_TABLE_NAME!;
const pathways: Record<string, Pathway> = {
  distress: distressPathway as Pathway,
  substance: substancePathway as Pathway,
  crisis: crisisPathway as Pathway,
};

export const handler = async (event: any) => {
  if (event.requestContext?.http?.method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed' });
  }

  let body: { pathwayId?: unknown; input?: unknown };
  try {
    const parsed: unknown = JSON.parse(event.body || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse(400, { error: 'Invalid request body' });
    }
    body = parsed as { pathwayId?: unknown; input?: unknown };
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON' });
  }
  if (typeof body.pathwayId !== 'string' || !pathways[body.pathwayId]) {
    return jsonResponse(400, { error: 'Unknown pathway' });
  }
  if (body.input !== undefined && body.input !== null && typeof body.input !== 'string') {
    return jsonResponse(400, { error: 'Invalid pathway input' });
  }

  const session = sessionFromRequest(event);
  if (!session) return jsonResponse(401, { error: 'Anonymous session required' });

  const currentTime = Math.floor(Date.now() / 1000);
  const sessionResult = await doc.send(new GetCommand({
    TableName: sessionsTable,
    Key: { sessionHash: session.hash },
    ConsistentRead: true,
  }));
  const expiresAt = sessionResult.Item?.expiresAt as number | undefined;
  if (!expiresAt || expiresAt <= currentTime) {
    return jsonResponse(401, { error: 'Anonymous session expired' });
  }

  const pathway = pathways[body.pathwayId];
  const savedPlan = await doc.send(new GetCommand({
    TableName: plansTable,
    Key: { sessionHash: session.hash },
    ConsistentRead: true,
  }));

  let state;
  if (savedPlan.Item && savedPlan.Item.pathwayId === pathway.id) {
    state = JSON.parse(savedPlan.Item.state as string);
  } else {
    state = start(pathway, () => currentTime);
  }

  const result = advance(pathway, state, (body.input as string | null | undefined) ?? null, () => currentTime);
  await doc.send(new PutCommand({
    TableName: plansTable,
    Item: {
      sessionHash: session.hash,
      pathwayId: pathway.id,
      pathwayVersion: pathway.version,
      state: JSON.stringify(result.state),
      updatedAt: currentTime,
      ttl: expiresAt,
    },
  }));

  return jsonResponse(200, {
    pathwayId: pathway.id,
    step: result.step,
    transitions: result.transitions,
    ended: result.state.ended,
    audit: result.state.audit,
  });
};
