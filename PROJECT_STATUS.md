# AUXILIA: project scope and implementation status

**Snapshot:** 10 December 2026  
**Source of intended scope:** `auxilia-build-spec.md` (implementation snapshot dated 8 December 2026)  
**Repository:** [github.com/AndreaKangethe/auxilia](https://github.com/AndreaKangethe/auxilia)  
**Live app listed in the spec and README:** [main.d272axgeyujqmt.amplifyapp.com](https://main.d272axgeyujqmt.amplifyapp.com)

This document compares the project described in the build spec with the code and project materials currently in this repository. It separates what a user can do now from backend resources that exist but are not connected to the interface. Competition rules and account-level AWS deployment state are reported from the build spec; they have not been re-verified here.

## Summary

AUXILIA is currently an anonymous support-pathway navigator. A visitor can choose one of three locally rendered pathways, move through authored steps, view matching entries from a small static service list, and print/save or open a prepared contact message. The frontend can continue to render pathways when the API is unavailable.

The original plan also describes a student entering a difficulty in their own words and receiving AI-assisted pathway guidance. The backend classifier exists, but the current interface has no free-text field and never calls it. Cognito and AppSync resources are also defined, but there is no sign-in, account plan, or AppSync-backed service directory in the current interface.

The core anonymous prototype is present. The user-facing AI flow, account features, independent content verification, and competition submission materials remain incomplete. There is also a mismatch between the privacy notice/end-session copy and what the backend actually deletes.

## Status key

- **Covered** — implemented in the current user flow or project materials.
- **Partial** — some code or infrastructure exists, but the intended user-facing behavior or evidence is incomplete.
- **Not yet** — no implementation or submission artifact is present in this repository.
- **Needs verification** — code or documentation claims it, but it requires a live, provider, human, or account-level check.

## Product requirements

| Intended capability | Status | What is in the project now | What remains |
|---|---|---|---|
| Anonymous-first access with no login wall | **Covered** | The SPA does not require an account. It attempts to create an anonymous session when it loads and falls back to local pathway use if the API is unavailable. | Keep the deployed site reachable for judging; current availability is not rechecked by this document. |
| Three support pathways: distress, substance use, crisis | **Covered** | Three JSON pathways are bundled with the app and advanced by the local TypeScript engine. | Have a qualified, named reviewer review the content and safety language. |
| Choice-based steps, service cards, prepared contact scripts | **Covered** | The interface renders choices, local service entries, WhatsApp links, and pathway summaries. | Verify service details and contact routes with each provider before relying on them. |
| English and Kiswahili | **Partial** | The interface has a language toggle and pathway text includes Kiswahili fields. | The Kiswahili UI text is incomplete/rough in places; obtain fluent-speaker review and finish translation before presenting it as a polished localization. |
| Print/save a plan | **Covered** | The end step offers browser print/save. | None for the basic prototype flow. |
| User enters a concern in their own words | **Not yet** | There is no free-text input in the current UI. | Add the form only if this remains in scope; specify consent, privacy, length limits, and failure behavior first. |
| AI classification selects or suggests a pathway | **Partial** | The backend has `/api/interpret`; `handleInterpret` and a deterministic crisis helper exist in source. The current UI has no call site for `handleInterpret`. | Connect and review the flow end to end, or remove AI-assisted claims from the product positioning. The current demo is pathway-choice navigation, not AI-guided navigation. |
| Immediate crisis route | **Partial** | Crisis support is one of the three selectable pathways, and the UI includes static 999/112 guidance. | There is no automatic text-based crisis route because the UI has no text-entry flow. Verify contacts and crisis copy with providers and a qualified reviewer. |
| Anonymous plan persistence | **Partial** | When the API is connected, the SPA posts pathway step inputs to `/api/plan`. Local state remains authoritative. | The SPA does not restore a saved plan after reload, and the backend write is not an account-saved plan. Document this as optional session-linked persistence. |
| Accounts and plans saved to an account | **Not yet** | Cognito and an owner-authorized `SupportPlan` model are defined. | No sign-in, account-management, save-to-account, plan-copy, or account-deletion interface exists. |
| Service directory from AppSync | **Not yet** | Six service entries are held in `src/lib/services.ts` and rendered locally. The `ServiceResource` model is defined in Amplify Data. | The SPA does not query AppSync. Add an Amplify Data client/seed workflow only if a remotely managed directory is still required. |
| Admin or counsellor portal, multiple universities, mood tracking, longitudinal records | **Out of current scope** | These features are not implemented. | The build spec explicitly excludes them from the intended prototype; they are not blockers for the current scope. |

## Backend, privacy, and reliability

| Area | Status | Current behavior and remaining work |
|---|---|---|
| API and data resources | **Partial** | Amplify Gen 2 source defines public POST routes for `/api/session`, `/api/session/end`, `/api/plan`, and `/api/interpret`, with Lambda and DynamoDB resources. The app attempts to use session and plan routes. Account/AppSync resources are unused by the SPA. Deployment details below are taken from the build spec, not independently checked in AWS for this document. |
| Session token | **Covered in source** | The browser keeps a random session token in tab-scoped `sessionStorage` and sends it in POST JSON bodies. The backend stores a SHA-256 hash rather than the raw token. This is not an HttpOnly cookie. |
| End-session deletion | **Needs correction** | The handler deletes the session row and the UI clears the browser token. Plan and interpretation-counter rows are not deleted by that action; they remain until TTL expiry. Some UI copy says all anonymous data is cleared immediately, which is inaccurate. |
| Privacy notice | **Needs correction** | The notice describes free-text processing, Bedrock use, optional accounts, account deletion, and consent behavior that the current UI does not provide. Update it to match the actual live flow before making privacy claims. |
| Service accuracy | **Needs verification** | Entries have source URLs and verification dates in code, but the spec calls for rechecking each number, service, hours, and location with the provider. |
| Safety/content review | **Not yet complete** | Pathway metadata identifies the AUXILIA product team as reviewer. A named independent or qualified content reviewer is still needed for stronger review claims. |
| Offline behavior | **Covered in part** | Pathway selection and progression run locally; API failures do not prevent local pathway progression. | Test and document expected behavior on real devices/networks before making performance or availability claims. |
| Retention and logging checks | **Needs verification** | Source configures TTL and `Cache-Control: no-store`; the build spec says request-body logging/CloudWatch retention and actual TTL behavior have not been verified in the deployed account. |

## Evaluation and evidence

| Intended proof | Status | Current limits |
|---|---|---|
| Pathway-engine unit tests | **Covered in source** | The pure TypeScript engine has tests that use a fixed clock. They establish local engine behavior, not clinical efficacy. |
| Scenario evaluation | **Partial** | `eval/scenarios.json` contains 30 fictional scenarios. `eval/run.ts` uses a local keyword mock classifier and pathway engine; it does not call Bedrock or measure live model latency. |
| Clinical or real-world outcome evidence | **Not yet** | The current harness is not evidence of reduced symptoms, safer outcomes, or improved help-seeking. Do not make efficacy claims from it. Have reviewers assess scenarios and content before publishing evaluation claims. |
| Cost per use / free-tier claim | **Not yet** | There is no measured cost model in the project. Account eligibility, actual usage/charges, Bedrock usage, and a billing alarm have not been verified here. |
| Public-interest/problem evidence | **Partial** | The build spec contains research notes and proposed figures for the article/video. Verify the underlying figures against primary sources and preserve population, measure, and caveats before publication. |

## Competition and release checklist

| Requirement or artifact in the build spec | Status on 10 Dec 2026 |
|---|---|
| Live anonymous app on Amplify | **Reported live in the spec and README; current availability not checked here.** |
| Public repository and OSI-approved license | **Covered.** Public repository: [AndreaKangethe/auxilia](https://github.com/AndreaKangethe/auxilia). Apache-2.0 `LICENSE` is present. |
| Accurate README | **Covered in the repository.** It describes the current product and distinguishes the unused classifier endpoint from the UI flow. |
| AWS Agent Toolkit build proof/screenshot | **Not yet / not verified** in this repository. |
| Competition category tag `#social-good` | **Not yet evidenced** as a submitted entry. |
| Public demo video under 3 minutes | **Not yet.** The spec requires a verbal mention of the competition and `#AWSAmplifyCompetition` at the beginning of the description. |
| AWS Builder Center article of at least 500 words | **Not yet.** It must include the required sections and live app, repo, video, category, and measured cost details. |
| Eligibility and single-entry checks | **Not verified** by this project repository. |
| Availability throughout judging | **Operational follow-up needed.** The build spec calls for keeping the live app available during judging. |

The build spec’s competition dates and rules are time-sensitive. Recheck the official rules before submitting; this document records the spec snapshot and is not a fresh rules audit.

## Recommended order to close the gaps

1. **Fix privacy accuracy first.** Reconcile the end-session UI copy and Privacy Notice with the actual session deletion and TTL behavior, and remove descriptions of UI features that are not present.
2. **Review the support content.** Get a named qualified reviewer and verify service names, hours, locations, phone/WhatsApp numbers, and emergency instructions with providers.
3. **Choose the AI scope.** Either integrate and evaluate the existing classifier in the UI, or keep the demo choice-based and consistently describe AI as a backend prototype that users do not currently invoke.
4. **Decide whether account features are still required.** If so, build sign-in, saved plans, restoration, and deletion flows; if not, mark the provisioned Cognito/AppSync resources as unused prototype infrastructure.
5. **Prepare measured evidence.** Run the local evaluation with its mock/model status stated, verify deployment and privacy settings in AWS, measure actual cost, and configure a billing alert.
6. **Complete submission materials.** Produce the required video and article, attach toolkit evidence, confirm category/eligibility, and verify the app remains public and available.

## Bottom line

The current deliverable is a usable anonymous, choice-based pathway prototype with local content and optional anonymous backend session/plan writes. The project does **not** yet deliver the spec’s AI-assisted text-to-pathway experience or account-backed saved plans. The public repo and license are now in place; submission media, human/provider verification, privacy-copy alignment, measured cost evidence, and operational checks remain.
