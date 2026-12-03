# Repository Agent Guidance

Package manager and runtime of choice: `bun` (type check with `bun check`)
Working directory: `./`

- This file is NEVER to be edited by AI agents unless specifically prompted by the user to do so, and ALWAYS to be committed.
- Often reach for `firecrawl` cli and its skills to look up docs, techniques, guidance etc. Feel free to acquire escalated permissions to use it if unavailable in the sandbox.
- Convex is a beast best tamed. often refer to the `convex` family of skills to verify the changes you make to the codebase, especially convex code.

## Code Architecture Best Practices

- channel the senior engineer in you and adopt a `yagni` approach to writing code. avoid overengineering changes.
- don't be scared to propose bold ideas if they can meaningfully benefit our work.
- when working with **typescript** projects:
  - `any` is the enemy. inferred types are our friend. our system should adapt to changes instead of requiring changes everywhere.
  - if your TS code looks like a python dev wrote it, it is bad TS code.
  
## Testing

Before adding any test, must be able to answer:
- Which accepted requirement is this test verifying
- If removed, can existing tests no longer detect this regression
- Is it more complex than the implementation itself

If test code is longer or more convoluted than the implementation code, default to considering it over-engineering; delete the test or shrink the implementation.

Avoid writing unit tests. They're useless when working with agents in typescript projects.

## Git Discipline

- The open PR's title/body shall be updated as per the commits it carries.
- Commit the changes whenever a slice of work or a phase of plan is implemented AND reviewed by the user.
- If the user prompts to move on to the next phase/feature, that signals the completion of the previous phase/feature. Ensure committing the changes from the previous request before proceeding to work on the new request.
- If the user is reviewing the changes, asking you questions, voicing their concerns etc. - that means the feature/phase of work is in progress still.
- Be proactive in committing changes. Avoid large commits with massive changes and opt for smaller commits with unit task changes.

**Note: `./docs/` contains tracked project documentation, not agent working memory. Start with `./docs/README.md`: implementation-specific material belongs in `./docs/codebase/`, while stable business terms, lifecycle semantics, formulas, and metrics belong in `./docs/glossary/`. If business logic changes, update the canonical glossary definition first and then its codebase consumers. Be strict with CRUD in docs because they are lifecycle sources of truth.**

## Plane Project Management

**Use the `plane` MCP. The workspace is `O1 Labs` (slug: `o1-labs`) and the project is `Berthwise` (identifier: `BERTH`).**

Before working on a request:
- Check Plane for `In Progress` work items.
- If a work item is in progress **and** matches the scope of changes being implemented:
  - Add a `heading 3` with the title being the thing being worked on by the user.
  - Add brief description on the changes being done (based on the prompts given by the user) with TIMESTAMP.
- If there are no realted work items, proactively create new ones. You should be working towards an item at all times, even when discussing changes with the user, you should have a work item in Plane to report eventual changes to.

When does a work item stay in Todo? Until you start writing code towards it. Only before the changes are actually being made in the code, should you move a work item in `Todo` to `In Progress`.

After the requested changes by the user are implemented:
- Log a brief update in the subsequent `In Progress` task of the changes implemented with TIMESTAMP.
- Be proactive in updating work items' titles and bodies with respect to the latest context of the work related to them, unless the work item is `Done`.

If the user hints that the task is done, or a related PR is merged into the parent branch (often `staging`), proactively:
- Log the final change/s, with TIMESTAMP, including the latest git commit hash.
- Prefix the title of the work items related to the merged PR with `PR #n`, where `n` is the merged PR's number from github.
- Move the task from `In Progress` to `Done` column.

Prefer keeping work items small and focused. Assume full liberty to create work items as you go around making changes to the code.
Be brief about the updates you write in work items. They're meant to be read and inspected by the non-technical stakeholders as well.

When working on a longer spec/PRD:
 - check and create a page in the project to store the spec/PRD.
 - create granular work items for each phase/slice in the spec/PRD.
 - link the work items to the respective Plane project page.

Always link work items to a PR before moving it/them to `Done`.
Always inform the user about the interactions made with Plane (if any) in the responses.

### Plane Comment Formatting

When writing Plane comments through MCP, use HTML rather than Markdown.

- Wrap list-item content in paragraph blocks: `<li><p>...</p></li>`.
- Use `<ul>` or `<ol>` with contiguous `<li>` elements.
- Do not use bare `<li>text</li>` or blank lines between list items; Plane may render them as extra empty bullets.
- Use `<h3>` for update headings, `<p>` for prose, and `<code>` for paths or commands.

<!-- rtk-instructions -->
# RTK (Rust Token Killer) - Token-Optimized Commands

When running shell commands, **always prefix with `rtk`**. This reduces context usage by 60-90% with zero behavior change. If rtk has no filter for a command, it passes through unchanged — so it is always safe to use.

**Beware of chaining multiple commands with `rtk` - it can sometimes miss the rust cache and spill over the bundle of commands in parallel onto the shell which has notoriously been crashing this machine.**

## Key Commands
```bash
# Git (59-80% savings)
rtk git status          rtk git diff            rtk git log

# Files & Search (60-75% savings)
rtk ls <path>           rtk read <file>         rtk grep <pattern>
rtk find <pattern>      rtk diff <file>

# Test (90-99% savings) — shows failures only
rtk pytest tests/       rtk cargo test          rtk test <cmd>

# Build & Lint (80-90% savings) — shows errors only
rtk tsc                 rtk lint                rtk cargo build
rtk prettier --check    rtk mypy                rtk ruff check

# Analysis (70-90% savings)
rtk err <cmd>           rtk log <file>          rtk json <file>
rtk summary <cmd>       rtk deps                rtk env

# GitHub (26-87% savings)
rtk gh pr view <n>      rtk gh run list         rtk gh issue list

# Infrastructure (85% savings)
rtk docker ps           rtk kubectl get         rtk docker logs <c>

# Package managers (70-90% savings)
rtk pip list            rtk bun install         rtk bun run <script>
```

## Rules
- In command chains, prefix each segment: `rtk git add . && rtk git commit -m "msg"`
- For debugging, use raw command without rtk prefix
- `rtk proxy <cmd>` runs command without filtering but tracks usage
<!-- /rtk-instructions -->

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
