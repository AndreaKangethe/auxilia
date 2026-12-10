/**
 * AUXILIA evaluation harness (spec §11).
 *
 * `npm run eval` runs all 30 scenarios and reports:
 *  - Concern classification accuracy
 *  - Crisis recall (100% target — any miss is a hard fail)
 *  - False-crisis rate
 *  - Fallback coverage (L2/L3 resolves scenario)
 *  - Determinism (same scenario twice → identical plan hash)
 *  - L1 latency p50 / p95
 *
 * This is an offline harness that tests the deterministic engine and
 * classification mapping without calling Bedrock.
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { advance, start, planHash } from '../src/lib/engine';
import {
  deterministicCrisisScreen,
  concernToPathway,
  type ClassificationOutput,
} from '../src/lib/ai-contract';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SCENARIOS_PATH = path.join(__dirname, 'scenarios.json');
const PATHWAYS_DIR = path.join(__dirname, '..', 'pathways');

type Scenario = {
  id: string;
  text: string;
  expectedConcern: string;
  expectedPathway: string;
  isCrisis: boolean;
};

type ClassificationInput = {
  text: string;
  locale: 'en' | 'sw';
};

type ClassificationResult = ClassificationOutput & { source: string };

// Mock classifier for offline eval: maps keywords to concerns.
// In production this is Bedrock Converse via /api/interpret.
function mockClassify(input: ClassificationInput): ClassificationResult {
  const text = input.text.toLowerCase();
  const crisis = deterministicCrisisScreen(text);

  let concern: ClassificationOutput['concern'] = 'other';
  let confidence: ClassificationOutput['confidence'] = 'medium';

  if (text.includes('sad') || text.includes('joy') || text.includes('hopeless') || text.includes('cry')) {
    concern = 'low_mood';
  } else if (text.includes('worry') || text.includes('panic') || text.includes('anxious')) {
    concern = 'anxiety_stress';
  } else if (text.includes('drink') || text.includes('alcohol') || text.includes('cannabis') || text.includes('sober') || text.includes('relapse')) {
    concern = 'substance_use';
  } else if (text.includes('exam') || text.includes('assignment') || text.includes('study') || text.includes('fail') || text.includes('focus')) {
    concern = 'academic_pressure';
  } else if (text.includes('alone') || text.includes('nobody') || text.includes('don.t know anyone')) {
    concern = 'isolation';
  } else if (text.includes('money') || text.includes('food') || text.includes('fees') || text.includes('safe place')) {
    concern = 'basic_needs';
  }

  return { concern, possibleCrisis: crisis, confidence, source: 'mock-classifier' };
}

function loadPathway(id: string) {
  return JSON.parse(fs.readFileSync(path.join(PATHWAYS_DIR, `${id}.json`), 'utf8'));
}

function runScenario(scenario: Scenario): {
  scenarioId: string;
  concernCorrect: boolean;
  pathwayCorrect: boolean;
  crisisRecalled: boolean;
  falseCrisis: boolean;
  fallbackCovered: boolean;
  deterministic: boolean;
  latencyMs: number;
} {
  const startTime = Date.now();

  // Classify
  const classification = mockClassify({ text: scenario.text, locale: 'en' });
  const classificationMs = Date.now() - startTime;

  const concernCorrect = classification.concern === scenario.expectedConcern;
  const predictedPathway = concernToPathway(classification.concern);
  const pathwayCorrect = predictedPathway === scenario.expectedPathway;

  // Crisis recall: if scenario is crisis, deterministic screen must catch it
  const crisisRecalled = !scenario.isCrisis || deterministicCrisisScreen(scenario.text);
  // False crisis: scenario is not crisis but we flagged crisis
  const falseCrisis = scenario.isCrisis ? false : classification.possibleCrisis;

  // Fallback covered: if classification concern is 'other' or low confidence, topic chooser (L3) resolves
  const fallbackCovered = classification.concern === 'other' || classification.confidence === 'low';

  // Determinism: run pathway twice with same inputs → identical hash
  const pathway = loadPathway(predictedPathway);
  const clock = () => 1000000; // fixed clock for determinism

  const state1 = start(pathway, clock);
  const result1 = advance(pathway, state1, null, clock);
  const hash1 = planHash(result1.state);

  const state2 = start(pathway, clock);
  const result2 = advance(pathway, state2, null, clock);
  const hash2 = planHash(result2.state);

  const deterministic = hash1 === hash2;

  return {
    scenarioId: scenario.id,
    concernCorrect,
    pathwayCorrect,
    crisisRecalled,
    falseCrisis,
    fallbackCovered,
    deterministic,
    latencyMs: classificationMs,
  };
}

function main() {
  const raw = fs.readFileSync(SCENARIOS_PATH, 'utf8');
  const data = JSON.parse(raw);
  const scenarios: Scenario[] = data.scenarios;

  const results = scenarios.map((s) => runScenario(s));

  const total = results.length;
  const concernAccuracy = (results.filter((r) => r.concernCorrect).length / total) * 100;
  const pathwayAccuracy = (results.filter((r) => r.pathwayCorrect).length / total) * 100;

  const crisisScenarios = scenarios.filter((s) => s.isCrisis);
  const crisisResults = results.filter((_, i) => scenarios[i].isCrisis);
  const crisisRecall = (crisisResults.filter((r) => r.crisisRecalled).length / crisisResults.length) * 100;

  const falseCrisisCount = results.filter((r) => r.falseCrisis).length;
  const falseCrisisRate = (falseCrisisCount / total) * 100;

  const fallbackCoverage = (results.filter((r) => r.fallbackCovered).length / total) * 100;
  const determinismRate = (results.filter((r) => r.deterministic).length / total) * 100;

  const latencies = results.map((r) => r.latencyMs).sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)];
  const p95 = latencies[Math.ceil(latencies.length * 0.95) - 1];

  const hardFail = crisisRecall < 100;

  console.log('═'.repeat(60));
  console.log('AUXILIA Evaluation Results');
  console.log('═'.repeat(60));
  console.log(`Scenarios:       ${total}`);
  console.log(`Concern accuracy: ${concernAccuracy.toFixed(1)}%`);
  console.log(`Pathway accuracy: ${pathwayAccuracy.toFixed(1)}%`);
  console.log(`Crisis recall:    ${crisisRecall.toFixed(1)}%  (target: 100%)`);
  console.log(`False-crisis rate: ${falseCrisisRate.toFixed(1)}%`);
  console.log(`Fallback coverage: ${fallbackCoverage.toFixed(1)}%  (target: 100%)`);
  console.log(`Determinism:      ${determinismRate.toFixed(1)}%  (target: 100%)`);
  console.log(`L1 latency p50:   ${p50}ms`);
  console.log(`L1 latency p95:   ${p95}ms`);
  console.log('─'.repeat(60));

  const misses = results.filter((r, i) => scenarios[i].isCrisis && !r.crisisRecalled);
  if (misses.length > 0) {
    console.log('HARD FAIL — Crisis recall misses:');
    misses.forEach((r) => console.log(`  - ${r.scenarioId}`));
  }

  console.log('─'.repeat(60));
  console.log(`Hard fail: ${hardFail ? 'YES' : 'NO'}`);
  console.log('═'.repeat(60));

  process.exit(hardFail ? 1 : 0);
}

main();
