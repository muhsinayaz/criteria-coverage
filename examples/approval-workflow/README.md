# Example: training request approval

A small, fictional approval workflow used to show criteria-coverage on a realistic set of rules.

- `requirements/training-request.md`: 14 acceptance criteria, written the way an analyst would write them.
- `app/server.mjs`: the app, plain Node with no dependencies. Run it with `npm start` and open
  http://localhost:3123. Sign in as Alex (employee), Sam (Alex's manager), Kim (learning team) or Robin (Sam's
  manager).
- `tests/`: 19 Playwright tests. Test data is created through a small API so each test only clicks through the part
  it checks. Cost limits are tested at the boundaries (0.01, 10,000 and 10,000.01; 2,000 and 2,000.01).

Two criteria have no automated test on purpose. TR-13 (the email) is marked `[manual]`. TR-14 (highlighting old
requests) is not built yet, so the report lists it under "Needs attention".

Run from the repository root:

```sh
npm install
npx playwright install chromium
npm run demo
```
