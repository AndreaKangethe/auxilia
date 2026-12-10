import { useEffect, useMemo, useState } from 'react';
import { fetchAuthSession } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';
import { Authenticator } from '@aws-amplify/ui-react';
import type { Schema } from '../../amplify/data/resource';
import { SERVICE_KINDS, type ServiceKind } from '../lib/services';
import { configureAmplifyClient } from '../lib/amplify-client';

type Props = { onClose: () => void };
type Resource = Schema['ServiceResource']['type'];
type Draft = {
  name: string;
  kind: ServiceKind;
  campus: string;
  hours: string;
  phone: string;
  whatsapp: string;
  url: string;
  verificationSource: string;
  verifiedAt: string;
  verificationStatus: 'pending' | 'verified';
  active: boolean;
};

const emptyDraft: Draft = {
  name: '',
  kind: 'counselling',
  campus: '',
  hours: '',
  phone: '',
  whatsapp: '',
  url: '',
  verificationSource: '',
  verifiedAt: '',
  verificationStatus: 'pending',
  active: true,
};

export default function ServiceDirectoryManager({ onClose }: Props) {
  const [configured, setConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    configureAmplifyClient()
      .then((ready) => { if (active) setConfigured(ready); })
      .catch(() => { if (active) setConfigured(false); });
    return () => { active = false; };
  }, []);

  return (
    <section className="account-panel service-manager" aria-labelledby="service-manager-title">
      <header className="account-panel-heading">
        <div>
          <p className="eyebrow">Team access only</p>
          <h2 id="service-manager-title">Service directory manager</h2>
        </div>
        <button className="btn btn-outline" onClick={onClose}>Close</button>
      </header>
      {configured === null ? <p role="status">Checking directory access…</p> : !configured ? (
        <p role="status">Directory management is unavailable until the Amplify backend is deployed.</p>
      ) : (
        <Authenticator loginMechanisms={['email']} passwordless={{ preferredAuthMethod: 'EMAIL_OTP' }}>
          {({ user }) => user ? <ManagerContent /> : <p>Sign in with an authorized team account.</p>}
        </Authenticator>
      )}
    </section>
  );
}

function ManagerContent() {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [resources, setResources] = useState<Resource[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const client = useMemo(() => generateClient<Schema>(), []);

  const loadResources = async () => {
    setLoading(true);
    setMessage('');
    try {
      const session = await fetchAuthSession();
      const groups = session.tokens?.idToken?.payload['cognito:groups'];
      const isManager = Array.isArray(groups) && groups.includes('ServiceManagers');
      setAuthorized(isManager);
      if (!isManager) return;

      const loaded: Resource[] = [];
      let nextToken: string | undefined;
      do {
        const page = await client.models.ServiceResource.list({ limit: 100, nextToken });
        if (page.errors?.length) throw new Error('Unable to load service resources.');
        loaded.push(...(page.data ?? []).filter((item): item is Resource => item !== null));
        nextToken = page.nextToken ?? undefined;
      } while (nextToken);
      setResources(loaded.sort((left, right) => left.name.localeCompare(right.name)));
    } catch {
      setMessage('Service resources could not be loaded. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadResources(); }, []);

  const startEditing = (resource: Resource) => {
    setEditingId(resource.id);
    setDraft({
      name: resource.name,
      kind: resource.kind ?? 'counselling',
      campus: resource.campus ?? '',
      hours: resource.hours ?? '',
      phone: resource.phone ?? '',
      whatsapp: resource.whatsapp ?? '',
      url: resource.url ?? '',
      verificationSource: resource.verificationSource,
      verifiedAt: resource.verifiedAt ?? '',
      verificationStatus: resource.verificationStatus ?? 'pending',
      active: resource.active,
    });
    setMessage('');
  };

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');
    if (draft.verificationStatus === 'verified' && !draft.verifiedAt) {
      setMessage('A verification date is required before marking a service verified.');
      return;
    }
    if (draft.verifiedAt && Number.isNaN(Date.parse(draft.verifiedAt))) {
      setMessage('Enter a valid verification date.');
      return;
    }
    for (const field of [draft.url, draft.verificationSource]) {
      try {
        if (new URL(field).protocol !== 'https:') throw new Error('HTTPS required');
      } catch {
        setMessage('Service and verification links must be valid HTTPS URLs.');
        return;
      }
    }

    setSaving(true);
    try {
      const input = {
        name: draft.name.trim(),
        kind: draft.kind,
        campus: draft.campus.trim(),
        hours: draft.hours.trim(),
        phone: draft.phone.trim(),
        whatsapp: draft.whatsapp.trim() || undefined,
        url: draft.url.trim(),
        verificationSource: draft.verificationSource.trim(),
        verifiedAt: draft.verifiedAt || undefined,
        verificationStatus: draft.verificationStatus,
        active: draft.active,
      };
      const result = editingId
        ? await client.models.ServiceResource.update({ id: editingId, ...input })
        : await client.models.ServiceResource.create(input);
      if (result.errors?.length || !result.data) throw new Error('Save failed.');
      setDraft(emptyDraft);
      setEditingId(null);
      await loadResources();
      setMessage('Service resource saved. Public listings include only active, verified records.');
    } catch {
      setMessage('Could not save this resource. Confirm your team access and try again.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (resource: Resource) => {
    if (!window.confirm(`Permanently remove ${resource.name} from the directory?`)) return;
    try {
      const result = await client.models.ServiceResource.delete({ id: resource.id });
      if (result.errors?.length) throw new Error('Delete failed.');
      setResources((current) => current.filter((item) => item.id !== resource.id));
      if (editingId === resource.id) {
        setEditingId(null);
        setDraft(emptyDraft);
      }
      setMessage('Service resource removed.');
    } catch {
      setMessage('Could not remove this resource. Confirm your team access and try again.');
    }
  };

  if (authorized === false) {
    return <p role="alert">This account is not in the ServiceManagers group. Ask an administrator to grant access.</p>;
  }

  return (
    <div className="account-content">
      {authorized === null ? <p role="status">Checking team permissions…</p> : (
        <>
          <p>Only team accounts in the Cognito <code>ServiceManagers</code> group can change listings. Public users see active entries only after provider verification is recorded.</p>
          <section className="card">
            <h3>{editingId ? 'Edit service' : 'Add service'}</h3>
            <form onSubmit={(event) => void save(event)}>
              <label>Service name<input required value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
              <label>Type
                <select value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value as ServiceKind })}>
                  {SERVICE_KINDS.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
                </select>
              </label>
              <label>Campus or area<input required value={draft.campus} onChange={(event) => setDraft({ ...draft, campus: event.target.value })} /></label>
              <label>Hours<input required value={draft.hours} onChange={(event) => setDraft({ ...draft, hours: event.target.value })} /></label>
              <label>Phone<input required type="tel" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} /></label>
              <label>WhatsApp (optional)<input type="tel" value={draft.whatsapp} onChange={(event) => setDraft({ ...draft, whatsapp: event.target.value })} /></label>
              <label>Service URL<input required type="url" value={draft.url} onChange={(event) => setDraft({ ...draft, url: event.target.value })} /></label>
              <label>Provider verification source<input required type="url" value={draft.verificationSource} onChange={(event) => setDraft({ ...draft, verificationSource: event.target.value })} /></label>
              <label>Verification status
                <select value={draft.verificationStatus} onChange={(event) => setDraft({ ...draft, verificationStatus: event.target.value as Draft['verificationStatus'] })}>
                  <option value="pending">Pending</option>
                  <option value="verified">Verified</option>
                </select>
              </label>
              <label>Verified on<input type="date" value={draft.verifiedAt} onChange={(event) => setDraft({ ...draft, verifiedAt: event.target.value })} /></label>
              <label className="consent-row">
                <input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} />
                Active
              </label>
              <div className="account-actions">
                {editingId && <button type="button" className="btn btn-outline" onClick={() => { setEditingId(null); setDraft(emptyDraft); }}>Cancel edit</button>}
                <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save service'}</button>
              </div>
            </form>
          </section>

          <section className="card">
            <h3>Directory resources</h3>
            {loading ? <p role="status">Loading resources…</p> : resources.length === 0 ? <p>No service resources have been added.</p> : (
              <ul className="saved-plan-list">
                {resources.map((resource) => (
                  <li key={resource.id}>
                    <strong>{resource.name}</strong> · {resource.verificationStatus} · {resource.active ? 'active' : 'inactive'}
                    <button className="text-button" onClick={() => startEditing(resource)}>Edit</button>
                    <button className="text-button" onClick={() => void remove(resource)}>Remove</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
      {message && <p role="status" className="notice">{message}</p>}
    </div>
  );
}
