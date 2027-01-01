# feedback to draft PR

Unified prepares React UI and documentation fixes. An owner connects a GitHub repository. An owner or editor selects an issue and supplies acceptance criteria. The worker reads the repository before deciding whether to attempt a patch and watches checks reported by GitHub.

```
workbench issue + acceptance criteria
  -> repository tree at an immutable commit
  -> select and cache relevant files by blob SHA
  -> assess scope against those files
  -> automatically queue a suitable plan of 1 to 6 steps
  -> validate and review each step, then review the combined change
  -> optional test-only branch and check
  -> one commit per step on the same branch + one draft PR
  -> GitHub review + reported checks
  -> up to two repairs on the same draft if checks fail
  -> human review + merge
  -> owner marks shipped
  -> existing shipping notifications
```

## boundaries

- one active job per project, persisted in MongoDB, claimed with a lease
- no customer code executes on the API server
- no automatic merge or shipping notifications on PR creation or merge
- no dependencies, secrets, backend, auth, payments, migrations, infrastructure or workflow edits
- no deletions, renames, binary edits or changes to existing tests. a plan may add a component, stylesheet or documentation file beside assessed source. only the proof flow can add a regression test beside an existing test
- at most 16 selected source files, 512 KiB per file and 4 MiB combined
- one step or repair changes at most 3 files with 12 replacements and 120 lines counting both sides
- a small run shares those limits across all commits. a large run allows 12 distinct changed files, 60 replacements and 800 lines in total, including the retained regression test and repairs
- a changed base branch or issue requires a fresh assessment
- a failed GitHub check can trigger one repair per head commit, twice at most per run. no checks means manual review, never a claim that tests passed

## source selection and request limits

The worker reads a tree at an immutable commit. If a recursive response is truncated or exceeds 16 MiB, the worker lists the directory and walks its subtrees. It stops at 40 tree requests, 120,000 entries or more than 25,000 supported source files. An incomplete tree cannot authorize a new file.

The worker ranks paths using words from the issue, acceptance criteria and linked reporter pins. It splits camelCase and kebab-case names, gives pinned components extra weight and considers nearby files and relative imports from up to three strong candidates. One optional GitHub code search uses the existing installation token. If unavailable, local ranking continues. A clear component match can skip selection. Otherwise the model chooses from at most 100 ranked paths.

Pin component names, selectors and element text are redacted and treated as untrusted input. The worker caches encrypted source by project, repository and blob SHA for seven days, pruning to 64 recent blobs per repository and project. Run details expose file metadata and the proposed patch. They omit cached source bodies, installation credentials and internal checkpoints.

Requests are measured as serialized UTF-8. The default qwen/qwen3.8-27b uses a 36,000-byte allowance less three bytes per requested output token. Other models use 22,000 bytes. Larger files are shown as excerpts with inclusive, one-based line ranges around imports, relevant declarations and matching text. Every replacement must match exactly once in the full file as edited so far. Only planned new files can start with an empty match. If Groq rate limits the worker after key rotation, the worker saves a retry time and lets other jobs run.

## steps and recovery

Run detail adds `size` (small or large) and `steps`. Each step has `title`, `files`, `status` (waiting, working, complete or failed), `reason` and `commitSha`. Older records default to small with an empty list. The existing assessment plan remains a list of titles.

Each step receives only its declared files, including earlier edits, plus short summaries of completed steps. The worker saves the reviewed replacements and step boundary together. Complete means the step passed validation and review. Its SHA appears when the commit is prepared. A single step needs one review. For multiple steps the worker also checks the combined change against the acceptance criteria. If that review exceeds the request budget, it reviews all edits per file and checks their summaries together. A file that still cannot fit stops the run.

The worker saves each commit and its parent before preparing the next. It publishes the chain in one branch creation or one guarded advance from the regression test commit. Interrupted large runs resume from saved steps. Recovery checks the saved head, branch, base and existing draft before opening a missing PR. It leaves unexpected branch changes for human review.

## setup

you need a GitHub App. repositories can use their existing CI, with no check-name setup in Unified. no GitHub credentials go into the frontend or into Groq prompts.

1. register a GitHub App with the callback URL `https://YOUR_BACKEND/api/github/callback`. for local work, the callback can use `http://localhost:8000/api/github/callback`.
2. grant repository permissions: Contents read/write, Pull requests read/write, Checks read-only, Commit statuses read-only, and Metadata read-only. do not request Actions, Administration or Workflows write access.
3. polling works with webhooks disabled. optional signed webhooks just schedule an earlier refresh. the worker reads the PR and checks from GitHub before taking action. leave “request user authorization during installation” off, authorization happens separately through our single-use state flow. an optional setup URL can point back to `/dashboard/pull-requests` on the frontend.
4. generate the app's private key and set `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `GITHUB_APP_PRIVATE_KEY` and `GITHUB_APP_CALLBACK_URL` in the backend environment. the PEM key accepts literal `\n` line separators. set `FRONTEND_URL` to the dashboard origin and share `INTEGRATION_ENCRYPTION_KEY` across backend replicas.
5. keep the existing Groq configuration. new jobs save the configured model so later changes to `GROQ_MODEL` do not silently change a queued run's model.
6. use a MongoDB replica set, already required by feedback/account deletion. creating a run shares a transactional project lock with deletion. the queue worker starts with the backend, scans every 15 seconds and claims jobs atomically. workers renew 10-minute leases every minute. expired large runs resume generation or reconcile publication against GitHub. expired small runs stop for recovery.
7. open **Pull requests** and select a project. install the app using **Install GitHub App**, then choose **Connect GitHub**. choose **All repositories** in GitHub for future projects, or keep existing selections when adding a new repository. after authorization, choose a repository and press **Use repository**. other project connections remain unchanged. **Refresh repositories** updates the available list after GitHub access changes.
8. existing CI can run on `pull_request` or matching `push` events for `unified/fix-*` branches. Unified observes the checks automatically. failed checks can trigger a repair. skipped, cancelled and timed out checks still need human attention. a repository without checks goes to manual review, and the UI makes the lack of automated verification explicit.

OAuth user tokens are used only to prove repository access during connection and are never saved. workers mint short-lived installation tokens scoped to one repository. disconnect removes the connection and cached blobs, and stops status access. it leaves branches, drafts and historical run records intact. uninstall the app in GitHub to revoke its GitHub-side grant as well.

installation callbacks do not consume OAuth state. expired links return to the setup page with the repository entry preserved, and revisiting a completed callback returns to the connected project without exchanging the code again. the page gates issue assessment until a repository is connected. the account-level repository catalog contains metadata only and expires after 24 hours, existing project mappings remain available. no OAuth user token is retained.

## using it

open an issue in the workbench and choose **Assess for a PR**, or pick an issue from the new page. describe the exact behavior you want and how you expect a reviewer to verify the result. assessment selects files at an immutable source commit and explains whether the change fits our limits. successful assessments automatically queue the fix. you can inspect the file paths, hashes and execution trace while it runs. if an unpublished step fails, open its node and choose **Retry this run** to resume a large plan against its saved base or reassess a small fix against the latest source. publication failures use **Recover publication** to avoid duplicate branches or PRs.

the worker generates an exact patch, checks its scope mechanically, and asks for a separate model preflight review. that review is not a test result. GitHub executes any existing CI after publication. inspect the proposed patch and actual CI output on GitHub before merging.

## evidence on a draft

Run detail includes up to five short, redacted reporter quotes and live yes, no and waiting counts across linked responses notified of a fix. The draft quotes the same excerpts. Redaction is heuristic. Review the source feedback before starting a public draft.

When a connection has a required check and the base tree contains a supported JavaScript or TypeScript test or spec, the worker can publish a test alone on `unified/fix-<run>`. It waits up to one hour for push checks before opening the PR. The named check must pass on the base and report an assertion failure tied to the new file on the test commit. The fix then advances that exact branch. Only a successful check on the fix or repaired head records `passed_after`, and it is withdrawn if that check later stops passing. Repairs keep the original test tree and share its file, edit and line budgets.

Missing setup, unclear results, a passing test or a timeout produce an unproven draft with a reason. If the test was already pushed, the worker opens the fix commits from the original base on a separate `-single` branch. It leaves the test branch untouched. Repositories with only pull request checks cannot prove the before result. Recover publication reconciles the saved commit after an interruption. An outside change or uncertain reset stops further pushes.

## when checks fail

the worker checks up to three pages each of check runs and commit statuses on the current draft commit. it waits for all relevant checks to finish, up to one hour. incomplete results require human review. a generic exit code alone cannot trigger a patch. before pushing, it verifies that the same checks still fail. it reads up to three failed checks, including their output titles, summaries, text and up to five annotations each. a failing commit status can supply a description. the worker strips obvious credentials and sends at most 2,400 characters of diagnostics to the model as untrusted data. it never downloads Actions logs or runs customer code. check names are redacted before saving. raw diagnostics stay out of the run history.

the worker replays the saved replacements against the original blobs to reconstruct the current draft. it validates the repair against those files, then checks the whole sequence against the original base and asks for another scope review. the size limits for the run apply across all commits. each repair adds a commit to the same branch with the failed commit as its parent. the worker uses [GitHub updateRefs](https://docs.github.com/en/graphql/reference/git#updaterefs) with the expected old commit and never force-pushes. if the PR still shows the previous commit after a push, the worker checks the branch ref before treating it as a human change.

the run list and detail include `repairs`. each entry records the attempt number, failed head, check names, reason, status, proposed commit and creation time. a queued attempt can survive a restart. if the failures change before publication, the worker discards the proposal and waits for fresh results without charging an attempt. it allows two such refreshes per head. before pushing, it renews the lease and verifies ownership. if a push times out or the lease expires during publication, it checks whether the saved commit reached GitHub before reporting a successful push. an observed human takeover permanently disables repairs, even if the branch later returns to the saved commit.

a changed issue, base or branch, a PR marked ready for review, a closed or merged PR, missing diagnostics, a rejected patch or an expired repair lease stops automatic repairs. if checks still fail after two repairs, the draft stays open for a person. read the reason in the run history and inspect the latest commit on GitHub.

**Recover publication** reconciles a stopped publication against its deterministic branch name. it reuses a PR that GitHub already created, creates a missing draft only when the branch still points to the exact generated commit, or closes the run when no branch exists. it never force-pushes or deletes a branch. a changed recovery branch needs a human.

starting a fix moves its workbench issue to **In progress**. a cancellation or pre-publication failure returns issues moved by Unified to **To do**, while manually started issues keep their status. if the base branch moves, or someone else pushes to the run's branch, before a PR opens, the run closes and the issue is free for a new one. an unmerged, closed PR also releases the issue back to **To do**.

after merging and releasing, choose **Mark shipped** and confirm. this marks the unchanged linked workbench issue done. with project updates enabled, the shipping worker emails opted-in reporters whose responses have never had an outcome. after an owner decision, only an explicit fixed reply opts back into delivery. a silent fix, bulk edit or reopen keeps automatic email off. each response gets one email, even when it is linked to several shipped issues. a closed, unmerged PR never triggers those notifications. editing the issue after generation prevents an old PR from silently resolving the new request.

## validation

```
npm test
npm run lint
npm run build
npm run test:pr-workspace --prefix frontend
```

the browser check uses local fixtures and the existing SDK Playwright dependency. build the frontend first. it checks assessment actions, saved context, release confirmation and overflow at 1440, 1024, 768 and 390px, and saves screenshots in a temporary directory. backend tests cover GitHub token scope, OAuth ownership, source caching, patch boundaries, worker concurrency, stale commits, cancelled jobs, publication recovery, CI states and the shipping gate.

the interactive pipeline uses React Flow (`@xyflow/react`), with opaque surfaces and step dialogs for source context, patches, errors, PR links and email progress. compact run records are retained so you can revisit the process, source file bodies still expire from the encrypted cache after 7 days. notification progress uses existing delivery records and contains counts, never recipient addresses.

a real GitHub/Groq end-to-end run needs an authorized repository. no real repository was connected or PR opened while building this feature.

API references: [GitHub installation tokens](https://docs.github.com/en/rest/apps/apps#create-an-installation-access-token-for-an-app), [Git trees](https://docs.github.com/en/rest/git/trees#create-a-tree), [draft pull requests](https://docs.github.com/en/rest/pulls/pulls#create-a-pull-request), and [Groq JSON output](https://console.groq.com/docs/structured-outputs).

## response reset

open a project's feedback page and choose **Reset responses** beside the response count. confirmation deletes that project's responses, shipping email opt-ins and AI summary. it clears response links on existing workbench issues and invalidates pending summary/digest work. the form, issues, PR runs and repository connection stay. a transaction serializes the reset with new submissions and project deletion, and a generation counter prevents older summaries from being saved afterward. a new response that arrives after the reset remains available.
