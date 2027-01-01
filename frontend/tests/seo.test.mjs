import test from 'node:test';
import assert from 'node:assert/strict';
import { isPrivateLink, pageMetadata, siteUrl } from '../src/lib/seo.js';

test('pages use the requested title and public canonicals are normalized', () => {
  for (const path of ['/', '/docs', '/login', '/dashboard']) {
    assert.equal(pageMetadata(path).title, 'unified');
  }
  assert.equal(pageMetadata('/docs/').url, `${siteUrl}/docs`);
  assert.match(pageMetadata('/docs').robots, /^index,/);
  assert.equal(pageMetadata('/privacy').url, `${siteUrl}/privacy`);
  assert.match(pageMetadata('/privacy').robots, /^index,/);
});

test('workspace, authentication and unknown routes are excluded from indexing', () => {
  for (const path of ['/dashboard', '/dashboard/docs', '/project/123/feedbacks', '/login', '/signup', '/missing']) {
    assert.match(pageMetadata(path).robots, /^noindex,/);
  }
});

test('analytics stays off links that belong to one person', () => {
  for (const path of ['/r/token', '//r/token', '/R/token', '/invite/token', '/p/acme']) assert.equal(isPrivateLink(path), true, path);
  for (const path of ['/', '/docs', '/privacy', '/project/1/setup', '/dashboard/pull-requests']) assert.equal(isPrivateLink(path), false, path);
});
