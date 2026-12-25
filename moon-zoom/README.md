# Moon Zoom

See how big real things are next to the Moon, all at one true scale, from giant stars down to a coin. The Moon starts empty on every visit. The page asks for an object, then offers the zoom, and only shows the buttons for that step. Plain HTML, CSS and JavaScript modules. This folder is the whole app and uses nothing outside it.

**Run it:** `python3 -m http.server 8000` in this folder, then open http://localhost:8000. Opening the file directly won't work, because the page loads modules and JSON.

**After any change:** `node build.mjs`, then `node --test tests/engine.test.mjs`.

| Path | What it is |
|---|---|
| `index.html`, `style.css`, `app.js` | The page, what is on the Moon, the Library, adding objects, saved scenes, which buttons show (`dock`), and the zoom speed (every visit and every scene starts at 2x) |
| `deck.js` | A category's cards: swipe through them like a Rolodex |
| `quick.js` | Quick add: the small reel of objects over the zoom, with a wheel of categories (`wheel.js`) that rolls up out of it. It has its own search. A flick of the zoom dot opens it, also on an empty Moon, where the zoom first stops at a view 1 km wide. |
| `haptics.js` | Tiny vibration clicks for buttons, reels, scrolling and the zoom dot, on phones that can |
| `spin.js` | Turning the round Moon: NASA's map of it on a ball (WebGL), and the turns |
| `game.js` | The trash game: throwing floating things into a bag on the Moon |
| `engine/score.mjs` | The compare score, and how varied the sizes on the Moon are |
| `engine/distance.mjs` | How far apart the Moon, planets and stars really are. A new one in the Library needs a line here. |
| `idle.js` | Shows the name of the Scenes button: always until a scene has been opened, then only when nothing has been touched for a while |
| `gloop.js` | The gloopy button motion |
| `intro.js` | The opening: photo, dot, the word MoonZoom and the two buttons. `T` holds the timing. |
| `player.js` | The zoom: its buttons and the yellow zoom dot |
| `render.js` | Draws the Moon, the names and every view as SVG |
| `engine/` | Scale math, the zoom plan and file checks |
| `objects/` | The Library. One file per object, each with its math. |
| `categories.json` | The Library's categories, in the order they show. `concept` marks the ones under Concept objects; the rest are Single objects. `first` is the object a category opens with; the others follow by size. |
| `scenes.json` | The ready-made scenes, shown under Scenes. `kind` is `human` or `natural`. Each needs at least 8 objects. Its picture is drawn from the zoom itself (`zoomStrip` in `render.js`), so it always matches. |
| `library.json` | All of `objects/` in one file. Made by `build.mjs`, so don't edit it. |
| `prompt/object-prompt.txt` | What visitors give their own AI. What they type replaces the `[NEEDS INPUT: ...]` part before it is copied. |
| `docs/OBJECT-FORMAT.md` | The object file, and what the browser saves |

## Rules

- At most 5 Moon-only objects and 30 zoom objects show at a time (`MAX_MOON`, `MAX_ZOOM`). `zoomable` decides which kind an object is. Lists can be any length.
- The look: black, white and yellow (`--yellow`). White goes to the Moon or starts the zoom, yellow adds things. Any other colour belongs to an object, or to the small dot on each category.
- Show only what the next step needs. New buttons spill out of the one that was tapped (`spill`), and honour reduced motion.
- A structure over 3,000 km (`beside`) stands next to the Moon. The zoom then starts further out, on the whole round Moon with the bigger objects to its left. It also starts there when a place wraps around the Moon.
- Big places wrap around the Moon (`planWrap`). Up to half of one can be round the back, or 60% when several share the Moon.
- Every new object needs a description with its math. See `docs/OBJECT-FORMAT.md`.
- Your Debt is the only object a visitor can change. They type an amount and `engine/debt.mjs` builds it from $1 bills: one stack from the ground, and the same bills laid side by side from above. The amount is only saved in their browser.
- Scale never changes to make something fit. An object that doesn't fit isn't added, and the page says why.

Object files come from strangers. Everything goes through `readObject`, and their text is only ever set with `textContent`. Credits are in `ATTRIBUTION.md`.
