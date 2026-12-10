/**
 * AUXILIA — Privacy Notice (Kenya DPA 2019 compliance)
 *
 * Names AUXILIA's owner as data controller. Covers Bedrock cross-border
 * processing, sensitive health data, and user access/deletion rights.
 */

export default function PrivacyNotice() {
  return (
    <div className="card" style={{ maxWidth: '720px', margin: '0 auto' }}>
      <h2 style={{ color: '#0f6b6b', marginTop: 0 }}>Privacy Notice</h2>
      <p style={{ fontSize: '0.85rem', color: '#666', marginBottom: '1rem' }}>
        Last updated: 8 December 2026 · AUXILIA — AI-assisted support navigation
      </p>

      <h3 style={{ color: '#0f6b6b' }}>1. Who we are</h3>
      <p>
        AUXILIA is operated by the AUXILIA project team (data controller under
        the Kenya Data Protection Act, 2019). We provide anonymous support
        navigation for Kenyan university students.
      </p>

      <h3 style={{ color: '#0f6b6b' }}>2. What we collect</h3>
      <ul style={{ lineHeight: '1.8' }}>
        <li>
          <strong>Anonymous sessions:</strong> No name, email, or identifying
          information is required. A random session ID is held in this browser
          tab's session storage and sent with app requests. The server stores
          only its SHA-256 hash; the raw session ID is not written to a database.
        </li>
        <li>
          <strong>No free text is stored:</strong> Your description of your
          difficulty is processed in memory only and is never saved to a
          database.
        </li>
        <li>
          <strong>Structured pathway data only:</strong> We store your concern
          code, pathway ID, step state, and saved resource IDs — never your
          original words.
        </li>
        <li>
          <strong>Signed-in accounts (optional):</strong> Email address only,
          for saving your plan. No health data is stored in your account.
        </li>
      </ul>

      <h3 style={{ color: '#0f6b6b' }}>3. AI processing</h3>
      <p>
        AUXILIA uses Amazon Bedrock (AWS) solely for <strong>classification</strong>
        — it never generates the advice or support text you read. Your text is
        sent to Bedrock to determine which concern category best fits, then
        discarded. Processing may occur outside Kenya (cross-border transfer
        under AWS terms). No identifying information is sent with the text.
      </p>

      <h3 style={{ color: '#0f6b6b' }}>4. How we use your data</h3>
      <ul style={{ lineHeight: '1.8' }}>
        <li>
          To show you the right support pathway and resources.
        </li>
        <li>
          To save your plan if you choose to create an account.
        </li>
        <li>
          To run the evaluation harness (anonymous, aggregated only).
        </li>
      </ul>

      <h3 style={{ color: '#0f6b6b' }}>5. Your rights (Kenya DPA 2019)</h3>
      <ul style={{ lineHeight: '1.8' }}>
        <li>
          <strong>Access:</strong> Request a copy of your saved plan data.
        </li>
        <li>
          <strong>Deletion:</strong> Use the "End session" button to immediately
          delete your anonymous session and its browser session token. Delete your account to
          remove all saved plan data.
        </li>
        <li>
          <strong>Objection:</strong> Opt out of AI classification — the app
          works fully without it via the deterministic fallback.
        </li>
      </ul>

      <h3 style={{ color: '#0f6b6b' }}>6. Data retention</h3>
      <ul style={{ lineHeight: '1.8' }}>
        <li>
          Anonymous sessions: auto-deleted after 24 hours (DynamoDB TTL).
        </li>
        <li>
          Saved plans (signed-in): retained until you delete your account.
        </li>
      </ul>

      <h3 style={{ color: '#0f6b6b' }}>7. Health data</h3>
      <p>
        Information about your mental health or substance use is treated as
        sensitive personal data under the DPA 2019. It is processed only with
        your implicit consent (by using the app) and only for the purpose of
        navigation support. AUXILIA does not diagnose, predict risk, or share
        your data with third parties.
      </p>

      <h3 style={{ color: '#0f6b6b' }}>8. Contact</h3>
      <p>
        Questions about this notice or your data: privacy@auxilia.app
      </p>

      <hr style={{ margin: '1.5rem 0', border: 'none', borderTop: '1px solid #d9c3ad' }} />

      <p style={{ fontSize: '0.85rem', color: '#666' }}>
        AUXILIA is not an emergency service. If you are in immediate danger in
        Kenya, call 999 or 112, or go to the nearest hospital.
      </p>
    </div>
  );
}
