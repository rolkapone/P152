import { selectionLayout } from "../math/selectionLayout";
import { FitMarks, createFitDisplay } from "./FitMarks";
import type { Ref } from "react";
import type { TFunction } from "i18next";
import { Vector3, type Camera } from "three";
import { objectFootprint, type DeskSpec } from "../../core";
import { useSetupDocument, useSceneView, useShellLayout, type SceneObject } from "../../state";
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
      fixed: spec.type === "monitor-arm" ? boxes[0]!.length : 0,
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
    const angle = ((transform.rotationY - objects[index]!.transform.rotationY) * Math.PI) / 180,
      c = Math.cos(angle),
      s = Math.sin(angle);
    let path = "";
    for (const { local, points, fixed } of volumes[index]!) {
      for (let i = 0; i < local.length; i++) {
        const v = local[i]!;
        project(
          points[i]!.set(
            (i < fixed ? v.x : v.x * c + v.z * s) + transform.x,
            v.y + desk.heightMm + support,
            (i < fixed ? v.z : v.z * c - v.x * s) + transform.z,
          ),
        );
      }
      path += hull(points);
    }
    return path;
  }
  const viewport = root.closest<HTMLElement>("[data-scene-status]");
  const fit = createFitDisplay(root, desk, objects, project, hull, outline, t);
  const mark = new Vector3();
  const neighbours = objects.slice(1).map(() => new Vector3());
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
      const badges = fit(index, labels);
      selected(outline(index));
      const bar = viewport?.querySelector<HTMLElement>("[data-actions]");
      const grip = viewport?.querySelector<HTMLElement>("[data-grip]");
      if (useSceneView.getState().holding || !labels.hidden) {
        if (bar) bar.style.visibility = "hidden";
        if (grip) grip.style.visibility = "hidden";
      } else if (index >= 0 && bar && viewport) {
        const zone = useShellLayout.getState().freeZone;
        const dock = viewport.querySelector<HTMLElement>("[data-view-dock]");
        let x = Infinity,
          y = Infinity,
          r = -Infinity,
          b = -Infinity;
        for (const box of volumes[index]!)
          for (const p of box.points) {
            x = Math.min(x, p.x);
            y = Math.min(y, p.y);
            r = Math.max(r, p.x);
            b = Math.max(b, p.y);
          }
        let n = 0;
        for (let i = 0; i < objects.length; i++) {
          if (i === index) continue;
          const { transform, spec, support } = layer.pose(i);
          project(
            neighbours[n++]!.set(
              transform.x,
              desk.heightMm + support + spec.heightMm / 2,
              transform.z,
            ),
          );
        }
        const { bar: pos, handle } = selectionLayout(
          {
            x: zone.left + 8,
            y: zone.top + 8,
            w: zone.width - zone.left - zone.right - 16,
            h: (dock?.offsetTop ?? h - 80) - zone.top - 16,
          },
          { x, y, w: r - x, h: b - y },
          bar.offsetWidth,
          bar.offsetHeight,
          badges,
          !!grip,
          neighbours,
        );
        function put(node: HTMLElement, px: number, py: number, hidden: boolean) {
          node.style.transform = "translate(" + Math.round(px) + "px," + Math.round(py) + "px)";
          node.style.visibility = hidden ? "hidden" : "";
        }
        put(bar, pos.x, pos.y, false);
        if (grip) {
          grip.dataset["cx"] = String((x + r) / 2);
          grip.dataset["cy"] = String((y + b) / 2);
          put(grip, handle?.x ?? 0, handle?.y ?? 0, !handle);
        }
      }
      hovered(hover === index ? "" : outline(hover));
      if (!labels.hidden) guides("M" + at(0, y) + "L" + at(x, y) + "L" + at(x, 0));
    },
  };
}
