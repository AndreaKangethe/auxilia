# Architecture

## Runtime shape

- Vite builds a static React SPA for Amplify Hosting; there is no SSR runtime.
- The home screen, topic chooser, pathway JSON, crisis route, and deterministic engine run without authentication, a session, DynamoDB, or Bedrock.
- A single Lambda Function URL routes `GET /api/services` and `POST /api/session`, `/api/session/end`, `/api/interpret`, and `/api/plan`.
- Anonymous browser sessions use a 128-bit random cookie (`HttpOnly; Secure; SameSite=Strict; Path=/api`). Only a SHA-256 hash is stored as the DynamoDB partition key.
- Anonymous plans contain structured pathway IDs, step state, concern codes, audit events, and timestamps only. Free text is passed to the optional classifier in memory and is not included in persistence.
- Cognito and Amplify Data support optional signed-in accounts and team directory management. `SupportPlan` is owner-authorized. `ServiceResource` is read-only to authenticated users and writable only by members of the `ServiceManagers` Cognito group. Anonymous public reads use the Lambda endpoint, which returns only active, verified records.

## Classification contract

1. Run the deterministic crisis screen before an external call. A match routes to the static crisis pathway without creating a session or writing data.
2. The browser may use local keyword classification. Low confidence or `other` opens the static topic chooser.
3. Bedrock is only called when model and Guardrail settings are present. It receives a maximum 1,000-character input and must return the closed concern enum, a crisis boolean, and confidence.
4. Malformed/low-confidence responses fall back to the topic chooser. A model may raise a crisis flag but cannot reverse the deterministic screen.
5. Requests time out after three seconds and retry once. Interpretation counters are capped at 20 per session and 60 per hashed IP per UTC day. Other API routes are capped at 400 requests per session and 200 per hashed IP; ending a session bypasses the counters so deletion remains available.

## Session state

Each anonymous row expires after 24 hours. End session deletes the session row, plan row, and session counters; DynamoDB TTL is a backup and can run after the configured expiry. API responses use `Cache-Control: no-store`. The API Lambda logs error names and token counts only, never request bodies.

## Required browser-origin caveat

`SameSite=Strict` cookies are not available to a page hosted on one site when it calls a Function URL on the unrelated `on.aws` site. A same-site API endpoint/proxy is a deployment prerequisite. Keep a custom API hostname under the chosen AUXILIA registrable domain, forward cookies and `Set-Cookie`, disable caching, use HTTPS, and configure the Function URL CORS allowlist to the exact app origin. Do not change to `SameSite=None` to bypass this requirement.

The CDK backend currently creates the Function URL and outputs its direct endpoint; the same-site API hostname/proxy and DNS/certificate are not provisioned here. Treat browser session integration as unverified until this is addressed in the AWS deployment.

## Restricted service-directory management

The narrow team management panel allows authorized staff to add, edit, deactivate, and remove provider listings. It is not a general admin dashboard or counsellor portal. The public directory has no hardcoded entries and hides a listing until its status is `verified`, its verification date is set, and it is active.

## Out of scope

Multi-university directory, longitudinal health record, mood tracking, risk score, or transcript persistence.
