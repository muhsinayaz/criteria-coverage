import type { FullConfig, FullResult, Reporter, Suite, TestCase } from '@playwright/test/reporter';
import { relative } from 'node:path';
import { extractCriteria, toOutcome } from './coverage.js';
import { consoleSummary, produceReport } from './output.js';
import { DEFAULT_ID_PATTERN } from './requirements.js';
import type { Options, TestRecord } from './types.js';

/**
 * Playwright reporter. Add it next to your usual reporter:
 *
 *   reporter: [['list'], ['criteria-coverage/reporter', { requirements: 'requirements/' }]]
 */
export default class CriteriaCoverageReporter implements Reporter {
  private root?: Suite;
  private rootDir = process.cwd();
  private configDir = process.cwd();

  constructor(private readonly options: Options) {
    if (!options || !options.requirements) {
      throw new Error("criteria-coverage: set the 'requirements' option, e.g. ['criteria-coverage/reporter', { requirements: 'requirements/' }]");
    }
  }

  onBegin(config: FullConfig, suite: Suite): void {
    this.root = suite;
    this.rootDir = config.rootDir;
    this.configDir = config.configFile ? config.configFile.replace(/[\\/][^\\/]+$/, '') : process.cwd();
  }

  async onEnd(result: FullResult): Promise<{ status?: FullResult['status'] } | undefined> {
    if (!this.root) return;
    const idPattern = this.options.idPattern ?? DEFAULT_ID_PATTERN;
    const tests = this.root.allTests().map((t) => this.toRecord(t, idPattern));
    const run = produceReport(tests, this.options, this.configDir);
    console.log(`\n${consoleSummary(run)}`);
    if (run.failures.length > 0 && result.status === 'passed') return { status: 'failed' };
    return undefined;
  }

  printsToStdio(): boolean {
    return false;
  }

  private toRecord(test: TestCase, idPattern: string): TestRecord {
    const project = test.parent.project()?.name ?? '';
    return {
      title: test.titlePath().slice(3).join(' > ') || test.title,
      file: relative(this.rootDir, test.location.file).replace(/\\/g, '/'),
      line: test.location.line,
      project,
      outcome: toOutcome(test.outcome()),
      criteria: extractCriteria(test.tags ?? [], test.annotations, idPattern),
    };
  }
}
