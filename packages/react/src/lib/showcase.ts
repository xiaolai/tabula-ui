export const SHOWCASE_PATH = "/__ui-components";

function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47 /* / */) {
    end -= 1;
  }
  return end === value.length ? value : value.slice(0, end);
}

/**
 * Pure boot-gate predicate evaluated BEFORE mounting router, auth, or any API client.
 * Zero API requests when rendering the standalone showcase route.
 */
export function isUiComponentsShowcase(pathname: string, hash?: string): boolean {
  if (stripTrailingSlashes(pathname) === SHOWCASE_PATH) return true;
  if (typeof hash === "string") {
    const cleanHash = hash.startsWith("#") ? hash.slice(1) : hash;
    if (stripTrailingSlashes(cleanHash) === SHOWCASE_PATH) {
      return true;
    }
  }
  return false;
}
