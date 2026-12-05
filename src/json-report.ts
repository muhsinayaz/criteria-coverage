import { extractCriteria, toOutcome } from './coverage.js';
import { DEFAULT_ID_PATTERN } from './requirements.js';
import type { TestRecord } from './types.js';

interface JsonTest {
  projectName?: string;
  status?: string;
  annotations?: Array<{ type: string; description?: string }>;
}
interface JsonSpec {
  title: string;
  file?: string;
  line?: number;
  tags?: string[];
  tests?: JsonTest[];
}
interface JsonSuite {
  title: string;
  file?: string;
  specs?: JsonSpec[];
  suites?: JsonSuite[];
}

/** Read the output of Playwright's built-in `json` reporter. */
export function recordsFromJsonReport(json: { suites?: JsonSuite[] }, idPattern = DEFAULT_ID_PATTERN): TestRecord[] {
  const records: TestRecord[] = [];
  const walk = (suite: JsonSuite, path: string[], file: string) => {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        records.push({
          title: [...path, spec.title].join(' > '),
          file: spec.file ?? file,
          line: spec.line ?? 0,
          project: test.projectName ?? '',
          outcome: toOutcome(test.status ?? 'skipped'),
          criteria: extractCriteria(spec.tags ?? [], test.annotations ?? [], idPattern),
        });
      }
    }
    for (const child of suite.suites ?? []) walk(child, [...path, child.title], child.file ?? file);
  };
  // Top-level suites are files; their title is the file path, which is not part of the test name.
  for (const fileSuite of json.suites ?? []) walk(fileSuite, [], fileSuite.file ?? fileSuite.title);
  return records;
}
