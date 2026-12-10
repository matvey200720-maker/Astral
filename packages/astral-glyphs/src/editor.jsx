import { Glyph } from "./Glyph.jsx";

/*
 * Tool and panel-header glyphs of the workshop editors: colour, text, brushes, pickers, pins,
 * view controls and texture-studio tools. Every tool keeps its one solid part where the tool
 * touches the work (bristles, rubber, bulb, pad); actions stay bare lines.
 */

// Four round paint dabs; the top right one is filled.
export function GlyphSwatches(props) {
  return (
    <Glyph {...props}>
      <circle cx="6.75" cy="6.75" r="3" />
      <circle cx="17.25" cy="6.75" r="3.75" fill="currentColor" stroke="none" />
      <circle cx="6.75" cy="17.25" r="3" />
      <circle cx="17.25" cy="17.25" r="3" />
    </Glyph>
  );
}

// Capital T with slab serifs on the bar ends and the foot.
export function GlyphText(props) {
  return (
    <Glyph {...props}>
      <path d="M 4.5 6.75 V 3.75 H 19.5 V 6.75 M 12 3.75 V 20.25 M 8.25 20.25 H 15.75" />
    </Glyph>
  );
}

// Big capital A beside a small single-storey a whose bowl is solid.
export function GlyphTypeface(props) {
  return (
    <Glyph {...props}>
      <path d="M 3 20.25 L 7.5 3.75 L 12 20.25 M 4.5 15 H 10.5" />
      <circle cx="18" cy="17.25" r="3" fill="currentColor" stroke="none" />
      <line x1="21" y1="14.25" x2="21" y2="20.25" />
    </Glyph>
  );
}

// Artist palette with a thumb hole and paint wells; one well is solid.
export function GlyphPalette(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 12 3.75
          C 6.75 3.75 3 7.5 3 12
          C 3 16.5 7.5 20.25 12 20.25
          C 13.5 20.25 14.25 19.5 14.25 18.75
          C 14.25 17.25 15.75 16.5 17.25 16.5
          C 19.5 16.5 21 15 21 12
          C 21 7.5 17.25 3.75 12 3.75 Z"
      />
      <circle cx="9.75" cy="15.75" r="2.25" />
      <circle cx="7.5" cy="9.75" r="1.5" />
      <circle cx="12.75" cy="7.5" r="2.25" fill="currentColor" stroke="none" />
      <circle cx="17.25" cy="11.25" r="1.5" />
    </Glyph>
  );
}

// Slim brush on the diagonal: handle, ferrule and a solid tuft of bristles.
export function GlyphBrush(props) {
  return (
    <Glyph {...props}>
      <path d="M 21 3 L 14.25 9.75" />
      <path d="M 12.75 8.25 L 15.75 11.25 L 11.25 15.75 L 8.25 12.75 Z" />
      <path
        d="M 8.25 12.75 L 11.25 15.75
          C 11.25 18.75 7.5 19.5 3.75 20.25
          C 4.5 16.5 5.25 12.75 8.25 12.75 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Pail with a handle arc and a solid paint drop falling beside the rim.
export function GlyphBucket(props) {
  return (
    <Glyph {...props}>
      <path d="M 3 8.25 H 14.25 L 12.75 18.75 H 4.5 Z" />
      <path d="M 5.25 8.25 A 3.75 3.75 0 0 1 12.75 8.25" />
      <path
        d="M 18.75 11.25
          C 20.25 13.5 21 15 21 16.5
          A 2.25 2.25 0 0 1 16.5 16.5
          C 16.5 15 17.25 13.5 18.75 11.25 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Eraser block on the diagonal with a solid rubber end and a broken line below.
export function GlyphEraser(props) {
  return (
    <Glyph {...props}>
      <path d="M 10.5 8.25 L 15 3.75 L 19.5 8.25 L 15 12.75 Z" />
      <path
        d="M 6 12.75 L 10.5 8.25 L 15 12.75 L 10.5 17.25 Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M 3 21 H 6.75 M 14.25 21 H 21" />
    </Glyph>
  );
}

// Pipette: glass tube with a sharp nose and a solid rubber bulb.
export function GlyphPicker(props) {
  return (
    <Glyph {...props}>
      <path d="M 3.75 20.25 L 5.25 15.75 L 13.5 7.5 M 3.75 20.25 L 8.25 18.75 L 16.5 10.5" />
      <circle cx="17.25" cy="6.75" r="3.75" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Cursor arrow with a tail, entirely solid.
export function GlyphPointer(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 6 3 L 6 18 L 9.75 14.25 L 12.75 20.25 L 15.75 18.75 L 12.75 12.75 L 18.75 12.75 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Map pin teardrop with a solid dot in the centre.
export function GlyphPin(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 12 21
          C 9 17.25 5.25 14.25 5.25 9.75
          A 6.75 6.75 0 0 1 12 3
          A 6.75 6.75 0 0 1 18.75 9.75
          C 18.75 14.25 15 17.25 12 21 Z"
      />
      <circle cx="12" cy="9.75" r="2.25" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Circle cut open by a solid square sitting over its lower right.
export function GlyphShapes(props) {
  return (
    <Glyph {...props}>
      <path d="M 10.5 18 A 7.5 7.5 0 0 1 3 10.5 A 7.5 7.5 0 0 1 10.5 3 A 7.5 7.5 0 0 1 18 10.5" />
      <rect
        x="12.75"
        y="12.75"
        width="8.25"
        height="8.25"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Big solid sun disc with four short diagonal rays.
export function GlyphSun(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="4.5" fill="currentColor" stroke="none" />
      <path
        d="M 17.25 6.75 L 20.25 3.75 M 6.75 6.75 L 3.75 3.75
          M 6.75 17.25 L 3.75 20.25 M 17.25 17.25 L 20.25 20.25"
      />
    </Glyph>
  );
}

// Isometric cube whose lit top face is solid.
export function GlyphCube(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 12 3 L 19.5 7.5 L 12 12 L 4.5 7.5 Z"
        fill="currentColor"
        stroke="none"
      />
      <path
        d="M 12 3 L 19.5 7.5 V 16.5 L 12 21 L 4.5 16.5 V 7.5 Z
          M 4.5 7.5 L 12 12 L 19.5 7.5 M 12 12 V 21"
      />
    </Glyph>
  );
}

// Bullseye: two rings around a solid centre.
export function GlyphTarget(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5.25" />
      <circle cx="12" cy="12" r="2.25" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Solid near mountain in front of an outlined distant ridge.
export function GlyphRelief(props) {
  return (
    <Glyph {...props}>
      <path d="M 11.25 10.5 L 14.25 5.25 L 17.25 11.25 L 19.5 8.25 L 21 10.5" />
      <path
        d="M 3 19.5 L 9.75 8.25 L 16.5 19.5 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Square sticker with a peeled corner; the folded flap is solid.
export function GlyphSticker(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 15 21 H 4.5 A 1.5 1.5 0 0 1 3 19.5 V 4.5 A 1.5 1.5 0 0 1 4.5 3
          H 19.5 A 1.5 1.5 0 0 1 21 4.5 V 15 Z"
      />
      <path
        d="M 21 15 L 15 21 L 15 16.5 Q 15 15 16.5 15 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Two corner arrows pushed apart along the diagonal.
export function GlyphExpand(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 14.25 3.75 H 20.25 V 9.75 M 20.25 3.75 L 13.5 10.5
          M 9.75 20.25 H 3.75 V 14.25 M 3.75 20.25 L 10.5 13.5"
      />
    </Glyph>
  );
}

// Two rails with sliders: one outlined, one solid.
export function GlyphSliders(props) {
  return (
    <Glyph {...props}>
      <path d="M 3 7.5 H 12 M 16.5 7.5 H 21 M 3 16.5 H 6.75 M 12.75 16.5 H 21" />
      <circle cx="14.25" cy="7.5" r="2.25" />
      <circle cx="9.75" cy="16.5" r="3" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Unfolded map of three zigzag panels; the middle panel is solid.
export function GlyphMap(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 9 3.75 L 15 6 V 20.25 L 9 18 Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M 3 6 L 9 3.75 L 15 6 L 21 3.75 V 18 L 15 20.25 L 9 18 L 3 20.25 Z M 9 3.75 V 18 M 15 6 V 20.25" />
    </Glyph>
  );
}

// Camera body with a viewfinder bump and a lens ring around a solid centre.
export function GlyphCamera(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="7.5" width="18" height="12" rx="1.5" />
      <path d="M 8.25 7.5 L 9.75 4.5 H 14.25 L 15.75 7.5" />
      <circle cx="12" cy="13.5" r="3.75" />
      <circle cx="12" cy="13.5" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Magic wand with a solid four-point spark at the tip and a small plus spark.
export function GlyphWand(props) {
  return (
    <Glyph {...props}>
      <path d="M 3.75 20.25 L 13.5 10.5 M 6.75 4.5 V 9 M 4.5 6.75 H 9" />
      <path
        d="M 16.5 3 Q 16.5 7.5 21 7.5 Q 16.5 7.5 16.5 12 Q 16.5 7.5 12 7.5 Q 16.5 7.5 16.5 3 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Circle whose right half is filled.
export function GlyphContrast(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M 12 3 A 9 9 0 0 1 12 21 Z" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Irregular outlined polygon with a solid point placed on one corner.
export function GlyphPolygon(props) {
  return (
    <Glyph {...props}>
      <polygon points="3.75,9.75 9,3.75 14.25,8.25 19.5,5.25 18.75,16.5 11.25,20.25 4.5,16.5" />
      <circle cx="19.5" cy="5.25" r="2.25" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Flat house-painter brush: handle, ferrule and wide solid bristles.
export function GlyphBroadBrush(props) {
  return (
    <Glyph {...props}>
      <path d="M 12 3 V 8.25" />
      <rect x="6.75" y="8.25" width="10.5" height="4.5" rx="1.5" />
      <path
        d="M 6.75 12.75 H 17.25 L 18.75 19.5 Q 18.75 21 17.25 21 H 6.75 Q 5.25 21 5.25 19.5 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Solid wedge and its outlined mirror across a dashed axis.
export function GlyphFlip(props) {
  return (
    <Glyph {...props}>
      <path d="M 12 3 V 6 M 12 10.5 V 13.5 M 12 18 V 21" />
      <path d="M 9 5.25 V 18.75 H 3.75 Z" fill="currentColor" stroke="none" />
      <path d="M 15 5.25 V 18.75 H 20.25 Z" />
    </Glyph>
  );
}

// Two small boxes touching at a corner, held inside one frame.
export function GlyphGroup(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="3" width="18" height="18" rx="1.5" />
      <rect x="6.75" y="6.75" width="5.25" height="5.25" rx="1.5" />
      <rect x="12" y="12" width="5.25" height="5.25" rx="1.5" />
    </Glyph>
  );
}

// Frame reduced to four corner brackets with a slash through it.
export function GlyphUngroup(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 8.25 3 H 4.5 Q 3 3 3 4.5 V 8.25 M 15.75 3 H 19.5 Q 21 3 21 4.5 V 8.25
          M 3 15.75 V 19.5 Q 3 21 4.5 21 H 8.25 M 21 15.75 V 19.5 Q 21 21 19.5 21 H 15.75
          M 8.25 15.75 L 15.75 8.25"
      />
    </Glyph>
  );
}

// Pen nib with a centre slit and a solid breather hole.
export function GlyphPenNib(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 12 21 L 6.75 12
          C 5.25 9.75 5.25 6.75 6.75 3.75 H 17.25
          C 18.75 6.75 18.75 9.75 17.25 12 Z"
      />
      <path d="M 12 21 V 12.75" />
      <circle cx="12" cy="10.5" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Pencil on the diagonal with a solid graphite tip and the wavy line it draws.
export function GlyphPencilLine(props) {
  return (
    <Glyph {...props}>
      <path d="M 4.5 18 L 7.5 12 L 16.5 3 L 19.5 6 L 10.5 15 Z" />
      <path
        d="M 4.5 18 L 6.75 13.5 L 9 15.75 Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M 4.5 18 Q 7.5 21 10.5 19.5 Q 13.5 18 16.5 19.5 Q 19.5 21 21 19.5" />
    </Glyph>
  );
}

// Two interlocking corner marks of a crop frame.
export function GlyphCrop(props) {
  return (
    <Glyph {...props}>
      <path d="M 7.5 3 V 16.5 H 21 M 3 7.5 H 16.5 V 21" />
    </Glyph>
  );
}

// Two overlapping circles with the shared lens solid.
export function GlyphIntersect(props) {
  return (
    <Glyph {...props}>
      <circle cx="9.75" cy="12" r="6.75" />
      <circle cx="14.25" cy="12" r="6.75" />
      <path
        d="M 12 5.25 A 7.5 7.5 0 0 1 12 18.75 A 7.5 7.5 0 0 1 12 5.25 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Bubble cluster: a solid circle above two outlined ones.
export function GlyphRings(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="7.5" r="4.5" fill="currentColor" stroke="none" />
      <circle cx="6.75" cy="17.25" r="3.75" />
      <circle cx="17.25" cy="17.25" r="3.75" />
    </Glyph>
  );
}

// Broken line from a solid start dot to an open end ring.
export function GlyphSegments(props) {
  return (
    <Glyph {...props}>
      <circle cx="5.25" cy="17.25" r="2.25" fill="currentColor" stroke="none" />
      <path d="M 6.75 15 L 9.75 9.75 L 14.25 15.75 L 17.25 9" />
      <circle cx="18.75" cy="6.75" r="2.25" />
    </Glyph>
  );
}

// Scissors with crossed blades; the left finger ring is solid.
export function GlyphScissors(props) {
  return (
    <Glyph {...props}>
      <path d="M 9 14.25 L 17.25 3 M 15 14.25 L 6.75 3" />
      <circle cx="6.75" cy="17.25" r="3.75" fill="currentColor" stroke="none" />
      <circle cx="17.25" cy="17.25" r="3" />
    </Glyph>
  );
}

// Sniper scope: ring cut by a cross with a solid centre.
export function GlyphScope(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="7.5" />
      <path d="M 12 3 V 8.25 M 12 15.75 V 21 M 3 12 H 8.25 M 15.75 12 H 21" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Compass ring with a diamond needle whose north half is solid.
export function GlyphCompass(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M 16.5 7.5 L 14.25 14.25 L 7.5 16.5 L 9.75 9.75 Z" />
      <path
        d="M 16.5 7.5 L 14.25 14.25 L 9.75 9.75 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Push pin: solid round head and a tapering needle.
export function GlyphPinSimple(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="7.5" r="4.5" fill="currentColor" stroke="none" />
      <path d="M 11.25 12 L 12 21 L 12.75 12" />
    </Glyph>
  );
}

// Small teardrop pin with a solid dot, standing above a ground line.
export function GlyphPinLine(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 12 18
          C 9.75 15.75 6.75 13.5 6.75 8.25
          A 5.25 5.25 0 0 1 12 3
          A 5.25 5.25 0 0 1 17.25 8.25
          C 17.25 13.5 14.25 15.75 12 18 Z"
      />
      <circle cx="12" cy="8.25" r="1.5" fill="currentColor" stroke="none" />
      <path d="M 5.25 21 H 18.75" />
    </Glyph>
  );
}

// Small teardrop pin with a solid dot, standing inside an oval ring on the ground.
export function GlyphPinArea(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 12 18
          C 9.75 15.75 7.5 13.5 7.5 8.25
          A 4.5 4.5 0 0 1 12 3.75
          A 4.5 4.5 0 0 1 16.5 8.25
          C 16.5 13.5 14.25 15.75 12 18 Z"
      />
      <circle cx="12" cy="8.25" r="1.5" fill="currentColor" stroke="none" />
      <path d="M 6.75 15.75 Q 3 15.75 3 18 A 9 3 0 0 0 21 18 Q 21 15.75 17.25 15.75" />
    </Glyph>
  );
}

// Magnifier with a minus sign.
export function GlyphZoomOut(props) {
  return (
    <Glyph {...props}>
      <circle cx="10.5" cy="10.5" r="6.75" />
      <path d="M 15.75 15.75 L 21 21 M 7.5 10.5 H 13.5" />
    </Glyph>
  );
}

// Two corner arrows pulled in toward the centre.
export function GlyphCollapse(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 13.5 4.5 V 10.5 H 19.5 M 13.5 10.5 L 20.25 3.75
          M 10.5 19.5 V 13.5 H 4.5 M 10.5 13.5 L 3.75 20.25"
      />
    </Glyph>
  );
}

// Right arrow above a left arrow.
export function GlyphSwap(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 3.75 8.25 H 20.25 M 16.5 4.5 L 20.25 8.25 L 16.5 12
          M 20.25 15.75 H 3.75 M 7.5 12 L 3.75 15.75 L 7.5 19.5"
      />
    </Glyph>
  );
}

// Two branches joining into one trunk that ends in an arrowhead.
export function GlyphMerge(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 6.75 3.75 V 6.75 L 12 12 L 17.25 6.75 V 3.75
          M 12 12 V 20.25 M 8.25 16.5 L 12 20.25 L 15.75 16.5"
      />
    </Glyph>
  );
}

// Adhesive bandage laid on the diagonal with a solid pad.
export function GlyphBandage(props) {
  return (
    <Glyph {...props}>
      <path d="M 9 3 L 21 15 L 15 21 L 3 9 Z" />
      <path d="M 18.75 12.75 L 12.75 18.75 M 11.25 5.25 L 5.25 11.25" />
      <path
        d="M 12 9 L 15 12 L 12 15 L 9 12 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Open rope loop with a trailing tail.
export function GlyphLasso(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 12 14.25
          C 7.5 14.25 3 12 3 9
          C 3 6 7.5 3.75 12 3.75
          C 16.5 3.75 21 6 21 9
          C 21 12 16.5 14.25 12 14.25 Z"
      />
      <path d="M 9 14.25 Q 9 20.25 15.75 20.25" />
    </Glyph>
  );
}

// Dashed marquee rectangle built from four corner marks and two edge dashes.
export function GlyphSelection(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 3 9 V 5.25 H 6.75 M 17.25 5.25 H 21 V 9 M 3 15 V 18.75 H 6.75 M 17.25 18.75 H 21 V 15
          M 9.75 5.25 H 14.25 M 9.75 18.75 H 14.25"
      />
    </Glyph>
  );
}

// Clone stamp: round knob, short neck and a solid pad.
export function GlyphStamp(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="6.75" r="3.75" />
      <path d="M 12 10.5 V 15" />
      <rect
        x="3"
        y="15"
        width="18"
        height="6"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Tyre: outer wall, rim ring, three spokes and a solid hub.
export function GlyphTire(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5.25" />
      <path d="M 12 9.75 V 6.75 M 9.75 13.5 L 6.75 15 M 14.25 13.5 L 17.25 15" />
      <circle cx="12" cy="12" r="2.25" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Temple bank: solid pediment, four columns and a step.
export function GlyphBank(props) {
  return (
    <Glyph {...props}>
      <path d="M 12 3 L 21 8.25 H 3 Z" fill="currentColor" stroke="none" />
      <path
        d="M 5.25 11.25 V 17.25 M 9.75 11.25 V 17.25 M 14.25 11.25 V 17.25 M 18.75 11.25 V 17.25
          M 3 20.25 H 21"
      />
    </Glyph>
  );
}
