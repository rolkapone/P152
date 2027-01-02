import { FitMarks, createFitDisplay } from "./FitMarks";
import type { Ref } from "react";
import type { TFunction } from "i18next";
import { Vector3, type Camera } from "three";
import { objectFootprint, type DeskSpec } from "../../core";
import { useSetupDocument, useShellLayout, type SceneObject } from "../../state";
import type { ObjectLayer } from "./objectLayer";
import styles from "./MoveOverlay.module.css";

export function MoveOverlay({ ref }: { ref: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className={styles.overlay} aria-hidden="true">
      <svg width="100%" height="100%">
        <g data-hover="">
          <path />
          <path />
        </g>
        <g data-selected="">
          <path />
          <path />
        </g>
        <FitMarks />
        <g data-guides="">
          <path />
          <path />
        </g>
      </svg>
      <div data-dimensions="" hidden>
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

function stroke(root: HTMLElement, selector: string) {
  const paths = root.querySelectorAll(selector + " path");
  let last: string | undefined;
  return (value: string) => {
    if (value === last) return;
    last = value;
    paths[0]!.setAttribute("d", value);
    paths[1]!.setAttribute("d", value);
  };
}

// Project the hull of the oriented volumes, so the two strokes retain their CSS widths
// through a camera turn. Use a separate hull for each cabinet of a pair of speakers.
function hull(points: Vector3[]) {
  let start = points[0]!;
  for (const p of points) if (p.x < start.x || (p.x === start.x && p.y < start.y)) start = p;
  let from = start;
  let path = "M";
  for (let i = 0; i < points.length; i++) {
    path += from.x + " " + from.y + " ";
    let to = from;
    for (const p of points) {
      const x = to.x - from.x,
        y = to.y - from.y,
        u = p.x - from.x,
        v = p.y - from.y;
      const cross = x * v - y * u;
      if (cross < 0 || (cross === 0 && u * u + v * v > x * x + y * y)) to = p;
    }
    if (to === start) break;
    from = to;
  }
  return path + "Z";
}

export function createDisplay(
  root: HTMLElement,
  desk: DeskSpec,
  objects: readonly SceneObject[],
  layer: ObjectLayer,
  camera: Camera,
  invalidate: () => void,
  t: TFunction,
) {
  const selected = stroke(root, "[data-selected]"),
    hovered = stroke(root, "[data-hover]"),
    guides = stroke(root, "[data-guides]");
  const labels = root.querySelector<HTMLElement>("[data-dimensions]")!;
  // Localise once, then update only the number text nodes during the gesture.
  function readout(node: Element, pattern: string) {
    const value = document.createTextNode("");
    const [before, after] = pattern.split("\uFFFC");
    node.replaceChildren(before ?? "", value, after ?? "");
    return value;
  }
  const left = readout(labels.children[0]!, t("move.left", { x: "\uFFFC" }));
  const front = readout(labels.children[1]!, t("move.front", { y: "\uFFFC" }));
  const hint = labels.children[2]!;
  const volumes = objects.map(({ spec, transform }) => {
    const parts = objectFootprint(spec, { ...transform, x: 0, z: 0 });
    const boxes = parts.map((part) =>
      part.corners.flatMap(([x, z]) => [
        new Vector3(x, part.minY, z),
        new Vector3(x, part.maxY, z),
      ]),
    );
    return (spec.type === "speakers" ? boxes : [boxes.flat()]).map((local) => ({
      local,
      points: local.map(() => new Vector3()),
    }));
  });
  let hover = -1,
    width = 0,
    height = 0;
  let x = NaN,
    y = NaN,
    free: boolean | undefined;
  function project(p: Vector3) {
    p.multiplyScalar(0.001).project(camera);
    p.x = Math.round((1 + p.x) * width * 5) / 10;
    p.y = Math.round((1 - p.y) * height * 5) / 10;
    return p;
  }
  function outline(index: number) {
    if (index < 0) return "";
    const { transform, support } = layer.pose(index);
    let path = "";
    for (const { local, points } of volumes[index]!) {
      for (let i = 0; i < local.length; i++) {
        const v = local[i]!;
        project(
          points[i]!.set(v.x + transform.x, v.y + desk.heightMm + support, v.z + transform.z),
        );
      }
      path += hull(points);
    }
    return path;
  }
  const fit = createFitDisplay(root, desk, objects, project, hull, outline, t);
  const mark = new Vector3();
  function at(x: number, y: number) {
    const p = project(mark.set(x - desk.widthMm / 2, desk.heightMm, desk.depthMm / 2 - y));
    return p.x + " " + p.y;
  }
  return {
    hover(index: number) {
      if (index === hover) return;
      hover = index;
      invalidate();
    },
    show(nextX: number, nextY: number, nextFree: boolean, pointerY: number) {
      if (nextX !== x) left.data = String(nextX);
      if (nextY !== y) front.data = String(nextY);
      if (nextFree !== free) hint.textContent = t(nextFree ? "move.free" : "move.help");
      x = nextX;
      y = nextY;
      free = nextFree;
      const below = pointerY < useShellLayout.getState().freeZone.top + 132;
      if (labels.hasAttribute("data-below") !== below) labels.toggleAttribute("data-below", below);
      if (labels.hidden) labels.hidden = false;
    },
    hide() {
      labels.hidden = true;
      guides("");
      x = y = NaN;
    },
    draw(w: number, h: number) {
      const id = useSetupDocument.getState().selectedId;
      let index = -1;
      for (let i = 0; i < objects.length; i++)
        if (objects[i]!.id === id) {
          index = i;
          break;
        }
      width = w;
      height = h;
      camera.updateMatrixWorld();
      fit(index, labels);
      selected(outline(index));
      hovered(hover === index ? "" : outline(hover));
      if (!labels.hidden) guides("M" + at(0, y) + "L" + at(x, y) + "L" + at(x, 0));
    },
  };
}
