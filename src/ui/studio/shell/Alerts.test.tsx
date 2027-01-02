import { act, cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { bundledCatalog } from "../../../../tests/unit/helpers/bundledCatalog";
import { renderWithI18n } from "../../../../tests/unit/helpers/ui";
import { createSetup, type ObjectSpec } from "../../../core";
import { documentFit, useSetupDocument, useShellLayout, useSceneView } from "../../../state";
import { SceneAnnouncer } from "../scene/SceneAnnouncer";
import { Alerts } from "./Alerts";
import { HistoryButtons } from "./HistoryButtons";
import { StudioShell } from "./StudioShell";

const catalog = bundledCatalog();
const initial = useSetupDocument.getState();
const layout = useShellLayout.getState();
const state = useSetupDocument.getState;
const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
afterEach(() => {
  cleanup();
  useSetupDocument.setState(initial, true);
  useShellLayout.setState(layout, true);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function open(width = 1000) {
  let n = 0;
  initial.open(
    catalog,
    createSetup(catalog, { name: "Test", id: id(0), now: "2027-01-02T10:00:00.000Z" })!,
    () => id(++n),
  );
  initial.chooseDesk("desk.rect/compact");
  if (width !== 1000) {
    initial.chooseDesk("custom");
    initial.resizeDesk("width", width);
  }
}
function add(type: ObjectSpec["type"], x: number, y: number) {
  expect(initial.add(type)).toBe("added");
  expect(initial.edit({ kind: "position", x, y })).toBe(true);
}
function render() {
  renderWithI18n(
    <StudioShell>
      <SceneAnnouncer />
    </StudioShell>,
  );
  return userEvent.setup();
}

it("groups sides before pairs on the later object, counts findings and frames both IDs", async () => {
  open();
  add("keyboard", 760, 180);
  add("pc-case", 950, 100);
  initial.select(null);
  const frame = vi.spyOn(useSceneView.getState(), "showArea");
  const user = render();
  // Case overhangs 950 + 105 - 1000 and 210 - 100. The two half widths total 325, centres are 190 apart.
  expect(screen.getByRole("button", { name: "Doesn't fit · 3 issues" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Alerts 4" })).toBeTruthy();
  const cards = screen.getAllByRole("article");
  expect(cards).toHaveLength(2);
  expect(cards[0]!.textContent).toMatch(/Doesn't fit.*55\smm.*right.*110\smm.*front.*135\smm/);
  expect(cards[1]!.textContent).toMatch(/Warning.*0\smm/);
  const show = within(cards[0]!).getByRole("button", { name: "Show PC case" });
  const report = documentFit(state());
  await user.click(show);
  expect(state().selectedId).toBe(id(2));
  expect(frame).toHaveBeenCalledWith([id(2), id(1)]);
  expect(documentFit(state())).toBe(report);
});

it("announces a single revision, focuses Undo then the exact restored fix", async () => {
  open();
  add("monitor", 320, 465);
  useShellLayout.getState().closePanel("right");
  const user = render();
  const live = screen.getByRole("status");
  const messages: string[] = [];
  const observer = new MutationObserver((records) => {
    for (const r of records)
      for (const child of r.addedNodes) messages.push(child.textContent ?? "");
  });
  observer.observe(live, { childList: true });
  act(() => {
    initial.add("monitor");
  });
  const before = documentFit(state());
  expect(before.verdict).toEqual({ status: "doesntFit", count: 1 });
  expect(useShellLayout.getState().rightOpen).toBe(false);
  await user.click(screen.getByRole("button", { name: "Doesn't fit · 1 issue" }));
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Alerts 3" }));
  const name = /^Center two 21.5 in monitors/;
  await user.click(await screen.findByRole("button", { name }));
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Undo" }));
  expect(documentFit(state()).alerts).toMatchObject([
    { code: "viewingDistance", mm: 445 },
    { code: "viewingDistance", mm: 445 },
  ]);
  await user.keyboard("{Enter}");
  expect(document.activeElement).toBe(screen.getByRole("button", { name }));
  expect(documentFit(state())).toBe(before);
  observer.disconnect();
  expect(messages).toEqual([
    "Monitor 2 added. 2 objects on desk. Doesn't fit · 1 issue.",
    "Both monitors centered at 21.5 in each. It fits.",
    "Undone. Center two 21.5 in monitors. Doesn't fit · 1 issue.",
  ]);
});

it("names the affected monitor in both history controls and the stand undo announcement", async () => {
  open(1600);
  initial.resizeDesk("depth", 550);
  add("monitor", 400, 420);
  add("monitor", 1200, 420);
  initial.edit({ kind: "param", key: "standBaseD", value: 260 });
  add("keyboard", 1200, 180);
  initial.edit({ kind: "rotation", value: 352 });
  useShellLayout.getState().openPanel("right");
  renderWithI18n(
    <>
      <HistoryButtons />
      <Alerts titleId="alerts" />
      <SceneAnnouncer />
    </>,
  );
  const user = userEvent.setup();
  // Keyboard spans 440 sin(8°) + 140 cos(8°) ≈ 199.87 mm. 550 - 100 - 199.87 → 250.
  const shrink = await screen.findByRole("button", { name: /^Set stand depth to 250\smm/ });
  expect(shrink.textContent).toContain("Monitor 2");
  await user.click(shrink);
  const action = "Set Monitor 2 base depth to 250 mm";
  expect(screen.getByRole("button", { name: "Undo " + action })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Undo" }));
  expect(screen.getByRole("button", { name: "Redo " + action })).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe(
    "Undone. " + action + ". Doesn't fit · 1 issue.",
  );
});

it("keeps Show alone when even the smallest panel exceeds the last 205 mm", async () => {
  open(2400);
  for (const x of [320, 945, 1570, 2195]) add("monitor", x, 465);
  renderWithI18n(<Alerts titleId="alerts" />);
  const card = within(screen.getAllByRole("article")[0]!);
  expect(await card.findByText(/maximum width of 2400\smm/)).toBeTruthy();
  expect(card.getByText(/101\smm/)).toBeTruthy();
  expect(card.getAllByRole("button")).toEqual([
    card.getByRole("button", { name: "Show Monitor 4" }),
  ]);
});

it("only checks visible findings at rest and leaves focus alone", async () => {
  open();
  add("mousepad", 500, 300);
  initial.edit({ kind: "param", key: "depth", value: 500 });
  add("keyboard", 500, 150);
  const callbacks = new Map<Element, () => void>();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      element?: Element;
      private receive: (entries: { isIntersecting: boolean }[]) => void;
      constructor(receive: (entries: { isIntersecting: boolean }[]) => void) {
        this.receive = receive;
      }
      observe(el: Element) {
        this.element = el;
        callbacks.set(el, () => this.receive([{ isIntersecting: true }]));
      }
      disconnect() {
        if (this.element) callbacks.delete(this.element);
      }
    },
  );
  const { container } = renderWithI18n(<Alerts titleId="alerts" />);
  const [keyboard, desk] = screen.getAllByRole("article");
  const show = within(keyboard!).getByRole("button", { name: "Show Keyboard" });
  show.focus();
  expect(container.querySelector("[data-fix]")).toBeNull();
  const reveal = (card: Element) => {
    const entry = [...callbacks].find(([el]) => card.contains(el));
    entry![1]();
  };
  reveal(keyboard!);
  await within(keyboard!).findByRole("button", { name: /Move Keyboard back 70/ });
  expect(desk!.querySelector("[data-fix]")).toBeNull();
  act(() => initial.previewEdit({ kind: "x", value: 520 }));
  expect(callbacks.size).toBe(0);
  expect(desk!.querySelector("[data-fix]")).toBeNull();
  act(() => initial.previewEdit(null));
  reveal(desk!);
  await within(desk!).findByRole("button", { name: /Set desk width to 1080/ });
  expect(document.activeElement).toBe(show);
});
