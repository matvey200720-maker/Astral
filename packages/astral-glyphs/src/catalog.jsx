import { Glyph } from "./Glyph.jsx";

// Nine catalog sections. They stand in one column, so each reads at a glance and
// differs sharply from its neighbours: tiles, layers, a picture, a lamp, a tracer,
// a crosshair, level bars, a cartridge, a shirt. One solid part per glyph.

// Four tiles in a grid; the selected one (top left) is solid.
export function GlyphAll(props) {
  return (
    <Glyph {...props}>
      <rect
        x="3"
        y="3"
        width="7.5"
        height="7.5"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" />
    </Glyph>
  );
}

// A stack of three sheets seen from above; the top sheet is solid.
export function GlyphPacks(props) {
  return (
    <Glyph {...props}>
      <path
        d="M10.5 3.75 Q12 3 13.5 3.75 L19.5 6.75 Q21 7.5 19.5 8.25 L13.5 11.25 Q12 12 10.5 11.25 L4.5 8.25
           Q3 7.5 4.5 6.75 Z"
        fill="currentColor"
        stroke="none"
      />
      <polyline points="3 12 12 16.5 21 12" />
      <polyline points="3 16.5 12 21 21 16.5" />
    </Glyph>
  );
}

// A framed picture with rolling hills; the sun is solid.
export function GlyphRedux(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="4.5" width="18" height="15" rx="1.5" />
      <circle cx="15.75" cy="9.75" r="2.25" fill="currentColor" stroke="none" />
      <path d="M3 16.5 Q8.25 8.25 13.5 16.5 Q17.25 12.75 21 16.5" />
    </Glyph>
  );
}

// A street lamp: a post on a ground line, a short horn bent left, and a flat solid lamp hung below it.
export function GlyphImprovements(props) {
  return (
    <Glyph {...props}>
      <path d="M16.5 21 V8.25 Q16.5 4.5 12.75 4.5 H8.25 V7.5" />
      <line x1="13.5" y1="21" x2="19.5" y2="21" />
      <path
        d="M6.75 7.5 H9.75 Q12 7.5 12 9.75 L10.5 11.25 H6 L4.5 9.75 Q4.5 7.5 6.75 7.5 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// A tracer shot flying right: a solid round-nosed head, a long trail and a short echo.
export function GlyphEffects(props) {
  return (
    <Glyph {...props}>
      <path
        d="M14.25 8.25 H16.5 Q21 8.25 21 12 Q21 15.75 16.5 15.75 H14.25 Q13.5 15.75 13.5 15 V9 Q13.5 8.25 14.25 8.25 Z"
        fill="currentColor"
        stroke="none"
      />
      <line x1="3" y1="12" x2="10.5" y2="12" />
      <line x1="6" y1="16.5" x2="9.75" y2="16.5" />
    </Glyph>
  );
}

// A crosshair: a ring, four ticks crossing it, and a solid centre dot.
export function GlyphInterface(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="6" />
      <path d="M12 3 V8.25 M12 15.75 V21 M3 12 H8.25 M15.75 12 H21" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Five level bars of uneven height rising from one baseline: pure line, nothing solid.
export function GlyphSounds(props) {
  return (
    <Glyph {...props}>
      <path d="M4.5 20.25 V11.25 M8.25 20.25 V3.75 M12 20.25 V14.25 M15.75 20.25 V6.75 M19.5 20.25 V12" />
    </Glyph>
  );
}

// A cartridge laid at 45 degrees, nose up and right: an outlined bullet, a throat gap, a solid rimmed case.
export function GlyphSkins(props) {
  return (
    <Glyph {...props}>
      <path
        d="M13.5 6.75 L15 5.25 Q16.5 4.5 20.25 3.75 Q19.5 7.5 18.75 9 L17.25 10.5 Q16.5 11.25 15.75 10.5 L13.5 8.25
           Q12.75 7.5 13.5 6.75 Z"
      />
      <path
        d="M3.75 15.75 L8.25 20.25 Q9 21 9.75 20.25 L10.5 19.5 L9.75 18.75 L14.25 14.25 Q15 13.5 14.25 12.75
           L11.25 9.75 Q10.5 9 9.75 9.75 L5.25 14.25 L4.5 13.5 L3.75 14.25 Q3 15 3.75 15.75 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// A shirt seen from the front: shoulders, short sleeves and a solid collar.
export function GlyphClothing(props) {
  return (
    <Glyph {...props}>
      <path d="M9 3.75 L3.75 6 L3 10.5 L6.75 12 V20.25 H17.25 V12 L21 10.5 L20.25 6 L15 3.75" />
      <path d="M9 3.75 Q12 10.5 15 3.75 Z" fill="currentColor" stroke="none" />
    </Glyph>
  );
}
