import { Glyph } from "./Glyph.jsx";

/* A disk drive: storage space and size. */
export function GlyphDrives(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="3" width="18" height="7.5" rx="1.5" />
      <rect x="3" y="13.5" width="18" height="7.5" rx="1.5" />
      <path
        d="M15 6.75 A1.5 1.5 0 0 1 18 6.75 A1.5 1.5 0 0 1 15 6.75 Z M15 17.25 A1.5 1.5 0 0 1 18 17.25 A1.5 1.5 0 0 1 15 17.25 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* A screen: the game interface. */
export function GlyphMonitor(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="3" width="18" height="12.75" rx="1.5" />
      <path d="M12 15.75 V20.25 M8.25 20.25 H15.75" />
    </Glyph>
  );
}

/* A desktop computer. */
export function GlyphDesktop(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="6" width="7.5" height="6.75" rx="1.5" />
      <path d="M6.75 12.75 V17.25 M3.75 17.25 H9.75" />
      <rect x="13.5" y="3" width="7.5" height="18" rx="1.5" />
      <circle cx="17.25" cy="7.5" r="1.5" fill="currentColor" stroke="none" />
      <line x1="15.75" y1="12.75" x2="18.75" y2="12.75" />
    </Glyph>
  );
}

/* A video card. */
export function GlyphGraphicsCard(props) {
  return (
    <Glyph {...props}>
      <polygon points="3 6.75 5.25 4.5 21 4.5 21 12.75 18.75 15 3 15" />
      <circle cx="8.25" cy="9.75" r="2.25" />
      <path d="M14.25 7.5 V12 M17.25 7.5 V12" />
      <path
        d="M4.5 18 H12 V21 H4.5 Z M14.25 18 H19.5 V21 H14.25 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* A laptop. */
export function GlyphLaptop(props) {
  return (
    <Glyph {...props}>
      <rect x="4.5" y="3" width="15" height="10.5" rx="1.5" />
      <rect
        x="3"
        y="17.25"
        width="18"
        height="3.75"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* A stick of RAM. */
export function GlyphMemory(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="5.25" width="18" height="10.5" rx="1.5" />
      <path
        d="M6 8.25 H10.5 V12.75 H6 Z M13.5 8.25 H18 V12.75 H13.5 Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M6 15.75 V18.75 M12 15.75 V18.75 M18 15.75 V18.75" />
    </Glyph>
  );
}

/* A processor. */
export function GlyphCpu(props) {
  return (
    <Glyph {...props}>
      <path d="M7.5 6 H9.75 V3 V6 H14.25 V3 V6 H16.5 A1.5 1.5 0 0 1 18 7.5 V9.75 H21 H18 V14.25 H21 H18 V16.5 A1.5 1.5 0 0 1 16.5 18 H14.25 V21 V18 H9.75 V21 V18 H7.5 A1.5 1.5 0 0 1 6 16.5 V14.25 H3 H6 V9.75 H3 H6 V7.5 A1.5 1.5 0 0 1 7.5 6 Z" />
      <rect
        x="9.75"
        y="9.75"
        width="4.5"
        height="4.5"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* A keyboard and hot keys. */
export function GlyphKeyboard(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="6" width="18" height="12" rx="1.5" />
      <path
        d="M6 8.25 H9 V11.25 H6 Z M10.5 8.25 H13.5 V11.25 H10.5 Z M15 8.25 H18 V11.25 H15 Z"
        fill="currentColor"
        stroke="none"
      />
      <line x1="6" y1="15" x2="18" y2="15" />
    </Glyph>
  );
}
