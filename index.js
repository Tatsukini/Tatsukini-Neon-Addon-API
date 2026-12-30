// Copyright (C) 2026 Tatsukini
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Tatsukini-Neon-Addon-API — 插件公共 API 层。
// 仿 Fabric API 的思路：能力通过一个插件注入，别的插件按需取用，
// 而不是各自在页面里重复实现同一套工具。

const GLOBAL_KEY = 'TatsukiniNeonAddon';
const API_VERSION = 2;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function withAlpha(hex, alpha) {
  const a = clamp(Number(alpha), 0, 1);
  const s = String(hex || '#ffffff').replace('#', '').trim();
  const rgb = s.length === 3 ? s.split('').map((c) => c + c).join('') : s.slice(0, 6);
  if (a >= 0.999) return `#${rgb.toUpperCase()}`;
  const n = parseInt(rgb.padEnd(6, '0'), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** 把 dB 频谱按对数分布压成 n 段，返回 0–1 数组。 */
function spectrumBands(frame, bands = 48) {
  const count = clamp(Math.round(Number(bands) || 48), 4, 512);
  const out = new Float32Array(count);
  const left = frame?.freqL || frame?.freq || null;
  const right = frame?.freqR || null;
  if (!left || !left.length) return out;
  const low = 1;
  const high = Math.max(low + 1, Math.floor(left.length * 0.62));
  for (let i = 0; i < count; i += 1) {
    const t = count <= 1 ? 0 : i / (count - 1);
    const bin = clamp(Math.round(low * Math.pow(high / low, t)), 0, left.length - 1);
    const norm = (db) => (Number.isFinite(db) ? clamp((db + 92) / 92, 0, 1) : 0);
    const l = norm(left[bin]);
    const r = right && right.length ? norm(right[bin]) : l;
    out[i] = (l + r) * 0.5;
  }
  return out;
}

let active;
export async function activate(context) {
  if (context.apiVersion !== 3 || context.version?.channel !== 'canary')
    throw Error('此公共 API 需要 canary 频道的宿主 API 3');
  const registry = new Map();
  const api = {
    version: API_VERSION,
    hostApiVersion: context.apiVersion,
    channel: context.version.channel,
    capabilities: [...(context.capabilities || [])],
    hasCapability: name => context.capabilities?.includes(name) || false,
    registerShader: spec => context.registerShader(spec),
    scenes: context.scenes,
    setStageOutput: options => context.setStageOutput(options),
    scope: `${context.plugin.id}@${context.plugin.version}`,

    // ── 工具 ──────────────────────────────────────────────
    clamp,
    withAlpha,
    spectrumBands,
    lerp: (a, b, t) => a + (b - a) * t,
    debounce(fn, ms = 200) {
      let handle = 0;
      return (...args) => {
        clearTimeout(handle);
        handle = setTimeout(() => fn(...args), Math.max(16, Number(ms) || 200));
      };
    },
    waitFor(check, { timeout = 4000, interval = 80 } = {}) {
      const started = performance.now();
      return new Promise((resolve) => {
        const tick = () => {
          let value = null;
          try { value = check(); } catch { value = null; }
          if (value) { resolve(value); return; }
          if (performance.now() - started > timeout) { resolve(null); return; }
          setTimeout(tick, interval);
        };
        tick();
      });
    },
    prefixedLog(pluginId) {
      return (...args) => console.log(`[${pluginId}]`, ...args);
    },

    // ── 宿主扩展 API（需要宿主 1222_04+；旧宿主上安全返回空值）─────
// audio.analyze()/getAnalysis() 与 timeline.addEffects/addCue/generated/removeGenerated
// 由宿主以可选字段提供；这里做存在性保护，方便插件一处判断。
hasAudioAnalysis: () => typeof context.audio?.analyze === 'function',
hasTimeline: () => typeof context.timeline?.addEffects === 'function',
analyzeAudio: (options) => (typeof context.audio?.analyze === 'function' ? context.audio.analyze(options) : Promise.resolve(null)),
getAnalysis: () => (typeof context.audio?.getAnalysis === 'function' ? context.audio.getAnalysis() : null),
addTimelineEffects: (effects) => (typeof context.timeline?.addEffects === 'function' ? context.timeline.addEffects(effects) : []),
addTimelineCue: (script) => (typeof context.timeline?.addCue === 'function' ? context.timeline.addCue(script) : []),
generatedTimelineCues: () => (typeof context.timeline?.generated === 'function' ? context.timeline.generated() : []),
removeTimelineGenerated: () => (typeof context.timeline?.removeGenerated === 'function' ? context.timeline.removeGenerated() : 0),

// ── 注册表：其它插件可以往这里挂自己的东西 ─────────────
    register(name, value) {
      if (typeof name !== 'string' || !name) throw new Error('register 需要字符串名字');
      registry.set(name, value);
      return () => registry.get(name) === value && registry.delete(name);
    },
    get(name, fallback = null) {
      return registry.has(name) ? registry.get(name) : fallback;
    },
    list() {
      return [...registry.keys()];
    },
  };

  const previous = window[GLOBAL_KEY];
  if (previous && typeof previous === 'object') {
    // 热重载时保留已有注册项，只换工具层。
    for (const key of previous.list ? previous.list() : []) {
      if (!registry.has(key)) registry.set(key, previous.get(key));
    }
  }
  active = api;
  window[GLOBAL_KEY] = api;
  context.toast('插件公共 API 已就绪 · ' + context.plugin.id, 'info');
}

export async function deactivate({ reload = false } = {}) {
  if (reload) return;
  if (active && window[GLOBAL_KEY] === active) delete window[GLOBAL_KEY];
  active = null;
}
