/**
 * AUXILIA — Amplify Gen 2 backend definition.
 *
 * Two request paths (spec §5):
 * - Anonymous → API Gateway HTTP API (/api/*) → Lambda → DynamoDB (TTL 24h)
 * - Signed in → Cognito JWT → AppSync via Amplify Data
 *
 * Anonymous traffic never touches AppSync — no allow.guest() rules on
 * sensitive models. A random session token is held in a Secure, HttpOnly cookie;
 * only its SHA-256 hash is persisted in DynamoDB.
 */

import { defineBackend } from '@aws-amplify/backend';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { apiFunction } from './functions/api-construct';

import {
  Table,
  AttributeType,
  BillingMode,
} from 'aws-cdk-lib/aws-dynamodb';
import { Duration } from 'aws-cdk-lib';
import { Effect, PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { FunctionUrlAuthType, HttpMethod } from 'aws-cdk-lib/aws-lambda';
import { CfnUserPoolGroup } from 'aws-cdk-lib/aws-cognito';

const backend = defineBackend({
  auth,
  data,
  apiFunction,
});

const apiLambda = backend.apiFunction.resources.lambda;

const stack = backend.stack;
new CfnUserPoolGroup(stack, 'ServiceManagersUserPoolGroup', {
  userPoolId: backend.auth.resources.cfnResources.cfnUserPool.ref,
  groupName: 'ServiceManagers',
  description: 'Trusted staff who curate provider-verified service directory entries.',
});

const appOrigin = process.env.APP_ORIGIN;
if (!appOrigin || !/^https:\/\/[^/]+$/.test(appOrigin)) {
  throw new Error('Set APP_ORIGIN to the exact HTTPS Amplify Hosting origin before deploying.');
}

const sessionsTable = new Table(stack, 'AnonymousSessionsTable', {
  partitionKey: { name: 'sessionHash', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  pointInTimeRecovery: false,
  timeToLiveAttribute: 'expiresAt',
});

const interpretationsTable = new Table(stack, 'InterpretationsTable', {
  partitionKey: { name: 'sessionHash', type: AttributeType.STRING },
  sortKey: { name: 'kind', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: 'ttl',
});

const plansTable = new Table(stack, 'AnonymousPlansTable', {
  partitionKey: { name: 'sessionHash', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: 'ttl',
});
const servicesTable = backend.data.resources.tables.ServiceResource;

const bedrockModelId = process.env.BEDROCK_MODEL_ID ?? 'amazon.nova-micro-v1';
sessionsTable.grantReadWriteData(apiLambda);
interpretationsTable.grantReadWriteData(apiLambda);
plansTable.grantReadWriteData(apiLambda);
servicesTable.grantReadData(apiLambda);

backend.apiFunction.addEnvironment('APP_ORIGIN', appOrigin);
backend.apiFunction.addEnvironment('SESSIONS_TABLE_NAME', sessionsTable.tableName);
backend.apiFunction.addEnvironment('INTERPRETATIONS_TABLE_NAME', interpretationsTable.tableName);
backend.apiFunction.addEnvironment('PLANS_TABLE_NAME', plansTable.tableName);
backend.apiFunction.addEnvironment('SERVICES_TABLE_NAME', servicesTable.tableName);
backend.apiFunction.addEnvironment('BEDROCK_MODEL_ID', bedrockModelId);
backend.apiFunction.addEnvironment('BEDROCK_GUARDRAIL_ID', process.env.BEDROCK_GUARDRAIL_ID ?? '');
backend.apiFunction.addEnvironment('BEDROCK_GUARDRAIL_VERSION', process.env.BEDROCK_GUARDRAIL_VERSION ?? '');

if (process.env.BEDROCK_GUARDRAIL_ID && process.env.BEDROCK_GUARDRAIL_VERSION) {
  const region = process.env.AWS_REGION ?? 'us-east-1';
  apiLambda.addToRolePolicy(new PolicyStatement({
    effect: Effect.ALLOW,
    actions: ['bedrock:InvokeModel', 'bedrock:Converse', 'bedrock:ApplyGuardrail'],
    resources: [
      `arn:aws:bedrock:${region}::foundation-model/${bedrockModelId}`,
      `arn:aws:bedrock:${region}:${stack.account}:guardrail/${process.env.BEDROCK_GUARDRAIL_ID}`,
    ],
  }));
}

const functionUrl = apiLambda.addFunctionUrl({
  authType: FunctionUrlAuthType.NONE,
  cors: {
    allowedOrigins: [appOrigin],
    allowedMethods: [HttpMethod.GET, HttpMethod.POST],
    allowedHeaders: ['content-type'],
    allowCredentials: true,
    maxAge: Duration.hours(1),
  },
});

backend.addOutput({ custom: { apiUrl: functionUrl.url } });

export { backend };
