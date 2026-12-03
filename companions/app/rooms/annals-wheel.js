// The twelve months of Aelderia drawn as a wheel (SVG). The first month sits at the top; the year turns clockwise.
// Month names come from Genesis Eggs. No seasons or feast days are shown: none are agreed yet.
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function monthWheel(months) {
  const n = months.length;
  const C = 168;
  const R = 150; // outer edge
  const r = 62; // inner ring
  const pt = (rad, a) => [C + rad * Math.sin(a), C - rad * Math.cos(a)];
  const step = (Math.PI * 2) / n;
  const wedges = months
    .map((m, i) => {
      const a0 = i * step - step / 2;
      const a1 = a0 + step;
      const [x0, y0] = pt(R, a0);
      const [x1, y1] = pt(R, a1);
      const [x2, y2] = pt(r, a1);
      const [x3, y3] = pt(r, a0);
      const mid = i * step;
      const deg = (mid * 180) / Math.PI;
      // Names run along the spoke, reading outwards on the right and inwards on the left, so none are upside down.
      const flip = deg > 180;
      const [tx, ty] = pt((R + r) / 2, mid);
      const rot = flip ? deg + 90 : deg - 90;
      return `<g class="wh-m"><path d="M${x0.toFixed(1)} ${y0.toFixed(1)}A${R} ${R} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}A${r} ${r} 0 0 0 ${x3.toFixed(1)} ${y3.toFixed(1)}Z" class="${i % 2 ? 'wh-b' : 'wh-a'}"/>
        <text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" transform="rotate(${rot.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)})" class="wh-name">${esc(m)}</text>
        <text x="${pt(R + 9, mid)[0].toFixed(1)}" y="${pt(R + 9, mid)[1].toFixed(1)}" class="wh-num">${i + 1}</text></g>`;
    })
    .join('');
  return `<figure class="wheel">
    <svg viewBox="0 0 336 336" role="img" aria-labelledby="whT">
      <title id="whT">The twelve months, in order: ${months.map(esc).join(', ')}.</title>
      <circle cx="${C}" cy="${C}" r="${R + 18}" class="wh-rim"/>
      ${wedges}
      <circle cx="${C}" cy="${C}" r="${r - 4}" class="wh-hub"/>
      <text x="${C}" y="${C - 6}" class="wh-hub-t">The year</text>
      <text x="${C}" y="${C + 14}" class="wh-hub-s">turns this way ↻</text>
    </svg>
  </figure>`;
}
