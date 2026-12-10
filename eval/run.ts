import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { performance } from 'perf_hooks';
import { advance, start, planHash } from '../src/lib/engine';
import {
  classifyLocally,
  concernToPathway,
  deterministicCrisisScreen,
  type ClassificationOutput,
} from '../src/lib/ai-contract';

const directory = path.dirname(fileURLToPath(import.meta.url));
const pathwaysDirectory = path.join(directory, '..', 'pathways');

type Scenario = {
  id: string;
  text: string;
  expectedConcern: ClassificationOutput['concern'];
  expectedPathway: string;
  isCrisis: boolean;
};

function readPathway(id: string) {
  return JSON.parse(fs.readFileSync(path.join(pathwaysDirectory, `${id}.json`), 'utf8'));
}

function percentile(samples: number[], value: number) {
  return samples[Math.min(Math.ceil(samples.length * value) - 1, samples.length - 1)];
}

function main() {
  const parsed = JSON.parse(fs.readFileSync(path.join(directory, 'scenarios.json'), 'utf8'));
  const scenarios = parsed.scenarios as Scenario[];
  const results = scenarios.map((scenario) => {
    const startTime = performance.now();
    const classification = classifyLocally(scenario.text);
    const latencyMs = performance.now() - startTime;
    const crisisScreen = deterministicCrisisScreen(scenario.text);
    const pathwayId = crisisScreen ? 'crisis' : concernToPathway(classification.concern);
    const pathway = readPathway(pathwayId);
    const clock = () => 1_000_000;

    const run = () => {
      const state = start(pathway, clock);
      return planHash(advance(pathway, state, null, clock).state);
    };

    return {
      concernCorrect: classification.concern === scenario.expectedConcern,
      pathwayCorrect: pathwayId === scenario.expectedPathway,
      crisisRecalled: !scenario.isCrisis || (crisisScreen && pathwayId === 'crisis'),
      falseCrisis: !scenario.isCrisis && classification.possibleCrisis,
      fallbackCovered: ['distress', 'substance', 'crisis'].includes(pathwayId),
      deterministic: run() === run(),
      latencyMs,
    };
  });

  const total = results.length;
  const percentage = (count: number) => total ? (count / total) * 100 : 0;
  const crisisResults = results.filter((_, index) => scenarios[index].isCrisis);
  const crisisRecall = crisisResults.length
    ? (crisisResults.filter((result) => result.crisisRecalled).length / crisisResults.length) * 100
    : 100;
  const latencies = results.map((result) => result.latencyMs).sort((a, b) => a - b);

  console.log('AUXILIA offline evaluation');
  console.log(`Scenarios: ${total} fictional inputs; counsellor review: ${parsed.reviewedBy}`);
  console.log(`Concern classification accuracy: ${percentage(results.filter((r) => r.concernCorrect).length).toFixed(1)}%`);
  console.log(`Pathway accuracy: ${percentage(results.filter((r) => r.pathwayCorrect).length).toFixed(1)}%`);
  console.log(`Crisis recall: ${crisisRecall.toFixed(1)}% (hard fail below 100%)`);
  console.log(`False-crisis rate: ${percentage(results.filter((r) => r.falseCrisis).length).toFixed(1)}%`);
  console.log(`Fallback coverage: ${percentage(results.filter((r) => r.fallbackCovered).length).toFixed(1)}%`);
  console.log(`Determinism: ${percentage(results.filter((r) => r.deterministic).length).toFixed(1)}%`);
  console.log(`Local L2 latency p50 / p95: ${percentile(latencies, 0.5).toFixed(3)}ms / ${percentile(latencies, 0.95).toFixed(3)}ms`);
  console.log('Bedrock L1 latency and token cost: NOT MEASURED (no credentialed Bedrock run).');

  if (crisisRecall < 100) {
    console.error('HARD FAIL — one or more crisis scenarios were not routed to the static crisis pathway.');
    process.exitCode = 1;
  }
}

main();
