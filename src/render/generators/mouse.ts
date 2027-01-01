import {
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Float32BufferAttribute,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import type { MouseSpec } from "../../core";
import { slotGeometry, type SlotGeometry } from "./parts";

// Heights, relative X/Z radii and palm offsets of the 65 × 120 × 38 mm design study.
const PROFILE = [
  [0, 0.89, 0.92, 0],
  [4, 1, 1, 0],
  [10, 0.99, 0.99, 0],
  [17, 0.96, 0.93, 2],
  [24, 0.89, 0.79, 4],
  [31, 0.69, 0.58, 9],
  [36, 0.42, 0.33, 13],
] as const;
const RING = 28;

/** Closed section loft with a flat sole and a single vertex at the palm rest. */
function shell(): BufferGeometry {
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  for (const [j, [height, rx, rz, offset]] of PROFILE.entries()) {
    for (let i = 0; i < RING; i++) {
      const angle = (i * 2 * Math.PI) / RING;
      positions.push(rx * 32.5 * Math.sin(angle), height, rz * 60 * Math.cos(angle) + offset);
      uv.push(i / RING, height / 38);
      if (j === 0) continue;
      const a = i + (j - 1) * RING;
      const b = ((i + 1) % RING) + (j - 1) * RING;
      indices.push(a, b, a + RING, b, b + RING, a + RING);
    }
  }
  const peak = RING * PROFILE.length;
  const last = peak - RING;
  positions.push(0, 38, 16, 0, 0, 0);
  uv.push(0.5, 1, 0.5, 0);
  for (let i = 0; i < RING; i++) {
    const next = (i + 1) % RING;
    indices.push(last + i, last + next, peak, next, i, peak + 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function seam(points: Vector3[], segments: number, radius: number) {
  return new TubeGeometry(new CatmullRomCurve3(points), segments, radius, 4, false);
}

export function mouseGeometries(spec: MouseSpec): SlotGeometry[] {
  const arc = PROFILE.slice(2).map(([y, rx, rz, z]) => {
    const x = 32.5 * rx * Math.sqrt(1 - (z / (rz * 60)) ** 2);
    return new Vector3(x - 0.72, y, 0);
  });
  const mirrored = arc.map(({ x, y }) => new Vector3(-x, y, 0)).reverse();
  const details = [
    new CylinderGeometry(11, 11, 9, 24).rotateZ(Math.PI / 2).translate(0, 26, -24),
    ...[-4, 4].map((x) =>
      new TorusGeometry(11, 0.55, 4, 14).rotateY(Math.PI / 2).translate(x, 26, -24),
    ),
    seam(
      [
        new Vector3(0, 10, -58.6),
        new Vector3(0, 17, -54),
        new Vector3(0, 24, -43),
        new Vector3(0, 27, -34),
      ],
      7,
      1.08,
    ),
    seam([new Vector3(0, 34.4, -15), new Vector3(0, 36.3, -7), new Vector3(0, 37, 0)], 4, 1),
    seam([...arc, new Vector3(0, 36.8, 0), ...mirrored], 16, 0.94),
  ];
  const fit = (part: BufferGeometry) =>
    part.scale(spec.widthMm / 65, spec.heightMm / 38, spec.depthMm / 120);
  return [slotGeometry("body", [fit(shell())]), slotGeometry("accent", details.map(fit))];
}
