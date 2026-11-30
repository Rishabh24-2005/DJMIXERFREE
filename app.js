import { MasterFXBus } from './audio/fx.js';
import { Deck } from './audio/deck.js';
import { generateDemoTrack } from './audio/synthTracks.js';
import { detectBPM } from './audio/bpmDetector.js';
import { Sampler, SAMPLE_DEFS } from './audio/sampler.js';
import { initKnobs } from './ui/knobs.js';
import { WaveformView, ZoomedWaveformView, drawBeatPhaseMeter } from './ui/waveform.js';
import { JogWheel } from './ui/jogwheel.js';

const AudioCtx = window.AudioContext || window.webkitAudioContext;
const audioCtx = new AudioCtx();
const masterBus = new MasterFXBus(audioCtx);
const sampler = new Sampler(audioCtx, masterBus);

const deckA = new Deck('A', audioCtx, masterBus);
const deckB = new Deck('B', audioCtx, masterBus);
const decks = { A: deckA, B: deckB };

const padModes = { A: 'cue', B: 'cue' };
const LOOP_SIZES = [0.25, 0.5, 1, 2, 4, 8, 16, 32];
const LOOP_LABELS = ['1/4', '1/2', '1', '2', '4', '8', '16', '32'];

// Track Crate Collection
const crateTracks = [];

let stemWorkletLoaded = false;
async function ensureStemWorklet() {
  if (stemWorkletLoaded || !audioCtx.audioWorklet) return;
  try {
    await audioCtx.audioWorklet.addModule('./audio/stemWorklet.js');
    stemWorkletLoaded = true;
    deckA.attachStemWorklet();
    deckB.attachStemWorklet();
  } catch (err) {
    console.warn('Could not load stem worklet:', err);
  }
}

async function unlockAudio() {
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }
  await ensureStemWorklet();
}
ensureStemWorklet();

function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const tenths = Math.floor((sec % 1) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths}`;
}

// Waveforms (Overview + Zoomed Beatgrid)
const waveA = new WaveformView(document.getElementById('waveform-a'), '#00d2ff', (t) => {
  unlockAudio();
  deckA.seek(t);
});
const waveB = new WaveformView(document.getElementById('waveform-b'), '#ff4d8d', (t) => {
  unlockAudio();
  deckB.seek(t);
});
const zoomedA = new ZoomedWaveformView(document.getElementById('zoomed-a'), '#00d2ff');
const zoomedB = new ZoomedWaveformView(document.getElementById('zoomed-b'), '#ff4d8d');

const waves = { A: waveA, B: waveB };
const zoomeds = { A: zoomedA, B: zoomedB };

// Jog Wheels
const jogA = new JogWheel(
  document.getElementById('jog-a'),
  '#00d2ff',
  (bend) => deckA.setBend(bend),
  (dt) => deckA.seek(deckA.getCurrentPosition() + dt),
  () => deckA.isPlaying
);
const jogB = new JogWheel(
  document.getElementById('jog-b'),
  '#ff4d8d',
  (bend) => deckB.setBend(bend),
  (dt) => deckB.seek(deckB.getCurrentPosition() + dt),
  () => deckB.isPlaying
);

// Pad Grid Renderer
function renderPadGrid(key) {
  const lower = key.toLowerCase();
  const mode = padModes[key];
  const deck = decks[key];
  const buttons = document.querySelectorAll(`#pad-grid-${lower} .pad-btn`);

  buttons.forEach((btn, idx) => {
    btn.classList.remove('set', 'loop-active', 'roll-active');
    if (mode === 'cue') {
      btn.textContent = `CUE ${idx + 1}`;
      if (deck.hotCues[idx] !== null) btn.classList.add('set');
    } else if (mode === 'loop') {
      btn.textContent = `${LOOP_LABELS[idx]} B`;
      if (deck.loopActive && !deck.rollActive && deck.loopBeats === LOOP_SIZES[idx]) {
        btn.classList.add('loop-active');
      }
    } else if (mode === 'roll') {
      btn.textContent = `ROLL ${LOOP_LABELS[idx]}`;
      if (deck.rollActive && deck.loopBeats === LOOP_SIZES[idx]) {
        btn.classList.add('roll-active');
      }
    } else if (mode === 'sampler') {
      btn.textContent = SAMPLE_DEFS[idx].label;
    }
  });
}

function refreshDeckUI(key) {
  const deck = decks[key];
  const lower = key.toLowerCase();
  document.getElementById(`track-name-${lower}`).textContent = deck.trackName;
  document.getElementById(`bpm-${lower}`).textContent = `${deck.getEffectiveBpm().toFixed(1)} BPM`;

  const playBtn = document.getElementById(`play-${lower}`);
  playBtn.classList.toggle('active', deck.isPlaying);
  playBtn.textContent = deck.isPlaying ? 'PAUSE' : 'PLAY';

  renderPadGrid(key);
}

function loadTrackObjectToDeck(key, track) {
  decks[key].loadBuffer(track.buffer, track.name, track.bpm);
  waves[key].setBuffer(track.buffer);
  zoomeds[key].setBuffer(track.buffer);
  refreshDeckUI(key);
}

async function decodeAndAddFile(file, autoLoadKey = null) {
  await unlockAudio();
  const arr = await file.arrayBuffer();
  const buffer = await audioCtx.decodeAudioData(arr);
  const name = file.name.replace(/\.[^/.]+$/, '');
  const bpm = detectBPM(buffer);
  const track = { id: crypto.randomUUID(), name, bpm, buffer, duration: buffer.duration };
  crateTracks.push(track);
  renderCrate();
  if (autoLoadKey) {
    loadTrackObjectToDeck(autoLoadKey, track);
  }
}

// Crate Table Rendering
const crateBody = document.getElementById('crate-body');
const crateSearch = document.getElementById('crate-search');

function renderCrate() {
  const q = crateSearch.value.trim().toLowerCase();
  crateBody.innerHTML = '';
  crateTracks
    .filter((t) => !q || t.name.toLowerCase().includes(q))
    .forEach((t) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${t.name}</td>
        <td>${t.bpm.toFixed(1)}</td>
        <td>${formatTime(t.duration)}</td>
        <td>
          <button class="btn-crate-load to-a">→ A</button>
          <button class="btn-crate-load to-b">→ B</button>
        </td>
      `;
      tr.querySelector('.to-a').addEventListener('click', () => {
        unlockAudio();
        loadTrackObjectToDeck('A', t);
      });
      tr.querySelector('.to-b').addEventListener('click', () => {
        unlockAudio();
        loadTrackObjectToDeck('B', t);
      });
      crateBody.appendChild(tr);
    });
}

crateSearch.addEventListener('input', renderCrate);
document.getElementById('crate-files').addEventListener('change', async (e) => {
  for (const file of e.target.files) {
    try {
      await decodeAndAddFile(file);
    } catch (err) {
      console.error('Failed to decode', file.name, err);
    }
  }
});

// Wire Deck Controls
['A', 'B'].forEach((key) => {
  const lower = key.toLowerCase();
  const deck = decks[key];
  const otherKey = key === 'A' ? 'B' : 'A';

  document.getElementById(`file-${lower}`).addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) decodeAndAddFile(f, key);
  });

  const deckEl = document.getElementById(`deck-${lower}`);
  deckEl.addEventListener('dragover', (e) => {
    e.preventDefault();
    deckEl.classList.add('drag-over');
  });
  deckEl.addEventListener('dragleave', () => deckEl.classList.remove('drag-over'));
  deckEl.addEventListener('drop', (e) => {
    e.preventDefault();
    deckEl.classList.remove('drag-over');
    const f = e.dataTransfer.files[0];
    if (f) decodeAndAddFile(f, key);
  });

  document.getElementById(`play-${lower}`).addEventListener('click', async () => {
    await unlockAudio();
    deck.togglePlay();
    refreshDeckUI(key);
  });

  document.getElementById(`cue-${lower}`).addEventListener('click', async () => {
    await unlockAudio();
    deck.cue();
    refreshDeckUI(key);
  });

  document.getElementById(`sync-${lower}`).addEventListener('click', () => {
    const targetBpm = decks[otherKey].getEffectiveBpm();
    const neededPitch = (targetBpm / deck.baseBpm - 1) * 100;
    const range = parseFloat(document.getElementById(`pitch-range-${lower}`).value);
    const clamped = Math.max(-range, Math.min(range, neededPitch));
    deck.setPitch(clamped);
    const pitchInput = document.getElementById(`pitch-${lower}`);
    pitchInput.value = clamped.toFixed(1);
    document.getElementById(`pitch-val-${lower}`).textContent =
      `${clamped >= 0 ? '+' : ''}${clamped.toFixed(1)}%`;
    refreshDeckUI(key);
  });

  // Pitch Fader & Range & Nudge
  const pitchInput = document.getElementById(`pitch-${lower}`);
  const pitchVal = document.getElementById(`pitch-val-${lower}`);
  const pitchRange = document.getElementById(`pitch-range-${lower}`);

  const updatePitch = (val) => {
    const num = parseFloat(val);
    deck.setPitch(num);
    pitchVal.textContent = `${num >= 0 ? '+' : ''}${num.toFixed(1)}%`;
    document.getElementById(`bpm-${lower}`).textContent = `${deck.getEffectiveBpm().toFixed(1)} BPM`;
  };

  pitchInput.addEventListener('input', (e) => updatePitch(e.target.value));
  pitchInput.addEventListener('dblclick', () => {
    pitchInput.value = 0;
    updatePitch(0);
  });
  document.getElementById(`pitch-reset-${lower}`).addEventListener('click', () => {
    pitchInput.value = 0;
    updatePitch(0);
  });

  pitchRange.addEventListener('change', () => {
    const r = parseFloat(pitchRange.value);
    pitchInput.min = -r;
    pitchInput.max = r;
    const clamped = Math.max(-r, Math.min(r, parseFloat(pitchInput.value)));
    pitchInput.value = clamped;
    updatePitch(clamped);
  });

  const bindNudge = (id, factor) => {
    const btn = document.getElementById(id);
    btn.addEventListener('pointerdown', () => deck.setBend(factor));
    btn.addEventListener('pointerup', () => deck.setBend(1.0));
    btn.addEventListener('pointerleave', () => deck.setBend(1.0));
  };
  bindNudge(`nudge-down-${lower}`, 0.96);
  bindNudge(`nudge-up-${lower}`, 1.04);

  // Pad Mode Tabs
  document.querySelectorAll(`#pad-tabs-${lower} .pad-tab`).forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll(`#pad-tabs-${lower} .pad-tab`).forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      padModes[key] = tab.dataset.mode;
      renderPadGrid(key);
    });
  });

  // 8-Pad Grid Interactions
  document.querySelectorAll(`#pad-grid-${lower} .pad-btn`).forEach((btn) => {
    const idx = parseInt(btn.dataset.idx, 10);

    btn.addEventListener('pointerdown', async (e) => {
      await unlockAudio();
      const mode = padModes[key];
      if (mode === 'cue') {
        if (e.shiftKey) deck.clearHotCue(idx);
        else deck.triggerHotCue(idx);
        refreshDeckUI(key);
      } else if (mode === 'loop') {
        deck.toggleAutoLoop(LOOP_SIZES[idx]);
        refreshDeckUI(key);
      } else if (mode === 'roll') {
        deck.startRoll(LOOP_SIZES[idx]);
        renderPadGrid(key);
      } else if (mode === 'sampler') {
        sampler.trigger(SAMPLE_DEFS[idx].id);
      }
    });

    const endRoll = () => {
      if (padModes[key] === 'roll' && deck.rollActive) {
        deck.stopRoll();
        renderPadGrid(key);
      }
    };
    btn.addEventListener('pointerup', endRoll);
    btn.addEventListener('pointerleave', endRoll);
  });

  // Stem Mode (Full / Vocal Only / Instrumental)
  document.querySelectorAll(`#stem-${lower} .stem-btn`).forEach((btn) => {
    btn.addEventListener('click', async () => {
      await unlockAudio();
      document.querySelectorAll(`#stem-${lower} .stem-btn`).forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      deck.setStemMode(btn.dataset.stem);
    });
  });

  // Channel Fader & EQ Kills
  document.getElementById(`fader-${lower}`).addEventListener('input', (e) => {
    deck.setChannelFader(parseFloat(e.target.value));
  });

  ['high', 'mid', 'low'].forEach((band) => {
    const kBtn = document.getElementById(`kill-${band}-${lower}`);
    kBtn.addEventListener('click', () => {
      kBtn.classList.toggle('active', deck.toggleKill(band));
    });
  });
});

// Dual FX Assign & Types
[1, 2].forEach((slot) => {
  const fxObj = slot === 1 ? masterBus.fx1 : masterBus.fx2;
  document.getElementById(`fx${slot}-type`).addEventListener('change', (e) => {
    fxObj.setType(e.target.value);
  });
  ['A', 'B'].forEach((key) => {
    const lower = key.toLowerCase();
    const btn = document.getElementById(`fx${slot}-${lower}`);
    btn.addEventListener('click', () => {
      const curr = slot === 1 ? decks[key].fx1Enabled : decks[key].fx2Enabled;
      decks[key].setFxEnabled(slot, !curr);
      btn.classList.toggle('active', !curr);
    });
  });
});

// Knobs
initKnobs((param, value) => {
  const [name, ch] = param.split('-');
  if (ch === 'a' || ch === 'b') {
    const deck = ch === 'a' ? deckA : deckB;
    if (name === 'gain') deck.setTrim(value);
    else if (name === 'high' || name === 'mid' || name === 'low') deck.setEQ(name, value);
    else if (name === 'filter') deck.setFilter(value);
  } else if (param === 'fx1-amt') masterBus.fx1.setAmount(value);
  else if (param === 'fx1-prm') masterBus.fx1.setParam(value);
  else if (param === 'fx2-amt') masterBus.fx2.setAmount(value);
  else if (param === 'fx2-prm') masterBus.fx2.setParam(value);
});

// Crossfader
const xfader = document.getElementById('crossfader');
const xfaderCurve = document.getElementById('xfader-curve');

function applyCrossfader() {
  const norm = (parseFloat(xfader.value) + 1) / 2;
  const curve = xfaderCurve.value;
  let gainA, gainB;
  if (curve === 'linear') {
    gainA = 1 - norm;
    gainB = norm;
  } else if (curve === 'cut') {
    gainA = norm < 0.92 ? 1 : (1 - norm) / 0.08;
    gainB = norm > 0.08 ? 1 : norm / 0.08;
  } else {
    gainA = Math.cos(norm * Math.PI * 0.5);
    gainB = Math.sin(norm * Math.PI * 0.5);
  }
  deckA.setCrossfaderGain(gainA);
  deckB.setCrossfaderGain(gainB);
}

xfader.addEventListener('input', applyCrossfader);
xfaderCurve.addEventListener('change', applyCrossfader);
xfader.addEventListener('dblclick', () => {
  xfader.value = 0;
  applyCrossfader();
});
applyCrossfader();

// Quantize & Master Volume & Recording
const quantBtn = document.getElementById('btn-quantize');
quantBtn.addEventListener('click', () => {
  const next = !deckA.quantize;
  deckA.quantize = next;
  deckB.quantize = next;
  quantBtn.classList.toggle('active', next);
});

const recBtn = document.getElementById('btn-rec');
recBtn.addEventListener('click', async () => {
  await unlockAudio();
  if (!masterBus.isRecording) {
    masterBus.startRecording();
    recBtn.classList.add('recording');
    recBtn.textContent = '■ STOP';
  } else {
    const blob = await masterBus.stopRecording();
    recBtn.classList.remove('recording');
    recBtn.textContent = '● REC';
    if (blob) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pulse-mix-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.webm`;
      a.click();
      URL.revokeObjectURL(url);
    }
  }
});

document.getElementById('master-volume').addEventListener('input', (e) => {
  masterBus.setMasterVolume(parseFloat(e.target.value));
});

// Help Modal
const helpModal = document.getElementById('help-modal');
document.getElementById('btn-help').addEventListener('click', () => (helpModal.hidden = false));
document.getElementById('close-help').addEventListener('click', () => (helpModal.hidden = true));
helpModal.addEventListener('click', (e) => {
  if (e.target === helpModal) helpModal.hidden = true;
});

// Keyboard Shortcuts
window.addEventListener('keydown', async (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  if (k === 'w') {
    await unlockAudio();
    deckA.togglePlay();
    refreshDeckUI('A');
  } else if (k === 'q') {
    await unlockAudio();
    deckA.cue();
    refreshDeckUI('A');
  } else if (k === 'p') {
    await unlockAudio();
    deckB.togglePlay();
    refreshDeckUI('B');
  } else if (k === 'o') {
    await unlockAudio();
    deckB.cue();
    refreshDeckUI('B');
  } else if (['1', '2', '3', '4'].includes(k)) {
    await unlockAudio();
    deckA.triggerHotCue(parseInt(k, 10) - 1);
    refreshDeckUI('A');
  } else if (['7', '8', '9', '0'].includes(k)) {
    await unlockAudio();
    const map = { '7': 0, '8': 1, '9': 2, '0': 3 };
    deckB.triggerHotCue(map[k]);
    refreshDeckUI('B');
  } else if (e.key === 'ArrowLeft') {
    xfader.value = Math.max(-1, parseFloat(xfader.value) - 0.15);
    applyCrossfader();
  } else if (e.key === 'ArrowRight') {
    xfader.value = Math.min(1, parseFloat(xfader.value) + 0.15);
    applyCrossfader();
  } else if (e.key === 'ArrowDown') {
    xfader.value = 0;
    applyCrossfader();
  }
});

// VU Meters, Spectrum, and Beat Phase Loop
const vuACanvas = document.getElementById('vu-a');
const vuBCanvas = document.getElementById('vu-b');
const vuMasterCanvas = document.getElementById('vu-master');
const specCanvas = document.getElementById('master-spectrum');
const phaseCanvas = document.getElementById('phase-meter');

const timeDomainBuf = new Uint8Array(128);
const freqBuf = new Uint8Array(128);

function getRMSLevel(analyser) {
  analyser.getByteTimeDomainData(timeDomainBuf);
  let sum = 0;
  for (let i = 0; i < timeDomainBuf.length; i++) {
    const v = (timeDomainBuf[i] - 128) / 128;
    sum += v * v;
  }
  return Math.min(1, Math.sqrt(sum / timeDomainBuf.length) * 2.6);
}

function drawVUMeter(canvas, level) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const segments = 16;
  const segH = (h - 4) / segments;
  const active = Math.round(level * segments);

  for (let i = 0; i < segments; i++) {
    const y = h - 2 - (i + 1) * segH;
    const isOn = i < active;
    if (!isOn) ctx.fillStyle = '#1b202e';
    else if (i > segments - 3) ctx.fillStyle = '#ff4757';
    else if (i > segments - 5) ctx.fillStyle = '#ffb020';
    else ctx.fillStyle = '#2ee59d';
    ctx.fillRect(2, y, w - 4, Math.max(2, segH - 1.5));
  }
}

function drawSpectrum() {
  const ctx = specCanvas.getContext('2d');
  const w = specCanvas.width;
  const h = specCanvas.height;
  ctx.clearRect(0, 0, w, h);

  masterBus.analyser.getByteFrequencyData(freqBuf);
  const bars = 32;
  const barW = w / bars;
  for (let i = 0; i < bars; i++) {
    const val = freqBuf[i] / 255;
    const bh = val * (h - 4);
    const hue = 190 + (i / bars) * 140;
    ctx.fillStyle = `hsla(${hue}, 90%, 60%, 0.9)`;
    ctx.fillRect(i * barW + 1, h - bh - 2, barW - 2, bh);
  }
}

let lastTime = performance.now();
function tick(now) {
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  ['A', 'B'].forEach((key) => {
    const deck = decks[key];
    const lower = key.toLowerCase();
    const pos = deck.getCurrentPosition();
    const dur = deck.buffer ? deck.buffer.duration : 0;
    document.getElementById(`time-${lower}`).textContent = `${formatTime(pos)} / ${formatTime(dur)}`;

    const playBtn = document.getElementById(`play-${lower}`);
    if (playBtn.classList.contains('active') !== deck.isPlaying) {
      refreshDeckUI(key);
    }
  });

  waveA.draw(deckA);
  waveB.draw(deckB);
  zoomedA.draw(deckA);
  zoomedB.draw(deckB);
  drawBeatPhaseMeter(phaseCanvas, deckA, deckB);

  jogA.update(dt, deckA.isPlaying, deckA.getPlaybackRate());
  jogB.update(dt, deckB.isPlaying, deckB.getPlaybackRate());

  drawVUMeter(vuACanvas, getRMSLevel(deckA.analyser));
  drawVUMeter(vuBCanvas, getRMSLevel(deckB.analyser));
  drawVUMeter(vuMasterCanvas, getRMSLevel(masterBus.analyser));
  drawSpectrum();

  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);

// Populate Crate with 3 built-in synth tracks and load A + B
Promise.all([
  generateDemoTrack('techno', audioCtx.sampleRate),
  generateDemoTrack('house', audioCtx.sampleRate),
  generateDemoTrack('breakbeat', audioCtx.sampleRate),
]).then((demos) => {
  demos.forEach((d) => {
    crateTracks.push({
      id: crypto.randomUUID(),
      name: d.name,
      bpm: d.bpm,
      buffer: d.buffer,
      duration: d.buffer.duration,
    });
  });
  renderCrate();
  loadTrackObjectToDeck('A', crateTracks[0]);
  loadTrackObjectToDeck('B', crateTracks[1]);
});
