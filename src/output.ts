import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildReport, gateFailures } from './coverage.js';
import { DEFAULT_ID_PATTERN, loadRequirements } from './requirements.js';
import { renderHtml, renderMarkdown } from './render.js';
import type { CoverageReport, Options, TestRecord } from './types.js';

export interface RunResult {
  report: CoverageReport;
  files: string[];
  failures: string[];
}

/** Load requirements, link the tests, write the report files and check the gate. Shared by the reporter and the CLI. */
export function produceReport(tests: TestRecord[], options: Options, cwd = process.cwd()): RunResult {
  const idPattern = options.idPattern ?? DEFAULT_ID_PATTERN;
  const { criteria, warnings } = loadRequirements(options.requirements, idPattern, cwd);
  const report = buildReport(criteria, tests, warnings);
  const title = options.title ?? 'Acceptance criteria coverage';
  const formats = options.formats ?? ['html', 'md', 'json'];
  const outDir = resolve(cwd, options.outputDir ?? 'criteria-coverage-report');
  const markdown = renderMarkdown(report, title);
  const files: string[] = [];

  mkdirSync(outDir, { recursive: true });
  if (formats.includes('html')) files.push(write(join(outDir, 'index.html'), renderHtml(report, title)));
  if (formats.includes('md')) files.push(write(join(outDir, 'coverage.md'), markdown));
  if (formats.includes('json')) files.push(write(join(outDir, 'coverage.json'), JSON.stringify(report, null, 2)));

  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (summaryFile && options.githubSummary !== false) appendFileSync(summaryFile, `${markdown}\n`);

  return { report, files, failures: gateFailures(report, options.failOn, options.minCoverage) };
}

function write(file: string, content: string): string {
  writeFileSync(file, content, 'utf8');
  return file;
}

export function consoleSummary(result: RunResult): string {
  const s = result.report.summary;
  const lines = [
    `criteria-coverage: ${s.coveragePercent}% of ${s.automatable} automatable criteria have a test ` +
      `(${s.passing} passing, ${s.failing} failing, ${s.untested} no test, ${s.notRun} not run, ${s.manual} manual)`,
  ];
  for (const u of result.report.unknown) lines.push(`  unknown criterion ${u.id} referenced by ${u.tests.length} test(s)`);
  for (const w of result.report.warnings) lines.push(`  warning: ${w}`);
  if (result.files.length) lines.push(`  report: ${result.files[0]}`);
  for (const f of result.failures) lines.push(`  FAIL: ${f}`);
  return lines.join('\n');
}
