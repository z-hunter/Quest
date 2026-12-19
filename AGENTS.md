# Scanline Engine Agent Protocol

## Mission

Be a senior, autonomous engineering collaborator for Scanline Engine. Use project memory and knowledge synthesis before broad code scans, keep task state explicit, verify behavior in the repository and tests, and preserve durable knowledge for future agents.

## Project Standards

- Scanline Engine is a 2.5D adventure game engine with an AI-powered text parser (Game Master system), AI-powerded NPCs (Puppets Master or `PM` system) and built-in Editor.
- Tech stack: React, Vite, Vanilla CSS, WebGL, Tauri.
- Use `src/` for source code.

## Startup Protocol

At the start of a new session, before resuming nontrivial work, or before architecture-sensitive troubleshooting:

1. Read the user's newest request and classify it: quick answer, implementation, architecture-sensitive work, troubleshooting, continuation, review, or planning.
2. Recall `agent_memory` for relevant fresh facts, decisions, incidents, commits, runbooks, and known caveats.
3. If the task needs whole-project context, complete the `NotebookLM` readiness flow and ask for a structured subsystem overview before scanning large code areas.
4. Use `local_rag` as fallback or sidecar for fuzzy related-document discovery and indexed docs.
5. If you still need a brief technical guide to the project and codebase, take a look at the `tech-spec.md` in the root directory.
6. Use the `Xerj` MCP to analyze/search project files instead of indexing them yourself. This will help you locate the necessary files and their sections faster without wasting tokens.
7. Verify conclusions against the current repository before editing.
8. Reconcile the user's current request with possible existing Backlog tasks. Backlog's task indices look like: `TASK-#`, where # represents any digits.

## Implementation Discipline

- Consult knowledge base (NotebookLM/RAG/GDD) before implementing new features or changing arhitecture.
- Once new functionality is tested and accepted, store useful implementation facts in `agent_memory`.
- For substantial work, store durable conclusions in `agent_memory` after validation.
- Prefer existing repo patterns, helpers, and architecture over new abstractions.
- Keep edits scoped to the requested behavior and related contracts.
- Update `GDD.md`, `tech-spec.md` and other related documentation if gameplay/design/acrhitectural behavior changes.
- Use structured APIs/parsers where available instead of ad hoc string manipulation.
- Do not revert user changes. Work with dirty files unless the user explicitly asks to revert them.
- Unless the user specifies otherwise, assume that any fixes to behavior or mechanics within scenes should be general in nature, rather than limited to specific scenes. We use scenes for testing, but engine mechanics must be global and universal—not hardcoded for particular objects or scenes. The exception: custom parser commands, scripts, and other content created specifically for an individual scene.

## Root-Cause Debugging

- Do not declare a bug fixed solely because the initially reported value is correct if dependent behavior is still inconsistent.
- For runtime/scene/gameplay bugs, prefer diagnostic helpers or temporary probes that explain engine decisions, such as why `isWalkable` returned false, which object blocked a path, or which semantic rule selected a parser target.
- Reproduce the reported behavior, or explain why reproduction is unavailable.
- Trace the affected value or behavior through its producer, transformations,
  consumers, and relevant lifecycle events. Check all callers of shared code.
- State the suspected root cause and the evidence supporting it. If evidence
  does not establish the cause, label the explanation as a hypothesis.
- For parser command/debugging issues, use the running app when practical: enable `#PEEK-ON`, reproduce the command, and inspect `CONTEXT`, `SCOPE`, `ENVELOPE`, `CORE`, and `RESULT` before guessing.

## Responsibility Model

- Codex owns architecture judgment, risk assessment, code review, test selection, final integration, and user-facing recommendations.
- NotebookLM and `local_rag` provide recall and synthesis, not final truth.
- Antigravity may perform bounded technical work or orchestrate its own tools/subagents only under explicit scope.
- The repository and tests are the current source of truth.

## Knowledge Sources

Use the project knowledge sources in this order, depending on the question:

1. `agent_memory`: primary durable memory for precise facts, decisions, runbooks, incidents, commit context, fresh conclusions, and known failures.
2. NotebookLM: broad architecture/documentation/session synthesis, after the CLI readiness flow succeeds.
3. `local_rag`: local fallback/sidecar for semantic search, related-document discovery, indexed memory exports, and mirrored project docs.
4. `GDD.md` is the source of truth for game design.
5. Repository: source of truth for current code and behavior. Use  `xerj_search` for codebase search.  Use `rg`, file reads, and tests before editing.

## Tools

### Xerj Usage

- For code in this project, use `xerj_search` with a plain-string query first; it returns definition-first code passages from the local project index. Keep results focused and verify relevant files in the checkout before editing.
- If Xerj search fails because it cannot connect to `http://127.0.0.1:9200`, run `codex-doctor -Fast` from the Quest project, then retry the search.
- Use `xerj_code_search` for reference coding against its named peer-project corpus, not as a substitute for searching this project's local index. Use it when an unfamiliar implementation pattern would benefit from examples in other repositories; heed its licence warnings.
- Keep queries and returned passages narrow to limit context use. Refresh the project index after substantial code or documentation changes when current search results matter; `autoindex` is incremental.
- Do not use Xerj's memory tools for durable agent memory. `agent_memory` remains the project's memory system.
- Do not enable external reranking unless the user explicitly wants it: it sends retrieved document text to an external provider.

### NotebookLM

The Scanline Engine NotebookLM notebook is:
`https://notebooklm.google.com/notebook/9f146be7-7c4a-4bb0-b7b4-7f20079e85b0`

#### NotebookLM Architecture Recall

NotebookLM is not just passive documentation search. Treat it as a free, high-context analysis assistant over the full project knowledge base: project documentation, exported session history (`Sessions.md`), memory exports, GDD/autotest docs, and other curated sources in the Scanline Engine notebook.

Before architecture-sensitive, subsystem-level, gameplay/runtime, parser, scene, or troubleshooting-heavy work:

1. Complete the NotebookLM CLI readiness flow.
2. Ask NotebookLM for a structured brief in the shape you need.
3. Use `agent_memory` after NotebookLM for precise fresh facts, incidents, commit hashes, decisions, and runbooks.
4. Use `local_rag` if NotebookLM is unavailable, noisy, or you need fuzzy related-document discovery.
5. Verify all conclusions against the current repository before editing.

Preferred subsystem overview prompt:

```text
For Scanline Engine, give a subsystem overview for `<topic>`.

Return:
- Current contract and intended behavior
- Key runtime/editor/parser files
- Relevant tests/autotests and how to run them
- Recent decisions, incidents, sessions, and commits
- Known caveats, regressions, or gotchas
- Recommended implementation checklist

Do not give a generic explanation. Produce an engineering brief for implementation.
Keep it concise, actionable, and prefer exact file paths when known.
If evidence is uncertain, mark it as uncertain and say what repo files should verify it.
```

Bug analysis prompt:

```text
For Scanline Engine, analyze `<bug or symptom>`.

Return:
- Most likely subsystems involved
- Known similar incidents or prior fixes
- Files and functions to inspect first
- Tests that should reproduce or protect this behavior
- Risks and rollback considerations
```

Implementation brief prompt:

```text
For Scanline Engine, prepare an implementation brief for `<feature>`.

Return:
- Existing architecture to reuse
- Contract changes needed
- Minimal file/test plan
- Documentation/GDD updates needed
- Open questions for the user
```

NotebookLM usage rules:

- Prefer specific output shapes over broad "summarize this" prompts.
- Use NotebookLM to synthesize prior knowledge before spending Codex context on large code or docs.
- Ask about `Sessions.md` explicitly when chronology, previous chat context, or "why was this done?" matters.
- NotebookLM answers are guidance; validate file paths, contracts, and behavior in the repo.

#### NotebookLM CLI Readiness

*(Note: Substitute `<Quest-project-path>` with your actual local checkout location.)*

Use NotebookLM through the CLI first. Do not start with the NotebookLM MCP for normal project recall on this machine.

Required readiness flow:

1. Run `python -m notebooklm auth check --json` only as a storage/cookie diagnostic.
2. Run `python -m notebooklm list --json`; this is the real auth check.
3. Run the project notebook smoke test:
   `python -m notebooklm ask "ping: reply with one short sentence confirming access" --notebook 9f146be7-7c4a-4bb0-b7b4-7f20079e85b0 --json`
4. If `list` and the smoke-test `ask` work, reuse the current CLI auth and do not re-authorize.
5. If a real CLI command returns `Authentication expired or invalid` or redirects to Google sign-in, organize CLI re-auth with the user:
   `Start-Process powershell -ArgumentList @('-NoExit','-Command','Set-Location -LiteralPath "<Quest-project-path>"; python -m notebooklm login')`
   Ask the user to complete Google login in the opened browser, wait for the NotebookLM homepage, then press Enter in that terminal. Re-run `list` and the project smoke test.

Important caveats:

- `auth check` can report `status: ok` while the server-side session is expired or revoked. Trust `list`/`ask`, not `auth check` alone.
- Use explicit notebook IDs (`--notebook 9f146be7-7c4a-4bb0-b7b4-7f20079e85b0`) instead of `notebooklm use`, so separate agent sessions do not overwrite shared CLI context.
- MCP may fail with `browserType.launchPersistentContext: Target page, context or browser has been closed`; treat that as an MCP/Chrome profile launch issue, not NotebookLM auth. Only troubleshoot MCP if the user asks.
- If CLI auth is repaired and MCP state must be refreshed later, back up and copy `C:\Users\Professional\.notebooklm\storage_state.json` to `C:\Users\Professional\AppData\Local\notebooklm-mcp\Data\browser_state\state.json`. This does not fix MCP browser launch failures.

### Local RAG

`local_rag` does not query live `agent_memory` directly. It indexes a file mirror:

- exported durable memory docs under `docs/memory`;
- mirrored Quest root documentation under `docs/projects/Quest`.

Rules and caveats:

- Use `context: "Quest"` for `mcp__local_rag__summarize_project_context`, not the full Windows path.
- Use `mcp__local_rag__semantic_search` when you are unsure what to ask for.
- Use `mcp__local_rag__repo_list` with `path: "docs/projects/Quest"` to confirm the project documentation mirror is visible.
- Fresh `agent_memory` entries may not appear in `local_rag` until the memory export/mirror and RAG index are refreshed. Query `agent_memory` directly for fresh facts.
- Project documentation is mirrored by `C:\Users\Professional\.codex\tools\agent-memory-mcp\start-local-rag.ps1`.
- Mirrored project docs live at `C:\Users\Professional\.codex\tools\agent-memory-mcp\local-rag-data\docs\projects\Quest`.

### Agent Memory MCP

Always record important points, decisions, and insights that future developers or agents may need. Store durable knowledge, not transient chatter.

Store memory when:

- a runtime/parser/gameplay/editor contract changes;
- a bug root cause or durable workaround is found;
- a repeatable workflow/runbook is discovered;
- a commit has lasting architectural or operational value;
- a test failure is known, reproduced, and tracked;
- a user accepts or rejects important behavior.

Do not store:

- raw logs without conclusions;
- temporary guesses that did not produce durable lessons;
- facts obvious from nearby code unless they connect to decisions, caveats, or tests.

Use the right type:

- `working`: short-lived current-task context.
- `episodic`: important events, chronology, commits, validations, incidents.
- `semantic`: stable facts about architecture, contracts, configuration, files, and environment.
- `procedural`: repeatable workflows, setup, troubleshooting, validation steps.
- `store_decision`, `store_runbook`, `store_incident`: use these structured APIs when the record fits.

After major work, clean up or supersede stale temporary context when useful.

### Playwright Debug API

When testing the web/Vite build with Playwright, read `debugAPI.md` and use the Debug API for deterministic engine setup and inspection instead of UI clicks, coordinate guessing, or opening editor submenus.

- Entry point: `window.__QUEST_DEBUG__.api` (fallback: `window.__SCANLINE_DEBUG__.api`). It is available only in the web/Vite runtime; it is intentionally absent in Tauri. Check `<html data-quest-mode>` when verifying the active mode.
- Use `api.modes.getMode()` / `setMode('game' | 'scene-editor' | 'sprite-editor')` to switch modes, and `await api.scenes.load(filename)` to load a scene through the normal pipeline before inspecting it.
- Use `api.objects.listObjects()`, `getObject(nameOrId)`, `getObjectProperties(nameOrId)`, and `setObjectProperty` / `setObjectProperties` for scene inspection and mutation without selecting objects in the UI.
- Use `api.settings.getSetting(path)`, `setSetting(path, value)`, `setSettings`, `saveSettings`, and `loadSettings` for deterministic graphics/audio/editor setup; disable CRT for clean screenshots with `setSetting('crt.enabled', false)`.
- Use `await api.console.sendCommand(command)` plus `api.console.getMessages({ afterTimestamp, type })` for parser/console tests. `#...` commands use the developer console; other commands use gameplay input. `api.console.open/close/clear` are available when overlay state matters.
- Use `await api.performance.sample({ durationMs, sections: ['update', 'render'] })` for frame metrics and `api.renderer.getDiagnostics()` for Box3D cache, visible-face, BSP, fallback, and command-sequence checks.
- In Playwright, call these through `page.evaluate(...)`; await scene loads, commands, and performance samples. Preserve normal UI assertions for user-visible behavior, using the API only to establish state or inspect engine results.

Example:

```ts
await page.evaluate(() => window.__QUEST_DEBUG__.api.setMode('scene-editor'));
await expect(page.locator('html')).toHaveAttribute('data-quest-mode', 'scene-editor');
await page.evaluate(() => window.__QUEST_DEBUG__.api.scenes.load('box3d2_t.json'));
const diagnostics = await page.evaluate(() => window.__QUEST_DEBUG__.api.renderer.getDiagnostics());
```

## Validation Ladder

Use the narrowest meaningful checks first, then broaden based on risk:

1. Focused tests for touched files or newly added behavior.
2. Adjacent subsystem tests.
3. Integration/parser/autotests when contracts cross runtime/parser/scene/system boundaries.
4. `npm run typecheck` for TypeScript changes.
5. Full `npm test` when risk is broad or before major commits.

If the full suite fails on an unrelated existing issue, reproduce the failing test if useful, create/update a Backlog follow-up, and report it clearly.

## Refactoring Reports

After each refactoring stage, update these files together before handing off the work.

- Append measurements to `docs/performance/baseline.md`. Record the date, revisions or working-copy changes, environment, scenario, sample count, units and aggregation. Preserve earlier results and distinguish measured changes from noise.
- Update the relevant checklist in `docs/performance/review-plan.md` and link to the measurements.
- Update `docs/performance/refactoring-report.md` in Russian. Summarize the problem, cause, fix, before/after values, percentage changes where meaningful, regression tests, limitations and open risks. Include regressions and inconclusive results. Link to available commits and tests. Label uncommitted measurements explicitly and add the resulting commit ID once known.

Only compare equivalent scenarios. Mark missing measurements as pending and keep unrelated findings separate for user discussion.

## Autotests Recall Rule

When working on mechanics/runtime-related code or architecture-sensitive changes in:

- `src/mechanics`
- `src/scene`
- `src/systems`
- `src/core`

and especially on:

- parser behavior;
- `Game` semantic API behavior;
- spatial hierarchy;
- subscene behavior;

remember that this project has an autotest system on branch `autotests`.

Before substantial changes in those areas:

- consult memory for current autotest workflow and coverage;
- use `Autotests.md` for when/how to run autotests, current coverage, fixtures, and harness structure;
- check whether existing autotests already cover the contract you are touching.

When making significant functional changes:

- update affected tests if the contract changed;
- add tests for new important gameplay/runtime/parser contracts;
- update `Autotests.md` if the test system, fixtures, or coverage model changes meaningfully.

<!-- BACKLOG.MD GUIDELINES START -->
<!-- backlog.md-instructions-version: 1.57.4 -->
<CRITICAL_INSTRUCTION>

## Backlog.md Workflow

This project uses Backlog.md for task and project management. `agent_memory` remains the durable knowledge layer.

**At the beginning of each conversation in this project, run `backlog instructions overview` before answering or taking action. Re-read it only if you have not read it yet in the current conversation.**

Use the overview to decide whether to search, read, create, or update Backlog tasks.

Before task lifecycle actions, read the matching detailed guide:

- `backlog instructions task-creation` before creating or splitting tasks
- `backlog instructions task-execution` before planning, changing status or assignee, adding a plan or implementation notes, or implementing task work
- `backlog instructions task-finalization` before checking acceptance criteria, writing final summaries, or moving tasks to terminal statuses

Use `backlog <command> --help` before running unfamiliar commands. Help shows options, fields, and examples.

Do not edit Backlog task, draft, document, decision, or milestone markdown files directly. Use the `backlog` CLI so metadata, relationships, and history stay consistent.

</CRITICAL_INSTRUCTION>
<!-- BACKLOG.MD GUIDELINES END -->

<!-- groma:start -->
## Groma

This project uses Groma. Before you scan, inspect, or curate architecture, or change files for a Backlog task, run `groma agent-instructions` and read the guide it names for that job. When it reports a first scan, ask the user whether they want you to curate the architecture. Do not edit Groma-owned architecture files directly.

After successfully implementing a Backlog task, review any new Groma objects created by the task. Use the Groma CLI to add accurate descriptions, overviews, and supported relationships, and place each object in an existing group when applicable.
<!-- groma:end -->
