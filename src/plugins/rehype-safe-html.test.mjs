// Run: node --test "src/plugins/*.test.mjs"
import assert from 'node:assert/strict';
import test from 'node:test';
import rehypeSafeHtml, {isSafeUrl} from './rehype-safe-html.mjs';

const el = (tagName, properties = {}, children = []) => ({type: 'element', tagName, properties, children});
const run = (children) => {
  const tree = {type: 'root', children};
  rehypeSafeHtml()(tree);
  return tree;
};

test('removes elements that run script or submit data', () => {
  const tree = run([el('script'), el('IFRAME'), el('form'), el('p', {}, [{type: 'text', value: 'kept'}])]);
  assert.deepEqual(tree.children.map((c) => c.tagName), ['p']);
});

test('removes raw HTML and comments', () => {
  const tree = run([{type: 'raw', value: '<script>x</script>'}, {type: 'comment', value: 'x'}]);
  assert.equal(tree.children.length, 0);
});

test('removes event handlers, style, srcset, srcdoc and ping', () => {
  const props = {onClick: 'x', onmouseover: 'x', style: 'x', srcSet: 'x', srcDoc: 'x', ping: ['https://example.com'], title: 'kept'};
  run([el('a', props)]);
  assert.deepEqual(Object.keys(props), ['title']);
});

test('removes unsafe URLs whatever the property case', () => {
  const props = {href: 'javascript:alert(1)', xLinkHref: 'javascript:x', SRC: 'data:text/html,x', cite: 'https://example.com'};
  run([el('a', props)]);
  assert.deepEqual(Object.keys(props), ['cite']);
});

test('isSafeUrl ignores control characters and spaces in the scheme', () => {
  assert.equal(isSafeUrl('java\tscript:alert(1)'), false);
  assert.equal(isSafeUrl(' JAVASCRIPT:x'), false);
  assert.equal(isSafeUrl('https://example.com'), true);
  assert.equal(isSafeUrl('/docs/intro'), true);
  assert.equal(isSafeUrl('mailto:a@example.com'), true);
});
