/** Fixed, local fixtures for the E2E-only PerfProbe. No object data comes from the caller. */
import {
  defaultDesk,
  deskForChoice,
  parseSetup,
  type Catalog,
  type ObjectSpec,
  type SetupObject,
  type SetupV1,
} from "../../core";

type Kind = ObjectSpec["type"];
type Params = SetupObject["params"];
type Sample = [type: Kind, x: number, z: number, params?: Params, rotationY?: number];

const reference: Sample[] = [
  ["monitor", 45, -220],
  ["pc-case", -535, -65],
  ["mousepad", 115, 105],
  ["keyboard", 45, 120],
  ["mouse", 395, 110],
];

/** Four back-to-back workstations, default sizes. Each stand fits on the same mat as its inputs. */
function twenty(): Sample[] {
  const objects: Sample[] = [];
  for (const x of [-600, 600]) {
    for (const side of [-1, 1]) {
      const add = (type: Kind, dx: number, z: number) =>
        objects.push([type, x + side * dx, side * z, {}, side > 0 ? 0 : 180]);
      add("monitor", 75, 115);
      add("pc-case", -460, 250);
      add("mousepad", 115, 215);
      add("keyboard", 45, 320);
      add("mouse", 395, 310);
    }
  }
  return objects;
}

const variants: Record<string, Partial<Record<Kind, Params>>> = {
  minimum: {
    monitor: {
      diagonalIn: 19,
      ratio: "16:10",
      bezel: 3,
      depth: 15,
      standBaseW: 200,
      standBaseD: 160,
    },
    "pc-case": {
      width: 160,
      height: 280,
      depth: 300,
      glassSide: "none",
      frontPanel: "solid",
      fans: 0,
    },
    keyboard: { format: "60", height: 18, tilt: 9, caseMargin: 4 },
    mouse: { width: 50, height: 28, length: 95 },
    mousepad: { width: 200, depth: 200, corner: 0, thickness: 2 },
  },
  maximum: {
    monitor: {
      diagonalIn: 49,
      ratio: "32:9",
      curveRadius: 1000,
      bezel: 15,
      depth: 80,
      standBaseW: 320,
      standBaseD: 260,
    },
    "pc-case": { width: 260, height: 600, depth: 560, glassSide: "left" },
    keyboard: { height: 40, tilt: 9, caseMargin: 14 },
    mouse: { width: 80, height: 48, length: 135 },
    mousepad: { width: 1800, depth: 900, corner: 30, thickness: 6 },
  },
  curved: {
    monitor: { diagonalIn: 34, ratio: "21:9", curveRadius: 1500 },
    "pc-case": { glassSide: "left", fans: 2 },
    keyboard: { format: "tkl" },
  },
  vesa: { monitor: { stand: "vesa" } },
};

function sample(catalog: Catalog, name: string): Sample[] {
  if (name === "empty") return [];
  if (name === "reference") return reference;
  if (name === "reverse") return [...reference].reverse();
  if (name === "depth-both" || name === "depth-only") {
    const half = name === "depth-both" ? 275 : 325;
    return [
      ["monitor", 0, 130 - half, { standBaseD: 260 }],
      ["keyboard", 0, 330 - half],
    ];
  }
  if (name === "depth-tip")
    return [
      ["monitor", 0, -145],
      ["keyboard", 0, 85],
    ];
  if (name === "depth-busy")
    return [
      ["monitor", -350, -145],
      ["monitor", 300, -145, { standBaseD: 260 }],
      ["keyboard", 300, 55],
      ["speakers", 360, -145, { toeIn: 0 }],
      ["pc-case", -780, 0],
      ["mousepad", 250, 65],
      ["mouse", 605, 60],
      ["lamp", -540, 95],
      ["controller-stand", -330, 100],
      ["controller-stand", 795, 150],
    ];
  if (name === "fit-start")
    return [
      ["monitor", -180, -165],
      ["keyboard", 0, 70],
    ];
  if (name === "fit-pair")
    return [
      ["monitor", -180, -165],
      ["keyboard", 0, 70],
      ["monitor", 450, -165],
    ];
  if (name === "fit-case")
    return [
      ["keyboard", 0, 70],
      ["pc-case", 265, 0],
    ];
  if (name === "fit-mat")
    return [
      ["mousepad", 0, 0, { depth: 500 }],
      ["keyboard", 0, 150],
    ];
  if (name === "twenty") return twenty();
  if (Object.hasOwn(variants, name)) {
    return reference.map(([type, x, z]) => [type, x, z, variants[name]![type] ?? {}]);
  }
  // Isolated objects, with optional catalog preset, e.g. keyboard/65 or pc-case/mini-itx.
  const [kind, preset, ...extra] = name.split("/");
  const type = reference.find(([type]) => type === kind)?.[0];
  if (type && !extra.length) {
    if (preset === undefined) return [[type, 0, 0]];
    if (Object.hasOwn(variants, preset) && variants[preset]![type]) {
      return [[type, 0, 0, variants[preset]![type]!]];
    }
    const entry = catalog.objectTypes.get(type + ".generic")!;
    if (entry.formats && Object.hasOwn(entry.formats, preset))
      return [[type, 0, 0, { format: preset }]];
    const match = entry.presets?.find((p) => p.id === preset);
    if (match) return [[type, 0, 0, match.params]];
  }
  throw new Error("Unknown object fixture");
}

export function objectSample(catalog: Catalog, setup: SetupV1, name: string): SetupV1 {
  const desk = name.startsWith("fit-")
    ? deskForChoice(catalog, "desk.rect/compact")!
    : defaultDesk(catalog)!;
  const walnut = name.endsWith("-walnut");
  if (walnut) desk.materials = { ...desk.materials, top: "mat.walnut" };
  const objects = sample(catalog, name.replace(/-walnut$/, "")).map(
    ([type, x, z, params = {}, rotationY = 0], i) => ({
      id: "00000000-0000-4000-8000-" + (i + 1).toString().padStart(12, "0"),
      type,
      catalogId: type + ".generic",
      catalogVersion: 1,
      params,
      transform: { x, z, rotationY },
      mount: null,
      materials: {},
      product: null,
      label: null,
    }),
  );
  const plate =
    name === "twenty" ? { ...desk, params: { ...desk.params, width: 2400, depth: 1000 } } : desk;
  const alertSettings = { ...setup.alertSettings };
  if (name.startsWith("depth-")) {
    const busy = name.startsWith("depth-busy");
    const deep = name.startsWith("depth-only");
    const tip = name.startsWith("depth-tip");
    plate.params = { ...plate.params, width: busy ? 1800 : 1200, depth: deep || tip ? 650 : 550 };
    alertSettings.depthMarginMm = deep ? 300 : tip ? 100 : 200;
  }
  const parsed = parseSetup(
    JSON.stringify({ ...setup, desk: plate, objects, alertSettings }),
    catalog,
  );
  if (!parsed.ok) throw new Error("Invalid object fixture");
  return parsed.value;
}
