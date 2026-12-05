/** One acceptance criterion, read from a requirements file. */
export interface Criterion {
  id: string;
  text: string;
  /** Nearest heading above the criterion (Markdown) or the `group` column (CSV). */
  group: string;
  /** Marked as verified by hand, so it is not expected to have an automated test. */
  manual: boolean;
  source: { file: string; line: number };
}

export type TestOutcome = 'passed' | 'failed' | 'flaky' | 'skipped';

/** One test run in one Playwright project, with the criterion ids it claims to cover. */
export interface TestRecord {
  title: string;
  file: string;
  line: number;
  project: string;
  outcome: TestOutcome;
  criteria: string[];
}

export type CriterionStatus = 'passing' | 'failing' | 'not-run' | 'untested' | 'manual';

export interface CriterionResult extends Criterion {
  status: CriterionStatus;
  tests: TestRecord[];
}

export interface UnknownReference {
  id: string;
  tests: TestRecord[];
}

export interface CoverageSummary {
  total: number;
  manual: number;
  /** Criteria expected to have an automated test (total minus manual). */
  automatable: number;
  passing: number;
  failing: number;
  notRun: number;
  untested: number;
  /** Share of automatable criteria with at least one linked test, 0-100. */
  coveragePercent: number;
}

export interface CoverageReport {
  generatedAt: string;
  summary: CoverageSummary;
  criteria: CriterionResult[];
  unknown: UnknownReference[];
  /** Tests that reference no criterion at all. */
  unlinkedTests: TestRecord[];
  warnings: string[];
}

export type FailOn = 'none' | 'untested' | 'failing' | 'any';

export interface Options {
  /** Requirement files or folders (.md, .markdown, .csv). Relative paths resolve from the working directory. */
  requirements: string | string[];
  /** Regular expression source for a criterion id. Default: `[A-Z][A-Z0-9]*-\d+` (AC-1, TR-01, LOGIN-12). */
  idPattern?: string;
  /** Folder for report files. Default: `criteria-coverage-report`. */
  outputDir?: string;
  /** Which files to write. Default: all three. */
  formats?: Array<'html' | 'md' | 'json'>;
  /** Make the run fail when the report shows this kind of gap. Default: `none`. */
  failOn?: FailOn;
  /** Make the run fail when coverage of automatable criteria is below this percent. */
  minCoverage?: number;
  /** Report title. Default: `Acceptance criteria coverage`. */
  title?: string;
  /** Append the Markdown summary to $GITHUB_STEP_SUMMARY when it is set. Default: true. */
  githubSummary?: boolean;
}
