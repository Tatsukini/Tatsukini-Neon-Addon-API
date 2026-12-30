## 1.2.2 · 公共工具层 version 仍为 2，新增 hostApiVersion（3）与 channel。

## 1.2.1 · Canary 1228_01

新增 capabilities、hasCapability(name)、registerShader、scenes 和 setStageOutput。

# Tatsukini-Neon-Addon-API

**NEON//SCOPE 的插件公共 API 层** —— 仿 Fabric API 的思路：能力通过一个插件注入，别的插件按需取用，而不是每个插件都在页面里重复实现同一套工具。

## 安装

在 NEON//SCOPE 的 **设置 → 插件 → 从 GitHub 安装** 里填：

```
Tatsukini/Tatsukini-Neon-Addon-API
```

要求 **NEON//SCOPE apiVersion 3 及以上**（`V0.1.4_Alpha_Canary_1228_01` 起）。Canary 版本不向下兼容 Stable 的 apiVersion 1；稳定版请安装独立的 `Tatsukini-Neon-Addon-API-R`。

> 它是**可选**的。别的插件应当先检测 `window.TatsukiniNeonAddon` 是否存在，不存在就退回自己的实现——不要硬依赖它。

## 用法

装好之后，页面里会多一个全局对象：

```js
const api = window.TatsukiniNeonAddon;
if (api) {
  // 工具箱
  const bands = api.spectrumBands(frame, 64);   // Float32Array，0–1
  ctx.fillStyle = api.withAlpha('#FF4F8B', 0.6);

  // 注册表：插件之间可以互相挂东西
  const off = api.register('my-plugin/palette', ['#FF4F8B', '#37D8FF']);
  api.get('my-plugin/palette');                  // → 数组
  off();                                         // 注销
}
```

### 工具

| 成员 | 说明 |
| --- | --- |
| `version` | API 层版本号，目前 `2`（本仓库 Canary 版本 / 1.2.2） |
| `scope` | 注入方插件的 id@version |
| `clamp(v, a, b)` | 数值钳制 |
| `lerp(a, b, t)` | 线性插值 |
| `withAlpha(hex, alpha)` | 十六进制色 + 透明度 → `rgba()` |
| `spectrumBands(frame, n)` | 把 `frame.freqL` / `freqR` 的 dB 频谱按对数分布压成 n 段 0–1 |
| `debounce(fn, ms)` | 防抖，最小间隔 16 ms |
| `waitFor(check, {timeout, interval})` | 轮询直到 `check()` 返回真值，超时返回 `null` |
| `prefixedLog(pluginId)` | 带插件前缀的 `console.log` |
| `hasAudioAnalysis()` | 宿主是否提供 `audio.analyze()`（宿主 1222_04 开始提供） |
| `analyzeAudio(options?)` | 调宿主离线分析，返回 `AnalysisResult`；旧宿主返回 `null` |
| `getAnalysis()` | 取已缓存的分析结果；未分析/旧宿主为 `null` |
| `hasTimeline()` | 宿主是否提供 `timeline.addEffects()`（宿主 1222_04 开始提供） |
| `addTimelineEffects(effects)` | 批量写入标准 effect 动作；旧宿主返回 `[]` |
| `addTimelineCue(script)` | 按动画脚本写 cue；旧宿主返回 `[]` |
| `generatedTimelineCues()` | 本插件生成的 cue 列表；旧宿主返回 `[]` |
| `removeTimelineGenerated()` | 清除本插件生成的动作，返回数量；旧宿主返回 `0` |

### 宿主扩展 API（需要宿主 ≥ 1228_01 / API v3）

```js
const api = window.TatsukiniNeonAddon;
if (api?.hasAudioAnalysis()) {
  const a = await api.analyzeAudio();          // 同 context.audio.analyze()
  const bpm = a?.bpm || 0;
}
if (api?.hasTimeline()) {
  api.removeTimelineGenerated();
  api.addTimelineEffects([{ time: 34.65, duration: 0.9, effect: 'chroma-shake', amount: 60 }]);
}
```

- 分析 / 时间轴是宿主插件 API 3 的可选扩展；包装函数只做存在性检查与转发，不改变语义。
- 说明见宿主仓库 `docs/PLUGIN_API_EXTENSIONS.md`。

### 注册表

| 成员 | 说明 |
| --- | --- |
| `register(name, value)` | 挂一项，返回注销函数 |
| `get(name, fallback)` | 取一项 |
| `list()` | 列出所有已注册的名字 |

注册表是**进程内共享**的：A 插件挂上去，B 插件就能取到。热重载本插件时会保留已有注册项，只替换工具层。

## 为什么单独做成插件

- 工具层会随插件生态一起长大，绑在程序本体里就只能跟着整个 exe 发版。
- 想用时才装，不用时本体完全不知道它存在。
- 注册表让插件之间可以协作，而不必互相 import。

## 许可

AGPL-3.0-or-later，与 NEON//SCOPE Canary 频道一致。
