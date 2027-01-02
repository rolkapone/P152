// Parser-blocking, before styles and the application module. Keep in sync with
// localPreferences.ts. The application takes over once the module is ready.
try {
  const root = globalThis.document.documentElement;
  const theme = globalThis.localStorage.getItem("p152:v1:pref:theme");
  const opaque = globalThis.localStorage.getItem("p152:v1:pref:reduceTransparency");
  if (theme === "light" || theme === "dark") root.dataset.theme = theme;
  if (opaque === "1") root.classList.add("no-glass");
} catch {
  // Storage disabled. CSS follows the system.
}
