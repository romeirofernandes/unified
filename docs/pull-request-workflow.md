# feedback to draft PR

Unified attempts React UI, hook, helper and documentation fixes, and splits bigger ones into steps. an owner picks an issue, supplies acceptance criteria, connects a GitHub repository. GitHub checks are observed automatically when the repository reports them. assessment reads the repository before deciding whether to attempt a patch.

```
workbench issue + acceptance criteria
  -> repository tree at an immutable commit
  -> search inside the source for the words in the issue
  -> select and cache relevant files by blob SHA
  -> assess scope and plan 1 to 6 steps
  -> queue a suitable plan automatically
  -> exact replacements and a review for each step
  -> one more review of the whole change
  -> deterministic patch validation
  -> optional test-only branch and check
  -> a commit for each step + draft PR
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
- no deletions, renames, binary edits or changes to existing tests. `.js` and `.ts` files count only inside client folders, and only when their source imports nothing from a server. a patch cannot add network calls, environment access or unsafe html. new files are limited to planned components, hooks, helpers, css or docs beside files the assessment read, plus one regression test beside an existing test
- at most 16 context files, 512 KiB per file and 4 MiB combined. files too long for one request are sent as excerpts with their real line numbers, and edits are still checked against the full source
- each step changes at most 3 files, 12 replacements and 200 lines. a whole run stops at 12 files, 60 replacements and 800 lines
- at most 25,000 supported source files in the repository. trees GitHub truncates are read folder by folder, up to 40 requests
- the assessment can look further up to three times, by file name or by searching the source for a name such as a css class. a refusal that names a file or class it could not see counts as a request for it. it can also correct one plan that breaks a limit
- a search reads at most 1,500 supported files and 6 MiB, skips files over 200 KiB and files that look like they hold credentials. the text stays in memory for that assessment and is not saved. only the chosen files and short matching lines reach the model
- an edit that does not match, or that the review turns down, is corrected up to twice with the reason. tries are saved, so a restart cannot reset them
- edits that differ from the source only in spacing or quote style are matched when there is exactly one place they can mean
- changed files are parsed before review. a change is sent back when it breaks the syntax, uses a name nothing defines, leaves an unused import, imports a file, export or package that does not exist, or removes an export another file uses. nothing is executed
- a step can ask for up to two more lookups before it edits. files added that way are read only
- class names are sent with the css behind them. the direction of slanted `polygon()` edges and gradient lines is calculated and sent as a fact, because models often get it backwards
- a question is only asked after the files closest to it have been read. measurements, angles and colors are worked out from the source
- when one decision is missing, the run asks a question. the answer is added to the expected result and the run is assessed again
- if the final review of a bigger fix finds a problem, one extra step addresses it before anything is published
- new commits on the base branch do not stop a run. if they leave its files alone, it continues from the newest commit and checks the patch against it. if they touch its files, it is assessed again on its own, up to three times. once a branch is on GitHub, a moved base needs a person
- a changed issue requires a fresh assessment
- a failed GitHub check can trigger one repair per head commit, twice at most per run. no checks means manual review, never a claim that tests passed

## saved context

each run freezes the issue title and description, acceptance criteria, repository identity, base branch and commit, selected file paths and blob hashes, assessment, exact patch, lifecycle events, branch/PR identity and verification results. source file bodies are encrypted using the integration encryption key and cached per project/repository/blob SHA for 7 days. run details expose file metadata and the patch, never credentials or cached source bodies. cached context is bounded and expires, so we do not need a vector database or an unbounded chat history.

## checkpoints

1. this workflow and scope
2. GitHub connection, assessment and draft PR backend with lifecycle tests
3. sidebar page, issue handoff and run detail UI
4. verification and setup instructions

## setup

you need a GitHub App. repositories can use their existing CI, with no check-name setup in Unified. no GitHub credentials go into the frontend or into Groq prompts.

1. register a GitHub App with the callback URL `https://YOUR_BACKEND/api/github/callback`. for local work, the callback can use `http://localhost:8000/api/github/callback`.
2. grant repository permissions: Contents read/write, Pull requests read/write, Checks read-only, Commit statuses read-only, and Metadata read-only. do not request Actions, Administration or Workflows write access.
3. polling works with webhooks disabled. optional signed webhooks just schedule an earlier refresh. the worker reads the PR and checks from GitHub before taking action. leave “request user authorization during installation” off, authorization happens separately through our single-use state flow. an optional setup URL can point back to `/dashboard/pull-requests` on the frontend.
4. generate the app's private key and set `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET`, `GITHUB_APP_PRIVATE_KEY` and `GITHUB_APP_CALLBACK_URL` in the backend environment. the PEM key accepts literal `\n` line separators. set `FRONTEND_URL` to the dashboard origin and share `INTEGRATION_ENCRYPTION_KEY` across backend replicas.
5. keep the existing Groq configuration. new jobs save the configured model so later changes to `GROQ_MODEL` do not silently change a queued run's model. requests are sized for Groq's free plan and shrink when an account accepts less. a key Groq rejects rests for an hour while the others work, and a request refused for its expected answer length is sent again with a shorter limit. on a paid plan, set `GROQ_CONTEXT_BYTES` (for example `90000`) so the model sees more of each file, which helps most with bigger issues.
6. use a MongoDB replica set, already required by feedback/account deletion. creating a run shares a transactional project lock with deletion. the queue worker starts with the backend, scans every 15 seconds and claims jobs atomically. leases last 10 minutes and are renewed while work continues. an expired one-step run stops for recovery. a run with several steps picks up at the unfinished step, or checks GitHub first if it had started publishing.
7. open **Pull requests** and select a project. install the app using **Install GitHub App**, then choose **Connect GitHub**. choose **All repositories** in GitHub for future projects, or keep existing selections when adding a new repository. after authorization, choose a repository and press **Use repository**. other project connections remain unchanged. use **Manage GitHub access** to allow more, and the list updates when you come back to the page.
8. existing CI can run on `pull_request` or matching `push` events for `unified/fix-*` branches. Unified observes the checks automatically. failed checks can trigger a repair. skipped, cancelled and timed out checks still need human attention. a repository without checks goes to manual review, and the UI makes the lack of automated verification explicit.

OAuth user tokens are used only to prove repository access during connection and are never saved. workers mint short-lived installation tokens scoped to one repository. disconnect removes the connection and cached blobs, and stops status access. it leaves branches, drafts and historical run records intact. uninstall the app in GitHub to revoke its GitHub-side grant as well.

installation callbacks do not consume OAuth state. expired links return to the setup page with the repository entry preserved, and revisiting a completed callback returns to the connected project without exchanging the code again. the page gates issue assessment until a repository is connected. the account-level repository catalog contains metadata only and expires after 24 hours, existing project mappings remain available. no OAuth user token is retained.

the list is read again when the repository settings open and when you return to the tab. we can do that with a read-only installation token only when the app sits on your own GitHub account, which is proven once when you connect. for an organisation or someone else's account, coming back from **Manage GitHub access** sends you through GitHub once more, because the app can see repositories there that you might not.

## using it

open an issue in the workbench and choose **Assess for a PR**, or pick an issue from the new page. describe the exact behavior you want and how you expect a reviewer to verify the result. assessment selects files at an immutable source commit and explains whether the change fits our limits. successful assessments automatically queue the fix. you can inspect the file paths, hashes and execution trace while it runs. if an unpublished step fails, or the assessment says it needs a human, choose **Try again**. a one-step fix is reassessed against the latest source, and a bigger one continues from the step that failed. a short request limit is waited out in place, and after a longer one the run resumes by itself. publication failures use **Recover publication** to avoid duplicate branches or PRs.

the worker generates an exact patch, checks its scope mechanically, and asks for a separate model preflight review. that review is not a test result. GitHub executes any existing CI after publication. inspect the proposed patch and actual CI output on GitHub before merging.

## evidence on a draft

Run detail includes up to five short, redacted reporter quotes and live yes, no and waiting counts across linked responses notified of a fix. The draft quotes the same excerpts. Redaction is heuristic. Review the source feedback before starting a public draft.

When a connection has a required check and the base tree contains a supported JavaScript or TypeScript test or spec, the worker can publish a test alone on `unified/fix-<run>`. It waits up to one hour for push checks before opening the PR. The named check must pass on the base and report an assertion failure tied to the new file on the test commit. The fix then advances that exact branch. Only a successful check on the fix or repaired head records `passed_after`, and it is withdrawn if that check later stops passing. Repairs keep the original test tree and share its file, edit and line budgets.

Missing setup, unclear results, a passing test or a timeout produce an unproven draft with a reason. If the test was already pushed, the worker opens the single-commit fix from the original base on a separate `-single` branch. It leaves the test branch untouched. Repositories with only pull request checks cannot prove the before result. Recover publication reconciles the saved commit after an interruption. An outside change or uncertain reset stops further pushes.

## when checks fail

the worker checks up to three pages each of check runs and commit statuses on the current draft commit. it waits for all relevant checks to finish, up to one hour. incomplete results require human review. a generic exit code alone cannot trigger a patch. before pushing, it verifies that the same checks still fail. it reads up to three failed checks, including their output titles, summaries, text and up to five annotations each. a failing commit status can supply a description. the worker strips obvious credentials and sends at most 2,400 characters of diagnostics to the model as untrusted data. it never downloads Actions logs or runs customer code. check names are redacted before saving. raw diagnostics stay out of the run history.

the worker replays the saved replacements against the original blobs to reconstruct the current draft. it validates the repair against those files, then checks the whole sequence against the original base and asks for another scope review. the run's limits apply across all commits, 3 files, 12 replacements and 200 lines for a one-step fix. each repair adds a commit to the same branch with the failed commit as its parent. the worker uses [GitHub updateRefs](https://docs.github.com/en/graphql/reference/git#updaterefs) with the expected old commit and never force-pushes. if the PR still shows the previous commit after a push, the worker checks the branch ref before treating it as a human change.

the run list and detail include `repairs`. each entry records the attempt number, failed head, check names, reason, status, proposed commit and creation time. a queued attempt can survive a restart. if the failures change before publication, the worker discards the proposal and waits for fresh results without charging an attempt. it allows two such refreshes per head. before pushing, it renews the lease and verifies ownership. if a push times out or the lease expires during publication, it checks whether the saved commit reached GitHub before reporting a successful push. an observed human takeover permanently disables repairs, even if the branch later returns to the saved commit.

a changed issue, base or branch, a PR marked ready for review, a closed or merged PR, missing diagnostics, a rejected patch or an expired repair lease stops automatic repairs. if checks still fail after two repairs, the draft stays open for a person. read the reason in the run history and inspect the latest commit on GitHub.

**Recover publication** reconciles a stopped publication against its deterministic branch name. it reuses a PR that GitHub already created, creates a missing draft only when the branch still points to the exact generated commit, or closes the run when no branch exists. it never force-pushes or deletes a branch. a changed recovery branch needs a human.

deleting a run removes our record of it and nothing else. the branch and pull request stay on GitHub, the issue stays where it is on the workbench, and the run still counts toward the hourly limit. a run that is still working has to be cancelled or finish first. an open pull request is no longer followed once its run is deleted.

starting a fix moves its workbench issue to **In progress**. a cancellation or pre-publication failure returns issues moved by Unified to **To do**, while manually started issues keep their status. if the base branch moves, or someone else pushes to the run's branch, before a PR opens, the run closes and the issue is free for a new one. an unmerged, closed PR also releases the issue back to **To do**.

after merging and releasing, choose **Mark shipped** and confirm. this marks the unchanged linked workbench issue done. with project updates enabled, the shipping worker emails opted-in reporters whose responses have never had an outcome. after an owner decision, only an explicit fixed reply opts back into delivery. a silent fix, bulk edit or reopen keeps automatic email off. each response gets one email, even when it is linked to several shipped issues. a closed, unmerged PR never triggers those notifications. editing the issue after generation prevents an old PR from silently resolving the new request.

## validation

```
npm test
npm run lint
npm run build
npm run test:pr-workspace --prefix frontend
```

the browser check uses local fixtures and the existing SDK Playwright dependency. build the frontend first. it checks assessment actions, step logs, repository settings, release confirmation and overflow at 1440, 1024, 768 and 390px, and saves screenshots in a temporary directory. backend tests cover GitHub token scope, OAuth ownership, source caching, patch boundaries, worker concurrency, stale commits, cancelled jobs, publication recovery, CI states and the shipping gate.

the page lists every fix by who has to act next. a fix opens on what’s happening and the one thing to do, with the evidence, the changes and a log of each step behind tabs. the repository settings sit behind the repository name. compact run records are retained so you can revisit the process, source file bodies still expire from the encrypted cache after 7 days. notification progress uses existing delivery records and contains counts, never recipient addresses.

a real GitHub/Groq end-to-end run needs an authorized repository. no real repository was connected or PR opened while building this feature.

API references: [GitHub installation tokens](https://docs.github.com/en/rest/apps/apps#create-an-installation-access-token-for-an-app), [Git trees](https://docs.github.com/en/rest/git/trees#create-a-tree), [draft pull requests](https://docs.github.com/en/rest/pulls/pulls#create-a-pull-request), and [Groq JSON output](https://console.groq.com/docs/structured-outputs).

## response reset

open a project's feedback page and choose **Reset responses** beside the response count. confirmation deletes that project's responses, shipping email opt-ins and AI summary. it clears response links on existing workbench issues and invalidates pending summary/digest work. the form, issues, PR runs and repository connection stay. a transaction serializes the reset with new submissions and project deletion, and a generation counter prevents older summaries from being saved afterward. a new response that arrives after the reset remains available.
