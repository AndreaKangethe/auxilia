# AUXILIA

Anonymous support pathway navigator for Kenyan university students. The current app lets a student choose a pathway, work through local steps, see a small service directory, and open a prepared WhatsApp message. It is a prototype, not a clinical service or an emergency service.

**Live app:** [main.d272axgeyujqmt.amplifyapp.com](https://main.d272axgeyujqmt.amplifyapp.com)

## What works today

- Anonymous entry with three locally rendered pathways: emotional distress, substance use, and crisis support.
- English and Kiswahili pathway content, choice-based steps, service cards, prepared contact scripts, and browser print/save.
- A pure TypeScript pathway engine with unit tests.
- An optional anonymous session and plan API deployed with the backend. The UI keeps its pathway state locally and posts plan steps when the backend is available.

The current interface has no free-text form, sign-in flow, or account-saved plans. A Bedrock classification endpoint exists at `/api/interpret`, but the frontend does not call it yet. Cognito and AppSync resources are provisioned but are not used by the current browser UI.

## Architecture

```text
React + Vite SPA (Amplify Hosting)
├─ local JSON pathways + local pathway engine
├─ static service directory
└─ API Gateway HTTP API
   ├─ /api/session      anonymous session lifecycle
   ├─ /api/session/end  end session
   ├─ /api/plan          optional plan persistence
   └─ /api/interpret     Bedrock classifier, not called by the SPA
```

The anonymous session token is held in tab-scoped `sessionStorage` and sent in POST request bodies. DynamoDB stores a SHA-256 hash of the session token. TTL is enabled for session, plan, and interpretation-counter rows. Ending a session deletes the session row and clears the browser token; plan and counter rows remain until TTL expiry. The interface currently overstates deletion by saying all anonymous data is cleared immediately.

The service directory is a local TypeScript array. The deployed AppSync models are not queried by the SPA.

## Evaluation

`npm run eval` runs 30 fictional scenarios using a local keyword mock classifier and the pure pathway engine. It does not call Bedrock or measure model latency. Its crisis and fallback metrics describe the local mock/harness only and are not evidence of clinical efficacy. The README does not publish model-quality claims.

## Development

```bash
npm install
npm run dev
npm test
npm run eval
npm run build
```

The frontend can render pathways locally without a live API. For backend work, configure AWS credentials and use the Amplify Gen 2 tooling as described in the AWS Amplify documentation. Generated `amplify_outputs*.json` files and local Amplify state are ignored by Git.

## Safety and privacy notes

- AUXILIA does not diagnose, predict risk, or provide emergency response.
- If you are in immediate danger in Kenya, call **999** or **112**, or go to the nearest hospital.
- The current UI does not collect free-text disclosures.
- Ending a session clears the browser token and removes the session row; other backend rows expire through TTL rather than being deleted immediately.
- Pathway metadata identifies the AUXILIA product team as reviewer. Independent clinical/content review and service-provider verification remain pending.

## License

Apache-2.0. See [LICENSE](LICENSE).
