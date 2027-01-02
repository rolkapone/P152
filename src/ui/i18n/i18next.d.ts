// Typed translation keys (ADR-APP-05): an unknown key does not compile.
import "i18next";
import type help from "../../locales/en/help.json";
import type { defaultNS, resources } from "./config";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: typeof defaultNS;
    resources: (typeof resources)["en"] & { help: typeof help };
    returnNull: false;
  }
}
