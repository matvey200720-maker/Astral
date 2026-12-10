import { Glyph } from "./Glyph.jsx";

/* A bare tick: selected, installed, switched on. */
export function GlyphCheck(props) {
  return (
    <Glyph {...props}>
      <polyline points="3.75 12.75 9 18 21 6" />
    </Glyph>
  );
}

/* A tick in a ring: the operation is done. */
export function GlyphSuccess(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <polyline points="8.25 12 10.5 14.25 15.75 9" />
    </Glyph>
  );
}

/* A starburst seal with a tick: the author is confirmed. */
export function GlyphVerified(props) {
  return (
    <Glyph {...props}>
      <polygon points="12 3 15 5.25 18.75 5.25 18.75 9 21 12 18.75 15 18.75 18.75 15 18.75 12 21 9 18.75 5.25 18.75 5.25 15 3 12 5.25 9 5.25 5.25 9 5.25" />
      <polyline points="8.25 12 10.5 14.25 15.75 9" />
    </Glyph>
  );
}

/* A caution triangle: go on, but carefully. */
export function GlyphWarning(props) {
  return (
    <Glyph {...props}>
      <polygon points="12 3.75 21 20.25 3 20.25" />
      <line x1="12" y1="9.75" x2="12" y2="12.75" />
      <circle cx="12" cy="16.5" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/* An open ring: work is in progress. */
export function GlyphSpinner(props) {
  return (
    <Glyph {...props}>
      <path d="M12 3 A9 9 0 0 1 21 12 A9 9 0 0 1 12 21 A9 9 0 0 1 3 12" />
    </Glyph>
  );
}

/* A heart: kept as a favourite. */
export function GlyphFavorite(props) {
  return (
    <Glyph {...props}>
      <path d="M12 6.75 A4.5 4.5 0 0 0 7.5 3.75 A4.5 4.5 0 0 0 3 8.25 A4.5 4.5 0 0 0 4.5 11.25 L12 20.25 L19.5 11.25 A4.5 4.5 0 0 0 21 8.25 A4.5 4.5 0 0 0 16.5 3.75 A4.5 4.5 0 0 0 12 6.75 Z" />
    </Glyph>
  );
}

/* A five-point star: a rating or a highlight. */
export function GlyphRating(props) {
  return (
    <Glyph {...props}>
      <polygon points="12 3 14.25 9 21 9.75 16.5 14.25 18 21 12 17.25 6 21 7.5 14.25 3 9.75 9.75 9" />
    </Glyph>
  );
}

/* An open eye: shown, visible. */
export function GlyphVisible(props) {
  return (
    <Glyph {...props}>
      <path d="M3 12 A10.5 10.5 0 0 1 21 12 A10.5 10.5 0 0 1 3 12 Z" />
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/* A crossed-out eye: hidden. */
export function GlyphHidden(props) {
  return (
    <Glyph {...props}>
      <path d="M3 12 A10.5 10.5 0 0 1 21 12 A10.5 10.5 0 0 1 3 12 Z" />
      <line x1="5.25" y1="3.75" x2="18.75" y2="20.25" />
    </Glyph>
  );
}

/* A closed padlock: locked, pinned. */
export function GlyphLock(props) {
  return (
    <Glyph {...props}>
      <rect x="4.5" y="10.5" width="15" height="10.5" rx="1.5" />
      <path d="M7.5 10.5 V7.5 A4.5 4.5 0 0 1 12 3 A4.5 4.5 0 0 1 16.5 7.5 V10.5" />
      <path
        d="M12 13.5 A1.5 1.5 0 0 1 13.5 15 L14.25 18 H9.75 L10.5 15 A1.5 1.5 0 0 1 12 13.5 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* A shield with a tick: files are protected and can be rolled back. */
export function GlyphSafeInstall(props) {
  return (
    <Glyph {...props}>
      <path d="M12 3 L19.5 5.25 V11.25 C19.5 16.5 16.5 19.5 12 21 C7.5 19.5 4.5 16.5 4.5 11.25 V5.25 Z" />
      <polyline points="8.25 11.25 10.5 13.5 15.75 8.25" />
    </Glyph>
  );
}

/* A cloud with arrows going up and down: synced. */
export function GlyphCloudSync(props) {
  return (
    <Glyph {...props}>
      <path d="M7.5 19.5 A4.5 4.5 0 0 1 3 15 A4.5 4.5 0 0 1 6 10.5 A6 6 0 0 1 12 4.5 A6 6 0 0 1 18 10.5 A4.5 4.5 0 0 1 21 15 A4.5 4.5 0 0 1 16.5 19.5 Z" />
      <path d="M8.25 11.25 V17.25 M6 15 L8.25 17.25 L10.5 15" />
      <path d="M15.75 18 V12 M13.5 14.25 L15.75 12 L18 14.25" />
    </Glyph>
  );
}

/* A round dial with a needle leaning right: speed. */
export function GlyphPerformance(props) {
  return (
    <Glyph {...props}>
      <path d="M3.75 18.75 A9 9 0 1 1 20.25 18.75 Z" />
      <line x1="12" y1="15" x2="16.5" y2="10.5" />
    </Glyph>
  );
}

/* A lightning bolt: fast, instant, a charge. */
export function GlyphQuickLaunch(props) {
  return (
    <Glyph {...props}>
      <polygon points="14.25 3 6 13.5 11.25 13.5 9.75 21 18 10.5 12.75 10.5" />
    </Glyph>
  );
}

/* A four-ray spark: the studio signature. */
export function GlyphAstralMark(props) {
  return (
    <Glyph {...props}>
      <polygon points="12 3 15 9 21 12 15 15 12 21 9 15 3 12 9 9" />
    </Glyph>
  );
}

/* A medal hanging on its ribbon: the editors choice. */
export function GlyphRecommended(props) {
  return (
    <Glyph {...props}>
      <polygon points="7.5 3 16.5 3 13.5 9 10.5 9" />
      <circle cx="12" cy="15" r="6" />
      <circle cx="12" cy="15" r="2.25" />
    </Glyph>
  );
}

/* One person: head and shoulders. */
export function GlyphUser(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="6.75" r="3.75" />
      <path d="M4.5 21 A7.5 7.5 0 0 1 19.5 21 Z" />
    </Glyph>
  );
}

/* Two people: a second one stands behind the first. */
export function GlyphUsers(props) {
  return (
    <Glyph {...props}>
      <circle cx="8.25" cy="8.25" r="3.75" />
      <path d="M3 21 A5.25 5.25 0 0 1 13.5 21 Z" />
      <path d="M14.25 4.5 A3.75 3.75 0 1 1 15 12" />
      <path d="M15.75 15.75 A5.25 5.25 0 0 1 21 21" />
    </Glyph>
  );
}
