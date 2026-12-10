import { Glyph } from "./Glyph.jsx";

/*
 * Symbols group: people, fights and signs.
 * Small pictograms that sit next to a label (sound presets, catalog rows, clothing targets,
 * group markers, editors) and must tell apart by silhouette alone at 16 px.
 * Every glyph is a contour plus at most one solid detail, drawn on the 0.75 grid.
 */

// Game controller from the front; the one button on the right is solid.
export function GlyphGamepad(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 6.75 5.25 H 17.25 Q 21 5.25 21 9 V 15.75 Q 21 18.75 18.75 18.75
           L 15.75 15.75 H 8.25 L 5.25 18.75 Q 3 18.75 3 15.75 V 9 Q 3 5.25 6.75 5.25 Z"
      />
      <path d="M 6 10.5 H 10.5 M 8.25 8.25 V 12.75" />
      <circle cx="15.75" cy="10.5" r="2.25" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Human skull from the front; the eye sockets are solid.
export function GlyphSkull(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 4.5 10.5 A 7.5 7.5 0 0 1 12 3 A 7.5 7.5 0 0 1 19.5 10.5 Q 19.5 14.25 16.5 15.75
           V 19.5 Q 16.5 21 15 21 H 9 Q 7.5 21 7.5 19.5 V 15.75 Q 4.5 14.25 4.5 10.5 Z"
      />
      <path
        d="M 6.75 11.25 Q 6.75 9.75 8.25 9.75 H 9 Q 10.5 9.75 10.5 11.25 V 12 Q 10.5 13.5 9 13.5
           H 8.25 Q 6.75 13.5 6.75 12 Z
           M 13.5 11.25 Q 13.5 9.75 15 9.75 H 15.75 Q 17.25 9.75 17.25 11.25 V 12 Q 17.25 13.5 15.75 13.5
           H 15 Q 13.5 13.5 13.5 12 Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M 10.5 18 V 21 M 13.5 18 V 21" />
    </Glyph>
  );
}

// Combat knife pointing up-right: wide blade, short guard, solid handle.
export function GlyphKnife(props) {
  return (
    <Glyph {...props}>
      <path d="M 9.75 12.75 L 19.5 3 Q 19.5 10.5 13.5 16.5 Z" />
      <path d="M 8.25 11.25 L 14.25 17.25" />
      <path
        d="M 9.75 12.75 L 12.75 15.75 L 8.25 20.25 Q 7.5 21 6.75 20.25 L 5.25 18.75 Q 4.5 18 5.25 17.25 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Long sword pointing up-right: slim blade, crossguard, grip and a solid pommel.
export function GlyphSword(props) {
  return (
    <Glyph {...props}>
      <path d="M 8.25 12.75 L 21 3 L 11.25 15.75 Z" />
      <path d="M 7.5 12 L 12 16.5 M 6.75 17.25 L 9.75 14.25" />
      <circle cx="5.25" cy="18.75" r="2.25" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Round bomb with a stubby cap and a short fuse that ends in a solid spark.
export function GlyphBomb(props) {
  return (
    <Glyph {...props}>
      <circle cx="10.5" cy="14.25" r="6.75" />
      <polyline points="8.25,8.25 8.25,6 12.75,6 12.75,8.25" />
      <path d="M 10.5 6 Q 12 3.75 15.75 5.25" />
      <path
        d="M 18 3 Q 18.75 5.25 21 6 Q 18.75 6.75 18 9 Q 17.25 6.75 15 6 Q 17.25 5.25 18 3 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Clenched fist seen from the front: four knuckles on top, the thumb across; pure line.
export function GlyphFist(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 4.5 8.25 C 4.5 3.75 8.25 3.75 8.25 8.25 C 8.25 3.75 12 3.75 12 8.25
           C 12 3.75 15.75 3.75 15.75 8.25 C 15.75 3.75 19.5 3.75 19.5 8.25
           V 15.75 Q 19.5 21 15.75 21 H 8.25 Q 4.5 21 4.5 15.75 Z"
      />
      <path d="M 8.25 8.25 V 12.75 M 12 8.25 V 12.75 M 15.75 8.25 V 12.75" />
      <path d="M 4.5 12.75 H 14.25 Q 15.75 12.75 15.75 14.25 V 15.75 Q 15.75 17.25 14.25 17.25 H 4.5" />
    </Glyph>
  );
}

// Open palm: four rounded fingers up and a thumb out to the left; pure line.
export function GlyphPalm(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 21 15.75 V 9.75 C 21 7.5 17.25 7.5 17.25 9.75 V 7.5 C 17.25 5.25 13.5 5.25 13.5 7.5
           V 6 C 13.5 3.75 9.75 3.75 9.75 6 V 8.25 C 9.75 6 6 6 6 8.25 V 13.5 L 4.5 12
           A 1.5 1.5 0 0 0 3 13.5 L 7.5 18 L 10.5 21 H 18 L 21 18 Z"
      />
      <path d="M 17.25 9.75 V 13.5 M 13.5 7.5 V 13.5 M 9.75 6 V 13.5" />
    </Glyph>
  );
}

// Walking figure from the side; the head is solid.
export function GlyphWalk(props) {
  return (
    <Glyph {...props}>
      <circle cx="13.5" cy="5.25" r="2.25" fill="currentColor" stroke="none" />
      <path
        d="M 12.75 9 L 11.25 14.25 L 14.25 17.25 L 15.75 21
           M 11.25 14.25 L 9.75 17.25 L 6.75 21
           M 9 13.5 L 12.75 9.75 L 17.25 13.5"
      />
    </Glyph>
  );
}

// Medical face mask: a long pad with ear loops and pleats across the centre; pure line.
export function GlyphFaceMask(props) {
  return (
    <Glyph {...props}>
      <rect x="6" y="6.75" width="12" height="10.5" rx="1.5" />
      <path
        d="M 6 9 Q 3 9 3 11.25 Q 3 13.5 6 13.5
           M 18 9 Q 21 9 21 11.25 Q 21 13.5 18 13.5
           M 9 10.5 H 15 M 9 13.5 H 15"
      />
    </Glyph>
  );
}

// Stethoscope: two ear tubes joining into one hose that ends in a solid chest disc.
export function GlyphStethoscope(props) {
  return (
    <Glyph {...props}>
      <path d="M 5.25 3.75 V 8.25 Q 5.25 12.75 10.5 12.75 Q 15.75 12.75 15.75 8.25 V 3.75" />
      <path d="M 10.5 12.75 V 15 Q 10.5 18.75 15.75 18.75" />
      <circle
        cx="18.75"
        cy="18.75"
        r="2.25"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Heart outline with a pulse line running through it; pure line.
export function GlyphHeartbeat(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 12 20.25 C 8.25 17.25 3 13.5 3 8.25 C 3 5.25 5.25 3.75 7.5 3.75 C 9.75 3.75 11.25 5.25 12 6.75
           C 12.75 5.25 14.25 3.75 16.5 3.75 C 18.75 3.75 21 5.25 21 8.25 C 21 13.5 15.75 17.25 12 20.25 Z"
      />
      <polyline points="6,12 8.25,12 9.75,15 12,9.75 13.5,12 18,12" />
    </Glyph>
  );
}

// Plain cardiogram: flat line with one tall spike; pure line.
export function GlyphPulse(props) {
  return (
    <Glyph {...props}>
      <polyline points="3,13.5 8.25,13.5 11.25,3.75 14.25,18.75 15.75,13.5 21,13.5" />
    </Glyph>
  );
}

// Robot head: boxy skull, antenna, slit mouth, solid square eyes.
export function GlyphRobot(props) {
  return (
    <Glyph {...props}>
      <rect x="4.5" y="9" width="15" height="12" rx="1.5" />
      <line x1="12" y1="3.75" x2="12" y2="9" />
      <path
        d="M 6.75 12 Q 6.75 11.25 7.5 11.25 H 9.75 Q 10.5 11.25 10.5 12 V 14.25 Q 10.5 15 9.75 15
           H 7.5 Q 6.75 15 6.75 14.25 Z
           M 13.5 12 Q 13.5 11.25 14.25 11.25 H 16.5 Q 17.25 11.25 17.25 12 V 14.25 Q 17.25 15 16.5 15
           H 14.25 Q 13.5 15 13.5 14.25 Z"
        fill="currentColor"
        stroke="none"
      />
      <line x1="8.25" y1="18" x2="15.75" y2="18" />
    </Glyph>
  );
}

// Alien head: big dome tapering to the chin, slanted solid eyes, small mouth.
export function GlyphAlien(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 12 3 C 7.5 3 3 6 3 10.5 C 3 14.25 7.5 18.75 10.5 20.25 Q 12 21 13.5 20.25
           C 16.5 18.75 21 14.25 21 10.5 C 21 6 16.5 3 12 3 Z"
      />
      <path
        d="M 6 13.5 Q 6.75 9 10.5 10.5 Q 9.75 15 6 13.5 Z
           M 18 13.5 Q 17.25 9 13.5 10.5 Q 14.25 15 18 13.5 Z"
        fill="currentColor"
        stroke="none"
      />
      <line x1="10.5" y1="17.25" x2="13.5" y2="17.25" />
    </Glyph>
  );
}

// Butterfly from above: two pairs of wings, body and antennae; pure line.
export function GlyphButterfly(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 12 12 C 13.5 9 15.75 5.25 18.75 5.25 C 20.25 5.25 21 6.75 21 8.25 C 21 10.5 16.5 12 12 12
           C 10.5 9 8.25 5.25 5.25 5.25 C 3.75 5.25 3 6.75 3 8.25 C 3 10.5 7.5 12 12 12
           L 12 14.25
           C 15 12.75 19.5 13.5 19.5 16.5 C 19.5 19.5 15.75 20.25 14.25 18.75 C 13.5 18 12.75 16.5 12 14.25
           C 9 12.75 4.5 13.5 4.5 16.5 C 4.5 19.5 8.25 20.25 9.75 18.75 C 10.5 18 11.25 16.5 12 14.25"
      />
      <path d="M 9.75 3.75 L 12 8.25 L 14.25 3.75 M 12 8.25 V 18.75" />
    </Glyph>
  );
}

// Ghost sheet with a domed top and a ragged hem; the eyes are solid.
export function GlyphGhost(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 4.5 21 V 10.5 A 7.5 7.5 0 0 1 12 3 A 7.5 7.5 0 0 1 19.5 10.5 V 21
           L 15.75 18.75 L 12 21 L 8.25 18.75 Z"
      />
      <path
        d="M 7.5 10.5 A 1.5 1.5 0 0 1 10.5 10.5 V 12 A 1.5 1.5 0 0 1 7.5 12 Z
           M 13.5 10.5 A 1.5 1.5 0 0 1 16.5 10.5 V 12 A 1.5 1.5 0 0 1 13.5 12 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Knocked-out face: round head, cross eyes, a solid round mouth.
export function GlyphKnockedOut(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M 6.75 8.25 L 10.5 12 M 10.5 8.25 L 6.75 12 M 13.5 8.25 L 17.25 12 M 17.25 8.25 L 13.5 12" />
      <circle cx="12" cy="16.5" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Cut gem seen from the front: the crown band on top is solid, the pavilion has facets.
export function GlyphDiamond(props) {
  return (
    <Glyph {...props}>
      <path d="M 6.75 3.75 H 17.25 L 21 9 L 12 21 L 3 9 Z" />
      <path
        d="M 6.75 3.75 H 17.25 L 21 9 H 3 Z"
        fill="currentColor"
        stroke="none"
      />
      <polyline points="9,9 12,21 15,9" />
    </Glyph>
  );
}

// Die showing five: a rounded square with five solid pips.
export function GlyphDice(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="3" width="18" height="18" rx="1.5" />
      <path
        d="M 6 7.5 A 1.5 1.5 0 1 1 9 7.5 A 1.5 1.5 0 1 1 6 7.5 Z
           M 15 7.5 A 1.5 1.5 0 1 1 18 7.5 A 1.5 1.5 0 1 1 15 7.5 Z
           M 10.5 12 A 1.5 1.5 0 1 1 13.5 12 A 1.5 1.5 0 1 1 10.5 12 Z
           M 6 16.5 A 1.5 1.5 0 1 1 9 16.5 A 1.5 1.5 0 1 1 6 16.5 Z
           M 15 16.5 A 1.5 1.5 0 1 1 18 16.5 A 1.5 1.5 0 1 1 15 16.5 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Bone: a thin shaft with two lumps at each end; pure line.
export function GlyphBone(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 7.5 10.5 H 16.5 C 16.5 8.25 18 6.75 19.5 6.75 C 21 6.75 21 9.75 19.5 12
           C 21 14.25 21 17.25 19.5 17.25 C 18 17.25 16.5 15.75 16.5 13.5 H 7.5
           C 7.5 15.75 6 17.25 4.5 17.25 C 3 17.25 3 14.25 4.5 12 C 3 9.75 3 6.75 4.5 6.75
           C 6 6.75 7.5 8.25 7.5 10.5 Z"
      />
    </Glyph>
  );
}

// Baseball: a circle with two inward-bowing seams; pure line.
export function GlyphBaseball(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M 6.75 5.25 Q 11.25 12 6.75 18.75 M 17.25 5.25 Q 12.75 12 17.25 18.75" />
    </Glyph>
  );
}

// Scroll: a sheet with text lines between two rollers; the bottom roller is solid.
export function GlyphScroll(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="3" width="18" height="3" rx="1.5" />
      <path d="M 5.25 6 V 18 M 18.75 6 V 18 M 8.25 9.75 H 15.75 M 8.25 14.25 H 15.75" />
      <rect
        x="3"
        y="18"
        width="18"
        height="3"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Trophy cup with two handles and a stem; the base is solid.
export function GlyphTrophy(props) {
  return (
    <Glyph {...props}>
      <path d="M 6.75 3.75 V 7.5 Q 6.75 13.5 12 13.5 Q 17.25 13.5 17.25 7.5 V 3.75 Z" />
      <path
        d="M 6.75 5.25 H 5.25 Q 3 5.25 3 7.5 Q 3 10.5 7.5 11.25
           M 17.25 5.25 H 18.75 Q 21 5.25 21 7.5 Q 21 10.5 16.5 11.25"
      />
      <line x1="12" y1="13.5" x2="12" y2="17.25" />
      <rect
        x="6.75"
        y="17.25"
        width="10.5"
        height="3.75"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Medal: a notched ribbon over a round disc whose centre is solid.
export function GlyphMedal(props) {
  return (
    <Glyph {...props}>
      <path d="M 6.75 3.75 H 10.5 L 12 6.75 L 13.5 3.75 H 17.25 L 12 11.25 Z" />
      <circle cx="12" cy="15.75" r="5.25" />
      <circle cx="12" cy="15.75" r="2.25" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Gift box: a lid, a body and a ribbon, with a solid bow on top.
export function GlyphGift(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="9" width="18" height="3.75" rx="1.5" />
      <path d="M 5.25 12.75 V 19.5 Q 5.25 21 6.75 21 H 17.25 Q 18.75 21 18.75 19.5 V 12.75" />
      <line x1="12" y1="9" x2="12" y2="21" />
      <path
        d="M 12 9 Q 5.25 9 6 5.25 Q 6.75 3 9 3.75 Q 12 4.5 12 9 Z
           M 12 9 Q 18.75 9 18 5.25 Q 17.25 3 15 3.75 Q 12 4.5 12 9 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Coin: an outer rim and an inner ring; pure line.
export function GlyphCoin(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5.25" />
    </Glyph>
  );
}

// Dollar sign: an S with a bar poking out above and below; pure line.
export function GlyphDollar(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 16.5 8.25 Q 16.5 6 12 6 Q 7.5 6 7.5 9 Q 7.5 12 12 12 Q 16.5 12 16.5 15
           Q 16.5 18 12 18 Q 7.5 18 7.5 15.75"
      />
      <path d="M 12 3 V 6 M 12 18 V 21" />
    </Glyph>
  );
}

// Price tag with a cut-off pointed end; the string hole is solid.
export function GlyphTag(props) {
  return (
    <Glyph {...props}>
      <path d="M 3 12 L 8.25 6.75 H 19.5 Q 21 6.75 21 8.25 V 15.75 Q 21 17.25 19.5 17.25 H 8.25 Z" />
      <circle cx="9.75" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Flag on a pole: the swallow-tail cloth is solid.
export function GlyphFlag(props) {
  return (
    <Glyph {...props}>
      <line x1="5.25" y1="3" x2="5.25" y2="21" />
      <path
        d="M 5.25 3.75 H 19.5 L 15.75 8.25 L 19.5 12.75 H 5.25 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Banner on a pole: a waving cloth with wavy top and bottom edges; pure line.
export function GlyphBanner(props) {
  return (
    <Glyph {...props}>
      <line x1="5.25" y1="3" x2="5.25" y2="21" />
      <path d="M 5.25 6 Q 8.25 2.25 12 6 Q 15.75 9.75 19.5 6 V 15 Q 15.75 18.75 12 15 Q 8.25 11.25 5.25 15 Z" />
    </Glyph>
  );
}
