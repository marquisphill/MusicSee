# MusicSee Visualizer Builder

A 3D music visualizer you shape per song and export as a video for YouTube.

Live page (after merge): https://marquisphill.github.io/MusicSee/visualizer/

## Use it

1. **Load song** (or drop an audio file on the picture). Each song keeps its own settings in your browser, keyed by file name.
2. **Look tab**: pick a preset, then shape it. Every group is a layer:
   - **Sound reaction**: focus window (which frequencies count), sensitivity, high boost, smoothing, beat detection.
   - **Core shape**: sphere / torus / knot / cube / crystal that warps with the spectrum, drawn solid, wireframe or as points.
   - **Spectrum bars**: one bar per frequency; the *Shape* slider bends them from a line into a ring, spiral and helix.
   - **Tunnel**: rings that fly at the camera carrying the spectrum; *Sides* turns them from triangles into circles.
   - **Particles**, **Terrain** (spectrum over time), **Waveform**, **Title text**, **Camera**, **Colour & FX**.
3. **Pads** under the picture: `LOW` `MID` `HIGH` `ALL` make the visuals hear only that part of the song. `FLASH` and `STROBE` are hold-to-hit.
4. **Looks**: press `+ LOOK HERE` at the drop and change things. That look starts at that point; set a fade in the Timeline tab.
5. **Moves**: arm `REC MOVES`, play, and move sliders or hit pads. They replay every time and go into the final render. Right-click a control to clear its moves.
6. **Export tab**: pick 16:9, 9:16 (Shorts) or 1:1, resolution, frame rate, and the whole song or an In → Out range.
   - **Quick record** plays the song and records what you see in real time.
   - **Render final video** builds every frame offline (WebCodecs, Chrome or Edge), so it is smooth on any PC. On Chrome/Edge it asks where to save and streams the MP4 straight to disk.

Keys: `Space` play, `1`–`4` hear low/mid/high/all, hold `F` flash, hold `S` strobe, `R` rec moves, `L` new look, `I`/`O` in/out, arrows seek, `P` perform view.

**Save project** downloads the song's looks, moves and export settings as a `.musicsee.json` file; **Open project** loads one back.

## Files

- `js/audio.js`: FFT analysis straight from the decoded song (bands, focus window, beat detection). Live and render use the same code, so they match.
- `js/params.js`: every control, its range and default, plus the built-in presets.
- `js/scene.js`: the three.js layers and post effects (bloom, trails, colour split, hue, vignette, flash).
- `js/timeline.js`: looks and recorded moves.
- `js/export.js`: quick record (MediaRecorder) and final render (WebCodecs + mp4-muxer).
- `vendor/`: three.js r187 and mp4-muxer / webm-muxer, copied in so the page works without a CDN.

The **Demo song** button uses `../blackhole/buzz-town-2.mp3` when that folder is on the site, else a Born in Town loop from `../sounds/`.
