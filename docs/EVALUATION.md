# Evaluation protocol

`eval/scenarios.json` contains 30 fictional English-language scenarios. No real student disclosures belong in this file. `npm run eval` runs the deterministic local fallback and pathway engine offline.

## Reported measures

- Concern classification accuracy and pathway accuracy against the scenario labels.
- Crisis recall, a hard gate at 100%; any missed deterministic crisis scenario exits non-zero.
- False-crisis rate, fallback coverage, and determinism (same fixed-clock plan produces the same hash).
- Local L2 latency p50/p95. This is not a substitute for Bedrock L1 latency.

## Still required

- A named counsellor or counselling student must review the scenarios; the current reviewer field is explicitly pending.
- Run a separately identified live Bedrock test with approved fictional inputs to measure L1 p50/p95 and token usage.
- Validate fallback coverage with AI disabled and confirm the static chooser renders when the API and database are unavailable.
- Publish actual result values and the evaluator/date in the README only after the review and live measurement. The current offline run makes no claim about model accuracy, clinical safety, AWS cost, or efficacy.
