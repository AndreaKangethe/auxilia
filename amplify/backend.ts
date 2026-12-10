/**
 * AUXILIA — Amplify Gen 2 backend definition.
 *
 * Two request paths (spec §5):
 * - Anonymous → API Gateway HTTP API (/api/*) → Lambda → DynamoDB (TTL 24h)
 * - Signed in → Cognito JWT → AppSync via Amplify Data
 *
 * Anonymous traffic never touches AppSync — no allow.guest() rules on
 * sensitive models. A random session token is held in browser session storage;
 * only its SHA-256 hash is persisted in DynamoDB.
 */

import { defineBackend } from '@aws-amplify/backend';
import { auth } from './auth/resource';
import { data } from './data/resource';

import { sessionFunction } from './functions/session-construct';
import { interpretFunction } from './functions/interpret-construct';
import { planFunction } from './functions/plan-construct';

import {
  Table,
  AttributeType,
  BillingMode,
} from 'aws-cdk-lib/aws-dynamodb';
import { Duration } from 'aws-cdk-lib';
import { Effect, PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { CorsHttpMethod, HttpApi, HttpMethod } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';

const backend = defineBackend({
  auth,
  data,
  sessionFunction,
  interpretFunction,
  planFunction,
});

const sessionLambda = backend.sessionFunction.resources.lambda;
const interpretLambda = backend.interpretFunction.resources.lambda;
const planLambda = backend.planFunction.resources.lambda;

// CDK scope for raw resources (Amplify Gen 2 backend exposes the stack via `backend.stack`)
const stack = backend.stack;

// --- Anonymous DynamoDB tables (spec §6: TTL, no free text) ---

const sessionsTable = new Table(stack, 'AnonymousSessionsTable', {
  tableName: 'auxilia-sessions',
  partitionKey: { name: 'sessionHash', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  pointInTimeRecovery: false,
  timeToLiveAttribute: 'expiresAt',
});

const interpretationsTable = new Table(stack, 'InterpretationsTable', {
  tableName: 'auxilia-interpretations',
  partitionKey: { name: 'sessionHash', type: AttributeType.STRING },
  sortKey: { name: 'kind', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: 'ttl',
});

const plansTable = new Table(stack, 'AnonymousPlansTable', {
  tableName: 'auxilia-plans',
  partitionKey: { name: 'sessionHash', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: 'ttl',
});

const bedrockModelId = process.env.BEDROCK_MODEL_ID ?? 'amazon.nova-micro-v1';

// --- Grant Lambda functions access to tables ---

sessionsTable.grantReadWriteData(sessionLambda);
sessionsTable.grantReadData(planLambda);

interpretationsTable.grantReadWriteData(interpretLambda);

plansTable.grantReadWriteData(planLambda);

// --- Bedrock access for interpret function ---

interpretLambda.addToRolePolicy(
  new PolicyStatement({
    effect: Effect.ALLOW,
    actions: ['bedrock:InvokeModel', 'bedrock:Converse'],
    resources: [`arn:aws:bedrock:${process.env.AWS_REGION ?? 'us-east-1'}::foundation-model/${bedrockModelId}`],
  })
);

// --- Environment variables ---

backend.sessionFunction.addEnvironment('SESSIONS_TABLE_NAME', sessionsTable.tableName);

backend.interpretFunction.addEnvironment('SESSIONS_TABLE_NAME', sessionsTable.tableName);
backend.interpretFunction.addEnvironment('INTERPRETATIONS_TABLE_NAME', interpretationsTable.tableName);
backend.interpretFunction.addEnvironment('BEDROCK_MODEL_ID', bedrockModelId);

backend.planFunction.addEnvironment('SESSIONS_TABLE_NAME', sessionsTable.tableName);
backend.planFunction.addEnvironment('PLANS_TABLE_NAME', plansTable.tableName);

// One browser-facing origin keeps the anonymous session token usable across
// all three routes. API Gateway handles CORS preflight.
const api = new HttpApi(stack, 'AuxiliaHttpApi', {
  corsPreflight: {
    allowOrigins: ['*'],
    allowMethods: [CorsHttpMethod.POST],
    allowHeaders: ['content-type'],
    allowCredentials: false,
    maxAge: Duration.hours(1),
  },
  defaultRouteSettings: {
    throttlingBurstLimit: 20,
    throttlingRateLimit: 10,
  },
});

const sessionIntegration = new HttpLambdaIntegration('SessionIntegration', sessionLambda);
const interpretIntegration = new HttpLambdaIntegration('InterpretIntegration', interpretLambda);
const planIntegration = new HttpLambdaIntegration('PlanIntegration', planLambda);

api.addRoutes({ path: '/api/session', methods: [HttpMethod.POST], integration: sessionIntegration });
api.addRoutes({ path: '/api/session/end', methods: [HttpMethod.POST], integration: sessionIntegration });
api.addRoutes({ path: '/api/interpret', methods: [HttpMethod.POST], integration: interpretIntegration });
api.addRoutes({ path: '/api/plan', methods: [HttpMethod.POST], integration: planIntegration });

backend.addOutput({ custom: { apiUrl: api.apiEndpoint } });

export { backend };
