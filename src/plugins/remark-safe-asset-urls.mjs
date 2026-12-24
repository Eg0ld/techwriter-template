// A remark plugin that stops a page's image and file links from becoming code.
//
// Docusaurus turns a local image, and a link to a local file that is not a page
// (a .pdf, a .zip, anything under @site/), into a require() call that the
// bundler runs at build time. The URL goes into that call without the escaping
// the bundler and the generated JavaScript need: "!" names a loader, so a page
// could have another page run as code, and "?", "#" and "\" reach the generated
// module as written. A path can also reach files outside the site.
//
// This plugin runs before Docusaurus's own (beforeDefaultRemarkPlugins) and
// stops the build when such a URL is not a plain path to a file inside the
// docs or static folders. Links to pages, routes and other sites are not
// touched. The agent gate refuses these URLs in the agent's pages as well.
import path from 'node:path';

// A decoded path may hold letters, digits, spaces and . _ ~ / - only.
const SAFE_PATH = /^[\p{L}\p{N} ._~/-]+$/u;
// A fragment may hold letters, digits and . _ = - only.
const SAFE_FRAGMENT = /^[\p{L}\p{N}._=-]*$/u;
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const PAGE = /\.(?:mdx?|html)$/i;

/** Why a URL would be unsafe as an asset, or null when it is fine. */
export function assetUrlProblem(url, {kind, pageFile, roots}) {
  if (!url || SCHEME.test(url) || url.startsWith('//') || url.startsWith('#')) {
    return null; // another site, a pathname:// escape, or an anchor on this page
  }
  const hashAt = url.indexOf('#');
  const rawPath = hashAt === -1 ? url : url.slice(0, hashAt);
  const fragment = hashAt === -1 ? '' : url.slice(hashAt + 1);
  const site = rawPath.startsWith('@site/');
  // Docusaurus decides by the path without its ?query, so this does too.
  const pathOnly = rawPath.split('?')[0];
  const asset = kind === 'image' || site || (path.extname(pathOnly) !== '' && !PAGE.test(pathOnly));
  if (!asset) {
    return null; // a page or a route: Docusaurus resolves it, nothing is required
  }
  if (rawPath.includes('?') || rawPath.includes('\\') || rawPath.includes('!')) {
    return 'it contains "?", "!" or a backslash';
  }
  let decoded;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return 'it is not a valid URL';
  }
  if (!SAFE_PATH.test(site ? decoded.slice('@site/'.length) : decoded)) {
    return 'its path may hold only letters, digits, spaces and . _ ~ / -';
  }
  if (!SAFE_FRAGMENT.test(fragment)) {
    return 'its #fragment may hold only letters, digits and . _ = -';
  }
  if (site) {
    return 'an @site/ path can reach any file in the repository';
  }
  const target = decoded.startsWith('/')
    ? roots.static.map((dir) => path.join(dir, decoded))
    : [path.resolve(path.dirname(pageFile), decoded)];
  const inside = (file) =>
    [roots.docs, ...roots.static].some((dir) => file === dir || file.startsWith(dir + path.sep));
  if (!target.every(inside)) {
    return 'it points outside the docs and static folders';
  }
  return null;
}

/**
 * @param {{docs?: string, static?: string[]}} [options] folders assets may come
 *   from; default docs/ and static/ under the folder the build runs in.
 */
export default function remarkSafeAssetUrls(options = {}) {
  return (tree, file) => {
    const cwd = file?.cwd ?? process.cwd();
    const roots = {
      docs: path.resolve(cwd, options.docs ?? 'docs'),
      static: (options.static ?? ['static']).map((dir) => path.resolve(cwd, dir)),
    };
    const pageFile = file?.path ? path.resolve(cwd, file.path) : path.join(roots.docs, 'page.md');
    const visit = (node) => {
      if ((node.type === 'image' || node.type === 'link') && typeof node.url === 'string') {
        const problem = assetUrlProblem(node.url, {kind: node.type, pageFile, roots});
        if (problem) {
          const where = node.position?.start ? `:${node.position.start.line}` : '';
          throw new Error(
            `${path.relative(cwd, pageFile)}${where}: the ${node.type} URL ${JSON.stringify(node.url)} ` +
              `is not accepted, because ${problem}. Use a plain path to a file in docs/ or static/.`,
          );
        }
      }
      if (Array.isArray(node.children)) node.children.forEach(visit);
    };
    visit(tree);
  };
}
