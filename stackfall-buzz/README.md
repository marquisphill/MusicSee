# Buzz Town world (Stack Fall test)

Live (after merge): https://marquisphill.github.io/MusicSee/stackfall-buzz/

One world that runs for the whole of Phill's track "Buzz Town" (G# minor, 175 BPM, 96 bars, 2:12), kept apart from the main game in `stackfall/`.
`toy.js` here is its own copy of the game with `window.SF_BUZZ` on; the world's code is the BUZZ TOWN WORLD block in it.

- The game clock is the song clock. When the song ends, the world ends ("Buzz Town complete").
- Sections (bars): intro 1, verse 9, verse 17, drop 25, heavy 33, breakdown 41, verse 49, intro 57, verse 65, drop 73, heavy 81, outro 89. The drops (25 and 73) match the album game's Buzz Town in `blackhole/track.json`.
- Phrase A: D#m7 | Bmaj7 | G#m7 | G#m7 | Bmaj7 | C#add9 | G#m7 | G#m7. Drop: Bmaj7 | C#add9 | G#m7 | G#m7, twice.
- Light inside a shape plays the section's part: intro arp to the F# pedal, verse falling pairs, drop C#6 pedal riff, heavy 3-step arp, breakdown drop riff opening up, outro falling pairs fading.
- Bass rolls 2 bars at each section start, then only while you keep light in shapes (1 bar of grace). Silent bars 32, 56, 88; risers into 25, 73, 81.
- A formation every 4 bars, sized by the section. 3 lives; a death clears the screen and the song plays on.
- Test link: `?bar=N` or `#barN` starts the song at bar N.
