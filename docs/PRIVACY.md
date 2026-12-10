# Privacy and safety status

## Implemented safeguards

- No login wall or account requirement for the public entry point.
- Crisis keyword screening occurs in the browser before a network request. Choosing the crisis path directly does not create an anonymous session.
- Optional topic suggestion sends text only after an explicit user action. The AI adapter classifies only; it never creates guidance.
- No request text is persisted to DynamoDB or included in application logs.
- The session token is random, HttpOnly, Secure, SameSite=Strict, scoped to `/api`, and stored at rest only as a SHA-256 hash.
- Anonymous structured session and plan rows have a 24-hour TTL; End session issues immediate deletes.
- Responses set `Cache-Control: no-store`; free-text payloads have a 1,000-character limit.
- Bedrock is disabled unless a Guardrail is configured. Deterministic and local fallbacks remain available.
- Service contacts are stored as managed records, not hardcoded client data. Public directory reads include only active entries with `verified` status and a verification date; writes are limited to the Cognito `ServiceManagers` group.

## Required before real users

- Publish the real legal name of the data controller and a monitored privacy contact. These are currently unknown and intentionally not fabricated.
- Have Kenyan privacy counsel or the responsible organisation review lawful basis/explicit consent, sensitive health-data handling, cross-border processing, data-subject access/deletion process, processor terms, and retention.
- Configure and verify CloudWatch request-body logging is disabled and set an approved log retention period. The source does not log request bodies, but deployed log-group retention must still be verified.
- Confirm direct session, plan, counter, TTL expiry, and delete-all behavior in AWS.
- Resolve the same-site API host requirement for strict cookies before frontend/backend integration is considered working.
- Review every pathway with a named qualified counsellor or crisis-services professional; add their real name and review date only after the review occurs.
- Confirm emergency and campus service details directly with each provider and record source URL and verification date before marking an entry verified. Pending or inactive entries are hidden from public users.
- Have a fluent Kiswahili speaker review translations before presenting them as localized content.
- Keep demo data fictional and labelled. Make no diagnosis, risk-prediction, or clinical-efficacy claim.

The application is a prototype, not an emergency service. For immediate danger in Kenya, call 999 or 112 or go to the nearest hospital.
