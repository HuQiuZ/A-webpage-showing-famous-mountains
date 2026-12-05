# 聚山墨影图

> 输入一个名字，长出一片只属于它的水墨山水。

生成式水墨山水网页：名字是种子，同名永远长出同一片山水；一字之差，则是完全不同的山川。全部画面由代码实时绘制——不加载任何图片、音频或字体，零依赖、零构建。

## 怎么玩

- 打开页面，墨滴落下，山水从墨晕中显影
- 在左上角输入任意名字（最多 12 字），回车——名字即山河
- 点「换一座山」或按 `R`，随机换一座
- 地址栏 `#s=名字` 就是分享链接，打开它的人会看到同一片山水
- 移动指针，雾与墨点随风而动

## 特色

- **确定性生成**：名字 → FNV-1a 哈希 → mulberry32 伪随机 → 噪声与山形。同一名字在任何设备、任何时候都生成同一幅画（差异仅来自 GPU 抗锯齿舍入，判据记录在 `docs/`）
- **纯代码水墨**：宣纸底纹、山形、皴擦、苔点、树、云雾、墨滴全部由 Canvas 2D 程序化绘制
- **零依赖零构建**：无框架、无包管理、无构建步骤，经典 `<script>` 引入，仓库即应用
- **性能**：1920×1080 全画生成 47–140ms，动画脚本侧中位帧 6ms（RTX 3050 Ti 实测）

## 技术

| 模块 | 职责 |
|---|---|
| `src/rng.js` | 名字哈希与可复现伪随机（mulberry32） |
| `src/noise.js` | 值噪声、分形叠加、脊线噪声、横向无缝噪声 |
| `src/paper.js` | 宣纸底纹 |
| `src/mountains.js` | 山形数学：层次、主峰包络、限坡防针尖 |
| `src/brushwork.js` | 笔法：染、皴、苔点、树、勾勒 |
| `src/mist.js` / `src/wind.js` | 云雾带与风场墨点 |
| `src/inkdrop.js` | 入场墨滴 |
| `src/scene.js` | 场景组装与显影动画 |
| `src/main.js` | 入口、输入、主循环 |

开发参数：`?still` 静帧 · `?preset=A|B` 风格对照 · `?p=参数:值` 逐项覆盖 · `?sweep=` 参数网格 · `?selftest=1` 自测 · `?bench=1` 性能基准。

## 运行与测试

无需构建，本地静态服务器或直接打开 `index.html` 即可：

```bash
node test/core.test.js                                        # 17 项数学层测试
node scripts/shoot.mjs --shot "out.png|index.html?still|1920x1080|600|1"   # 无头 Chrome 截图
```

## English Summary

*A Gathering of Mountains in Ink* — a generative ink-wash landscape webpage. A name is the seed: the same name always grows the same mountains; change one character and you get an entirely different landscape. Everything is drawn by code in real time (Canvas 2D, zero dependencies, zero build step): paper texture, ridged-noise mountains, brush texture strokes, moss dots, drifting mist, and an ink-drop intro are all procedural.

---

HuQiuZ · 2026 · Creative coding project
