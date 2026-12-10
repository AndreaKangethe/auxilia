# AUXILIA — AI-assisted support navigation

**Connecting people to support. The next step, made clear.**

AUXILIA is an anonymous-first prototype for Kenyan university students. It turns a moment of difficulty into a reviewed, step-by-step route toward real support, while keeping the static topic chooser and pathways available when AI or the backend is unavailable. The AI classifies only; it does not generate guidance, diagnose, or predict risk.

> **Prototype and safety status:** this repository is not ready for use with real personal or health information. Pathway copy has not been reviewed by a qualified counsellor, no service contacts are seeded until provider verification is recorded, and the legal data-controller identity/contact is not supplied. The AWS backend and public app have not been deployed or tested in a live AWS account.

## What is implemented

- React + Vite static SPA with a no-login first screen and an always-available topic chooser.
- Three JSON pathways: emotional distress, substance use, and crisis.
- Pure deterministic pathway engine with injected clock, transition audit, and plan hashing.
- Client-side crisis screen before any request; static crisis route can be opened without creating a session.
- Optional classification adapter with a closed output schema, local keyword fallback, and topic chooser.
- Amplify Gen 2 backend definitions for Cognito, owner-only saved-plan data, managed service-directory data, anonymous DynamoDB state, and one Lambda Function URL router.
- Optional email-OTP account sign-in, explicit-consent structured-plan saving, owner-scoped listing/deletion, and account deletion. Account access is not required for anonymous pathways.
- Team-only service directory management to add, edit, deactivate, or remove listings. Public users receive only active records marked verified with a verification date; no contacts are hardcoded or pre-approved.
- Anonymous sessions use a random 128-bit HttpOnly/Secure/SameSite=Strict cookie; DynamoDB stores only the token hash and structured state. Free text is not written to DynamoDB or application logs.
- Session and IP-hash daily rate limits, 24-hour TTL, `Cache-Control: no-store`, and an End session operation.
- Offline evaluation harness for 30 fictional scenarios.

## Run locally

```sh
npm ci
npm test
npm run eval
npm run typecheck:backend
npm run build
npm run dev
```

The anonymous client works without AWS configuration. Without `VITE_API_BASE`, topic suggestion uses the local classifier and pathways stay local. Accounts require the generated `amplify_outputs.json`; `npm run prebuild` copies it into the static bundle when available. Bedrock remains disabled until a Bedrock Guardrail ID and version are configured in the backend environment.

The directory starts empty. After deployment, a trusted team member must be added to the Cognito `ServiceManagers` group before using **Manage service directory**. See [docs/SERVICE_DIRECTORY.md](docs/SERVICE_DIRECTORY.md) for management and verification rules.

Copy `.env.example` to `.env.local` only for local configuration. Never commit credentials, private keys, or AWS access keys. Do not use real student disclosures in local testing.

## AWS deployment configuration

Connect the repository to AWS Amplify Hosting and configure the Amplify build environment before deploying:

- `APP_ORIGIN`: exact HTTPS frontend origin, no trailing slash; this is enforced as the only allowed browser origin.
- `VITE_API_BASE`: the browser-facing API base URL.
- `BEDROCK_MODEL_ID`: model available in the selected AWS region.
- `BEDROCK_GUARDRAIL_ID` and `BEDROCK_GUARDRAIL_VERSION`: required to enable model calls; leave unset to keep AI off.

`amplify.yml` runs `ampx pipeline-deploy` and publishes the Vite `dist/` output. Configure the AWS region and Bedrock model access in the Amplify environment. Set a billing alarm and inspect free-tier eligibility before deployment.

**Cookie/domain deployment gate:** the required `SameSite=Strict` cookie is not sent by browsers to a cross-site Function URL when the app is hosted on an unrelated Amplify domain. Before enabling the API, provide a same-site API hostname/proxy (for example, both app and API under the chosen AUXILIA domain), and set `VITE_API_BASE` to that hostname. Keep credentialed CORS restricted to `APP_ORIGIN`; do not weaken the cookie to make a cross-site demo work. The exact AUXILIA domain and same-site proxy are not configured in this repository yet.

After deployment, verify cookies in browser developer tools, confirm the frontend works in a clean anonymous browser, exercise session deletion and TTL, and keep the live app up for the full judging period. No deployment has been performed by this repository change.

## Evaluation

```sh
npm run eval
```

Current offline baseline (30 fictional scenarios; run on 10 Dec 2026):

| Metric | Baseline |
|---|---:|
| Concern classification accuracy | 86.7% |
| Pathway accuracy | 100% |
| Crisis recall | 100% (hard fail below 100%) |
| False-crisis rate | 0% |
| Fallback coverage | 100% |
| Determinism | 100% |
| Local L2 latency p50 / p95 | 0.004ms / 0.171ms |
| Bedrock L1 latency / token cost | Not measured |

This baseline is unreviewed and the local latency is machine-specific. The scenario set has **not received the required counsellor review**. Offline evaluation does not measure live Bedrock latency or cost; those must be measured with 30 controlled scenario runs before publication. See [docs/EVALUATION.md](docs/EVALUATION.md).

## Architecture, privacy, and cost

- [Architecture](docs/ARCHITECTURE.md)
- [Privacy and safety checklist](docs/PRIVACY.md)
- [Cost measurement plan](docs/COSTS.md)
- [Evaluation protocol](docs/EVALUATION.md)
- [Service directory operations](docs/SERVICE_DIRECTORY.md)

## Competition submission readiness

The intended category is `#social-good`. The Apache-2.0 `LICENSE` is included. This repository does not claim competition eligibility, deployment, AWS Agent Toolkit installation/use, proof screenshots, a finished public video, or a Builder Center article. Those are external submission tasks and must be completed and evidenced separately. The repository contains no claims of clinical efficacy.
