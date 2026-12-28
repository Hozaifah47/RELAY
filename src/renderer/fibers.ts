import { seed, type Geometry, type Mark, type Tip } from "./yggdrasil-layout";
type Pen = CanvasRenderingContext2D;
const tau = Math.PI * 2;
function generator(id: string) {
  let value = seed(id);
  return () =>
    (value = (Math.imul(value, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function light(c: Pen, x: number, y: number, r: number, color: string) {
  const glow = c.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, color + "bf");
  glow.addColorStop(0.2, color + "55");
  glow.addColorStop(1, color + "00");
  c.fillStyle = glow;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function dot(c: Pen, x: number, y: number, r: number, color: string) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = color;
  c.fill();
}
// The small, non-interactive fronds texture each branch. Only the large
// labelled tips represent nodes. Width decreases after every fork.
function spray(
  c: Pen,
  x: number,
  y: number,
  angle: number,
  length: number,
  depth: number,
  random: () => number,
) {
  const a = angle + (random() - 0.5) * 0.55;
  const endX = x + Math.cos(a) * length,
    endY = y + Math.sin(a) * length;
  const bend = (random() - 0.5) * length * 0.5;
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(
    (x + endX) / 2 + Math.sin(a) * bend,
    (y + endY) / 2 - Math.cos(a) * bend,
    endX,
    endY,
  );
  c.lineWidth = 0.22 + depth * 0.12;
  c.strokeStyle = "rgba(255,219,174," + (0.18 + random() * 0.45) + ")";
  c.stroke();
  if (depth) {
    spray(
      c,
      endX,
      endY,
      a - 0.14 - random() * 0.43,
      length * (0.54 + random() * 0.28),
      depth - 1,
      random,
    );
    spray(
      c,
      endX,
      endY,
      a + 0.13 + random() * 0.45,
      length * (0.55 + random() * 0.25),
      depth - 1,
      random,
    );
  } else {
    dot(c, endX, endY, 0.32 + random() ** 2 * 0.91, "#ffe5be");
    if (random() < 0.15) light(c, endX, endY, 2 + random() * 4, "#ffce8c");
  }
}

function branch(c: Pen, tip: Tip, w: number, h: number, hot = false) {
  const rand = generator(tip.id),
    s = tip.side;
  const x = w * 0.5,
    y = h * 0.895;
  const endX = tip.x,
    endY = tip.y;
  const rise = y - endY;
  const reach = endX - x;
  const bend = (rand() - 0.42) * Math.min(w * 0.08, rise * 0.4);
  const midX = x + reach * (0.33 + rand() * 0.13);
  const midY = y - rise * (0.47 + rand() * 0.24);
  const outerX = x + reach * (0.7 + rand() * 0.1);
  const outerY = endY + rise * (0.07 + rand() * 0.29);
  const twist = (rand() - 0.5) * Math.min(h * 0.22, rise * 0.65);
  const color = hot ? "255,104,46" : "255,222,184";
  const lineCount = hot ? 15 : 24;
  // Keep the glow on the same curves as the ivory layer. Foliage has
  // its own sequence, so changing its density never moves a marked path.
  const leaves = generator("frond/" + tip.id);
  for (let i = 0; i < lineCount; i++) {
    const offset = (rand() - 0.5) * Math.min(w * 0.065, h * 0.16);
    const a = midX + offset,
      b = midY + (rand() - 0.5) * h * 0.073;
    const u = outerX - offset * 0.45,
      v = outerY + (rand() - 0.5) * h * 0.09;
    const sway = rise * (0.06 + rand() * 0.16);
    const curl = twist * 0.65 + (rand() - 0.5) * h * 0.09;
    c.strokeStyle =
      "rgba(" + color + "," + (i < 3 ? 0.045 : 0.11 + rand() * 0.39) + ")";
    c.lineWidth = i < 3 ? 8 - i * 2 : 0.31 + rand() * 0.85;
    c.beginPath();
    if (hot) {
      c.moveTo(a, b);
    } else {
      c.moveTo(x + offset * 0.48, y);
      c.bezierCurveTo(
        x + bend - offset,
        y - rise * 0.35,
        a - reach * 0.23,
        b + sway,
        a,
        b,
      );
    }
    c.bezierCurveTo(
      a + reach * 0.21,
      b - sway,
      u - reach * 0.1,
      v + curl,
      u,
      v,
    );
    c.bezierCurveTo(
      u + reach * 0.09,
      v - curl,
      endX - reach * 0.13,
      endY + (rand() - 0.5) * h * 0.11,
      endX,
      endY,
    );
    c.stroke();
    if (!hot && i % 3 === 0) {
      const outer = i % 2 === 0;
      spray(
        c,
        outer ? u : a,
        outer ? v : b,
        (s < 0 ? -Math.PI : 0) - s * (0.16 + leaves() * 1.25),
        Math.min(w * 0.06, h * 0.113) * (0.5 + leaves() * 0.58),
        4,
        leaves,
      );
    }
  }
  if (!hot) {
    for (let i = 0; i < 7; i++) {
      const angle = (s < 0 ? -Math.PI : 0) - s * (rand() * 1.88 - 0.82);
      spray(
        c,
        endX,
        endY,
        angle,
        Math.min(w * 0.055, h * 0.104) * (0.45 + rand() * 0.5),
        4,
        rand,
      );
    }
    light(c, endX, endY, 17, "#ffcf92");
  }
}
export function drawTree(c: Pen, { tips, width: w, height: h }: Geometry) {
  if (!tips.length) return;
  const x = w / 2,
    y = h * 0.895;
  c.save();
  c.globalCompositeOperation = "lighter";
  const rand = generator("root");
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.setLineDash(i % 2 ? [1, 6] : []);
    c.ellipse(
      x,
      y + 4,
      w * (0.12 + i * 0.059),
      h * (0.021 + i * 0.009),
      0,
      0,
      tau,
    );
    c.strokeStyle = i % 2 ? "#9a784a" : "#483424";
    c.lineWidth = 0.65;
    c.stroke();
  }
  c.setLineDash([]);
  for (let i = 0; i < 120; i++) {
    const r = rand() - 0.5;
    c.beginPath();
    c.moveTo(x + r * 25, y - 26 * rand());
    c.bezierCurveTo(
      x + r * 40,
      y + rand() * 13,
      x + w * r * 0.21,
      y - 13 + rand() * 24,
      x + w * r * 0.68,
      y + rand() * h * 0.09,
    );
    c.strokeStyle = "rgba(245,195,135," + (0.04 + rand() * 0.26) + ")";
    c.lineWidth = rand() * 0.85 + 0.2;
    c.stroke();
  }
  light(c, x, y, 43, "#ffc47c");
  // Weave a central crown through the same root as the labelled branches.
  for (let i = 0; i < 68; i++) {
    const spread = (rand() - 0.5) * Math.min(w * 0.49, h * 1.24);
    const forkY = h * (0.19 + rand() * 0.36) + Math.abs(spread) * 0.23;
    const twist = (rand() - 0.5) * Math.min(w * 0.11, h * 0.32);
    const bow = Math.sin((spread / h) * 14) * h * 0.093;
    c.beginPath();
    c.moveTo(x + twist * 0.4, y);
    c.bezierCurveTo(
      x - twist + h * 0.09,
      y - h * 0.26,
      x - h * 0.16 + twist * 0.7,
      y - h * 0.26,
      x + spread * 0.3,
      y - (y - forkY) * 0.6,
    );
    c.bezierCurveTo(
      x + spread * 0.68 + h * 0.1 - twist * 0.58,
      forkY + h * 0.05,
      x + spread - bow,
      forkY + h * 0.12,
      x + spread,
      forkY,
    );
    c.lineWidth = 0.33 + rand() * 0.75;
    c.strokeStyle = "rgba(255,226,191," + (0.17 + rand() * 0.26) + ")";
    c.stroke();
    if (i % 3 !== 0)
      spray(
        c,
        x + spread,
        forkY,
        -Math.PI / 2 + (spread / h) * 2.8,
        Math.min(w * 0.047, h * 0.075, forkY * 0.31) * (0.55 + rand() * 0.55),
        4,
        rand,
      );
  }
  for (const tip of tips) branch(c, tip, w, h);
  c.restore();
}
export function drawMarks(
  c: Pen,
  shape: Geometry,
  marks: Map<string, Mark>,
  focus: string,
  neighbors: Set<string>,
) {
  const { tips, width: w, height: h } = shape;
  const current = tips.find((t) => t.members.includes(focus));
  c.save();
  if (current) {
    c.setLineDash([2, 5]);
    c.strokeStyle = "#edd4a5";
    c.lineWidth = 1;
    for (const tip of tips) {
      if (tip === current || !tip.members.some((id) => neighbors.has(id)))
        continue;
      c.beginPath();
      c.moveTo(current.x, current.y);
      c.quadraticCurveTo(w / 2, h * 0.19, tip.x, tip.y);
      c.stroke();
    }
    c.setLineDash([]);
  }
  for (const tip of tips) {
    const { x, y, side: s } = tip;
    const mark = tip.members.length === 1 ? marks.get(tip.id) : undefined;
    const hot = mark === "confirmed";
    if (hot) {
      branch(c, tip, w, h, true);
      light(c, x, y, 34, "#ff6125");
      light(c, x, y, 12, "#ffbc4d");
    }
    c.strokeStyle = hot ? "#ff9969" : mark ? "#f3c47b" : "#ecdcc7";
    if (mark === "preview") c.setLineDash([5, 4]);
    if (mark === "unconfirmed") c.setLineDash([1, 4]);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + s * 15, y - 19);
    c.lineTo(x - s * Math.min(80, w * 0.11), y - 19);
    c.stroke();
    if (mark && !hot) {
      c.beginPath();
      c.arc(x, y, 9, 0, tau);
      c.stroke();
    }
    c.setLineDash([]);
    dot(c, x, y, 5, hot ? "#ff9561" : "#fff2db");
    if (tip === current) {
      c.strokeStyle = "#fff7e7";
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(x, y, 13, 0, tau);
      c.stroke();
    }
  }
  c.restore();
}
