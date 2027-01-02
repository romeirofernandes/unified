import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { build } from "esbuild";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const requireSdk = createRequire(path.join(root, "unified-sdk/package.json"));
const { chromium, expect } = requireSdk("@playwright/test");
const output = mkdtempSync(path.join(tmpdir(), "unified-pr-workspace-"));
const fixture = `
import React, {useEffect, useState, useCallback} from 'react';
const project = {_id:'project-1',name:'Unified',fields:[]};
const issue = {_id:'issue-1',title:'Clarify the save button',description:'The editor button should use a specific label.',status:'todo'};
const run = {_id:'run-1',projectId:'project-1',issueId:'issue-1',issue:{title:issue.title,description:issue.description},acceptance:'The editor button must read Save changes.',repository:'owner/repository',baseBranch:'main',baseSha:'a'.repeat(40),requiredCheck:'',model:'fixture',prNumber:1,notification:{status:'pending',total:2,sent:0,pending:2,message:'2 shipping emails are queued for delivery.'},status:'eligible',active:false,createdAt:'2026-11-09T10:00:00Z',message:'This is a small label correction in an existing component.',assessment:{suitable:true,reason:'The label is present in the selected editor component.',plan:['Change the existing save label without changing submission behavior.']},files:[{path:'frontend/src/components/Editor.tsx',sha:'b'.repeat(40),size:1240}],patch:[{path:'frontend/src/components/Editor.tsx',before:'<button>Save</button>',after:'<button>Save changes</button>'}],events:[{at:'2026-11-09T10:00:00Z',status:'assessing',stage:'scope',operation:'read:Editor',tool:'read',label:'Read source',target:'frontend/src/components/Editor.tsx',state:'running',message:'Reading the saved source snapshot.'},{at:'2026-11-09T10:00:01Z',status:'assessing',stage:'scope',operation:'read:Editor',tool:'read',label:'Read source',target:'frontend/src/components/Editor.tsx',state:'complete',message:'Read 1240 bytes and verified the source hash.'},{at:'2026-11-09T10:00:01Z',status:'assessing',stage:'scope',operation:'ai:scope',tool:'ai',label:'Assess scope',target:'qwen/qwen3.8-27b',state:'running',message:'Assessing the issue against the source and expected result.'},{at:'2026-11-09T10:00:02Z',status:'assessing',stage:'scope',operation:'ai:scope',tool:'ai',label:'Assess scope',target:'qwen/qwen3.8-27b',state:'complete',durationMs:800,message:'The model returned a bounded scope assessment.'},{at:'2026-11-09T10:00:02Z',status:'eligible',message:'Assessment complete.'},{at:'2026-11-09T10:01:00Z',status:'generating',stage:'patch',message:'Patch replacement validated.'}]};
const data = {configured:true,installUrl:'https://github.com/apps/unified-test/installations/new',repositories:[{repositoryId:1,repository:'owner/repository'},{repositoryId:2,repository:'owner/second'}],connection:{repository:'owner/repository',defaultBranch:'main',connectedAt:'2026-11-09T09:00:00Z'},runs:[]};
window.prFixture = {run,data,calls:[],update(status){run.status=status; run.prUrl='https://github.com/owner/repository/pull/1'; run.branch='unified/fix-run-1'; data.runs=[{...run}]; window.dispatchEvent(new Event('fixture'));}};
export function useAuth(){return {user:{uid:'user-1',email:'owner@example.com',displayName:'Project owner'},loading:false,logout(){}};}
export function useApiResource(route){
 const [,redraw]=useState(0); const reload=useCallback(()=>redraw(n=>n+1),[]);
 useEffect(()=>{window.addEventListener('fixture',reload);return()=>window.removeEventListener('fixture',reload);},[reload]);
 return {data: route==='/projects'?[project]:route.startsWith('/workbench/')?[issue]:route.includes('/runs/')?{...run}: {...data,runs:[...data.runs]},loading:false,error:'',reload,setData(){reload();}};
}
export async function apiRequest(route,options){
 if(options.stream){
  let send;
  return new ReadableStream({start(controller){
   send=()=>controller.enqueue(new TextEncoder().encode('event: change\\n'+'data: {}\\n\\n'));
   window.prFixture.liveEvent=send;
   controller.enqueue(new TextEncoder().encode('event: ready\\n'+'data: {}\\n\\n'));
   options.signal.addEventListener('abort',()=>{try{controller.close();}catch{}},{once:true});
  },cancel(){if(window.prFixture.liveEvent===send)window.prFixture.liveEvent=null;}});
 }
 window.prFixture.calls.push({route,...options});
 if(route.endsWith('/runs')){data.runs=[{...run}];window.dispatchEvent(new Event('fixture'));return {_id:run._id};}
 if(route.endsWith('/connection/repository')){const repo=data.repositories.find(item=>item.repositoryId===options.body.repositoryId);data.connection={repository:repo.repository,defaultBranch:'main',connectedAt:new Date().toISOString()};window.dispatchEvent(new Event('fixture'));}
 if(route.endsWith('/repositories'))return {repositories:data.repositories};
 if(options.method==='DELETE'&&route.includes('/runs/')){data.runs=[];window.dispatchEvent(new Event('fixture'));return {deleted:true};}
 if(options.method==='DELETE'){data.connection=null;window.dispatchEvent(new Event('fixture'));}
 if(route.endsWith('/attempt')) window.prFixture.update('awaiting_checks');
 if(route.endsWith('/shipped')) window.prFixture.update('shipped');
 return {};
}
export function accessToken(){return Promise.resolve('fixture');}
export function useTheme(){const [,redraw]=useState(0);useEffect(()=>{const update=()=>redraw(n=>n+1);window.addEventListener('fixture-theme',update);return()=>window.removeEventListener('fixture-theme',update);},[]);const mode=document.documentElement.classList.contains('dark')?'dark':'light';return {theme:mode,resolvedTheme:mode,setTheme(value){document.documentElement.classList.toggle('dark',value==='dark');window.dispatchEvent(new Event('fixture-theme'));}};}
export function useWorkspaceBackground(){return ['none'];}
`;
const source = `import React from 'react';import {createRoot} from 'react-dom/client';import {MemoryRouter} from 'react-router-dom';import {FluidRoot} from './src/components/fluid-root';import DashboardLayout from './src/components/dashboard/DashboardLayout';import PullRequests from './src/pages/PullRequests';createRoot(document.getElementById('root')).render(<MemoryRouter initialEntries={['/dashboard/pull-requests?project=project-1&issue=issue-1'+(location.search?'&'+location.search.slice(1):'')]}><FluidRoot><DashboardLayout><PullRequests/></DashboardLayout></FluidRoot></MemoryRouter>);`;
const result = await build({ stdin: { contents: source, resolveDir: path.join(root, "frontend"), loader: "jsx" }, bundle: true, nodePaths: [path.join(root, "frontend/node_modules")], jsx: "automatic", platform: "browser", format: "iife", write: false, loader: { ".css": "empty" }, alias: { "@": path.join(root, "frontend/src") }, define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"test"' }, plugins: [{ name: "fixtures", setup(builder) {
  builder.onResolve({ filter: /^(?:@\/hooks\/(?:use-auth|use-api-resource|use-workspace-background)|@\/lib\/(?:api|access-token)|next-themes)$/ }, () => ({ path: "fixture", namespace: "fixture" }));
  builder.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: fixture, loader: "jsx", resolveDir: path.join(root, "frontend") }));
} }] });
const cssPath = readdirSync(path.join(root, "frontend/dist/assets")).find(name => /^index-.*\.css$/.test(name));
const css = readFileSync(path.join(root, "frontend/dist/assets", cssPath), "utf8");
const html = path.join(output, "index.html");
writeFileSync(html, `<!doctype html><html class="dark"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div id="root"></div><script>${result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script")}</script></body></html>`);
const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
  const errors = []; page.on("pageerror", error => errors.push(error.message));
  await page.goto(pathToFileURL(html).toString());
  await expect(page.getByRole("heading", { name: "Pull requests", exact: true })).toBeVisible();
  const assess = page.getByRole("button", { name: "Assess this issue" });
  await expect(assess).toBeDisabled();
  await page.getByRole("textbox", { name: "Expected result" }).fill("The editor button must read Save changes and preserve its current submit behavior.");
  await assess.click();
  await expect(page.getByRole("button", { name: "Start fix", exact: true })).toBeVisible();
  const tab = name => page.getByRole("tab", { name });
  const activity = page.getByRole("list", { name: "Activity", exact: true });
  await expect(page.getByRole("list", { name: "Progress" }).getByRole("listitem")).toHaveCount(6);
  await expect(page.getByText("Change the existing save label without changing submission behavior.")).toBeVisible();
  // Each step opens its own log, and only its own.
  await page.getByRole("button", { name: /^Assess scope: Done/ }).click();
  await expect(tab("Activity")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("list", { name: "Assess scope activity" })).toContainText("Read 1240 bytes and verified the source hash.");
  await expect(page.getByRole("list", { name: "Assess scope activity" })).not.toContainText("Patch replacement validated.");
  await page.getByRole("button", { name: /^Prepare patch: Not started/ }).click();
  await expect(page.getByRole("list", { name: "Prepare patch activity" })).toContainText("Patch replacement validated.");
  await tab(/^Changes/).click();
  await expect(page.getByRole("button", { name: "Diff", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Code", exact: true }).click();
  await expect(page.getByRole("button", { name: "Copy", exact: true })).toBeVisible();
  await tab("Overview").click();
  for (const theme of ["dark", "light"]) {
    await page.evaluate(dark => { document.documentElement.classList.toggle("dark", dark); window.dispatchEvent(new Event("fixture-theme")); }, theme === "dark");
    for (const width of [1440, 1024, 768, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.waitForTimeout(120);
      await page.screenshot({ path: path.join(output, `${theme}-${width}.png`) });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `No page overflow at ${width}px`);
    }
  }
  // Phones show the list or one fix, never both.
  await page.getByRole("button", { name: "Back to fixes" }).click();
  await expect(page.getByRole("button", { name: "New fix" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start fix", exact: true })).toBeHidden();
  await page.getByRole("region", { name: "Fixes", exact: true }).getByRole("button", { name: /Clarify the save button/ }).click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "Start fix", exact: true }).click();
  await expect(page.getByRole("link", { name: "Open PR #1" })).toHaveAttribute("href", "https://github.com/owner/repository/pull/1");
  await expect(page.getByRole("button", { name: "Mark shipped", exact: true })).toHaveCount(0);
  await page.waitForFunction(() => typeof window.prFixture.liveEvent === "function");
  await page.evaluate(() => { window.prFixture.run.message = "Live check update from the stream"; window.prFixture.liveEvent(); });
  await expect(page.getByText("Live check update from the stream")).toBeVisible();

  await page.evaluate(() => { window.prFixture.run.failedStage = "review"; window.prFixture.run.message = "Build failed: missing export."; window.prFixture.update("needs_attention"); });
  await expect(page.getByRole("button", { name: /^Review and merge: Needs attention/ })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Build failed: missing export." })).toBeVisible();
  await page.evaluate(() => { const fixture = window.prFixture; Object.assign(fixture.run, { status: "failed", active: false, failedStage: "patch" }); delete fixture.run.branch; delete fixture.run.prUrl; window.dispatchEvent(new Event("fixture")); });
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  assert.equal(await page.evaluate(() => window.prFixture.calls.filter(call => call.route.endsWith("/retry")).length), 1);
  await page.evaluate(() => window.prFixture.update("merged"));
  await page.getByRole("button", { name: "Mark shipped", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Has this fix reached users?" })).toBeVisible();
  assert.equal(await page.evaluate(() => window.prFixture.calls.some(call => call.route.endsWith("/shipped"))), false);
  await page.getByRole("dialog").getByRole("button", { name: "Mark shipped", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  assert.equal(await page.evaluate(() => window.prFixture.calls.filter(call => call.route.endsWith("/shipped")).length), 1);
  await expect(page.getByText("2 shipping emails are queued for delivery.")).toBeVisible();

  await page.getByRole("button", { name: "Delete this run", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Delete this run?" })).toContainText("The issue stays on your workbench.");
  await page.getByRole("dialog").getByRole("button", { name: "Delete run", exact: true }).click();
  await expect(page.getByRole("heading", { name: "What should we fix?" })).toBeVisible();
  assert.equal(await page.evaluate(() => window.prFixture.calls.filter(call => call.method === "DELETE" && call.route.endsWith("/runs/run-1")).length), 1);

  const repository = page.getByRole("combobox", { name: "Repository for this project" });
  await page.getByRole("button", { name: /^Repository settings/ }).click();
  await expect(page.getByRole("dialog", { name: "Repository" })).toBeVisible();
  await page.getByRole("button", { name: "Disconnect", exact: true }).click();
  await expect(page.getByRole("dialog", { name: /^Disconnect / })).toBeVisible();
  await page.getByRole("dialog", { name: /^Disconnect / }).getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("dialog", { name: "Repository" }).getByRole("button", { name: "Close", exact: true }).first().click();
  await page.evaluate(() => { window.prFixture.data.connection = null; window.prFixture.data.runs = []; window.dispatchEvent(new Event("fixture")); });
  await expect(page.getByRole("heading", { name: "Connect a repository" })).toBeVisible();
  await repository.click();
  await page.getByRole("option", { name: "owner/second", exact: true }).click();
  const repoBox = await repository.boundingBox();
  const buttonBox = await page.getByRole("button", { name: "Use repository", exact: true }).boundingBox();
  assert.ok(Math.abs(repoBox.y - buttonBox.y) < 2, "Repository button aligns with its dropdown");
  await page.getByRole("button", { name: "Use repository", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Repository settings, owner\/second/ })).toBeVisible();
  await page.goto(pathToFileURL(html).toString() + "?github=expired");
  await expect(page.getByRole("alert")).toContainText("Reconnect");
  await expect(page.getByRole("button", { name: "Reconnect GitHub", exact: true })).toBeEnabled();
  assert.deepEqual(errors, []);
  console.log(`PR workspace: repository settings, progress, activity, changes, failures, PR links, release confirmation and responsive checks passed. Screenshots: ${output}`);
} finally { await browser.close(); }
