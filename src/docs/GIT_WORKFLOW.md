# Git and GitHub workflow

This guide is written for the BHUSHANOID repository. Replace placeholders such as `<GITHUB_USERNAME>` and `<REPO_NAME>` before running commands.

## 1. One-time Git identity setup

```bash
git config --global user.name "Your Name"
git config --global user.email "your-github-verified-email@example.com"
git config --global init.defaultBranch main
```

Check configuration:

```bash
git config --global --list
git --version
```

## 2. Create a GitHub repository

Create an empty repository on GitHub. Recommended settings:
- Repository name: `bhushanoid`
- Description: `Fatality-first road hazard and blackspot risk-intelligence prototype for vulnerable road user safety.`
- Choose Public only if the source, assets, licenses, and project data are safe to publish.
- Do not initialize with a README if you are pushing this existing local project and already have a README.

## 3. Initialize and make the first commit

Run these commands from the project root:

```bash
git init
git branch -M main
git status
```

Review ignored files and secrets before staging:

```bash
git check-ignore -v .env
git status --ignored
```

Stage and inspect:

```bash
git add .
git diff --cached --stat
git diff --cached
```

Commit:

```bash
git commit -m "chore: initialize BHUSHANOID road safety platform"
```

Connect the remote and push:

```bash
git remote add origin https://github.com/<GITHUB_USERNAME>/<REPO_NAME>.git
git remote -v
git push -u origin main
```

If `origin` already exists, update it instead of adding it again:

```bash
git remote set-url origin https://github.com/<GITHUB_USERNAME>/<REPO_NAME>.git
```

## 4. Recommended branch strategy

Keep `main` deployable. Create short-lived branches for isolated work.

| Branch prefix | Use | Example |
|---|---|---|
| `feature/` | New functionality | `feature/rtsp-ingestion` |
| `fix/` | Bug fixes | `fix/risk-score-rounding` |
| `docs/` | Documentation | `docs/model-methodology` |
| `test/` | Tests and evaluation | `test/hazard-parser-cases` |
| `refactor/` | Internal restructuring | `refactor/data-access-layer` |
| `security/` | Security hardening | `security/upload-validation` |

Create a branch:

```bash
git switch -c feature/your-feature-name
```

After changes:

```bash
git status
git diff
npm run lint
npm run build
npx tsx --test src/utils/riskEngine.test.ts
```

Stage only intended files:

```bash
git add src/path/to/file.ts
git diff --cached
```

Commit with a meaningful message:

```bash
git commit -m "feat: add validated hazard ingestion contract"
```

Push the branch:

```bash
git push -u origin feature/your-feature-name
```

Open a Pull Request on GitHub. Describe the problem, implementation, tests, risks, screenshots (if UI), and any data/model implications. Merge only after review and checks pass.

## 5. Commit message convention

Use this format:

```text
<type>(<scope>): <imperative summary>
```

Common types:

| Type | Meaning | Example |
|---|---|---|
| `feat` | New feature | `feat(ingestion): add image upload validation` |
| `fix` | Bug fix | `fix(risk-engine): clamp VRU exposure inputs` |
| `docs` | Documentation | `docs(readme): clarify PoC limitations` |
| `test` | Tests | `test(risk-engine): cover score boundaries` |
| `refactor` | Code restructuring | `refactor(api): isolate hazard routes` |
| `perf` | Performance | `perf(map): reduce marker re-renders` |
| `security` | Security hardening | `security(api): limit upload payload size` |
| `build` | Build/dependency changes | `build(deps): update TypeScript toolchain` |
| `chore` | Maintenance | `chore(repo): add GitHub templates` |

Write the subject in present/imperative form, keep it concise, and explain the reason in the commit body when needed.

## 6. Daily Git commands

```bash
git status
git branch --show-current
git fetch origin
git pull --rebase
git diff
git diff --staged
git log --oneline --decorate -10
```

Update your feature branch from main:

```bash
git fetch origin
git switch main
git pull --ff-only origin main
git switch feature/your-feature-name
git rebase main
```

If conflicts occur:
1. Open each conflicted file and resolve the markers.
2. Run tests and inspect the result.
3. Stage resolved files.
4. Continue the rebase.

```bash
git add <resolved-file>
git rebase --continue
```

To cancel a rebase:

```bash
git rebase --abort
```

## 7. Releases and tags

Use semantic version tags once you have a tested milestone:

```bash
git switch main
git pull --ff-only origin main
git tag -a v0.1.0 -m "BHUSHANOID software PoC baseline"
git push origin v0.1.0
```

Suggested convention:
- `v0.x.y`: prototype / pre-production.
- `v1.0.0`: only after agreed production-readiness criteria are met.

Do not call a release production-ready solely because the frontend builds.

## 8. Safe repository hygiene

Before every push:

```bash
git status
git diff --cached
git ls-files | grep -E '(^|/)(\.env|.*service.?account.*\.json|.*private.*key)'
```

The last command is a simple filename check, not a complete secret scanner. Use GitHub secret scanning or a dedicated scanner such as Gitleaks as an additional control.

If a secret is committed:
1. Revoke/rotate it immediately with the provider.
2. Remove it from the working tree and commit the fix.
3. Treat the credential as compromised even if the repository is private.
4. Follow GitHub's documented history-cleaning process if necessary. A new commit does not erase a secret from Git history.

## 9. Common recovery commands

Undo unstaged edits to one file (destructive):

```bash
git restore path/to/file
```

Unstage a file but keep its edits:

```bash
git restore --staged path/to/file
```

Amend the latest commit before pushing:

```bash
git add .
git commit --amend
```

Inspect remotes:

```bash
git remote -v
```

If a push is rejected because the remote has commits you do not have:

```bash
git fetch origin
git pull --rebase origin main
git push
```

Avoid `git push --force` on shared branches. If rewriting your own feature branch is necessary, prefer `git push --force-with-lease` and coordinate with collaborators.

## 10. Suggested first milestone sequence

```bash
# A. Verify the app
npm ci
npm run lint
npm run build
npx tsx --test src/utils/riskEngine.test.ts

# B. Inspect repository hygiene
git status
git diff --check
git check-ignore -v .env

# C. Commit documentation
git add README.md docs/ CONTRIBUTING.md .github/
git commit -m "docs: add technical project and GitHub documentation"

# D. Push
git push -u origin main
```

If any command fails, capture the full error output and resolve it before describing the check as passing.
