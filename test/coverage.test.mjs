import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildReport, extractCriteria, gateFailures } from '../dist/coverage.js';
import { recordsFromJsonReport } from '../dist/json-report.js';
import { renderHtml, renderMarkdown } from '../dist/render.js';

const crit = (id, manual = false) => ({ id, text: `${id} text`, group: 'G', manual, source: { file: 'r.md', line: 1 } });
const rec = (criteria, outcome = 'passed', title = 't') => ({ title, file: 'a.spec.ts', line: 1, project: 'chromium', outcome, criteria });

test('ids come from tags and link annotations, not from other tags', () => {
  const ids = extractCriteria(['@AC-1', '@smoke', '@AC-2'], [
    { type: 'criteria', description: 'AC-3, AC-4' },
    { type: 'issue', description: 'BUG-1' },
  ]);
  assert.deepEqual(ids.sort(), ['AC-1', 'AC-2', 'AC-3', 'AC-4']);
});

test('statuses: passing, failing, not run, untested, manual and unknown ids', () => {
  const report = buildReport(
    [crit('AC-1'), crit('AC-2'), crit('AC-3'), crit('AC-4'), crit('AC-5', true)],
    [rec(['AC-1']), rec(['AC-2'], 'failed'), rec(['AC-2']), rec(['AC-3'], 'skipped'), rec(['AC-99']), rec([])],
  );
  const status = Object.fromEntries(report.criteria.map((c) => [c.id, c.status]));
  assert.deepEqual(status, { 'AC-1': 'passing', 'AC-2': 'failing', 'AC-3': 'not-run', 'AC-4': 'untested', 'AC-5': 'manual' });
  assert.equal(report.summary.coveragePercent, 75);
  assert.deepEqual(report.unknown.map((u) => u.id), ['AC-99']);
  assert.equal(report.unlinkedTests.length, 1);
});

test('a manual criterion that has a test is counted as automated', () => {
  const report = buildReport([crit('AC-1', true)], [rec(['AC-1'])]);
  assert.equal(report.criteria[0].status, 'passing');
});

test('gate', () => {
  const report = buildReport([crit('AC-1'), crit('AC-2')], [rec(['AC-1'], 'failed')]);
  assert.deepEqual(gateFailures(report, 'none'), []);
  assert.equal(gateFailures(report, 'untested').length, 1);
  assert.equal(gateFailures(report, 'failing').length, 1);
  assert.equal(gateFailures(report, 'any').length, 2);
  assert.equal(gateFailures(report, 'none', 80).length, 1);
  assert.equal(gateFailures(report, 'none', 50).length, 0);
});

test('reads Playwright json reporter output', () => {
  const json = {
    suites: [
      {
        title: 'login.spec.ts',
        file: 'login.spec.ts',
        specs: [{ title: 'top level', file: 'login.spec.ts', line: 3, tags: ['AC-1'], tests: [{ projectName: 'chromium', status: 'expected', annotations: [] }] }],
        suites: [
          {
            title: 'Login',
            file: 'login.spec.ts',
            specs: [
              {
                title: 'locked',
                file: 'login.spec.ts',
                line: 9,
                tags: [],
                tests: [
                  { projectName: 'chromium', status: 'unexpected', annotations: [{ type: 'requirement', description: 'AC-2' }] },
                  { projectName: 'firefox', status: 'flaky', annotations: [{ type: 'requirement', description: 'AC-2' }] },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
  const records = recordsFromJsonReport(json);
  assert.equal(records.length, 3);
  assert.deepEqual(records[0].criteria, ['AC-1']);
  assert.equal(records[1].title, 'Login > locked');
  assert.equal(records[1].outcome, 'failed');
  assert.equal(records[2].outcome, 'flaky');
});

test('renderers escape user text', () => {
  const report = buildReport([{ ...crit('AC-1'), text: '<script>x</script> | pipe' }], []);
  assert.ok(!renderHtml(report).includes('<script>x</script>'));
  assert.ok(renderMarkdown(report).includes('\\| pipe'));
});
