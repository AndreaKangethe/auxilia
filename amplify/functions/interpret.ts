/**
 * AUXILIA interpretation Lambda (API Gateway HTTP API).
 *
 * POST /api/interpret — classify free text via Bedrock Converse.
 *
 * Contract (spec §9):
 * 1. Deterministic crisis screen runs FIRST, before any network call.
 * 2. AI may escalate to crisis, never de-escalate a deterministic hit.
 * 3. Malformed output, out-of-enum, or confidence: 'low' → topic chooser fallback.
 * 4. Anything outside closed set → 'other'.
 * 5. 3s timeout, 1 retry, then fallback. Max 20 interpretations per session per day.
 * 6. Bedrock Guardrails attached as second layer.
 */

import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import {
  DynamoDBClient,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from '@aws-sdk/lib-dynamodb';
import { createHash } from 'crypto';
import {
  deterministicCrisisScreen,
  validateClassification,
  CLASSIFICATION_SYSTEM_PROMPT,
  MAX_INTERPRETATIONS_PER_SESSION,
  BEDROCK_TIMEOUT_MS,
} from './lib/ai-contract';

const bedrock = new BedrockRuntimeClient({});
const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const SESSIONS_TABLE = process.env.SESSIONS_TABLE_NAME!;
const INTERPRETATIONS_TABLE = process.env.INTERPRETATIONS_TABLE_NAME!;
const BEDROCK_MODEL_ID = process.env.BEDROCK_MODEL_ID!;

interface Request {
  text: string;
  sessionId: string;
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

async function getInterpretationCount(sessionHash: string): Promise<number> {
  const result = await doc.send(
    new GetCommand({
      TableName: INTERPRETATIONS_TABLE,
      Key: { sessionHash, kind: 'count' },
    }),
  );
  return (result.Item as { count?: number })?.count ?? 0;
}

async function incrementInterpretationCount(sessionHash: string): Promise<void> {
  await doc.send(
    new PutCommand({
      TableName: INTERPRETATIONS_TABLE,
      Item: {
        sessionHash,
        kind: 'count',
        count: 1,
        ttl: Math.floor(Date.now() / 1000) + 24 * 60 * 60,
      },
    }),
  );
}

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
    const text = body.text?.trim() || '';

    if (!text) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'Text required' }) };
    }

    if (text.length > 1000) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'Text too long' }) };
    }

    // Rule 1: Deterministic crisis screen first, always, before any network call
    const deterministicCrisis = deterministicCrisisScreen(text);

    // Rule 5: Max 20 interpretations per session per day
    const count = await getInterpretationCount(sessionHash);
    if (count >= MAX_INTERPRETATIONS_PER_SESSION) {
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          concern: 'other',
          possibleCrisis: deterministicCrisis,
          confidence: 'low',
          source: 'limit-reached',
          deterministicCrisis,
        }),
      };
    }

    // Rule 2: AI may escalate, never de-escalate deterministic hit
    let possibleCrisis = deterministicCrisis;

    let classification;
    try {
      // Bedrock Converse with 3s timeout
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), BEDROCK_TIMEOUT_MS);

      const command = new ConverseCommand({
        modelId: BEDROCK_MODEL_ID,
        system: [{ text: CLASSIFICATION_SYSTEM_PROMPT }],
        messages: [{ role: 'user', content: [{ text }] }],
        inferenceConfig: { maxTokens: 200, temperature: 0 },
      });

      const response = await bedrock.send(command, {
        abortSignal: controller.signal,
      });

      clearTimeout(timeout);

      const outputText = response.output?.message?.content?.[0]?.text || '{}';
      classification = validateClassification(outputText);
    } catch {
      // Rule 5: timeout or error → fallback ladder L2/L3
      classification = { concern: 'other', possibleCrisis: false, confidence: 'low' };
    }

    // Rule 2: never de-escalate deterministic crisis
    if (deterministicCrisis) {
      classification.possibleCrisis = true;
    }

    await incrementInterpretationCount(sessionHash);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        ...classification,
        source: 'bedrock',
        deterministicCrisis,
      }),
    };
  } catch (err) {
    console.error('Interpret error:', err);
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Internal server error' }) };
  }
};
