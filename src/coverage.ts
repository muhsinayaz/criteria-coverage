import { DEFAULT_ID_PATTERN } from './requirements.js';
import type { CoverageReport, Criterion, CriterionResult, CriterionStatus, FailOn, TestOutcome, TestRecord } from './types.js';

/** Annotation types that link a test to criteria, for teams that prefer annotations over tags. */
export const LINK_ANNOTATIONS = new Set(['criteria', 'criterion', 'requirement', 'requirements', 'ac', 'story']);

/**
 * Pull criterion ids out of a test's tags and annotations.
 * Tags: `@AC-1` in the title or `{ tag: '@AC-1' }`. Annotations: `{ type: 'criteria', description: 'AC-1, AC-2' }`.
 */
export function extractCriteria(
  tags: readonly string[],
  annotations: ReadonlyArray<{ type: string; description?: string }>,
  idPattern = DEFAULT_ID_PATTERN,
): string[] {
  const exact = new RegExp(`^@?(${idPattern})$`);
  const anywhere = new RegExp(idPattern, 'g');
  const ids = new Set<string>();
  for (const tag of tags) {
    const m = exact.exec(tag.trim());
    if (m) ids.add(m[1]);
  }
  for (const a of annotations) {
    if (!LINK_ANNOTATIONS.has(a.type.toLowerCase()) || !a.description) continue;
    for (const m of a.description.matchAll(anywhere)) ids.add(m[0]);
  }
  return [...ids];
}

/** Playwright's `TestCase.outcome()` values mapped to our four outcomes. */
export function toOutcome(playwrightOutcome: string): TestOutcome {
  switch (playwrightOutcome) {
    case 'expected':
      return 'passed';
    case 'flaky':
      return 'flaky';
    case 'skipped':
      return 'skipped';
    default:
      return 'failed';
  }
}

function statusOf(criterion: Criterion, tests: TestRecord[]): CriterionStatus {
  if (tests.length === 0) return criterion.manual ? 'manual' : 'untested';
  if (tests.some((t) => t.outcome === 'failed')) return 'failing';
  if (tests.some((t) => t.outcome === 'passed' || t.outcome === 'flaky')) return 'passing';
  return 'not-run';
}

export function buildReport(criteria: Criterion[], tests: TestRecord[], warnings: string[] = []): CoverageReport {
  const byId = new Map<string, TestRecord[]>();
  for (const c of criteria) byId.set(c.id, []);
  const unknown = new Map<string, TestRecord[]>();
  const unlinkedTests: TestRecord[] = [];

  for (const t of tests) {
    if (t.criteria.length === 0) unlinkedTests.push(t);
    for (const id of t.criteria) {
      const bucket = byId.get(id);
      if (bucket) bucket.push(t);
      else unknown.set(id, [...(unknown.get(id) ?? []), t]);
    }
  }

  const results: CriterionResult[] = criteria.map((c) => {
    const linked = byId.get(c.id) ?? [];
    return { ...c, tests: linked, status: statusOf(c, linked) };
  });

  const count = (s: CriterionStatus) => results.filter((r) => r.status === s).length;
  const manual = results.filter((r) => r.manual).length;
  const automatable = results.length - manual;
  const automatedLinked = results.filter((r) => !r.manual && r.tests.length > 0).length;

  return {
    generatedAt: new Date().toISOString(),
    summary: {
      total: results.length,
      manual,
      automatable,
      passing: count('passing'),
      failing: count('failing'),
      notRun: count('not-run'),
      untested: count('untested'),
      coveragePercent: results.length === 0 ? 0 : automatable === 0 ? 100 : Math.round((automatedLinked / automatable) * 1000) / 10,
    },
    criteria: results,
    unknown: [...unknown].map(([id, linked]) => ({ id, tests: linked })).sort((a, b) => a.id.localeCompare(b.id)),
    unlinkedTests,
    warnings,
  };
}

/** Returns the reasons the run should fail, or an empty list. */
export function gateFailures(report: CoverageReport, failOn: FailOn = 'none', minCoverage?: number): string[] {
  const reasons: string[] = [];
  const { untested, failing, total } = report.summary;
  // A wrong path or id pattern must not look like full coverage.
  if (total === 0 && (failOn !== 'none' || minCoverage !== undefined)) return ['no criteria were found'];
  if ((failOn === 'untested' || failOn === 'any') && untested > 0) reasons.push(`${untested} criteria have no test`);
  if ((failOn === 'failing' || failOn === 'any') && failing > 0) reasons.push(`${failing} criteria have a failing test`);
  if (failOn === 'any' && report.unknown.length > 0) reasons.push(`${report.unknown.length} tests reference criteria that do not exist`);
  if (minCoverage !== undefined && report.summary.coveragePercent < minCoverage) {
    reasons.push(`coverage ${report.summary.coveragePercent}% is below the minimum of ${minCoverage}%`);
  }
  return reasons;
}
