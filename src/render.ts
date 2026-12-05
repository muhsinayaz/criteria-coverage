import type { CoverageReport, CriterionResult, CriterionStatus, TestRecord } from './types.js';

const LABEL: Record<CriterionStatus, string> = {
  passing: 'Passing',
  failing: 'Failing',
  'not-run': 'Not run',
  untested: 'No test',
  manual: 'Manual',
};

const ICON: Record<CriterionStatus, string> = {
  passing: '✅',
  failing: '❌',
  'not-run': '⏸️',
  untested: '⚠️',
  manual: '📝',
};

/** Order the statuses so the work a reader should act on comes first. */
const ORDER: CriterionStatus[] = ['failing', 'untested', 'not-run', 'passing', 'manual'];

function groupBy(criteria: CriterionResult[]): Array<[string, CriterionResult[]]> {
  const groups = new Map<string, CriterionResult[]>();
  for (const c of criteria) groups.set(c.group, [...(groups.get(c.group) ?? []), c]);
  return [...groups];
}

function testLabel(t: TestRecord, withProject: boolean): string {
  return withProject && t.project ? `${t.title} [${t.project}]` : t.title;
}

function hasManyProjects(report: CoverageReport): boolean {
  const projects = new Set<string>();
  for (const c of report.criteria) for (const t of c.tests) projects.add(t.project);
  return projects.size > 1;
}

function mdCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function renderMarkdown(report: CoverageReport, title = 'Acceptance criteria coverage'): string {
  const s = report.summary;
  const withProject = hasManyProjects(report);
  const out: string[] = [];
  out.push(`## ${title}`, '');
  out.push(
    `**${s.coveragePercent}%** of automatable criteria have a test. ` +
      `${s.passing} passing, ${s.failing} failing, ${s.untested} without a test, ${s.notRun} not run, ${s.manual} manual (${s.total} total).`,
    '',
  );

  const attention = report.criteria.filter((c) => c.status === 'failing' || c.status === 'untested' || c.status === 'not-run');
  if (attention.length > 0) {
    out.push('### Needs attention', '');
    out.push('| Status | Criterion | Tests |', '|---|---|---|');
    for (const status of ORDER) {
      for (const c of attention.filter((x) => x.status === status)) {
        const tests = c.tests.map((t) => `${ICON[t.outcome === 'failed' ? 'failing' : t.outcome === 'skipped' ? 'not-run' : 'passing']} ${testLabel(t, withProject)}`);
        out.push(`| ${ICON[c.status]} ${LABEL[c.status]} | **${c.id}** ${mdCell(c.text)} | ${mdCell(tests.join('<br>')) || '-'} |`);
      }
    }
    out.push('');
  }

  if (report.unknown.length > 0) {
    out.push('### Tests that point to a criterion that does not exist', '');
    out.push('Usually a typo in a tag, or a criterion that was renamed or removed.', '');
    for (const u of report.unknown) {
      out.push(`- \`${u.id}\` in ${u.tests.map((t) => `${t.file}:${t.line}`).filter(unique).join(', ')}`);
    }
    out.push('');
  }

  out.push('<details><summary>All criteria</summary>', '');
  for (const [group, items] of groupBy(report.criteria)) {
    if (group) out.push(`#### ${group}`, '');
    out.push('| Status | Id | Criterion | Tests |', '|---|---|---|---|');
    for (const c of items) {
      out.push(`| ${ICON[c.status]} ${LABEL[c.status]} | ${c.id} | ${mdCell(c.text)} | ${c.tests.length} |`);
    }
    out.push('');
  }
  out.push('</details>', '');

  if (report.warnings.length > 0) {
    out.push('### Warnings', '', ...report.warnings.map((w) => `- ${w}`), '');
  }
  return out.join('\n');
}

function unique<T>(value: T, index: number, all: T[]): boolean {
  return all.indexOf(value) === index;
}

function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function renderHtml(report: CoverageReport, title = 'Acceptance criteria coverage'): string {
  const s = report.summary;
  const withProject = hasManyProjects(report);
  const segments: Array<[CriterionStatus, number]> = [
    ['passing', s.passing],
    ['failing', s.failing],
    ['not-run', s.notRun],
    ['untested', s.untested],
    ['manual', s.manual],
  ];

  const bar = segments
    .filter(([, n]) => n > 0)
    .map(([status, n]) => `<span class="seg ${status}" style="flex-grow:${n}" title="${LABEL[status]}: ${n} of ${s.total}"></span>`)
    .join('');

  const legend = segments
    .map(([status, n]) => `<button type="button" class="filter" data-status="${status}" aria-pressed="false"><span class="dot ${status}"></span>${LABEL[status]} <b>${n}</b></button>`)
    .join('');

  const rows = groupBy(report.criteria)
    .map(([group, items]) => {
      const body = items
        .map((c) => {
          const tests = c.tests.length
            ? `<ul class="tests">${c.tests
                .map((t) => `<li class="t-${t.outcome}"><span class="oc">${t.outcome}</span> ${esc(testLabel(t, withProject))} <span class="loc">${esc(t.file)}:${t.line}</span></li>`)
                .join('')}</ul>`
            : `<span class="none">${c.manual ? 'Verified by hand' : 'No linked test'}</span>`;
          return `<tr id="${esc(c.id)}" data-status="${c.status}">
  <td><span class="pill ${c.status}">${ICON[c.status]} ${LABEL[c.status]}</span></td>
  <td class="id">${esc(c.id)}</td>
  <td><div>${esc(c.text)}</div><div class="loc">${esc(c.source.file)}:${c.source.line}</div></td>
  <td>${tests}</td>
</tr>`;
        })
        .join('\n');
      return `${group ? `<tr class="group"><th colspan="4">${esc(group)}</th></tr>` : ''}\n${body}`;
    })
    .join('\n');

  const attentionItems = report.criteria.filter((c) => c.status === 'failing' || c.status === 'untested' || c.status === 'not-run');
  attentionItems.sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const attention = attentionItems.length
    ? `<section class="box attention"><h2>Needs attention</h2><ul>${attentionItems
        .map((c) => `<li><span class="pill ${c.status}">${ICON[c.status]} ${LABEL[c.status]}</span> <a href="#${esc(c.id)}">${esc(c.id)}</a> ${esc(c.text)}</li>`)
        .join('')}</ul></section>`
    : '';

  const unknown = report.unknown.length
    ? `<section class="box warn"><h2>Tests that point to a criterion that does not exist</h2>
<p>Usually a typo in a tag, or a criterion that was renamed or removed.</p>
<ul>${report.unknown.map((u) => `<li><code>${esc(u.id)}</code> in ${u.tests.map((t) => esc(`${t.title} (${t.file}:${t.line})`)).filter(unique).join(', ')}</li>`).join('')}</ul></section>`
    : '';

  const unlinked = report.unlinkedTests.length
    ? `<details class="box"><summary>${report.unlinkedTests.length} tests are not linked to any criterion</summary><ul>${report.unlinkedTests
        .map((t) => `<li>${esc(testLabel(t, withProject))} <span class="loc">${esc(t.file)}:${t.line}</span></li>`)
        .join('')}</ul></details>`
    : '';

  const warnings = report.warnings.length
    ? `<section class="box warn"><h2>Warnings</h2><ul>${report.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></section>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
:root{--bg:#fff;--fg:#191919;--muted:#666;--line:#e7e7e7;--card:#fafafa;
--passing:#0aac23;--failing:#dc3c3d;--untested:#fbb315;--not-run:#9c9c9c;--manual:#257de0;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--bg:#191919;--fg:#efefef;--muted:#9c9c9c;--line:#303030;--card:#202020;--manual:#338ced;--not-run:#6b6b6b;color-scheme:dark}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:1100px;margin:0 auto;padding:32px 20px 64px}
h1{font-size:22px;margin:0 0 4px}
.meta{color:var(--muted);font-size:13px;margin-bottom:24px}
.hero{display:flex;align-items:baseline;gap:12px;margin-bottom:12px}
.hero b{font-size:44px;line-height:1;font-variant-numeric:tabular-nums}
.hero span{color:var(--muted)}
.bar{display:flex;gap:2px;height:14px;margin-bottom:12px}
.seg{border-radius:4px;min-width:4px}
.seg.passing,.dot.passing{background:var(--passing)}.seg.failing,.dot.failing{background:var(--failing)}
.seg.untested,.dot.untested{background:var(--untested)}.seg.not-run,.dot.not-run{background:var(--not-run)}
.seg.manual,.dot.manual{background:var(--manual)}
.legend{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:28px}
.filter{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--card);color:var(--fg);border-radius:999px;padding:4px 12px;font:inherit;cursor:pointer}
.filter[aria-pressed=true]{border-color:var(--fg)}
.dot{width:10px;height:10px;border-radius:50%;display:inline-block}
table{width:100%;border-collapse:collapse}
th,td{text-align:left;vertical-align:top;padding:10px 8px;border-bottom:1px solid var(--line)}
thead th{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
tr.group th{padding-top:24px;font-size:15px;border-bottom:2px solid var(--line)}
td.id{font-family:ui-monospace,Menlo,Consolas,monospace;white-space:nowrap}
.pill{display:inline-block;white-space:nowrap;font-size:12px;padding:2px 8px;border-radius:999px;border:1px solid var(--line);background:var(--card)}
.pill.failing{border-color:var(--failing)}.pill.untested{border-color:var(--untested)}.pill.passing{border-color:var(--passing)}
.loc{color:var(--muted);font-size:12px;font-family:ui-monospace,Menlo,Consolas,monospace}
.none{color:var(--muted);font-style:italic}
ul.tests{margin:0;padding:0;list-style:none}
ul.tests li{margin-bottom:4px}
.oc{display:inline-block;min-width:52px;font-size:11px;text-transform:uppercase;color:var(--muted)}
.t-failed .oc{color:var(--failing);font-weight:600}
.box{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:12px 16px;margin:24px 0}
.box.warn{border-left:4px solid var(--untested)}
.box h2{font-size:15px;margin:0 0 8px}
.box ul{margin:0;padding-left:0;list-style:none}.box li{margin:6px 0}
a{color:inherit}
summary{cursor:pointer}
tr.hidden,tr.group.hidden{display:none}
</style>
</head>
<body>
<main>
<h1>${esc(title)}</h1>
<div class="meta">Generated ${esc(report.generatedAt)} by criteria-coverage</div>
<div class="hero"><b>${s.coveragePercent}%</b><span>of ${s.automatable} automatable criteria have at least one test</span></div>
<div class="bar" role="img" aria-label="${segments.map(([st, n]) => `${LABEL[st]} ${n}`).join(', ')}">${bar}</div>
<div class="legend" aria-label="Filter by status">${legend}</div>
${attention}
${unknown}
<table>
<thead><tr><th>Status</th><th>Id</th><th>Criterion</th><th>Tests</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>
${unlinked}
${warnings}
</main>
<script>
(function(){
  var active=null;
  document.querySelectorAll('.filter').forEach(function(b){
    b.addEventListener('click',function(){
      active = active===b.dataset.status ? null : b.dataset.status;
      document.querySelectorAll('.filter').forEach(function(x){x.setAttribute('aria-pressed', String(x.dataset.status===active));});
      var rows=document.querySelectorAll('tbody tr');
      rows.forEach(function(r){ if(!r.classList.contains('group')) r.classList.toggle('hidden', active!==null && r.dataset.status!==active); });
      rows.forEach(function(r,i){
        if(!r.classList.contains('group')) return;
        var any=false; for(var j=i+1;j<rows.length && !rows[j].classList.contains('group');j++){ if(!rows[j].classList.contains('hidden')) any=true; }
        r.classList.toggle('hidden', !any);
      });
    });
  });
})();
</script>
</body>
</html>
`;
}
