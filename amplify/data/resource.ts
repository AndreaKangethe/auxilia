/**
 * AUXILIA Amplify Gen 2 data schema.
 *
 * Access model per spec §5:
 * - Anonymous traffic (random session token) → API Gateway HTTP API (/api/*)
 *   Never touches AppSync. No allow.guest() rules on sensitive models.
 * - Signed-in users → Cognito JWT → AppSync via Amplify Data.
 *
 * SupportPlan: owner-only — signed-in users can read/write their own plans.
 * ServiceResource: read-only to authenticated users, written by the team.
 */

import { a, defineData, type ClientSchema } from '@aws-amplify/backend';

export const schema = a.schema({
  SupportPlan: a
    .model({
      pathwayId: a.string().required(),
      pathwayVersion: a.integer().required(),
      steps: a.json(),
      status: a.enum(['active', 'completed', 'abandoned']),
      savedResources: a.string().array(),
    })
    .authorization((allow) => [allow.owner()]),

  ServiceResource: a
    .model({
      name: a.string().required(),
      kind: a.enum(['counselling', 'clinic', 'recovery', 'crisis', 'peer']),
      campus: a.string().required(),
      hours: a.string().required(),
      phone: a.string().required(),
      whatsapp: a.string(),
      url: a.string().required(),
      verificationSource: a.string().required(), // URL where the team verified
      verifiedAt: a.date(),
      verificationStatus: a.enum(['pending', 'verified']),
      active: a.boolean().required(),
    })
    .authorization((allow) => [
      allow.authenticated().to(['read']),
      allow.group('ServiceManagers').to(['create', 'update', 'delete']),
    ]),
});

export const data = defineData({
  schema,
});

export type Schema = ClientSchema<typeof schema>;
