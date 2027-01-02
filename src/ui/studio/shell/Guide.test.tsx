import { act, cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { bundledCatalog } from "../../../../tests/unit/helpers/bundledCatalog";
import { renderWithI18n } from "../../../../tests/unit/helpers/ui";
import { createSetup, defaultDesk } from "../../../core";
import {
  useGuide,
  useSceneView,
  useSetupDocument,
  usePreferences,
  useShellLayout,
  replayGuide,
} from "../../../state";
import { SceneAnnouncer } from "../scene/SceneAnnouncer";
import { StudioShell } from "./StudioShell";

// Load the real module during collection like the other components. The E2E tests
// separately exercise the first network request, delay and import failure.
import "./Guide";

const catalog = bundledCatalog();
const state = useSetupDocument.getState;
const control = (name: string) => within(guide()).getByRole("button", { name });
const add = (name: string) =>
  within(screen.getByRole("tabpanel")).getByRole("button", { name: "Add " + name });
const guide = () => screen.getByRole("region", { name: "Guide" });

afterEach(() => {
  cleanup();
  useSetupDocument.setState(useSetupDocument.getInitialState(), true);
  useSceneView.setState(useSceneView.getInitialState(), true);
  useGuide.setState(useGuide.getInitialState(), true);
  usePreferences.setState(usePreferences.getInitialState(), true);
  useShellLayout.setState(useShellLayout.getInitialState(), true);
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

async function open() {
  let n = 0;
  const uuid = () => "00000000-0000-4000-8000-" + String(++n).padStart(12, "0");
  const fresh = () => ({
    ...createSetup(catalog, { id: uuid(), name: "Test", now: "2027-01-02T00:00:00Z" })!,
    desk: defaultDesk(catalog)!,
  });
  state().open(catalog, fresh(), uuid);
  useSceneView.setState({ status: "ready" });
  useGuide.setState({ phase: "welcome" });
  // jsdom has no native dialog top layer. Playwright checks inert and keyboard looping.
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true;
      },
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false;
      },
    },
  });
  renderWithI18n(
    <StudioShell files={{ fresh, read: vi.fn(), download: vi.fn() }}>
      <SceneAnnouncer />
    </StudioShell>,
  );
  // Wait for the real lazy module before querying the DOM, even on a cold coverage run.
  await act(async () => {
    await vi.dynamicImportSettled();
  });
  return userEvent.setup();
}

it("Start preserves the setup and only the real third addition advances", async () => {
  const user = await open();
  const before = state();
  const start = await screen.findByRole("button", { name: "Start with a desk" });
  expect(document.activeElement).toBe(start);
  await user.click(start);
  expect(usePreferences.getState().welcomeSeen).toBe(true);
  expect(document.activeElement).toBe(screen.getByRole("radio", { name: /Standard desk/ }));
  await user.click(control("Use this desk"));
  expect(document.activeElement).toBe(add("Monitor"));
  expect(state()).toBe(before);
  for (const name of ["Monitor", "Keyboard", "Mouse"]) await user.click(add(name));
  expect(guide().textContent).toContain("3 of 3");
  expect(document.activeElement).toBe(add("Mouse"));
  const added = state();
  expect(added.past).toHaveLength(3);
  await user.click(control("Show alerts"));
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Alerts 0" }));
  expect(guide().textContent).toContain("Everything fits");
  await user.click(control("Done"));
  expect(state()).toBe(added);
});

it("Replay on an existing setup focuses Check now without another history entry", async () => {
  const user = await open();
  await user.click(await screen.findByRole("button", { name: "Skip and explore on my own" }));
  act(() => {
    for (const kind of ["monitor", "keyboard", "mouse"] as const) state().add(kind);
  });
  const added = state();
  expect(added.past).toHaveLength(3);
  act(() => replayGuide());
  await screen.findByRole("button", { name: "Use this desk" });
  await user.click(control("Use this desk"));
  expect(document.activeElement).toBe(control("Check now"));
  await user.click(control("Exit guide"));
  expect(state()).toBe(added);
});

it("Skip leaves the desk untouched; a real overflow is also a completed guide", async () => {
  const user = await open();
  await user.click(await screen.findByRole("button", { name: "Skip and explore on my own" }));
  expect(usePreferences.getState().welcomeSeen).toBe(true);
  expect(state().past).toHaveLength(0);
  act(() => replayGuide());
  await user.click(await screen.findByRole("button", { name: "Use this desk" }));
  act(() => {
    state().add("monitor");
    state().edit({ kind: "position", x: 370, y: 570 });
    state().add("keyboard");
    state().add("monitor");
    state().edit({ kind: "position", x: 1160, y: 570 });
  });
  expect(guide().textContent).toContain("See what sticks out");
  await user.click(screen.getByRole("button", { name: "Doesn't fit · 1 issue" }));
  expect(guide().textContent).toContain("You found the limit");
  expect(screen.getByRole("article").textContent).toMatch(/Monitor 2 extends 66\smm/);
  expect(screen.getByRole("status").textContent).toMatch(/^Guide complete. Doesn't fit/);
  expect(control("Done")).toBeTruthy();
});
