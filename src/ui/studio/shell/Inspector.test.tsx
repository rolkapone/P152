import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { bundledCatalog } from "../../../../tests/unit/helpers/bundledCatalog";
import { axeViolations, renderWithI18n } from "../../../../tests/unit/helpers/ui";
import { createSetup, type ObjectSpec } from "../../../core";
import {
  prepareMove,
  connectSceneDesk,
  createSceneDeskStore,
  useSetupDocument,
  useShellLayout,
} from "../../../state";
import { SceneAnnouncer } from "../scene/SceneAnnouncer";
import { StudioShell } from "./StudioShell";

const catalog = bundledCatalog();
const initial = useSetupDocument.getState();
const layout = useShellLayout.getState();
const id = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const state = useSetupDocument.getState;
const scene = createSceneDeskStore();
let disconnect: () => void;
afterEach(() => {
  cleanup();
  disconnect();
  useSetupDocument.setState(initial, true);
  useShellLayout.setState(layout, true);
});
async function open(...types: ObjectSpec["type"][]) {
  let n = 0;
  initial.open(
    catalog,
    createSetup(catalog, { id: id(0), now: "2027-01-01T10:00:00.000Z", name: "Desk" })!,
    () => id(++n),
  );
  types.forEach((type) => expect(initial.add(type)).toBe("added"));
  disconnect = connectSceneDesk(useSetupDocument, scene);
  const { container } = renderWithI18n(
    <StudioShell>
      <SceneAnnouncer />
    </StudioShell>,
  );
  if (types.length) await panel().findByRole("spinbutton", { name: "X mm" });
  return { user: userEvent.setup(), container };
}
const panel = () => within(screen.getByRole("region", { name: "Properties" }));
const field = (name: string) => panel().getByRole<HTMLInputElement>("spinbutton", { name });
const list = (name = "Selected item") => panel().getByRole<HTMLSelectElement>("combobox", { name });
const labels = (name?: string) => Array.from(list(name).options, (o) => o.text);
function type(input: HTMLInputElement, value: string) {
  act(() => input.focus());
  fireEvent.change(input, { target: { value } });
}

it.each([
  [
    "speakers",
    "150 × 200 × 260 mm",
    [
      ["Spacing mm", 400, 1600],
      ["Toe-in °", 0, 30],
      ["Width mm", 90, 250],
      ["Height mm", 150, 400],
      ["Depth mm", 110, 300],
    ],
  ],
  [
    "lamp",
    "160 × 160 × 450 mm",
    [
      ["Height mm", 300, 650],
      ["Reach mm", 0, 500],
      ["Base diameter mm", 100, 220],
      ["Head diameter mm", 80, 220],
    ],
  ],
  [
    "controller-stand",
    "110 × 100 × 150 mm",
    [
      ["Width mm", 80, 200],
      ["Height mm", 100, 260],
      ["Depth mm", 80, 180],
    ],
  ],
] as const)(
  "shows %s dimensions, field order and inclusive catalog limits",
  async (kind, summary, expected) => {
    await open(kind);
    expect(panel().getByText(summary)).toBeTruthy();
    const inputs = panel().getAllByRole("spinbutton").slice(3);
    expect(inputs).toHaveLength(expected.length);
    expected.forEach(([label, min, max], i) => {
      const input = field(label);
      expect(inputs[i]).toBe(input);
      expect(input.getAttribute("aria-valuemin")).toBe(String(min));
      expect(input.getAttribute("aria-valuemax")).toBe(String(max));
      for (const n of [min, max]) {
        type(input, String(n));
        fireEvent.keyDown(input, { key: "Enter" });
        expect(input.value).toBe(String(n));
        expect(input.getAttribute("aria-invalid")).toBe("false");
      }
      const saved = state().setup;
      type(input, String(max + 1));
      fireEvent.keyDown(input, { key: "Enter" });
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(state().setup).toBe(saved);
      fireEvent.keyDown(input, { key: "Escape" });
    });
  },
);

it("updates both cabinet parameters while summarizing just one cabinet", async () => {
  const { user } = await open("speakers");
  type(field("Spacing mm"), "905");
  await user.keyboard("{Enter}");
  expect(panel().getByRole("alert").textContent).toBe("Use increments of 10 mm.");
  await user.keyboard("{Escape}");
  type(field("Spacing mm"), "900");
  await user.tab();
  await user.keyboard("{ArrowDown}");
  expect(scene.getState().objects[0]!.spec).toMatchObject({ spacingMm: 900, toeInDeg: 11 });
  expect(panel().getByText("150 × 200 × 260 mm")).toBeTruthy();
});

it.each([
  ["lamp", "Light", "on", "Off", "On", true],
  ["controller-stand", "Show controller", "showController", "Yes", "No", false],
] as const)(
  "writes the %s choice as a boolean and exposes only rendered settings",
  async (kind, label, key, initialLabel, next, value) => {
    const { user, container } = await open(kind);
    const choice = list(label);
    expect(choice.selectedOptions[0]!.text).toBe(initialLabel);
    expect(panel().queryByText(/color temperature/i)).toBeNull();
    await user.selectOptions(choice, next);
    expect(state().setup!.objects[0]!.params[key]).toBe(value);
    expect(scene.getState().objects[0]!.spec).toMatchObject({ [key]: value });
    expect(panel().queryByText(/color temperature/i)).toBeNull();
    expect(await axeViolations(container)).toEqual([]);
  },
);

it("Escape cancels a placement preview without protecting the monitor from automatic layout", async () => {
  const { user } = await open("monitor");
  type(field("X mm"), "703");
  expect(scene.getState().objects[0]!.transform.x).toBe(3);
  await user.keyboard("{Escape}");
  act(() => {
    expect(initial.add("monitor")).toBe("added");
  });
  expect(state().setup!.objects.map((o) => Math.round(o.transform.x))).toEqual([-266, 356]);
});

it("UX-1 shows only the model and summary until the first addition", async () => {
  await open();
  expect(panel().getByText("Standard desk")).toBeTruthy();
  expect(panel().getByText("1400 × 700 × 740 mm")).toBeTruthy();
  expect(panel().queryByRole("combobox")).toBeNull();
});

it("UX-1/4 orders and numbers objects, keeps selection, drops drafts without stealing focus", async () => {
  const { user } = await open("monitor", "monitor");
  expect(labels()).toEqual(["Standard desk", "Monitor 1", "Monitor 2"]);
  expect(list().value).toBe(id(2));
  type(field("Panel depth mm"), "55");
  act(() => initial.select(id(1)));
  expect(field("Panel depth mm").value).toBe("40");
  expect(scene.getState().objects[1]!.spec).toMatchObject({ panel: { thicknessMm: 40 } });
  type(field("Panel depth mm"), "90");
  await user.keyboard("{Enter}");
  await user.selectOptions(list(), id(2));
  expect(panel().queryByRole("alert")).toBeNull();
  expect(field("Panel depth mm").value).toBe("40");
  await user.click(screen.getByRole("tab", { name: "Objects" }));
  const toggle = screen.getByRole("button", { name: "Properties and alerts panel" });
  await user.click(toggle);
  await user.click(toggle);
  expect(list().value).toBe(id(2));
  act(() => initial.select(null));
  expect(document.activeElement).toBe(toggle);
  expect(list().value).toBe("");
  expect(panel().queryByRole("spinbutton")).toBeNull();
  const before = state();
  act(() => initial.select(id(99)));
  expect(state()).toBe(before);
});

it("UX-2/7/9 follows the native tab order, converts X/Y exactly and preserves negative source rotation until edited", async () => {
  const { user } = await open("keyboard");
  const setup = state().setup!;
  const item = setup.objects[0]!;
  act(() =>
    useSetupDocument.setState({
      setup: { ...setup, objects: [{ ...item, transform: { ...item.transform, rotationY: -90 } }] },
    }),
  );
  const rotation = field("Rotation °");
  expect(rotation.value).toBe("90");
  act(() => list().focus());
  await user.tab();
  expect(document.activeElement).toBe(field("X mm"));
  type(field("X mm"), "703");
  await user.tab();
  expect(document.activeElement).toBe(field("Y mm"));
  type(field("Y mm"), "211");
  await user.tab();
  expect(document.activeElement).toBe(rotation);
  expect(state().setup!.objects[0]!.transform).toEqual({ x: 3, z: 139, rotationY: -90 });
  type(rotation, "360");
  await user.keyboard("{Enter}");
  expect(panel().getByRole("alert").textContent).toBe("Enter a rotation between 0° and 359°.");
  await user.keyboard("{Escape}{Home}{ArrowUp}{Control>}{ArrowUp}{/Control}");
  expect(rotation.value).toBe("11");
  await user.keyboard("{End}");
  expect(rotation.value).toBe("359");
  type(rotation, "90");
  await user.tab();
  expect(document.activeElement).toBe(list("Format"));
  expect(scene.getState().objects[0]!.transform).toEqual({ x: 3, z: 139, rotationY: 270 });
  await user.tab({ shift: true });
  expect(document.activeElement).toBe(rotation);
  expect(panel().getByText("440 × 140 × 28 mm")).toBeTruthy();
  await user.selectOptions(list("Format"), "tkl");
  expect(panel().getByText("360 × 140 × 28 mm")).toBeTruthy();
});

it("UX-3/7 previews the scene and summary separately and commits once", async () => {
  const { user, container } = await open("monitor");
  const input = field("Diagonal in");
  expect(input.getAttribute("aria-valuemin")).toBe("19");
  expect(input.getAttribute("aria-valuemax")).toBe("49");
  const commits = vi.fn();
  const stop = useSetupDocument.subscribe((next, prev) => {
    if (next.setup !== prev.setup) commits();
  });
  type(input, "28,5");
  expect(input.value).toBe("28,5");
  expect(input.getAttribute("aria-valuenow")).toBe("28.5");
  expect(document.getElementById(input.getAttribute("aria-describedby")!)?.textContent).toMatch(
    /724\smm/,
  );
  expect(panel().getByText("28.5 in (724 mm)")).toBeTruthy();
  expect(scene.getState().objects[0]!.spec).toMatchObject({ diagonalIn: 28.5 });
  await user.keyboard("{Escape}");
  expect(input.value).toBe("27");
  expect(document.activeElement).toBe(input);
  expect(scene.getState().objects[0]!.spec).toMatchObject({ diagonalIn: 27 });
  expect(commits).not.toHaveBeenCalled();
  type(input, "29.5");
  await user.keyboard("{Enter}");
  expect(state().setup!.objects[0]!.params["diagonalIn"]).toBe(29.5);
  expect(commits).toHaveBeenCalledTimes(1);
  stop();
  expect(await axeViolations(container)).toEqual([]);
});

it("UX-4/7 rejects incomplete, textual, off-step and out-of-range drafts; first Tab returns focus once", async () => {
  const { user, container } = await open("monitor");
  const depth = field("Panel depth mm");
  const before = state().setup;
  for (const [text, message] of [
    ["", "Enter a value."],
    ["abc", "Enter a panel depth between 15 and 80 mm."],
    ["40.5", "Use increments of 1 mm."],
    ["90", "Enter a panel depth between 15 and 80 mm."],
  ] as const) {
    type(depth, "55");
    type(depth, text);
    await user.keyboard("{Enter}");
    expect(state().setup).toBe(before);
    expect(scene.getState().objects[0]!.spec).toMatchObject({ panel: { thicknessMm: 40 } });
    expect(depth.value).toBe(text);
    expect(document.activeElement).toBe(depth);
    const error = panel().getByRole("alert");
    expect(error.textContent).toBe(message);
    expect(depth.getAttribute("aria-describedby")?.split(" ")).toContain(error.id);
    expect(depth.getAttribute("aria-invalid")).toBe("true");
    await user.keyboard("{ArrowDown}");
    expect(depth.value).toBe(text);
    await user.keyboard("{Escape}");
    expect(depth.value).toBe("40");
    expect(panel().queryByRole("alert")).toBeNull();
  }
  type(depth, "90");
  await user.tab();
  expect(document.activeElement).toBe(depth);
  expect(await axeViolations(container)).toEqual([]);
  await user.tab();
  expect(document.activeElement).toBe(field("Base width mm"));
  type(depth, "15");
  await user.tab();
  expect(panel().queryByRole("alert")).toBeNull();
  expect(state().setup!.objects[0]!.params["depth"]).toBe(15);
  type(depth, "80");
  await user.keyboard("{Enter}");
  expect(
    panel().getByRole<HTMLButtonElement>("button", { name: /increase panel depth/i }).disabled,
  ).toBe(true);
  type(depth, "81");
  act(() => field("Base depth mm").focus());
  await Promise.resolve();
  expect(document.activeElement).toBe(depth);
  await user.tab();
  expect(document.activeElement).toBe(field("Base width mm"));
});

it("UX-5 combines buttons, wheel, arrows, modifiers, bounds and catalog ticks", async () => {
  const { user } = await open("monitor");
  const x = field("X mm");
  const wheel = () => fireEvent.wheel(x, { deltaY: -1, shiftKey: true });
  const original = x.value;
  wheel();
  expect(x.value).toBe(original);
  await user.click(x);
  await user.keyboard("{Home}{ArrowUp}{Control>}{ArrowUp}{/Control}");
  wheel();
  expect(x.value).toBe("111");
  await user.click(panel().getByRole("button", { name: /decrease x/i }));
  expect(x.value).toBe("101");
  await user.keyboard("{End}{ArrowUp}");
  expect(x.value).toBe("1400");
  const base = field("Base depth mm");
  await user.click(base);
  await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
  expect(base.value).toBe("180");
  const diag = field("Diagonal in");
  type(diag, "27,25");
  await user.keyboard("{Enter}");
  expect(panel().getByRole("alert").textContent).toBe("Use increments of 0.5 in.");
  await user.keyboard("{Escape}{ArrowUp}{Control>}{ArrowUp}{/Control}");
  expect(diag.value).toBe("32.5");
});

it("UX-4 reveals the entire invalid field on refusal and reopening, without scrolling the page", async () => {
  await open("monitor");
  const pane = list().closest("aside")!;
  const depth = field("Panel depth mm");
  const group = depth.parentElement!.parentElement!.parentElement!;
  Object.defineProperty(pane, "clientHeight", { value: 715 });
  pane.getBoundingClientRect = () => new DOMRect(1054, 53, 312, 715);
  group.getBoundingClientRect = () => new DOMRect(1066, 735 - pane.scrollTop, 268, 132);
  type(depth, "90");
  fireEvent.keyDown(depth, { key: "Enter" });
  const visible = () => {
    const { top, bottom } = group.getBoundingClientRect();
    expect(top).toBeGreaterThanOrEqual(53);
    expect(bottom).toBeLessThanOrEqual(768);
    expect(window.scrollY).toBe(0);
  };
  visible();
  act(() => layout.closePanel("right"));
  pane.scrollTop = 0;
  act(() => layout.openPanel("right"));
  visible();
});

it("UX-2/4 refuses a point in the missing part of an L and keeps the previous scene", async () => {
  const { user } = await open("keyboard");
  act(() => {
    initial.chooseDesk("desk.corner/standard");
  });
  const y = field("Y mm");
  type(y, "800");
  await user.keyboard("{Enter}");
  const before = state();
  const pose = scene.getState().objects[0]!.transform;
  type(y, "799");
  await user.keyboard("{Enter}");
  expect(panel().getByRole("alert").textContent).toBe("Choose a point on the desktop.");
  expect(state()).toBe(before);
  expect(scene.getState().objects[0]!.transform).toBe(pose);
  await user.keyboard("{Escape}");
  expect(y.value).toBe("800");
});

it("UX-1/5 uses instance labels, localized names and the catalog steps on the remaining types", async () => {
  const { user } = await open("mouse", "mousepad", "pc-case");
  const setup = state().setup!;
  act(() =>
    useSetupDocument.setState({
      setup: {
        ...setup,
        objects: setup.objects.map((obj, i) => (i === 0 ? { ...obj, label: "Travel" } : obj)),
      },
    }),
  );
  expect(labels()).toEqual(["Standard desk", "Travel", "Desk mat", "PC case"]);
  const width = field("Width mm");
  await user.click(width);
  await user.keyboard("{Shift>}{ArrowUp}{/Shift}");
  expect(width.value).toBe("215");
  await user.selectOptions(list("Glass side"), "left");
  expect(scene.getState().objects[2]!.spec).toMatchObject({ glassSide: "left" });
  await user.selectOptions(list(), id(2));
  expect(field("Thickness mm").value).toBe("4");
  await user.selectOptions(list(), id(1));
  expect(field("Length mm").value).toBe("120");
});

it("UX-6/7 hides occupied arms, follows the current arm and restores the stand", async () => {
  const { user, container } = await open("monitor", "monitor", "monitor-arm");
  expect(panel().getByText("Fixed to back edge")).toBeTruthy();
  expect(panel().getByText("700 mm")).toBeTruthy();
  expect(field("Rotation °").value).toBe("0");
  await user.selectOptions(list(), id(1));
  expect(labels("Mount")).toEqual(["Desk stand"]);
  await user.selectOptions(list(), id(2));
  expect(labels("Mount")).toEqual(["Desk stand", "Monitor arm"]);
  expect(panel().queryByRole("spinbutton", { name: /^(X|Y|Rotation|Base)/ })).toBeNull();
  await user.click(panel().getByRole("button", { name: "Select arm" }));
  expect(document.activeElement).toBe(list());
  expect(list().value).toBe(id(3));
  type(field("X mm"), "703");
  await user.keyboard("{Enter}");
  expect(scene.getState().objects[2]!.transform).toMatchObject({ x: 3, z: -320 });
  await user.selectOptions(list(), id(2));
  const centre = scene.getState().objects[1]!.transform;
  await user.selectOptions(list("Mount"), "Desk stand");
  expect(field("Base width mm")).toBeTruthy();
  expect(state().setup!.objects[1]!.transform).toEqual(centre);
  await user.selectOptions(list("Mount"), id(3));
  expect(screen.getByRole("status").textContent).toMatch(
    /^Moves with Monitor arm\. (It fits|Doesn't fit)/,
  );
  expect(scene.getState().objects[1]!.spec).toMatchObject({ base: null });
  expect(await axeViolations(container)).toEqual([]);
});

it("UX-8 retains a narrow drawer for a list or draft and returns focus on Escape", async () => {
  const { user } = await open("keyboard");
  act(() => useShellLayout.getState().setNarrow(true));
  const toggle = screen.getByRole("button", { name: "Properties and alerts panel" });
  await user.click(toggle);
  act(() => list().focus());
  await user.keyboard("{Escape}");
  expect(useShellLayout.getState().rightOpen).toBe(true);
  type(field("Height mm"), "35");
  await user.keyboard("{Escape}");
  expect(field("Height mm").value).toBe("28");
  await user.keyboard("{Escape}");
  expect(document.activeElement).toBe(toggle);
  expect(useShellLayout.getState().rightOpen).toBe(false);
});

it("UX-3 follows both readouts without publishing a store snapshot per sample, then restores them", async () => {
  await open("keyboard");
  const move = prepareMove(state().selectedId!)!;
  const initialX = field("X mm").value;
  act(() => {
    move.start();
  });
  const snapshot = state();
  move.update({ x: 700, y: 180, worldX: 0, worldZ: 170 });
  expect(field("X mm").value).toBe("700");
  expect(field("Y mm").value).toBe("180");
  move.update({ x: 703, y: 180, worldX: 3, worldZ: 170 });
  expect(field("X mm").getAttribute("aria-valuenow")).toBe("703");
  expect(state()).toBe(snapshot);
  act(() => {
    move.finish(false);
  });
  expect(field("X mm").value).toBe(initialX);
  expect(field("X mm").getAttribute("aria-valuenow")).toBe(initialX);
});

it("previews arm and monitor rotation without publishing a document until release", async () => {
  await open("monitor", "monitor-arm");
  const before = state();
  let commits = 0;
  const stop = useSetupDocument.subscribe((next, old) => {
    if (next.setup !== old.setup) commits++;
  });
  for (const drop of [false, true]) {
    const gesture = prepareMove(before.selectedId!)!;
    expect(gesture.childId).toBe(id(1));
    act(() => {
      gesture.start();
    });
    const snapshot = state();
    expect(gesture.rotate(0)).toBe(false);
    gesture.rotate(5);
    gesture.rotate(37);
    expect(state()).toBe(snapshot);
    expect(state().setup).toBe(before.setup);
    act(() => {
      gesture.finish(drop);
    });
    expect(commits).toBe(drop ? 1 : 0);
    if (!drop) expect(state().automaticIds).toBe(before.automaticIds);
  }
  stop();
  expect(state().automaticIds.size).toBe(0);
  expect(field("Rotation °").value).toBe(String(360 - 37));
  expect(scene.getState().objects.map((o) => o.transform.rotationY)).toEqual([37, 37]);
});
