// The build's front matter rule, kept here so it can be tested.
//
// gray-matter, which Docusaurus uses, runs front matter as JavaScript when a
// language follows the opening dashes (---js). It reads the language up to the
// first newline and trims it, so "---\rjs" counts too. A page's opening line
// must therefore be exactly --- with nothing after it but spaces or tabs.

/** True when the text opens front matter with anything other than a plain --- line. */
export function hasLanguageFrontMatter(fileContent) {
  const text = fileContent.replace(/^\uFEFF/, ''); // gray-matter strips one BOM
  // "----" is not front matter to gray-matter, so it is left alone.
  return text.startsWith('---') && text[3] !== '-' && !/^---[ \t]*(\r?\n|$)/.test(text);
}

/** Keys dropped from a .md page's front matter. */
export const DROPPED_MD_KEYS = ['mdx', 'custom_edit_url'];
