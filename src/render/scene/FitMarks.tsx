import type { TFunction } from "i18next";
import { Vector3 } from "three";
import { deskOutline, evaluateFit, type DeskSpec, type PointMm, type FitAlert } from "../../core";
import {
  documentFit,
  useSetupDocument,
  useShellLayout,
  usedPercent,
  type SceneObject,
} from "../../state";
import { STAND_PLATE_MM } from "../generators/monitor";
import styles from "./FitMarks.module.css";

const MAX_LABELS = 8;
const MAX_HATCH_POLYGONS = 64;
/** Beyond this many errors, a selected object shows the detail of its own alerts only. */
const MAX_DETAILED_ERRORS = 3;
export function FitMarks() {
  return (
    <g className={styles.fit}>
      <defs>
        <pattern
          id="fit-stripes"
          width="9"
          height="9"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(35)"
        >
          <rect width="9" height="9" fill="var(--scene-error)" opacity=".14" />
          <rect width="4" height="9" fill="var(--color-error-bg)" />
          <rect x="1" width="2" height="9" fill="var(--scene-error)" />
        </pattern>
      </defs>
      <g data-warning="">
        <path />
        <path />
      </g>
      <path data-hatch="" />
      <g data-error="">
        <path />
        <path />
      </g>
      {Array.from({ length: MAX_LABELS }, (_, i) => (
        <g key={i} data-fit-label="" visibility="hidden">
          <line />
          <rect height="30" rx="15" />
          <g transform="translate(18 15)">
            <g data-cross="">
              <circle r="8" />
              <polyline points="-3,-3 3,3" />
              <polyline points="-3,3 3,-3" />
            </g>
            <g data-triangle="">
              <polygon points="0,-9 9,7 -9,7" />
              <polyline points="0,-3 0,1" />
              <circle cy="4" r=".5" />
            </g>
          </g>
          <text x="33" y="20" />
        </g>
      ))}
    </g>
  );
}

function attribute(element: Element, key: string, value: string) {
  if (element.getAttribute(key) !== value) element.setAttribute(key, value);
}

export function createFitDisplay(
  root: HTMLElement,
  desk: DeskSpec,
  objects: readonly SceneObject[],
  project: (p: Vector3) => Vector3,
  hull: (points: Vector3[]) => string,
  outline: (index: number) => string,
  t: TFunction,
) {
  const indices = new Map(objects.map(({ id }, i) => [id, i]));
  const labels = Array.from(root.querySelectorAll("[data-fit-label]"), (node) => ({
    node,
    box: node.querySelector("rect")!,
    text: node.querySelector("text")!,
    line: node.querySelector("line")!,
  }));
  const edges = (key: string) => {
    const paths = root.querySelectorAll(key + " path");
    return (d: string) => {
      for (const path of paths) attribute(path, "d", d);
    };
  };
  const error = edges("[data-error]"),
    warning = edges("[data-warning]");
  const stripes = root.querySelector("[data-hatch]")!;
  const point = ([x, z]: PointMm, y = 0) => project(new Vector3(x, desk.heightMm + y, z));
  const taken: { x: number; y: number; w: number }[] = [];
  return (selected: number, dimensions: HTMLElement) => {
    const state = useSetupDocument.getState();
    let alerts = documentFit(state).alerts;
    if (state.preview && state.setup && state.catalog) {
      const start = import.meta.env.VITE_E2E === "true" ? performance.now() : 0;
      alerts = evaluateFit({ ...state.setup, objects: state.preview }, state.catalog);
      if (import.meta.env.VITE_E2E === "true")
        window.__p152perf?.recordFit(performance.now() - start, alerts.length);
    }
    const zone = useShellLayout.getState().freeZone;
    const top =
      zone.top + 8 + (!dimensions.hidden && !dimensions.hasAttribute("data-below") ? 90 : 0);
    const bottom =
      zone.height - 80 - (!dimensions.hidden && dimensions.hasAttribute("data-below") ? 90 : 0);
    taken.length = 0;
    function badge(a: FitAlert, points: Vector3[]) {
      if (taken.length >= MAX_LABELS || !points.length) return;

      const text =
        a.code === "deskDepth"
          ? t("alerts.depthBadge", { gap: Math.round(a.mm) })
          : a.code === "occupancy"
            ? t("alerts.used", { used: usedPercent(a) })
            : a.code === "keyboardClearance"
              ? t("alerts.free", { mm: Math.round(a.mm) })
              : t("properties.mm", { value: Math.round(a.mm) });
      const w = 46 + text.length * 8.6;
      const xs = points.map((p) => p.x),
        ys = points.map((p) => p.y);
      const left = Math.min(...xs),
        right = Math.max(...xs),
        low = Math.max(...ys),
        high = Math.min(...ys);
      if (
        right < zone.left ||
        left > zone.width - zone.right ||
        low < zone.top ||
        high > zone.height
      )
        return;
      const depth = a.code === "deskDepth";
      const cx = depth ? right - w / 2 : (left + right) / 2;
      const x = Math.round(
        Math.max(zone.left + 6, Math.min(cx - w / 2, zone.width - zone.right - w - 6)),
      );
      const below =
        depth || a.code === "keyboardClearance" || (a.code === "overflow" && a.side === "front");
      const above = high - (a.code === "overflow" ? 50 : 42);
      const options = below ? [low + 12, above] : [above, low + 12];
      if (depth) options.push(bottom - 31, top);
      for (const pos of options) {
        const y = Math.round(pos);
        if (
          y < top ||
          y + 30 > bottom ||
          taken.some((b) => Math.abs(b.y - y) < 36 && b.x + b.w + 6 > x && x + w + 6 > b.x)
        )
          continue;
        const { node, box, text: content, line } = labels[taken.length]!;
        taken.push({ x, y, w });
        attribute(node, "visibility", "visible");
        attribute(node, "transform", `translate(${x} ${y})`);
        attribute(node, "data-fit-label", a.severity);
        attribute(node, "data-finding", a.code);
        attribute(box, "width", String(w));
        const anchor = Math.max(14, Math.min(w - 14, cx - x));
        attribute(line, "x1", String(anchor));
        attribute(line, "x2", String(cx - x));
        attribute(line, "y1", "15");
        attribute(line, "y2", String((y < high ? high : low) - y));
        if (content.textContent !== text) content.textContent = text;
        return;
      }
    }
    let hatches = "",
      tips = "",
      errors = "";
    const marked = new Set<string>();
    let remaining = MAX_HATCH_POLYGONS;
    const mark = (id: string) => {
      if (marked.has(id)) return "";
      marked.add(id);
      return outline(indices.get(id) ?? -1);
    };
    const id = objects[selected]?.id;
    const own = (a: FitAlert) =>
      (a.code === "deskDepth" && (a.monitorId === id || a.keyboardId === id)) ||
      ("objectId" in a && a.objectId === id && a.severity !== "info") ||
      (a.code === "overlap" && a.otherId === id);
    const focused =
      alerts.filter((a) => a.severity === "error").length > MAX_DETAILED_ERRORS && alerts.some(own);
    for (const a of alerts) {
      const detailed = !focused || own(a);
      if (a.code === "deskDepth") {
        if (!detailed) continue;
        const area = a.polygon.map((p) => point(p));
        hatches += hull(area);
        badge(a, area);
      } else if (a.severity === "error") {
        errors += mark(a.objectId);
        if (a.code === "overlap") errors += mark(a.otherId);
        if (!detailed) continue;
        const area: Vector3[] = [];
        for (const [i, polygon] of a.polygons.entries()) {
          if (!remaining) break;
          remaining--;
          const [lo, top] = a.heights[i]!;
          const owner = objects[indices.get(a.objectId) ?? -1]?.spec;
          // The stand collision box includes its post. Only the plate spans the full base.
          const hi =
            a.code === "overflow" &&
            owner?.type === "monitor" &&
            owner.base &&
            Math.abs(top - lo - owner.base.heightMm) < 1e-6
              ? lo + STAND_PLATE_MM
              : top;
          const points = polygon.flatMap((p) => [point(p, lo), point(p, hi)]);
          hatches += hull(points);
          area.push(...points);
        }
        badge(a, area);
      } else if (detailed && a.severity === "warning") {
        const points = (a.code === "occupancy" ? deskOutline(desk) : a.polygon).map((p) =>
          point(p),
        );
        if (a.code === "keyboardClearance") tips += mark(a.objectId);
        if (points.length) tips += "M" + points.map((p) => p.x + " " + p.y).join("L") + "Z";
        badge(a, points);
      }
    }
    root.toggleAttribute("data-selected-alert", selected >= 0 && marked.has(objects[selected]!.id));
    for (let i = taken.length; i < labels.length; i++)
      attribute(labels[i]!.node, "visibility", "hidden");
    error(errors);
    warning(tips);
    attribute(stripes, "d", hatches);
    return taken;
  };
}
