import { expect, type BrowserContext, type Page } from "@playwright/test";

/** Install before the first navigation, including for the worker warm-up. */
export async function withCspGuard(context: BrowserContext, run: () => Promise<void>) {
  const violations: string[] = [];
  await context.exposeFunction("__reportCspViolation", (detail: string) => {
    violations.push(`securitypolicyviolation: ${detail}`);
  });
  await context.addInitScript(() => {
    window.addEventListener(
      "securitypolicyviolation",
      (e) => {
        const report = (window as unknown as { __reportCspViolation?: (d: string) => void })
          .__reportCspViolation;
        report?.(
          `${e.violatedDirective} blocked ${e.blockedURI || "inline"} (${e.sourceFile}:${e.lineNumber})`,
        );
      },
      true,
    );
  });
  context.on("console", (msg) => {
    if (
      msg.type() === "error" &&
      /content[- ]security[- ]policy|\bcsp\b|refused to (apply|load|execute|connect|create)/i.test(
        msg.text(),
      )
    ) {
      violations.push(`console: ${msg.text()}`);
    }
  });
  await run();
  expect(violations, "CSP violations").toEqual([]);
}

export async function provokeCsp(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        document.addEventListener("securitypolicyviolation", () => resolve(), { once: true });
        const script = document.createElement("script");
        script.textContent = "document.documentElement.dataset.inlineRan = ''";
        document.head.append(script);
        // Inline scripts run synchronously on insertion: no event will come if the CSP let it pass.
        if ("inlineRan" in document.documentElement.dataset) reject(new Error("inline script ran"));
      }),
  );
}
