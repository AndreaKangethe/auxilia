export default function PrivacyNotice() {
  return (
    <section className="card" aria-labelledby="privacy-title">
      <h2 id="privacy-title">Privacy notice</h2>
      <p><strong>Prototype status:</strong> this notice and the data-controller details must be reviewed before public launch. Do not enter identifying information.</p>

      <h3>Who is responsible</h3>
      <p>The project's legal data-controller name and a working privacy contact have not yet been provided. AUXILIA must not be used with real personal or health information until those details are published.</p>

      <h3>Anonymous sessions</h3>
      <p>When a pathway or topic suggestion uses the backend, AUXILIA creates a random session and places its token in a Secure, HttpOnly, SameSite=Strict cookie. The database stores a SHA-256 hash of that token, structured pathway state, and an expiry time. It does not store your original description.</p>
      <p>Interpretation rate limits use a daily counter associated with your session and a hash of the network IP address. These counters expire automatically. API responses are marked no-store.</p>
      <p>Choose <strong>End session</strong> to delete the anonymous session, saved pathway state, and session counters. DynamoDB TTL also removes expired records; TTL deletion may be delayed by AWS after expiry.</p>

      <h3>Optional topic suggestion</h3>
      <p>If you choose to request a topic suggestion, the text is sent to the configured backend. Amazon Bedrock may classify it only when a model and Bedrock Guardrail are configured; the model does not write user-facing guidance. When Bedrock is unavailable or not configured, AUXILIA uses its local keyword fallback and topic chooser. Do not include names or other identifying details.</p>

      <h3>Accounts and saved plans</h3>
      <p>Account sign-in is optional and uses email verification. An account begins with an empty saved-pathways folder. Saving requires a separate affirmative action and copies only the structured pathway, pathway steps, and decision audit; the original description is not copied. You can delete individual saved pathways or delete your account and its saved pathways.</p>

      <h3>Health and crisis information</h3>
      <p>Pathway content is awaiting qualified review. Service listings are managed by authorized team members and appear only after provider verification is recorded. AUXILIA is not an emergency service, does not diagnose, and does not predict risk. For immediate danger in Kenya, call <a href="tel:999">999</a> or <a href="tel:112">112</a>, or go to the nearest hospital.</p>

      <h3>Your choices</h3>
      <p>You can browse the static topic chooser without creating a session or submitting text. You can close the browser tab to clear local access. A legal contact, data-access procedure, and full Kenya Data Protection Act review are launch requirements.</p>
    </section>
  );
}
