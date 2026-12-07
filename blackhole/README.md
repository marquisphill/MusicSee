# Black Hole Dots

An offshoot of the Born in Town album game, in the same neon look. It lives only in this folder and doesn't touch the album game.

Play: `blackhole/index.html` · Chop a song: `blackhole/chop.html`

## How it plays

- Full screen is the universe. One dot bounces off the walls. The black hole starts in the middle.
- Hold the small circle beside the black hole and drag. It swings like an arm: 45° below-right when the hole is near the top, straight out to the right at mid height, 45° above-right near the bottom, and it folds further near the right-hand corners so the hole reaches the edge. The small R/L button by the mute button mirrors it for left-handed play. Your finger never covers the hole, and the hole stays wherever you lift your finger. Dots that get close are pulled in and swallowed.
- Every wave has a colour to catch: white ●, yellow ▲, blue ■ or orange ✚. The colours are picked to stay apart for colour-blind players, and each one also has its own shape, so the shape alone tells you what to catch (level 3 draws them as hollow outlines). The target is shown on the hole's rim, the grip and the top bar. Only that colour feels the hole's pull and counts. The other colours are decoys: swallow one and you lose 2 seconds and the hole spits out two more decoys.
- Swallow every dot of the target colour and the next wave appears: 1, 2, 4, 6, 8… (plus the same number of decoys). Leftover decoys fade away between waves.
- Between waves, two choices fade in (Yes / No, Go / Stay, Lie / Truth, Play / Work). The right answer puts a neon visual element on screen (a segmented ring, a ribbon, a crystal cluster or an orbit). Wrong answer or no answer: nothing happens.
- After the last wave, the music moves into the storm at the next loop boundary (the song's drop). On its first beat, a storm of 600+ dots explodes into existence (all in decoy colours), every earned visual element explodes into extra dots, and the camera eases out a little so the universe is bigger.
- The storm's goal: a spotlight drifts around the universe. It has no outline; you only see it because every dot it touches turns into the colour and shape to catch, and nearby dots gather into a travelling cluster. Only lit dots can be swallowed (no penalty after the drop), so keep the hole inside the cluster and follow it. Get the hole dead centre and the spotlight slows down while every lit dot streams into the hole fast.
- For the first 4 chops (16 bars) of every storm, new particles keep forming inside each spotlight as you eat them, so the cluster is always there. After that they stop forming and the storm dwindles (level setting `stormLoops`).
- The spotlight heads toward wherever most dots still are, with some random wandering. Clear every dot before the timer runs out to finish the level.
- First storm only (level setting `twin`): while your hole sits in the spotlight cluster (and has been there for at least 30% of the storm so far), new dots shoot far out of your thumb (the grip) on the arp notes and swing round into a wide ring around the spotlight. The more centred the hole, the more dots spew, so the ring gets denser. A few get sucked in here and there, but mostly the ring keeps getting denser. When the storm's music loops, the ring pours into the spotlight, so there are more dots to catch. (The second black hole is switched off for now: set `TWO_HOLES = true` in game.js to bring back the split into two spotlights with a second hole.)
- Level 2 starts the same way from the zoomed-out view: one smaller dot, then 2, 4, 6, 8, then storm 2 with 900 dots.
- Then the big shift: zoom out again, the old black hole is too small to see, the old dots are pixels in the background, and a new black hole with neon rainbow edges arrives. Level 3 repeats the pattern with neon crystals as the thing to catch.
- After level 3 the full song plays.

- Each new target flashes big in the middle of the screen for about a second, and the dots of that type glow extra bright for 2 seconds so you can find them straight away.

## Beat matching

`track.json` has a beat map: a hit strength (0-9) for every 16th note of the song in three bands (low, mid = arps and leads, high = hats), measured from the MP3. The dots move in bursts on those hits and swell with them. On every arp note, target dots near the hole (or every lit dot when the hole is dead centre in the spotlight) shoot into the hole, each taking a 16th note and a half to land. Songs without a beat map get a steady 8th-note pattern instead.

## The song

The game plays sections of one full track on a bar grid (default 175 BPM, 4-bar chops):

- a loop while you catch waves,
- the drop (one of two), which is when the dots explode,
- a loop while you clean up.

Open `chop.html`, load the track, check the grid (BPM, where bar 1 starts, optional click track), and pick the chops for every slot. The two biggest jumps in loudness are marked as likely drops. "Save and play" keeps the song and choices in your browser. "Download track.json" saves the setup so it can become the built-in one: put `track.json` and the MP3 it names in this folder.

With no song loaded, the game plays a placeholder beat on the same grid so everything still works.

## Testing shortcuts

- `index.html?level=2` or `?level=3` starts on that level.
- `?fast=1` cuts each level to 3 waves before the drop.
- Keys 1 / 2 (or left / right arrow) answer a decision.

## Files

- `shared.js`: palette, decision types, the default setup (all the numbers you can tune per level), song storage.
- `game.js`, `index.html`, `style.css`: the game.
- `chop.js`, `chop.html`, `chop.css`: the chopper.

## Built-in song: Buzz Town 2

`buzz-town-2.mp3` with `track.json`. 175 BPM, bar 1 at 0.034 s, 96 bars = 24 chops of 4 bars (chop 0 = bars 1-4).

| Slot | Chops | Bars | Why |
|---|---|---|---|
| Drop 1 | 6-7 | 25-32 | Heavy sub kicks in right after the dip in bar 24 |
| Drop 2 | 18-19 | 73-80 | Lands after the long breakdown and build (bars 57-72) |
| Level 1 waves | 0-1 | 1-8 | The quiet intro, for the empty screen with one dot |
| Level 1 clean up | 8-9 | 33-40 | Full section that follows drop 1 in the song |
| Level 2 waves | 16-17 | 65-72 | The build into drop 2, kick drops out at bars 71-72 |
| Level 2 clean up | 20-21 | 81-88 | Loudest part of the song |
| Level 3 waves | 14-15 | 57-64 | Breakdown, highs filtered out |
| Level 3 clean up | 22-23 | 89-96 | The outro section |

Level 3 reuses drop 2. The chopper opens this song and these picks when nothing else is saved in the browser.

## Pluck version (plucks.html)

A second version with no song. The song's bar grid still runs silently, so waves and storms keep the same timing, and particles move on a steady pulse instead of the track's beat map. Every dot plays a note when the hole swallows it. Each shape has its own 6-note scale, and every swallow steps to the next note of that shape's scale, cycling back to the start. All four scales stay inside C major, so they always fit together:

| Shape | Scale | Notes | File (= first note) |
|---|---|---|---|
| ● white circle | C major pentatonic | C D E G A C | sounds/circle-C5.wav |
| ▲ yellow triangle | A aeolian | A B C D E F | sounds/triangle-A4.wav |
| ■ blue square | G mixolydian | G A B C D E | sounds/square-G4.wav |
| ✚ orange plus | D dorian | D E F G A B | sounds/plus-D5.wav |

The files are placeholder plucks. Replace one with your own sound, recorded at the scale's first note, under the same name; the game pitches it up for the other notes. Scales live in `steps` (semitones) in `DOT_TYPES` in game.js. Each shape plucks at most every 35 ms, with 14 voices at once, so a storm sounds like a flurry, not a wall.

**Two spotlights, two shapes (only with `TWO_HOLES = true`):** once the second black hole is in play, the left spotlight (the second hole's) gets its own target shape, announced in the centre and shown on the HUD as "catch ▲ yellow + ■ blue". Each hole only eats its own shape, so two melodies play at once. The song version (index.html) keeps one shape for both spotlights.

**Ring chords:** while the thumb ring around the spotlight exists (12+ ring dots), `sounds/ring-chords.wav` loops: C - Am - F - G, one bar each, 4 bars at 175 BPM. It starts on the next bar of the silent grid, gets louder as the ring gets denser, and fades out when the ring pours into the spotlight. Replace the file with your own loop (any length; 4 bars at 175 BPM keeps it on the grid).

## Steering modes (both versions)

The small button beside the mute button switches how you steer:

- **◎ Leash** (default, Claude's pick): the hole hangs on a springy leash from your thumb. Touch near the hole (or its grip circle) and hold: the hole floats just above your thumb. Move and it swings out behind your movement, so sweeping curves scoop wide arcs, and when you let go it glides on a little. Tunables: `LEASH_K` (spring), `LEASH_DAMP`, `LEASH_REST` (how strongly it returns above the thumb), `LEASH_GLIDE`, `leashLen`.
- **✥ Trackpad:** put your thumb anywhere on the screen and the hole moves by how far you drag, 1.6× your thumb's movement (`PAD_GAIN`).

The older arm rules (rip-state swing, outward-pointing arm) are still in game.js behind `LEASH = false`.

The choice is remembered on the device.

## v3 toy: Arp Cannon (toy.html)

Not a game: a toy built on FL Studio's channel arpeggiator. The cannon rides an invisible rail along the bottom. Two zones: slide a thumb along the bottom strip and the cannon glides to sit under it; above it, aim works like a laptop trackpad: sliding a thumb sideways turns the barrel from where it is, with mouse-style acceleration, so a short quick flick swings it far and slow moves stay precise (Phill, Dec 6; `AIM_PAD`, `AIM_SLOW`, `AIM_FAST` in toy.js). It fires while held, in the toy. Zones follow where the thumb is now, so one thumb can slide along the bottom and then push up to aim; two thumbs work too; touches that start on a stack still move/edit it. On a computer: ← → move, ↑ ↓ aim, space fires. Balls bounce off the edges and fade after 6 s.

Chord stacks sit around the screen (4 to start: C maj ↑, A min ↓, F maj7 ↑↓, G sus4 ↑↓ doubled ends). Each ball that lands in a stack holds one note, lowest free note first, for the stack's Hold time (4 s default); once every note is held, more balls top up the note closest to letting go. One ball plays just the root, three play the triad, and so on. Each stack arpeggiates only the notes that are held right now:

- **Mode:** Up, Down, Up-Down, Up-Down with doubled ends, Random (FL's five)
- **Time:** 1/8, 1/16, 1/32 of a beat; all stacks share one clock (BPM slider, 175 default), so they stay in time
- **Range:** 1 to 3 octaves (the held notes repeat an octave up, then two)
- **Gate:** note length; **Hold:** how long a ball keeps its note

Tap a stack to edit it: root + chord type (maj, min, 7, maj7, m7, sus2, sus4, add9), or tap notes on the 2-octave keyboard to build your own (up to 6). Hold and drag a stack to move it. ＋ Stack adds the next diatonic chord of C major. The layout saves on the device. One pluck voice for now: `sounds/toy-pluck-C4.wav` (record your own at C4 and keep the name; it is pitched for every note).

**Presets (★ Presets):** curated layouts that replace the stacks on screen and set the tempo: Pop Loop (C G Am F, 120), Buzz Town Night (G#m E B F#, 175, the song's key), Dreamy Sevenths (Dm7 G7 Cmaj7 Am7, 92), Sus Shimmer (sus chords at 1/32, 140), Andalusian (Am G F E, 110), Add9 Sunrise (128), Call and Answer (two stacks, 150), Arp Storm (6-note random 1/32 stack + bass pulse, 175). "↩ My last layout" undoes the last preset. Presets live in `PRESETS` in toy.js.

**Sound per stack:** in a stack's editor, Sound picks Pluck (the sample file), Bell (FM), Marimba, Keys, Pad, Saw lead, Chiptune or Bass (an octave down), all small Web Audio synths. "＋ Your sample" loads an audio file of your own (record it at C4; it is pitched for every note); loaded samples are kept in the browser (IndexedDB) and show up as extra choices. Presets come with their own sound mix.

**Doors:** each stack is a box with a door (a gap in one wall). A ball that flies in through the door bounces around inside and holds the lowest free note for the stack's Hold time, then pops; if it bounces back out through the door, its note lets go. Balls that hit the outside walls just bounce off, silently. A full stack shows its door dashed (closed). Door side: Auto (the wall facing the bottom middle, where the cannon rides) or Left / Right / Top / Bottom, in the stack's editor. The ball holding the note that is playing flashes white.

### Game mode: Stack Fall (▶ Game)

One tap on ▶ Game switches the toy into a single level. Chord stacks become neon shapes (triangle, square, pentagon, hexagon, circle), each with one opening in its bottom edge and a number: that many balls have to get in. The shape fills up as balls land. A ball that gets in is trapped (the opening is a wall from the inside) and bounces around until the stack's number is reached. Every wall hit by a trapped ball plays one sound: the next note of the shape's chord in its mode's order (Up, Down, Up-Down...), so chaotic bounces make a chaotic melody. At most one hit sound per shape every 45 ms (`HIT_GAP`). Every ball in the game shares one sound, marimba by default: 🔊 in the game bar opens a picker (any built-in sound or your own sample), and the game pauses while it is open. The choice is remembered (localStorage `bhd.toy.gsound`). When a shape's number is reached it plays a flourish and disappears.

**Harmony:** all shapes follow one shared progression on the BPM clock, Cmaj7 → Am7 → Fmaj7 → G6, two bars per chord (shown as ♪ in the game bar). Every hit plays a tone of the current chord, so all shapes always agree. Each shape has a register: low (root and fifth, around C3), mid (all four tones, around C4) or high (an octave above), so they layer instead of crowding one octave. Change `GPROG` / `GROLES` in toy.js to try other progressions.

**Pitch fall zone:** a purple band at the bottom (dashed "PITCH FALL" line). Its top edge creeps up while you aren't clearing stacks (`ZONE_CREEP`, from 24% up to 62% of the screen) and drops back with every clear (`ZONE_CLEAR`). A shape inside the band bends every sound it makes downward, smoothly with depth, up to an octave at the very bottom (`FALL_ST`). A shape with no balls in it plays its chord as a sustained pad while in the band, bending down as it falls; the pad stops when a ball gets in.

**Full screen:** ⛶ in the toy bar and the game bar toggles browser full screen, and the title card has "⛶ Start full screen". The buttons hide where the browser can't do it (iPhone Safari only allows it for video; use Add to Home Screen there).

**Melt:** as soon as any shape is in the zone, every shape on screen starts to glow hotter and melt (sagging lower edges, wobbling outline, drips from the lower corners, stretched numbers). The amount (`G.melt`) comes from the same depths that bend the pitch, recomputed every frame: deeper and more shapes in the zone = more melt, and shapes inside the zone melt a bit extra. It eases back when the zone empties. Purely visual; the walls the balls bounce off don't move.

Shapes cascade down from the top without end. A shape you can clear that reaches the bottom of the screen ends the game (Phill, Dec 6: touching the cannon is fine). Bumpers, prisms, cluster pieces and the black hole just fall away. The purple shield stops the loss while it lasts. You only move (bottom strip) and aim (slide sideways above it, trackpad style): the cannon fires on its own, starting slow at 0.8 balls/s with a tight aim so every shot counts, and speeding up by 0.035/s for every ball landed (max 12). Every satisfied stack makes shapes fall 11% faster, and numbers grow (6-12 at first, up to 30). The game bar shows stacks satisfied, best (saved on the device) and fire rate. ✕ Toy goes back to the toy with your layout untouched. Tunables: `gFall`, `gFireRate`, `gMaxOnScreen`, `G_HOLD`, `G_DOOR` in toy.js.

**Laser sight:** a laser runs from the barrel all the way out and shows its bounces off the screen edges and stack/shape walls (up to 5 bounces, each a little fainter). If it goes in through a door or opening it stops there and a ring lights up in that stack's colour, so you know the shot will land. It ignores the ball's size and the falling motion in game mode, so treat it as a guide.

### Stack Fall update: score, boosts, sweet spots, sustain

- **Score:** +5 for every shape cleared, and -1 per second for every shape sitting in the pitch-fall zone. The score can go negative. Best score is kept on the device (localStorage `bhd.toy.best2`).
- **Early stacks** need only 3 to 5 balls. They grow after the first few clears (`gNeed`).
- **Escaping:** balls can fall back out of a shape's opening and land somewhere else. A ball that pops straight back into the same shape doesn't count twice, and a ball stuck inside fizzles out after 7 s.
- **Fire rate:** a steady 1.5 balls/s (`G_RATE`). Every 3rd clear gives a 10 s boost at 6/s, and clearing a sweet spot gives 10 s at 10/s. ⚡ in the game bar counts the boost down.
- **The black hole and its cluster (Phill, Dec 6):** there are no separate sweet-spot shape groups any more.
  - The purple rail zone shows first. Hold it for 4 s, or wait 6 s, and a black hole arrives at the top, in view, then falls at normal speed.
  - The black hole sits inside a ring of solid shapes (no openings, no count, silent walls) with only ONE way through: a gap on the top or upper sides, so the way in is a tricky bank off the ceiling, or off a side wall and then the ceiling. Targets for ceiling hits are drawn just under the score bar.
  - No helper targets (Phill removed them): you find the way in yourself. The layout is still checked to have a real way in. While the cannon sits in the zone it fires with no spread.
  - **Rainbow orb:** once the top of the screen is clear, a small neon rainbow ball appears beside where the cluster will land, and the black hole follows 2.5-5.5 s later, on the next chord change. Hit the orb with a cannon ball and every ball flies 1.9x faster (rainbow-tinted) until the black hole is cleared or lost (`ORB_SPEED`). Rainbow balls only get two bounces off walls or shapes; the third one ends them (bounces inside a shape don't count), and the laser shows just those two. Every cluster is checked to have a way in with at most two bounces.
  - **The black hole is the last chord:** while a black hole is up, the progression sits on its last chord (G6). Clearing it resolves straight back to the first chord (Cmaj7), and the melody lands on the home note (E, C, high C) with the long reverb.
  - **Black hole melody:** every ball sucked in plays the next note of a short phrase (`BH_PHRASE`) on a bell-like voice with a long reverb (3.4 s). It leans on tensions over the current chord (9ths, 11ths, 13ths, all in C major), so it stands out from the shapes' chord tones. Each new black hole starts the phrase from the top.
  - When the hole has all its balls, every shape below it clears (+5 each) along with the whole cluster (the cluster pieces just burst, no points), and you get 10 s of turbo fire.
- **Laser:** up to 30 bounces, in the toy and the game. The first beam is the strongest (thicker, brighter), the second is strong, and the rest are faint and keep fading (`beamAlpha`). Rainbow balls show only their 2. The beam sounds listen to the first 6 beams only (`LZ_BEAMS`).
- **Levels = formations (Phill: start easy and satisfying, get harder):** the cascade is built from hand-designed patterns, each mirrored left/right at random (inverted patterns). The run always opens with wall banks (openings facing the side walls, one easy bank each), a prism garden (a prism with shapes waiting in its rainbow) and a staircase. After that the director picks by difficulty: corner pockets (L shapes facing the walls), cup rows (U and T), ceiling rows (openings up, ceiling banks), bumper funnels, diagonals, zigzags, fortresses (bumpers guarding an upward opening), prism crosses. A new pattern follows as soon as the last one is in, up to 6-9 shapes on screen.
- **Difficulty curve** (`gDiff`, 0 to 1 over about 6 minutes, clears nudge it): balls needed go from 2-3 up to ~9, fall speed from 17 to ~37 px/s, black holes start with a wider, more sideways gap and fewer balls (5-7) and end narrow, near the top, needing ~14-16.
- **New shapes:** L, T, U (cup), chevron and slanted block (concave outlines, `ODD`), plus the regular ones turned so the opening can face any angle (including diagonals into corners).
- **Two-thumb picture:** pressing ▶ Game shows one picture of a phone held in both hands: one thumb slides the cannon along the bottom, the other aims. Play starts the game.
- **Openings anywhere:** about half the shapes still open at the bottom; the rest open on a random side (or the top, which needs a ceiling bank).
- **Bumpers:** closed shapes with no opening (greyish purple). Balls just bounce off them silently. They fall like the rest (up to 2 on screen) and don't take a shape slot.
- **Prism (multi refractor):** a clear crystal diamond (about 1 in 8 spawns, one at a time). Balls bounce off it, and only the laser's main beam (7 rainbow rays) or its second beam (3 rays, a narrower fan) refracts; later beams just bounce off it. Any shape held in a ray for 3 s straight clears (a rainbow ring fills up round it; it drains if the light slips off). While the rainbow is out, a big detuned saw chord with lots of reverb plays the current chord, wide voicing, and glides into each new chord.
- **No purple block:** the zone on the rail is gone (no magnet, no zone invincibility). The black hole timeline (rainbow orb, then the hole) runs on its own.
- **Purple shield:** only when there are a lot of shapes and you're close to losing (4+ shapes with the lowest past 55% of the screen, or 3+ with one just above the cannon), a purple shield icon appears. Hit it with a ball and shapes can't hurt the cannon for 20 s (a bubble shows round the cannon and flickers for the last 3 s). The next one can't come for 15 s after that.
- **Bank-shot reverb:** a ball that bounced off a screen edge or a shape's outside before getting into a shape plays its notes in that shape with reverb (same sound you picked, sent into a 2.2 s reverb). Straight shots stay dry.
- **Laser crossings (game mode):** beam sounds only happen while the laser bounces off at least one shape (nothing if it touches none), and they're always synths, never the ball sound. When beams cross and there are more than two beams, a quick short pad chord plays, one note per beam in view, climbing the touched shape's chord (past the top it starts again from the root an octave up). While it crosses and touches two shapes, a saw synth with a little reverb plays both shapes' chord tones (one note per beam), gated by a fast triangle tremolo (8th notes on the BPM clock). Flick through for a blip, hold for the pulse.
  - **The bow:** as the beams slide over each other (aiming or sliding the cannon), a resonant band-pass follows the crossing point (higher on screen = brighter) and leans in harder the faster you move, like bow speed on a string. Bowing also smooths the tremolo into a legato swell. With one shape touched, the voice only sings while you're bowing across. Whenever the laser shines on two or more shapes (crossing or not), the chord sustains, and moving the aim sweeps the band-pass (by the crossing point, or by the aim angle when nothing crosses). When the beam count changes the chord retunes in place instead of restarting.
- **Laser in game mode** traces the real flight: shapes and the hole keep falling while the ball flies, and the laser is drawn in the shapes' own falling frame, so every bounce sits flush on the shape as it is now and the ring sits right on the opening (or the hole) the ball will really land in. It turns gold when it ends in the black hole.
- **Sustain** (🔊 pop-up): sets how long ball notes ring. At the lowest setting each new hit on a shape cuts off the last one, so there's no ringing over. Turn it up for overlapping, resonant notes (localStorage `bhd.toy.gsus`).
- **Pacing:** 2 shapes on screen at first, plus 1 for every 6 clears, up to 5 (`gMaxOnScreen`). A new shape comes every 3.5 s, slowly getting faster. Ordinary shapes keep a wide gap between them; sweet-spot groups only sit close where a chain needs it.

- **Black hole rings (Phill, Dec 6):** the shape cluster stays; three colourful neon rings sit around it (`BH_RINGS`, `RING_R`). Balls aimed at the gap fly through them, and each crossing flashes the ring and strums a soft chord (slow attack, a "frum frum") using only the current chord's own tones, each ring a higher inversion into the hole's reverb. The rainbow orb now shows up only 1.2 s before the hole (`ORB_LEAD`).
- **Blue diamond (Phill, Dec 6):** spawns only while a clear prism is up. The cannon's beam just bounces off it, but a clear prism's ray hitting it splits into 11 more beams (`BLUE_RAYS`, `BLUE_FAN`) that also light shapes, and a richer chord plays (extended voicings `BLUE_EXT`, saw + sine harmonics, slow filter shimmer, big reverb).
- **Diamond timers (Phill, Dec 6):** every diamond holds 10 s of light (down to 4 s as the game gets harder: `10 - 6 * gDiff()`). It counts down only while it's fanning, shown as a draining ring and the seconds left; at zero it shatters.
- **Rainbow glow (Phill, Dec 6):** a shape hit by the prism's beams glows neon rainbow, its walls cycling through flowing hues, while the 3 s rainbow ring fills.

- **Early shapes and busy holes (Phill, Dec 6):** formations need +3 balls at the start, fading out by difficulty 0.4. Shapes keep coming while a black hole is on its way (only its own footprint has to be clear) and right behind it, so holes don't arrive alone.

- **Edges, rainbow balls, fire boosts (Phill, Dec 6):** shapes stay at least 30 px in from the screen edges (`EDGE_GAP`). A rainbow (super fast) ball counts as 2 balls when it gets into a shape. The fast fire boost (10 s at 6/s) now comes every 5 clears.
- **In the progression (Phill, 9:26 PM):** the chord progression keeps moving while a black hole is up (no more holding the last chord), and the black hole melody walks the current chord's own tones. The blue diamond's chord is now bright detuned saws with an easing-in vibrato and much more reverb, and the clear prism's chord steps back while it sings.
- **Black holes cascade in (Phill, 9:28 PM):** the hole and its cluster now slide in from above the screen like every other shape, instead of appearing in view.
- **Diamonds (Phill, 9:37 PM):** a blue diamond now sits 55-110 px to the side and 95-140 px above a clear one (`placeBlue`, often joining any formation with a clear prism), well inside its rainbow. The clear prism's chord was a harsh loud stab (24 saws summed and restarting when the beam flickered); it is now much quieter and softer, both pads hold on for 0.35 s through flicker, and they release without jumps. The blue chord is soothing but brighter: soft saws + triangle + octave sine, gentle easing-in vibrato, a slow swell and lots of reverb, on in-key extended voicings.

## Cascade builder (✎ Build in the toy bar)

Phill asked for a blank project to build his own Stack Fall cascades. Pick a piece in the bottom palette (every game shape, the clear and blue diamonds, bumpers, and a black hole with its cluster and rings), then tap to place it; it stays picked so you can place several. Tap a piece to select it: Balls − ＋ (shapes and black holes), Timer − ＋ (diamonds), ↻ (turns the opening, new cluster gap, or bumper sides), ⧉ duplicate (stacks it above), 🗑. Drag a piece to move it; drag empty space (or use the mouse wheel) to scroll up and keep building. The green start line and yellow "top of the screen" line show what is on screen when you press ▶ Play; everything higher cascades in, lowest first, and the +Ns marks say how many seconds after Play a row reaches the top of the screen at the starting fall speed. ▶ Play runs the game with exactly that cascade (no random patterns or surprise black holes); clear everything for "Cascade cleared". ✕ Build returns to the builder. The cascade is saved on the device (`bhd.toy.build`); ⧉ Copy puts it on the clipboard as JSON to paste to Claude.
- **Bug sweep before main (Phill, 9:45 PM):** ball glows are pre-drawn sprites and rings/rainbow/orb strokes use a cheap two-pass glow instead of shadowBlur (about 20% more frames with many balls on a slowed CPU); aim is a touch finer (`AIM_SLOW` .0042, `AIM_FAST` .021); laser stabs/pads stay quiet within 0.8 s of a lit diamond (beam flicker on a diamond's edge set them off) and clearing flourishes can't pile up; the blue diamond is louder with an audible tremolo and stronger vibrato.
- **Fast sweeps (Phill, Dec 7):** a very fast laser sweep across a diamond made an abrupt stab. The test showed it was the laser's own crossing stab and beam pad restarting as the beam shape jumped between frames. While the aim whips (over 2.2 rad/s, plus 0.15 s), crossing stabs don't fire and the beam pad doesn't start or rebuild; beam pad level changes no longer jump. A gentle limiter on the master output stops clear flourishes from clipping. The diamond chords are unchanged.
- **Foldable sliders (Phill, Dec 7):** on a wide, near-square screen (an unfolded foldable: width ≥ 600 px, aspect 0.72-1.45), two see-through sliders with handles sit just above the rail strip: the left one moves the cannon along the rail, the right one aims (left end = far left, right end = far right). Each is at most 27% of the width (max 280 px), about half a split keyboard. Touching the track jumps the handle there; the handles follow the cannon and aim when they change another way. The old strip/trackpad controls still work. In the toy, holding the aim handle fires.
- **Soft crossing chords (Phill, Dec 7):** the laser-crossing sound is now a subtle chord that swells in (160 ms attack, mellow saws + triangle, a little reverb, ~1 s fade) instead of a stab, at most every 0.3 s. The sustained beam pad also swells in (0.12 s) and moves level smoothly.

### Shapes only cascade, no empty stretches (Dec 7)
- Nothing ever appears on screen: every shape, the first ones included, cascades in from above the top edge.
- The next pattern queues up right behind the last one, out of sight above the screen. While there's little to clear in view, that hidden queue catches up quickly, so new shapes reach the top edge without a wait. They enter at the normal speed.
- After the first 20 s, if there's little to clear and nothing is near the pitch-down zone, the whole cascade glides up to 2.2x faster, eased in and out (`G.catchK`).
- Black holes no longer pause the shapes or wait for room. The cluster lines up at the back of the queue (`sweetSpawn`).
- New pieces are never placed on top of an existing shape.

### Ceiling bumper (Dec 7)
- The very top edge of the screen is an invisible bumper (`CEIL() = 0`). Balls, the laser and the shot solver all bounce exactly there, and the laser draws its bounce on that edge.

### Black hole suction (Dec 7)
- A ball that gets into the cluster's gap (the gap's mouth, `SUCK_MOUTH`) or anywhere inside the ring (`SUCK_IN`) is sucked in: it homes straight into the black hole. Balls near the cluster but outside the gap are not affected.
- The laser and the shot solver treat anything that reaches inside the ring as a hit, so the laser turns gold as soon as it goes into the gap.

### Every opening can be hit (Dec 7)
- Analysis: about half of all generated shapes (65 of 137 on a phone, 77 of 141 on a foldable) had an opening that could not be hit at some point on the way down, almost always once they sank to the bottom strip (openings facing down or toward a nearby wall).
- `canHit` traces real ball paths (the laser's tracer, falling frame, up to 3 bounces) from 5 rail spots at 5 heights, from near the top to just above the bottom. Every new shape is checked; if its opening fails anywhere, it is turned to another direction, and as a last resort swapped for a simpler shape, until it passes. After the fix: 0 failures in 283 test shapes. Solid pieces (bumpers, prisms, clusters) count as obstacles; other clearable shapes don't (they can be cleared).
- Ball-count bug fixed: a ball inside a shape was counted every frame (one ball could clear a whole shape). Each ball now counts once. The +30% (NEED_X) is off while Phill decides.

## Stack Fall laser version (test page, Dec 7)
Now its own game in `stackfall/` (live: https://marquisphill.github.io/MusicSee/stackfall/), with its own copy of toy.js. The ball version stays in the toy (`toy.html`).
- No cannon balls in the game. The laser clears shapes.
- Laser through an opening (or a burned hole): light bounces inside and the shape's timer (the number, in seconds) runs down while the light stays in. It plays the shape's chord notes on 8th notes. Each shape's time = 0.5 s per ball it would have needed (min 1.5 s), so shapes differ.
- Laser on a wall (first 2 beams): stay within 40 px for 3 s and it burns a hole. Three spark phases: embers, hot sparks, white-hot shower with a closing ring. Moving off cools it at once.
- Black hole: every 1.5 s of light in the hole counts as one ball, about 7.5-24 s per hole (HOLE_FEED; Phill went 0.35 -> 1.2 -> 3.5 -> back to a tad over 1.2).
- Rainbow orb / shield: touched by the laser. The orb doubles laser power (faster clears and burns) until the hole is done.
- More diamonds: 55% of patterns add a clear diamond (max 3), and blue diamonds join 85% of the time (max 2).
- Light is instant, so the laser shows no falling-frame lead. Best score is kept separately (bhd.toy.bestL).
- Black hole pull (Dec 7, `stackfall/`): any laser beam (main, second or faint) that passes the mouth of the hole's gap bends along a curve into the hole (`rec.bend`), and tiny glowing specks stream in along it (`G.suckP`). The light it delivers fills the hole.
- Diamond melody (Dec 7, `stackfall/`): shapes lit by a diamond's rainbow play music on the BPM clock. 1st lit shape = LEAD melody (bright detuned saw lead), 2nd = HARMONY a diatonic third below, 3rd = ARPEGGIO of the chord (up-down 8ths). Parts are written per chord (MEL_LEAD over Cmaj7 Am7 Fmaj7 G6), so any part can stop and the others carry on in time. A role frees up when its shape loses the light; the next newly lit shape takes the first empty role (ties random).
- Burn sound (Dec 7, `stackfall/`): while a hole is burning, a welding arc (band-passed noise with random crackle) plays over a sustained grimy reese bass (3 detuned saws + sine sub on the current chord's root, around C2, soft-clipped, fixed 620 Hz low-pass, no wobble). It gets louder through the 3 burn phases and stops when the laser moves off, on pause and on game over (`burnSound`).
- Black hole stream sound (Dec 7, `stackfall/`): each melody note sustains (slow swell, held until about the next note) with band-passed white noise around the note and heavy reverb (`bhStreamNote`). Under it, while light streams in, one sustained root note of the current chord (detuned saws + sine, low-passed) whose vibrato speeds up from 1.5 Hz to 11 Hz as the hole fills (`bhDrone`). Each hole is about 5 s shorter than need x HOLE_FEED (`feedPer`).
- Dec 7 later: the hole's melody plays 8th notes on the BPM clock while light streams in (`bhStream8`). Diamond lead and harmony are in 1/4 notes (same rhythm, harmony a third below, `MEL_Q`); the arp is 1/64 notes with a very short gate.
