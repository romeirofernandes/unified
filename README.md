# unified

![unified - every piece of feedback gets an answer](frontend/public/images/unified-social.png)

a feedback widget for your React app, and a place to actually answer what people send.

collecting feedback is the easy bit. then it sits in a database, nobody reads half of it, and the person who wrote it never hears back. so the whole idea here is that every piece of feedback gets an answer - fixed, planned or declined.

[try it](https://unified-feedback.vercel.app) · [docs](https://unified-feedback.vercel.app/docs) · [npm](https://www.npmjs.com/package/unified-sdk)

## how it works

1. make a project, pick your questions and drop the widget into your app
2. responses land in the inbox, and you answer each one. they get a private link to follow along
3. repeated requests turn into issues on a board. connect GitHub and it can attempt a fix as a draft PR, which you review and merge
4. once it ships, it can ask the person if that fixed it. a "no" puts it right back in your inbox

![the inbox with a response open and the answer box under it](docs/images/inbox.png)

honestly, the PR bit has a narrow scope. it's for focused React UI and docs fixes, and it'll say so when something is too big or unclear. [here's how it works](docs/pull-request-workflow.md), limits included.

## add it to your app

create a project in the [workspace](https://unified-feedback.vercel.app/dashboard) and copy the command from Setup. it looks like this:

```sh
npx unified-sdk@2.5.0 init --project YOUR_PROJECT_ID --api-url https://YOUR_BACKEND_HOST
```

works with Vite and Next.js, on React 18 or 19. add `--dry-run` if you want to see what it'll change first. manual setup, props and using your own form are all in the [docs](https://unified-feedback.vercel.app/docs).

## run it locally

you need Node.js 20.19+ and a MongoDB replica set (Atlas works, a standalone instance won't).

```sh
git clone https://github.com/romeirofernandes/unified.git
cd unified
npm run install:all
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

fill in MongoDB and Firebase in those two files, then run these in separate terminals:

```sh
npm run dev:backend
npm run dev:frontend
```

API on 8000, frontend on 5173. AI, Slack, email and GitHub each need their own keys, so getting everything running does take a bit of setup - [notes here](backend/INTEGRATIONS.md). before a PR, run `npm test`, `npm run lint` and `npm run build`.

if something breaks, [open an issue](https://github.com/romeirofernandes/unified/issues) and tell me what you expected to happen. you'll get an answer, that's kind of the point :)
