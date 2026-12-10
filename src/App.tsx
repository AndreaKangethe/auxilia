import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  classifyLocally,
  deterministicCrisisScreenDetailed,
  concernToPathway,
  type ClassificationOutput,
} from './lib/ai-contract';
import { advance, start, type Pathway, type PathwayState, type PathwayStep } from './lib/engine';
import { filterServices, parsePublishedServices, type ServiceResource } from './lib/services';
import distressPathway from '../pathways/distress.json';
import substancePathway from '../pathways/substance.json';
import crisisPathway from '../pathways/crisis.json';
import PrivacyNotice from './components/PrivacyNotice';

const AccountPanel = lazy(() => import('./components/AccountPanel'));
const ServiceDirectoryManager = lazy(() => import('./components/ServiceDirectoryManager'));

const PATHWAYS: Record<string, Pathway> = {
  distress: distressPathway as Pathway,
  substance: substancePathway as Pathway,
  crisis: crisisPathway as Pathway,
};

const API_BASE = import.meta.env.VITE_API_BASE || '';

async function postApi(path: string, body: Record<string, unknown> = {}) {
  return fetch(`${API_BASE}${path}`, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export default function App() {
  const [activePathway, setActivePathway] = useState<string | null>(null);
  const [pathwayState, setPathwayState] = useState<PathwayState | null>(null);
  const [currentStep, setCurrentStep] = useState<PathwayStep | null>(null);
  const [description, setDescription] = useState('');
  const [sessionActive, setSessionActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [showServiceManager, setShowServiceManager] = useState(false);
  const [services, setServices] = useState<ServiceResource[]>([]);
  const [serviceDirectoryLoading, setServiceDirectoryLoading] = useState(true);
  const [serviceDirectoryUnavailable, setServiceDirectoryUnavailable] = useState(false);
  const sessionPromise = useRef<Promise<boolean> | null>(null);
  const syncAvailable = useRef(true);

  useEffect(() => {
    const handleOnline = () => setNotice('');
    const handleOffline = () => setNotice('You are offline. The topic chooser and pathways still work.');
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    if (!navigator.onLine) handleOffline();
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!API_BASE) {
      setServiceDirectoryUnavailable(true);
      setServiceDirectoryLoading(false);
      return;
    }
    let active = true;
    fetch(`${API_BASE}/api/services`, { cache: 'no-store', credentials: 'omit' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Service directory is unavailable.');
        return parsePublishedServices(await response.json());
      })
      .then((loaded) => { if (active) setServices(loaded); })
      .catch(() => { if (active) setServiceDirectoryUnavailable(true); })
      .finally(() => { if (active) setServiceDirectoryLoading(false); });
    return () => { active = false; };
  }, []);

  const ensureSession = useCallback(async () => {
    if (!API_BASE) return false;
    if (sessionPromise.current) return sessionPromise.current;
    const request = (async () => {
      try {
        const response = await postApi('/api/session', { action: 'create' });
        if (!response.ok) return false;
        syncAvailable.current = true;
        setSessionActive(true);
        return true;
      } catch {
        return false;
      }
    })();
    sessionPromise.current = request;
    try {
      return await request;
    } finally {
      sessionPromise.current = null;
    }
  }, []);

  const startPathway = useCallback((id: string) => {
    const pathway = PATHWAYS[id];
    if (!pathway) return;
    const nextState = start(pathway, () => Date.now());
    setActivePathway(id);
    setPathwayState(nextState);
    setCurrentStep(pathway.steps[0] ?? null);
    setDescription('');
    setNotice('');
    if (id !== 'crisis') void ensureSession();
  }, [ensureSession]);

  const handleInterpret = async () => {
    const text = description.trim();
    if (!text) {
      setNotice('Add a few words, or choose a topic below.');
      return;
    }
    if (text.length > 1000) {
      setNotice('Please keep your description under 1,000 characters.');
      return;
    }

    setDescription('');
    setBusy(true);
    setNotice('');
    try {
      const crisis = deterministicCrisisScreenDetailed(text);
      if (crisis.isCrisis) {
        startPathway('crisis');
        return;
      }

      let interpretation: ClassificationOutput | null = null;
      if (API_BASE && navigator.onLine && await ensureSession()) {
        try {
          const response = await postApi('/api/interpret', { text });
          if (response.ok) interpretation = await response.json() as ClassificationOutput;
        } catch {
          // A local topic match remains available when the API is unreachable.
        }
      }

      const localClassification = classifyLocally(text);
      const result = interpretation && interpretation.confidence !== 'low' && interpretation.concern !== 'other'
        ? {
          ...interpretation,
          possibleCrisis: interpretation.possibleCrisis || localClassification.possibleCrisis,
        }
        : {
          ...localClassification,
          possibleCrisis: localClassification.possibleCrisis || Boolean(interpretation?.possibleCrisis),
        };
      if (result.possibleCrisis) {
        startPathway('crisis');
      } else if (result.confidence !== 'low' && result.concern !== 'other') {
        startPathway(concernToPathway(result.concern));
      } else {
        setNotice('Choose the topic that feels closest. You can change your choice at any time.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleStepInput = async (input: string | null) => {
    if (!activePathway || !pathwayState) return;
    const pathway = PATHWAYS[activePathway];
    const result = advance(pathway, pathwayState, input, () => Date.now());
    setPathwayState(result.state);
    setCurrentStep(result.step);

    if (API_BASE && (sessionActive || sessionPromise.current)) {
      const sessionReady = sessionActive || await sessionPromise.current;
      if (sessionReady && !navigator.onLine) {
        syncAvailable.current = false;
        setNotice('Your plan is still available on this device; syncing is unavailable.');
      } else if (sessionReady && syncAvailable.current) {
        try {
          const response = await postApi('/api/plan', { pathwayId: activePathway, input });
          if (!response.ok) {
            syncAvailable.current = false;
            setNotice('Your plan is still available on this device; syncing is unavailable.');
          }
        } catch {
          syncAvailable.current = false;
          setNotice('Your plan is still available on this device; syncing is unavailable.');
        }
      }
    }
  };

  const handleEndSession = async () => {
    if (API_BASE) {
      try {
        if (sessionPromise.current) await sessionPromise.current;
        await postApi('/api/session/end', { action: 'end' });
      } catch {
        setNotice('The session could not be cleared on the server. Close this browser tab to end local access.');
      }
    }
    setSessionActive(false);
    setDescription('');
    setActivePathway(null);
    setPathwayState(null);
    setCurrentStep(null);
  };

  const renderStep = () => {
    if (!currentStep) return null;
    if (currentStep.kind === 'choice') {
      return (
        <section className="card" aria-labelledby="step-prompt">
          <h2 id="step-prompt">{currentStep.prompt}</h2>
          <div className="choice-list">
            {currentStep.options.map((option) => (
              <button className="choice-btn" key={option.label} onClick={() => void handleStepInput(option.label)}>
                {option.label}
              </button>
            ))}
          </div>
        </section>
      );
    }
    if (currentStep.kind === 'resource') {
      const visibleServices = filterServices(services, currentStep.filter);
      return (
        <section className="card">
          <h2>Support resources</h2>
          <p>Only active, provider-verified contacts are shown here.</p>
          {serviceDirectoryLoading && <p role="status">Loading verified contacts…</p>}
          {serviceDirectoryUnavailable && <p role="status">The verified service directory is unavailable. Try again later or use the topic chooser.</p>}
          {!serviceDirectoryUnavailable && visibleServices.length === 0 && <p>No verified contacts are currently listed for this pathway.</p>}
          {visibleServices.map((service) => (
            <div className="service-item" key={service.id}>
              <strong>{service.name}</strong>
              <br />{service.campus} · {service.hours}
              <br /><a href={`tel:${service.phone}`}>{service.phone}</a>
              <br /><a href={service.verificationSource} target="_blank" rel="noreferrer">Provider source</a>
              {service.verifiedAt && <p>Verified {service.verifiedAt}</p>}
            </div>
          ))}
          <button className="btn btn-primary btn-full" onClick={() => void handleStepInput(null)}>Continue</button>
        </section>
      );
    }
    if (currentStep.kind === 'end') {
      return (
        <section className="card end-summary">
          <h2>Your next step</h2>
          <p>{currentStep.summary}</p>
          <p>AUXILIA is not an emergency service and does not diagnose or predict risk.</p>
          <button className="btn btn-secondary btn-full" onClick={() => void handleEndSession()}>End session</button>
        </section>
      );
    }
    return (
      <section className="card">
        <p className="step-body">{currentStep.body}</p>
        {currentStep.kind === 'script' && currentStep.whatsappScript && (
          <button className="btn btn-outline btn-full" onClick={() => {
            const message = currentStep.whatsappScript;
            if (!message) return;
            void navigator.clipboard.writeText(message).catch(() => {
              setNotice('Clipboard access is unavailable on this device. You can select and copy the message text.');
            });
          }}>
            Copy message
          </button>
        )}
        <button className="btn btn-primary btn-full" onClick={() => void handleStepInput(null)}>Next step</button>
      </section>
    );
  };

  return (
    <div className="app">
      <header className="header">
        <a className="logo" href="/" aria-label="AUXILIA home">
          <span className="x-mark" aria-hidden="true">✕</span>
          <span>AUXILIA <small>— AI-assisted support navigation</small></span>
        </a>
        <span className="spacer" />
        <button className="btn btn-outline account-trigger" onClick={() => setShowAccount(true)}>
          Account / saved plans
        </button>
      </header>

      <main className="main">
        {notice && <p className="notice" role="status">{notice}</p>}
        {!activePathway ? (
          <>
            <p className="prototype-warning">Prototype notice: pathway text and campus contacts still require qualified and provider review. For immediate danger in Kenya, call 999 or 112.</p>
            <section className="hero">
              <p className="eyebrow">Connecting people to support.</p>
              <h1>The next step, made clear.</h1>
              <p className="swahili-tagline">Hatua inayofuata</p>
              <p>You don't have to explain it perfectly.</p>
            </section>

            <section className="card" aria-labelledby="describe-heading">
              <h2 id="describe-heading">What would help right now?</h2>
              <label htmlFor="description">Share only what you are comfortable sharing (optional)</label>
              <textarea
                id="description"
                maxLength={1000}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="For example: I've been feeling overwhelmed by exams."
                rows={4}
              />
              <p className="privacy-inline">If you ask for a topic suggestion, your text is sent to the optional classification service. When enabled, Amazon Bedrock classifies it; it is not saved by AUXILIA. AI does not write your guidance. You can browse topics without sending text.</p>
              <button className="btn btn-primary btn-full" disabled={busy} onClick={() => void handleInterpret()}>
                {busy ? 'Finding a topic…' : 'Suggest a topic'}
              </button>
            </section>

            <section aria-labelledby="topics-heading">
              <h2 id="topics-heading">Or browse support topics</h2>
              <div className="pathway-grid">
                <button className="pathway-card" onClick={() => startPathway('distress')}>
                  <h3>Emotional distress</h3><p>Low mood, anxiety, study pressure, or feeling alone.</p>
                </button>
                <button className="pathway-card" onClick={() => startPathway('substance')}>
                  <h3>Substance use</h3><p>Alcohol, cannabis, medication, or recovery support.</p>
                </button>
                <button className="pathway-card" onClick={() => startPathway('crisis')}>
                  <h3>Urgent support</h3><p>Immediate safety, emergency contacts, and reaching someone now.</p>
                </button>
              </div>
            </section>
          </>
        ) : (
          <>
            <p className="prototype-warning">Prototype pathway · review pending</p>
            {activePathway === 'crisis' && (
              <section className="crisis-banner" aria-label="Emergency contacts">
                <strong>If you or someone else is in immediate danger, call </strong>
                <a href="tel:999">999</a> or <a href="tel:112">112</a> in Kenya, or go to the nearest hospital.
                <p>AUXILIA is not an emergency service and cannot provide immediate intervention.</p>
              </section>
            )}
            <button className="btn btn-outline" onClick={() => { setActivePathway(null); setPathwayState(null); setCurrentStep(null); }}>← Choose another topic</button>
            <h1>{PATHWAYS[activePathway].title}</h1>
            {renderStep()}
            {activePathway !== 'crisis' && pathwayState && (
              <button className="btn btn-outline btn-full" onClick={() => setShowAccount(true)}>
                Save this pathway to my account
              </button>
            )}
            {!currentStep && pathwayState?.ended && (
              <section className="card end-summary">
                <h2>Your next step</h2>
                <p>{pathwayState.ended.summary}</p>
                <p>AUXILIA is not an emergency service and does not diagnose or predict risk.</p>
                <button className="btn btn-secondary btn-full" onClick={() => void handleEndSession()}>End session</button>
              </section>
            )}
            {pathwayState?.audit.length ? (
              <details className="audit-details">
                <summary>How this step was chosen</summary>
                <ol>{pathwayState.audit.map((entry, index) => <li key={`${entry.ruleId}-${index}`}>{entry.stepId}: {entry.ruleId}</li>)}</ol>
              </details>
            ) : null}
          </>
        )}

        {showPrivacy && <PrivacyNotice />}
        {showAccount && (
          <Suspense fallback={<p role="status">Opening account options…</p>}>
            <AccountPanel
              pathway={activePathway && activePathway !== 'crisis' ? PATHWAYS[activePathway] : undefined}
              pathwayState={activePathway && activePathway !== 'crisis' ? pathwayState ?? undefined : undefined}
              onClose={() => setShowAccount(false)}
              onSaved={() => {
                setShowAccount(false);
                void handleEndSession();
              }}
            />
          </Suspense>
        )}
        {showServiceManager && (
          <Suspense fallback={<p role="status">Opening service directory manager…</p>}>
            <ServiceDirectoryManager onClose={() => setShowServiceManager(false)} />
          </Suspense>
        )}
      </main>

      <footer className="footer">
        <span>AUXILIA — AI-assisted support navigation · Not an emergency service.</span>
        {sessionActive && <button className="end-session" onClick={() => void handleEndSession()}>End session</button>}
        <button className="privacy-button" onClick={() => setShowPrivacy((show) => !show)}>{showPrivacy ? 'Hide privacy notice' : 'Privacy'}</button>
        <button className="privacy-button" onClick={() => setShowServiceManager(true)}>Manage service directory</button>
        <span>Emergency in Kenya: <a href="tel:999">999</a> or <a href="tel:112">112</a>.</span>
      </footer>
    </div>
  );
}
