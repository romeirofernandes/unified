# unified

![unified - every piece of feedback gets an answer](frontend/public/images/unified-social.png)

a feedback widget for your React app, and somewhere to actually do something with the responses.

collecting feedback is the easy bit. then it sits in a database, nobody reads half of it, and the person who wrote it never hears back. so the idea here is that every piece of feedback gets an answer - fixed, planned or declined. the form, responses, issues and draft PRs live in one place, with digests in Slack, Discord or email and a weekly recap, so you don't have to keep checking the dashboard.

[try it](https://unified-feedback.vercel.app) · [docs](https://unified-feedback.vercel.app/docs) · [npm](https://www.npmjs.com/package/unified-sdk) · [llms.txt](https://unified-feedback.vercel.app/llms.txt)

## what it does

start with a project. add your questions by hand, or describe the form with text or voice. pick the colors, theme and launcher, then drop the widget into your app.

responses land in the dashboard. AI summaries pull out recurring requests, and the workbench keeps issues linked to the feedback behind them. you can move those through to done, or connect a GitHub repo and attempt a fix as a draft PR. bigger issues get split into steps, with a commit for each.

if the checks fail on that PR, it reads the failure and tries again, twice at most, then leaves it for you. you still review the code and merge it yourself. after releasing, mark it shipped and unified can email the reporters who asked to hear back. merging a PR alone doesn't send those emails.

the email asks one thing - did this fix it? a "no" puts the report back in your inbox with whatever they wrote, so a fix isn't done until the person who hit the problem says so. everyone gets a private link to their report as well, even if they never left an email.

people can also point at the page. they pick the exact button or section they mean, write a comment on it, and you get the component name and selector to paste straight into your editor.

once something ships, put it on the project's public page next to the feedback that caused it. the same page lists what's planned and lets people vote on it. nothing is public until you publish it.

a few more things the inbox does:

- shows the page, browser, recent errors and an optional screenshot. both are off until you turn them on, and people can check or leave out either one. form fields get covered in tab captures, uploaded pictures need covering by hand
- finds what you told the last person who asked for the same thing, and can draft a reply from it. nothing goes out until you send it
- keeps a date on anything you've planned and reminds you before it slips
- lets you invite editors and viewers to a project

you can also read feedback and suggest answers [from your code editor](docs/code-access.md), over MCP or plain HTTP.

if you already have a form, keep it. there's a server-side submission API too.

## a look inside

these are screenshots of the app with sample data. the inbox is where answers happen, responses and draft fixes sit either side of it.

<details open>
<summary>the inbox, with an answer you gave before</summary>

![inbox with a response open, a note field and a similar past answer](docs/images/inbox.png)

</details>

<details>
<summary>responses and linked issues</summary>

![responses page with search, related issues and individual answers](docs/images/responses.png)

</details>

<details>
<summary>from an issue to a draft PR</summary>

![a draft PR ready for review, with what people said and the test that proves the fix](docs/images/pull-requests.png)

</details>

## add the widget

create a project in the [workspace](https://unified-feedback.vercel.app/dashboard), then grab its project ID from Setup. run this from your Vite or Next.js app:

```sh
npx unified-sdk@2.5.0 init --project YOUR_PROJECT_ID --api-url https://YOUR_BACKEND_HOST
```

that's the automatic setup. it checks your app entry, installs the SDK, adds the stylesheet and mounts the widget. add `--dry-run` if you want to see what it'll change first.

you need Node.js 20.19+ for the CLI and React 18 or 19 in your app. for Next.js, setup creates a client component and leaves your layout as a server component.

or do it manually:

```sh
npm install unified-sdk
```

```jsx
import { UnifiedFeedback } from "unified-sdk";
import "unified-sdk/dist/unified-sdk.css";

export default function App() {
  return (
    <UnifiedFeedback
      projectId="YOUR_PROJECT_ID"
      apiUrl="https://YOUR_BACKEND_HOST"
      theme="auto"
    />
  );
}
```

import the stylesheet once. if you're adding it manually in Next.js, the widget belongs in a client component.

## make it yours

most of the appearance lives in the project settings. use props when you want to override it for a particular app:

| prop | what it takes | default |
| --- | --- | --- |
| `projectId` | your public project ID | required |
| `apiUrl` | your backend origin | `http://localhost:8000` |
| `theme` | `auto`, `project`, `light`, `dark` | `auto` |
| `triggerStyle` | `pill`, `rounded`, `icon`, `text`, `tab` | project setting |
| `position` | `bottom-left`, `bottom-right` | project setting |
| `appVersion` | your release, sent with the page details | none |
| `privateSelector` | CSS selector for anything else to cover in screenshots | none |

`auto` follows the host app and system theme. `project` uses the mode you saved in the dashboard. the widget uses Shadow DOM to keep its styles contained.

one thing that's easy to miss: dragging the launcher onto its delete target hides it across refreshes. that's saved per API origin and project. clear site storage to bring it back (which also clears other saved preferences for that site).

and set `apiUrl` before deploying. the localhost default is only useful on your machine.

## your own form

you don't need the widget if you've already built a form. create matching questions in unified, open Setup and find Your own form, then generate a submission key and copy the question IDs.

send this from your server:

```js
const response = await fetch(
  `${process.env.UNIFIED_API_URL}/api/submissions/${process.env.UNIFIED_PROJECT_ID}`,
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.UNIFIED_SUBMISSION_KEY}`,
    },
    body: JSON.stringify({
      formAnswers: { QUESTION_ID: "your answer" },
    }),
  },
);

if (!response.ok) throw new Error("could not send feedback");
```

answers use question IDs, not the labels you gave them. text, email, choices and dates are strings, sliders are numbers. dates use `YYYY-MM-DD`. include every required answer.

the project ID can live in your frontend. the submission key stays on your server, and only lets you submit responses. replacing or revoking it disables the old key. there's more on validation and response codes in the [docs](https://unified-feedback.vercel.app/docs).

## the PR bit

honestly, this part has a fairly narrow scope. it attempts focused React UI, hook, helper and documentation fixes, and splits bigger ones into up to 6 steps. each step changes at most 3 files and 200 lines, gets its own review and becomes its own commit, and the whole thing stops at 12 files and 800 lines. it can add a component, hook, helper, css or docs file next to the ones it read, and when an edit or a review fails it gets a couple of tries to correct it. no new dependencies, edits to your existing tests, backend changes, auth, payments or infrastructure work.

assessment reads the repo at a fixed commit. the worker prepares a patch, checks its boundaries, and opens a draft PR. GitHub runs whatever CI the repo already has. a model saying the patch looks fine isn't a passing test, and a repo without CI still needs manual verification.

if you pick the check that runs your tests, it writes a test for the problem first. that test has to fail before the fix and pass after it, and the PR shows both runs next to what people reported. no check picked, no proof - it says so instead of pretending.

review it before merging. the full setup, limits and recovery behavior are in [the workflow notes](docs/pull-request-workflow.md).

## run it locally

there are 3 npm packages here, plus shared form code:

```text
frontend/       dashboard, public site and docs - React 19, Vite, Tailwind
backend/        API, MongoDB models and workers - Express 5
unified-sdk/    widget, types, styles and the setup CLI
shared/         fields, themes, fonts, controls and launcher settings
docs/           workflow notes and README screenshots
```

use Node.js 20.19+ and a MongoDB replica set. Atlas works, a standalone MongoDB instance won't cover the transactions used for deletion and workflow locks.

```sh
git clone https://github.com/romeirofernandes/unified.git
cd unified
npm run install:all
cp backend/.env.example backend/.env
```

add these to `backend/.env`, then fill in whichever integrations you need from the example:

```dotenv
PORT=8000
MONGO_URI=mongodb://localhost:27017/unified?replicaSet=rs0
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_API_KEY=your-firebase-web-api-key
FRONTEND_URL=http://localhost:5173
```

create `frontend/.env` with your Firebase web app config:

```dotenv
VITE_BACKEND_URL=http://localhost:8000
VITE_FIREBASE_API_KEY=your-firebase-web-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-storage-bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
VITE_FIREBASE_APP_ID=your-app-id
VITE_FIREBASE_MEASUREMENT_ID=your-measurement-id
```

enable Firebase authentication and configure the allowed domains for your app. keep the Groq keys and integration secrets in the backend. anything prefixed `VITE_` ends up in the browser.

then, in separate terminals:

```sh
npm run dev:backend
npm run dev:frontend
```

API on 8000, frontend on 5173. set `GROQ_API_KEYS` for summaries and other AI features. Slack, email, GitHub and payments need their own credentials, so getting every feature running does take a bit of setup. [integration notes here](backend/INTEGRATIONS.md).

## checks

```sh
npm test
npm run lint
npm run build
npm run test:consumer
```

`build` builds the frontend and SDK. it also generates `/docs.md`, `/llms.txt`, page metadata, robots.txt and the sitemap. edit the source docs or build script if you're changing those, the generated files get replaced on the next build.

## more details

- [SDK README](unified-sdk/README.md) for CLI flags and widget behavior
- [prop types](unified-sdk/types/index.d.ts) for the component's supported props
- [feedback workflow](docs/feedback-workflow-checkpoints.md) for summaries, issues and shipping updates
- [code access](docs/code-access.md) for tokens, MCP and the HTTP API
- [draft PR workflow](docs/pull-request-workflow.md) for GitHub setup and the boring recovery cases
- [machine-readable guide](https://unified-feedback.vercel.app/llms.txt) if you're handing setup to an agent

if you try it and something breaks, [open an issue](https://github.com/romeirofernandes/unified/issues). include your SDK version and what you expected to happen - makes it a lot easier to figure out :)
