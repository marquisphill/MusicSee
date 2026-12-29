# Object file format

One JSON file per object. `engine/object-format.mjs` is the authority, and `prompt/object-prompt.txt` explains the format to a visitor's AI. If you change one, change the other and run the tests.

| Field | Meaning |
|---|---|
| `format`, `version` | Always `"moon-zoom-object"` and `1`. The old name, `"moon-scale-object"`, still opens. |
| `id`, `name`, `subtitle` | `name` is required |
| `color` | Six-digit hex. Used for the outline on the Moon and the label. |
| `kind` | `"area"` (places) or `"structure"` (things that stand up) |
| `zoomable` | `true`: goes on the Moon and in the zoom. `false`: Moon only. If it's missing, objects up to 100 km count as zoomable. Over 300 km is always `false`. |
| `size_m` | `width`, `depth`, `height` in metres. Height is 0 for an area. |
| `published_area_km2` | Official area, or `null` |
| `top` | Shapes from above. Required. |
| `side` | Shapes from the ground. Required for a structure. |
| `sources` | List of `{ title, url }` |
| `description` | `summary` (240 characters), `math` and `guesses`. The last two are lists of `{ title, text }`, at most 10 each. Required for new objects. |
| `category` | Library objects only. An id from `categories.json`. |
| `accuracy_note` | Old. Only shown for objects made before `description` existed. |
| `zoom_anchor_y_m` | Optional. Where the row of smaller objects meets this object's right edge. Only used by New York City. |

Shapes: `geo_polygon` (top view only, longitude/latitude), `polygon`, `rect`, `ellipse`, `star`, `line`. `min_px_per_m` hides fine detail until the view is close enough.

Limits: 400 KB, 600 shapes, 20,000 points. The smallest size is 1 cm. A structure can be up to 3 billion km long, and an area up to 26,000 km.

## Big objects

| Object | Where it goes |
|---|---|
| Area, any size | On the Moon. If the usual spots on the photo are too small, it wraps around the round Moon, and part of it can be out of sight round the back. |
| Structure up to 3,000 km | On the Moon, drawn from its `top` view |
| Structure over 3,000 km | Beside the Moon, drawn from its `side` view |

All of them count towards the limit of 5. Longitudes can go past 180 for places that cross the 180 degree line.

`readObject` centers each view, turns longitude/latitude into metres with area kept true, drops unknown fields and returns warnings when the drawing and the stated size disagree by more than 5%. The drawing is what gets shown, so show those warnings to the visitor.

## The description

A card shows only the name and the `summary`: what it is, then a true hook that makes people want to compare it, in two short sentences (120 characters). Details shows the rest: 2 to 4 one-line steps from the real numbers to `size_m` (`math`), then how it was made (`guesses`): how it was drawn, and what is estimated. `readObject(file, { describe: true })` refuses a file without all three. The build and the Add object window use it. Objects already saved in a browser still open without one.

Your Debt's description is written by `engine/debt.mjs`, because the amount can change. `objects/your-debt.json` holds the same words for the starting amount.

## Library objects

Put a file in `objects/` with a `category`, and run `node build.mjs`. It checks every file and packs them into `library.json`, which is what the page loads. The new object shows up in its category by itself. To add a category, add it to `categories.json`. One with no objects shows as "Coming soon".

Ids must be unique, and can't start with `my-`. That is kept for objects visitors make.

## What is saved in the browser

`localStorage` key `moon-zoom`, `version` 4: the saved scenes (`scenes`, each with a `name`, its `ids`, and the `debt` amount when Your Debt is in it), the amount for Your Debt (`debt`), and the visitor's own objects in full (`objects`). What is on the Moon is only kept when the visitor saves it as a scene. The amount and the objects are still read from versions 2 and 3, and from the older key `moon-scale-2`. Everything is checked when it is read back. Damaged entries are skipped.
