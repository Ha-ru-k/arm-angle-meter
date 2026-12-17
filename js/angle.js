// 関節角度の計算
// MediaPipe Pose のランドマーク番号（本人から見た左右）
// https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker
export const LANDMARK = {
  left:  { shoulder: 11, elbow: 13, wrist: 15, index: 19, hip: 23 },
  right: { shoulder: 12, elbow: 14, wrist: 16, index: 20, hip: 24 },
};

// 3点 a-b-c があるとき、b を頂点とする角度（度）を返す。
// 例：肩-肘-手首 なら肘の角度。腕をまっすぐ伸ばすと約180°。
export function angleAt(a, b, c) {
  const v1 = { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  const v2 = { x: c.x - b.x, y: c.y - b.y, z: c.z - b.z };
  const dot = v1.x * v2.x + v1.y * v2.y + v1.z * v2.z;
  const len1 = Math.hypot(v1.x, v1.y, v1.z);
  const len2 = Math.hypot(v2.x, v2.y, v2.z);
  if (len1 === 0 || len2 === 0) return null;
  // 計算誤差で ±1 をわずかに超えると acos が NaN になるので丸める
  const cos = Math.min(1, Math.max(-1, dot / (len1 * len2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

// 片腕ぶんの角度をまとめて計算する。
// world: 3D座標（メートル単位、カメラの向きの影響を受けにくい）
// screen: 画面上の座標（visibility＝映っている確からしさ を使う）
// 映っていない関節が含まれる角度は null にする
export function armAngles(world, screen, side, minVisibility = 0.5) {
  const L = LANDMARK[side];
  const visible = (...ids) => ids.every((i) => (screen[i].visibility ?? 1) >= minVisibility);
  const calc = (i, j, k) => (visible(i, j, k) ? angleAt(world[i], world[j], world[k]) : null);
  return {
    elbow: calc(L.shoulder, L.elbow, L.wrist),   // 肘：肩-肘-手首
    shoulder: calc(L.hip, L.shoulder, L.elbow),  // 肩：腰-肩-肘（腕の上がり具合）
    wrist: calc(L.elbow, L.wrist, L.index),      // 手首：肘-手首-人差し指（参考値）
  };
}
