/**
 * @schema 2.11
 * @input spacing: number(min=6, max=80) = 22
 * @input maxSize: number(min=1, max=40) = 9
 * @input color: color = #1B1B22
 * @input focusX: number(min=0, max=1) = 0.75
 * @input focusY: number(min=0, max=1) = 0.3
 * @input falloff: number(min=0.2, max=4) = 1.2
 * @input jitter: number(min=0, max=1) = 0
 */
const W = pencil.width;
const H = pencil.height;
const spacing = Math.max(6, pencil.input.spacing);
const maxSize = pencil.input.maxSize;
const fx = pencil.input.focusX * W;
const fy = pencil.input.focusY * H;
const reach = Math.hypot(W, H) * 0.6;

const nodes = [];
const cols = Math.floor(W / spacing);
const rows = Math.floor(H / spacing);
const offX = (W - (cols - 1) * spacing) / 2;
const offY = (H - (rows - 1) * spacing) / 2;

for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
    const cx = offX + c * spacing + (Math.random() - 0.5) * spacing * pencil.input.jitter;
    const cy = offY + r * spacing + (Math.random() - 0.5) * spacing * pencil.input.jitter;
    const d = Math.hypot(cx - fx, cy - fy) / reach;
    const size = maxSize * Math.pow(Math.max(0, 1 - d), pencil.input.falloff);
    if (size < 0.6) {
      continue;
    }
    nodes.push({
      type: "ellipse",
      name: "Dot",
      x: cx - size / 2,
      y: cy - size / 2,
      width: size,
      height: size,
      fill: pencil.input.color,
    });
  }
}

return nodes;
