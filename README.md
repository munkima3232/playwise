# PlayWise (v0.1)

![PlayWise screenshot](./docs/screenshot.png)

A lightweight, open-source browser media player for **MP4** and **MP3** — part of the **GrabWise / WiseTools** family.

## Features (v0.1)

- Play **MP4** video and **MP3** audio in one unified player
- **Open file** or **Open folder** (recursively scans subfolders, natural-sorts E2 before E10)
- Playlist sidebar with **filter/search**, click-to-play, hover highlight
- Play / Pause / Stop / ±10s skip / Next / Prev
- Custom timeline: buffered track, played track, scrubber, hover timestamp tooltip
- Volume + mute, playback speed (0.5x–2x)
- Loop modes: off / one / all (with auto-advance in playlist)
- Fullscreen (video only) with auto-hide controls on inactivity
- **Smart resume**: remembers timestamp per file across reloads (localStorage)
- **Keyboard shortcuts**: Space play/pause, Left/Right ±5s, Up/Down volume, M mute, F fullscreen
- Helpful warning when a .mkv is selected (browsers cannot decode MKV natively)
- Zero-dependency SVG icons

## Roadmap (v0.2)

- Captions / WebVTT
- HLS / DASH adaptive streaming (via hls.js)
- Waveform visualizer for audio
- Picture-in-Picture
- Chapters / markers
- Drag-reorder playlist
- Mini-player mode
- Settings panel

## Quick start

Requires Node 18+ (tested on Node 22):

    npm install
    npm run dev

Open http://localhost:5173/

## Build for production

    npm run build
    npm run preview

## About MKV

Standard browser video elements cannot decode .mkv natively. Convert to MP4 without re-encoding (lossless, fast):

    ffmpeg -i input.mkv -c copy output.mp4

## License

MIT — see LICENSE.
