import { render } from "@testing-library/react";
import { createElement } from "react";
import i18next from "i18next";
import common from "../../locales/en/common.json";
import { MoveOverlay, createDisplay } from "./MoveOverlay";
import { PerspectiveCamera, Texture, type InstancedMesh } from "three";
import { afterEach, expect, it, vi } from "vitest";
import { bundledCatalog } from "../../../tests/unit/helpers/bundledCatalog";
import { createSetup, toStudioConfig } from "../../core";
import { connectSceneDesk, useSceneDesk, useSceneView, useSetupDocument } from "../../state";
import { ObjectLayer } from "./objectLayer";
import { bindMovement } from "./movement";

vi.mock("../generators/artwork", () => ({ createArtwork: () => new Texture() }));
const initial = useSetupDocument.getState();
const scene = useSceneDesk.getState();
const view = useSceneView.getState();
const state = useSetupDocument.getState;
const cleanup: (() => void)[] = [];
afterEach(() => {
  while (cleanup.length) cleanup.pop()!();
  useSetupDocument.setState(initial, true);
  useSceneDesk.setState(scene, true);
  useSceneView.setState(view, true);
});

function start(kind: "keyboard" | "monitor" = "keyboard", mounted = false) {
  const catalog = bundledCatalog();
  let n = 0;
  const uuid = () => "00000000-0000-4000-8000-" + String(n++).padStart(12, "0");
  cleanup.push(connectSceneDesk());
  initial.open(
    catalog,
    createSetup(catalog, { name: "Desk", id: uuid(), now: "2027-01-01T10:00:00.000Z" })!,
    uuid,
  );
  initial.add(kind);
  const id = state().selectedId!;
  if (kind === "keyboard") initial.edit({ kind: "rotation", value: 30 });
  if (mounted) expect(initial.add("monitor-arm")).toBe("added");
  initial.select(null);
  const { objects, desk } = useSceneDesk.getState();
  const layer = new ObjectLayer(
    catalog.materials,
    toStudioConfig(catalog.studio).lighting.contactShadow,
  );
  layer.update(objects, desk!.heightMm);
  cleanup.push(() => layer.dispose());
  const update = vi.spyOn(layer, "update");
  cleanup.push(useSceneDesk.subscribe(({ objects }) => layer.update(objects, desk!.heightMm)));
  const canvas = document.createElement("canvas");
  document.body.append(canvas);
  cleanup.push(() => canvas.remove());
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 2000, 2000);
  canvas.setPointerCapture = vi.fn();
  canvas.releasePointerCapture = vi.fn();
  const camera = new PerspectiveCamera((2 * Math.atan(0.5) * 180) / Math.PI, 1, 0.01, 10);
  camera.position.set(0, 2.74, 0);
  camera.rotation.x = -Math.PI / 2;
  camera.updateMatrixWorld();
  const lock = vi.fn(),
    refresh = vi.fn(),
    show = vi.fn(),
    hide = vi.fn(),
    hover = vi.fn();
  cleanup.push(
    bindMovement({
      canvas,
      camera,
      desk: desk!,
      objects,
      layer,
      lock,
      refresh,
      display: { show, hide, hover },
    }),
  );
  const changed = vi.fn();
  cleanup.push(
    useSetupDocument.subscribe((next, prev) => {
      if (next.setup !== prev.setup) changed();
    }),
  );
  const original = state().setup!;
  const { x, z } = original.objects[0]!.transform;
  const send = (type: string, dx = 0, dz = 0) =>
    canvas.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        button: 0,
        pointerId: 7,
        clientX: 1000 + x + 35 + dx,
        clientY: 1000 + z + dz,
      }),
    );
  return {
    canvas,
    camera,
    layer,
    original,
    changed,
    send,
    id,
    x,
    z,
    lock,
    refresh,
    update,
    show,
    hide,
    hover,
  };
}

it("UX-1/2/3/7 reserves the press, captures only above 4 CSS px, maintains the offset and commits once", () => {
  const f = start();
  const meshes = f.layer.root.children.slice() as InstancedMesh[];
  const shapes = meshes.map((mesh) => mesh.geometry);
  const key = meshes.find((mesh) => mesh.name === "keyboard:keycaps")!;
  const before = key.instanceMatrix.array[12]!;
  f.send("pointermove");
  expect(f.hover).toHaveBeenCalledWith(0);
  expect(state().selectedId).toBeNull();
  f.send("pointerdown");
  expect(f.lock).toHaveBeenCalledWith(true);
  f.canvas.dispatchEvent(new FocusEvent("blur")); // Descendant blur is not loss of the window.
  f.send("pointermove", 4);
  expect(f.canvas.setPointerCapture).not.toHaveBeenCalled();
  f.send("pointermove", 5);
  expect(f.canvas.setPointerCapture).toHaveBeenCalledWith(7);
  for (let i = 10; i < 100; i += 5) f.send("pointermove", i, -i);
  f.send("pointermove", 103, -43);
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift" }));
  expect(state().preview?.[0]?.transform).toEqual({ x: f.x + 103, z: f.z - 43, rotationY: 30 });
  expect(key.instanceMatrix.array[12]! - before).toBeCloseTo(0.103, 5);
  expect(f.show).toHaveBeenCalled();
  expect(state().setup).toBe(f.original);
  expect(f.changed).not.toHaveBeenCalled();
  expect(f.update).not.toHaveBeenCalled();
  meshes.forEach((mesh, i) => {
    expect(f.layer.root.children[i]).toBe(mesh);
    expect(mesh.geometry).toBe(shapes[i]);
  });
  window.dispatchEvent(new KeyboardEvent("keyup", { key: "Shift" }));
  f.send("pointerup", 103, -43);
  expect(f.changed).toHaveBeenCalledTimes(1);
  meshes.forEach((mesh, i) => expect(f.layer.root.children[i]).toBe(mesh));
  expect(state().preview).toBeNull();
  expect(state().setup?.objects[0]?.transform).toEqual({
    x: Math.round((f.x + 103) / 10) * 10,
    z: Math.round((f.z - 43) / 10) * 10,
    rotationY: 30,
  });
  expect(f.lock).toHaveBeenLastCalledWith(false);
  expect(f.hide).toHaveBeenCalled();
  expect(f.canvas.releasePointerCapture).toHaveBeenCalledWith(7);
});

it.each([
  "Escape",
  "pointercancel",
  "lostpointercapture",
  "webglcontextlost",
  "dialog",
  "unchanged",
  "failed",
])("UX-7/8 restores the original on %s", (reason) => {
  const f = start("monitor");
  const mesh = f.layer.root.children[0] as InstancedMesh;
  const before = mesh.instanceMatrix.array.slice();
  f.send("pointerdown");
  f.send("pointermove", 150, 60);
  expect(state().preview).not.toBeNull();
  if (reason === "Escape") window.dispatchEvent(new KeyboardEvent("keydown", { key: reason }));
  else if (reason === "dialog") {
    const dialog = document.createElement("dialog");
    document.body.append(dialog);
    dialog.dispatchEvent(Object.assign(new Event("beforetoggle"), { newState: "open" }));
    dialog.remove();
    f.send("pointerup", 150, 60);
  } else if (reason === "unchanged") {
    useSceneView.setState({ snap: false });
    f.send("pointermove");
    f.send("pointerup");
  } else if (reason === "failed") {
    useSetupDocument.setState({ edit: () => false });
    f.send("pointerup", 150, 60);
    expect(useSceneView.getState().moveEvent?.kind).toBe("failed");
  } else f.send(reason);
  expect(f.changed).not.toHaveBeenCalled();
  if (reason !== "failed" && reason !== "unchanged") expect(state().selectedId).toBeNull();
  expect(state().preview).toBeNull();
  expect(state().automaticIds.has(f.id)).toBe(true);
  expect(mesh.instanceMatrix.array).toEqual(before);
  expect(f.lock).toHaveBeenLastCalledWith(false);
  expect(f.hide).toHaveBeenCalled();
});

it("UX-1/7 only clears selection on a stationary background click and protects a moved monitor", () => {
  const f = start("monitor");
  f.send("pointerdown");
  f.send("pointerup");
  expect(state().selectedId).toBe(f.id);
  f.send("pointerdown", -500);
  f.send("pointermove", -470);
  f.send("pointerup", -500);
  expect(state().selectedId).toBe(f.id);
  f.send("pointerdown", -500);
  f.send("pointerup", -500);
  expect(state().selectedId).toBeNull();
  expect(f.changed).not.toHaveBeenCalled();
  f.send("pointerdown");
  f.send("pointermove", -42);
  f.send("pointerup", -42);
  expect(state().automaticIds.has(f.id)).toBe(false);
  const saved = state().setup;
  expect(initial.add("monitor")).toBe("added");
  expect(state().setup!.objects).toHaveLength(saved!.objects.length + 1);
  expect(state().setup!.objects[0]).toEqual(saved!.objects[0]);
});

it("UX-6 selects a mounted screen, then translates the whole assembly with a single commit", () => {
  const f = start("monitor", true);
  const [monitor, arm] = useSceneDesk.getState().objects;
  const screen = f.layer.root.getObjectByName("monitor:screen") as InstancedMesh;
  const screenX = screen.instanceMatrix.array[12]!;
  const px = monitor!.transform.x / 0.83 - f.x - 35,
    py = monitor!.transform.z / 0.83 - f.z;
  f.send("pointerdown", px, py);
  f.send("pointermove", px + 80, py + 40);
  f.send("pointerup", px + 80, py + 40);
  expect(state().selectedId).toBe(f.id);
  expect(f.canvas.setPointerCapture).not.toHaveBeenCalled();
  expect(f.changed).not.toHaveBeenCalled();
  const dx = arm!.transform.x - f.x - 35,
    dz = arm!.transform.z - f.z;
  f.send("pointerdown", dx, dz);
  f.send("pointermove", dx + 181, dz + 350);
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift" }));
  expect(f.show).toHaveBeenLastCalledWith(Math.round(arm!.transform.x + 881), 700, true, 1030);
  expect(screen.instanceMatrix.array[12]! - screenX).toBeCloseTo(0.181, 3);
  expect(f.update).not.toHaveBeenCalled();
  f.send("pointerup", dx + 181, dz + 350);
  expect(f.changed).toHaveBeenCalledTimes(1);
  expect(state().setup?.objects[0]).toBe(f.original.objects[0]);
  expect(state().setup?.objects[1]?.transform.z).toBe(-320);
  expect(state().automaticIds.has(arm!.id)).toBe(false);
});

it("UX-1/3/10 projects two strokes and two guides, changes labels without live events, and settles", async () => {
  const { camera, layer, id } = start();
  const i18n = i18next.createInstance();
  await i18n.init({ lng: "en", defaultNS: "common", resources: { en: { common } } });
  const { container, unmount } = render(createElement(MoveOverlay));
  cleanup.push(unmount);
  const { objects, desk } = useSceneDesk.getState();
  const invalidate = vi.fn();
  const display = createDisplay(container, desk!, objects, layer, camera, invalidate, i18n.t);
  const labels = container.querySelector<HTMLElement>("[data-dimensions]")!;
  const path = (name: string) =>
    container.querySelector("[data-" + name + "] path")!.getAttribute("d");
  display.draw(2000, 2000);
  expect(labels.hidden).toBe(true);
  expect(path("selected")).toBe("");
  expect(invalidate).not.toHaveBeenCalled();
  display.hover(0);
  display.hover(0);
  display.draw(2000, 2000);
  expect(invalidate).toHaveBeenCalledTimes(1);
  expect(path("hover")).toMatch(/^M.*Z$/);
  state().select(id);
  display.show(700, 180, false, 800);
  display.draw(2000, 2000);
  expect(path("hover")).toBe("");
  expect(path("selected")).toMatch(/^M.*Z$/);
  expect(path("guides")).toBe("M300 1170L1000 1170L1000 1350");
  expect(labels.hidden).toBe(false);
  expect(labels.textContent).toContain("700 mm from left edge");
  expect(labels.textContent).toContain("180 mm from front edge");
  expect(labels.textContent).toContain("Hold Shift to move freely.");
  display.show(703, 183, true, 90);
  expect(labels.hasAttribute("data-below")).toBe(true);
  expect(labels.textContent).toContain("703 mm from left edge");
  expect(labels.textContent).toContain("Free move");
  expect(useSceneView.getState().moveEvent).toBeNull();
  display.hide();
  expect(labels.hidden).toBe(true);
  expect(path("guides")).toBe("");
});
