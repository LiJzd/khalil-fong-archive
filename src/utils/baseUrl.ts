/// <reference types="vite/client" />
/**
 * Subpath-safe asset & SPA route URL helpers so the app works identically on:
 * - Local dev / root domains (`VITE_BASE_PATH='/'`)
 * - GitHub Pages project sites (`VITE_BASE_PATH='/khalil-fong-archive/'`)
 */
const RAW_BASE = import.meta.env.BASE_URL || '/';
export const BASE_PREFIX = RAW_BASE.replace(/\/+$/, '');

export function assetUrl(path: string): string {
  if (!path) return path;
  if (/^(?:https?:|data:|blob:)/i.test(path)) return path;
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${BASE_PREFIX}${clean}`;
}

export function routeToUrl(route: string): string {
  const clean = route.startsWith('/') ? route : `/${route}`;
  if (clean === '/') {
    return BASE_PREFIX ? `${BASE_PREFIX}/` : '/';
  }
  return `${BASE_PREFIX}${clean}`;
}

export function urlToRoute(pathname: string): string {
  let p = pathname || '/';
  if (BASE_PREFIX && (p === BASE_PREFIX || p.startsWith(`${BASE_PREFIX}/`))) {
    p = p.slice(BASE_PREFIX.length) || '/';
  }
  const normalized = p.replace(/\/+$/, '') || '/';
  return normalized.startsWith('/') ? normalized : `/${normalized}`;
}
