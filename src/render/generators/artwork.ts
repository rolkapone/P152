/** Original artwork from the studio study, drawn once per shared texture. */
import { CanvasTexture, SRGBColorSpace } from "three";
import type { Artwork } from "./parts";

type Paint = CanvasRenderingContext2D;

function wallpaper(c: Paint) {
  c.scale(2 / 3, 2 / 3);
  const sky = c.createLinearGradient(0, 0, 1075, 864);
  ["#172947", "#3168b4", "#80c6d9", "#f2dabe"].forEach((color, i) =>
    sky.addColorStop(i / 3, color),
  );
  c.fillStyle = sky;
  c.fillRect(0, 0, 1536, 864);
  for (const [a, b, x, y, u, v, p, q, k] of [
    ["#dbfbf5", "#3597bd", -120, 520, 510, 1130, 850, -280, 156],
    ["#55cddd", "#24469c", -160, 430, 480, 1270, 980, -110, 364],
    ["#257097", "#162854", -164, 610, 610, 1040, 1060, 116, 530],
    ["#172848", "#245a85", -188, 467, 470, 1130, 1120, 330, 792],
  ] as const) {
    const wave = c.createLinearGradient(980, k, 1120, 864);
    wave.addColorStop(0, a);
    wave.addColorStop(1, b);
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(u, v, p, q, 1536, k);
    c.lineTo(1536, 864);
    c.lineTo(0, 864);
    c.closePath();
    c.fillStyle = wave;
    c.fill();
  }
  for (const [x, y, w, h] of [
    [145, 113, 585, 370],
    [565, 265, 730, 452],
  ] as const) {
    const glass = c.createLinearGradient(x, y, x + w, y + h);
    glass.addColorStop(0, "#ffffff3b");
    glass.addColorStop(1, "#11285827");
    c.beginPath();
    c.roundRect(x, y, w, h, 32);
    c.fillStyle = glass;
    c.fill();
    c.strokeStyle = "#ffffff45";
    c.lineWidth = 2;
    c.stroke();
  }
}

function grille(c: Paint) {
  c.scale(1, 0.5);
  c.fillStyle = "#41474c";
  c.fillRect(0, 0, 512, 1024);
  c.fillStyle = "#11151a";
  for (let y = 6; y < 1024; y += 9) {
    for (let x = 6; x < 512; x += 10) {
      c.beginPath();
      c.arc(x + (y % 2) * 5, y, 3.8, 0, 2 * Math.PI);
      c.fill();
    }
  }
}

function rotor(c: Paint) {
  c.fillStyle = "#20262b";
  c.fillRect(0, 0, 512, 512);
  c.translate(256, 256);
  c.shadowBlur = 22;
  c.shadowColor = "#dbf6ffba";
  c.strokeStyle = "#c2d5d9";
  c.lineWidth = 7;
  c.beginPath();
  c.arc(0, 0, 227, 0, Math.PI * 2);
  c.stroke();
  c.shadowBlur = 0;
  c.shadowColor = "transparent";
  for (let i = 0; i < 9; i++) {
    const blade = c.createLinearGradient(0, 0, 66, -200);
    blade.addColorStop(0, "#262d36");
    blade.addColorStop(1, "#646d75");
    c.fillStyle = blade;
    c.beginPath();
    c.moveTo(-26, -55);
    c.bezierCurveTo(-55, -147, -41, -195, 24, -208);
    c.quadraticCurveTo(87, -210, 110, -181);
    c.quadraticCurveTo(21, -167, 15, -52);
    c.closePath();
    c.fill();
    c.rotate((Math.PI * 2) / 9);
  }
  c.fillStyle = "#171d22";
  c.beginPath();
  c.arc(0, 0, 58, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = "#727d87";
  c.stroke();
}

function circuits(c: Paint) {
  c.scale(0.5, 0.5);
  c.fillStyle = "#212935";
  c.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 90; i++) {
    const x = (i * 127) % 980;
    const y = (i * 49) % 1000;
    c.strokeStyle = i % 4 ? "#424856" : "#758292";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 66, y);
    c.lineTo(x + 100, y - 34);
    c.lineTo(x + 100, y - 96);
    c.stroke();
    c.fillStyle = "#a1a5ac";
    c.fillRect(x - 2, y - 2, 5, 5);
  }
  for (let i = 0; i < 6; i++) {
    const y = 572 + 65 * i;
    c.fillStyle = "#131b25";
    c.fillRect(102, y, 820, 38);
    c.fillStyle = "#4d5b66";
    c.fillRect(102, y, 820, 4);
  }
}

function caseAtlas(c: Paint) {
  // Match detail() in pcCase.ts. The last quadrant tints small diagnostic lights.
  for (const [x, y, paint] of [
    [0, 0, grille],
    [512, 0, rotor],
    [0, 512, circuits],
  ] as const) {
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.rect(0, 0, 512, 512);
    c.clip();
    paint(c);
    c.restore();
  }
  c.fillStyle = "#e4f2ff";
  c.fillRect(512, 512, 512, 512);
}

export function createArtwork(key: Artwork): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = key === "screen" ? 576 : 1024;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Cannot initialise object artwork");
  if (key === "screen") wallpaper(context);
  else caseAtlas(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
