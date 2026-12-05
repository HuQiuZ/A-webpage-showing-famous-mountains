/* 墨印 · rng.js
 * 名字 → 哈希 → 种子 → 伪随机数。确定性生成的根：同一个名字，永远得到同一串随机数。
 * 同时支持浏览器（经典脚本）与 Node（module.exports），便于做自动化测试。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.MY = root.MY || {}).rng = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MASK32 = 0xffffffff;

  /** 一次雪崩混合：让相近的输入也得到相去甚远的种子。 */
  function avalanche(x) {
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d) & MASK32;
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b) & MASK32;
    x ^= x >>> 16;
    return x >>> 0;
  }

  /** FNV-1a：任意字符串 → 32 位无符号整数。只做整数运算，跨平台结果一致。 */
  function hashString(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) & MASK32;
    }
    return avalanche(h);
  }

  /** mulberry32：32 位种子 → 产生 [0, 1) 随机数的函数。状态只有一个 32 位数，快且分布均匀。 */
  function mulberry32(seed) {
    var a = seed & MASK32;
    return function () {
      a = (a + 0x6d2b79f5) & MASK32;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** [min, max) 内的浮点数。 */
  function range(random, min, max) {
    return min + (max - min) * random();
  }

  /** 从数组里挑一个。 */
  function pick(random, list) {
    return list[Math.floor(random() * list.length) % list.length];
  }

  /** 从一个随机源派生出 count 个互不干扰的子随机源：每个生成器各领一个，改一个不影响别的。 */
  function fork(random, count) {
    var out = [];
    for (var i = 0; i < count; i++) {
      out.push(mulberry32((Math.floor(random() * 4294967296) ^ avalanche(i + 1)) & MASK32));
    }
    return out;
  }

  /** 名字 → 随机源。空串也合法。 */
  function fromName(name) {
    return mulberry32(hashString(String(name == null ? '' : name)));
  }

  return { hashString: hashString, mulberry32: mulberry32, range: range, pick: pick, fork: fork, fromName: fromName };
});
