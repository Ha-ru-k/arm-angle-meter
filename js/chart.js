// 角度の時間変化を描く、ライブラリを使わない折れ線グラフ
export const SERIES = [
  { key: 'elbow', label: '肘', color: '#3b82f6' },
  { key: 'shoulder', label: '肩', color: '#f59e0b' },
  { key: 'wrist', label: '手首', color: '#10b981' },
];

export function drawChart(canvas, rows, windowSec = 10) {
  // 高解像度ディスプレイでもぼやけないように、表示サイズ×画素密度で描く
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);

  const pad = { left: 40, right: 12, top: 12, bottom: 24 };
  const pw = w - pad.left - pad.right, ph = h - pad.top - pad.bottom;
  const tEnd = rows.length ? rows[rows.length - 1].t : 0;
  const tStart = Math.max(0, tEnd - windowSec);
  const x = (t) => pad.left + ((t - tStart) / windowSec) * pw;
  const y = (deg) => pad.top + (1 - deg / 180) * ph; // 縦軸は 0〜180°

  // 目盛り
  g.font = '11px system-ui, sans-serif';
  g.fillStyle = '#6b7280';
  g.strokeStyle = '#e5e7eb';
  g.lineWidth = 1;
  for (const deg of [0, 45, 90, 135, 180]) {
    g.beginPath(); g.moveTo(pad.left, y(deg)); g.lineTo(w - pad.right, y(deg)); g.stroke();
    g.textAlign = 'right'; g.textBaseline = 'middle';
    g.fillText(`${deg}°`, pad.left - 6, y(deg));
  }
  g.textAlign = 'center'; g.textBaseline = 'top';
  for (let s = Math.ceil(tStart); s <= tStart + windowSec; s += 2) {
    g.fillText(`${s}s`, x(s), h - pad.bottom + 6);
  }

  // 各系列の線。null（映っていない）の所では線を切る
  const visibleRows = rows.filter((r) => r.t >= tStart);
  for (const s of SERIES) {
    g.strokeStyle = s.color;
    g.lineWidth = 2;
    g.beginPath();
    let drawing = false;
    for (const r of visibleRows) {
      const v = r[s.key];
      if (v == null) { drawing = false; continue; }
      if (!drawing) { g.moveTo(x(r.t), y(v)); drawing = true; }
      else g.lineTo(x(r.t), y(v));
    }
    g.stroke();
  }
}
