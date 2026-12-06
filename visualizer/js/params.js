// Every control in the builder is a param. The UI, looks, timeline moves and presets all come from this list.

const R = (id, label, min, max, step, def, x = {}) => ({ id, label, type: 'range', min, max, step, def, ...x });
const S = (id, label, options, def, x = {}) => ({ id, label, type: 'select', options, def, ...x });
const T = (id, label, def, x = {}) => ({ id, label, type: 'toggle', def, ...x });
const C = (id, label, def, x = {}) => ({ id, label, type: 'color', def, ...x });
const X = (id, label, def, x = {}) => ({ id, label, type: 'text', def, global: true, ...x });

export const DRIVES = [
  ['all', 'Everything'], ['sub', 'Sub'], ['bass', 'Bass'], ['lowmid', 'Low mids'],
  ['mid', 'Mids'], ['highmid', 'High mids'], ['air', 'Air / hats'], ['beat', 'Beat hits'],
];

// beat grid choices (tempo lock); 'master' follows the master setting, 'detect' finds beats in the sound
export const GRID = [['master', 'Same as master'], ['detect', 'Detect from sound'], ['half', 'Every ½ beat'], ['beat', 'Every beat'], ['2', 'Every 2 beats'], ['bar', 'Every bar'], ['2bar', 'Every 2 bars']];
export const GRID_MULT = { half: 0.5, beat: 1, '2': 2, bar: 4, '2bar': 8 };

export const GROUPS = [
  {
    id: 'project', short: 'Category', title: 'Project category',
    hint: 'Each category has its own set of objects. Default = the 3D objects. Side scroller = a 2D game map and a player.',
    params: [
      S('category', 'Category', [['default', 'Default (3D objects)'], ['side', 'Side scroller (game map + player)'], ['piano', 'Piano roll (terrain + MIDI note lanes)']], 'default', { global: true }),
      R('midiOffset', 'MIDI timing nudge (seconds)', -2, 2, 0.001, 0, { global: true }),
    ],
  },
  {
    id: 'sound', short: 'Sound', title: 'Sound reaction', open: true,
    hint: 'How the song is heard. The focus window decides which frequencies any visual can react to.',
    params: [
      R('focusLo', 'Focus from (Hz)', 20, 16000, 1, 20, { log: true }),
      R('focusHi', 'Focus to (Hz)', 20, 16000, 1, 16000, { log: true }),
      R('gain', 'Master sensitivity (dB)', -24, 24, 0.5, 0),
      R('tilt', 'High boost (dB/oct)', -3, 8, 0.5, 3),
      R('smooth', 'Smoothing', 0, 0.97, 0.01, 0.55),
      S('beatSrc', 'Beat follows', [['kick', 'Kick'], ['snare', 'Snare / clap'], ['hats', 'Hats'], ['any', 'Anything']], 'kick'),
      R('beatSens', 'Beat sensitivity', 0, 1, 0.01, 0.5),
      R('beatDecay', 'Beat fade speed', 2, 24, 0.5, 8),
      R('strobeRate', 'Strobe speed (Hz)', 1, 20, 0.5, 8),
      T('tempoLock', 'Tempo lock: beats snap to the BPM grid', false, { global: true }),
      R('bpm', 'BPM', 60, 200, 0.01, 120, { global: true }),
      R('bar1', 'Bar 1 starts at (seconds)', 0, 4, 0.001, 0, { global: true }),
      S('gridMaster', 'Master beat on (camera, flashes)', GRID.slice(1), 'beat'),
    ],
  },
  {
    id: 'core', short: 'Core', move: 'core', size: 'coreSize', title: 'Core shape', open: true,
    hint: 'A 3D object that warps with the spectrum. Spikes = how far it bends.',
    params: [
      T('coreOn', 'Show', true),
      R('coreMX', 'Move ↔', -15, 15, 0.01, 0),
      R('coreMY', 'Move ↕', -15, 15, 0.01, 0),
      R('coreFLo', 'Hears from (Hz)', 20, 16000, 1, 20, { log: true }),
      R('coreFHi', 'Hears up to (Hz)', 20, 16000, 1, 16000, { log: true }),
      S('coreSrc', 'Listens to', [['mix', 'Full mix']], 'mix', { global: true, stem: true }),
      S('coreGrid', 'Beat on (tempo lock)', GRID, 'master'),
      R('coreBeatSens', 'Beat sensitivity', 0, 1, 0.01, 0.5),
      S('coreShape', 'Shape', [['sphere', 'Sphere'], ['torus', 'Torus'], ['knot', 'Knot'], ['cube', 'Cube'], ['crystal', 'Crystal']], 'sphere'),
      S('coreMode', 'Draw as', [['solid', 'Solid'], ['wire', 'Wireframe'], ['points', 'Points']], 'solid'),
      R('coreSize', 'Size', 0.2, 4, 0.01, 1.3),
      R('coreSpikes', 'Spikes', 0, 3, 0.01, 0.9),
      R('coreNoise', 'Roughness', 0.2, 8, 0.01, 1.8),
      R('coreSpec', 'Noise ↔ spectrum', 0, 1, 0.01, 0.5),
      S('coreDrive', 'Reacts to', DRIVES, 'bass'),
      R('coreBeat', 'Beat bump', 0, 1, 0.01, 0.25),
      R('coreSpin', 'Spin', -3, 3, 0.01, 0.3, { signed: true }),
      R('coreFlow', 'Flow speed', 0, 4, 0.01, 0.6),
      R('corePoint', 'Point size', 0.5, 10, 0.1, 2.5),
      C('coreColA', 'Colour A', '#1a0b3d'),
      C('coreColB', 'Colour B', '#ff2bd6'),
      R('coreGlow', 'Edge glow', 0, 4, 0.01, 1),
    ],
  },
  {
    id: 'bars', short: 'Bars', move: 'bars', size: 'barsRadius', title: 'Spectrum bars',
    hint: 'One bar per frequency. Morph bends the row from a line into a ring, spiral and helix.',
    params: [
      T('barsOn', 'Show', true),
      R('barsMX', 'Move ↔', -15, 15, 0.01, 0),
      R('barsMY', 'Move ↕', -15, 15, 0.01, 0),
      R('barsFLo', 'Hears from (Hz)', 20, 16000, 1, 20, { log: true }),
      R('barsFHi', 'Hears up to (Hz)', 20, 16000, 1, 16000, { log: true }),
      S('barsSrc', 'Listens to', [['mix', 'Full mix']], 'mix', { global: true, stem: true }),
      S('barsGrid', 'Beat on (tempo lock)', GRID, 'master'),
      R('barsBeatSens', 'Beat sensitivity', 0, 1, 0.01, 0.5),
      R('barsCount', 'Bars', 16, 256, 1, 96),
      R('barsMorph', 'Shape: line → ring → spiral → helix', 0, 3, 0.01, 1),
      R('barsRadius', 'Radius', 0.5, 10, 0.01, 2.6),
      R('barsHeight', 'Height', 0, 8, 0.01, 2.2),
      R('barsWidth', 'Thickness', 0.05, 1, 0.01, 0.55),
      R('barsOut', 'Point up ↔ outward', 0, 1, 0.01, 1),
      T('barsMirror', 'Mirror', false),
      S('barsStyle', 'Style', [['box', 'Bars'], ['sphere', 'Orbs']], 'box'),
      T('barsZoom', 'Spread over focus only', true),
      R('barsSpin', 'Spin', -2, 2, 0.01, 0.1, { signed: true }),
      R('barsTilt', 'Tilt', -90, 90, 1, 0),
      R('barsY', 'Height offset', -6, 6, 0.01, 0),
      C('barsColA', 'Low colour', '#00e5ff'),
      C('barsColB', 'High colour', '#ff2bd6'),
      R('barsGlow', 'Glow', 0, 5, 0.01, 1.6),
    ],
  },
  {
    id: 'tunnel', short: 'Tunnel', move: 'tun', size: 'tunRadius', title: 'Tunnel',
    hint: 'Rings fly at the camera carrying the spectrum. Sides changes the ring from a triangle to a circle.',
    params: [
      T('tunOn', 'Show', false),
      R('tunMX', 'Move ↔', -15, 15, 0.01, 0),
      R('tunMY', 'Move ↕', -15, 15, 0.01, 0),
      R('tunFLo', 'Hears from (Hz)', 20, 16000, 1, 20, { log: true }),
      R('tunFHi', 'Hears up to (Hz)', 20, 16000, 1, 16000, { log: true }),
      S('tunSrc', 'Listens to', [['mix', 'Full mix']], 'mix', { global: true, stem: true }),
      S('tunGrid', 'Beat on (tempo lock)', GRID, 'master'),
      R('tunBeatSens', 'Beat sensitivity', 0, 1, 0.01, 0.5),
      R('tunSides', 'Sides (3 = triangle, 64 = circle)', 3, 64, 1, 6),
      R('tunRadius', 'Radius', 1, 12, 0.01, 4),
      R('tunDepth', 'Length', 10, 150, 1, 70),
      R('tunRings', 'Rings', 8, 96, 1, 48),
      R('tunSpeed', 'Speed', 0, 60, 0.1, 14),
      R('tunBoost', 'Speed kick from sound', 0, 5, 0.01, 1.5),
      R('tunAmp', 'Ripple', 0, 3, 0.01, 0.8),
      R('tunTwist', 'Twist', -0.5, 0.5, 0.001, 0.06),
      R('tunSpin', 'Spin', -2, 2, 0.01, 0.15, { signed: true }),
      S('tunStyle', 'Draw as', [['lines', 'Lines'], ['dots', 'Dots']], 'lines'),
      S('tunDrive', 'Reacts to', DRIVES, 'bass'),
      C('tunColA', 'Colour near', '#ff2bd6'),
      C('tunColB', 'Colour far', '#00e5ff'),
      R('tunGlow', 'Glow', 0, 5, 0.01, 1.5),
    ],
  },
  {
    id: 'particles', short: 'Particles', move: 'part', size: 'partSpread', title: 'Particles',
    hint: 'A cloud of points that bursts outward on beats.',
    params: [
      T('partOn', 'Show', true),
      R('partMX', 'Move ↔', -15, 15, 0.01, 0),
      R('partMY', 'Move ↕', -15, 15, 0.01, 0),
      R('partFLo', 'Hears from (Hz)', 20, 16000, 1, 20, { log: true }),
      R('partFHi', 'Hears up to (Hz)', 20, 16000, 1, 16000, { log: true }),
      S('partSrc', 'Listens to', [['mix', 'Full mix']], 'mix', { global: true, stem: true }),
      S('partGrid', 'Beat on (tempo lock)', GRID, 'master'),
      R('partBeatSens', 'Beat sensitivity', 0, 1, 0.01, 0.5),
      R('partCount', 'Count', 1000, 40000, 1000, 9000),
      S('partShape', 'Shape', [['shell', 'Shell'], ['sphere', 'Ball'], ['galaxy', 'Galaxy'], ['cube', 'Cube'], ['ring', 'Ring']], 'shell'),
      R('partSpread', 'Spread', 1, 40, 0.1, 9),
      R('partSize', 'Size', 0.2, 12, 0.1, 2),
      R('partExplode', 'Burst on beat', 0, 3, 0.01, 0.5),
      R('partSwirl', 'Swirl', -3, 3, 0.01, 0.15, { signed: true }),
      S('partDrive', 'Reacts to', DRIVES, 'air'),
      C('partColA', 'Colour A', '#ffffff'),
      C('partColB', 'Colour B', '#7a5cff'),
      R('partGlow', 'Glow', 0, 5, 0.01, 1.2),
    ],
  },
  {
    id: 'terrain', short: 'Terrain', move: 'ter', size: 'terWidth', title: 'Terrain',
    hint: 'The spectrum over time, scrolling away like a landscape.',
    params: [
      T('terOn', 'Show', false),
      R('terMX', 'Move ↔', -15, 15, 0.01, 0),
      R('terMY', 'Move ↕', -15, 15, 0.01, 0),
      R('terFLo', 'Hears from (Hz)', 20, 16000, 1, 20, { log: true }),
      R('terFHi', 'Hears up to (Hz)', 20, 16000, 1, 16000, { log: true }),
      S('terSrc', 'Listens to', [['mix', 'Full mix']], 'mix', { global: true, stem: true }),
      S('terGrid', 'Beat on (tempo lock)', GRID, 'master'),
      R('terBeatSens', 'Beat sensitivity', 0, 1, 0.01, 0.5),
      R('terHeight', 'Height', 0, 8, 0.01, 2.5),
      R('terWidth', 'Width', 4, 80, 0.1, 24),
      R('terDepth', 'Depth', 4, 120, 0.1, 40),
      R('terRows', 'Rows', 16, 96, 1, 56),
      R('terRate', 'Scroll speed', 2, 60, 0.5, 20),
      R('terY', 'Floor height', -12, 6, 0.01, -2.5),
      R('terSpin', 'Spin', -2, 2, 0.01, 0, { signed: true }),
      T('terFollow', 'Stay facing the camera', true),
      S('terStyle', 'Draw as', [['lines', 'Lines'], ['grid', 'Grid'], ['dots', 'Dots']], 'lines'),
      C('terColA', 'Low colour', '#2b1cff'),
      C('terColB', 'Peak colour', '#ff2bd6'),
      R('terGlow', 'Glow', 0, 5, 0.01, 1.4),
    ],
  },
  {
    id: 'scope', short: 'Wave', move: 'scope', size: 'scopeRadius', title: 'Waveform',
    hint: 'The raw sound wave drawn as a ring or a line.',
    params: [
      T('scopeOn', 'Show', false),
      R('scopeMX', 'Move ↔', -15, 15, 0.01, 0),
      R('scopeMY', 'Move ↕', -15, 15, 0.01, 0),
      R('scopeFLo', 'Hears from (Hz)', 20, 16000, 1, 20, { log: true }),
      R('scopeFHi', 'Hears up to (Hz)', 20, 16000, 1, 16000, { log: true }),
      S('scopeSrc', 'Listens to', [['mix', 'Full mix']], 'mix', { global: true, stem: true }),
      S('scopeGrid', 'Beat on (tempo lock)', GRID, 'master'),
      R('scopeBeatSens', 'Beat sensitivity', 0, 1, 0.01, 0.5),
      S('scopeShape', 'Shape', [['ring', 'Ring'], ['line', 'Line']], 'ring'),
      R('scopeRadius', 'Radius / width', 0.5, 12, 0.01, 3.4),
      R('scopeAmp', 'Wave height', 0, 5, 0.01, 1.2),
      R('scopeSpin', 'Spin', -2, 2, 0.01, 0, { signed: true }),
      C('scopeCol', 'Colour', '#ffffff'),
      R('scopeGlow', 'Glow', 0, 5, 0.01, 1.5),
    ],
  },
  {
    id: 'image', short: 'Picture', move: 'img', size: 'imgSize', title: 'Picture',
    hint: 'Your artwork or profile picture, cut to a circle or square, pulsing with the beat.',
    params: [
      T('imgOn', 'Show', false),
      R('imgMX', 'Move ↔', -15, 15, 0.01, 0),
      R('imgMY', 'Move ↕', -15, 15, 0.01, 0),
      R('imgFLo', 'Hears from (Hz)', 20, 16000, 1, 20, { log: true }),
      R('imgFHi', 'Hears up to (Hz)', 20, 16000, 1, 16000, { log: true }),
      S('imgSrc', 'Listens to', [['mix', 'Full mix']], 'mix', { global: true, stem: true }),
      S('imgGrid', 'Beat on (tempo lock)', GRID, 'master'),
      R('imgBeatSens', 'Beat sensitivity', 0, 1, 0.01, 0.5),
      { id: 'imgData', label: 'Picture', type: 'image', def: 'assets/chillistick.jpg', global: true },
      S('imgStyle', 'Style', [['flat', 'Flat badge'], ['relief', '3D copy (solid, bends with the music)'], ['particles', '3D copy made of pixels (can burst apart)']], 'flat'),
      S('imgPlace', 'Where', [['center', 'Centre (crisp, in front)'], ['scene', 'Inside the 3D scene (glows)'], ['top', 'Top'], ['bottom', 'Bottom'], ['corner', 'Corner badge']], 'center'),
      S('imgShape', 'Cut', [['circle', 'Circle'], ['square', 'Rounded square'], ['full', 'Original shape']], 'circle'),
      R('imgSize', 'Size', 0.1, 2, 0.01, 0.55),
      R('imgPulse', 'Beat pulse', 0, 1, 0.01, 0.25),
      R('imgSpin', 'Spin', -2, 2, 0.01, 0, { signed: true }),
      R('imgRing', 'Glow ring', 0, 3, 0.01, 1),
      C('imgRingCol', 'Ring colour', '#ff2bd6'),
      R('imgOpacity', 'Opacity (flat and 3D)', 0, 1, 0.01, 1),
      R('imgZ', 'Back ↔ front', -12, 8, 0.01, 0),
      T('imgInRing', 'Other objects can pass in front', true),
      S('objFace', '3D: facing', [['camera', 'Always faces you'], ['world', 'Stays in the scene (camera moves round it)']], 'camera'),
      R('objDetail', '3D: detail', 40, 400, 1, 220),
      S('objKey', '3D: drop background', [['none', 'Keep everything (exact copy)'], ['black', 'Drop black'], ['white', 'Drop white']], 'none'),
      R('objDepth', '3D: depth from brightness', -3, 3, 0.01, 0),
      R('objWave', '3D: spectrum wave', 0, 4, 0.01, 0.8),
      S('objWaveDir', '3D: wave runs', [['x', 'Left to right (lows → highs)'], ['y', 'Bottom to top'], ['radial', 'From the centre out']], 'x'),
      R('objBurst', '3D: burst on beat', 0, 4, 0.01, 0.5),
      R('objScatter', '3D: scatter', 0, 3, 0.01, 0),
      R('objTwist', '3D: twist', -3, 3, 0.01, 0),
      R('objTilt', '3D: tilt', -90, 90, 1, 0),
      R('objPoint', '3D: pixel size (1 = no gaps)', 0.2, 3, 0.01, 1),
      S('objDrive', '3D: reacts to', DRIVES, 'bass'),
      R('objGlow', '3D: brightness', 0.2, 3, 0.01, 1),
    ],
  },
  {
    id: 'map', short: 'Terrain', move: 'map', size: 'mapSize', title: 'Terrain (game map)', cat: 'side', cats: ['side', 'piano'], screen: true,
    hint: 'The song builds a 2D level: the live waveform on the right turns solid at the line and scrolls off to the left. Beats become spikes.',
    params: [
      T('mapOn', 'Show', true),
      R('mapMX', 'Move ↔', -2, 2, 0.01, 0),
      R('mapMY', 'Move ↕', -2, 2, 0.01, 0),
      R('mapFLo', 'Hears from (Hz)', 20, 16000, 1, 20, { log: true }),
      R('mapFHi', 'Hears up to (Hz)', 20, 16000, 1, 16000, { log: true }),
      S('mapSrc', 'Listens to', [['mix', 'Full mix']], 'mix', { global: true, stem: true }),
      S('mapGrid', 'Beat on (tempo lock)', GRID, 'master'),
      R('mapBeatSens', 'Beat sensitivity', 0, 1, 0.01, 0.5),
      R('mapSize', 'Size', 0.3, 2.5, 0.01, 1),
      R('mapSpeed', 'Scroll speed', 40, 900, 1, 260),
      R('mapHeight', 'Hill height', 0, 1, 0.01, 0.45),
      R('mapSmooth', 'Smooth hills', 0, 0.98, 0.01, 0.75),
      R('mapSpikes', 'Spikes (how many beats make one)', 0, 1, 0.01, 0.6),
      R('mapSpikeH', 'Spike height', 0.1, 2, 0.01, 0.8),
      R('mapNow', 'Where the sound turns solid', 0.3, 0.95, 0.01, 0.66),
      T('mapSplit', 'Show the dotted split line', true),
      S('mapStyle', 'Ground style', [['solid', 'Solid'], ['blocks', 'Pixel blocks'], ['line', 'Outline only']], 'solid'),
      R('mapBlock', 'Block size', 4, 40, 1, 14),
      R('mapWaveAmp', 'Live wave size', 0, 2, 0.01, 1),
      C('mapColA', 'Ground colour', '#1b0f3d'),
      C('mapColB', 'Edge colour', '#00e5ff'),
      C('mapWaveCol', 'Live wave colour', '#ff2bd6'),
      C('mapSpikeCol', 'Spike colour', '#ff3b4e'),
      R('mapGlow', 'Glow', 0, 3, 0.01, 1),
    ],
  },
  {
    id: 'player', short: 'Player', move: 'pl', size: 'plSize', title: 'Player', cat: 'side', screen: true,
    hint: 'Runs over the map and jumps the spikes. Skill 1 = never dies. Lower skill = more misses: it lights up, falls off the screen and comes back.',
    params: [
      T('plOn', 'Show', true),
      R('plMX', 'Move ↔', -2, 2, 0.01, 0),
      R('plMY', 'Move ↕', -2, 2, 0.01, 0),
      R('plFLo', 'Hears from (Hz)', 20, 16000, 1, 20, { log: true }),
      R('plFHi', 'Hears up to (Hz)', 20, 16000, 1, 16000, { log: true }),
      S('plSrc', 'Listens to', [['mix', 'Full mix']], 'mix', { global: true, stem: true }),
      S('plGrid', 'Beat on (tempo lock)', GRID, 'master'),
      R('plBeatSens', 'Beat sensitivity', 0, 1, 0.01, 0.5),
      R('plSize', 'Size', 0.3, 3, 0.01, 1),
      R('plSkill', 'Skill (1 = never dies)', 0, 1, 0.01, 0.8),
      R('plJump', 'Jump height', 0.5, 2.5, 0.01, 1),
      R('plRespawn', 'Comes back after (s)', 0.3, 4, 0.1, 1.2),
      S('plStyle', 'Looks like', [['block', 'Block with eyes'], ['ball', 'Ball'], ['picture', 'Your picture']], 'block'),
      R('plBounce', 'Beat squash', 0, 1, 0.01, 0.4),
      T('plTrail', 'Trail', true),
      T('plDeaths', 'Show death count', false),
      C('plCol', 'Colour', '#ffd34d'),
      C('plCol2', 'Eyes / trail', '#ffffff'),
      R('plGlow', 'Glow', 0, 3, 0.01, 1),
    ],
  },
  {
    id: 'roll', short: 'Piano roll', move: 'roll', size: 'rollSize', title: 'Piano roll', cat: 'piano', screen: true,
    hint: 'Shows the notes of a MIDI file as a scrolling piano roll. Notes light up as they cross the line. ⧉ Duplicate for another lane (one per MIDI file).',
    params: [
      T('rollOn', 'Show', true),
      R('rollMX', 'Move ↔', -2, 2, 0.01, 0),
      R('rollMY', 'Move ↕', -2, 2, 0.01, 0),
      S('rollMidi', 'Plays MIDI', [['', 'No MIDI yet']], '', { global: true, midi: true }),
      R('rollSize', 'Lane height', 0.2, 3, 0.01, 1),
      T('rollFit', 'Fit to the notes this part uses', true),
      R('rollLo', 'Lowest note (when not fitted)', 0, 127, 1, 36),
      R('rollHi', 'Highest note (when not fitted)', 0, 127, 1, 84),
      S('rollStyle', 'Notes look like', [['bars', 'Bars'], ['round', 'Rounded'], ['dots', 'Dots'], ['line', 'Outlines']], 'round'),
      R('rollPop', 'Pop when played', 0, 1, 0.01, 0.6),
      R('rollPast', 'Played notes fade to', 0, 1, 0.01, 0.35),
      T('rollKeys', 'Piano keys on the left', false),
      T('rollGridOn', 'Beat lines', false),
      T('rollLabel', 'Show the part name', true),
      T('rollVel', 'Louder notes are brighter', true),
      C('rollColA', 'Note colour', '#3d9bff'),
      C('rollColB', 'Playing colour', '#ffffff'),
      R('rollGlow', 'Glow', 0, 3, 0.01, 1),
    ],
  },
  {
    id: 'title', short: 'Title', move: 'title', size: 'titleSize', overlay: true, title: 'Title text',
    hint: 'Song and artist name burned into the video.',
    params: [
      T('titleOn', 'Show', false),
      R('titleMX', 'Move ↔', -6, 6, 0.01, 0),
      R('titleMY', 'Move ↕', -6, 6, 0.01, 0),
      X('titleText', 'Song title', 'Buzz Town'),
      X('artistText', 'Artist', 'Phill'),
      S('titleFont', 'Font', [['sans', 'Clean'], ['wide', 'Wide'], ['serif', 'Serif'], ['mono', 'Mono']], 'wide', { global: true }),
      S('titlePos', 'Position', [['bottom', 'Bottom'], ['center', 'Centre'], ['top', 'Top']], 'bottom'),
      R('titleSize', 'Size', 0.2, 2.5, 0.01, 1),
      R('titlePulse', 'Beat pulse', 0, 1, 0.01, 0.2),
      R('titleOpacity', 'Opacity', 0, 1, 0.01, 1),
      C('titleCol', 'Colour', '#ffffff'),
    ],
  },
  {
    id: 'master', short: 'All objects', title: 'All objects (master)',
    hint: 'Sits on top of every object\'s own controls: moves, sizes, spins, glows and tints all of them together.',
    params: [
      R('allMX', 'Move all ↔', -15, 15, 0.01, 0),
      R('allMY', 'Move all ↕', -15, 15, 0.01, 0),
      R('allSize', 'Size of all ×', 0.2, 3, 0.01, 1),
      R('allSpin', 'Spin of all ×', 0, 4, 0.01, 1),
      T('allStill', 'Stop all spinning (camera too)', false),
      R('allGlow', 'Glow of all ×', 0, 3, 0.01, 1),
      C('allTint', 'Tint colour for all', '#ffffff'),
      R('allTintAmt', 'Tint amount', 0, 1, 0.01, 0),
    ],
  },
  {
    id: 'camera', short: 'Camera', title: 'Camera',
    hint: 'Where you watch from, and how hard the camera reacts.',
    params: [
      R('camDist', 'Distance', 2, 50, 0.01, 9),
      R('camHeight', 'Height', -20, 20, 0.01, 3.2),
      R('camOrbit', 'Orbit speed', -2, 2, 0.01, 0.12, { signed: true }),
      R('camOrbitReact', 'Orbit kick from sound', 0, 5, 0.01, 0.6),
      R('camFov', 'Lens (field of view)', 15, 120, 1, 55),
      R('camPunch', 'Zoom punch on beat', 0, 0.6, 0.01, 0.12),
      R('camShake', 'Shake on beat', 0, 1, 0.01, 0.1),
      R('camRoll', 'Roll', -180, 180, 1, 0),
    ],
  },
  {
    id: 'fx', short: 'FX', title: 'Colour & FX',
    hint: 'Glow, trails, colour shifting and flashes for the whole picture.',
    params: [
      C('bgCol', 'Background', '#05030a'),
      R('fog', 'Fog', 0, 0.12, 0.001, 0.02),
      R('hue', 'Hue shift', -180, 180, 1, 0),
      R('hueDrift', 'Hue drift (°/s)', -90, 90, 0.5, 0),
      R('hueBeat', 'Hue jump on beat', 0, 120, 1, 0),
      R('sat', 'Saturation', 0, 2, 0.01, 1.1),
      R('exposure', 'Brightness', 0.2, 3, 0.01, 1),
      R('bloom', 'Bloom', 0, 3, 0.01, 0.8),
      R('bloomReact', 'Bloom pump on beat', 0, 3, 0.01, 0.4),
      R('bloomRadius', 'Bloom size', 0, 1, 0.01, 0.5),
      R('bloomThresh', 'Bloom threshold', 0, 1, 0.01, 0.3),
      R('trails', 'Trails', 0, 0.97, 0.01, 0),
      R('rgb', 'Colour split', 0, 0.02, 0.0001, 0.0008),
      R('rgbBeat', 'Colour split on beat', 0, 0.03, 0.0001, 0.003),
      R('vignette', 'Vignette', 0, 1, 0.01, 0.55),
      R('beatFlash', 'Flash on beat', 0, 1, 0.01, 0),
      T('invert', 'Invert', false),
    ],
  },
  {
    id: 'pads', title: 'Pads', hidden: true,
    params: [
      T('flashPad', 'Flash', false, { momentary: true, global: true, pad: true }),
      T('strobePad', 'Strobe', false, { momentary: true, global: true, pad: true }),
    ],
  },
];

export const PARAMS = {};
for (const g of GROUPS) for (const p of g.params) { p.group = g.id; PARAMS[p.id] = p; }

export function defaults() {
  const o = {};
  for (const id in PARAMS) o[id] = PARAMS[id].def;
  return o;
}

export const isLookParam = (id) => PARAMS[id] && !PARAMS[id].global;

// ---- copies (Duplicate): a second Core, a third Bars... each with its own full set of params ----
// a copy's ids put its number after the group's prefix: coreSize -> core2Size, objWave -> obj2Wave
export const TYPE_PRE = { core: ['core'], bars: ['bars'], tunnel: ['tun'], particles: ['part'], terrain: ['ter'], scope: ['scope'], image: ['img', 'obj'], roll: ['roll'] };
export const COPYABLE = Object.keys(TYPE_PRE);
const SHARED = new Set(['imgData']); // every Picture copy shows the same picture
const FLAT_ONLY = new Set(['imgPlace', 'imgShape', 'imgRing', 'imgRingCol']); // the flat badge can't be copied
export function cloneId(id, type, n) {
  if (SHARED.has(id)) return id;
  for (const pre of TYPE_PRE[type] || []) if (id.startsWith(pre) && /[A-Z]/.test(id[pre.length] || '')) return pre + n + id.slice(pre.length);
  return null;
}
export const COPIES = {}; // group id -> { type, n, map: [[originalId, copyId]] }
export function addCopy(type, n) {
  const gid = type + n;
  if (COPIES[gid]) return GROUPS.find((g) => g.id === gid);
  const src = GROUPS.find((g) => g.id === type);
  if (!src || !TYPE_PRE[type]) return null;
  const map = [];
  const params = [];
  for (const p of src.params) {
    if (FLAT_ONLY.has(p.id) || SHARED.has(p.id)) continue;
    const id = cloneId(p.id, type, n);
    if (!id) continue;
    const q = { ...p, id, group: gid };
    if (p.options) q.options = p.options.slice();
    if (id.endsWith('On')) q.def = false;
    if (p.id === 'imgStyle') { q.options = p.options.filter((o) => o[0] !== 'flat'); q.def = 'relief'; }
    params.push(q); map.push([p.id, id]);
    PARAMS[id] = q;
  }
  const g = {
    id: gid, short: `${src.short} ${n}`, title: `${src.title} ${n}`, move: TYPE_PRE[type][0] + n, size: cloneId(src.size, type, n),
    hint: `A copy of ${src.short} with its own settings.`, type, n, copyOf: type, params,
    screen: src.screen, cat: src.cat, cats: src.cats,
  };
  // sits after the last object of the same kind
  let at = GROUPS.findIndex((x) => x.id === type);
  while (GROUPS[at + 1] && GROUPS[at + 1].copyOf === type) at++;
  GROUPS.splice(at + 1, 0, g);
  COPIES[gid] = { type, n, map };
  return g;
}
export function removeCopy(gid) {
  const c = COPIES[gid];
  if (!c) return;
  for (const [, id] of c.map) if (PARAMS[id] && PARAMS[id].group === gid) delete PARAMS[id];
  const i = GROUPS.findIndex((g) => g.id === gid);
  if (i >= 0) GROUPS.splice(i, 1);
  delete COPIES[gid];
}
export const copyList = () => Object.keys(COPIES).map((gid) => ({ type: COPIES[gid].type, n: COPIES[gid].n }));
// the params a copy's layer sees: its own values under the original names
export function copyView(p, gid) {
  const q = { ...p };
  for (const [o, c] of COPIES[gid].map) q[o] = p[c];
  if (COPIES[gid].type === 'image' && q.imgStyle === 'flat') q.imgStyle = 'relief';
  return q;
}

// ---- value helpers ----
function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
}
// the "All objects" master controls, applied on top of every object's own values
const M_SPIN = ['coreSpin', 'barsSpin', 'tunSpin', 'partSwirl', 'scopeSpin', 'imgSpin', 'terSpin'];
const M_GLOW = ['coreGlow', 'barsGlow', 'tunGlow', 'partGlow', 'terGlow', 'scopeGlow', 'objGlow', 'mapGlow', 'plGlow', 'rollGlow'];
const M_COL = ['coreColA', 'coreColB', 'barsColA', 'barsColB', 'tunColA', 'tunColB', 'partColA', 'partColB', 'terColA', 'terColB', 'scopeCol', 'titleCol', 'imgRingCol', 'mapColB', 'mapWaveCol', 'plCol', 'rollColA'];
const M_MOVE = ['core', 'bars', 'tun', 'part', 'ter', 'scope', 'img'];
export function applyMaster(p) {
  const mx = p.allMX || 0, my = p.allMY || 0, sz = p.allSize ?? 1, sp = p.allStill ? 0 : p.allSpin ?? 1, gl = p.allGlow ?? 1, ta = p.allTintAmt || 0;
  if (!mx && !my && sz === 1 && sp === 1 && gl === 1 && !ta) return p;
  const q = { ...p };
  if (p.allStill) q.camOrbit = 0;
  for (const pre of M_MOVE) { q[pre + 'MX'] = (p[pre + 'MX'] || 0) + mx; q[pre + 'MY'] = (p[pre + 'MY'] || 0) + my; }
  q.titleMX = (p.titleMX || 0) + mx * 0.4; q.titleMY = (p.titleMY || 0) + my * 0.4;
  q.titleSize = p.titleSize * sz;
  for (const id of M_SPIN) q[id] = p[id] * sp;
  for (const id of M_GLOW) q[id] = p[id] * gl;
  if (ta) for (const id of M_COL) q[id] = blendValue(id, p[id], p.allTint, ta);
  return q;
}

export function blendValue(id, a, b, k) {
  const p = PARAMS[id];
  if (!p || k <= 0) return a;
  if (k >= 1) return b;
  if (p.type === 'range') return a + (b - a) * k;
  if (p.type === 'color') {
    const A = hexToRgb(a), B = hexToRgb(b);
    return rgbToHex(A.map((v, i) => v + (B[i] - v) * k));
  }
  return k < 0.5 ? a : b;
}

// ---- built-in looks ----
const P = (name, vibe, o) => ({ name, vibe, params: o });
export const PRESETS = [
  P('★ Low · Mid · High', 'Three objects, three bands: core = lows (kick, sub, bass), bars ring = mids (snare, vocals, synths), sparkles = highs (hats, air)', {
    smooth: 0.45, gain: 2, tilt: 3, beatSens: 0.5,
    coreOn: true, coreShape: 'sphere', coreMode: 'solid', coreSize: 0.95, coreSpikes: 0.9, coreSpec: 0.25, coreNoise: 1.4, coreFlow: 0.6,
    coreFLo: 30, coreFHi: 180, coreBeatSens: 0.6, coreBeat: 0.4, coreColA: '#2a0006', coreColB: '#ff3b30', coreGlow: 0.9, coreSpin: 0.1,
    barsOn: true, barsMorph: 1, barsCount: 144, barsRadius: 2.4, barsHeight: 1.0, barsWidth: 0.5, barsOut: 0, barsTilt: 14, barsY: 0, barsSpin: 0.06,
    barsFLo: 250, barsFHi: 4000, barsBeatSens: 0.5, barsColA: '#0a6b3a', barsColB: '#3dff9a', barsGlow: 0.6, barsStyle: 'box', barsMirror: false,
    partOn: true, partShape: 'shell', partSpread: 4.2, partCount: 9000, partSize: 2.2, partExplode: 1.2, partSwirl: 0.12, partDrive: 'all',
    partFLo: 5000, partFHi: 16000, partBeatSens: 0.45, partColA: '#4f8cff', partColB: '#d8ecff', partGlow: 1.8,
    tunOn: false, terOn: false, scopeOn: false, imgOn: false,
    bgCol: '#020205', bloom: 0.55, bloomThresh: 0.45, bloomReact: 0.4, trails: 0.25, vignette: 0.45, hueDrift: 0, hueBeat: 0, rgb: 0, rgbBeat: 0,
    camDist: 8.5, camHeight: 1.4, camOrbit: 0.03, camOrbitReact: 0, camPunch: 0.05, camShake: 0, beatFlash: 0,
  }),
  P('★ Bass Heart', 'Core beats only on the kick and sub; the ring sparkles on the hats', {
    coreShape: 'sphere', coreMode: 'solid', coreSize: 1.15, coreSpikes: 1.1, coreSpec: 0.35, coreNoise: 1.6, coreFLo: 30, coreFHi: 160, coreBeatSens: 0.6,
    coreColA: '#3a0010', coreColB: '#ff2b6a', coreGlow: 1.2, coreSpin: 0.15, coreBeat: 0.5,
    barsOn: true, barsMorph: 1, barsCount: 128, barsRadius: 2.6, barsHeight: 1.1, barsWidth: 0.5, barsFLo: 3000, barsFHi: 16000, barsColA: '#b0124a', barsColB: '#ff6fa6', barsGlow: 0.7, barsSpin: 0.08, barsTilt: 18,
    partOn: true, partShape: 'shell', partSpread: 22, partCount: 12000, partSize: 1.1, partFLo: 6000, partFHi: 16000, partColA: '#ff7ab0', partColB: '#ffffff', partGlow: 0.7,
    bgCol: '#060004', bloom: 0.6, bloomThresh: 0.45, vignette: 0.45, camOrbit: 0.04, camPunch: 0.12, camShake: 0.05, trails: 0.35, hueDrift: 0,
  }),
  P('★ Cat in the Ring', 'Your picture sits inside a ring of bars that crosses in front of it', {
    imgOn: true, imgStyle: 'relief', objKey: 'black', imgSize: 0.42, imgSpin: 0, imgInRing: true, imgZ: 0, objWave: 0.5, objBurst: 0.35, imgFLo: 40, imgFHi: 200,
    coreOn: false, barsOn: true, barsMorph: 1, barsCount: 160, barsRadius: 2.5, barsHeight: 0.9, barsWidth: 0.45, barsTilt: 16, barsY: 0, barsSpin: 0.12,
    barsFLo: 60, barsFHi: 4000, barsColA: '#00e5ff', barsColB: '#ff2bd6', barsGlow: 1,
    partOn: true, partShape: 'sphere', partSpread: 26, partCount: 9000, partSize: 0.9, partFLo: 5000, partFHi: 16000, partColA: '#7df9ff', partColB: '#ffffff', partGlow: 0.5,
    bgCol: '#000000', bloom: 0.6, bloomThresh: 0.5, sat: 1, vignette: 0.2, rgb: 0, rgbBeat: 0, camDist: 7.5, camHeight: 1.6, camOrbit: 0, camOrbitReact: 0, camShake: 0, hueDrift: 0,
  }),
  P('★ Aurora Valley', 'Rolling neon hills under a gold waveform halo', {
    coreOn: false, barsOn: false, terOn: true, terStyle: 'grid', terFLo: 30, terFHi: 500, terColA: '#00ffc8', terColB: '#7b2bff', terHeight: 2.2, terSpin: 0, terFollow: true,
    scopeOn: true, scopeShape: 'ring', scopeRadius: 2.4, scopeAmp: 1.2, scopeFLo: 300, scopeFHi: 5000, scopeCol: '#ffcc55', scopeGlow: 1.2, scopeMY: 1.4,
    partOn: true, partShape: 'galaxy', partSpread: 40, partCount: 16000, partSize: 1, partFLo: 4000, partFHi: 16000, partColA: '#bff8ff', partColB: '#b48cff', partGlow: 0.6, partMY: 6,
    bgCol: '#030014', fog: 0.03, camDist: 9, camHeight: 1.4, camOrbit: 0, bloom: 0.9, bloomThresh: 0.25, vignette: 0.5, trails: 0.3,
  }),
  P('★ Liquid Chrome', 'A glossy knot that flows with the mids, trailing light', {
    coreShape: 'knot', coreMode: 'solid', coreSize: 1.0, coreSpikes: 0.7, coreSpec: 0.8, coreNoise: 2.4, coreFLo: 200, coreFHi: 3000, coreColA: '#0a1a3a', coreColB: '#4fc3ff', coreGlow: 0.7, coreSpin: 0.25,
    barsOn: true, barsMorph: 2, barsCount: 180, barsRadius: 2.8, barsHeight: 0.8, barsStyle: 'sphere', barsFLo: 1500, barsFHi: 12000, barsColA: '#3b5bff', barsColB: '#b8e8ff', barsGlow: 0.6, barsSpin: 0.1,
    partOn: false, bgCol: '#02030a', bloom: 0.55, bloomThresh: 0.5, trails: 0.5, hueDrift: 4, camOrbit: 0.08, camHeight: 0.8, vignette: 0.4,
  }),
  P('★ Neon Highway', 'Synthwave drive: hills race at you under a sun of bars that pumps on the kick', {
    coreOn: false, terOn: true, terStyle: 'lines', terFLo: 40, terFHi: 250, terColA: '#ff2bd6', terColB: '#00e5ff', terHeight: 1.6, terRate: 30, terSpin: 0,
    barsOn: true, barsMorph: 1, barsCount: 120, barsRadius: 2.0, barsHeight: 0.9, barsWidth: 0.5, barsTilt: 90, barsMirror: true, barsY: 0, barsMY: 1.8, barsFLo: 40, barsFHi: 200, barsBeatSens: 0.6, barsColA: '#ff2bd6', barsColB: '#ffd34d',
    partOn: true, partShape: 'shell', partSpread: 34, partCount: 8000, partSize: 0.8, partColA: '#ffffff', partColB: '#ff9bf0', partGlow: 0.5,
    bgCol: '#0b0220', fog: 0.035, camDist: 9, camHeight: 1.1, camOrbit: 0, bloom: 0.7, bloomThresh: 0.4, rgb: 0.001, rgbBeat: 0.003, vignette: 0.55,
  }),
  P('★ Golden Hour', 'Warm, slow and soft: drifting dust around a glowing seed', {
    coreShape: 'sphere', coreMode: 'points', coreSize: 1.0, corePoint: 1.2, coreSpikes: 0.8, coreFLo: 60, coreFHi: 400, coreColA: '#a8501a', coreColB: '#ffcf80', coreGlow: 0.5, coreSpin: 0.08,
    barsOn: false, partOn: true, partShape: 'galaxy', partCount: 26000, partSpread: 14, partSwirl: 0.2, partSize: 1.5, partFLo: 2000, partFHi: 16000, partColA: '#ffd9a8', partColB: '#ff7a2b', partGlow: 1.1,
    smooth: 0.85, bgCol: '#080300', bloom: 0.55, bloomThresh: 0.45, camDist: 12, camHeight: 4, camOrbit: 0.03, camShake: 0, camPunch: 0.02, vignette: 0.5, trails: 0.5, hueDrift: 0,
  }),
  P('Neon Core', 'All-round starting point', {}),
  P('Sub Pressure', 'Heavy bass, only the low end moves things', {
    focusLo: 20, focusHi: 250, gain: 4, coreShape: 'cube', coreMode: 'wire', coreSpikes: 1.4, coreDrive: 'sub',
    coreColA: '#2a0000', coreColB: '#ff3b1f', barsMorph: 1, barsOut: 1, barsColA: '#ff3b1f', barsColB: '#ffd21f',
    barsCount: 64, partOn: false, camPunch: 0.3, camShake: 0.35, bgCol: '#070000', bloom: 0.9, bloomReact: 0.9, beatFlash: 0.12, partGlow: 0.8,
  }),
  P('Warp Tunnel', 'Fast, driving, forward motion', {
    tunOn: true, tunSides: 6, tunSpeed: 22, coreSize: 0.7, coreMode: 'wire', partOn: false, barsOn: false,
    camDist: 6, camOrbit: 0, camHeight: 0, trails: 0.6, bloom: 1.0, hueDrift: 8, camFov: 75,
  }),
  P('Galaxy Drift', 'Slow, spacey, ambient', {
    partOn: true, partShape: 'galaxy', partCount: 30000, partSpread: 16, partSwirl: 0.35, partSize: 1.6,
    partColA: '#ffd9a8', partColB: '#4b6bff', coreMode: 'points', coreSize: 0.9, coreColB: '#ffd9a8', barsOn: false,
    camHeight: 7, camDist: 16, camOrbit: 0.05, smooth: 0.85, bloom: 0.8, partGlow: 0.9, camPunch: 0.03, camShake: 0,
  }),
  P('Terrain Run', 'Synthwave road trip', {
    terOn: true, terStyle: 'lines', coreOn: false, barsOn: false, partOn: true, partShape: 'shell', partSpread: 30,
    partSize: 1, scopeOn: true, scopeShape: 'ring', scopeRadius: 2.2, scopeCol: '#ffb000', camDist: 9, camHeight: 1.2,
    camOrbit: 0, bgCol: '#0b0220', terColA: '#3a1cff', terColB: '#ff2bd6', fog: 0.035,
  }),
  P('Crystal Shards', 'Sharp, glitchy, bright', {
    coreShape: 'crystal', coreSpikes: 2.2, coreSpec: 1, coreNoise: 3, coreColA: '#00141a', coreColB: '#7df9ff',
    barsStyle: 'sphere', barsMorph: 2.2, barsColA: '#7df9ff', barsColB: '#ffffff', rgb: 0.003, rgbBeat: 0.012,
    bloom: 1.1, hueBeat: 25, beatFlash: 0.08, coreGlow: 0.6, coreSize: 1.1,
  }),
  P('Chillistick Cat', 'Your cat art as a 3D object made of its pixels', {
    imgOn: true, imgStyle: 'relief', imgSize: 0.85, imgSpin: 0, objKey: 'none', objDepth: 0, objWave: 0.8,
    objBurst: 0.5, objPoint: 1, coreOn: false, sat: 1, vignette: 0, rgb: 0, rgbBeat: 0, hue: 0, barsOn: true, barsMorph: 1, barsRadius: 4.2, barsHeight: 1.6, barsY: -2.6,
    barsColA: '#1f4bff', barsColB: '#ff2020', partOn: true, partColA: '#ffffff', partColB: '#ffe14d', bgCol: '#000000', camOrbitReact: 0,
    camDist: 8, camHeight: 0, camOrbit: 0, bloom: 0.6, bloomThresh: 0.45, camShake: 0.05,
  }),
  P('Hat Sparkle', 'Only the top end: hats, air, shimmer', {
    focusLo: 4000, focusHi: 16000, beatSrc: 'hats', partCount: 20000, partSize: 1.4, partExplode: 1.2, partDrive: 'air',
    coreMode: 'points', coreDrive: 'air', barsOn: true, barsMorph: 0, barsHeight: 3, barsMirror: true, barsOut: 0, barsY: -2.5,
    bgCol: '#02040a', partColB: '#9ff0ff', partGlow: 0.8, bloom: 0.8,
  }),
];
