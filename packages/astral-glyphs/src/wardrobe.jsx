import { Glyph } from "./Glyph.jsx";

/* A baseball cap in profile, the peak to the right. */
export function GlyphCap(props) {
  return (
    <Glyph {...props}>
      <path d="M3 16.5 V12 A7.5 7.5 0 0 1 14.25 6 V16.5 Z" />
      <polygon
        points="14.25 11.25 21 14.25 21 18 14.25 16.5"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* Spectacles seen from the front. */
export function GlyphGlasses(props) {
  return (
    <Glyph {...props}>
      <path d="M3 8.25 H10.5 V12 A3.75 3.75 0 0 1 3 12 Z" />
      <path d="M13.5 8.25 H21 V12 A3.75 3.75 0 0 1 13.5 12 Z" />
      <path d="M10.5 10.5 H13.5" />
    </Glyph>
  );
}

/* A handbag with a handle and a clasp. */
export function GlyphHandbag(props) {
  return (
    <Glyph {...props}>
      <path d="M7.5 9.75 V6.75 C7.5 2.25 16.5 2.25 16.5 6.75 V9.75" />
      <polygon points="5.25 9.75 18.75 9.75 21 20.25 3 20.25" />
      <rect
        x="9.75"
        y="9.75"
        width="4.5"
        height="3"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* Trousers seen from the front, legs apart. */
export function GlyphPants(props) {
  return (
    <Glyph {...props}>
      <rect
        x="6"
        y="3.75"
        width="12"
        height="3"
        fill="currentColor"
        stroke="none"
      />
      <path d="M6 6.75 L4.5 21 H9.75 L12 12 L14.25 21 H19.5 L18 6.75" />
    </Glyph>
  );
}

/* A laced trainer in profile, the toe to the right. */
export function GlyphSneaker(props) {
  return (
    <Glyph {...props}>
      <path d="M3.75 15 V6 H5.25 L7.5 8.25 L9 6 L16.5 9.75 L21 15 Z" />
      <path d="M12 7.5 L10.5 10.5 M15 9 L13.5 12" />
      <rect
        x="3"
        y="15"
        width="18"
        height="3.75"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* A coat hanger with its hook. */
export function GlyphHanger(props) {
  return (
    <Glyph {...props}>
      <path d="M12 12 V10.5 A2.25 2.25 0 1 1 14.25 8.25" />
      <polygon points="3 18.75 12 12 21 18.75" />
    </Glyph>
  );
}

/* A suitcase with a handle and two straps. */
export function GlyphSuitcase(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="7.5" width="18" height="13.5" rx="1.5" />
      <path d="M9 7.5 V3.75 H15 V7.5" />
      <path d="M8.25 11.25 V17.25 M15.75 11.25 V17.25" />
    </Glyph>
  );
}

/* A theatre mask with a smile. */
export function GlyphMask(props) {
  return (
    <Glyph {...props}>
      <path d="M3.75 6 Q12 3 20.25 6 V12 C20.25 17.25 16.5 21 12 21 C7.5 21 3.75 17.25 3.75 12 Z" />
      <path
        d="M5.25 12 L7.5 9 L9.75 12 Z M14.25 12 L16.5 9 L18.75 12 Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M8.25 15 Q12 18.75 15.75 15" />
    </Glyph>
  );
}

/* A face seen from the front: the brow as a bare line, the beard as the one solid mass along the jaw. */
export function GlyphBeard(props) {
  return (
    <Glyph {...props}>
      <path d="M4.5 10.5 C4.5 6 7.5 3 12 3 C16.5 3 19.5 6 19.5 10.5" />
      <path
        d="M4.5 10.5 L7.5 12 Q12 10.5 16.5 12 L19.5 10.5 C19.5 16.5 16.5 21 12 21 C7.5 21 4.5 16.5 4.5 10.5 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}
