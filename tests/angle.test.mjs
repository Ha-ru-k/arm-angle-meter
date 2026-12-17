// 角度計算のテスト。実行：npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { angleAt, armAngles, LANDMARK } from '../js/angle.js';

const p = (x, y, z = 0) => ({ x, y, z });
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.01, `${actual} ≠ ${expected}`);

test('一直線なら180°', () => near(angleAt(p(0, 0), p(1, 0), p(2, 0)), 180));
test('直角なら90°', () => near(angleAt(p(0, 0), p(1, 0), p(1, 1)), 90));
test('3次元でも計算できる', () => near(angleAt(p(1, 0, 0), p(0, 0, 0), p(0.5, 0, Math.sqrt(3) / 2)), 60));
test('2点が重なるときは null', () => assert.equal(angleAt(p(0, 0), p(0, 0), p(1, 0)), null));

test('腕を下ろして肘を前に90°曲げた姿勢', () => {
  const world = Array.from({ length: 33 }, () => p(0, 0));
  const screen = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  const L = LANDMARK.left;
  world[L.hip] = p(0, 0.5);
  world[L.shoulder] = p(0, 0);
  world[L.elbow] = p(0, 0.3);
  world[L.wrist] = p(0, 0.3, -0.25);
  world[L.index] = p(0, 0.3, -0.33);
  const a = armAngles(world, screen, 'left');
  near(a.elbow, 90);
  near(a.shoulder, 0);
  near(a.wrist, 180);

  // 手首が映っていないときは、手首を使う角度を出さない
  screen[L.wrist].visibility = 0.1;
  const b = armAngles(world, screen, 'left');
  assert.equal(b.elbow, null);
  assert.equal(b.wrist, null);
  near(b.shoulder, 0);
});
