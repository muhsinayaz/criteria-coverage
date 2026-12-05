import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decode, parseCsvRequirements, parseMarkdownRequirements } from '../dist/requirements.js';

test('markdown: list items, headings, tables and groups', () => {
  const md = [
    '# Spec',
    'Intro that mentions AC-9 in a sentence, which is not a definition.',
    '## Login',
    '- **AC-1** User can sign in.',
    '* AC-2: Wrong password shows an error.',
    '1. [AC-3] Locked account cannot sign in',
    '- [ ] AC-4 - Remember me keeps the session',
    '### AC-5 Password reset link expires after 1 hour',
    '## Export',
    '| Id | Criterion |',
    '|---|---|',
    '| AC-6 | Export creates a CSV file |',
  ].join('\n');
  const c = parseMarkdownRequirements(md, 'spec.md');
  assert.deepEqual(c.map((x) => x.id), ['AC-1', 'AC-2', 'AC-3', 'AC-4', 'AC-5', 'AC-6']);
  assert.equal(c[1].text, 'Wrong password shows an error.');
  assert.equal(c[3].text, 'Remember me keeps the session');
  assert.equal(c[4].group, 'Login');
  assert.equal(c[5].group, 'Export');
  assert.equal(c[5].text, 'Export creates a CSV file');
  assert.deepEqual(c[0].source, { file: 'spec.md', line: 4 });
});

test('markdown: wrapped lines, manual marker and code fences', () => {
  const md = [
    '- **AC-1** First line',
    '  continues here.',
    '- **AC-2** Email is sent [manual]',
    '```',
    '- AC-3 inside a code block',
    '```',
  ].join('\n');
  const c = parseMarkdownRequirements(md, 'spec.md');
  assert.equal(c.length, 2);
  assert.equal(c[0].text, 'First line continues here.');
  assert.equal(c[1].manual, true);
  assert.equal(c[1].text, 'Email is sent');
});

test('markdown: custom id pattern', () => {
  const c = parseMarkdownRequirements('- REQ_12 Something', 'x.md', 'REQ_\\d+');
  assert.equal(c[0].id, 'REQ_12');
});

test('csv: semicolon export from Excel with quotes and a manual column', () => {
  const csv = 'ID;Description;Feature;Manual\r\nAC-1;"Text with ; inside";Login;\r\nAC-2;"Quote ""here""";Login;yes\r\n;;;\r\nbad id;x;;\r\n';
  const warnings = [];
  const c = parseCsvRequirements(csv, 'ac.csv', undefined, warnings);
  assert.equal(c.length, 2);
  assert.equal(c[0].text, 'Text with ; inside');
  assert.equal(c[1].text, 'Quote "here"');
  assert.equal(c[1].manual, true);
  assert.equal(c[0].group, 'Login');
  assert.equal(warnings.length, 1);
});

test('csv: Turkish headers and Windows-1254 encoding', () => {
  // "Kod;Açıklama\nAC-1;Kullanıcı giriş yapar" encoded as Windows-1254.
  const bytes = Buffer.from([
    0x4b, 0x6f, 0x64, 0x3b, 0x41, 0xe7, 0xfd, 0x6b, 0x6c, 0x61, 0x6d, 0x61, 0x0a,
    0x41, 0x43, 0x2d, 0x31, 0x3b, 0x4b, 0x75, 0x6c, 0x6c, 0x61, 0x6e, 0xfd, 0x63, 0xfd, 0x20,
    0x67, 0x69, 0x72, 0x69, 0xfe, 0x20, 0x79, 0x61, 0x70, 0x61, 0x72,
  ]);
  const text = decode(bytes);
  const c = parseCsvRequirements(text, 'tr.csv');
  assert.equal(c[0].id, 'AC-1');
  assert.equal(c[0].text, 'Kullanıcı giriş yapar');
});
