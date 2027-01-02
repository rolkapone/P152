import { cleanup, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { axeViolations, renderWithI18n } from "../../../../tests/unit/helpers/ui";
import { usePreferences, useSetupDocument } from "../../../state";
import { HelpButton } from "./HelpButton";

const initial = usePreferences.getState();
beforeEach(() => {
  // jsdom has no native top layer. Playwright covers the modal and inert background.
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
});
afterEach(() => {
  cleanup();
  usePreferences.setState(initial, true);
  Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});
const button = (name: string | RegExp) => screen.getByRole("button", { name });
it("offers the supported commands, updates preferences without a document action, and returns from static Privacy", async () => {
  const user = userEvent.setup();
  const doc = useSetupDocument.getState();
  renderWithI18n(<HelpButton />);
  const opener = button("Help");
  await user.click(opener);
  const active = await screen.findByRole("radio", { name: "System", checked: true });
  const sheet = screen.getByRole("dialog", { name: "Help" });
  expect(document.activeElement).toBe(active);
  expect(sheet.textContent).not.toMatch(/Replay|Ctrl\s*\+\s*D/);
  expect(
    within(sheet)
      .getAllByRole("heading")
      .map((h) => h.textContent),
  ).toEqual(["Help", "Mouse", "Keyboard · 3D view"]);
  expect(Array.from(sheet.querySelectorAll("kbd"), (k) => k.textContent)).toEqual([
    "Drag it",
    "Drag empty space",
    "Scroll",
    "Right-drag",
    "Arrows",
    "R",
    "Delete / Esc",
    "Ctrl + Z / Ctrl + Y",
  ]);
  for (const command of [
    "Mounted monitor? Move the arm.",
    "10 mm",
    "15°",
    "Alt + arrows",
    "No account, cookies or tracking.",
  ])
    expect(sheet.textContent).toContain(command);
  await user.keyboard("{ArrowLeft} ");
  expect(usePreferences.getState().theme).toBe("dark");
  await user.tab();
  await user.keyboard(" ");
  expect(usePreferences.getState().reduceTransparency).toBe(true);
  expect(await axeViolations(sheet)).toEqual([]);
  await user.click(button(/^Privacy/));
  expect(screen.getByRole("dialog", { name: "Privacy" })).toBe(sheet);
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Privacy" }));
  expect(within(sheet).getAllByRole("button")).toHaveLength(2);
  expect(sheet.textContent).toContain("File → New setup → Start new");
  expect(sheet.textContent).toContain("If saving fails or pauses, export before closing the tab.");
  expect(sheet.textContent).toContain("Only the latest unreadable setup is kept as a backup.");
  expect(await axeViolations(sheet)).toEqual([]);
  await user.click(button("Close"));
  expect(document.activeElement).toBe(button(/^Privacy/));
  expect(screen.getByRole("switch", { checked: true })).toBeTruthy();
  await user.click(button("Close"));
  expect(document.activeElement).toBe(opener);
  expect(useSetupDocument.getState()).toBe(doc);
});
it("focuses Replay only when US-020 supplies it and closes before handing off", async () => {
  const user = userEvent.setup();
  const replay = vi.fn(() => expect(screen.queryByRole("dialog")).toBeNull());
  renderWithI18n(<HelpButton onReplayGuide={replay} />);
  await user.click(button("Help"));
  await waitFor(() => expect(document.activeElement).toBe(button("Replay the guide")));
  await user.keyboard("{Enter}");
  expect(replay).toHaveBeenCalledOnce();
});
