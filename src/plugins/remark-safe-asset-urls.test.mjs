// Run: node --test "src/plugins/*.test.mjs"
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import remarkSafeAssetUrls, {assetUrlProblem} from './remark-safe-asset-urls.mjs';

const site = path.resolve('/site');
const roots = {docs: path.join(site, 'docs'), static: [path.join(site, 'static')]};
const pageFile = path.join(site, 'docs', 'guide', 'page.md');
const image = (url) => assetUrlProblem(url, {kind: 'image', pageFile, roots});
const link = (url) => assetUrlProblem(url, {kind: 'link', pageFile, roots});

test('accepts plain images in docs and static', () => {
  for (const url of ['./img/a.png', 'img/a b.png', 'img/a%20b.png', '../shared/b.webp', '/img/logo.svg', './c.png#frag']) {
    assert.equal(image(url), null, url);
  }
});

test('leaves other sites, anchors and pathname:// alone', () => {
  for (const url of ['https://example.com/a.png?x=1!y', '//cdn.example.com/a.png', 'pathname:///raw/a.png?x', '#install', 'mailto:a@example.com']) {
    assert.equal(image(url), null, url);
    assert.equal(link(url), null, url);
  }
});

test('leaves links to pages and routes alone', () => {
  for (const url of ['./install.md', '../guide/setup.mdx#step-2', '/docs/intro', 'intro', './page.md?ref=1', '/blog/post.html']) {
    assert.equal(link(url), null, url);
  }
});

test('refuses a loader name, a query or a backslash in an asset URL', () => {
  for (const url of ['./x.md!./y.md', './a.png?raw', './a.png?x\\', './a\\b.png', './a.png%21x']) {
    assert.notEqual(image(url), null, url);
  }
  for (const url of ['./files/a.pdf?x', './x.md!./y.pdf', '@site/static/a.zip']) {
    assert.notEqual(link(url), null, url);
  }
});

test('refuses an unsafe fragment', () => {
  for (const url of ['./a.png#x\\', './a.png#x"', "./a.png#x'+1+'", './a.pdf#a b']) {
    assert.notEqual(image(url), null, url);
  }
});

test('refuses paths outside the docs and static folders', () => {
  for (const url of ['../../a.png', '../../.autoscribe/state.json', '/../../etc/hosts', '%2e%2e/%2e%2e/a.png', '@site/docs/a.png']) {
    assert.notEqual(image(url), null, url);
  }
  assert.notEqual(link('../../.github/scripts/git-auth.sh'), null);
});

test('the plugin stops the build with the page and line', () => {
  const tree = {
    type: 'root',
    children: [{type: 'paragraph', children: [{type: 'image', url: './x.md!./y.md', position: {start: {line: 7}}}]}],
  };
  const file = {cwd: site, path: path.join('docs', 'guide', 'page.md')};
  assert.throws(() => remarkSafeAssetUrls()(tree, file), /docs\/guide\/page\.md:7: the image URL/);
});

test('the plugin passes a page with safe URLs', () => {
  const tree = {
    type: 'root',
    children: [
      {type: 'paragraph', children: [{type: 'image', url: './a.png'}, {type: 'link', url: '../intro.md', children: []}]},
    ],
  };
  remarkSafeAssetUrls()(tree, {cwd: site, path: path.join('docs', 'guide', 'page.md')});
});
