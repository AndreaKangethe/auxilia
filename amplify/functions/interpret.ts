import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { createHash } from 'crypto';
import {
  deterministicCrisisScreen,
  validateClassification,
  CLASSIFICATION_SYSTEM_PROMPT,
  MAX_INTERPRETATIONS_PER_SESSION,
  BEDROCK_TIMEOUT_MS,
} from './lib/ai-contract';
import { jsonResponse, sessionFromRequest } from './lib/http';

const bedrock = new BedrockRuntimeClient({});
const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const sessionsTable = process.env.SESSIONS_TABLE_NAME!;
const interpretationsTable = process.env.INTERPRETATIONS_TABLE_NAME!;
const modelId = process.env.BEDROCK_MODEL_ID!;
const guardrailId = process.env.BEDROCK_GUARDRAIL_ID;
const guardrailVersion = process.env.BEDROCK_GUARDRAIL_VERSION;
const maxPerIpPerDay = 60;

export const handler = async (event: any) => {
  if (event.requestContext?.http?.method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed' });
  }

  let body: { text?: unknown };
  try {
    const parsed: unknown = JSON.parse(event.body || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse(400, { error: 'Invalid request body' });
    }
    body = parsed as { text?: unknown };
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON' });
  }

  if (typeof body.text !== 'string' || !body.text.trim()) {
    return jsonResponse(400, { error: 'Text required' });
  }
  const text = body.text.trim();
  if (text.length > 1000) return jsonResponse(400, { error: 'Text too long' });

  // The deterministic screen runs before Bedrock or any other external request.
  const deterministicCrisis = deterministicCrisisScreen(text);
  if (deterministicCrisis) {
    return jsonResponse(200, {
      concern: 'other',
      possibleCrisis: true,
      confidence: 'high',
      source: 'deterministic-crisis',
    });
  }

  const session = sessionFromRequest(event);
  if (!session) return jsonResponse(401, { error: 'Anonymous session required' });

  const sessionResult = await doc.send(new GetCommand({
    TableName: sessionsTable,
    Key: { sessionHash: session.hash },
    ConsistentRead: true,
  }));
  const expiresAt = sessionResult.Item?.expiresAt as number | undefined;
  if (!expiresAt || expiresAt <= Math.floor(Date.now() / 1000)) {
    return jsonResponse(401, { error: 'Anonymous session expired' });
  }

  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const ttl = Math.floor(Date.now() / 1000) + 24 * 60 * 60;
  try {
    await incrementCounter(session.hash, `session#${day}`, MAX_INTERPRETATIONS_PER_SESSION, ttl);
    const sourceIp = event.requestContext?.http?.sourceIp ?? 'unknown';
    const ipHash = createHash('sha256').update(sourceIp).digest('hex');
    await incrementCounter(`ip:${ipHash}`, `ip#${day}`, maxPerIpPerDay, ttl);
  } catch (error) {
    if (error instanceof Error && error.name === 'ConditionalCheckFailedException') {
      return jsonResponse(429, { error: 'Interpretation limit reached; choose a topic below.' });
    }
    console.error('Rate-limit storage failed', errorName(error));
    return jsonResponse(503, { error: 'Topic suggestions are temporarily unavailable.' });
  }

  // No Guardrail ID means the optional AI path remains disabled; the static
  // topic chooser and local classifier continue to work.
  if (!guardrailId || !guardrailVersion || !modelId) {
    return jsonResponse(200, {
      concern: 'other',
      possibleCrisis: false,
      confidence: 'low',
      source: 'guardrail-not-configured',
    });
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), BEDROCK_TIMEOUT_MS);
    try {
      const response = await bedrock.send(new ConverseCommand({
        modelId,
        system: [{ text: CLASSIFICATION_SYSTEM_PROMPT }],
        messages: [{ role: 'user', content: [{ text }] }],
        inferenceConfig: { maxTokens: 200, temperature: 0 },
        guardrailConfig: {
          guardrailIdentifier: guardrailId,
          guardrailVersion,
          trace: 'disabled',
        },
      }), { abortSignal: controller.signal });

      const classification = validateClassification(
        response.output?.message?.content?.[0]?.text ?? '',
      );
      if (classification.confidence === 'low') {
        return jsonResponse(200, {
          concern: 'other',
          possibleCrisis: classification.possibleCrisis,
          confidence: 'low',
          source: 'fallback',
        });
      }

      console.info(JSON.stringify({
        event: 'classification_usage',
        inputTokens: response.usage?.inputTokens ?? 0,
        outputTokens: response.usage?.outputTokens ?? 0,
      }));
      return jsonResponse(200, { ...classification, source: 'bedrock' });
    } catch (error) {
      if (attempt === 1) {
        console.error('Bedrock classification failed', errorName(error));
        return jsonResponse(200, {
          concern: 'other',
          possibleCrisis: false,
          confidence: 'low',
          source: 'fallback',
        });
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  return jsonResponse(200, {
    concern: 'other',
    possibleCrisis: false,
    confidence: 'low',
    source: 'fallback',
  });
};

async function incrementCounter(sessionHash: string, kind: string, limit: number, ttl: number) {
  await doc.send(new UpdateCommand({
    TableName: interpretationsTable,
    Key: { sessionHash, kind },
    UpdateExpression: 'SET #ttl = :ttl ADD #count :one',
    ConditionExpression: 'attribute_not_exists(#count) OR #count < :limit',
    ExpressionAttributeNames: { '#ttl': 'ttl', '#count': 'count' },
    ExpressionAttributeValues: { ':ttl': ttl, ':one': 1, ':limit': limit },
  }));
}

function errorName(error: unknown) {
  return error instanceof Error ? error.name : 'UnknownError';
}
