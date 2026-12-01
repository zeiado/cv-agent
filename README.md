# cv-agent

[![CI](https://github.com/zeiado/cv-agent/actions/workflows/ci.yml/badge.svg)](https://github.com/zeiado/cv-agent/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/cv-agent-mcp.svg)](https://www.npmjs.com/package/cv-agent-mcp)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Your AI already knows your career. cv-agent turns that into a CV, reviews it, and tailors it to each job, without
inventing a single fact.**

cv-agent is an open-source MCP server and CLI that runs *inside* the AI agent you already use (Claude Desktop, Claude
Code, Cursor, or any MCP client). Your agent does the writing. cv-agent stores your profile, checks the CV, blocks
made-up claims and renders an ATS-friendly PDF. You don't need an API key or an account, and your data stays on your
machine.

![cv-agent demo: import, review, job match, catching invented claims, PDF](docs/demo.gif)

*Real CLI output. In step 4 an AI "tailored" the CV by inventing a 70% improvement and Kubernetes experience.
cv-agent rejects all of it. In normal use your agent calls these as MCP tools, so you never type the commands.*

## Why another CV tool?

|                                          | cv-agent | Typical AI resume builders |
| ---------------------------------------- | :------: | :------------------------: |
| Starts from your existing CV *or* what your AI already knows | ✅ | Blank form or CV upload |
| Runs in your existing agent, no API key  | ✅       | Their app, your API key or a subscription |
| **Blocks invented numbers, employers, skills** | ✅ | ❌ (happily writes "improved X by 40%") |
| Open data format (JSON Resume)           | ✅       | Often proprietary          |
| ATS-safe PDF with clean text order       | ✅       | Varies                     |

If you want a visual drag-and-drop editor, use [Reactive Resume](https://github.com/AmruthPillai/Reactive-Resume).
It's excellent, and cv-agent's `profile.json` is JSON Resume, so you can import it there.

## How it works

1. **Start from what you have.** Either:
   - **Your existing CV(s):** PDF or Word, and several old versions are fine. Your agent converts them into one profile.
     cv-agent checks the result against the original files, so even this step can't add a number, skill or employer
     that isn't in your CV.
   - **What your AI already knows about you:** run `cv-agent prompt` and paste it into the AI you talk to most. It
     writes your profile using only facts it actually knows, and marks anything it guessed.
2. **Confirm.** cv-agent saves your *master profile* and lists anything uncertain for you to check.
3. **Review.** Deterministic checks (weak verbs, missing metrics, dates, length, ATS formatting) plus a rubric your
   agent uses for a real critique.
4. **Fill real gaps.** Give it the jobs you're applying to. It ranks the skills they want that your profile doesn't
   show, by how many applications each affects. Then your agent interviews you about them, one question at a time
   and without leading questions, to surface experience you forgot to list. Only what you confirm is added, with your
   confirmation logged next to it.
5. **Tailor.** Your agent selects, reorders and rephrases for each job. `tailor_cv` then checks every bullet against
   your master profile and **rejects any number, technology, employer, title, date or skill that isn't in it**.
6. **Render** to PDF and Markdown.

## Install

**Claude Desktop: one click, nothing else to install.** Download the bundle for your computer and double-click it:

| Windows | Mac (Apple Silicon) | Mac (Intel) |
| --- | --- | --- |
| [cv-agent-windows-x64.mcpb](https://github.com/zeiado/cv-agent/releases/latest/download/cv-agent-windows-x64.mcpb) | [cv-agent-macos-arm64.mcpb](https://github.com/zeiado/cv-agent/releases/latest/download/cv-agent-macos-arm64.mcpb) | [cv-agent-macos-x64.mcpb](https://github.com/zeiado/cv-agent/releases/latest/download/cv-agent-macos-x64.mcpb) |

**Claude Code plugin** (MCP server and workflow skill in one step; requires Node 22+). In Claude Code:

```
/plugin install cv-agent --marketplace zeiado/cv-agent
```

On older Claude Code versions: `/plugin marketplace add zeiado/cv-agent`, then `/plugin install cv-agent@zeiado`.
Or add just the MCP server: `claude mcp add cv-agent -- npx -y cv-agent-mcp serve`.

cv-agent is also listed in the [official MCP Registry](https://registry.modelcontextprotocol.io) as
`io.github.zeiado/cv-agent`.

**Cursor / other MCP clients:** add to your MCP config:

```json
{ "mcpServers": { "cv-agent": { "command": "npx", "args": ["-y", "cv-agent-mcp", "serve"] } } }
```

Not using the plugin? Copy `skills/cv-agent` into `~/.claude/skills/` so Claude follows the full workflow.

Then just ask: *"Build my CV with cv-agent"* or *"Tailor my CV to this job: …"*

<details>
<summary>From source</summary>

```bash
git clone https://github.com/zeiado/cv-agent && cd cv-agent
npm install && npm run build
claude mcp add cv-agent -- node "$(pwd)/dist/cli.js" serve
```

</details>

## CLI

```bash
npm i -g cv-agent-mcp               # installs the `cv-agent` command
cv-agent prompt                     # the context-import prompt
cv-agent prompt --from-cv old.pdf   # conversion prompt + your CV text, paste into any chatbot
cv-agent import answer.json --source old.pdf   # import, checked against your original CV
cv-agent import answer.txt          # or: pbpaste | cv-agent import -
cv-agent lint                       # review the master profile
cv-agent match job.txt              # keyword match vs a job description
cv-agent gaps job1.txt job2.txt     # skills your target jobs want that your profile doesn't show
cv-agent verify tailored.json       # check a tailored CV for invented facts
cv-agent render -o cv.pdf --md      # PDF (+ Markdown); --letter for US Letter
```

Try it on the bundled examples: `cv-agent verify examples/tailored-overclaimed.json --dir /tmp/demo` after
`cv-agent import examples/profile.json --dir /tmp/demo`.

Data lives in `~/.cv-agent` (override with `--dir` or `CV_AGENT_HOME`).

## MCP tools

| Tool | What it does |
| --- | --- |
| `read_cv_files` | Read your existing CV(s): PDF, DOCX, TXT, MD |
| `get_context_prompt` | The prompt for exporting your profile from another AI |
| `import_profile` | Save the master profile, checked against your original CV files when given |
| `get_profile` / `update_profile` | Read / edit the master profile |
| `review_cv` | Deterministic checks and a review rubric |
| `analyze_job` | Keywords, gaps and match score for a job description |
| `plan_gap_interview` | Gaps across one or more jobs, ranked by leverage, plus the interview guide |
| `add_confirmed_fact` | Add one fact the user confirmed, with the confirmation logged |
| `tailor_cv` | Save a tailored CV, but only if it invents nothing |
| `render_cv` | PDF and Markdown output |
| `list_tailored` | Saved tailored CVs |

## How the "no invention" check works

For each tailored entry and bullet:

- Employers, projects, institutions, titles and dates must match the master profile.
- Every **number** (`40%`, `$2M`, `3x`, `10k`) must appear somewhere in the master profile.
- Every **technology or proper noun** (`Kubernetes`, `Node.js`, `Google`) must appear somewhere in it.
- Every **skill** must be evidenced in it.
- Bullets that can't be traced to any source get a warning for you to confirm.

It's deliberately strict. If the AI found something true that isn't in your profile yet, add it to the profile
first, then tailor.

## Contributing

New Typst templates are the easiest way to help. See `templates/classic.typ`. They must stay single-column and
ATS-safe. Run tests with `npm test`.

## License

MIT
