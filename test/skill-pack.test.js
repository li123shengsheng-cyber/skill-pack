'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { slugify, parseSkill, buildFrontmatter, fixSkill, checkSkill, exportSkill, TARGETS } = require('../src/index.js');

const GOOD = `---
name: tidy-commits
description: Write small, honest git commit messages that say what changed and why, in the author's own voice.
---

# Tidy Commits

Write one commit per logical change. Say what changed and why it changed,
in plain words a teammate can skim. Never bundle a refactor with a fix.
`;

const BARE = `# Verify Before Delivery

Run the deliverable end to end yourself before you hand it over, fix what
fails, and only then report the result to the person who asked for it.
`;

test('slugify makes kebab-case slugs', () => {
  assert.equal(slugify('Verify Before Delivery'), 'verify-before-delivery');
  assert.equal(slugify("Don't Ship It!"), 'dont-ship-it');
  assert.equal(slugify('  --Already--Slugged--  '), 'already-slugged');
  assert.equal(slugify(''), 'my-skill');
});

test('parseSkill reads frontmatter and body', () => {
  const p = parseSkill(GOOD);
  assert.equal(p.frontmatter.name, 'tidy-commits');
  assert.match(p.frontmatter.description, /honest git commit/);
  assert.match(p.body, /^# Tidy Commits/);
});

test('parseSkill reports no frontmatter for a bare file', () => {
  const p = parseSkill(BARE);
  assert.equal(p.frontmatter, null);
  assert.equal(p.body, BARE);
});

test('parseSkill keeps unknown frontmatter lines for round-trip', () => {
  const p = parseSkill('---\nname: x\n# a comment line\n---\n\n# X\n\nbody text here, long enough to matter.\n');
  assert.deepEqual(p.extra, ['# a comment line']);
});

test('buildFrontmatter derives name and description from the document', () => {
  const fm = buildFrontmatter(BARE);
  assert.equal(fm.name, 'verify-before-delivery');
  assert.match(fm.description, /Run the deliverable end to end/);
});

test('checkSkill scores a good skill 100 PORTABLE', () => {
  const r = checkSkill(GOOD);
  assert.equal(r.score, 100);
  assert.equal(r.verdict, 'PORTABLE');
  assert.equal(r.issues.length, 0);
});

test('checkSkill flags a bare skill as NOT PORTABLE', () => {
  const r = checkSkill(BARE);
  assert.equal(r.verdict, 'NOT PORTABLE');
  assert.ok(r.score <= 25);
  assert.ok(r.issues.some(i => i.code === 'SP-01'));
});

test('checkSkill rejects a non-slug name', () => {
  const bad = GOOD.replace('tidy-commits', 'Tidy Commits!');
  const r = checkSkill(bad);
  assert.ok(r.issues.some(i => i.code === 'SP-04'));
});

test('checkSkill warns on a too-short description', () => {
  const bad = GOOD.replace(/Write small.*voice\./, 'Commits.');
  const r = checkSkill(bad);
  assert.ok(r.issues.some(i => i.code === 'SP-05' && i.level === 'warn'));
  assert.equal(r.verdict, 'PORTABLE WITH WARNINGS');
});

test('fixSkill adds frontmatter to a bare skill and keeps the body intact', () => {
  const fixed = fixSkill(BARE);
  const p = parseSkill(fixed);
  assert.equal(p.frontmatter.name, 'verify-before-delivery');
  assert.ok(fixed.endsWith(BARE.split('\n').slice(2).join('\n')));
  assert.equal(checkSkill(fixed).verdict, 'PORTABLE');
});

test('fixSkill is a no-op on an already valid skill', () => {
  assert.equal(fixSkill(GOOD), GOOD);
});

test('fixSkill preserves extra frontmatter keys', () => {
  const withExtra = GOOD.replace('---\n\n# Tidy', 'license: MIT\n---\n\n# Tidy');
  const fixed = fixSkill(withExtra);
  assert.match(fixed, /license: MIT/);
  assert.match(fixed, /name: tidy-commits/);
});

test('exportSkill writes one file per target with platform-shaped content', () => {
  const { name, files } = exportSkill(BARE);
  assert.equal(name, 'verify-before-delivery');
  assert.equal(files.length, Object.keys(TARGETS).length);
  const byTarget = Object.fromEntries(files.map(f => [f.target, f]));
  assert.equal(byTarget.canonical.path, 'SKILL.md');
  assert.equal(byTarget.cursor.path, '.cursor/rules/verify-before-delivery.mdc');
  assert.match(byTarget.cursor.content, /alwaysApply: false/);
  assert.equal(byTarget.copilot.path, '.github/instructions/verify-before-delivery.instructions.md');
  assert.match(byTarget.copilot.content, /applyTo: "\*\*"/);
  assert.match(byTarget.windsurf.content, /trigger: manual/);
  assert.equal(byTarget.cline.path, '.clinerules/verify-before-delivery.md');
  assert.ok(!byTarget.cline.content.startsWith('---'));
  assert.match(byTarget.generic.content, /^# verify-before-delivery/);
});

test('exportSkill honours a target subset and rejects unknown targets', () => {
  assert.equal(exportSkill(GOOD, ['cursor']).files.length, 1);
  assert.throws(() => exportSkill(GOOD, ['nope']), /Unknown target/);
});

test('CLI: check exits 1 on a bare skill, export writes real files', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-pack-'));
  const file = path.join(dir, 'SKILL.md');
  fs.writeFileSync(file, BARE);
  const bin = path.join(__dirname, '..', 'bin', 'skill-pack.js');
  assert.throws(() => execFileSync(process.execPath, [bin, 'check', file], { encoding: 'utf8' }));
  const out = execFileSync(process.execPath, [bin, 'export', file, '--out', path.join(dir, 'dist')], { encoding: 'utf8' });
  assert.match(out, /exported "verify-before-delivery" to 6 target\(s\)/);
  assert.ok(fs.existsSync(path.join(dir, 'dist', '.cursor', 'rules', 'verify-before-delivery.mdc')));
  assert.ok(fs.existsSync(path.join(dir, 'dist', 'SKILL.md')));
  const fixed = execFileSync(process.execPath, [bin, 'fix', file], { encoding: 'utf8' });
  assert.match(fixed, /^---\nname: verify-before-delivery/);
});
