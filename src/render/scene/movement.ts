import { Plane, Raycaster, Vector2, Vector3, type Camera } from "three";
import { oppositeAngle, createSnap, type DeskSpec } from "../../core";
import { prepareMove, useSceneView, useSetupDocument, type SceneObject } from "../../state";
import type { ObjectLayer } from "./objectLayer";
import { mmToM } from "../math/units";

export interface MoveDisplay {
  hover(index: number): void;
  show(x: number, y: number, free: boolean, pointerY: number): void;
  hide(): void;
}

interface Options {
  canvas: HTMLCanvasElement;
  camera: Camera;
  desk: DeskSpec;
  objects: readonly SceneObject[];
  layer: ObjectLayer;
  lock(holding: boolean): void;
  refresh(): void;
  display: MoveDisplay;
}

const state = useSetupDocument.getState;
const view = useSceneView.getState;

/** Capture-phase arbitration precedes camera-controls. Until capture, follow the
 * pending press on window so a fast exit from the canvas cannot strand it. */
export function bindMovement({
  canvas,
  camera,
  desk,
  objects,
  layer,
  lock,
  refresh,
  display,
}: Options) {
  const ray = new Raycaster(),
    point = new Vector3(),
    ndc = new Vector2();
  const plane = new Plane(new Vector3(0, 1, 0), -mmToM(desk.heightMm));
  let rect = canvas.getBoundingClientRect();
  function aim(x: number, y: number) {
    ndc.set((2 * (x - rect.left)) / rect.width - 1, 1 - (2 * (y - rect.top)) / rect.height);
    ray.setFromCamera(ndc, camera);
  }
  function beyondThreshold(dx: number, dy: number) {
    return dx * dx + dy * dy > 4 * 4;
  }
  function press(e: PointerEvent, index: number) {
    const item = objects[index];
    const transaction = item ? prepareMove(item.id) : null;
    const start = ray.ray.intersectPlane(plane, point);
    const pose = item?.transform;
    return {
      pointer: e.pointerId,
      index,
      item,
      transaction,
      child: objects.findIndex((o) => o.id === transaction?.childId),
      startX: e.clientX,
      startY: e.clientY,
      px: e.clientX,
      py: e.clientY,
      offsetX: (pose?.x ?? 0) - point.x * 1000,
      offsetZ: (pose?.z ?? 0) - point.z * 1000,
      resolve: item && transaction && start ? createSnap(desk, item) : null,
      result: { x: 0, y: 0, worldX: pose?.x ?? 0, worldZ: pose?.z ?? 0 },
      captured: false,
      moved: false,
      shift: e.shiftKey,
    };
  }
  let active: ReturnType<typeof press> | null = null;

  function down(e: PointerEvent) {
    if (active || e.button !== 0 || e.pointerType === "touch") return;
    rect = canvas.getBoundingClientRect();
    aim(e.clientX, e.clientY);
    const index = layer.pick(ray);
    viewport?.focus({ preventScroll: true });
    active = press(e, index);
    if (index < 0) return;
    e.stopImmediatePropagation();
    lock(true);
  }

  function select(id: string) {
    state().select(id);
    useSceneView.setState({ moveEvent: { kind: "selected", id } });
  }

  function sample(shift: boolean) {
    const a = active;
    if (!a?.captured || !a.resolve || !a.transaction) return;
    a.shift = shift;
    aim(a.px, a.py);
    if (!ray.ray.intersectPlane(plane, point)) return;
    const snap = view().snap;
    const result = a.resolve(
      desk.widthMm / 2 + point.x * 1000 + a.offsetX,
      desk.depthMm / 2 - point.z * 1000 - a.offsetZ,
      snap,
      shift,
      a.result,
    );
    if (a.transaction.update(result)) {
      layer.move(a.index, a.child, result.worldX, result.worldZ);
      refresh();
    }
    display.show(result.x, result.y, !snap || shift, a.py - rect.top);
  }

  function move(e: PointerEvent) {
    const a = active;
    if (!a) {
      if (e.target === canvas && !e.buttons && objects.length) {
        rect = canvas.getBoundingClientRect();
        aim(e.clientX, e.clientY);
        display.hover(layer.pick(ray));
      }
      return;
    }
    if (e.pointerId !== a.pointer) return;
    a.px = e.clientX;
    a.py = e.clientY;
    if (!a.moved) {
      if (!beyondThreshold(a.px - a.startX, a.py - a.startY)) return;
      a.moved = true;
      if (!a.item) return;
      if (!a.resolve || !a.transaction) {
        select(a.item.id);
        return;
      }
      try {
        canvas.setPointerCapture(a.pointer);
      } catch {
        cancel();
        return;
      }
      a.captured = true;
      canvas.dataset["dragging"] = "true";
      display.hover(-1);
      if (!a.transaction.start()) {
        cancel();
        return;
      }
    }
    sample(e.shiftKey);
  }

  function finish(drop: boolean) {
    const a = active;
    if (!a) return;
    active = null;
    if (!a.item) {
      if (drop && !a.moved) state().select(null);
      return;
    }
    try {
      if (!a.captured) {
        if (drop && !a.moved) select(a.item.id);
        return;
      }
      const outcome = a.transaction?.finish(drop);
      if (outcome) useSceneView.setState({ moveEvent: outcome });
      if (!outcome || outcome.kind === "failed") {
        const { x, z } = a.item.transform;
        layer.move(a.index, a.child, x, z);
        refresh();
      }
    } finally {
      lock(false);
      if (a.captured) {
        delete canvas.dataset["dragging"];
        display.hide();
        // Capture may have been implicitly released by the UA.
        if (canvas.hasPointerCapture?.(a.pointer) !== false)
          canvas.releasePointerCapture(a.pointer);
      }
    }
  }
  function up(e: PointerEvent) {
    if (active?.pointer !== e.pointerId || e.button !== 0) return;
    if (active.captured && (active.px !== e.clientX || active.py !== e.clientY)) move(e);
    if (
      active &&
      !active.moved &&
      beyondThreshold(active.startX - e.clientX, active.startY - e.clientY)
    )
      active.moved = true;
    finish(true);
  }
  function cancel() {
    finish(false);
  }
  function interrupt(e: PointerEvent) {
    if (active?.pointer === e.pointerId) cancel();
  }
  function key(e: KeyboardEvent) {
    if (!active?.item) return;
    if (e.key === "Escape") {
      e.preventDefault();
      cancel();
    } else if (e.key === "Shift" && !e.repeat) sample(e.type === "keydown");
  }
  function leave() {
    display.hover(-1);
  }
  const abort = new AbortController();
  const opts = { capture: true, signal: abort.signal };
  const viewport = canvas.closest<HTMLElement>("[data-scene-status]");
  // Native beforetoggle is synchronous, before focus moves into any dialog.
  // Capture it because it does not bubble. Discard previews just like Escape.
  function openingDialog(e: Event) {
    return e.target instanceof HTMLDialogElement && (e as ToggleEvent).newState === "open";
  }
  window.addEventListener(
    "beforetoggle",
    (e) => {
      if (openingDialog(e)) cancel();
    },
    opts,
  );
  function rotate(e: PointerEvent) {
    const grip = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-grip]") : null;
    const index = objects.findIndex((o) => o.id === state().selectedId);
    const item = objects[index];
    if (!grip || !viewport || !item || active || e.button !== 0 || view().holding) return;
    const transaction = prepareMove(item.id);
    if (!transaction) return;
    const child = objects.findIndex((o) => o.id === transaction.childId);
    const bounds = viewport.getBoundingClientRect();
    const cx = bounds.left + Number(grip.dataset["cx"]),
      cy = bounds.top + Number(grip.dataset["cy"]);
    const angle = (p: PointerEvent) => (Math.atan2(p.clientY - cy, p.clientX - cx) * 180) / Math.PI;
    const start = angle(e),
      original = item.transform.rotationY;
    const gesture = new AbortController();
    const capture = { capture: true, signal: gesture.signal };
    let started = false;
    function sample(p: PointerEvent) {
      if (p.pointerId !== e.pointerId) return;
      if (!started) {
        if (!beyondThreshold(p.clientX - e.clientX, p.clientY - e.clientY)) return;
        if (!transaction!.start()) {
          finish(false);
          return;
        }
        started = true;
        lock(true);
        viewport!.setPointerCapture(e.pointerId);
        viewport!.focus({ preventScroll: true });
      }
      const rotation = oppositeAngle(angle(p) - start - original);
      if (transaction!.rotate(rotation)) {
        layer.rotate(index, child, rotation, objects);
        refresh();
      }
    }
    function finish(drop: boolean) {
      gesture.abort();
      if (!started) return;
      transaction!.finish(drop);
      if (!drop || state().setup?.objects[index]?.transform.rotationY === original)
        layer.rotate(index, child, original, objects);
      lock(false);
      refresh();
      if (viewport!.hasPointerCapture(e.pointerId)) viewport!.releasePointerCapture(e.pointerId);
    }
    window.addEventListener(
      "beforetoggle",
      (event) => {
        if (openingDialog(event)) finish(false);
      },
      capture,
    );
    window.addEventListener("pointermove", sample, capture);
    window.addEventListener(
      "pointerup",
      (p) => {
        if (p.pointerId === e.pointerId) {
          if (started) sample(p);
          finish(true);
        }
      },
      capture,
    );
    window.addEventListener("pointercancel", () => finish(false), capture);
    window.addEventListener("blur", () => finish(false), { signal: gesture.signal });
    window.addEventListener(
      "keydown",
      (key) => {
        if (key.key === "Escape") {
          key.preventDefault();
          finish(false);
        }
      },
      capture,
    );
    abort.signal.addEventListener("abort", () => finish(false), { signal: gesture.signal });
  }
  viewport?.addEventListener("pointerdown", rotate, opts);
  canvas.addEventListener("pointerdown", down, opts);
  canvas.addEventListener("pointerleave", leave, opts);
  window.addEventListener("pointermove", move, opts);
  window.addEventListener("pointerup", up, opts);
  window.addEventListener("pointercancel", interrupt, opts);
  canvas.addEventListener("lostpointercapture", interrupt, opts);
  canvas.addEventListener("webglcontextlost", cancel, opts);
  window.addEventListener("blur", cancel, { signal: abort.signal });
  window.addEventListener("keydown", key, opts);
  window.addEventListener("keyup", key, opts);
  const stop = useSceneView.subscribe((next, prev) => {
    if (next.snap !== prev.snap && active) sample(active.shift);
    if (next.status !== prev.status && next.status !== "ready") cancel();
  });
  return () => {
    stop();
    abort.abort();
    cancel();
    leave();
  };
}
