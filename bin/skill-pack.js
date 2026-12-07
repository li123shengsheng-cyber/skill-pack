#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { checkSkill, fixSkill, exportSkill, TARGETS } = require('../src/index.js');

const HELP = `skill-pack — write one SKILL.md, ship it to every AI coding agent.

Usage:
  skill-pack check <SKILL.md>              Score portability (0-100) and list what blocks other platforms
  skill-pack fix <SKILL.md> [--write]      Add/repair frontmatter derived from the document itself
  skill-pack export <SKILL.md> --out <dir> [--targets cursor,copilot,...]
                                           Write one rule file per target platform
  skill-pack targets                       List the supported targets

Targets: ${Object.keys(TARGETS).join(', ')}
Exit code is 1 when check finds errors, so it can gate a script or CI job.`;

function fail(msg) {
  console.error(`skill-pack: ${msg}`);
  process.exit(2);
}

function readSkill(file) {
  if (!file) fail('missing <SKILL.md> argument. Run with --help.');
  if (!fs.existsSync(file)) fail(`no such file: ${file}`);
  return fs.readFileSync(file, 'utf8');
}

function main(argv) {
  const [cmd, file, ...rest] = argv;
  if (!cmd || cmd === '--help' || cmd === '-h') { console.log(HELP); return; }

  if (cmd === 'targets') {
    for (const [k, v] of Object.entries(TARGETS)) console.log(`${k.padEnd(10)} ${v.label}  ->  ${v.path('<name>')}`);
    return;
  }

  if (cmd === 'check') {
    const r = checkSkill(readSkill(file));
    console.log(`score: ${r.score}/100 — ${r.verdict}`);
    for (const i of r.issues) console.log(`  [${i.level}] ${i.code} ${i.message}`);
    if (!r.issues.length) console.log('  no issues: this skill is discoverable and portable as-is.');
    process.exit(r.issues.some(i => i.level === 'error') ? 1 : 0);
  }

  if (cmd === 'fix') {
    const text = readSkill(file);
    const fixed = fixSkill(text, path.basename(path.dirname(path.resolve(file))));
    if (rest.includes('--write')) {
      fs.writeFileSync(file, fixed);
      console.log(`fixed in place: ${file}`);
    } else {
      process.stdout.write(fixed);
    }
    return;
  }

  if (cmd === 'export') {
    const outIdx = rest.indexOf('--out');
    if (outIdx === -1 || !rest[outIdx + 1]) fail('export needs --out <dir>');
    const tIdx = rest.indexOf('--targets');
    const targets = tIdx !== -1 ? rest[tIdx + 1].split(',').map(s => s.trim()).filter(Boolean) : undefined;
    let result;
    try {
      result = exportSkill(readSkill(file), targets);
    } catch (e) {
      fail(e.message);
    }
    for (const f of result.files) {
      const dest = path.join(rest[outIdx + 1], f.path);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, f.content);
      console.log(`  ${f.target.padEnd(10)} ${f.path}`);
    }
    console.log(`exported "${result.name}" to ${result.files.length} target(s) under ${rest[outIdx + 1]}`);
    return;
  }

  fail(`unknown command "${cmd}". Run with --help.`);
}

main(process.argv.slice(2));
