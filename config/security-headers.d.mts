import type { Plugin } from "vite";

export const CSP_DIRECTIVES: Readonly<Record<string, readonly string[]>>;
export const CSP: string;
export const SECURITY_HEADERS: Readonly<Record<string, string>>;
export const CACHE_RULES: ReadonlyArray<readonly [string, Readonly<Record<string, string>>]>;
export function headersForPath(path: string, preview?: boolean): Record<string, string>;
export function renderHeadersFile(preview?: boolean): string;
export function securityHeadersPlugin(): Plugin;
