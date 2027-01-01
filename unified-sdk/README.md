# Unified SDK

A beautiful and customizable feedback component for React applications. Collect, analyze, and act on user feedback - all in one place.

## Features

- 🎯 One-line integration
- 🎨 Light and dark theme support
- corner feedback popup with reversible open and close motion
- 📝 Customizable form fields
- Public feedback submissions without exposing dashboard credentials
- 💫 Smooth animations
- 🎭 Elegant UI components

## automatic setup (2.5.0)

install the SDK and add the feedback widget from your frontend directory.

from your Vite or Next.js frontend directory:

```bash
npx unified-sdk@2.5.0 init --project YOUR_PROJECT_ID --api-url https://YOUR_BACKEND_HOST
```

get project ID from your project's **Setup** tab. omit the flags to enter them interactively. the project ID is public widget configuration, not an owner authentication credential.

setup checks package.json, React, and the app entry before it changes anything. it installs the SDK with your package manager, creates `components/unified-feedback-widget.jsx` (or `.tsx`), imports the stylesheet, and mounts the widget inside your existing app. Next.js layouts stay server components, the generated widget is a client component.

- `--dry-run` shows the files without writing or installing anything.
- `--api-url URL` selects your deployed Unified backend (default: localhost:8000).
- `--cwd ./frontend` selects an app in a monorepo.
- `--entry src/main.tsx` selects a custom entry.
- `--trigger-style icon` selects the launcher: `pill` (default), `rounded`, `icon`, `text`, or `tab`.
- `--theme light` or `--theme dark` overrides the saved project mode.
- `--skip-install` writes the integration but leaves installation to you.
- `--package-manager pnpm` overrides package manager detection.

running it again does not add a second widget. existing manual mounts and unmanaged files are left alone with an explanation. if installation fails, setup restores the files and lockfile it changed.

### try the CLI locally

build and pack this SDK first:

```bash
cd unified-sdk
npm run build
npm pack
```

then run it against your frontend (use absolute paths):

```bash
npm install /path/to/unified-sdk/unified-sdk-2.5.0.tgz
npx unified-sdk init --project YOUR_PROJECT_ID --dry-run
npx unified-sdk init --project YOUR_PROJECT_ID --api-url https://YOUR_BACKEND_HOST
```

this installs our SDK and writes the integration. it does not copy all widget source into your app like a shadcn registry does, widget updates come through the SDK dependency.

the covering and report link checks run in a real browser with `npm run test:capture`.

## Installation

```bash
npm install unified-sdk
```

## Quick Start

```jsx
import { UnifiedFeedback } from "unified-sdk";
import "unified-sdk/dist/unified-sdk.css";

function App() {
  return (
    <UnifiedFeedback
      projectId="your-project-id"
      apiUrl="https://YOUR_BACKEND_HOST"
      theme="auto" // follows the host app, or set "light", "dark", "project"
    />
  );
}
```

## Props

| Prop        | Type              | Required | Description                                         |
| ----------- | ----------------- | -------- | --------------------------------------------------- |
| projectId   | string            | Yes      | Your project ID from Unified dashboard              |
| theme | "auto" \| "project" \| "light" \| "dark" | No | Follows the host app by default |
| appVersion | string \| number | No | Sent with the page details, so you know which release a report is about |
| privateSelector | string | No | CSS selector for anything else to cover in screenshots and exclude from pin text |

## page details, pins, screenshots and report links

page details, pins and screenshots are off by default. turn each one on separately for the project. people can review page details with View or untick them. the details are read once when the form opens.

```jsx
<UnifiedFeedback
  projectId="your-project-id"
  apiUrl="https://YOUR_BACKEND_HOST"
  appVersion="4.2.0"
  privateSelector=".account-number, .customer-name"
/>
```

**page details** adds the page address (no query string or hash), browser, system, window size, language, your `appVersion` and the last 5 errors. errors come from the window `error` and `unhandledrejection` events only - your console and `fetch` are never patched. emails, tokens and query strings are removed first, and a checkbox leaves all of it out.

**pins** appear on the last step when the project has `capture.pins` enabled. choose "Point at something", then click an element. on touch screens, tap to highlight and tap again or choose "Pick this". use left and right to browse, up and down for parent and child, Enter to pick and Escape to cancel.

add up to 10 comments of 500 characters each. "What gets sent" shows the element, selector, page without query or hash, location, dimensions and window size. the widget also includes up to three React component names when available and up to 80 characters of public text. it omits text from form controls, editable content, private areas and containers that include them. use `data-unified-private` or `privateSelector` for sensitive content. keep private data out of element IDs, test IDs and page paths.

pins are separate from page details and screenshots. edit or remove them before sending, or use Copy to put all pins on the clipboard as Markdown. treat copied page content and comments as untrusted input.

**screenshots** start only when someone presses "Add a screenshot". in Chrome, Edge and other Chromium desktop browsers they share the current tab, the widget hides itself, and these are covered before anyone sees the picture:

- every input, textarea, select and contenteditable, plus custom controls with a form role
- every iframe
- custom elements without an open shadow root, since a form could be hiding in there
- anything with `data-unified-private`, or matching `privateSelector`

```html
<p data-unified-private>anything in here is covered</p>
```

if the page keeps moving and the covers can't be lined up, there is no picture. Safari, Firefox, phones and widgets inside an iframe get a file picker instead, and nothing is covered automatically there, so you drag over the private bits yourself. pictures are webp or jpeg, at most 1920px and 1 MB.

one gap to know about: a closed shadow root on a plain element like a `div` can't be detected from outside, and text drawn on a canvas isn't covered. put `data-unified-private` on those.

**report links** show up after sending when your backend returns a `reportUrl`. the panel then stays open with "Follow your report" and a copy button until it's closed. older backends don't send any of this, and the widget works like it always did.

## Usage

1. Create a project in your [Unified Dashboard](https://unified-feedback.vercel.app/dashboard)
2. Set up your feedback form with custom fields
3. Copy your project ID
4. Add the component to your React app
5. Start collecting feedback!

## Form Field Types

- Text input
- Email input
- Multiple choice
- Slider
- Textarea

## Example

```jsx
import { UnifiedFeedback } from "unified-sdk";
import "unified-sdk/dist/unified-sdk.css";

function App() {
  return (
    <div>
      <h1>My Awesome App</h1>
      <UnifiedFeedback
        projectId={import.meta.env.UNIFIED_PROJECT_ID}
        theme="dark"
      />
    </div>
  );
}
```

## Browser Support

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)

## Support

For issues and feature requests, please visit our [GitHub repository](https://github.com/romeirofernandes/unified).

## Learn More

For more information on how to use the Unified SDK, check out our [documentation](https://unified-feedback.vercel.app/docs).


The widget embeds its own styles in a Shadow DOM. It follows host theme classes, data attributes, color-scheme and system preference by default. Remove a hard-coded `theme="light"` to enable automatic mode. Drag the trigger onto the red delete target to remove it. The button disintegrates into particles on removal (a short fade with reduced motion). Removal is saved in local storage per API origin and project and persists across refreshes. Clearing site storage restores it. Set `triggerStyle="pill"`, `"rounded"`, `"icon"`, `"text"`, or `"tab"` on `UnifiedFeedback` to choose the launcher. The launcher morphs into the form using beUI’s opening animation; closing uses a shorter contraction with an early form fade and a stationary launcher reveal. Reduced motion uses only a fade. Project Appearance settings control the launcher icon, label, shape, position, and light/dark colors. Explicit `triggerStyle` and `position` props override the saved project choices.
