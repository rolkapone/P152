import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { bundledCatalog } from "../../../../tests/unit/helpers/bundledCatalog";
import { renderWithI18n } from "../../../../tests/unit/helpers/ui";
import { createSetup } from "../../../core";
import { useSetupDocument } from "../../../state";
import { HistoryButtons } from "./HistoryButtons";

const initial = useSetupDocument.getState();
afterEach(() => {
  cleanup();
  useSetupDocument.setState(initial, true);
});
function open() {
  const catalog = bundledCatalog();
  let n = 0;
  const id = () => "00000000-0000-4000-8000-" + String(++n).padStart(12, "0");
  const setup = createSetup(catalog, { id: id(), name: "Test", now: "2027-01-02T10:00:00.000Z" })!;
  initial.open(catalog, setup, id);
}

it("labels the source of a copy and keeps the original numbers after deletion and undo", () => {
  open();
  initial.add("speakers");
  renderWithI18n(<HistoryButtons />);
  const button = (name: string) => screen.getByRole("button", { name });
  expect(button("Undo Add Speakers")).toBeTruthy();
  act(() => {
    initial.changeSelection({ kind: "duplicate" });
  });
  expect(button("Undo Duplicate Speakers 1")).toBeTruthy();
  act(() => {
    initial.changeSelection({ kind: "delete" });
  });
  expect(button("Undo Delete Speakers 2")).toBeTruthy();
  act(() => {
    initial.undo();
  });
  expect(button("Redo Delete Speakers 2")).toBeTruthy();
  act(() => {
    initial.undo();
  });
  expect(button("Undo Add Speakers")).toBeTruthy();
  expect(button("Redo Duplicate Speakers 1")).toBeTruthy();
});

it("uses the destination desk and keeps Cmd shortcuts out of dialogs, menus and editors", () => {
  open();
  initial.chooseDesk("desk.rect/compact");
  initial.chooseDesk("custom");
  initial.resizeDesk("depth", 650);
  const { container } = renderWithI18n(
    <>
      <HistoryButtons />
      <dialog open>
        <button>Close</button>
      </dialog>
      <div role="menu">
        <button role="menuitem">Export</button>
      </div>
      <div contentEditable />
      <select />
      <textarea />
    </>,
  );
  const undo = { key: "z", metaKey: true };
  for (const target of container.querySelectorAll(
    "dialog button,[role=menuitem],[contenteditable],select,textarea",
  ))
    expect(fireEvent.keyDown(target, undo)).toBe(true);
  expect(screen.getByRole("button", { name: "Undo Set desk depth to 650\u00a0mm" })).toBeTruthy();
  expect(fireEvent.keyDown(document.body, undo)).toBe(false);
  expect(screen.getByRole("button", { name: "Undo Change desk to Custom desk" })).toBeTruthy();
  fireEvent.keyDown(document.body, undo);
  expect(screen.getByRole("button", { name: "Undo Change desk to Compact desk" })).toBeTruthy();
  fireEvent.keyDown(document.body, { ...undo, shiftKey: true });
  expect(screen.getByRole("button", { name: "Redo Set desk depth to 650\u00a0mm" })).toBeTruthy();
});
