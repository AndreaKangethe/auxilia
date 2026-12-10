import { describe, expect, it } from 'vitest';
import { filterServices, parsePublishedServices, type ServiceResource } from './services';

const candidate: ServiceResource = {
  id: 'service-1',
  name: 'Campus counselling',
  kind: 'counselling',
  campus: 'Main',
  hours: 'Mon-Fri 8:00-17:00',
  phone: '+254 700 000 000',
  url: 'https://example.org/contact',
  verificationSource: 'https://example.org/contact',
  verifiedAt: null,
  verificationStatus: 'pending',
  active: true,
};

describe('service directory visibility', () => {
  it('hides candidate contacts until provider verification is complete', () => {
    expect(filterServices([candidate], { kinds: ['crisis'] })).toEqual([]);
  });

  it('shows only active services with a recorded verification date', () => {
    const verified: ServiceResource = {
      ...candidate,
      active: true,
      verificationStatus: 'verified',
      verifiedAt: '2026-12-10',
    };
    expect(filterServices([verified], { kinds: ['counselling'] })).toEqual([verified]);
  });

  it('rejects malformed directory data instead of publishing broken contact links', () => {
    expect(() => parsePublishedServices([{ ...candidate, url: 'javascript:alert(1)' }])).toThrow();
  });
});
