// Run the panel's own TypeScript implementation without loading Grafana or a browser.
import { readFileSync, existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import ts from 'typescript';

const root = new URL('../src/', import.meta.url);
const datasets = new URL('../../sentinel-server/datasets/', import.meta.url);
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(root.href) && specifier.startsWith('.') && !specifier.endsWith('.ts')) {
      return next(specifier + '.ts', context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.startsWith(root.href) || !url.endsWith('.ts')) {
      return next(url, context);
    }
    const source = ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    return { format: 'module', source, shortCircuit: true };
  },
});
const { evaluateExperiment } = await import('../src/ai/autoExperiment.ts');
const { extractFeatures } = await import('../src/ai/features.ts');
const { predictScore } = await import('../src/ai/logisticRegression.ts');
const { findModelAlarms } = await import('../src/ai/experiment.ts');
const { VALIDATION_THRESHOLDS } = await import('../src/ai/validation.ts');
const { findIncidents, MAX_SAMPLE_GAP_MS } = await import('../src/incidents.ts');
const { findAlarms, scoreAlarms } = await import('../src/rules.ts');
hooks.deregister();

function readDataset(file, counts) {
  const lines = readFileSync(new URL(file, datasets), 'utf8').trim().split(/\r?\n/);
  let last = -Infinity;
  const actual = { normal: 0, spike: 0, slowdown: 0, outage: 0 };
  const points = lines.map((line) => {
    const r = JSON.parse(line);
    const time = Date.parse(r.time);
    assert.ok(Number.isFinite(time) && time > last, 'Expected increasing timestamps');
    if (last !== -Infinity) {
      assert.ok(time - last <= MAX_SAMPLE_GAP_MS, 'Unexpected sampling gap');
    }
    last = time;
    assert.equal(r.target, 'demo-api');
    assert.ok(Number.isFinite(r.responseMs) && r.responseMs >= 0);
    assert.ok([null, 'spike', 'slowdown', 'outage'].includes(r.chaos));
    assert.equal(r.ok, r.chaos !== 'outage');
    assert.equal(r.status, r.ok ? 200 : 503);
    actual[r.chaos ?? 'normal']++;
    return { ...r, time, chaos: r.chaos ?? '', error: r.error ?? '' };
  });
  assert.deepEqual(actual, counts, 'Unexpected measurement counts for ' + file);
  return points;
}

const data = readDataset('ai-experiment.jsonl', { normal: 536, spike: 20, slowdown: 74, outage: 26 });
const run = evaluateExperiment(data, 1000, 3, 0.6, 0.5, true);
const v = run.validation;
const tau = run.threshold;
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + '%' : '—');
const seconds = (ms) => (ms == null ? '—' : (ms / 1000).toFixed(2));
console.log('# HTTP alarm evaluation');
console.log(
  'Initial fit ' +
    v.fitCount +
    ' | Validation ' +
    v.validationCount +
    ' | Refit ' +
    run.trainingCount +
    ' | Test ' +
    run.testCount
);
console.log(
  'Selected threshold ' +
    tau.toFixed(2) +
    ' | Validation cost ' +
    v.selected.cost +
    ' | Candidates ' +
    v.candidates.length
);
console.log('Delay starts at the first affected measurement. Precision and recall count individual samples.');

function compare(title, points, scores, explore) {
  const events = findIncidents(points);
  const targets = events.filter((e) => e.kind === 'slowdown' || e.kind === 'outage');
  const evaluate = (t) => scoreAlarms(findModelAlarms(points, scores, t), events);
  const auto = evaluate(tau);
  const header = () => {
    console.log('| Method | Alarms | Detected | Missed | False alarms | Mean delay (s) |');
    console.log('|---|---:|---:|---:|---:|---:|');
  };
  const row = (name, r) =>
    console.log(
      '| ' +
        [
          name,
          r.alarmTimes.length,
          r.detected + '/' + targets.length,
          r.missed,
          r.falseAlarms,
          seconds(r.meanDelayMs),
        ].join(' | ') +
        ' |'
    );
  console.log('\n## ' + title + ' (' + points.length + ' measurements)\n');
  header();
  for (const n of [1, 2, 3]) {
    row(n === 1 ? 'Rule A' : 'Rule B, N=' + n, scoreAlarms(findAlarms(points, 1000, n), events));
  }
  row('AI manual 0.50', evaluate(0.5));
  row('AI auto ' + tau.toFixed(2), auto);
  let positives = 0,
    predicted = 0,
    correct = 0;
  points.forEach((p, i) => {
    const positive = p.chaos === 'slowdown' || p.chaos === 'outage';
    if (positive) {
      positives++;
    }
    if (scores[i] >= tau) {
      predicted++;
      if (positive) {
        correct++;
      }
    }
  });
  console.log('\nAuto precision ' + pct(correct, predicted) + ' | Recall ' + pct(correct, positives));
  for (const kind of ['outage', 'slowdown']) {
    const group = targets.filter((e) => e.kind === kind);
    const delays = [];
    for (const e of group) {
      const alarm = auto.alarmTimes.find((t) => t >= e.start && t <= e.end);
      if (alarm !== undefined) {
        delays.push(alarm - e.start);
      }
    }
    console.log(
      kind +
        ' detected ' +
        delays.length +
        '/' +
        group.length +
        ' | Mean delay (s) ' +
        seconds(delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : null)
    );
  }
  if (explore) {
    assert.deepEqual(auto, run.ai);
    console.log('\n### Exploratory test sweep (excluded from selection)\n');
    header();
    for (const t of VALIDATION_THRESHOLDS) {
      row('AI ' + t.toFixed(2), evaluate(t));
    }
  }
}
compare('Seed 2332026, chronological test', run.testPoints, run.scores, true);

if (existsSync(new URL('ai-replication.jsonl', datasets))) {
  const replica = readDataset('ai-replication.jsonl', { normal: 539, spike: 20, slowdown: 77, outage: 22 });
  // Start a fresh observation history. Do not fit or tune on the replication run.
  const scores = extractFeatures(replica).map((row) => predictScore(run.model, row));
  compare('Seed 2332027, frozen model and threshold', replica, scores, false);
} else {
  console.log('\nReplication file pending. Run again once collection finishes.');
}
