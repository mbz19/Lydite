/**
 * Sub-path the site is served under. Empty for Cloudflare Pages and local builds (served at the domain root);
 * `/Lydite` for the GitHub Pages build (https://mbz19.github.io/Lydite/), set by .github/workflows/pages.yml through
 * NEXT_PUBLIC_BASE_PATH. next.config.ts passes it to Next, so <Link>, /_next assets and file-based icons get it
 * automatically. Anything else that writes a root-relative URL by hand (raw <a>, <img>, fetch, runtime imports)
 * must go through `withBase`.
 */
export const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/$/, '');

/** Prefixes a root-relative path ("/x") with the base path. Leaves absolute URLs, "//host", "#x" and "mailto:" alone. */
export function withBase(path: string): string {
  return path.startsWith('/') && !path.startsWith('//') ? `${basePath}${path}` : path;
}
