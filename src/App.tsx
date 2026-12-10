/**
 * AUXILIA — React SPA (static Amplify Hosting, no SSR)
 *
 * Access model: anonymous-first. No login wall.
 * Pathway engine is pure and runs locally; /api/* API Gateway routes
 * persist session + plan state when the backend is deployed.
 * Client-side crisis screen runs before any network call.
 */

import { useState, useEffect, useCallback, useMemo } from 'react';

import {
  deterministicCrisisScreen,
  deterministicCrisisScreenDetailed,
} from './lib/ai-contract';
import { advance, start, type Pathway } from './lib/engine';
import { SERVICES, filterServices, type ServiceResource } from './lib/services';

import distressPathway from '../pathways/distress.json';
import substancePathway from '../pathways/substance.json';
import crisisPathway from '../pathways/crisis.json';
import PrivacyNotice from './components/PrivacyNotice';
import amplifyOutputs from '../amplify_outputs.json';

const PATHWAYS: Record<string, Pathway> = {
  distress: distressPathway as Pathway,
  substance: substancePathway as Pathway,
  crisis: crisisPathway as Pathway,
};

const outputConfig = amplifyOutputs as { custom?: { apiUrl?: string } };
const API_BASE = import.meta.env.VITE_API_BASE || outputConfig.custom?.apiUrl || '';

function postApi(path: string, body: Record<string, unknown>) {
  return fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export default function App() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [activePathway, setActivePathway] = useState<string | null>(null);
  const [pathwayState, setPathwayState] = useState<any>(null);
  const [currentStep, setCurrentStep] = useState<any>(null);
  const [transitions, setTransitions] = useState<string[]>([]);
  const [crisisDetected, setCrisisDetected] = useState(false);
  const [crisisKeyword, setCrisisKeyword] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [apiConnected, setApiConnected] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [lang, setLang] = useState<'en' | 'sw'>('en');
  const [showPrivacy, setShowPrivacy] = useState(false);

  // --- Session lifecycle (spec §6) ---
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      let existing: string | null = null;
      try {
        existing = sessionStorage.getItem('auxilia_sid');
      } catch {
        // Session continues in memory when browser storage is unavailable.
      }

      try {
        const res = await postApi('/api/session', { action: 'create', sessionId: existing });
        if (res.ok) {
          const data = await res.json();
          if (mounted) {
            setSessionId(data.sessionId);
            setApiConnected(true);
            try {
              sessionStorage.setItem('auxilia_sid', data.sessionId);
            } catch {
              // Keep the session in memory when browser storage is unavailable.
            }
          }
        } else {
          if (mounted) {
            setApiConnected(false);
            setSessionId(existing);
          }
        }
      } catch {
        if (mounted) {
          setApiConnected(false);
          setSessionId(existing);
        }
      } finally {
        if (mounted) setSessionLoading(false);
      }
    };
    init();
    return () => { mounted = false; };
  }, []);

  // Connection status
  useEffect(() => {
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // --- Start a pathway ---
  const startPathway = useCallback((id: string) => {
    const pathway = PATHWAYS[id];
    if (!pathway) return;

    // Client-side crisis screen BEFORE anything else (spec §9 rule 1)
    if (id === 'crisis') {
      setCrisisDetected(true);
    }

    setActivePathway(id);
    setCrisisKeyword(null);
    setTransitions([]);
    setPathwayState({
      currentStepId: pathway.steps[0].id,
      visited: [pathway.steps[0].id],
      audit: [{ stepId: pathway.steps[0].id, ruleId: `start:${id}`, at: Date.now() }],
      state: {},
    });
    setCurrentStep(pathway.steps[0]);
    setError(null);
  }, []);

  // --- Client-side interpret: run crisis screen first, then API if available ---
  const handleInterpret = useCallback(async (text: string) => {
    // Rule 1: deterministic crisis screen first, before any network call
    const detailed = deterministicCrisisScreenDetailed(text);
    if (detailed.isCrisis) {
      setCrisisDetected(true);
      setCrisisKeyword(detailed.matchedKeyword ?? undefined);
    }

    if (!sessionId) return null;

    if (!apiConnected || !isOnline) {
      // Fallback ladder L2/L3 — works offline
      return {
        concern: 'other',
        possibleCrisis: detailed.isCrisis,
        confidence: 'low',
        source: 'local',
      };
    }

    try {
      const res = await postApi('/api/interpret', { text, sessionId });

      if (!res.ok) {
        return {
          concern: 'other',
          possibleCrisis: detailed.isCrisis,
          confidence: 'low',
          source: 'fallback',
        };
      }

      return await res.json();
    } catch {
      return {
        concern: 'other',
        possibleCrisis: detailed.isCrisis,
        confidence: 'low',
        source: 'fallback',
      };
    }
  }, [sessionId, apiConnected, isOnline]);

  // --- Advance a step (syncs to backend when connected) ---
  const handleStepInput = useCallback(async (input: string | null) => {
    if (!activePathway || !pathwayState) return;

    // Advance locally first (pure engine — instant, works offline)
    const pathway = PATHWAYS[activePathway];
    const clock = () => Date.now();
    const result = advance(pathway, pathwayState, input ?? null, clock);

    setPathwayState(result.state);
    setCurrentStep(result.step);
    setTransitions(result.transitions || []);
    setError(null);

    // Persist to backend when available
    if (sessionId && apiConnected && isOnline) {
      try {
        await postApi('/api/plan', { pathwayId: activePathway, input, sessionId });
      } catch {
        // Backend unreachable — local state is authoritative
      }
    }
  }, [sessionId, activePathway, pathwayState, apiConnected, isOnline]);

  // --- End session (spec §6: prominent End session control) ---
  const handleEndSession = async () => {
    if (!sessionId) return;
    try {
      await postApi('/api/session/end', { action: 'end', sessionId });
    } catch {
      // ignore
    }
    try {
      sessionStorage.removeItem('auxilia_sid');
    } catch {
      // Nothing to clear when browser storage is unavailable.
    }
    setSessionId(null);
    setActivePathway(null);
    setPathwayState(null);
    setCurrentStep(null);
    setTransitions([]);
    setCrisisDetected(false);
    setCrisisKeyword(null);
    setError(null);
  };

  // --- WhatsApp share ---
  const handleWhatsAppShare = useCallback(() => {
    if (!currentStep || currentStep.kind !== 'script') return;

    const step = currentStep as any;
    const message =
      step.whatsappScript ||
      step.body ||
      'I need support. Can you help me?';
    const url = `https://wa.me/?text=${encodeURIComponent(message)}`;

    // Try to open WhatsApp; fallback to copying text
    try {
      window.open(url, '_blank');
    } catch {
      navigator.clipboard.writeText(message);
    }
  }, [currentStep]);

  // --- Get translated text ---
  const t = (en: string, sw: string): string => (lang === 'sw' ? sw : en);

  // --- Render step based on kind ---
  const renderStep = () => {
    if (!currentStep) return null;

    switch (currentStep.kind) {
      case 'info':
      case 'action':
      case 'script': {
        const step = currentStep as any;
        const body = t(step.body, step.bodySw || step.body);
        return (
          <div className="step-fade">
            <p className="step-body">{body}</p>
            {step.whatsappScript && (
              <button
                className="btn btn-outline btn-full"
                onClick={handleWhatsAppShare}
                aria-label="Share via WhatsApp"
              >
                📱 Share via WhatsApp
              </button>
            )}
            {!step.whatsappScript && (
              <button
                className="btn btn-primary btn-full"
                onClick={() => handleStepInput(null)}
              >
                {t('Next step →', 'Hatua ifuatayo →')}
              </button>
            )}
          </div>
        );
      }

      case 'resource': {
        const pathway = PATHWAYS[activePathway!];
        const services = filterServices(SERVICES, currentStep.filter);
        return (
          <div className="step-fade">
            <p className="step-body">
              {t(
                'Here are verified support services near you.',
                'Hapa ni huduma za msaada zilizothibitishwa karibu na wewe.'
              )}
            </p>
            <div className="card">
              {services.length > 0 ? (
                services.map((s) => (
                  <div key={s.id} className="service-item">
                    <strong>{s.name}</strong>
                    <br />
                    <span>{s.kind}</span> · {s.campus}
                    <br />
                    📞 {s.phone}
                    {s.whatsapp && (
                      <>
                        <br />
                        📱 WhatsApp: {s.whatsapp}
                        <button
                          className="btn btn-outline"
                          onClick={() => {
                            const msg = `Hi ${s.name}, I was referred by AUXILIA. I need support.`;
                            window.open(
                              `https://wa.me/${s.whatsapp.replace(/\+/g, '')}?text=${encodeURIComponent(msg)}`,
                              '_blank'
                            );
                          }}
                          aria-label={`WhatsApp ${s.name}`}
                        >
                          Message on WhatsApp
                        </button>
                      </>
                    )}
                  </div>
                ))
              ) : (
                <p>{t('No services found for this category.', 'Huduma yoyote haipo.')}</p>
              )}
            </div>
            <button
              className="btn btn-primary btn-full"
              onClick={() => handleStepInput(null)}
            >
              {t('Next step →', 'Hatua ifuatayo →')}
            </button>
          </div>
        );
      }

      case 'choice': {
        const step = currentStep as any;
        const prompt = t(step.prompt, step.promptSw || step.prompt);
        return (
          <div className="step-fade">
            <p className="step-body">{prompt}</p>
            <div className="choice-list">
              {step.options.map((opt: any) => (
                <button
                  key={opt.label}
                  className="choice-btn"
                  onClick={() => handleStepInput(opt.label)}
                  aria-label={opt.label}
                >
                  {t(opt.label, opt.labelSw || opt.label)}
                </button>
              ))}
            </div>
          </div>
        );
      }

      case 'end': {
        const step = currentStep as any;
        const summary = t(step.summary, step.summarySw || step.summary);
        return (
          <div className="step-fade end-summary">
            <strong>{t('Your plan', 'Mpango wako')}</strong>
            <p>{summary}</p>
            <p>
              {t(
                'This pathway is complete. You can end your session anytime — all anonymous data is cleared immediately.',
                'Hii ni kamili. Unavaweza kuwa na msaada.',
              )}
            </p>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                className="btn btn-outline btn-full"
                onClick={() => {
                  if (typeof window !== 'undefined') {
                    window.print();
                  }
                }}
              >
                🖨️ {t('Print / Save plan', 'Print / Hifadhi mpango')}
              </button>
              <button
                className="btn btn-secondary btn-full"
                onClick={handleEndSession}
              >
                {t('End session', 'Weka mtu')}
              </button>
            </div>
          </div>
        );
      }

      default:
        return null;
    }
  };

  if (sessionLoading) {
    return (
      <div className="app">
        <div className="main">
          <div className="card">
            <h2>{t('Starting your session…', 'Inasasisha mtu…')}</h2>
            <p>AUXILIA is preparing your anonymous session.</p>
          </div>
        </div>
      </div>
    );
  }

  const pathway = activePathway ? PATHWAYS[activePathway] : null;

  return (
    <div className="app">
      <header className="header">
        <div className="logo">
          <span className="x-mark x-mark-animated" aria-hidden="true">
            ✕
          </span>
          AUXILIA
        </div>
        <div className="spacer" />
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            className="btn btn-outline"
            onClick={() => setLang((l) => (l === 'en' ? 'sw' : 'en'))}
            aria-label={lang === 'en' ? 'Switch to Kiswahili' : 'Switch to English'}
          >
            {lang === 'en' ? 'Kiswahili' : 'English'}
          </button>
          <span className="tagline">
            {t('AI-assisted support navigation', 'Msada ya AI')}
          </span>
        </div>
      </header>

      {sessionId && (
        <div className="session-banner">
          <span>
            {t('Anonymous session active — no account required', 'Hii ni ya pekee')}
          </span>
          <button className="end-session" onClick={handleEndSession}>
            {t('End session', 'Weka mtu')}
          </button>
        </div>
      )}

      {!apiConnected && sessionId && (
        <div className="card" style={{ marginBottom: '1rem' }}>
          <div className="connection-status">
            <span className="connection-dot" />
            {isOnline
              ? t('Backend not connected — running locally', 'Hii si')
              : t('Offline — pathway engine works without network', 'Hii si')}
          </div>
        </div>
      )}

      <main className="main">
        {crisisDetected && !activePathway && (
          <div className="crisis-banner crisis-pulse">
            <strong>{t('If you\'re in immediate danger:', 'Ukiwa hatua:')}</strong>
            {t(' call 999 or 112 in Kenya, or go to the nearest hospital.', ' piga 999 au 112.')}
            <br />
            <strong>{t('AUXILIA is not an emergency service.', 'AUXILIA si.')}</strong>
          </div>
        )}

        {!activePathway ? (
          <div>
            <h2>{t('What would help right now?', 'Ni nini unaweza?')}</h2>
            <p>{t('Choose a pathway. All are anonymous — no account needed.', 'Chagua.')}</p>
            <div className="pathway-grid">
              <div
                className="pathway-card"
                onClick={() => startPathway('distress')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && startPathway('distress')}
                aria-label={t('Emotional distress pathway', 'Hofu')}
              >
                <h3>{t('Emotional distress', 'Hofu')}</h3>
                <p>
                  {t(
                    'Low mood, anxiety, stress, study pressure, feeling alone.',
                    'Hofu, ugonjwa.'
                  )}
                </p>
              </div>
              <div
                className="pathway-card"
                onClick={() => startPathway('substance')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && startPathway('substance')}
                aria-label={t('Substance use pathway', 'Maovu')}
              >
                <h3>{t('Substance use', 'Maovu')}</h3>
                <p>
                  {t(
                    'Alcohol, cannabis, medication, or other substances.',
                    'Mvinyo, bangi.'
                  )}
                </p>
              </div>
              <div
                className="pathway-card"
                onClick={() => startPathway('crisis')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && startPathway('crisis')}
                aria-label={t('Crisis support pathway', 'Shwari')}
              >
                <h3>{t('Crisis support', 'Shwari')}</h3>
                <p>{t('Immediate help, crisis lines, emergency contacts.', 'msada')}</p>
              </div>
            </div>
          </div>
        ) : (
          <div>
            <button
              className="btn btn-outline"
              onClick={() => {
                setActivePathway(null);
                setPathwayState(null);
                setCurrentStep(null);
                setTransitions([]);
              }}
            >
              ← {t('Choose another pathway', 'Chagua nengine')}
            </button>
            {renderStep()}
          </div>
        )}
      </main>

      {showPrivacy && (
        <div className="app" style={{ padding: '2rem 1rem' }}>
          <button
            className="btn btn-outline"
            onClick={() => setShowPrivacy(false)}
            style={{ marginBottom: '1rem' }}
          >
            ← {t('Back', 'Rudi')}
          </button>
          <PrivacyNotice />
        </div>
      )}
      {!showPrivacy && (
        <footer className="footer">
          AUXILIA — {t('anonymous support navigation for Kenyan university students', 'msada')}
          {'. '}
          <button
            onClick={() => setShowPrivacy(true)}
            style={{
              background: 'none',
              border: 'none',
              color: '#0f6b6b',
              cursor: 'pointer',
              padding: 0,
              fontSize: 'inherit',
              textDecoration: 'underline',
            }}
          >
            {t('Privacy', 'Faragha')}
          </button>{' · '}
          <a href="#" target="_blank" rel="noopener noreferrer">
            {t('Not an emergency service', 'Hii si')}
          </a>
        </footer>
      )}
    </div>
  );
}
