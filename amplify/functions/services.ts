import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { z } from 'zod';

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const serviceTableName = process.env.SERVICES_TABLE_NAME;
const httpsUrl = z.string().url().refine((value) => new URL(value).protocol === 'https:');

const serviceSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(['counselling', 'clinic', 'recovery', 'crisis', 'peer']),
  campus: z.string(),
  hours: z.string(),
  phone: z.string(),
  whatsapp: z.string().optional(),
  url: httpsUrl,
  verificationSource: httpsUrl,
  verifiedAt: z.string().nullable(),
  verificationStatus: z.enum(['pending', 'verified']),
  active: z.boolean(),
});

export async function handler() {
  if (!serviceTableName) throw new Error('Service directory table is not configured.');

  const items: unknown[] = [];
  let exclusiveStartKey: Record<string, unknown> | undefined;
  do {
    const page = await doc.send(new ScanCommand({
      TableName: serviceTableName,
      FilterExpression: '#active = :active AND #verificationStatus = :verified AND attribute_exists(#verifiedAt)',
      ExpressionAttributeNames: {
        '#active': 'active',
        '#verificationStatus': 'verificationStatus',
        '#verifiedAt': 'verifiedAt',
      },
      ExpressionAttributeValues: { ':active': true, ':verified': 'verified' },
      ExclusiveStartKey: exclusiveStartKey,
    }));
    items.push(...(page.Items ?? []));
    exclusiveStartKey = page.LastEvaluatedKey;
  } while (exclusiveStartKey);

  const services = items.flatMap((item) => {
    const result = serviceSchema.safeParse(item);
    return result.success && result.data.verifiedAt ? [result.data] : [];
  }).sort((left, right) => left.name.localeCompare(right.name));

  return {
    statusCode: 200,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(services),
  };
}
