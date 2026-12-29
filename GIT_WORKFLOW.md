# BookFlow — Git & GitHub Workflow

This document defines how BookFlow changes are planned, developed, tested, reviewed, and merged.

**Repository:** `https://github.com/kikemal/bookflow`  
**Default branch:** `main`  
**Workflow:** lightweight feature branches + pull requests  
**Project style:** solo-friendly, portfolio-quality, test-first for critical business rules

---

## 1. Goals

Use Git to:

- Keep `main` in a working, deployable state.
- Make each feature or fix small enough to understand and review.
- Track why a change was made.
- Avoid losing working code.
- Run automated checks before merging.
- Show a clear, professional engineering history to future clients and reviewers.

Do not create unnecessary branches, release ceremonies, or complex GitFlow roles for a solo MVP.

## 2. Branch strategy

### Permanent branch

- `main` — stable branch only. It should always contain code that passes the project's required checks.

### Short-lived branches

Create one branch for one focused task:

| Prefix | Use | Example |
|---|---|---|
| `feat/` | New feature | `feat/customer-booking-form` |
| `fix/` | Bug fix | `fix/booking-time-validation` |
| `refactor/` | Internal restructuring without behavior change | `refactor/booking-service-layer` |
| `test/` | Tests only | `test/booking-conflict-cases` |
| `docs/` | Documentation | `docs/api-setup-guide` |
| `chore/` | Tooling, dependencies, configuration | `chore/configure-eslint` |

Branch names should be lowercase, short, and use hyphens.

### Branch lifetime

- Branch from the latest `main`.
- Keep branches focused and short-lived.
- Merge completed work back into `main`.
- Delete merged branches unless there is a clear reason to keep one.

## 3. Standard feature workflow

### Step 1 — Start from an updated main

```bash
git switch main
git pull origin main
```

### Step 2 — Create a branch

```bash
git switch -c feat/short-feature-name
```

Example:

```bash
git switch -c feat/business-service-management
```

### Step 3 — Work in small checkpoints

Before editing, understand the relevant code and requirements. Make a focused change rather than mixing unrelated features.

Check the working tree:

```bash
git status
git diff
```

Stage only the files related to the task:

```bash
git add path/to/file
```

Or stage all changes only after reviewing them:

```bash
git add .
git diff --cached
```

Never commit `.env` files, API keys, access tokens, service-role keys, database passwords, or private customer data.

### Step 4 — Run checks before committing

Use the scripts that actually exist in the repository. Typical checks may include:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

If a script is not configured, do not pretend it passed. Record that it is not configured yet.

For a backend or booking-rule change, run the relevant unit/integration tests. For tenant authorization, test access across at least two businesses. For cleaner assignment, test overlapping and concurrent approval attempts.

### Step 5 — Commit with a clear message

```bash
git commit -m "feat: add business service management"
```

Use Conventional Commit-style messages:

| Type | Meaning |
|---|---|
| `feat:` | Adds user-visible functionality |
| `fix:` | Fixes incorrect behavior |
| `refactor:` | Restructures code without intended behavior change |
| `test:` | Adds or updates tests |
| `docs:` | Documentation only |
| `chore:` | Tooling, dependencies, maintenance |
| `ci:` | CI workflow changes |
| `perf:` | Performance improvement |
| `style:` | Formatting only; no logic change |

Good examples:

```text
feat: create pending customer bookings
fix: prevent overlapping cleaner assignments
test: cover booking cancellation transitions
docs: document local development setup
ci: add pull request quality checks
```

Avoid vague messages such as `update`, `changes`, `final`, `fix bug`, or `new work`.

### Step 6 — Push the branch

```bash
git push -u origin feat/short-feature-name
```

### Step 7 — Open a pull request

Open a PR from your feature branch into `main`.

A useful PR description includes:

```markdown
## What changed?
- 

## Why?
- 

## How was it tested?
- [ ] Lint
- [ ] Type check
- [ ] Tests
- [ ] Build
- [ ] Manual check (if applicable)

## Risks / follow-up
-
```

For a solo project, you can review your own PR. Read the diff as if another developer wrote it. Check for secrets, accidental unrelated changes, broken flows, and missing tests.

### Step 8 — Merge and clean up

Merge only after the required checks pass and the diff has been reviewed.

Then:

```bash
git switch main
git pull origin main
git branch -d feat/short-feature-name
```

If GitHub already deleted the remote branch after merge, no remote deletion command is needed.

---

## 4. Pull request rules

Every PR should:

- Have one clear purpose.
- Be small enough to review.
- Explain the user or technical problem.
- Include tests for changed business logic.
- Update documentation when API contracts, setup, environment variables, or workflows change.
- Avoid unrelated formatting or refactoring.
- Pass CI before merge.

Do not merge a PR with failing required checks unless you understand the failure and explicitly document an approved exception. Never hide a failing check by deleting or weakening the test without understanding why it failed.

## 5. BookFlow-specific safety checks

These rules matter because BookFlow handles multiple businesses, customer details, bookings, staff assignments, and payment records.

### Tenant isolation

For every protected feature, verify that a user from Business A cannot read or modify Business B's records by changing a URL, ID, request body, or query parameter.

### Booking state transitions

Do not allow arbitrary status changes. Test valid and invalid transitions, including pending cancellation, owner approval/rejection, customer cancellation requests, and cleaner job progress.

### Scheduling conflicts

Availability checks in the UI are not enough. The API/database must prevent two overlapping active bookings for the same cleaner, including simultaneous approval requests.

### Price and duration snapshots

Editing a service must not silently change the price or duration on bookings already created.

### Offline payments

Revenue summaries must use recorded payment data, not the total value of all confirmed or completed bookings.

### Secrets and personal data

- Keep local secrets in ignored environment files.
- Commit `.env.example` with placeholder names and safe example values only.
- Never commit `.env`, private keys, service-role keys, access tokens, database credentials, or real customer records.
- If a secret is committed, revoke/rotate it immediately. Deleting it in a later commit does not make the exposed secret safe.

## 6. Issue workflow

For meaningful work, create a GitHub Issue before creating a branch.

Suggested issue format:

```markdown
## Problem
What is wrong or missing?

## Expected behavior
What should happen?

## Acceptance criteria
- [ ] 
- [ ] 
- [ ] 

## Notes
Dependencies, edge cases, or related issues.
```

Suggested labels:

- `feature`
- `bug`
- `documentation`
- `security`
- `database`
- `frontend`
- `backend`
- `good first task`
- `blocked`

Keep issues specific. For example, “Prevent overlapping cleaner assignments” is better than “Improve booking system.”

## 7. Release and versioning

Do not create a release for every small commit.

For portfolio milestones, use GitHub Releases and semantic version tags:

- `v0.1.0` — first working project foundation.
- `v0.2.0` — first complete customer booking flow.
- `v0.3.0` — owner approval and cleaner assignment.
- `v1.0.0` — MVP acceptance criteria complete and tested.

Use:
- MAJOR for incompatible public/API changes after a stable release.
- MINOR for backward-compatible features.
- PATCH for backward-compatible fixes.

These are suggested milestone labels, not promises about delivery dates.

## 8. Protect the main branch

When the repository is ready, configure GitHub branch protection or repository rules for `main`:

- Require pull requests before merging.
- Require the CI workflow to pass.
- Require the branch to be up to date before merging, if practical.
- Block force pushes.
- Block branch deletion.
- Do not require multiple reviewers for a solo project.

If GitHub plan or repository settings do not support a particular rule, keep the same discipline manually.

## 9. Recommended repository files

```text
bookflow/
├── .github/
│   ├── workflows/
│   │   └── ci.yml
│   ├── ISSUE_TEMPLATE/
│   │   └── feature-or-bug.md
│   └── pull_request_template.md
├── .gitignore
├── .env.example
├── README.md
├── PROJECT_CONTEXT.md
├── REQUIREMENTS.md
├── DATABASE_SCHEMA.md
├── API_SPECIFICATION.md
├── ARCHITECTURE.md
├── TASKS.md
├── AI_INSTRUCTIONS.md
└── GIT_WORKFLOW.md
```

This is a target documentation/configuration layout. Adjust it to the actual application structure as it is created.

## 10. Working with Cursor

Give Cursor one issue/task at a time.

Before it edits code, ask it to:

1. Inspect the current branch and working tree.
2. Read the relevant requirements and architecture documents.
3. Explain the proposed files and changes.
4. Identify risks, especially authorization, tenant isolation, and booking state.
5. Wait for approval if the task changes schema, API contracts, or core business rules.

After implementation, ask Cursor to:

1. Summarize changed files.
2. Run the relevant checks.
3. Report exact commands and actual results.
4. Identify tests that are missing.
5. Avoid committing or pushing unless you explicitly ask it to.

Do not let Cursor run destructive Git commands such as `reset --hard`, force-push, delete branches, or rewrite shared history without your explicit approval.

## 11. Daily command cheat sheet

```bash
# Check current branch and working tree
git status
git branch --show-current

# Update main
git switch main
git pull origin main

# Start a task
git switch -c feat/short-task-name

# Review changes
git status
git diff

# Stage and inspect staged changes
git add path/to/changed-file
git diff --cached

# Commit
git commit -m "feat: describe the change"

# Push branch
git push -u origin feat/short-task-name

# Return to main after merge
git switch main
git pull origin main

# Remove local merged branch
git branch -d feat/short-task-name
```

## 12. First setup for this repository

The GitHub repository currently appears empty. Start with:

1. Create a local BookFlow project folder.
2. Add the agreed project documentation.
3. Initialize Git if it is not already initialized.
4. Create the first commit on `main`.
5. Add the remote if needed.
6. Push the initial commit.
7. Add CI after the actual package manager and scripts are known.

Commands for a folder that is not yet a Git repository:

```bash
git init
git branch -M main
git add .
git commit -m "chore: initialize BookFlow project"
git remote add origin https://github.com/kikemal/bookflow.git
git push -u origin main
```

If Git is already initialized or `origin` already exists, do not repeat those commands blindly. Inspect first:

```bash
git status
git remote -v
git branch --show-current
```

If the GitHub repository already has a commit that is not in your local history, stop and reconcile the histories before pushing. Do not force-push just to make the command succeed.

---

## Final rule

**Small branch. Clear commit. Tests before merge. Stable `main`.**

This is enough Git discipline for a strong solo portfolio project without slowing down product development.
