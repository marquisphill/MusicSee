# MusicSee

Visuals and play that move with Phill's music.

## Born in Town decision prototype

A click-through prototype of the song-building game. Make Docum's decisions as text on screen, and hear the 4-bar slice of the song (175 BPM, G# minor) that each decision triggers. It covers Scenes 1, 2, 3, the Interlude and Scene 5.

Live page (GitHub Pages): https://marquisphill.github.io/MusicSee/

- **Back** (or the left arrow key) steps back one decision. Click any step in "Your route" to jump back to it.
- **Play my song so far** plays every slice on your route back to back.
- Number keys 1 and 2 pick a choice.
- After a choice, the current loop plays to its end and the next sound comes in right on the loop boundary. A bar fills up while you wait. Change your mind (pick again or press Back) before it fills and the loop just keeps going.

### Files

- `data.js`: every scene, decision and choice, and which sound each one plays.
- `sounds/<ID>.mp3`: one file per change marker, for example `sounds/S01_C00.mp3`. These are 192 kbps copies of the WAVs in Phill's FL Studio MusicSee folder.
- `app.js`, `index.html`, `style.css`: the player.

### Adding a sound

Export the WAV as usual, convert it to MP3, and save it as `sounds/<scene>_<change>.mp3` (for example `sounds/S03_C07.mp3`). A step with no file shows "No sound file yet" and stays silent.

Sounds still missing: S03_C07 to S03_C12.
