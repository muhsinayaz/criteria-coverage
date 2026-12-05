// A small, fictional training request workflow used as the system under test.
// No dependencies: node app/server.mjs, then open http://localhost:3123.
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT ?? 3123);
const BUDGET_LIMIT = 2000;
const MAX_COST = 10000;

const USERS = {
  alex: { name: 'Alex', role: 'Employee', manager: 'sam' },
  sam: { name: 'Sam', role: 'Manager', manager: 'robin' },
  kim: { name: 'Kim', role: 'Learning team', manager: 'robin' },
  robin: { name: 'Robin', role: 'Head of department', manager: null },
};

const STATUS = {
  manager: 'Pending manager',
  learning: 'Pending learning team',
  approved: 'Approved',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

let requests = [];
let nextId = 1;

function today() {
  return new Date().toISOString().slice(0, 10);
}

/** Business rules live here, in one place, so the requirements map onto readable code. */
function validate(input) {
  const errors = {};
  const course = String(input.course ?? '').trim();
  const provider = String(input.provider ?? '').trim();
  const costText = String(input.cost ?? '').trim().replace(',', '.');
  const startDate = String(input.startDate ?? '').trim();
  const cost = Number(costText);

  if (!course) errors.course = 'Course name is required.';
  if (!costText) errors.cost = 'Cost is required.';
  else if (!Number.isFinite(cost) || cost <= 0) errors.cost = 'Cost must be a positive number.';
  else if (cost > MAX_COST) errors.cost = `Cost cannot be above ${MAX_COST.toLocaleString('en')}.`;
  if (!startDate) errors.startDate = 'Start date is required.';
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) errors.startDate = 'Start date must be a date.';
  else if (startDate < today()) errors.startDate = 'Start date cannot be in the past.';

  return { errors, value: { course, provider, cost, startDate } };
}

function approverOf(request) {
  return USERS[request.owner].manager;
}

function canDecide(user, request) {
  if (user === request.owner) return false;
  if (request.status === STATUS.manager) return approverOf(request) === user;
  if (request.status === STATUS.learning) return USERS[user].role === 'Learning team';
  return false;
}

function create(owner, value) {
  const request = { id: nextId++, owner, ...value, status: STATUS.manager, comment: '', history: [] };
  requests.push(request);
  return request;
}

function decide(user, request, decision, comment) {
  if (!canDecide(user, request)) return 'You cannot decide on this request.';
  if (decision === 'reject') {
    if (!comment.trim()) return 'A comment is required to reject a request.';
    request.status = STATUS.rejected;
    request.comment = comment.trim();
  } else if (request.status === STATUS.manager && request.cost > BUDGET_LIMIT) {
    request.status = STATUS.learning;
  } else {
    request.status = STATUS.approved;
  }
  request.history.push({ by: user, decision, at: new Date().toISOString() });
  return null;
}

function withdraw(user, request) {
  if (request.owner !== user) return 'Only the requester can withdraw a request.';
  if (request.status !== STATUS.manager && request.status !== STATUS.learning) return 'A decided request cannot be withdrawn.';
  request.status = STATUS.withdrawn;
  return null;
}

// ---------------------------------------------------------------- HTML

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const money = (n) => n.toLocaleString('en', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

function page(title, body, user) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
body{font:15px/1.5 system-ui,sans-serif;margin:0;color:#191919;background:#f6f6f6}
header{background:#191919;color:#fff;padding:12px 24px;display:flex;justify-content:space-between;align-items:center}
main{max-width:960px;margin:24px auto;padding:0 16px}
section{background:#fff;border:1px solid #e3e3e3;border-radius:8px;padding:16px 20px;margin-bottom:20px}
h1{font-size:18px;margin:0}h2{font-size:16px;margin:0 0 12px}
label{display:block;margin:8px 0 2px;font-weight:600}
input,textarea{font:inherit;padding:6px 8px;width:100%;max-width:360px;box-sizing:border-box}
button{font:inherit;padding:6px 14px;cursor:pointer}
.error{color:#b42318;font-size:13px}
[role=alert]{background:#fdecea;border:1px solid #f5c2c0;padding:8px 12px;border-radius:6px;margin-bottom:12px}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:8px;border-bottom:1px solid #eee;vertical-align:top}
.inline{display:inline}
</style></head><body>
<header><h1>Training requests</h1>${user ? `<form method="post" action="/logout" class="inline"><span>${esc(USERS[user].name)} (${esc(USERS[user].role)})</span> <button>Sign out</button></form>` : ''}</header>
<main>${body}</main></body></html>`;
}

function loginPage() {
  const buttons = Object.entries(USERS)
    .map(([id, u]) => `<button name="user" value="${id}">${esc(u.name)}, ${esc(u.role)}</button>`)
    .join(' ');
  return page('Sign in', `<section><h2>Sign in as</h2><form method="post" action="/login">${buttons}</form></section>`);
}

function requestForm(values = {}, errors = {}) {
  const field = (name, label, type = 'text') => `
<label for="${name}">${label}</label>
<input id="${name}" name="${name}" type="${type}" value="${esc(values[name] ?? '')}"${errors[name] ? ` aria-invalid="true" aria-describedby="${name}-error"` : ''}>
${errors[name] ? `<div class="error" id="${name}-error">${esc(errors[name])}</div>` : ''}`;
  const summary = Object.keys(errors).length ? `<div role="alert">The request was not saved. Check the highlighted fields.</div>` : '';
  return `<section aria-labelledby="new-h"><h2 id="new-h">New request</h2>${summary}
<form method="post" action="/requests">
${field('course', 'Course name')}${field('provider', 'Provider')}${field('cost', 'Cost')}${field('startDate', 'Start date', 'date')}
<p><button>Submit request</button></p></form></section>`;
}

function myRequests(user) {
  const mine = requests.filter((r) => r.owner === user);
  if (mine.length === 0) return `<section aria-labelledby="mine-h"><h2 id="mine-h">My requests</h2><p>No requests yet.</p></section>`;
  const rows = mine
    .map((r) => {
      const open = r.status === STATUS.manager || r.status === STATUS.learning;
      const action = open ? `<form method="post" action="/requests/${r.id}/withdraw" class="inline"><button>Withdraw</button></form>` : '';
      return `<tr><td>${esc(r.course)}</td><td>${money(r.cost)}</td><td>${esc(r.startDate)}</td><td>${esc(r.status)}</td><td>${esc(r.comment)}</td><td>${action}</td></tr>`;
    })
    .join('');
  return `<section aria-labelledby="mine-h"><h2 id="mine-h">My requests</h2>
<table aria-labelledby="mine-h"><thead><tr><th>Course</th><th>Cost</th><th>Start</th><th>Status</th><th>Comment</th><th></th></tr></thead><tbody>${rows}</tbody></table></section>`;
}

function queue(user, error) {
  const items = requests.filter((r) => canDecide(user, r));
  const relevant = Object.entries(USERS).some(([, u]) => u.manager === user) || USERS[user].role === 'Learning team';
  if (!relevant) return '';
  const rows = items
    .map((r) => `<tr><td>${esc(USERS[r.owner].name)}</td><td>${esc(r.course)}</td><td>${money(r.cost)}</td><td>${esc(r.status)}</td>
<td><form method="post" action="/requests/${r.id}/decide">
<label for="comment-${r.id}">Comment</label><textarea id="comment-${r.id}" name="comment" rows="2"></textarea>
<p><button name="decision" value="approve">Approve</button> <button name="decision" value="reject">Reject</button></p></form></td></tr>`)
    .join('');
  return `<section aria-labelledby="queue-h"><h2 id="queue-h">Waiting for my decision</h2>${error ? `<div role="alert">${esc(error)}</div>` : ''}
${items.length ? `<table aria-labelledby="queue-h"><thead><tr><th>Requester</th><th>Course</th><th>Cost</th><th>Status</th><th>Decision</th></tr></thead><tbody>${rows}</tbody></table>` : '<p>Nothing to decide.</p>'}</section>`;
}

function home(user, { values, errors, queueError, notice } = {}) {
  const note = notice ? `<div role="alert">${esc(notice)}</div>` : '';
  return page('Training requests', note + queue(user, queueError) + requestForm(values, errors) + myRequests(user), user);
}

// ---------------------------------------------------------------- HTTP

async function readBody(req) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  if ((req.headers['content-type'] ?? '').includes('application/json')) return raw ? JSON.parse(raw) : {};
  return Object.fromEntries(new URLSearchParams(raw));
}

function currentUser(req) {
  const match = /(?:^|;\s*)user=(\w+)/.exec(req.headers.cookie ?? '');
  return match && USERS[match[1]] ? match[1] : null;
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', ...headers });
  res.end(body);
}
const json = (res, status, data) => send(res, status, JSON.stringify(data), { 'content-type': 'application/json' });
const redirect = (res, location = '/', headers = {}) => send(res, 303, '', { location, ...headers });

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const user = currentUser(req);

    // Test support API: set up data without clicking through the UI.
    if (url.pathname === '/api/reset' && req.method === 'POST') {
      requests = [];
      nextId = 1;
      return json(res, 200, { ok: true });
    }
    if (url.pathname === '/api/requests' && req.method === 'POST') {
      const body = await readBody(req);
      if (!USERS[body.owner]) return json(res, 400, { error: 'Unknown owner' });
      const { errors, value } = validate(body);
      if (Object.keys(errors).length) return json(res, 422, { errors });
      return json(res, 201, create(body.owner, value));
    }
    if (url.pathname === '/api/requests' && req.method === 'GET') return json(res, 200, requests);

    if (url.pathname === '/login' && req.method === 'POST') {
      const body = await readBody(req);
      if (!USERS[body.user]) return redirect(res);
      return redirect(res, '/', { 'set-cookie': `user=${body.user}; Path=/; HttpOnly; SameSite=Lax` });
    }
    if (url.pathname === '/logout' && req.method === 'POST') return redirect(res, '/', { 'set-cookie': 'user=; Path=/; Max-Age=0' });

    if (!user) return send(res, 200, loginPage());

    if (url.pathname === '/' && req.method === 'GET') return send(res, 200, home(user));

    if (url.pathname === '/requests' && req.method === 'POST') {
      const body = await readBody(req);
      const { errors, value } = validate(body);
      if (Object.keys(errors).length) return send(res, 422, home(user, { values: body, errors }));
      create(user, value);
      return redirect(res);
    }

    const action = /^\/requests\/(\d+)\/(decide|withdraw)$/.exec(url.pathname);
    if (action && req.method === 'POST') {
      const request = requests.find((r) => r.id === Number(action[1]));
      if (!request) return send(res, 404, page('Not found', '<section>Request not found.</section>', user));
      const body = await readBody(req);
      if (action[2] === 'withdraw') {
        const error = withdraw(user, request);
        return error ? send(res, 409, home(user, { notice: error })) : redirect(res);
      }
      const error = decide(user, request, body.decision === 'reject' ? 'reject' : 'approve', String(body.comment ?? ''));
      return error ? send(res, 409, home(user, { queueError: error })) : redirect(res);
    }

    send(res, 404, page('Not found', '<section>Page not found.</section>', user));
  } catch (error) {
    send(res, 500, `Server error: ${esc(error.message)}`);
  }
});

server.listen(PORT, () => console.log(`Training requests app on http://localhost:${PORT}`));
