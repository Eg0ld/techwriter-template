// Run: node --test "src/plugins/*.test.mjs"
import assert from 'node:assert/strict';
import test from 'node:test';
import {hasLanguageFrontMatter} from './plain-front-matter.mjs';

test('plain front matter and pages without it pass', () => {
  for (const text of ['---\ntitle: A\n---\n', '---  \r\ntitle: A\r\n---\r\n', '\uFEFF---\ntitle: A\n---\n', '# No front matter\n', '----\n\ntext\n', '---']) {
    assert.equal(hasLanguageFrontMatter(text), false, JSON.stringify(text));
  }
});

test('a language after the dashes is refused, however it is spelled', () => {
  for (const text of ['---js\n{}\n---\n', '--- javascript\n{}\n---\n', '---\rjs\n{}\n---\n', '\uFEFF---js\n{}\n---\n', '---\t\u00a0js\n{}\n---\n', '---yaml\na: 1\n---\n']) {
    assert.equal(hasLanguageFrontMatter(text), true, JSON.stringify(text));
  }
});

test('text before the dashes means no front matter, as it does for the parser', () => {
  // gray-matter only looks for front matter at the very start (after one BOM).
  for (const text of ['\n---js\n{}\n---\n', ' ---js\n{}\n---\n', '\uFEFF\uFEFF---js\n{}\n---\n']) {
    assert.equal(hasLanguageFrontMatter(text), false, JSON.stringify(text));
  }
});
