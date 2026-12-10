import { z } from 'zod';

export const SERVICE_KINDS = [
  'counselling',
  'clinic',
  'recovery',
  'crisis',
  'peer',
] as const;

export type ServiceKind = typeof SERVICE_KINDS[number];

const httpsUrlSchema = z.string().url().refine((value) => new URL(value).protocol === 'https:');

export const serviceResourceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(SERVICE_KINDS),
  campus: z.string().min(1),
  hours: z.string().min(1),
  phone: z.string().min(1),
  whatsapp: z.string().optional(),
  url: httpsUrlSchema,
  verificationSource: httpsUrlSchema,
  verifiedAt: z.string().nullable(),
  verificationStatus: z.enum(['pending', 'verified']),
  active: z.boolean(),
});

export type ServiceResource = z.infer<typeof serviceResourceSchema>;

const publishedServiceListSchema = z.array(serviceResourceSchema);

export function parsePublishedServices(value: unknown): ServiceResource[] {
  const parsed = publishedServiceListSchema.parse(value);
  return filterServices(parsed, {});
}

export function filterServices(
  services: ServiceResource[],
  filter: { kinds?: ServiceKind[]; campus?: string },
): ServiceResource[] {
  return services.filter((service) => {
    if (!service.active || service.verificationStatus !== 'verified' || !service.verifiedAt) return false;
    if (filter.kinds && !filter.kinds.includes(service.kind)) return false;
    if (filter.campus && service.campus !== filter.campus && service.campus !== 'National') return false;
    return true;
  });
}
