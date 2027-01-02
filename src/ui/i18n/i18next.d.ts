// Typed translation keys (ADR-APP-05): an unknown key does not compile.
import "i18next";
import type dock from "../../locales/en/dock.json";
import type guide from "../../locales/en/guide.json";
import type help from "../../locales/en/help.json";
import type { defaultNS, resources } from "./config";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: typeof defaultNS;
    resources: (typeof resources)["en"] & {
      dock: typeof dock;
      help: typeof help;
      guide: typeof guide;
    };
    returnNull: false;
  }
}
