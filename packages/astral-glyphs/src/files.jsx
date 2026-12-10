import { Glyph } from "./Glyph.jsx";

/* A document with text on it. */
export function GlyphFileText(props) {
  return (
    <Glyph {...props}>
      <path d="M13.5 3 H6 A1.5 1.5 0 0 0 4.5 4.5 V19.5 A1.5 1.5 0 0 0 6 21 H18 A1.5 1.5 0 0 0 19.5 19.5 V9 Z" />
      <polygon
        points="13.5 3 13.5 9 19.5 9"
        fill="currentColor"
        stroke="none"
      />
      <path d="M8.25 13.5 H15.75 M8.25 17.25 H15.75" />
    </Glyph>
  );
}

/* An archive or a saved project. */
export function GlyphFileArchive(props) {
  return (
    <Glyph {...props}>
      <path d="M13.5 3 H6 A1.5 1.5 0 0 0 4.5 4.5 V19.5 A1.5 1.5 0 0 0 6 21 H18 A1.5 1.5 0 0 0 19.5 19.5 V9 Z" />
      <polygon
        points="13.5 3 13.5 9 19.5 9"
        fill="currentColor"
        stroke="none"
      />
      <path d="M9.75 3 V12 M8.25 6 H11.25 M8.25 9 H11.25" />
      <rect x="8.25" y="12" width="3" height="4.5" />
    </Glyph>
  );
}

/* A picture file picked from disk. */
export function GlyphFileImage(props) {
  return (
    <Glyph {...props}>
      <path d="M13.5 3 H6 A1.5 1.5 0 0 0 4.5 4.5 V19.5 A1.5 1.5 0 0 0 6 21 H18 A1.5 1.5 0 0 0 19.5 19.5 V9 Z" />
      <polygon
        points="13.5 3 13.5 9 19.5 9"
        fill="currentColor"
        stroke="none"
      />
      <polyline points="7.5 18 10.5 13.5 13.5 18" />
      <circle cx="15" cy="13.5" r="1.5" />
    </Glyph>
  );
}

/* A file of code or markup. */
export function GlyphFileCode(props) {
  return (
    <Glyph {...props}>
      <path d="M13.5 3 H6 A1.5 1.5 0 0 0 4.5 4.5 V19.5 A1.5 1.5 0 0 0 6 21 H18 A1.5 1.5 0 0 0 19.5 19.5 V9 Z" />
      <polygon
        points="13.5 3 13.5 9 19.5 9"
        fill="currentColor"
        stroke="none"
      />
      <path d="M10.5 12 L7.5 15 L10.5 18 M13.5 12 L16.5 15 L13.5 18" />
    </Glyph>
  );
}

/* Find the file you need. */
export function GlyphFileSearch(props) {
  return (
    <Glyph {...props}>
      <path d="M13.5 3 H6 A1.5 1.5 0 0 0 4.5 4.5 V19.5 A1.5 1.5 0 0 0 6 21 H18 A1.5 1.5 0 0 0 19.5 19.5 V9 Z" />
      <polygon
        points="13.5 3 13.5 9 19.5 9"
        fill="currentColor"
        stroke="none"
      />
      <circle cx="10.5" cy="13.5" r="2.25" />
      <line x1="12.75" y1="15.75" x2="15" y2="18" />
    </Glyph>
  );
}

/* Paste from the clipboard, enter by code. */
export function GlyphClipboard(props) {
  return (
    <Glyph {...props}>
      <path d="M8.25 5.25 H6 A1.5 1.5 0 0 0 4.5 6.75 V19.5 A1.5 1.5 0 0 0 6 21 H18 A1.5 1.5 0 0 0 19.5 19.5 V6.75 A1.5 1.5 0 0 0 18 5.25 H15.75" />
      <rect
        x="8.25"
        y="3"
        width="7.5"
        height="4.5"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
      <path d="M8.25 12 H15.75 M8.25 16.5 H13.5" />
    </Glyph>
  );
}

/* Write down or add a description. */
export function GlyphNote(props) {
  return (
    <Glyph {...props}>
      <path d="M16.5 9 V4.5 A1.5 1.5 0 0 0 15 3 H4.5 A1.5 1.5 0 0 0 3 4.5 V19.5 A1.5 1.5 0 0 0 4.5 21 H15 A1.5 1.5 0 0 0 16.5 19.5 V15" />
      <path d="M12 13.5 L18 7.5 L21 10.5 L15 16.5 Z" />
      <polygon
        points="11.25 17.25 15 16.5 12 13.5"
        fill="currentColor"
        stroke="none"
      />
      <path d="M6.75 8.25 H12.75 M6.75 12.75 H9.75" />
    </Glyph>
  );
}
