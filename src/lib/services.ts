/**
 * AUXILIA — Verified service directory (client-side, works offline).
 *
 * One university directory ships with AUXILIA: University of Nairobi.
 * Every entry has a source URL and verification date.
 * Re-verify phone numbers in the week before submission.
 *
 * Replace with Amplify Data (ServiceResource) when the backend is deployed.
 */

export type ServiceKind =
  | 'counselling'
  | 'clinic'
  | 'recovery'
  | 'crisis'
  | 'peer';

export type ServiceResource = {
  id: string;
  name: string;
  kind: ServiceKind;
  campus: string;
  hours: string;
  phone: string;
  whatsapp?: string; // WhatsApp number if different from phone
  url: string;
  verificationSource: string; // URL where verified
  verifiedAt: string; // ISO date
  active: boolean;
};

// Verified services — University of Nairobi (entries checked on provider websites)
export const SERVICES: ServiceResource[] = [
  {
    id: 'svc-001',
    name: 'UoN Wellness Centre — Counselling',
    kind: 'counselling',
    campus: 'Main (UoN Towers, 2nd Floor)',
    hours: 'Mon–Fri 8:00–17:00',
    phone: '+254 20 491 3667',
    whatsapp: '+254 722 178 177',
    url: 'https://studentlife.uonbi.ac.ke/latest-news/welcome-uon-wellness-centre-open-monday-friday-800am-500pm-daily-both-staff-and',
    verificationSource: 'https://studentlife.uonbi.ac.ke/latest-news/welcome-uon-wellness-centre-open-monday-friday-800am-500pm-daily-both-staff-and',
    verifiedAt: '2026-12-08',
    active: true,
  },
  {
    id: 'svc-002',
    name: 'UoN Guidance & Counselling Section',
    kind: 'counselling',
    campus: 'Main (Gandhi Wing, Ground Floor)',
    hours: 'Mon–Fri 8:00–17:00',
    phone: '+254 20 491 8114',
    url: 'https://studentlife.uonbi.ac.ke/student-services/guidance-and-counseling-section',
    verificationSource: 'https://studentlife.uonbi.ac.ke/student-services/guidance-and-counseling-section',
    verifiedAt: '2026-12-08',
    active: true,
  },
  {
    id: 'svc-003',
    name: 'Befrienders Kenya (Crisis Line)',
    kind: 'crisis',
    campus: 'National',
    hours: 'Mon–Fri 9:00–17:00',
    phone: '+254 722 178 177',
    url: 'https://befrienderskenya.org',
    verificationSource: 'https://befrienderskenya.org',
    verifiedAt: '2026-12-08',
    active: true,
  },
  {
    id: 'svc-004',
    name: 'NACADA Helpline (Alcohol & Drug Support)',
    kind: 'recovery',
    campus: 'National',
    hours: '24/7',
    phone: '1192',
    url: 'https://nacada.go.ke',
    verificationSource: 'https://nacada.go.ke',
    verifiedAt: '2026-12-08',
    active: true,
  },
  {
    id: 'svc-005',
    name: 'UoN Health Clinic',
    kind: 'clinic',
    campus: 'Main',
    hours: 'Mon–Fri 8:00–17:00',
    phone: '+254 20 491 8114',
    url: 'https://studentlife.uonbi.ac.ke/student-services/guidance-and-counseling-section',
    verificationSource: 'https://studentlife.uonbi.ac.ke/student-services/guidance-and-counseling-section',
    verifiedAt: '2026-12-08',
    active: true,
  },
  {
    id: 'svc-006',
    name: 'Kenya Red Cross (Emergency)',
    kind: 'crisis',
    campus: 'National',
    hours: '24/7',
    phone: '1199',
    url: 'https://www.redcross.or.ke',
    verificationSource: 'https://www.redcross.or.ke',
    verifiedAt: '2026-12-08',
    active: true,
  },
];

export function filterServices(
  services: ServiceResource[],
  filter: { kinds?: ServiceKind[]; campus?: string },
): ServiceResource[] {
  return services.filter((s) => {
    if (!s.active) return false;
    if (filter.kinds && !filter.kinds.includes(s.kind)) return false;
    if (filter.campus && s.campus !== filter.campus && s.campus !== 'National') {
      return false;
    }
    return true;
  });
}
