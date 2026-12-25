# Moon Zoom

See how big real things are next to the Moon, all at one true scale, from giant stars down to a coin. The full-screen zoom is the whole page, with two buttons: Add object and Objects. Plain HTML, CSS and JavaScript modules. This folder is the whole app and uses nothing outside it.

**Run it:** `python3 -m http.server 8000` in this folder, then open http://localhost:8000. Opening the file directly won't work, because the page loads modules and JSON.

**After any change:** `node build.mjs`, then `node --test tests/engine.test.mjs`.

| Path | What it is |
|---|---|
| `index.html`, `style.css`, `app.js` | The page, the two scenes, the two lists and adding objects |
| `intro.js` | The opening: photo, dot, the word MoonZoom and the two buttons. `T` holds the timing. |
| `player.js` | The zoom: thrusters, pause, speed and the lever |
| `render.js` | Draws the Moon, the names and every view as SVG |
| `engine/` | Scale math, the zoom plan and file checks |
| `objects/` | The Library. One file per object, each with its math. |
| `categories.json` | The Library's categories, in the order they show |
| `scene-default.json` | `show`: what the default scene shows at first. `my_scene`: what My scene starts with. |
| `library.json` | All of `objects/` in one file. Made by `build.mjs`, so don't edit it. |
| `prompt/object-prompt.txt` | What visitors give their own AI |
| `docs/OBJECT-FORMAT.md` | The object file, and what the browser saves |

## Rules

- At most 5 Moon-only objects and 30 zoom objects show at a time (`MAX_MOON`, `MAX_ZOOM`). `zoomable` decides which kind an object is. Lists can be any length.
- The default scene is the whole Library. Whatever isn't in `scene-default.json` starts hidden.
- My scene starts with the `my_scene` objects, given once each, so one that is taken out stays out. It also holds what the visitor adds from the Library, plus objects they make.
- A structure over 3,000 km (`beside`) stands next to the Moon. The zoom then starts further out, on the whole round Moon with the bigger objects to its left. It also starts there when a place wraps around the Moon.
- Big places wrap around the Moon (`planWrap`). Up to half of one can be round the back, or 60% when several share the Moon.
- Every new object needs a description with its math. See `docs/OBJECT-FORMAT.md`.
- Hidden objects give up their place, so the rest close the gap.
- Your Debt is the only object a visitor can change. They type an amount and `engine/debt.mjs` builds the stack, all in $1 bills. The amount is only saved in their browser.
- Scale never changes to make something fit. The page says when an object doesn't fit.

Object files come from strangers. Everything goes through `readObject`, and their text is only ever set with `textContent`. Credits are in `ATTRIBUTION.md`.
