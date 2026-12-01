// Shows a short code as a QR code with a countdown. The QR maker loads only when a code is shown.
const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function qrSVG(text, label) {
  const { default: qrcode } = await import('../vendor/qrcode.mjs');
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q.createSvgTag({ cellSize: 6, margin: 3, scalable: true, alt: label || 'QR code', title: label || 'QR code' });
}

// Fills `box` with the QR, the code in big letters and a live countdown.
// Returns a stop() function. onExpire runs when time is up.
export async function showCode(box, { code, url, expiresAt, heading, help, onExpire }) {
  const svg = await qrSVG(url, `QR code for ${code}`);
  box.innerHTML = `
    <div class="code-panel">
      <h3>${esc(heading)}</h3>
      <div class="code-qr">${svg}</div>
      <p class="code-big" aria-label="Code ${esc(code.split('').join(' '))}">${esc(code)}</p>
      <p class="code-help">${help}</p>
      <p class="code-time" aria-live="polite"></p>
    </div>`;
  const out = box.querySelector('.code-time');
  const end = new Date(expiresAt).getTime();
  let timer;
  const tick = () => {
    const left = Math.max(0, Math.round((end - Date.now()) / 1000));
    if (!left) {
      out.textContent = 'This code has expired. Make a new one.';
      box.querySelector('.code-panel')?.classList.add('expired');
      clearInterval(timer);
      onExpire?.();
      return;
    }
    const h = Math.floor(left / 3600);
    const m = Math.floor((left % 3600) / 60);
    const s = String(left % 60).padStart(2, '0');
    out.textContent = h ? `Works for ${h} h ${m} min more.` : `Works for ${m}:${s} more.`;
  };
  tick();
  timer = setInterval(tick, 1000);
  return () => clearInterval(timer);
}
