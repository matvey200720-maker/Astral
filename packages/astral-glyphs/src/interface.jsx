import { Glyph } from "./Glyph.jsx";

/* A house: the home screen. */
export function GlyphHome(props) {
  return (
    <Glyph {...props}>
      <path d="M4.5 10.5 L12 3.75 L19.5 10.5 V20.25 H4.5 Z" />
      <rect
        x="9.75"
        y="13.5"
        width="4.5"
        height="6"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* A storefront of tiles: everything that can be installed. */
export function GlyphCatalog(props) {
  return (
    <Glyph {...props}>
      <rect
        x="3"
        y="3"
        width="6.75"
        height="6.75"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
      <rect x="14.25" y="3" width="6.75" height="6.75" rx="1.5" />
      <rect x="3" y="14.25" width="6.75" height="6.75" rx="1.5" />
      <rect x="14.25" y="14.25" width="6.75" height="6.75" rx="1.5" />
    </Glyph>
  );
}

/* A wrench: where things are assembled and tuned. */
export function GlyphWorkshop(props) {
  return (
    <Glyph {...props}>
      <path d="M17.25 3.75 A6 6 0 0 0 9.75 11.25 L3.75 17.25 A2.25 2.25 0 0 0 6.75 20.25 L12.75 14.25 A6 6 0 0 0 20.25 6.75 L17.25 9.75 L14.25 6.75 Z" />
    </Glyph>
  );
}

/* Books on a shelf: what you already have. */
export function GlyphLibrary(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="6" width="4.5" height="15" />
      <line x1="3" y1="10.5" x2="7.5" y2="10.5" />
      <rect
        x="10.5"
        y="3"
        width="4.5"
        height="18"
        fill="currentColor"
        stroke="none"
      />
      <polygon points="18 21 21 20.25 18 6.75 15 7.5" />
    </Glyph>
  );
}

/* A screen with a lit lamp: in-game picture quality. */
export function GlyphGraphics(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="3" width="18" height="12.75" rx="1.5" />
      <path d="M12 15.75 V20.25 M8.25 20.25 H15.75" />
      <circle cx="15" cy="9" r="3" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/* A stack of layers: a build of parts. */
export function GlyphLayers(props) {
  return (
    <Glyph {...props}>
      <polygon
        points="12 3 21 7.5 12 12 3 7.5"
        fill="currentColor"
        stroke="none"
      />
      <path d="M3 12 L12 16.5 L21 12 M3 16.5 L12 21 L21 16.5" />
    </Glyph>
  );
}

/* Take or export: an arrow dropping into a tray. */
export function GlyphDownload(props) {
  return (
    <Glyph {...props}>
      <line x1="12" y1="3.75" x2="12" y2="11.25" />
      <polygon
        points="8.25 11.25 15.75 11.25 12 15.75"
        fill="currentColor"
        stroke="none"
      />
      <polyline points="3.75 15.75 3.75 20.25 20.25 20.25 20.25 15.75" />
    </Glyph>
  );
}

/* Add your own: an arrow rising out of a tray. */
export function GlyphUpload(props) {
  return (
    <Glyph {...props}>
      <polygon
        points="8.25 8.25 15.75 8.25 12 3.75"
        fill="currentColor"
        stroke="none"
      />
      <line x1="12" y1="8.25" x2="12" y2="16.5" />
      <polyline points="3.75 15.75 3.75 20.25 20.25 20.25 20.25 15.75" />
    </Glyph>
  );
}

/* A nut: program settings. */
export function GlyphSettings(props) {
  return (
    <Glyph {...props}>
      <polygon points="12 3 19.5 7.5 19.5 16.5 12 21 4.5 16.5 4.5 7.5" />
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/* Go on: a plain arrow pointing right. */
export function GlyphArrow(props) {
  return (
    <Glyph {...props}>
      <line x1="3.75" y1="12" x2="20.25" y2="12" />
      <polyline points="14.25 6 20.25 12 14.25 18" />
    </Glyph>
  );
}

/* @compact A row pointer: expand or step on. */
export function GlyphCaret(props) {
  return (
    <Glyph {...props}>
      <polyline points="9 6 15 12 9 18" />
    </Glyph>
  );
}

/* @compact Add or create something new. */
export function GlyphPlus(props) {
  return (
    <Glyph {...props}>
      <line x1="12" y1="5.25" x2="12" y2="18.75" />
      <line x1="5.25" y1="12" x2="18.75" y2="12" />
    </Glyph>
  );
}

/* @compact Close, dismiss, clear. */
export function GlyphClose(props) {
  return (
    <Glyph {...props}>
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </Glyph>
  );
}

/* Delete or take out of the game. */
export function GlyphTrash(props) {
  return (
    <Glyph {...props}>
      <path d="M3.75 6 H20.25 M9.75 6 V3 H14.25 V6" />
      <path d="M6 6 L6.75 21 H17.25 L18 6" />
      <path d="M9.75 10.5 V16.5 M14.25 10.5 V16.5" />
    </Glyph>
  );
}

/* Edit, rename, adjust. */
export function GlyphPencil(props) {
  return (
    <Glyph {...props}>
      <path d="M5.25 14.25 L15.75 3.75 L20.25 8.25 L9.75 18.75 Z" />
      <polygon
        points="3.75 20.25 9.75 18.75 5.25 14.25"
        fill="currentColor"
        stroke="none"
      />
      <line x1="12.75" y1="6.75" x2="17.25" y2="11.25" />
    </Glyph>
  );
}

/* Duplicate: two sheets, one behind the other. */
export function GlyphCopy(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="8.25" width="12" height="12.75" rx="1.5" />
      <path d="M8.25 8.25 V4.5 A1.5 1.5 0 0 1 9.75 3 H19.5 A1.5 1.5 0 0 1 21 4.5 V14.25 A1.5 1.5 0 0 1 19.5 15.75 H15" />
    </Glyph>
  );
}

/* A folder on disk. */
export function GlyphFolder(props) {
  return (
    <Glyph {...props}>
      <path d="M3 6 A1.5 1.5 0 0 1 4.5 4.5 H9.75 L12 7.5 H19.5 A1.5 1.5 0 0 1 21 9 V18.75 A1.5 1.5 0 0 1 19.5 20.25 H4.5 A1.5 1.5 0 0 1 3 18.75 Z" />
    </Glyph>
  );
}

/* Find: a magnifying glass. */
export function GlyphSearch(props) {
  return (
    <Glyph {...props}>
      <circle cx="10.5" cy="10.5" r="7.5" />
      <line x1="15.75" y1="15.75" x2="21" y2="21" />
    </Glyph>
  );
}

/* More actions: an ellipsis. */
export function GlyphMore(props) {
  return (
    <Glyph {...props}>
      <path
        d="M3 12 A2.25 2.25 0 0 1 7.5 12 A2.25 2.25 0 0 1 3 12 Z M9.75 12 A2.25 2.25 0 0 1 14.25 12 A2.25 2.25 0 0 1 9.75 12 Z M16.5 12 A2.25 2.25 0 0 1 21 12 A2.25 2.25 0 0 1 16.5 12 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* Step back or reset; mirrored it means redo. */
export function GlyphUndo(props) {
  return (
    <Glyph {...props}>
      <path d="M3.75 9 H14.25 A6 6 0 0 1 14.25 21 H8.25" />
      <polyline points="9.75 3 3.75 9 9.75 15" />
    </Glyph>
  );
}

/* A hint for the section. */
export function GlyphHelp(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.75 9 A2.25 2.25 0 0 1 14.25 9 C14.25 11.25 12 11.25 12 12.75" />
      <circle cx="12" cy="16.5" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/* A note for your information. */
export function GlyphInfo(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="8.25" r="1.5" fill="currentColor" stroke="none" />
      <line x1="12" y1="12" x2="12" y2="16.5" />
    </Glyph>
  );
}

/* An error or failure. */
export function GlyphAlert(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <line x1="12" y1="6.75" x2="12" y2="12" />
      <circle cx="12" cy="15.75" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/* Start playback. */
export function GlyphPlay(props) {
  return (
    <Glyph {...props}>
      <polygon
        points="7.5 3.75 20.25 12 7.5 20.25"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* Pause playback. */
export function GlyphPause(props) {
  return (
    <Glyph {...props}>
      <path
        d="M6 3.75 H9.75 V20.25 H6 Z M14.25 3.75 H18 V20.25 H14.25 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* Open outside Astral. */
export function GlyphExternal(props) {
  return (
    <Glyph {...props}>
      <path d="M12 6 H4.5 A1.5 1.5 0 0 0 3 7.5 V19.5 A1.5 1.5 0 0 0 4.5 21 H16.5 A1.5 1.5 0 0 0 18 19.5 V12" />
      <line x1="12" y1="12" x2="21" y2="3" />
      <polyline points="15 3 21 3 21 9" />
    </Glyph>
  );
}

/* Save the project. */
export function GlyphSave(props) {
  return (
    <Glyph {...props}>
      <path d="M6.75 3 H4.5 A1.5 1.5 0 0 0 3 4.5 V19.5 A1.5 1.5 0 0 0 4.5 21 H19.5 A1.5 1.5 0 0 0 21 19.5 V7.5 L16.5 3 H14.25" />
      <rect
        x="6.75"
        y="3"
        width="7.5"
        height="5.25"
        fill="currentColor"
        stroke="none"
      />
      <path d="M6.75 21 V14.25 H17.25 V21" />
    </Glyph>
  );
}

/* A pack, a parcel, and the empty state. */
export function GlyphPackage(props) {
  return (
    <Glyph {...props}>
      <polygon
        points="3 9.75 6.75 3.75 21 3.75 17.25 9.75"
        fill="currentColor"
        stroke="none"
      />
      <path d="M3 9.75 V19.5 A1.5 1.5 0 0 0 4.5 21 H17.25 V9.75" />
      <path d="M21 3.75 V15 L17.25 21" />
      <line x1="10.5" y1="9.75" x2="10.5" y2="14.25" />
    </Glyph>
  );
}

/* Effects and shine. */
export function GlyphSparkle(props) {
  return (
    <Glyph {...props}>
      <path
        d="M10.5 6 Q12.75 11.25 18 13.5 Q12.75 15.75 10.5 21 Q8.25 15.75 3 13.5 Q8.25 11.25 10.5 6 Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M18.75 3 V7.5 M16.5 5.25 H21" />
    </Glyph>
  );
}

/* Share a work code. */
export function GlyphShare(props) {
  return (
    <Glyph {...props}>
      <circle cx="6" cy="12" r="2.25" fill="currentColor" stroke="none" />
      <circle cx="18" cy="5.25" r="2.25" />
      <circle cx="18" cy="18.75" r="2.25" />
      <line x1="8.25" y1="10.5" x2="15.75" y2="6.75" />
      <line x1="8.25" y1="13.5" x2="15.75" y2="17.25" />
    </Glyph>
  );
}

/* A picture, a photo, a logo. */
export function GlyphImage(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="4.5" width="18" height="15" rx="1.5" />
      <circle cx="16.5" cy="8.25" r="1.5" fill="currentColor" stroke="none" />
      <polyline points="3 17.25 8.25 12 12.75 16.5 15.75 13.5 21 18" />
    </Glyph>
  );
}

/* Weapon, aim, shooting. */
export function GlyphCrosshair(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="5.25" />
      <path d="M12 3 V7.5 M12 16.5 V21" />
      <path d="M3 12 H7.5 M16.5 12 H21" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/* Before and after: a sharper frame. */
export function GlyphDlss(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="6.75" width="18" height="10.5" rx="1.5" />
      <path d="M7.5 6.75 V17.25 M3 12 H12" />
      <line x1="12" y1="6.75" x2="12" y2="17.25" />
      <path
        d="M16.5 9 Q17.25 11.25 19.5 12 Q17.25 12.75 16.5 15 Q15.75 12.75 13.5 12 Q15.75 11.25 16.5 9 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* A weapon model: size and material of the barrel. */
export function GlyphPistol(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="4.5" width="18" height="4.5" rx="1.5" />
      <polygon
        points="6 9 11.25 9 8.25 19.5 3 19.5"
        fill="currentColor"
        stroke="none"
      />
      <path d="M10.5 14.25 H14.25 A2.25 2.25 0 0 0 16.5 12 V9" />
    </Glyph>
  );
}
