import { PoseLandmarker, FilesetResolver } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/vision_bundle.mjs';
import { LANDMARK, armAngles } from './angle.js';
import { SERIES, drawChart } from './chart.js';

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';

const $ = (id) => document.getElementById(id);
const video = $('video');
const overlay = $('overlay');
const chart = $('chart');

let landmarker = null;
let source = null;        // 'camera' か 'file'
let lastVideoTime = -1;
let side = 'left';
let live = [];            // グラフ用（直近のデータだけ持つ）
let recorded = [];        // CSV保存用（記録中のデータ）
let recording = false;
let recordStart = 0;
let clockStart = performance.now();

// ---------- 準備：姿勢推定モデルを読み込む ----------
async function loadModel() {
  setStatus('姿勢推定モデルを読み込んでいます…');
  const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
  try {
    landmarker = await PoseLandmarker.createFromOptions(fileset, options('GPU'));
  } catch (e) {
    // GPUが使えない環境ではCPUで動かす
    landmarker = await PoseLandmarker.createFromOptions(fileset, options('CPU'));
  }
  setStatus('準備OK。カメラを開始するか、動画ファイルを選んでください。');
  $('cameraBtn').disabled = false;
  $('fileInput').disabled = false;
}

// ---------- 入力：カメラ / 動画ファイル ----------
async function startCamera() {
  stopSource();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false });
    video.srcObject = stream;
    source = 'camera';
    document.body.classList.add('mirror'); // 鏡のように左右反転して表示
    await video.play();
    onSourceStarted();
  } catch (e) {
    setStatus('カメラを開始できませんでした。ブラウザのカメラ許可を確認してください。');
  }
}

function openFile(file) {
  if (!file) return;
  stopSource();
  video.src = URL.createObjectURL(file); // 動画はブラウザの中だけで処理し、どこにも送信しない
  source = 'file';
  document.body.classList.remove('mirror');
  video.play().then(onSourceStarted);
}

function stopSource() {
  if (video.srcObject) video.srcObject.getTracks().forEach((t) => t.stop());
  video.srcObject = null;
  if (video.src) URL.revokeObjectURL(video.src);
  video.removeAttribute('src');
  source = null;
  stopRecording();
}

function onSourceStarted() {
  live = [];
  clockStart = performance.now();
  lastVideoTime = -1;
  $('recordBtn').disabled = false;
  setStatus(source === 'camera' ? '腕全体が映るように立ってください。' : '動画を解析しています。');
}

// ---------- 毎フレームの処理 ----------
function loop() {
  requestAnimationFrame(loop);
  if (!landmarker || !source || video.readyState < 2) return;
  if (video.currentTime === lastVideoTime) return; // 同じフレームは2回解析しない
  lastVideoTime = video.currentTime;

  const result = landmarker.detectForVideo(video, performance.now());
  const screen = result.landmarks[0];
  const world = result.worldLandmarks[0];
  const angles = screen && world ? armAngles(world, screen, side) : { elbow: null, shoulder: null, wrist: null };

  drawSkeleton(screen);
  showAngles(angles);

  // 時刻：動画ファイルは再生位置、カメラは開始からの経過秒
  const t = source === 'file' ? video.currentTime : (performance.now() - clockStart) / 1000;
  live.push({ t, ...angles });
  if (live.length > 2000) live.shift();
  if (recording) {
    recorded.push({ t: source === 'file' ? t : (performance.now() - recordStart) / 1000, side, ...angles });
    $('recordCount').textContent = `${recorded.length} フレーム`;
  }
  drawChart(chart, live);
}

// ---------- 表示 ----------
function drawSkeleton(lm) {
  if (overlay.width !== video.videoWidth) {
    overlay.width = video.videoWidth;
    overlay.height = video.videoHeight;
  }
  const g = overlay.getContext('2d');
  g.clearRect(0, 0, overlay.width, overlay.height);
  if (!lm) return;
  const px = (p) => [p.x * overlay.width, p.y * overlay.height];
  const scale = overlay.width / 640;

  // 全身の骨格（薄く）
  g.strokeStyle = 'rgba(255,255,255,0.5)';
  g.lineWidth = 2 * scale;
  for (const { start, end } of PoseLandmarker.POSE_CONNECTIONS) {
    g.beginPath(); g.moveTo(...px(lm[start])); g.lineTo(...px(lm[end])); g.stroke();
  }

  // 測っている腕（太く）
  const L = LANDMARK[side];
  const chain = [L.hip, L.shoulder, L.elbow, L.wrist, L.index];
  g.strokeStyle = '#facc15';
  g.lineWidth = 5 * scale;
  g.beginPath();
  chain.forEach((i, n) => (n === 0 ? g.moveTo(...px(lm[i])) : g.lineTo(...px(lm[i]))));
  g.stroke();

  // 角度を測っている関節に色つきの点
  const dots = [[L.elbow, SERIES[0].color], [L.shoulder, SERIES[1].color], [L.wrist, SERIES[2].color]];
  for (const [i, color] of dots) {
    g.fillStyle = color;
    g.beginPath(); g.arc(...px(lm[i]), 9 * scale, 0, Math.PI * 2); g.fill();
  }
}

function showAngles(a) {
  for (const s of SERIES) {
    $(`v-${s.key}`).textContent = a[s.key] == null ? '—' : `${a[s.key].toFixed(0)}°`;
  }
}

function setStatus(text) { $('status').textContent = text; }

// ---------- 記録とCSV保存 ----------
function toggleRecording() {
  if (recording) { stopRecording(); return; }
  recorded = [];
  recordStart = performance.now();
  recording = true;
  $('recordBtn').textContent = '■ 記録を止める';
  $('recordBtn').classList.add('on');
  $('saveBtn').disabled = true;
}

function stopRecording() {
  if (!recording) return;
  recording = false;
  $('recordBtn').textContent = '● 記録する';
  $('recordBtn').classList.remove('on');
  $('saveBtn').disabled = recorded.length === 0;
}

function saveCsv() {
  const f = (v) => (v == null ? '' : v.toFixed(1));
  const lines = ['time_s,side,elbow_deg,shoulder_deg,wrist_deg'];
  for (const r of recorded) lines.push([r.t.toFixed(3), r.side, f(r.elbow), f(r.shoulder), f(r.wrist)].join(','));
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
  a.href = URL.createObjectURL(blob);
  a.download = `arm-angles-${stamp}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

// ---------- ボタンの設定 ----------
$('cameraBtn').addEventListener('click', startCamera);
$('fileInput').addEventListener('change', (e) => openFile(e.target.files[0]));
$('sideSelect').addEventListener('change', (e) => { side = e.target.value; live = []; });
$('recordBtn').addEventListener('click', toggleRecording);
$('saveBtn').addEventListener('click', saveCsv);
video.addEventListener('seeking', () => { live = []; });
video.addEventListener('ended', stopRecording);

loadModel().catch(() => setStatus('モデルを読み込めませんでした。ネットワーク接続を確認して、ページを再読み込みしてください。'));
requestAnimationFrame(loop);
