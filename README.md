# MusicSee

Visuals and play that move with Phill's music.

## Born in Town decision prototype

A click-through prototype of the song-building game. Make Docum's decisions as text on screen, and hear the 4-bar slice of the song (175 BPM, G# minor) that each decision triggers. It covers Scenes 1, 2, 3, the Interlude and Scene 5.

Live page (GitHub Pages): https://marquisphill.github.io/MusicSee/

- **Back** (or the left arrow key) steps back one decision. Click any step in "Your route" to jump back to it.
- **Play my song so far** plays every slice on your route back to back.
- Number keys 1 and 2 pick a choice.
- After a choice, the current loop plays to its end and the next sound comes in right on the loop boundary. A bar fills up while you wait. Change your mind (pick again or press Back) before it fills and the loop just keeps going.

### Visuals

S05_C00 (Scene 5 opening, bars 73–76) has an arp visual above the story card. Every dot is an arp note, placed at the moment it sounds and at its pitch. Bars 1–2 show one arp (amber); bars 3–4 show two arps (amber and blue) crossing each other. The note timings in `visuals_S05_C00.js` were found by analysing that sound file. Open straight at that step with `#S05-C00` on the end of the link.

Below the main player, **Sections** shows each section that has a visual as its own module, labelled with its scene and bars, with a Play/Stop button that loops just that sound. Playing a module pauses the main player; stopping it brings the main player back.

### Files

- `data.js`: every scene, decision and choice, and which sound each one plays.
- `sounds/<ID>.mp3`: one file per change marker, for example `sounds/S01_C00.mp3`. These are 192 kbps copies of the WAVs in Phill's FL Studio MusicSee folder.
- `app.js`, `index.html`, `style.css`: the player.

### Adding a sound

Export the WAV as usual, convert it to MP3, and save it as `sounds/<scene>_<change>.mp3` (for example `sounds/S03_C07.mp3`). A step with no file shows "No sound file yet" and stays silent.

Sounds still missing: S03_C07 to S03_C12.
