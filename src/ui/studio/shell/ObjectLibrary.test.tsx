import { act, cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { bundledCatalog } from "../../../../tests/unit/helpers/bundledCatalog";
import { axeViolations, renderWithI18n } from "../../../../tests/unit/helpers/ui";
import { createSetup } from "../../../core";
import { useSceneView, useSetupDocument, useShellLayout } from "../../../state";
import { SceneOverlay } from "../scene/SceneOverlay";
import { StudioShell } from "./StudioShell";
import { objectNames } from "./objectNames";
import { createI18n } from "../../i18n/config";

const catalog = bundledCatalog();
const prefix = "00000000-0000-4000-8000-";
const uuid = (n: number) => prefix + String(n).padStart(12, "0");
const initialDocument = useSetupDocument.getState();
const initialLayout = useShellLayout.getState();
const initialView = useSceneView.getState();
afterEach(() => {
  cleanup();
  useSetupDocument.setState(initialDocument, true);
  useShellLayout.setState(initialLayout, true);
  useSceneView.setState(initialView, true);
});

const properties = () => screen.getByRole("region", { name: "Properties" });
const live = () => within(screen.getByRole("main")).getByRole("status");
const button = (name: string) => screen.getByRole("button", { name: "Add " + name });

it("reserves imported numbered names before numbering duplicate monitors and speakers", () => {
  const s = useSetupDocument.getState;
  initialDocument.open(
    catalog,
    createSetup(catalog, { id: uuid(0), name: "Test", now: "2027-01-02T00:00:00Z" })!,
    () => uuid(s().setup!.objects.length + 1),
  );
  s().add("monitor");
  s().add("speakers");
  const doc = s().setup!;
  const objects = [null, null, "Monitor 2", null, null, "Speakers 1"].map((label, i) => ({
    ...doc.objects[i < 3 ? 0 : 1]!,
    id: uuid(i + 1),
    label,
  }));
  const names = objectNames({ ...doc, objects }, catalog, createI18n().t);
  expect([...names.values()]).toEqual([
    "Monitor 1",
    "Monitor 3",
    "Monitor 2",
    "Speakers 2",
    "Speakers 3",
    "Speakers 1",
  ]);
});

async function library({ invalidAt = -1, existing = 0 } = {}) {
  const user = userEvent.setup();
  let serial = 0;
  initialDocument.open(
    catalog,
    createSetup(catalog, {
      id: uuid(0),
      name: "My desk",
      now: "2027-01-01T10:00:00.000Z",
    })!,
    // A single duplicate is retried in case an imported object already owns the ID.
    () => (++serial === invalidAt || serial === invalidAt + 1 ? uuid(1) : uuid(serial)),
  );
  for (let i = 0; i < existing; i++) initialDocument.add("mouse");
  const { container } = renderWithI18n(
    <StudioShell>
      <SceneOverlay />
    </StudioShell>,
  );
  await user.click(screen.getByRole("tab", { name: "Objects" }));
  return { user, container };
}

it("lists the whole speaker pair including spacing, toe-in and rotation", async () => {
  const { user } = await library();
  await user.click(button("Speakers"));
  const { edit } = initialDocument;
  act(() => {
    edit({ kind: "param", key: "spacing", value: 1000 });
    edit({ kind: "param", key: "toeIn", value: 0 });
  });
  const pair = screen.getByRole("button", { name: /^Speakers X/ });
  expect(pair.textContent).toContain("1150 × 200 mm");
  act(() => {
    edit({ kind: "rotation", value: 90 });
  });
  expect(pair.textContent).toContain("200 × 1150 mm");
  act(() => {
    edit({ kind: "param", key: "toeIn", value: 30 });
  });
  // 200 cos(30) + 150 sin(30), 1000 + 150 cos(30) + 200 sin(30)
  expect(pair.textContent).toContain("248 × 1230 mm");
});

it("adds once per click, Enter or Space and keeps the selected item across panels", async () => {
  const { user, container } = await library();
  const monitor = button("Monitor");
  expect(monitor.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(2);
  await user.click(monitor);
  expect(document.activeElement).toBe(monitor);
  expect(properties().textContent).toContain("27\u00a0in (686\u00a0mm)");
  expect(live().textContent).toBe("Monitor added. 1 object on desk. It fits.");
  expect(screen.getByText("Everything fits.")).toBeTruthy();
  expect(within(screen.getByRole("banner")).getByRole("button", { name: "It fits" })).toBeTruthy();
  expect(screen.getAllByRole("status")).toHaveLength(1);
  await user.keyboard("{Enter}");
  expect(live().textContent).toBe("Monitor 2 added. 2 objects on desk. It fits.");
  await user.tab();
  expect(document.activeElement).toBe(button("Keyboard"));
  await user.keyboard(" ");
  expect(document.activeElement).toBe(button("Keyboard"));
  expect(live().textContent).toBe("Keyboard added. 3 objects on desk. It fits.");
  await user.tab({ shift: true });
  expect(document.activeElement).toBe(monitor);
  await user.click(screen.getByRole("tab", { name: "Desk" }));
  await user.click(screen.getByRole("tab", { name: "Objects" }));
  expect(screen.getByText("3 objects on desk")).toBeTruthy();
  expect(properties().textContent).toContain("Keyboard");
  expect(screen.queryByText("Keyboard added")).toBeNull();
  expect(await axeViolations(container)).toEqual([]);
});

it("distinguishes the monitor arm from a standing monitor by its glyph", async () => {
  await library();
  const screenIcon = button("Monitor").querySelector("svg")!;
  const armIcon = button("Monitor arm").querySelector("svg")!;
  expect(armIcon.getAttribute("class")).not.toBe(screenIcon.getAttribute("class"));
});

it("adds the arm and mounts the selected monitor in one document change", async () => {
  const { user } = await library();
  await user.click(button("Monitor"));
  const updates: string[] = [];
  const stop = useSetupDocument.subscribe(({ setup }) => {
    updates.push(setup!.objects[0]!.mount?.parentId ?? "empty");
  });
  await user.click(button("Monitor arm"));
  stop();
  expect(updates).toEqual([uuid(2)]);
  expect(useSetupDocument.getState().selectedId).toBe(uuid(2));
  expect(live().textContent).toBe("Monitor arm added. 2 objects on desk. It fits.");
});

it.each([
  { items: ["Monitor", "Monitor"], name: "Monitor arm", label: "Monitor arm" },
  {
    items: ["Monitor", "Keyboard", "Mouse", "PC case", "Desk mat"],
    name: "Monitor",
    label: "Monitor 2",
  },
  { items: ["Monitor", "Monitor"], name: "PC case", label: "PC case" },
])("places and selects $name even on a blocked row", async ({ items, name, label }) => {
  const { user } = await library();
  for (const item of items) await user.click(button(item));
  if (name === "Monitor arm") act(() => initialDocument.select(uuid(1)));
  const message = live().firstChild;
  await user.click(button(name));
  const state = useSetupDocument.getState();
  expect(state.setup!.objects).toHaveLength(items.length + 1);
  expect(state.selectedId).toBe(uuid(items.length + 1));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(properties().textContent).toContain(label);
  expect(live().firstChild).not.toBe(message);
  expect(live().textContent).toContain(
    label + " added. " + (items.length + 1) + " objects on desk.",
  );
  expect(document.activeElement).toBe(button(name));
  expect(screen.getAllByRole("article").length).toBeGreaterThan(0);
});

it("replaces the confirmation by one local alert, then retries from the same button", async () => {
  const { user } = await library({ invalidAt: 2 });
  await user.click(button("Monitor"));
  const state = useSetupDocument.getState();
  const message = live().firstChild;
  const keyboard = button("Keyboard");
  await user.click(keyboard);
  expect(screen.getByRole("alert").textContent).toBe("Couldn’t add Keyboard. Try again.");
  expect(screen.queryByText("Monitor added")).toBeNull();
  expect(live().firstChild).toBe(message);
  expect(useSetupDocument.getState()).toBe(state);
  expect(properties().textContent).toContain("Monitor");
  expect(document.activeElement).toBe(keyboard);
  await user.keyboard("{Enter}");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(live().textContent).toBe("Keyboard added. 2 objects on desk. It fits.");
});

it("shows distinct accessory glyphs and adds each accessory on a full-size mat", async () => {
  const { user } = await library();
  await user.click(button("Desk mat"));
  const setup = structuredClone(useSetupDocument.getState().setup!);
  setup.objects[0]!.params = { width: 1400, depth: 700, corner: 0 };
  setup.objects[0]!.transform = { x: 0, z: 0, rotationY: 0 };
  act(() => useSetupDocument.setState({ setup }));
  const glyphs = new Set<string>();
  for (const name of ["Speakers", "Desk lamp", "Controller stand"]) {
    const item = button(name);
    glyphs.add(item.querySelector("svg")!.getAttribute("class")!);
    await user.click(item);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(properties().textContent).toContain(name);
    expect(useSetupDocument.getState().setup!.objects).toHaveLength(1 + glyphs.size);
    expect(live().textContent).toContain(name + " added.");
  }
  expect(glyphs.size).toBe(3);
});

it("keeps all nine buttons focusable with a shared explanation and refuses any 51st action", async () => {
  const { user } = await library({ existing: 49 });
  const mouse = button("Mouse");
  await user.click(mouse);
  const state = useSetupDocument.getState();
  expect(document.activeElement).toBe(mouse);
  const limit = screen.getByText("Limit of 50 objects reached.");
  expect(screen.queryByText("Mouse added")).toBeNull();
  expect(live().textContent).toBe(
    "Mouse 50 added. 50 objects on desk. Limit of 50 objects reached. It fits.",
  );
  const message = live().firstChild;
  const buttons = within(screen.getByRole("tabpanel")).getAllByRole("button", {
    name: /^Add (?!an object)/,
  });
  expect(buttons).toHaveLength(9);
  for (const item of buttons) {
    expect(item.getAttribute("aria-disabled")).toBe("true");
    expect(item.getAttribute("aria-describedby")).toBe(limit.id);
    await user.click(item);
    expect(document.activeElement).toBe(item);
    await user.keyboard("{Enter} ");
    expect(useSetupDocument.getState()).toBe(state);
    expect(live().firstChild).toBe(message);
  }
});

it("does not move focus into a covered scene error, and reveals it when the drawer closes", async () => {
  const { user } = await library();
  act(() => {
    useShellLayout.getState().setNarrow(true);
  });
  const toggle = screen.getByRole("button", { name: "Desk and objects panel" });
  await user.click(toggle);
  const mat = button("Desk mat");
  await user.click(mat);
  act(() => useSceneView.getState().setStatus("contextLost"));
  expect(document.activeElement).toBe(mat);
  expect(screen.getByRole("alert", { hidden: true }).closest("[inert]")).toBeTruthy();
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(toggle);
  expect(screen.getByRole("alert").closest("[inert]")).toBeNull();
  expect(useSetupDocument.getState().selectedId).toBe(uuid(1));
});

it("keeps the active row and its shortcuts when the catalogue is folded", async () => {
  const { user } = await library();
  await user.click(button("Monitor"));
  await user.click(button("Monitor"));
  const first = screen.getByRole("button", { name: /^Monitor 1 X/ });
  await user.click(button("an object"));
  expect(screen.queryByRole("button", { name: "Add Monitor" })).toBeNull();
  await user.tab();
  expect(document.activeElement).toBe(first);
  await user.keyboard("{Enter}");
  expect(first.getAttribute("aria-pressed")).toBe("true");
  const current = useSetupDocument.getState;
  const x = current().setup!.objects[0]!.transform.x;
  await user.keyboard("{Shift>}r{/Shift}{ArrowLeft}{Control>}{ArrowRight}d{/Control}");
  expect(current().setup!.objects[0]!.transform).toMatchObject({ x: x - 10 + 100, rotationY: 15 });
  expect(current().setup!.objects.length).toBe(2);
  await user.keyboard("{Escape}");
  expect(current().selectedId).toBeNull();
  await user.keyboard(" {Delete}");
  expect(current().setup!.objects.length).toBe(1);
  expect(screen.getByRole("button", { name: /^Monitor X/ })).toBeTruthy();
});
