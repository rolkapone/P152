import { PerspectiveCamera, Vector3 } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import deskCorner from "../../../assets/catalog/object-types/desk-corner.json";
import deskRectType from "../../../assets/catalog/object-types/desk.json";
import studio from "../../../assets/catalog/scene/studio.json";
import { bundledCatalog } from "../../../tests/unit/helpers/bundledCatalog";
import {
  deskSpec,
  objectSpec,
  ObjectTypeSchema,
  StudioSceneSchema,
  studioDeskSpec,
  toStudioConfig,
  type DeskSpec,
  type PlacedObject,
} from "../../core";
import {
  cameraLimits,
  isInside,
  lensShiftFor,
  positionOf,
  posesEqual,
  viewPose,
} from "../math/camera";
import { deskVolumeOf } from "../math/deskLayout";
import type { ScreenZone } from "../math/framing";
import { DEG2RAD } from "../math/units";
import { stepFor, ViewRig } from "./viewRig";

// jsdom project: the studio file is imported directly (the disk helpers are Node-only).
const config = toStudioConfig(StudioSceneSchema.parse(studio));
const ASPECT = 1366 / 768;

const rigs: ViewRig[] = [];
afterEach(() => {
  for (const rig of rigs.splice(0)) rig.dispose();
  vi.useRealTimers();
});

function makeRig(
  reducedMotion = false,
  freeZone: () => ScreenZone | null = () => null,
  objects: readonly PlacedObject[] = [],
) {
  let now = 0;
  const camera = new PerspectiveCamera(config.camera.fovDeg, ASPECT, 0.1, 40);
  const element = document.createElement("div");
  const invalidate = vi.fn();
  const onPointerViewChange = vi.fn();
  const rig = new ViewRig({
    camera,
    element,
    config,
    reducedMotion,
    invalidate,
    onPointerViewChange,
    now: () => now,
    freeZone,
    objects,
  });
  rigs.push(rig);
  const advance = (ms: number) => {
    now += ms;
    rig.frame(ms / 1000);
  };
  /** Runs frames until the damping settles. */
  const settle = () => {
    for (let i = 0; i < 200; i++) advance(16);
  };
  return { rig, camera, element, invalidate, onPointerViewChange, advance, settle };
}

it("ends a camera drag when a dialog opens, and only then", () => {
  const { rig } = makeRig();
  const cancel = vi.spyOn(rig.controls, "cancel");
  const toggle = (target: HTMLElement, newState: string) => {
    document.body.append(target);
    target.dispatchEvent(Object.assign(new Event("beforetoggle"), { newState }));
    target.remove();
  };
  toggle(document.createElement("dialog"), "closed");
  toggle(document.createElement("div"), "open");
  expect(cancel).not.toHaveBeenCalled();
  toggle(document.createElement("dialog"), "open");
  expect(cancel).toHaveBeenCalledOnce();
});

describe("stepFor (keyboard steps)", () => {
  it("turns 15 degrees left / right, tilts 10 degrees up / down", () => {
    expect(stepFor({ type: "turn", direction: "left" }, 1.4)).toEqual({
      kind: "turn",
      azimuth: 15 * DEG2RAD,
      polar: 0,
    });
    expect(stepFor({ type: "turn", direction: "right" }, 1.4)).toMatchObject({
      azimuth: -15 * DEG2RAD,
    });
    expect(stepFor({ type: "turn", direction: "up" }, 1.4)).toMatchObject({
      azimuth: 0,
      polar: -10 * DEG2RAD,
    });
    expect(stepFor({ type: "turn", direction: "down" }, 1.4)).toMatchObject({
      polar: 10 * DEG2RAD,
    });
  });

  it("zooms by 10 %", () => {
    expect(stepFor({ type: "zoom", direction: "in" }, 1.4)).toEqual({ kind: "zoom", factor: 0.9 });
    expect(stepFor({ type: "zoom", direction: "out" }, 1.4)).toEqual({
      kind: "zoom",
      factor: 1 / 0.9,
    });
  });

  it("moves by 5 % of the desk width", () => {
    const step = (direction: "left" | "right" | "up" | "down") =>
      stepFor({ type: "move", direction }, 1.4) as { right: number; up: number };
    expect(step("right").right).toBeCloseTo(0.07);
    expect(step("right").up).toBe(0);
    expect(step("left").right).toBeCloseTo(-0.07);
    expect(step("up")).toMatchObject({ right: 0 });
    expect(step("up").up).toBeCloseTo(0.07);
    expect(step("down").up).toBeCloseTo(-0.07);
  });
});

describe("ViewRig", () => {
  it("starts on the Reset view, with a grab cursor", () => {
    const { rig, camera, element } = makeRig();
    expect(posesEqual(rig.endPose(), viewPose(config, "reset", ASPECT), 1e-6)).toBe(true);
    const expected = positionOf(viewPose(config, "reset", ASPECT));
    expect(camera.position.distanceTo(new Vector3(...expected))).toBeLessThan(1e-6);
    expect(element.dataset["cursor"]).toBe("grab");
  });

  it("draws the target above the centre of the screen (lens shift for the view bar)", () => {
    const { rig, camera } = makeRig();
    camera.updateMatrixWorld();
    const target = rig.controls.getTarget(new Vector3()).project(camera);
    expect(target.x).toBeCloseTo(0);
    expect(target.y).toBeCloseTo(lensShiftFor(rig.controls.polarAngle));
    expect(target.y).toBeGreaterThan(0.25);
    camera.aspect = 0.5; // a resize keeps the shift
    camera.updateProjectionMatrix();
    expect(rig.controls.getTarget(new Vector3()).project(camera).y).toBeCloseTo(target.y);
    // seen from above, the shift only clears the view bar
    rig.setReducedMotion(true);
    rig.run({ type: "view", view: "top" });
    rig.frame(0.016);
    camera.updateMatrixWorld();
    expect(rig.controls.getTarget(new Vector3()).project(camera).y).toBeCloseTo(0.1, 2);
  });

  it("glides to Top in 480 ms with an in-out curve, then stops", () => {
    const { rig, advance, invalidate } = makeRig();
    const from = rig.endPose();
    const top = viewPose(config, "top", ASPECT);
    expect(rig.run({ type: "view", view: "top" })).toEqual({ limitReached: false });
    expect(rig.transitioning).toBe(true);
    advance(120); // 25 %: an in-out curve has covered much less than 25 %
    const quarter = rig.endPose();
    const covered = (quarter.polar - from.polar) / (top.polar - from.polar);
    expect(covered).toBeGreaterThan(0);
    expect(covered).toBeLessThan(0.15);
    advance(120);
    advance(120);
    advance(120);
    expect(rig.transitioning).toBe(false);
    expect(posesEqual(rig.endPose(), top, 1e-6)).toBe(true);
    expect(invalidate).toHaveBeenCalled();
  });

  it("jumps to the view without animation under prefers-reduced-motion", () => {
    const { rig, camera } = makeRig(true);
    rig.run({ type: "view", view: "front" });
    expect(rig.transitioning).toBe(false);
    rig.frame(0.016);
    const front = positionOf(viewPose(config, "front", ASPECT));
    expect(camera.position.distanceTo(new Vector3(...front))).toBeLessThan(1e-6);
  });

  it("Reset view returns exactly to the default view after limits were reached", () => {
    const { rig, settle } = makeRig(true);
    for (let i = 0; i < 30; i++) rig.run({ type: "zoom", direction: "in" });
    for (let i = 0; i < 30; i++) rig.run({ type: "turn", direction: "left" });
    for (let i = 0; i < 30; i++) rig.run({ type: "move", direction: "right" });
    settle();
    rig.run({ type: "view", view: "reset" });
    settle();
    expect(posesEqual(rig.endPose(), viewPose(config, "reset", ASPECT), 1e-6)).toBe(true);
  });

  it("a user action interrupts the transition where it is (no jump)", () => {
    const { rig, advance, onPointerViewChange } = makeRig();
    rig.run({ type: "view", view: "top" });
    advance(200);
    const midway = rig.endPose();
    rig.controls.dispatchEvent({ type: "control" }); // wheel / drag
    expect(rig.transitioning).toBe(false);
    expect(onPointerViewChange).toHaveBeenCalledOnce();
    expect(posesEqual(rig.endPose(), midway, 1e-9)).toBe(true);
  });

  it("a keyboard step during a transition interrupts it", () => {
    const { rig, advance } = makeRig();
    rig.run({ type: "view", view: "front" });
    advance(100);
    rig.run({ type: "zoom", direction: "out" });
    expect(rig.transitioning).toBe(false);
  });

  it("shows the move / grabbing cursor while dragging", () => {
    const { rig, element } = makeRig();
    rig.controls.dispatchEvent({ type: "controlstart" });
    expect(element.dataset["cursor"]).toBe("grabbing");
    rig.controls.dispatchEvent({ type: "controlend" });
    expect(element.dataset["cursor"]).toBe("grab");
  });

  it("reports the zoom limit and never goes under 0.9 m nor into the desk", () => {
    const { rig, camera, settle } = makeRig();
    const limits = cameraLimits(config);
    let reached = false;
    for (let i = 0; i < 40; i++) {
      reached = rig.run({ type: "zoom", direction: "in" }).limitReached || reached;
      for (let j = 0; j < 3; j++) rig.run({ type: "turn", direction: "down" });
      rig.frame(0.016);
      expect(camera.position.y).toBeGreaterThanOrEqual(limits.minCameraY - 1e-6);
      expect(isInside(camera.position.toArray(), limits.keepOut)).toBe(false);
    }
    settle();
    expect(reached).toBe(true);
    expect(rig.endPose().radius).toBeCloseTo(limits.minDistance);
    expect(camera.position.y).toBeGreaterThanOrEqual(limits.minCameraY - 1e-6);
  });

  it("lowers the allowed tilt when a zoom brings the camera too low", () => {
    const { rig, camera, settle } = makeRig(true);
    rig.run({ type: "view", view: "front" });
    rig.controls.maxPolarAngle = Math.PI / 2;
    void rig.controls.rotatePolarTo(88 * DEG2RAD, false);
    void rig.controls.dollyTo(0.8, false); // as a wheel would do
    rig.frame(0.016);
    settle();
    expect(camera.position.y).toBeGreaterThanOrEqual(0.9 - 1e-6);
  });

  it("raises the zoom-out limit to a framing narrower than the reference windows", () => {
    const narrow: ScreenZone = { top: 53, left: 560, right: 560, width: 1366, height: 768 };
    const { rig } = makeRig(true, () => narrow);
    const deskLimit = cameraLimits(config).maxDistance;
    expect(rig.limits.maxDistance).toBeGreaterThan(deskLimit);
    expect(rig.endPose().radius).toBeGreaterThan(deskLimit);
    expect(rig.endPose().radius).toBeLessThanOrEqual(rig.limits.maxDistance + 1e-9);
  });

  it("releases the element on dispose", () => {
    const { rig, element } = makeRig();
    rig.dispose();
    expect(element.dataset["cursor"]).toBeUndefined();
    rigs.splice(rigs.indexOf(rig), 1);
  });
});

/** 1366 × 768 Studio window: toolbar 53, sidebar 248, inspector 312 (UX-8). */
const STUDIO: ScreenZone = { top: 53, left: 248, right: 312, width: 1366, height: 768 };
const CLOSED: ScreenZone = { ...STUDIO, left: 0, right: 0 };

/** Desk corners on screen, in CSS px of the 1366 × 768 view, as rendered by the camera. */
function deskRect(camera: PerspectiveCamera) {
  camera.updateMatrixWorld();
  const { min, max } = (() => {
    const w = config.desk.widthMm / 2000;
    const d = config.desk.depthMm / 2000;
    return { min: [-w, 0, -d], max: [w, config.desk.heightMm / 1000, d] };
  })();
  const rect = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  const point = new Vector3();
  for (const x of [min[0]!, max[0]!]) {
    for (const y of [min[1]!, max[1]!]) {
      for (const z of [min[2]!, max[2]!]) {
        point.set(x, y, z).project(camera);
        const px = ((point.x + 1) / 2) * STUDIO.width;
        const py = ((1 - point.y) / 2) * STUDIO.height;
        rect.left = Math.min(rect.left, px);
        rect.right = Math.max(rect.right, px);
        rect.top = Math.min(rect.top, py);
        rect.bottom = Math.max(rect.bottom, py);
      }
    }
  }
  return rect;
}

function expectInside(camera: PerspectiveCamera, zone: ScreenZone) {
  const rect = deskRect(camera);
  expect(rect.left).toBeGreaterThanOrEqual(zone.left + 24);
  expect(rect.right).toBeLessThanOrEqual(zone.width - zone.right - 24);
  expect(rect.top).toBeGreaterThanOrEqual(zone.top + 24);
}

describe("ViewRig in the free zone (US-005 UX-8)", () => {
  it("shows a clipped monitor without changing the orbit or disturbing a visible one", () => {
    const item = {
      id: "panel",
      spec: objectSpec(bundledCatalog(), "monitor.generic", {})!,
      transform: { x: 650, z: 0, rotationY: 0 },
    };
    const { rig, camera, settle } = makeRig(true, () => STUDIO, [item]);
    rig.run({ type: "view", view: "top" });
    settle();
    const before = rig.endPose();
    rig.showArea(["panel"]);
    expect(posesEqual(rig.endPose(), before, 1e-8)).toBe(true);
    for (let i = 0; i < 20; i++) rig.run({ type: "zoom", direction: "in" });
    settle();
    const x = () => {
      camera.updateMatrixWorld();
      return ((new Vector3(0.95, 1, 0).project(camera).x + 1) * STUDIO.width) / 2;
    };
    const right = STUDIO.width - STUDIO.right;
    expect(x()).toBeGreaterThan(right);
    const zoom = rig.endPose();
    rig.showArea(["panel"]);
    settle();
    expect(rig.endPose().polar).toBeCloseTo(zoom.polar, 6);
    expect(rig.endPose().azimuth).toBeCloseTo(zoom.azimuth, 6);
    expect(x()).toBeLessThan(right);
  });

  it("starts framed between the panels, with a margin of at least 24 px", () => {
    const { rig, camera } = makeRig(true, () => STUDIO);
    expect(posesEqual(rig.endPose(), viewPose(config, "reset", ASPECT, rig.limits, STUDIO))).toBe(
      true,
    );
    expectInside(camera, STUDIO);
    // The target is drawn at the centre of the free zone (left of the window centre here).
    const target = rig.controls.getTarget(new Vector3()).project(camera);
    expect(((target.x + 1) / 2) * 1366).toBeCloseTo((248 + 1366 - 312) / 2);
  });

  it.each(["top", "front", "reset"] as const)("%s frames the desk in the free zone", (view) => {
    const { rig, camera } = makeRig(true, () => STUDIO);
    rig.run({ type: "view", view });
    rig.frame(0.016);
    expectInside(camera, STUDIO);
  });

  it("collapsing a panel never moves the camera; the next view command uses the new zone", () => {
    let zone = STUDIO;
    const { rig, camera, invalidate } = makeRig(true, () => zone);
    const before = deskRect(camera);
    const pose = rig.endPose();
    invalidate.mockClear();
    zone = CLOSED;
    rig.freeZoneChanged();
    rig.frame(0.016);
    expect(deskRect(camera)).toEqual(before);
    expect(posesEqual(rig.endPose(), pose, 1e-12)).toBe(true);
    expect(invalidate).not.toHaveBeenCalled();
    rig.run({ type: "view", view: "reset" });
    rig.frame(0.016);
    expectInside(camera, CLOSED);
    // Centred in the window now (the free zone was left of its centre).
    const after = deskRect(camera);
    expect(after.right - after.left).toBeGreaterThanOrEqual(before.right - before.left - 1e-6);
    expect((after.left + after.right) / 2).toBeGreaterThan((before.left + before.right) / 2);
  });

  it("frames the start view again when the zone arrives late, until the view is touched", () => {
    let zone: ScreenZone | null = null;
    const { rig, camera } = makeRig(true, () => zone);
    zone = STUDIO;
    rig.freeZoneChanged();
    rig.frame(0.016);
    expectInside(camera, STUDIO);
    // Once framed in a zone, later changes wait for the next command.
    zone = CLOSED;
    rig.freeZoneChanged();
    rig.frame(0.016);
    expectInside(camera, STUDIO);
  });

  it("never reframes a view the user has already moved", () => {
    let zone: ScreenZone | null = null;
    const { rig } = makeRig(true, () => zone);
    rig.run({ type: "turn", direction: "left" });
    const turned = rig.endPose();
    zone = STUDIO;
    rig.freeZoneChanged();
    expect(posesEqual(rig.endPose(), turned, 1e-12)).toBe(true);
  });

  it("the lens glides with the transition to the new zone (no jump at its start)", () => {
    let zone = STUDIO;
    const { rig, camera, advance } = makeRig(false, () => zone);
    const centreX = () => {
      camera.updateMatrixWorld();
      return rig.controls.getTarget(new Vector3()).project(camera).x;
    };
    const start = centreX();
    zone = CLOSED;
    rig.run({ type: "view", view: "reset" });
    advance(0);
    expect(centreX()).toBeCloseTo(start, 6);
    advance(240);
    expect(centreX()).toBeGreaterThan(start);
    expect(centreX()).toBeLessThan(0);
    for (let i = 0; i < 4; i++) advance(120);
    expect(centreX()).toBeCloseTo(0, 6);
  });
});

describe("ViewRig: change of desk (US-006 UX-10, UX-11)", () => {
  const corner = ObjectTypeSchema.parse(deskCorner);
  const rect = ObjectTypeSchema.parse(deskRectType);
  const LARGE_L = deskSpec(corner, { width: 1800, depth: 1600, armDepth: 700, wingWidth: 700 })!;
  const COMPACT = deskSpec(rect, { width: 1000, depth: 600 })!;

  it("clamps the displayed target when history restores a smaller desk", () => {
    const { rig, advance } = makeRig(true, () => STUDIO);
    rig.setDesk(LARGE_L);
    void rig.controls.moveTo(rig.limits.pan.max[0], rig.endPose().target[1], 0, false);
    advance(16);
    const before = rig.endPose();
    rig.setDesk(COMPACT, false, [], true);
    advance(16);
    expect(before.target[0]).toBeGreaterThan(rig.limits.pan.max[0]);
    expect(rig.endPose().target[0]).toBeCloseTo(rig.limits.pan.max[0], 6);
    expect(rig.endPose().azimuth).toBeCloseTo(before.azimuth, 6);
  });

  /** Screen rectangle of the corners of a desk outline (floor and top), CSS px of STUDIO. */
  function outlineRect(
    camera: PerspectiveCamera,
    desk: DeskSpec,
    objects: readonly PlacedObject[] = [],
  ) {
    camera.updateMatrixWorld();
    const rect = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (const [x, y, z] of deskVolumeOf(desk, objects).points) {
      const point = new Vector3(x, y, z).project(camera);
      const px = ((point.x + 1) / 2) * STUDIO.width;
      const py = ((1 - point.y) / 2) * STUDIO.height;
      rect.left = Math.min(rect.left, px);
      rect.right = Math.max(rect.right, px);
      rect.top = Math.min(rect.top, py);
      rect.bottom = Math.max(rect.bottom, py);
    }
    return rect;
  }

  const { width, depth, height } = deskRectType.params;
  const standard = studioDeskSpec(config);
  const objects = [
    {
      spec: objectSpec(bundledCatalog(), "monitor.generic", { diagonalIn: 49, ratio: "16:10" })!,
      transform: { x: 0, z: -200, rotationY: 0 },
    },
  ];

  it("frames an existing or newly added tall monitor without changing the preset angle (US-010)", () => {
    const restored = makeRig(true, () => STUDIO, objects);
    const { rig, camera, advance, invalidate } = makeRig(true, () => STUDIO);
    const before = rig.endPose();
    expect(outlineRect(camera, standard, objects).top).toBeLessThan(STUDIO.top + 24);
    rig.setDesk(standard, false, objects);
    advance(16);
    expect(posesEqual(rig.endPose(), restored.rig.endPose())).toBe(true);
    expect(rig.endPose().polar).toBeCloseTo(before.polar, 8);
    expect(rig.endPose().azimuth).toBeCloseTo(before.azimuth, 8);
    expect(outlineRect(camera, standard, objects).top).toBeGreaterThanOrEqual(STUDIO.top + 24);
    expect(rig.transitioning).toBe(false);
    invalidate.mockClear();
    rig.setDesk(standard, false, objects);
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("retains manual keyboard and pointer poses until a preset is requested (US-010)", () => {
    const { rig, camera, advance } = makeRig(true, () => STUDIO);
    rig.run({ type: "turn", direction: "left" });
    rig.run({ type: "zoom", direction: "in" });
    rig.run({ type: "move", direction: "right" });
    const manual = rig.endPose();
    rig.setDesk(standard, false, objects);
    advance(16);
    expect(posesEqual(rig.endPose(), manual)).toBe(true);
    rig.run({ type: "view", view: "front" });
    advance(16);
    expect(outlineRect(camera, standard, objects).top).toBeGreaterThanOrEqual(STUDIO.top + 24);
    const front = rig.endPose();
    rig.controls.dispatchEvent({ type: "control" });
    rig.setDesk(standard, false, []);
    advance(16);
    expect(posesEqual(rig.endPose(), front)).toBe(true);
  });

  it("includes an addition mid-transition without restarting the 480 ms glide (US-010)", () => {
    const { rig, camera, advance } = makeRig(false, () => STUDIO);
    rig.run({ type: "view", view: "front" });
    advance(240);
    rig.setDesk(standard, false, objects);
    expect(rig.transitioning).toBe(true);
    advance(240);
    expect(rig.transitioning).toBe(false);
    expect(posesEqual(rig.endPose(), rig.viewPose("front"))).toBe(true);
    expect(outlineRect(camera, standard, objects).top).toBeGreaterThanOrEqual(STUDIO.top + 24);
  });

  it("includes the latest equipment in the pending custom-size reframe (US-010)", () => {
    vi.useFakeTimers();
    const { rig, camera, advance } = makeRig(false, () => STUDIO);
    rig.setDesk(COMPACT, true);
    vi.advanceTimersByTime(250);
    rig.setDesk(COMPACT, true, objects);
    expect(rig.transitioning).toBe(false);
    vi.advanceTimersByTime(150);
    expect(rig.transitioning).toBe(true);
    advance(480);
    expect(outlineRect(camera, COMPACT, objects).top).toBeGreaterThanOrEqual(STUDIO.top + 24);
  });
  const extremes = [width.min, width.max].flatMap((w) =>
    [depth.min, depth.max].flatMap((d) =>
      [height.min, height.max].map((h) => ({ width: w, depth: d, height: h })),
    ),
  );

  it.each(extremes)(
    "frames a custom $width × $depth × $height mm desk in every view, even after zoom (US-007)",
    (params) => {
      const desk = deskSpec(rect, params)!;
      const { rig, camera, advance } = makeRig(true, () => STUDIO);
      const checkFrame = () => {
        advance(16);
        const bounds = outlineRect(camera, desk);
        expect(bounds.left).toBeGreaterThanOrEqual(STUDIO.left + 24);
        expect(bounds.right).toBeLessThanOrEqual(STUDIO.width - STUDIO.right - 24);
        expect(bounds.top).toBeGreaterThanOrEqual(STUDIO.top + 24);
        expect(bounds.bottom).toBeLessThanOrEqual(STUDIO.height * 0.9 - 24);
        expect(camera.position.y).toBeGreaterThan(params.height / 1000);
      };
      for (const view of ["reset", "top", "front"] as const) {
        rig.setDesk(COMPACT);
        rig.run({ type: "view", view });
        const before = rig.endPose();
        rig.setDesk(desk);
        checkFrame();
        expect(rig.endPose().polar).toBeCloseTo(before.polar, 8);
        expect(rig.endPose().azimuth).toBeCloseTo(before.azimuth, 8);
        for (const direction of ["in", "out"] as const) {
          for (let i = 0; i < 32; i++) rig.run({ type: "zoom", direction });
          advance(16);
          expect(camera.position.y).toBeGreaterThan(params.height / 1000);
          expect(isInside(camera.position.toArray(), rig.limits.keepOut)).toBe(false);
          expect(camera.position.z).toBeLessThan(config.cyclorama.floorEndZ);
        }
        rig.run({ type: "view", view });
        checkFrame();
      }
      // Reframe from a hand-turned view at the lowest permitted tilt, near the back wall.
      rig.setDesk(COMPACT);
      rig.run({ type: "view", view: "reset" });
      for (let i = 0; i < 10; i++) rig.run({ type: "turn", direction: "right" });
      for (let i = 0; i < 4; i++) rig.run({ type: "turn", direction: "down" });
      advance(16);
      rig.setDesk(desk);
      checkFrame();
    },
  );

  it("keeps the orientation and frames the whole new desk in the free zone", () => {
    const { rig, camera } = makeRig(true, () => STUDIO);
    rig.run({ type: "turn", direction: "left" });
    rig.run({ type: "turn", direction: "up" });
    rig.frame(0.016);
    const turned = rig.endPose();
    for (const desk of [LARGE_L, COMPACT, deskSpec(corner, { orientation: "left" })!]) {
      rig.setDesk(desk);
      rig.frame(0.016);
      const pose = rig.endPose();
      expect(pose.polar).toBeCloseTo(turned.polar, 9);
      expect(pose.azimuth).toBeCloseTo(turned.azimuth, 9);
      const rect = outlineRect(camera, desk);
      expect(rect.left).toBeGreaterThanOrEqual(STUDIO.left + 24);
      expect(rect.right).toBeLessThanOrEqual(STUDIO.width - STUDIO.right - 24);
      expect(rect.top).toBeGreaterThanOrEqual(STUDIO.top + 24);
      expect(rect.bottom).toBeLessThanOrEqual(STUDIO.height * 0.9 - 24);
    }
  });

  it("derives the keep-out box and the zoom-out limit from the desk", () => {
    const { rig } = makeRig(true, () => STUDIO);
    rig.setDesk(LARGE_L);
    expect(rig.limits.keepOut.min[0]).toBeCloseTo(-1.0, 9);
    expect(rig.limits.keepOut.max[2]).toBeCloseTo(0.9, 9);
    expect(rig.limits.maxDistance).toBeGreaterThan(cameraLimits(config).maxDistance);
    // Keyboard moves follow the desk width (5 % of 1.8 m).
    const [x0, , z0] = rig.endPose().target;
    rig.run({ type: "move", direction: "right" });
    const [x1, , z1] = rig.endPose().target;
    expect(Math.hypot(x1 - x0, z1 - z0)).toBeCloseTo(0.09, 6);
  });

  it("stays on Top: the view reframes in the same orientation", () => {
    const { rig } = makeRig(true, () => STUDIO);
    rig.run({ type: "view", view: "top" });
    rig.setDesk(LARGE_L);
    const pose = rig.endPose();
    expect(pose.polar).toBeLessThan(0.1 * DEG2RAD);
    expect(pose.target).toEqual(config.camera.views.top.target);
  });

  it("does nothing for the same desk", () => {
    const { rig, invalidate } = makeRig(true, () => STUDIO);
    rig.setDesk(LARGE_L);
    const pose = rig.endPose();
    invalidate.mockClear();
    rig.setDesk(deskSpec(corner, { width: 1800, depth: 1600, armDepth: 700, wingWidth: 700 })!);
    expect(invalidate).not.toHaveBeenCalled();
    expect(posesEqual(rig.endPose(), pose, 1e-12)).toBe(true);
  });

  it("glides in 480 ms, interrupted by a drag", () => {
    const { rig, advance } = makeRig(false, () => STUDIO);
    const start = rig.endPose().radius;
    rig.setDesk(LARGE_L);
    expect(rig.transitioning).toBe(true);
    advance(240);
    expect(rig.transitioning).toBe(true);
    rig.controls.dispatchEvent({ type: "controlstart" });
    expect(rig.transitioning).toBe(false);
    expect(rig.endPose().radius).toBeGreaterThan(start);
  });

  it("updates custom limits at each step but runs just one glide after a burst (US-007)", () => {
    vi.useFakeTimers();
    const zone = vi.fn(() => STUDIO);
    const { rig, advance, camera } = makeRig(false, zone);
    zone.mockClear();
    const pose = rig.endPose();
    for (const width of [2000, 2100, 2200, 2300, 2400]) {
      vi.advanceTimersByTime(75);
      rig.setDesk(deskSpec(rect, { width })!, true);
      advance(75);
      expect(rig.limits.keepOut.max[0]).toBeCloseTo(width / 2000 + 0.1);
      expect(rig.transitioning).toBe(false);
    }
    vi.advanceTimersByTime(399);
    expect(zone).not.toHaveBeenCalled();
    expect(posesEqual(rig.endPose(), pose)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(zone).toHaveBeenCalledOnce();
    expect(rig.transitioning).toBe(true);
    advance(479);
    expect(rig.transitioning).toBe(true);
    advance(1);
    expect(rig.transitioning).toBe(false);
    expect(rig.endPose().radius).toBeGreaterThan(pose.radius);
    const bounds = outlineRect(camera, deskSpec(rect, { width: 2400 })!);
    expect(bounds.left).toBeGreaterThanOrEqual(STUDIO.left + 24);
    expect(bounds.right).toBeLessThanOrEqual(STUDIO.width - STUDIO.right - 24);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("jumps immediately under reduced motion, including a change during a burst", () => {
    vi.useFakeTimers();
    const { rig, camera, advance } = makeRig(false, () => STUDIO);
    const tall = deskSpec(rect, { height: 1300, width: 2400 })!;
    rig.setDesk(tall, true);
    advance(16);
    expect(camera.position.y).toBeGreaterThan(1.3);
    rig.setReducedMotion(true);
    expect(posesEqual(rig.endPose(), rig.viewPose("reset"))).toBe(true);
    rig.setDesk(COMPACT, true);
    expect(posesEqual(rig.endPose(), rig.viewPose("reset"))).toBe(true);
    expect(rig.transitioning).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    rig.setReducedMotion(false);
    rig.setDesk(tall, true);
    vi.advanceTimersByTime(400);
    advance(120);
    rig.setReducedMotion(true);
    expect(rig.transitioning).toBe(false);
    expect(posesEqual(rig.endPose(), rig.viewPose("reset"))).toBe(true);
  });

  it.each(["control", "controlstart", "keyboard", "dispose"] as const)(
    "cancels the pending custom reframe on %s",
    (action) => {
      vi.useFakeTimers();
      const { rig, invalidate } = makeRig();
      rig.setDesk(COMPACT, true);
      if (action === "keyboard") rig.run({ type: "zoom", direction: "out" });
      else if (action === "dispose") {
        rigs.pop();
        rig.dispose();
      } else rig.controls.dispatchEvent({ type: action });
      invalidate.mockClear();
      vi.advanceTimersByTime(400);
      expect(invalidate).not.toHaveBeenCalled();
      expect(rig.transitioning).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it("frames regular presets immediately instead of replaying a pending custom change", () => {
    vi.useFakeTimers();
    const zone = vi.fn(() => STUDIO);
    const { rig, advance } = makeRig(false, zone);
    zone.mockClear();
    rig.setDesk(COMPACT, true);
    rig.setDesk(LARGE_L);
    expect(rig.transitioning).toBe(true);
    vi.advanceTimersByTime(400);
    advance(480);
    expect(zone).toHaveBeenCalledOnce();
    expect(rig.transitioning).toBe(false);
    expect(posesEqual(rig.endPose(), rig.viewPose("reset"))).toBe(true);
  });

  it("brings the camera closer when it turns towards the back wall zoomed out (ADR-3D-11)", () => {
    const { rig, camera, settle } = makeRig(true);
    rig.setDesk(LARGE_L);
    for (let i = 0; i < 30; i++) rig.run({ type: "zoom", direction: "out" });
    for (let i = 0; i < 4; i++) rig.run({ type: "turn", direction: "down" });
    void rig.controls.moveTo(0, 0.72, -0.8, false); // target at the back of the desk
    void rig.controls.rotateAzimuthTo(109 * DEG2RAD, false); // as a drag would do
    settle();
    const wallZ = config.cyclorama.curveStartZ - config.cyclorama.radius;
    expect(camera.position.z).toBeGreaterThan(wallZ + 0.29);
    expect(rig.endPose().radius).toBeLessThan(rig.limits.maxDistance - 0.5);
  });
});

it("UX-2 stops an in-flight transition and requests no frames while held or idle", () => {
  const { camera, rig, advance, invalidate, settle } = makeRig();
  rig.run({ type: "view", view: "top" });
  advance(125);
  rig.holdObject(true);
  expect(rig.controls.enabled).toBe(false);
  const before = camera.position.clone();
  invalidate.mockClear();
  advance(500);
  expect(camera.position).toEqual(before);
  expect(invalidate).not.toHaveBeenCalled();
  rig.holdObject(false);
  expect(rig.controls.enabled).toBe(true);
  settle();
  invalidate.mockClear();
  advance(16);
  expect(invalidate).not.toHaveBeenCalled();
});

it("UX-2 does not catch up to a damped keyboard step on release", () => {
  const { camera, rig, advance, settle } = makeRig();
  rig.run({ type: "turn", direction: "left" });
  advance(10);
  const before = camera.position.clone();
  rig.holdObject(true);
  advance(20);
  rig.holdObject(false);
  settle();
  expect(camera.position.distanceTo(before)).toBeLessThan(1e-8);
});
