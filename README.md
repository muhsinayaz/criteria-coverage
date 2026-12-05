# criteria-coverage

[![CI](https://github.com/muhsinayaz/criteria-coverage/actions/workflows/ci.yml/badge.svg)](https://github.com/muhsinayaz/criteria-coverage/actions/workflows/ci.yml)

Trace acceptance criteria to Playwright tests, and see which criteria are covered, failing or untested after every
run.

Most teams keep acceptance criteria in one place (a Markdown spec, a Jira export, an Excel sheet) and tests in
another. The link between them lives in someone's head or in a traceability spreadsheet that is out of date a week
after it is written. criteria-coverage reads the criteria where they already are, reads the tags on your tests,
and writes the traceability report for you on every run.

![Coverage report for the example project](docs/report.png)

## What it answers

- Which acceptance criteria have no test at all?
- Which criteria are failing right now, and which tests are behind that?
- Which tests point to a criterion that no longer exists (a typo, or a criterion that was renamed)?
- Which criteria are checked by hand on purpose, so they do not count as a gap?

## Quick start

```sh
npm install --save-dev criteria-coverage
```

1. Write criteria with an id at the start of the line. Any Markdown list, heading or table works:

   ```markdown
   ## Manager decision

   - **TR-06** The employee's manager sees the request in their queue and can approve or reject it.
   - **TR-07** Rejecting needs a comment. The employee sees the comment next to the rejected request.
   - **TR-13** The employee gets an email when the request is decided. [manual]
   ```

2. Tag the tests that check them:

   ```ts
   test('rejecting without a comment is refused', { tag: ['@TR-06', '@TR-07'] }, async ({ page }) => {
     // ...
   });
   ```

3. Add the reporter to `playwright.config.ts`, next to the one you already use:

   ```ts
   reporter: [
     ['list'],
     ['criteria-coverage/reporter', { requirements: 'requirements/' }],
   ],
   ```

4. Run `npx playwright test`. The report is in `criteria-coverage-report/index.html`, with a Markdown and a JSON
   version next to it:

   ```text
   criteria-coverage: 92.3% of 13 automatable criteria have a test (12 passing, 0 failing, 1 no test, 0 not run, 1 manual)
   ```

## Linking tests to criteria

Any of these work, and they can be mixed.

| Style | Example |
|---|---|
| Tag option (Playwright 1.42+) | `test('title', { tag: '@AC-12' }, ...)` |
| Tag in the title | `test('user can sign in @AC-12', ...)` |
| Tag on a `describe` block | `test.describe('Login', { tag: '@AC-12' }, ...)` covers every test inside |
| Annotation | `{ annotation: { type: 'requirement', description: 'AC-12, AC-13' } }` |

Annotation types that count as links: `criteria`, `criterion`, `requirement`, `requirements`, `ac`, `story`. Other
tags such as `@smoke` are left alone.

## Where the criteria can live

**Markdown.** A criterion is a line that starts with an id: a list item (`-`, `*`, `1.`, `- [ ]`), a heading or the
first cell of a table row. An id later in a sentence is a reference, not a definition, so prose can mention
criteria freely. The nearest heading above becomes the group. Indented lines under a list item are part of it.
Code blocks are skipped.

**CSV.** For criteria exported from Excel, Jira or a test management tool. Comma, semicolon and tab delimiters are
detected, so a file saved by Excel on a European locale works as is. Files that are not UTF-8 are read as
Windows-1254, the code page Excel uses on Turkish Windows. Column names are matched case-insensitively:

| Column | Accepted headers |
|---|---|
| Id (required) | `id`, `key`, `criterion id`, `ac id`, `ac`, `requirement id` |
| Text | `text`, `criterion`, `acceptance criteria`, `description`, `title`, `summary` |
| Group | `group`, `feature`, `story`, `user story`, `epic`, `section`, `area` |
| Manual flag | `manual` (yes, true, x, 1), or `type` / `automation` equal to `manual` |

**Manual criteria.** Some criteria are checked by hand: an email arrives, a printout looks right. Mark them with
`[manual]`, `(manual)` or `@manual` in Markdown, or with the manual column in CSV. They show up as "Manual" and are
left out of the coverage percentage. If a manual criterion gets a test later, it counts as automated.

The default id pattern is `[A-Z][A-Z0-9]*-\d+`, which matches `AC-1`, `TR-01`, `LOGIN-12` and Jira keys. Change it
with `idPattern`.

## Statuses

| Status | Meaning |
|---|---|
| Passing | At least one linked test passed (or was flaky and passed on retry), none failed |
| Failing | At least one linked test failed |
| Not run | Linked tests exist but all were skipped |
| No test | No test links to the criterion |
| Manual | Marked as checked by hand and has no test |

Coverage is the share of non-manual criteria that have at least one linked test. When a test runs in several
projects (browsers), each run is listed and any failure makes the criterion fail.

## Options

| Option | Default | Description |
|---|---|---|
| `requirements` | required | File or folder, or a list of them. Folders are read recursively for `.md` and `.csv` |
| `idPattern` | `[A-Z][A-Z0-9]*-\d+` | Regular expression for a criterion id |
| `outputDir` | `criteria-coverage-report` | Where the report files go, relative to the config file |
| `formats` | `['html', 'md', 'json']` | Which report files to write |
| `failOn` | `none` | `untested`, `failing` or `any` (also fails on unknown ids). Turns a passing run red when the report has that gap |
| `minCoverage` | none | Fail when coverage is below this percent |
| `title` | `Acceptance criteria coverage` | Report title |
| `githubSummary` | `true` | Append the Markdown summary to the GitHub Actions job summary when it runs there |

`failOn` only changes a run that would otherwise pass. Failing tests already fail the run.

## In CI

On GitHub Actions the reporter writes its Markdown summary to the job summary page with no extra setup. To keep
the HTML report, upload the folder:

```yaml
- run: npx playwright test
- uses: actions/upload-artifact@v4
  if: always()
  with:
    name: criteria-coverage
    path: criteria-coverage-report/
```

## Command line

If you already save Playwright's `json` reporter output, or want to check the requirement files without running
tests:

```sh
# List the criteria the parser finds
npx criteria-coverage -r requirements/

# Build the report from an existing Playwright JSON report
npx criteria-coverage -r requirements/ -j results.json --fail-on untested
```

Exit code is 1 when the gate fails and 2 on a usage error.

## Example project

[`examples/approval-workflow`](examples/approval-workflow) is a small training request approval app with 14
acceptance criteria and 19 Playwright tests. It covers the usual rules of an approval flow: required fields,
boundary values on cost, a budget limit that adds a second approver, and nobody approving their own request. One
criterion is left untested on purpose so the report has something to show, and one is manual.

```sh
git clone https://github.com/muhsinayaz/criteria-coverage
cd criteria-coverage
npm install
npx playwright install chromium
npm run demo
```

## How it is built

No runtime dependencies. The reporter uses Playwright's public reporter API (`TestCase.tags`, `annotations`,
`outcome()`), so it needs Playwright 1.42 or later. The CSV reader is a small RFC 4180 parser so that semicolon
files and quoted line breaks from Excel work without a library.

Most of the code was written with Claude Code and reviewed by me.

## License

MIT
