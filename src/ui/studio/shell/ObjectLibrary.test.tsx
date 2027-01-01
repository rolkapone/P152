import { act, cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { bundledCatalog } from "../../../../tests/unit/helpers/bundledCatalog";
import { axeViolations, renderWithI18n } from "../../../../tests/unit/helpers/ui";
import { createSetup } from "../../../core";
import { useSceneView, useSetupDocument, useShellLayout } from "../../../state";
import { SceneOverlay } from "../scene/SceneOverlay";
import { StudioShell } from "./StudioShell";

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
    () => (++serial === invalidAt ? uuid(1) : uuid(serial)),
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

it("adds once per click, Enter or Space and keeps the selected item across panels", async () => {
  const { user, container } = await library();
  const monitor = button("Monitor");
  expect(monitor.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(2);
  await user.click(monitor);
  expect(document.activeElement).toBe(monitor);
  expect(properties().textContent).toContain("27\u00a0in (686\u00a0mm)");
  expect(live().textContent).toBe("Monitor added. 1 object on desk.");
  expect(screen.getAllByText("Fit not checked")).toHaveLength(2);
  expect(within(screen.getByRole("banner")).getByRole("status").getAttribute("aria-live")).toBe(
    "off",
  );
  await user.keyboard("{Enter}");
  expect(live().textContent).toBe("Monitor added. 2 objects on desk.");
  await user.tab();
  expect(document.activeElement).toBe(button("Keyboard"));
  await user.keyboard(" ");
  expect(document.activeElement).toBe(button("Keyboard"));
  expect(live().textContent).toBe("Keyboard added. 3 objects on desk.");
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
  expect(live().textContent).toBe("Monitor arm added. 2 objects on desk.");
});

it("reports a blocked arm without changing the setup, selection or live announcement", async () => {
  const { user } = await library();
  await user.click(button("Monitor"));
  await user.click(button("Monitor"));
  act(() => useSetupDocument.setState({ selectedId: uuid(1) }));
  const before = useSetupDocument.getState();
  const message = live().firstChild;
  await user.click(button("Monitor arm"));
  expect(screen.getByRole("alert").textContent).toBe(
    "Not enough room for the monitor arm. Clear the back edge or try a wider desk.",
  );
  expect(useSetupDocument.getState()).toBe(before);
  expect(live().firstChild).toBe(message);
});

it("reports a full monitor row without changing the selection or announcing an addition", async () => {
  const { user } = await library();
  for (const name of ["Monitor", "Keyboard", "Mouse", "PC case", "Desk mat"])
    await user.click(button(name));
  const state = useSetupDocument.getState();
  const message = live().firstChild;
  await user.click(button("Monitor"));
  expect(screen.getByRole("alert").textContent).toBe(
    "Not enough room for another monitor. Try a wider desk.",
  );
  expect(screen.queryByText("Desk mat added")).toBeNull();
  expect(useSetupDocument.getState()).toBe(state);
  expect(properties().textContent).toContain("Desk mat");
  expect(live().firstChild).toBe(message);
  expect(document.activeElement).toBe(button("Monitor"));
  await user.click(button("Mouse"));
  expect(screen.queryByRole("alert")).toBeNull();
});

it("reports no room for the PC case and keeps the selected screen", async () => {
  const { user } = await library();
  await user.click(button("Monitor"));
  await user.click(button("Monitor"));
  const state = useSetupDocument.getState();
  const message = live().firstChild;
  await user.click(button("PC case"));
  expect(screen.getByRole("alert").textContent).toBe(
    "Not enough room for the PC case. Try a wider desk.",
  );
  expect(live().firstChild).toBe(message);
  expect(useSetupDocument.getState()).toBe(state);
  expect(properties().textContent).toContain("Monitor");
  expect(document.activeElement).toBe(button("PC case"));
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
  expect(live().textContent).toBe("Keyboard added. 2 objects on desk.");
});

it("shows distinct accessory glyphs and specific refusals without changing the document", async () => {
  const { user } = await library();
  await user.click(button("Desk mat"));
  const setup = structuredClone(useSetupDocument.getState().setup!);
  setup.objects[0]!.params = { width: 1400, depth: 700, corner: 0 };
  setup.objects[0]!.transform = { x: 0, z: 0, rotationY: 0 };
  act(() => useSetupDocument.setState({ setup }));
  const before = useSetupDocument.getState();
  const glyphs = new Set<string>();
  for (const [name, noun] of [
    ["Speakers", "speakers"],
    ["Desk lamp", "desk lamp"],
    ["Controller stand", "controller stand"],
  ] as const) {
    const item = button(name);
    glyphs.add(item.querySelector("svg")!.getAttribute("class")!);
    await user.click(item);
    expect(screen.getByRole("alert").textContent).toBe(
      "Not enough room for the " + noun + ". Try a wider desk.",
    );
    expect(useSetupDocument.getState()).toBe(before);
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
  expect(live().textContent).toBe("Mouse added. 50 objects on desk. Limit of 50 objects reached.");
  const message = live().firstChild;
  for (const item of within(screen.getByRole("tabpanel")).getAllByRole("button")) {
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
