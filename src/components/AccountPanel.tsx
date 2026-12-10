import { useEffect, useMemo, useState } from 'react';
import { deleteUser } from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';
import { Authenticator } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import type { Schema } from '../../amplify/data/resource';
import { configureAmplifyClient } from '../lib/amplify-client';
import type { Pathway, PathwayState } from '../lib/engine';
import { createSavedPathwaySnapshot } from '../lib/saved-plan';

type Props = {
  pathway?: Pathway;
  pathwayState?: PathwayState;
  onClose: () => void;
  onSaved: () => void;
};

type SavedPlan = Schema['SupportPlan']['type'];

export default function AccountPanel({ pathway, pathwayState, onClose, onSaved }: Props) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [configError, setConfigError] = useState(false);

  useEffect(() => {
    let active = true;
    configureAmplifyClient()
      .then((ready) => { if (active) setConfigured(ready); })
      .catch(() => { if (active) setConfigError(true); });
    return () => { active = false; };
  }, []);

  return (
    <section className="account-panel" aria-labelledby="account-title">
      <header className="account-panel-heading">
        <div>
          <p className="eyebrow">Optional account</p>
          <h2 id="account-title">Saved pathways</h2>
        </div>
        <button className="btn btn-outline" onClick={onClose}>Close</button>
      </header>
      {configError ? (
        <p role="alert">Account setup failed. The anonymous pathway remains available.</p>
      ) : configured === null ? (
        <p role="status">Checking account availability…</p>
      ) : !configured ? (
        <p role="status">Accounts are unavailable until the Amplify backend is deployed. Continue anonymously.</p>
      ) : (
        <Authenticator
          loginMechanisms={['email']}
          passwordless={{ preferredAuthMethod: 'EMAIL_OTP' }}
        >
          {({ user, signOut }) => user ? (
            <AccountContent
              pathway={pathway}
              pathwayState={pathwayState}
              onClose={onClose}
              onSaved={onSaved}
              onSignOut={() => { void signOut?.(); }}
            />
          ) : <p>Sign in or create an account to see saved pathways.</p>}
        </Authenticator>
      )}
    </section>
  );
}

function AccountContent({
  pathway,
  pathwayState,
  onClose,
  onSaved,
  onSignOut,
}: Props & { onSignOut: () => void }) {
  const [plans, setPlans] = useState<SavedPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [consent, setConsent] = useState(false);
  const [message, setMessage] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<SavedPlan | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const client = useMemo(() => generateClient<Schema>(), []);

  const loadPlans = async () => {
    setLoading(true);
    try {
      const loaded: SavedPlan[] = [];
      let nextToken: string | undefined;
      do {
        const page = await client.models.SupportPlan.list({ limit: 100, nextToken });
        if (page.errors?.length) throw new Error('Could not load saved pathways.');
        loaded.push(...(page.data ?? []).filter((plan): plan is SavedPlan => plan !== null));
        nextToken = page.nextToken ?? undefined;
      } while (nextToken);
      setPlans(loaded);
    } catch {
      setMessage('Saved pathways could not be loaded. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadPlans(); }, []);

  const savePlan = async () => {
    if (!pathway || !pathwayState || !consent) return;
    setSaving(true);
    setMessage('');
    try {
      const structuredPlan = createSavedPathwaySnapshot(pathway, pathwayState);
      const result = await client.models.SupportPlan.create({
        pathwayId: pathway.id,
        pathwayVersion: pathway.version,
        steps: structuredPlan,
        status: pathwayState.ended ? 'completed' : 'active',
        savedResources: [],
      });
      if (result.errors?.length || !result.data) throw new Error('Could not save this pathway.');
      await loadPlans();
      setMessage('Pathway saved. Your original description was not copied.');
      onSaved();
    } catch {
      setMessage('This pathway could not be saved. Your anonymous plan is unchanged.');
    } finally {
      setSaving(false);
    }
  };

  const removePlan = async (id: string) => {
    try {
      const result = await client.models.SupportPlan.delete({ id });
      if (result.errors?.length) throw new Error('Delete failed.');
      setPlans((current) => current.filter((plan) => plan.id !== id));
      setSelectedPlan(null);
      setMessage('Saved pathway deleted.');
    } catch {
      setMessage('The saved pathway could not be deleted.');
    }
  };

  const removeAccount = async () => {
    if (!window.confirm('Delete your account and every saved pathway? This cannot be undone.')) return;
    setDeletingAccount(true);
    setMessage('');
    try {
      let nextToken: string | undefined;
      do {
        const page = await client.models.SupportPlan.list({ limit: 100, nextToken });
        if (page.errors?.length) throw new Error('Could not list plans.');
        for (const plan of page.data ?? []) {
          if (!plan) continue;
          const result = await client.models.SupportPlan.delete({ id: plan.id });
          if (result.errors?.length) throw new Error('Could not delete all saved plans.');
        }
        nextToken = page.nextToken ?? undefined;
      } while (nextToken);
      await deleteUser();
      onClose();
    } catch {
      setMessage('Account deletion did not finish. Some saved plans may remain; retry from the signed-in account.');
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="account-content">
      <div className="account-actions">
        <button className="btn btn-outline" onClick={onSignOut}>Sign out</button>
        <button className="btn btn-danger" disabled={deletingAccount} onClick={() => void removeAccount()}>
          {deletingAccount ? 'Deleting…' : 'Delete account and saved plans'}
        </button>
      </div>

      {pathway && pathwayState && (
        <section className="card">
          <h3>Save this pathway</h3>
          <p>Only the selected pathway steps, saved resource IDs, and decision audit are copied. The original description is never copied.</p>
          <label className="consent-row">
            <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
            I want to save this structured pathway to my account.
          </label>
          <button className="btn btn-primary btn-full" disabled={!consent || saving} onClick={() => void savePlan()}>
            {saving ? 'Saving…' : 'Save this pathway to my account'}
          </button>
        </section>
      )}

      <section className="card">
        <h3>Your saved pathways</h3>
        {loading ? <p role="status">Loading saved pathways…</p> : plans.length === 0 ? (
          <p>Your folder is empty. Nothing is saved unless you choose to save a pathway.</p>
        ) : (
          <ul className="saved-plan-list">
            {plans.map((plan) => (
              <li key={plan.id}>
                <button className="saved-plan-link" onClick={() => setSelectedPlan(plan)}>
                  {plan.pathwayId} · {plan.status ?? 'active'}
                </button>
                <button className="text-button" onClick={() => void removePlan(plan.id)}>Delete</button>
              </li>
            ))}
          </ul>
        )}
        {selectedPlan && (
          <div className="saved-plan-detail">
            <h4>{selectedPlan.pathwayId} pathway</h4>
            <p>Version {selectedPlan.pathwayVersion} · {selectedPlan.status ?? 'active'}</p>
            <pre>{JSON.stringify(selectedPlan.steps, null, 2)}</pre>
          </div>
        )}
      </section>
      {message && <p role="status" className="notice">{message}</p>}
    </div>
  );
}
