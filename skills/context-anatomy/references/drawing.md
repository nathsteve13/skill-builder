# Drawing the machine

This file answers one question: how to draw the machine in drawing.mjs with the vendored isometric kit so it reads as one crafted object and passes the checks.

Read it at stage skeleton. The craft rules are condensed from anatomy (github.com/wheresryan22/anatomy, MIT, Copyright (c) 2026 Ryan; the notice is in `scripts/vendor/LICENSE-anatomy`). The kit is `scripts/vendor/iso-kit.mjs`; each build gets a copy in `runtime/iso-kit.mjs`.

## 1. The drawing module
`drawing.mjs` sits in the build folder. Without it, `build.mjs` draws a default machine: one station per part on a base plate, a shape per `kind`, and a wire for each hand-off in step order. Start from the default and add to it:

```js
export default function draw(ctx) {
  const d = ctx.base();          // the default machine: { width, height, svg, cams, anchors, pieces, css, script }
  // add parts, replace stations, add pieces and motion here
  return d;
}
```
`ctx` holds: `k` (the kit), `story`, `facts` (id -> display), `fact(id)` (an SVG tspan that shows a fact), `text(s)` (escapes a string and fills its placeholders), `esc`, `plain`, `base()`.

The returned object:
| Field | Holds |
|---|---|
| `width`, `height`, `svg` | the viewBox size and the SVG body (required) |
| `cams` | `{ partId: [x, y, w, h] }` camera boxes in viewBox units; a missing one is fitted around the part |
| `anchors` | `{ partId: [x, y] }` where the workpiece card stops; default: near the part's top |
| `pieces` | `{ breakdownId: { pieceId: svg } }` drawings for break-down pieces |
| `css`, `script` | extra styles, and extra page script (motion hooks) |

Guards in `build.mjs` stop the build when a part has no `<g data-part="<id>">`, a placeholder names no fact, or a step points at no "where" fact. Every part group needs `class="part"`, `tabindex="0"` and `role="button"` so a click or Enter opens its sidebar.

## 2. Craft rules
- **A real object.** The reader names the machine at a glance: a workshop line, a sorting office, a kitchen pass. Never abstract floating slabs.
- **Many small, precise parts.** Each station has 3 to 8 solids: a base, a body, a top part, a detail (a knob, a drum, a lamp). Density comes from structure (feet, rails, stops, knobs), not texture.
- **Volume.** Solids have real thickness, lighter tops and bevels. A soft halo sits under the base (`k.haloOf`).
- **Calm.** Thin lines, a monochrome palette, one lit accent: the part acting now. The runtime lights it with the `.on` class.
- **Truth.** Every value shown is a fact. Draw only parts that exist in the files.
- **Little text.** Only the part name and kind under each station. Everything else goes in the sidebar.

## 3. Camera
- One projection for the whole machine: `k.fitProjection(points, width, height, { pad, headroom })`, with the plate's `k.boxCorners(...)` and the tallest points. The default is azimuth 45°, elevation 30°.
- The machine fills about 60% of the stage. Leave air around it.
- Per-step framing comes from `cams`. Keep camera boxes at the stage's aspect ratio or wider; the runtime fits them into the space the sidebar leaves free.

## 4. Solids and tones
- Boxes: `k.slabOf({ x, y, w, d, r }, z, height, P, steps, bevel)`. Round parts: `k.cylinder(cx, cy, radius, z, height, P, steps, bevel)`. Wrap each in `k.solidSvg(paths, { tone, lit, inner })`.
- Tones: base, feet and floor `lo`; structure, frame and case `mid`; the subject `hi`; the one part to watch `lit`; grooves and seams `faint`.
- Details: `k.sideSeam` (a seam round a box), `k.knurl` (a knurled knob), `k.dotGrid` + `k.dotsSvg` (vents, screws, pulsing lights), `k.topTicks` (a ruler).

## 5. Painter's order
- Draw the base first, then everything resting on it.
- Within a level, sort by `k.depthOf(centre, P)`, ascending: far before near. The default machine does this for its stations.
- A part that wraps another (a frame round a carriage) is drawn in two halves: back half, inner part, front half.
- A moving part is drawn at its slot in the order, inside a `<g>` that moves it.

## 6. Line ends (checked by line-ends-zero)
- Every line ends on something: a stroke, a dot or an outline. A wire runs from a part's edge to the next part's edge (`k.wireSvg(from, to, { flow: true })`).
- A seam runs edge to edge round the visible corners. Ticks hang from a ruler's edge.
- Never leave guide lines, leader lines or arrows in mid-air.
- The check runs `scripts/vendor/line-ends.mjs` on the stage through `scripts/vendor/drive.mjs` (which finds Chrome through `scripts/vendor/chrome-port.mjs`). It reports each floating end in card pixels.

## 7. Motion
- The Story owns time. A step's own motion is a GSAP tween on the master timeline, added through a hook:

```js
d.script = `window.CA_MOTION = {
  fetch: (tl, at, dur, api) => { tl.to("[data-part=fetch] .drum", { rotation: 90, svgOrigin: "0 0", duration: dur * 0.6, ease: "power2.inOut" }, at); }
};`;
```
- `at` is the step's start time, `dur` its length. Tweens stay inside the step. Scrubbing then shows every motion at every position.
- Calm, eased moves of 0.4 to 0.8 seconds. No snapping, no bounce on the main machine.
- Reduced motion: the runtime jumps from marker to marker, and the kit stops endless CSS animations (flow wires, pulsing dots). Add no endless animation of its own without a `prefers-reduced-motion` rule.

## 8. Break-down views
- Plan one only when the part's pieces are the explanation (what feeds what, in what order).
- Choose the pieces the real thing comes apart into: functions of a script, stages of an agent's prompt, tables of a store.
- Each piece drawing in `pieces` is a small solid group in its own coordinates; the runtime lays the pieces out, lets the reader drag them, and opens each piece's sidebar.
