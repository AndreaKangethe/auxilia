# Cost measurement

No live AWS deployment or Bedrock invocation has been performed, so no running cost or free-tier claim is made here.

## Measure before publishing

1. Select the model and region, configure a Bedrock Guardrail, and verify model pricing from AWS's current published rate card.
2. Run the 30 fictional evaluation scenarios through the actual endpoint. Record input/output token usage from Bedrock response metadata; never log text.
3. Calculate actual observed cost per 1,000 interpretations from token counts and the chosen region/model rates. Report sample size and date.
4. Measure hosting, Lambda, DynamoDB, CloudFront/API proxy (if used), and egress with AWS billing data at demo scale. Do not state `$0` unless billing confirms it.
5. Configure a billing alarm and monitor it through the judging window. Delete unused preview branches and test resources intentionally.

The API caps topic classification at 20 requests per anonymous session and 60 per source-IP hash per UTC day. When AI is disabled, every pathway and the crisis screen remain available locally.

## Required report

| Component | Evidence to publish |
|---|---|
| Amplify Hosting / Lambda / DynamoDB | Actual billed amount, date range, and free-tier status |
| Bedrock | Model/region, token rates, observed token counts, N=30 cost per 1,000 |
| AI-disabled path | Demonstrate completed pathways without any Bedrock call |
| Guardrail | Guardrail ID/version configuration (do not publish credentials) |
