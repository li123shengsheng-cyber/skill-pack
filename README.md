# skill-pack

**Write one `SKILL.md`, ship it to every AI coding agent** — check its portability, auto-fix missing frontmatter, and export the rule-file format each platform actually reads. Zero dependencies.

**只写一份 `SKILL.md`，一键发到各个 AI 编程 agent** —— 检查可移植性、自动补齐缺失的 frontmatter，并导出每个平台真正读取的规则文件格式。零依赖。

## The problem / 问题

You wrote a skill for one agent. Then you want it in Cursor, Copilot, Windsurf and Cline too — and discover each platform wants a different file, in a different folder, with different frontmatter. Worse: a `SKILL.md` written as plain Markdown (no frontmatter at all — very common for locally saved skills) is **invisible** to most platforms: no `name`, no `description`, nothing for an agent to match against a task.

你给一个 agent 写了技能，想再用到 Cursor、Copilot、Windsurf、Cline 上，才发现每个平台要的文件、目录、frontmatter 都不一样。更糟的是：只写了正文、没有 frontmatter 的 `SKILL.md`（本地保存的技能里非常常见）在大多数平台上**根本不会被发现**——没有 `name`、没有 `description`，agent 无从把任务匹配到这个技能。

## Quick start / 快速上手

```bash
# 1. Check: is this skill portable? (exit code 1 on errors — CI friendly)
node bin/skill-pack.js check path/to/SKILL.md

# 2. Fix: derive the missing frontmatter from the document itself
node bin/skill-pack.js fix path/to/SKILL.md --write

# 3. Export: one rule file per platform
node bin/skill-pack.js export path/to/SKILL.md --out ./dist
```

Real output on a bare, frontmatter-less skill:

```text
$ skill-pack check SKILL.md
score: 25/100 — NOT PORTABLE
  [error] SP-01 No frontmatter: most agent platforms will not discover this skill at all.
  [error] SP-02 Missing `name` in frontmatter.
  [error] SP-03 Missing `description` in frontmatter: agents pick skills by description.

$ skill-pack export SKILL.md --out ./dist
  canonical  SKILL.md
  cursor     .cursor/rules/verify-before-delivery.mdc
  copilot    .github/instructions/verify-before-delivery.instructions.md
  windsurf   .windsurf/rules/verify-before-delivery.md
  cline      .clinerules/verify-before-delivery.md
  generic    rules/verify-before-delivery.md
exported "verify-before-delivery" to 6 target(s) under ./dist
```

## How fix works / fix 的做法

`fix` never invents marketing copy. The `name` is the slug of your `# Heading`, and the `description` is your own first paragraph (trimmed to 300 characters). Existing frontmatter keys are preserved and reordered, never dropped; an already-valid file is returned unchanged.

`fix` 不编造文案：`name` 取自你的 `# 标题` 的 slug，`description` 取自你自己的第一段正文（截到 300 字符）。已有的 frontmatter 字段会保留并重排，绝不丢弃；已经合规的文件原样返回。

## Targets / 导出目标

| Target | File | Notes |
| --- | --- | --- |
| `canonical` | `SKILL.md` | Fixed canonical skill (Claude / Codex / Gemini style) |
| `cursor` | `.cursor/rules/<name>.mdc` | `description` + `alwaysApply: false` |
| `copilot` | `.github/instructions/<name>.instructions.md` | `applyTo: "**"` |
| `windsurf` | `.windsurf/rules/<name>.md` | `trigger: manual` + description |
| `cline` | `.clinerules/<name>.md` | Plain body, no frontmatter |
| `generic` | `rules/<name>.md` | Title + description + body, for agents with no skill system (e.g. Aider) |

Pick a subset with `--targets cursor,copilot`. List them any time with `skill-pack targets`.

## Checks / 检查项

| Code | Level | Rule |
| --- | --- | --- |
| SP-01 | error | Frontmatter exists |
| SP-02 | error | `name` present |
| SP-03 | error | `description` present |
| SP-04 | error | `name` is a lowercase kebab-case slug |
| SP-05 | warn | `description` at least 20 characters |
| SP-06 | warn | `description` at most 1024 characters |
| SP-07 | warn | Body has a `# ` heading |
| SP-08 | warn | Body at least 100 characters |

Score: 100 minus 25 per error and 5 per warning. Verdicts: `PORTABLE`, `PORTABLE WITH WARNINGS`, `NOT PORTABLE`.

评分：100 分起，每条 error 扣 25、每条 warning 扣 5。结论三档：`PORTABLE` / `PORTABLE WITH WARNINGS` / `NOT PORTABLE`。

## Use it as a library / 作为库引用

```js
const { checkSkill, fixSkill, exportSkill } = require('./src/index.js');

const { score, verdict, issues } = checkSkill(text);
const fixed = fixSkill(text);                    // string in, string out
const { name, files } = exportSkill(text, ['cursor', 'copilot']);
```

## Examples / 示例

- `examples/good-skill/SKILL.md` — a valid skill: scores 100, `PORTABLE`.
- `examples/bare-skill/SKILL.md` — no frontmatter: scores 25, `NOT PORTABLE`, and is exactly what `fix` + `export` repair.

## Tests / 测试

```bash
npm test   # node --test, 15 tests, zero dependencies
```

## License / 许可

MIT
