import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildReport, gateFailures } from '../dist/coverage.js';
import { parseMarkdownRequirements } from '../dist/requirements.js';

test('markdown: a paragraph that starts with an id is a reference, not a criterion', () => {
  const c = parseMarkdownRequirements('AC-9 and AC-10 were dropped.\n\n- AC-1 User signs in.', 'a.md');
  assert.deepEqual(c.map((x) => x.id), ['AC-1']);
});

test('markdown: "(manual)" marks a criterion only at the end of the text', () => {
  const c = parseMarkdownRequirements('- AC-1 Field (manual) entry works.\n- AC-2 Email arrives. (manual)\n- AC-3 [manual] Printout looks right.', 'a.md');
  assert.deepEqual(c.map((x) => x.manual), [false, true, true]);
});

test('gate: no criteria found fails the gate instead of reporting full coverage', () => {
  const report = buildReport([], []);
  assert.equal(report.summary.coveragePercent, 0);
  assert.equal(gateFailures(report, 'any').length, 1);
  assert.equal(gateFailures(report, 'none', 80).length, 1);
  assert.equal(gateFailures(report).length, 0);
});
