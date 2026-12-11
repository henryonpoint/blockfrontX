// ================================================================ BX: dynamic resolution and the first launch preset
/*
  DynRes (window.DynRes, also window.__ashlar.DynRes)
    DynRes.scale            current internal render scale multiplier (1 = the preset's native scale)
    DynRes.enabled          Settings.dynRes (Settings screen switch); off in demo renders and in test runs
                            unless the page has ?dynres=1
    DynRes.gpuMs            smoothed GPU time of the frame (EXT_disjoint_timer_query_webgl2), or -1 without it
    DynRes.frameMs          smoothed time between frames
  It holds 60 fps by stepping the internal resolution down only while frames run long, never below a floor, and
  climbs back toward native when there is headroom. With a GPU timer it judges the GPU alone (so a CPU bound frame
  never costs resolution); without one it watches the frame interval and backs off its climb attempts when a climb
  fails. TAA plus the contrast adaptive sharpen (stronger when upscaling, see Pipeline.present) keep the image clean.
  Steps are coarse (8 percent) and held for at least 1.2 s, because each step reallocates the render targets.

  pickDefaultPreset()       on first launch (no saved preset) read the GPU name and choose a preset: discrete
                            desktop GPUs of the last generations get High (an RTX 3060 lands on High with dynamic
                            resolution), older or integrated GPUs Medium or Low.
*/
const DYN_STEPS = [1.0, 0.92, 0.85, 0.78, 0.71, 0.64];
const DynRes = {
  name: 'dynres', order: 1,
  scale: 1, step: 0, gpuMs: -1, testCpu: null, frameMs: 16.7, enabled: false,
  _last: 0, _overT: 0, _underT: 0, _holdT: 0, _climbWait: 2.5, _lastClimbT: -99, _clock: 0,
  _ext: null, _gl: null, _queries: [], _free: [],
  init() {
    window.DynRes = this; if (window.__ashlar) window.__ashlar.DynRes = this;
    this.enabled = this.allowed();
    const gl = renderer.getContext();
    this._gl = gl;
    try { this._ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); } catch (e) { this._ext = null; }
    // time the whole frame on the GPU
    const self = this, rf = Pipeline.renderFrame;
    Pipeline.renderFrame = function (dt, opts) {
      const q = self._begin();
      try { return rf.call(this, dt, opts); } finally { self._end(q); }
    };
  },
  allowed() { return !DEMO && Settings.dynRes !== false && (QS.get('test') !== '1' || QS.get('dynres') === '1'); },
  _begin() {
    if (!this._ext || !this.enabled || this._queries.length > 6) return null;
    const gl = this._gl, q = this._free.pop() || gl.createQuery();
    gl.beginQuery(this._ext.TIME_ELAPSED_EXT, q);
    return q;
  },
  _end(q) { if (!q) return; this._gl.endQuery(this._ext.TIME_ELAPSED_EXT); this._queries.push(q); },
  _poll() {
    const gl = this._gl, ext = this._ext;
    if (!ext) return;
    const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
    while (this._queries.length) {
      const q = this._queries[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      this._queries.shift();
      if (!disjoint) {
        const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
        if (ms > 0 && ms < 200) this.gpuMs = this.gpuMs < 0 ? ms : this.gpuMs + (ms - this.gpuMs) * 0.12;
      }
      this._free.push(q);
    }
  },
  update() {
    const now = performance.now(), raw = this._last ? now - this._last : 16.7;
    this._last = now;
    this.tick(raw);
  },
  // one frame of the controller; raw = milliseconds since the previous frame (tests feed it directly)
  tick(raw) {
    const want = this.allowed();
    if (want !== this.enabled) { this.enabled = want; if (!want && this.step) this._set(0); }
    if (!this.enabled) return;
    this._poll();
    // ignore hitches (loading, tab switches) and screens that do not render the world in full
    if (raw > 400 || Game.state === 'loading') return;
    const dt = raw / 1000;
    this._clock += dt;
    this.frameMs += (Math.min(raw, 50) - this.frameMs) * 0.08; // a lone hitch cannot drag the average far
    this._holdT -= dt;
    const target = 16.7, gpu = this.gpuMs;
    // over budget: the GPU (or, without a timer, the frame) runs long while the main thread is not the cause
    const over = gpu > 0 ? gpu > target * 0.92 : this.frameMs > target * 1.07 && (this.testCpu !== null ? this.testCpu : Stats.cpu) < target * 0.75;
    const next = DYN_STEPS[this.step - 1];
    let under = false;
    if (this.step > 0) {
      const gain = (next / this.scale) ** 2;
      under = gpu > 0 ? gpu * gain < target * 0.78 : this.frameMs < target * 1.015;
    }
    this._overT = over ? this._overT + dt : Math.max(0, this._overT - dt * 2);
    this._underT = under ? this._underT + dt : 0;
    if (this._holdT > 0) return;
    let floor = DYN_STEPS.length - 1;
    while (floor > 0 && Q.renderScale * DYN_STEPS[floor] < 0.5) floor--; // never below half the canvas resolution
    if (this._overT > 0.6 && this.step < floor) {
      // a climb that fails at once makes the next climb wait longer (no timer: the only way to learn the limit)
      if (this._clock - this._lastClimbT < 3) this._climbWait = Math.min(30, this._climbWait * 2);
      this._set(this.step + 1);
    } else if (this._underT > (gpu > 0 ? 1.5 : this._climbWait) && this.step > 0) {
      this._lastClimbT = this._clock;
      this._set(this.step - 1);
    }
  },
  _set(step) {
    this.step = step; this.scale = DYN_STEPS[step];
    this._overT = 0; this._underT = 0; this._holdT = 1.2;
    Game.resize();
  },
  label() {
    if (!this.enabled) return `render scale ${Math.round(Q.renderScale * 100)}%  (dynamic off)`;
    return `render scale ${Math.round(Q.renderScale * this.scale * 100)}%  dynamic  ·  gpu ${this.gpuMs > 0 ? this.gpuMs.toFixed(1) + ' ms' : 'timer n/a'}  ·  frame ${this.frameMs.toFixed(1)} ms`;
  },
};
BX.register(DynRes);

// first launch: choose a preset from the GPU name (Settings.load already applied a saved choice or ?preset=)
function pickDefaultPreset() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('ashlar.settings') || 'null'); } catch (e) { saved = null; }
  if ((saved && saved.preset) || QS.get('preset') || DEMO) return null;
  let name = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      name = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    }
  } catch (e) { name = ''; }
  const n = name.toLowerCase();
  let preset = 'medium';
  if (/swiftshader|llvmpipe|software|basic render/.test(n)) preset = 'low';
  else if (/rtx|radeon rx [5-9]\d{3}|rx [67]\d{3}|radeon pro w[67]|arc a[57]\d{2}|apple m\d (pro|max|ultra)|titan|quadro rtx|rtx a\d/.test(n)) preset = 'high';
  else if (/gtx 1[06][6-8]0|gtx 10[78]0|gtx 16|rx 5[5-9]0|rx 580|vega|apple m\d|arc/.test(n)) preset = 'medium';
  else if (/intel|iris|uhd|hd graphics|adreno|mali|powervr|apple gpu/.test(n)) preset = 'low';
  Settings.preset = preset;
  Settings.autoPreset = name;
  applyQuality();
  return preset;
}
pickDefaultPreset();
