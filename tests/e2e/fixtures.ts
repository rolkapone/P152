import { withCspGuard } from "./helpers/csp";
import { expect, test as base } from "@playwright/test";
import { CSP } from "../../config/security-headers.mjs";

/**
 * Every E2E test imports `test` from here (SEC-03a, ADR-OPS-06 point 3): a test fails on any
 * `securitypolicyviolation` event or console error mentioning the Content Security Policy.
 * The app is served with the production headers (config/security-headers.mjs).
 */
export const test = base.extend<{ cspGuard: void }>({
  cspGuard: [
    async ({ context }, use) => {
      await withCspGuard(context, use);
    },
    { auto: true },
  ],
});

export { expect, CSP };
export type { Page } from "@playwright/test";
