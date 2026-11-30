# PULSE PRO — Web DJ Mixer

A zero-dependency, browser-based dual-deck DJ mixer built with **HTML, CSS, Canvas, and the Web Audio API**, featuring a **1024-point STFT Spectral Stem Engine** (`AudioWorklet`) for real-time Vocal, Instrumental, Drums, and Bass isolation.

## Features
- **Dual Decks (A & B)**: Play/Pause, Cue, BPM Sync, ±8% / ±16% / ±50% Tempo Fader, Pitch Nudge (`-` / `+`), and interactive spinning Vinyl Jog Wheels.
- **1024-pt STFT Spectral Stems**: Real-time frequency-domain separation per deck:
  - `FULL` — Original full mix
  - `VOCAL` — Center-isolated singer voice (smoothed Mid/Side Wiener mask)
  - `INST` — Instrumental + beat (center vocal subtraction with `< 200 Hz` kick/bass preserved)
  - `DRUMS` — Percussive transient isolation via spectral flux
  - `BASS` — `< 200 Hz` sub & bassline isolation
- **Parallel Zoomed Beatgrid & Phase Meter**: Stacked 6-second scrolling beatgrid waveforms, full-track overview scrubbing, and a live Beat Phase alignment meter.
- **4-Mode, 8-Pad Performance Grid**: `HOT CUE` (8 cues), `AUTO LOOP` (1/4 to 32 beats), `SLIP ROLL` (momentary stutter loops), and `SAMPLER` (8 synthesized DJ one-shots).
- **2-Channel Mixer & Dual FX Rack**: Trim, 3-band EQ with Kill switches, dual-mode Sweep Filter (LPF/HPF), 2 assignable FX units (`Echo`, `Reverb`, `Flanger`, `Lo-Fi`), Crossfader with 3 curves (`Smooth`, `Linear`, `Sharp Cut`), VU meters, and Master Spectrum.
- **Track Crate & Live Recording**: Automatic BPM detection for dropped MP3/WAV/OGG files, built-in synthesized demo tracks, and `● REC` to record & download your live mix.

## How to Run
- **Windows (Google Chrome Direct Launch)**: Double-click `launch_mixer.bat` (starts a local PowerShell HTTP server on `http://127.0.0.1:8765` and opens Chrome).
- **Any OS / Local Server**: Serve the folder over HTTP (e.g. `npx serve .` or `python -m http.server 8080`) and open in Chrome.
- **GitHub Pages**: Push to GitHub and enable **Settings → Pages → Deploy from branch**, then open the live HTTPS URL in Chrome.

## Keyboard Shortcuts
- **Deck A**: `W` (Play/Pause), `Q` (Cue), `1–4` (Pads 1–4)
- **Deck B**: `P` (Play/Pause), `O` (Cue), `7–0` (Pads 1–4)
- **Crossfader**: `←` (Left), `↓` (Center), `→` (Right)
