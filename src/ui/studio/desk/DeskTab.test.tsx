import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bundledCatalog } from "../../../../tests/unit/helpers/bundledCatalog";
import { axeViolations, renderWithI18n } from "../../../../tests/unit/helpers/ui";
import { createSetup, defaultDesk } from "../../../core";
import { connectSceneDesk, useSceneDesk, useSceneView, useSetupDocument } from "../../../state";
import { SceneAnnouncer } from "../scene/SceneAnnouncer";
import { DESK_ANNOUNCE_DELAY_MS, describeDesk } from "../scene/deskAnnouncement";
import { DeskTab } from "./DeskTab";

const catalog = bundledCatalog();
const initialDocument = useSetupDocument.getState();
const initialSceneDesk = useSceneDesk.getState();
const initialView = useSceneView.getState();
let disconnect: () => void;

function openDocument() {
  const setup = createSetup(catalog, {
    id: "00000000-0000-4000-8000-000000000001",
    name: "My desk setup",
    now: "2026-10-31T10:00:00.000Z",
  })!;
  useSetupDocument.getState().open(catalog, { ...setup, desk: defaultDesk(catalog)! });
}

beforeEach(() => {
  vi.useFakeTimers();
  useSetupDocument.setState(initialDocument, true);
  useSceneDesk.setState(initialSceneDesk, true);
  useSceneView.setState(initialView, true);
  disconnect = connectSceneDesk();
});

afterEach(() => {
  cleanup();
  disconnect();
  vi.useRealTimers();
});

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
// Fake timers for the 400 ms announcement: fireEvent rather than user-event (which waits on
// real timers), as in SceneOverlay.test.tsx.
const click = (text: string) => act(() => void fireEvent.click(screen.getByText(text)));
const press = (key: string) => act(() => void fireEvent.keyDown(document.activeElement!, { key }));
const announced = () => screen.getByRole("status").textContent;

function renderTab() {
  const view = renderWithI18n(
    <>
      <DeskTab />
      <SceneAnnouncer />
    </>,
  );
  wait(0); // first status message of the live region ("Loading 3D scene…")
  return view;
}

const radio = (name: RegExp) => screen.getByRole("radio", { name });

describe("Desk tab wired to the setup (US-006)", () => {
  it("starts on the default desk of the catalog, in the panel and the 3D view (UX-3)", () => {
    openDocument();
    renderTab();
    expect((radio(/140 ×\s70\scm/) as HTMLInputElement).checked).toBe(true);
    expect(useSceneDesk.getState().desk).toMatchObject({ widthMm: 1400, depthMm: 700 });
    expect(screen.getByRole("region", { name: "Selected" }).textContent).toContain(
      "1400 ×\u00a0700 ×\u00a0740\u00a0mm",
    );
  });

  it("a click changes setup.desk and the 3D view at once, announced after 400 ms (UX-4, UX-7)", () => {
    openDocument();
    renderTab();
    const objects = useSetupDocument.getState().setup!.objects;
    click("Gaming desk");
    expect(useSetupDocument.getState().setup!.desk.params).toMatchObject({ width: 1800 });
    expect(useSetupDocument.getState().setup!.objects).toBe(objects);
    expect(useSceneDesk.getState().desk).toMatchObject({ widthMm: 1800, depthMm: 800 });
    wait(DESK_ANNOUNCE_DELAY_MS - 1);
    expect(announced()).toBe("Loading 3D scene…");
    wait(1);
    expect(announced()).toBe("Gaming desk selected. 180 by 80 cm.");
  });

  it("announces a burst of 5 arrows once, with the last desk (UX-7)", () => {
    openDocument();
    renderTab();
    act(() => radio(/140 ×\s70\scm/).focus());
    for (let i = 0; i < 5; i++) {
      press("ArrowDown");
      wait(DESK_ANNOUNCE_DELAY_MS - 100);
      expect(announced()).toBe("Loading 3D scene…");
    }
    // Every arrow applied its desk (5 changes in the 3D view), one announcement.
    expect(useSceneDesk.getState().revision).toBe(6);
    wait(100);
    expect(announced()).toBe("Compact desk selected. 100 by 60 cm.");
    expect(document.activeElement).toBe(radio(/100 ×\s60\scm/));
  });

  it("clicking the active desk changes and announces nothing (UX-4)", () => {
    openDocument();
    renderTab();
    const setup = useSetupDocument.getState().setup;
    click("Standard desk");
    wait(DESK_ANNOUNCE_DELAY_MS * 2);
    expect(useSetupDocument.getState().setup).toBe(setup);
    expect(useSceneDesk.getState().revision).toBe(1);
    expect(announced()).toBe("Loading 3D scene…");
  });

  it("stays usable while the 3D view has failed (UX-12)", () => {
    openDocument();
    renderTab();
    act(() => useSceneView.getState().setStatus("failed"));
    click("Corner desk");
    expect(useSceneDesk.getState().desk).toMatchObject({ shape: "corner" });
    wait(DESK_ANNOUNCE_DELAY_MS);
    expect(announced()).toBe("Corner desk selected. 160 by 140 cm.");
  });

  it("shows the error banner when the catalog could not load", async () => {
    useSetupDocument.getState().fail();
    const { container } = renderTab();
    expect(within(screen.getByRole("alert")).getByText("Desks couldn't load")).toBeTruthy();
    expect(screen.queryByRole("radiogroup")).toBeNull();
    vi.useRealTimers();
    expect(await axeViolations(container)).toEqual([]);
  });

  it("shows the title only before the setup is open", () => {
    renderTab();
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Choose your desk");
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("Custom size (US-007)", () => {
  const field = (name: string) => screen.getByRole<HTMLInputElement>("spinbutton", { name });
  const summary = () => screen.getByRole("region", { name: "Selected" }).textContent;
  const edit = (node: HTMLInputElement, value: string) =>
    fireEvent.change(node, { target: { value } });
  const setup = () => useSetupDocument.getState().setup;

  it("reveals the summary on opening without motion and leaves manual scroll alone on edits", () => {
    openDocument();
    renderWithI18n(
      <aside>
        <DeskTab />
      </aside>,
    );
    const region = screen.getByRole("region", { name: "Selected" });
    const scroll = vi.fn();
    region.scrollIntoView = scroll;
    act(() => radio(/Standard desk/).focus());
    press("End");
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: "nearest" });
    expect(document.activeElement).toBe(radio(/Custom size/));
    fireEvent.keyDown(field("Width cm"), { key: "ArrowUp" });
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it.each([true, false])(
    "prefers the range to a clipped summary after motion, respecting manual scroll (%s)",
    (manual) => {
      openDocument();
      renderWithI18n(
        <aside>
          <DeskTab />
        </aside>,
      );
      const pane = screen.getByRole("complementary");
      Object.defineProperty(pane, "clientHeight", { value: 400 });
      const block = screen.getByRole("radiogroup").nextElementSibling!;
      block.getAnimations = () => [{} as Animation];
      click("Custom size");
      const region = screen.getByRole("region", { name: "Selected" });
      region.getBoundingClientRect = () => new DOMRect(0, 350, 200, 150);
      const help = screen.getByText(/^Width 80/);
      help.getBoundingClientRect = () => new DOMRect(0, 300, 200, 36);
      const scroll = vi.fn();
      help.scrollIntoView = scroll;
      if (manual) fireEvent.wheel(pane, { deltaY: 10 });
      const end = new Event("transitionend", { bubbles: true });
      Object.defineProperty(end, "propertyName", { value: "grid-template-rows" });
      fireEvent(block, end);
      expect(scroll).toHaveBeenCalledTimes(manual ? 0 : 1);
    },
  );

  it("reveals the focused field's own error on Enter even when another error is present", () => {
    openDocument();
    renderTab();
    click("Custom size");
    const width = field("Width cm");
    const height = field("Height cm");
    const firstScroll = vi.fn();
    const lastScroll = vi.fn();
    width.parentElement!.parentElement!.parentElement!.scrollIntoView = firstScroll;
    height.parentElement!.parentElement!.parentElement!.scrollIntoView = lastScroll;
    act(() => width.focus());
    edit(width, "245");
    act(() => height.focus());
    expect(firstScroll).not.toHaveBeenCalled();
    edit(height, "140");
    press("Enter");
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(lastScroll).toHaveBeenCalledExactlyOnceWith({ block: "nearest" });
    expect(document.activeElement).toBe(height);
    press("Enter");
    expect(lastScroll).toHaveBeenCalledTimes(2);
  });

  it("opens from End with the radio focused, keeps the fields outside the group, and skips them on corners", () => {
    openDocument();
    renderTab();
    expect(screen.getAllByRole("radio")).toHaveLength(8);
    expect(screen.queryByRole("spinbutton")).toBeNull();
    act(() => radio(/Standard desk/).focus());
    const before = setup();
    press("End");
    expect(document.activeElement).toBe(radio(/Custom size/));
    expect(setup()).toBe(before);
    expect(
      screen.getAllByRole("spinbutton").map((node) => (node as HTMLInputElement).value),
    ).toEqual(["140", "70", "74"]);
    expect(field("Width cm").closest('[role="radiogroup"]')).toBeNull();
    expect(screen.getByText("Width 80–240 cm, depth 50–100 cm, height 60–130 cm.")).toBeTruthy();
    press("ArrowUp");
    expect(screen.queryByRole("spinbutton")).toBeNull();
    expect((radio(/Rectangular desks only/) as HTMLInputElement).disabled).toBe(true);
    press("End");
    expect(document.activeElement).toBe(radio(/Corner desk large/));
  });

  it("updates the equivalent as a draft, applies on Enter or blur, and remembers exact sizes across presets", () => {
    openDocument();
    renderTab();
    click("Custom size");
    const height = field("Height cm");
    act(() => height.focus());
    edit(height, "74.1");
    expect(screen.getByText("741 mm")).toBeTruthy();
    expect(useSceneDesk.getState().desk?.heightMm).toBe(740);
    press("Enter");
    expect(useSceneDesk.getState().desk).toMatchObject({ heightMm: 741, presetId: null });
    expect(summary()).toContain("Custom, 140 ×\u00a070\u00a0cm");
    expect(summary()).toContain("741\u00a0mm");
    edit(height, "74");
    act(() => height.blur());
    expect(useSceneDesk.getState().desk?.presetId).toBe("standard");
    expect((radio(/Custom size/) as HTMLInputElement).checked).toBe(true);
    const width = field("Width cm");
    edit(width, "239.9");
    fireEvent.blur(width);
    click("Gaming desk");
    expect(screen.queryByRole("spinbutton")).toBeNull();
    click("Custom size");
    expect(field("Width cm").value).toBe("239.9");
    expect(summary()).toContain("239.9 ×\u00a070\u00a0cm");
  });

  it("preserves invalid drafts, associates a single error and leaves Tab untrapped", () => {
    openDocument();
    renderTab();
    click("Custom size");
    const width = field("Width cm");
    const before = setup();
    act(() => width.focus());
    edit(width, "241");
    press("Enter");
    const error = screen.getByRole("alert");
    expect(error.textContent).toBe("Enter a width between 80 and 240\u00a0cm (800–2400\u00a0mm).");
    expect(width.getAttribute("aria-invalid")).toBe("true");
    expect(width.getAttribute("aria-describedby")?.split(" ")).toContain(error.id);
    expect(document.activeElement).toBe(width);
    act(() => field("Depth cm").focus());
    expect(document.activeElement).toBe(field("Depth cm"));
    expect(screen.getByRole("alert")).toBe(error);
    expect(width.value).toBe("241");
    act(() => width.focus());
    press("Escape");
    expect(width.value).toBe("140");
    expect(screen.queryByRole("alert")).toBeNull();
    for (const bad of ["140.02", "1e2", "", "NaN"]) {
      edit(width, bad);
      press("Enter");
      if (!bad) expect(screen.getByRole("alert").textContent).toBe("Enter a width in\u00a0cm.");
      expect(setup()).toBe(before);
      expect(width.value).toBe(bad);
      press("Escape");
    }
  });

  it("steps in integer millimetres, handles the wheel only with focus and respects both ends", () => {
    openDocument();
    renderTab();
    click("Custom size");
    const width = field("Width cm");
    const increase = screen.getByRole<HTMLButtonElement>("button", { name: "Increase width" });
    const decrease = screen.getByRole<HTMLButtonElement>("button", { name: "Decrease width" });
    expect(increase.tabIndex).toBe(-1);
    fireEvent.wheel(width, { deltaY: -1 });
    expect(width.value).toBe("140");
    fireEvent.click(increase, { shiftKey: true });
    expect(width.value).toBe("140.1");
    fireEvent.keyDown(width, { key: "ArrowDown", ctrlKey: true });
    expect(width.value).toBe("130.1");
    fireEvent.wheel(width, { deltaY: -1 });
    expect(width.value).toBe("131.1");
    press("Home");
    expect(width.value).toBe("80");
    expect(decrease.disabled).toBe(true);
    press("End");
    expect(width.value).toBe("240");
    expect(increase.disabled).toBe(true);
  });

  it("groups a burst of custom steps into a single announcement including height", () => {
    openDocument();
    renderTab();
    click("Custom size");
    const height = field("Height cm");
    for (let i = 0; i < 5; i++) {
      fireEvent.keyDown(height, { key: "ArrowUp", shiftKey: true });
      wait(399);
      expect(announced()).toBe("Loading 3D scene…");
    }
    wait(1);
    expect(announced()).toBe("Custom desk. 140 by 70 cm, height 74.5 cm.");
  });

  it("has no automated accessibility violations with all controls and an error visible", async () => {
    openDocument();
    const { container } = renderTab();
    click("Custom size");
    const depth = field("Depth cm");
    edit(depth, "40");
    fireEvent.blur(depth);
    vi.useRealTimers();
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe("describeDesk", () => {
  it("names a desk off the list after its catalog entry, and skips unknown desks", () => {
    const desk = defaultDesk(catalog)!;
    expect(describeDesk(catalog, desk)).toEqual({
      name: "Standard desk",
      widthMm: 1400,
      depthMm: 700,
      heightMm: 740,
    });
    const custom = { ...desk, params: { ...desk.params, width: 1450 } };
    expect(describeDesk(catalog, custom)).toEqual({
      name: "Desk",
      widthMm: 1450,
      depthMm: 700,
      heightMm: 740,
    });
    expect(describeDesk(catalog, { ...desk, catalogId: "desk.none" })).toBeNull();
  });
});
