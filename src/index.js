'use strict';

// skill-pack: check, fix and export one canonical SKILL.md to the rule
// formats other AI coding agents actually read. Zero dependencies.

const NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'my-skill';
}

// Parse the small YAML subset used by SKILL.md frontmatter:
// top-level `key: value` lines, values optionally quoted. Anything else is
// kept verbatim in `extra` so a fix round-trips it instead of dropping it.
function parseSkill(text) {
  const src = String(text).replace(/\r\n/g, '\n');
  const result = { frontmatter: null, extra: [], body: src };
  if (!src.startsWith('---\n')) return result;
  const end = src.indexOf('\n---', 3);
  if (end === -1) return result;
  const raw = src.slice(4, end);
  const fm = {};
  for (const line of raw.split('\n')) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (m) {
      let v = m[2].trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      fm[m[1]] = v;
    } else if (line.trim()) {
      result.extra.push(line);
    }
  }
  result.frontmatter = fm;
  result.body = src.slice(end + 4).replace(/^\n+/, '');
  return result;
}

function firstHeading(body) {
  const m = String(body).match(/^#\s+(.+)$/m);
  return m ? m[1].trim() : '';
}

function firstParagraph(body) {
  for (const block of String(body).split(/\n\s*\n/)) {
    const t = block.replace(/^#+\s+.*$/gm, '').replace(/\s+/g, ' ').trim();
    if (t && !t.startsWith('---')) return t;
  }
  return '';
}

function yamlQuote(value) {
  const v = String(value);
  return /[:#\[\]{}"'\\]/.test(v) || v !== v.trim() ? JSON.stringify(v) : v;
}

function renderFrontmatter(fm, extra) {
  const lines = ['---'];
  for (const [k, v] of Object.entries(fm)) lines.push(`${k}: ${yamlQuote(v)}`);
  for (const line of extra || []) lines.push(line);
  lines.push('---', '');
  return lines.join('\n');
}

// Build a valid frontmatter block for a bare SKILL.md, deriving name and
// description from the document itself instead of inventing new text.
function buildFrontmatter(body, fallbackName) {
  const title = firstHeading(body);
  const name = slugify(title || fallbackName || 'my-skill');
  let description = firstParagraph(body);
  if (!description || slugify(description) === name) {
    description = title ? `${title}.` : 'An AI agent skill.';
  }
  if (description.length > 300) description = description.slice(0, 297).trimEnd() + '...';
  return { name, description };
}

function fixSkill(text, fallbackName) {
  const parsed = parseSkill(text);
  if (!parsed.frontmatter) {
    const fm = buildFrontmatter(parsed.body, fallbackName);
    return renderFrontmatter(fm) + parsed.body.replace(/^\n+/, '');
  }
  const fm = { ...parsed.frontmatter };
  let changed = false;
  if (!fm.name) { fm.name = buildFrontmatter(parsed.body, fallbackName).name; changed = true; }
  if (!fm.description) { fm.description = buildFrontmatter(parsed.body, fallbackName).description; changed = true; }
  if (!changed) return String(text);
  // name/description first, the author's other keys keep their order after.
  const ordered = { name: fm.name, description: fm.description };
  for (const [k, v] of Object.entries(fm)) if (!(k in ordered)) ordered[k] = v;
  return renderFrontmatter(ordered, parsed.extra) + parsed.body;
}

function checkSkill(text) {
  const parsed = parseSkill(text);
  const issues = [];
  const add = (level, code, message) => issues.push({ level, code, message });
  if (!parsed.frontmatter) {
    add('error', 'SP-01', 'No frontmatter: most agent platforms will not discover this skill at all.');
    add('error', 'SP-02', 'Missing `name` in frontmatter.');
    add('error', 'SP-03', 'Missing `description` in frontmatter: agents pick skills by description.');
  } else {
    const fm = parsed.frontmatter;
    if (!fm.name) add('error', 'SP-02', 'Missing `name` in frontmatter.');
    else if (!NAME_RE.test(fm.name)) add('error', 'SP-04', `\`name\` "${fm.name}" is not a lowercase kebab-case slug.`);
    if (!fm.description) add('error', 'SP-03', 'Missing `description` in frontmatter: agents pick skills by description.');
    else if (fm.description.length < 20) add('warn', 'SP-05', 'Description is under 20 characters: too thin for an agent to match this skill to a task.');
    else if (fm.description.length > 1024) add('warn', 'SP-06', 'Description is over 1024 characters: some platforms truncate or reject it.');
  }
  if (!firstHeading(parsed.body)) add('warn', 'SP-07', 'Body has no `# ` heading: exports to rule files read better with one.');
  if (parsed.body.trim().length < 100) add('warn', 'SP-08', 'Body is under 100 characters: there is almost nothing for an agent to follow.');
  const errors = issues.filter(i => i.level === 'error').length;
  const warns = issues.filter(i => i.level === 'warn').length;
  const score = Math.max(0, 100 - errors * 25 - warns * 5);
  const verdict = errors ? 'NOT PORTABLE' : warns ? 'PORTABLE WITH WARNINGS' : 'PORTABLE';
  return { score, verdict, issues, name: parsed.frontmatter && parsed.frontmatter.name, parsed };
}

const TARGETS = {
  canonical: {
    label: 'Canonical SKILL.md (Claude / Codex / Gemini style)',
    path: name => `SKILL.md`,
    render: (fm, body) => renderFrontmatter(fm) + body,
  },
  cursor: {
    label: 'Cursor (.cursor/rules/*.mdc)',
    path: name => `.cursor/rules/${name}.mdc`,
    render: (fm, body) => `---\ndescription: ${yamlQuote(fm.description)}\nalwaysApply: false\n---\n\n${body}`,
  },
  copilot: {
    label: 'GitHub Copilot (.github/instructions/*.instructions.md)',
    path: name => `.github/instructions/${name}.instructions.md`,
    render: (fm, body) => `---\napplyTo: "**"\n---\n\n${body}`,
  },
  windsurf: {
    label: 'Windsurf (.windsurf/rules/*.md)',
    path: name => `.windsurf/rules/${name}.md`,
    render: (fm, body) => `---\ntrigger: manual\ndescription: ${yamlQuote(fm.description)}\n---\n\n${body}`,
  },
  cline: {
    label: 'Cline (.clinerules/*.md)',
    path: name => `.clinerules/${name}.md`,
    render: (fm, body) => body,
  },
  generic: {
    label: 'Generic rules file (Aider and other agents without a skill system)',
    path: name => `rules/${name}.md`,
    render: (fm, body) => `# ${fm.name}\n\n> ${fm.description}\n\n${body.replace(/^#\s+.+\n+/, '')}`,
  },
};

function exportSkill(text, targets) {
  const fixed = fixSkill(text);
  const { frontmatter, body } = parseSkill(fixed);
  const names = targets && targets.length ? targets : Object.keys(TARGETS);
  const files = [];
  for (const t of names) {
    const target = TARGETS[t];
    if (!target) throw new Error(`Unknown target "${t}". Known: ${Object.keys(TARGETS).join(', ')}`);
    files.push({ target: t, label: target.label, path: target.path(frontmatter.name), content: target.render(frontmatter, body) });
  }
  return { name: frontmatter.name, files };
}

module.exports = { slugify, parseSkill, buildFrontmatter, fixSkill, checkSkill, exportSkill, TARGETS, NAME_RE };
