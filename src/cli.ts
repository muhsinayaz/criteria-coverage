#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { recordsFromJsonReport } from './json-report.js';
import { consoleSummary, produceReport } from './output.js';
import { DEFAULT_ID_PATTERN, loadRequirements } from './requirements.js';
import type { FailOn } from './types.js';

const HELP = `criteria-coverage - trace acceptance criteria to Playwright tests

Usage:
  criteria-coverage --requirements <path> [--report results.json] [options]

Without --report, only the requirement files are read and listed (useful to check the parser).

Options:
  -r, --requirements <path>  Requirement file or folder (.md, .csv). Repeat for more than one.
  -j, --report <file>        Output of Playwright's json reporter.
  -o, --out <dir>            Folder for report files (default: criteria-coverage-report).
      --id-pattern <regex>   Criterion id pattern (default: ${DEFAULT_ID_PATTERN}).
      --fail-on <kind>       none | untested | failing | any (default: none).
      --min-coverage <n>     Fail when coverage of automatable criteria is below n percent.
      --title <text>         Report title.
  -h, --help                 Show this help.
`;

function main(): number {
  const { values } = parseArgs({
    options: {
      requirements: { type: 'string', short: 'r', multiple: true },
      report: { type: 'string', short: 'j' },
      out: { type: 'string', short: 'o' },
      'id-pattern': { type: 'string' },
      'fail-on': { type: 'string' },
      'min-coverage': { type: 'string' },
      title: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help || !values.requirements) {
    process.stdout.write(HELP);
    return values.help ? 0 : 2;
  }
  const idPattern = values['id-pattern'] ?? DEFAULT_ID_PATTERN;
  const failOn = (values['fail-on'] ?? 'none') as FailOn;
  if (!['none', 'untested', 'failing', 'any'].includes(failOn)) {
    process.stderr.write(`Unknown --fail-on value: ${failOn}\n`);
    return 2;
  }

  const minCoverage = values['min-coverage'] === undefined ? undefined : Number(values['min-coverage']);
  if (minCoverage !== undefined && !(minCoverage >= 0 && minCoverage <= 100)) {
    process.stderr.write(`--min-coverage must be a number from 0 to 100: ${values['min-coverage']}\n`);
    return 2;
  }

  if (!values.report) {
    const { criteria, warnings } = loadRequirements(values.requirements, idPattern);
    for (const c of criteria) process.stdout.write(`${c.id}\t${c.manual ? '[manual] ' : ''}${c.group ? `${c.group} / ` : ''}${c.text}\n`);
    for (const w of warnings) process.stderr.write(`warning: ${w}\n`);
    process.stdout.write(`${criteria.length} criteria\n`);
    return 0;
  }

  const json = JSON.parse(readFileSync(values.report, 'utf8'));
  const run = produceReport(recordsFromJsonReport(json, idPattern), {
    requirements: values.requirements,
    idPattern,
    outputDir: values.out,
    failOn,
    minCoverage,
    title: values.title,
  });
  process.stdout.write(`${consoleSummary(run)}\n`);
  return run.failures.length > 0 ? 1 : 0;
}

try {
  process.exitCode = main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 2;
}
