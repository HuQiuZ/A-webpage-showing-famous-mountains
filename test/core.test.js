/* 墨印 · test/core.test.js
 * 核心数学的自动化验证：随机、噪声、山形。运行：node test/core.test.js（零依赖）。 */
'use strict';
const assert = require('node:assert/strict');
const rng = require('../src/rng.js');
const noise = require('../src/noise.js');
const mountains = require('../src/mountains.js');

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('  通过  ' + name); }

console.log('随机与哈希');
test('同名的哈希与随机序列永远相同', () => {
  assert.equal(rng.hashString('墨印'), rng.hashString('墨印'));
  assert.equal(rng.fromName('云鹤')(), rng.fromName('云鹤')());
});
test('一字之差，种子相去甚远', () => {
  const a = rng.hashString('山月'), b = rng.hashString('山日');
  let bits = 0;
  for (let x = a ^ b; x; x >>>= 1) bits += x & 1;
  assert.ok(bits >= 8, '哈希差异位数：' + bits);
});
test('哈希总是 32 位无符号整数', () => {
  for (let i = 0; i < 5000; i++) {
    const h = rng.hashString('名字' + i + 'x'.repeat(i % 7));
    assert.ok(Number.isInteger(h) && h >= 0 && h <= 0xffffffff);
  }
});
test('伪随机数落在 [0, 1) 且分布均匀', () => {
  const r = rng.mulberry32(20261205);
  let sum = 0;
  const n = 50000;
  for (let i = 0; i < n; i++) { const v = r(); assert.ok(v >= 0 && v < 1); sum += v; }
  assert.ok(Math.abs(sum / n - 0.5) < 0.01, '均值：' + sum / n);
});
test('不同种子给出不同序列', () => {
  const a = rng.mulberry32(1), b = rng.mulberry32(2);
  assert.notDeepEqual([a(), a(), a()], [b(), b(), b()]);
});
test('派生的子随机源互不相同且可复现', () => {
  const f1 = rng.fork(rng.mulberry32(7), 4), f2 = rng.fork(rng.mulberry32(7), 4);
  assert.deepEqual(f1.map(r => r()), f2.map(r => r()));
  assert.notEqual(rng.fork(rng.mulberry32(7), 2)[0](), rng.fork(rng.mulberry32(7), 2)[1]());
});

console.log('噪声');
const n = noise.makeNoise(rng.mulberry32(11));
test('同样的随机源得到同样的噪声场', () => {
  const m = noise.makeNoise(rng.mulberry32(11));
  for (let i = 0; i < 200; i++) assert.equal(n(i * 0.37 - 20, i * 0.11), m(i * 0.37 - 20, i * 0.11));
});
test('取值落在 [0, 1)，含负坐标', () => {
  for (let i = 0; i < 5000; i++) {
    const v = n(i * 0.731 - 900, -i * 0.217 + 300);
    assert.ok(v >= 0 && v < 1, '越界值：' + v);
  }
});
test('分形叠加与脊线噪声取值在 [0, 1]', () => {
  for (let i = 0; i < 3000; i++) {
    const x = i * 0.53, y = i * 0.29 - 400;
    const f = noise.fbm(n, x, y, 5), r = noise.ridged(n, x, y, 5);
    assert.ok(f >= 0 && f < 1 && r >= 0 && r <= 1);
  }
});
test('脊线噪声在格点处等于“对折再加平方”', () => {
  for (let i = 0; i < 200; i++) {
    const gx = i * 3 - 100, gy = (i * 7) % 40;
    const v = n(gx, gy);
    assert.ok(Math.abs(noise.ridged(n, gx, gy, 1) - Math.pow(1 - Math.abs(2 * v - 1), 2)) < 1e-6);
  }
});
const p = noise.makePeriodicX(rng.mulberry32(23), 3);
test('雾噪声横向无缝：x 与 x 加减周期完全相同', () => {
  for (let i = 0; i < 2000; i++) {
    const x = (i * 0.613) % 3, y = i * 0.37 - 100;
    assert.ok(Math.abs(p(x, y) - p(x + 3, y)) < 1e-9);
    assert.ok(Math.abs(p(x, y) - p(x + 12, y)) < 1e-9);
    assert.ok(Math.abs(noise.fbm(p, x, y, 4) - noise.fbm(p, x + 3, y, 4)) < 1e-9);
  }
});
test('纵向不循环，避免雾带上下一模一样', () => {
  let same = 0;
  for (let i = 0; i < 200; i++) if (Math.abs(p(i * 0.11, 3.2) - p(i * 0.11, 6.2)) < 1e-9) same++;
  assert.ok(same < 20, '相同的点数：' + same);
});

console.log('山形');
const W = 1920, H = 1080;
function profilesFor(name) {
  const params = mountains.defaults();
  const sub = rng.fork(rng.fromName(name), 3);
  const nz = noise.makeNoise(sub[0]);
  return mountains.makeSpecs(params, sub[2], W, H).map(spec => mountains.buildProfile(spec, nz, W, params));
}
test('同名同山：两次生成的山脊线逐点相同', () => {
  const a = profilesFor('云鹤'), b = profilesFor('云鹤');
  a.forEach((pa, k) => assert.deepEqual(Array.from(pa.ys), Array.from(b[k].ys)));
});
test('异名异山：换名字后，每层山形平均相差自身山高的 15% 以上', () => {
  const names = ['云鹤', '松雪', '墨印', '山月', '听泉', '汀兰'];
  const acc = [0, 0, 0, 0, 0];
  let pairs = 0;
  for (let a = 0; a < names.length; a++) {
    for (let b = a + 1; b < names.length; b++) {
      const pa0 = profilesFor(names[a]), pb0 = profilesFor(names[b]);
      pairs++;
      pa0.forEach((pa, k) => {
        let s = 0, lo = Infinity, hi = -Infinity;
        for (let i = 0; i < pa.ys.length; i++) {
          s += Math.abs(pa.ys[i] - pb0[k].ys[i]);
          lo = Math.min(lo, pa.ys[i]);
          hi = Math.max(hi, pa.ys[i]);
        }
        acc[k] += s / pa.ys.length / (hi - lo);
      });
    }
  }
  acc.forEach((v, k) => assert.ok(v / pairs > 0.15, '第 ' + k + ' 层平均差 ' + (v / pairs).toFixed(3)));
});
test('每层山都有明显起伏，且不出画面', () => {
  profilesFor('山月').forEach(pa => {
    let lo = Infinity, hi = -Infinity;
    for (const y of pa.ys) { lo = Math.min(lo, y); hi = Math.max(hi, y); assert.ok(y >= 0 && y <= H); }
    assert.ok((hi - lo) / H > 0.05);
  });
});
test('远山淡、近坡浓', () => {
  const specs = mountains.makeSpecs(mountains.defaults(), rng.mulberry32(5), W, H);
  for (let k = 1; k < specs.length; k++) assert.ok(specs[k].inkTop > specs[k - 1].inkTop);
});
test('任何名字都不出针尖：山脊最陡处的斜率不超过上限', () => {
  const limit = mountains.defaults().steepness;
  for (const name of ['云鹤', '松雪', '墨印', '山月', '听泉', '汀兰', '知远', '小雨']) {
    profilesFor(name).forEach(pa => {
      let steepest = 0;
      for (let i = 1; i < pa.ys.length; i++) steepest = Math.max(steepest, Math.abs(pa.ys[i] - pa.ys[i - 1]) / pa.step);
      assert.ok(steepest <= limit + 1e-4, '「' + name + '」最陡斜率 ' + steepest.toFixed(3));
    });
  }
});

console.log('\n全部通过：' + passed + ' 项');
