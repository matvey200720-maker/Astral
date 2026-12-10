import { Glyph } from "./Glyph.jsx";

/* Refresh, restart, rebuild. */
export function GlyphRefresh(props) {
  return (
    <Glyph {...props}>
      <path d="M3 12 A9 9 0 0 1 18.75 6 M15.75 6 H18.75 V3" />
      <path d="M21 12 A9 9 0 0 1 5.25 18 M8.25 18 H5.25 V21" />
    </Glyph>
  );
}

/* Time: duration, time of day, waiting. */
export function GlyphClock(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 6.75 12 12 15.75 15.75" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/* History: go back to an earlier state. */
export function GlyphHistory(props) {
  return (
    <Glyph {...props}>
      <path d="M3 12 A9 9 0 0 0 12 21 A9 9 0 0 0 21 12 A9 9 0 0 0 12 3 A9 9 0 0 0 5.25 6 M8.25 6 H5.25 V3" />
      <polyline points="12 7.5 12 12 15.75 12" />
    </Glyph>
  );
}

/* Armor, protection, cover. */
export function GlyphShield(props) {
  return (
    <Glyph {...props}>
      <path d="M12 3 L20.25 6 V12.75 C20.25 17.25 16.5 19.5 12 21 C7.5 19.5 3.75 17.25 3.75 12.75 V6 Z" />
      <path
        d="M12 3 L20.25 6 V12.75 C20.25 17.25 16.5 19.5 12 21 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* A frame; an empty choice field. */
export function GlyphSquare(props) {
  return (
    <Glyph {...props}>
      <rect x="3.75" y="3.75" width="16.5" height="16.5" rx="1.5" />
    </Glyph>
  );
}

/* A circle shape or a dot marker. */
export function GlyphCircle(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
    </Glyph>
  );
}

/* Nothing of your own, as in the game. */
export function GlyphEmpty(props) {
  return (
    <Glyph {...props}>
      <path d="M20.25 15.75 A9 9 0 0 1 17.25 19.5 M12.75 21 A9 9 0 0 1 8.25 20.25 M4.5 17.25 A9 9 0 0 1 3 12.75 M3.75 8.25 A9 9 0 0 1 6.75 4.5 M11.25 3 A9 9 0 0 1 15.75 3.75 M19.5 6.75 A9 9 0 0 1 21 11.25" />
    </Glyph>
  );
}

/* Zoom in, closer. */
export function GlyphZoomIn(props) {
  return (
    <Glyph {...props}>
      <circle cx="10.5" cy="10.5" r="7.5" />
      <line x1="15.75" y1="15.75" x2="21" y2="21" />
      <path d="M10.5 7.5 V13.5 M7.5 10.5 H13.5" />
    </Glyph>
  );
}

/* Move, pan, drag. */
export function GlyphMove(props) {
  return (
    <Glyph {...props}>
      <path d="M12 3 V21 M3 12 H21" />
      <path d="M9 6 L12 3 L15 6 M9 18 L12 21 L15 18 M6 9 L3 12 L6 15 M18 9 L21 12 L18 15" />
    </Glyph>
  );
}

/* Shuffle, randomize. */
export function GlyphShuffle(props) {
  return (
    <Glyph {...props}>
      <path d="M3 6 H8.25 L15.75 18 H21" />
      <path d="M3 18 H8.25 L15.75 6 H21" />
      <path d="M18 3 L21 6 L18 9 M18 15 L21 18 L18 21" />
    </Glyph>
  );
}

/* A list of lines. */
export function GlyphList(props) {
  return (
    <Glyph {...props}>
      <path d="M9 6 H21 M9 12 H21 M9 18 H21" />
      <path
        d="M3 6 A1.5 1.5 0 0 1 6 6 A1.5 1.5 0 0 1 3 6 Z M3 12 A1.5 1.5 0 0 1 6 12 A1.5 1.5 0 0 1 3 12 Z M3 18 A1.5 1.5 0 0 1 6 18 A1.5 1.5 0 0 1 3 18 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* Horizontal layout: rows. */
export function GlyphRows(props) {
  return (
    <Glyph {...props}>
      <rect
        x="2.25"
        y="2.25"
        width="19.5"
        height="8.25"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
      <rect x="3" y="14.25" width="18" height="6.75" rx="1.5" />
    </Glyph>
  );
}

/* Vertical layout: columns. */
export function GlyphColumns(props) {
  return (
    <Glyph {...props}>
      <rect
        x="2.25"
        y="2.25"
        width="8.25"
        height="19.5"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
      <rect x="14.25" y="3" width="6.75" height="18" rx="1.5" />
    </Glyph>
  );
}

/* A grid layout. */
export function GlyphGrid(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="3" width="18" height="18" rx="1.5" />
      <path d="M9 3 V21 M15 3 V21 M3 9 H21 M3 15 H21" />
    </Glyph>
  );
}

/* Show or hide the side panel. */
export function GlyphSidebar(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="4.5" width="18" height="15" rx="1.5" />
      <path
        d="M9.75 3.75 H4.5 A2.25 2.25 0 0 0 2.25 6 V18 A2.25 2.25 0 0 0 4.5 20.25 H9.75 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* Sheets of pattern over the base. */
export function GlyphSheets(props) {
  return (
    <Glyph {...props}>
      <polygon
        points="12 3.75 21 9 12 14.25 3 9"
        fill="currentColor"
        stroke="none"
      />
      <path d="M3 13.5 L12 18.75 L21 13.5" />
    </Glyph>
  );
}

/* Refused, did not work. */
export function GlyphCrossCircle(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9 9 L15 15 M15 9 L9 15" />
    </Glyph>
  );
}

/* Take a part away, keep the whole. */
export function GlyphMinusCircle(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <line x1="8.25" y1="12" x2="15.75" y2="12" />
    </Glyph>
  );
}

/* Add; health. */
export function GlyphPlusCircle(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8.25 V15.75 M8.25 12 H15.75" />
    </Glyph>
  );
}

/* @compact Less, zoom out, collapse. */
export function GlyphMinus(props) {
  return (
    <Glyph {...props}>
      <line x1="5.25" y1="12" x2="18.75" y2="12" />
    </Glyph>
  );
}

/* Unlocked, unpinned. */
export function GlyphUnlock(props) {
  return (
    <Glyph {...props}>
      <rect x="4.5" y="10.5" width="15" height="10.5" rx="1.5" />
      <path d="M16.5 10.5 V7.5 A4.5 4.5 0 0 0 12 3 A4.5 4.5 0 0 0 7.5 7.5" />
      <path
        d="M12 13.5 A1.5 1.5 0 0 1 13.5 15 L14.25 18 H9.75 L10.5 15 A1.5 1.5 0 0 1 12 13.5 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* Forbidden, switched off. */
export function GlyphProhibit(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </Glyph>
  );
}

/* An emblem, a mark of distinction. */
export function GlyphBadge(props) {
  return (
    <Glyph {...props}>
      <path d="M15 5.25 A3 3 0 0 1 18.75 9 A3.75 3.75 0 0 1 20.25 12 A3.75 3.75 0 0 1 18.75 15 A3 3 0 0 1 15 18.75 A3.75 3.75 0 0 1 12 20.25 A3.75 3.75 0 0 1 9 18.75 A3 3 0 0 1 5.25 15 A3.75 3.75 0 0 1 3.75 12 A3.75 3.75 0 0 1 5.25 9 A3 3 0 0 1 9 5.25 A3.75 3.75 0 0 1 12 3.75 A3.75 3.75 0 0 1 15 5.25 Z" />
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/* Verified, ready, all good. */
export function GlyphBadgeCheck(props) {
  return (
    <Glyph {...props}>
      <path d="M15 5.25 A3 3 0 0 1 18.75 9 A3.75 3.75 0 0 1 20.25 12 A3.75 3.75 0 0 1 18.75 15 A3 3 0 0 1 15 18.75 A3.75 3.75 0 0 1 12 20.25 A3.75 3.75 0 0 1 9 18.75 A3 3 0 0 1 5.25 15 A3.75 3.75 0 0 1 3.75 12 A3.75 3.75 0 0 1 5.25 9 A3 3 0 0 1 9 5.25 A3.75 3.75 0 0 1 12 3.75 A3.75 3.75 0 0 1 15 5.25 Z" />
      <polyline points="7.5 12 10.5 15 16.5 9" />
    </Glyph>
  );
}

/* Selected in a list. */
export function GlyphCheckBox(props) {
  return (
    <Glyph {...props}>
      <rect x="3.75" y="3.75" width="16.5" height="16.5" rx="1.5" />
      <polyline points="7.5 12 10.5 15 16.5 9" />
    </Glyph>
  );
}

/* The chosen option. */
export function GlyphRadio(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/* A link, a connection. */
export function GlyphLink(props) {
  return (
    <Glyph {...props}>
      <path d="M12.75 6.75 L15.75 3.75 A2.25 2.25 0 0 1 18.75 3.75 L20.25 5.25 A2.25 2.25 0 0 1 20.25 8.25 L17.25 11.25" />
      <path d="M11.25 17.25 L8.25 20.25 A2.25 2.25 0 0 1 5.25 20.25 L3.75 18.75 A2.25 2.25 0 0 1 3.75 15.75 L6.75 12.75" />
      <line x1="7.5" y1="16.5" x2="16.5" y2="7.5" />
    </Glyph>
  );
}

/* A date, a schedule. */
export function GlyphCalendar(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="6" width="18" height="15" rx="1.5" />
      <path
        d="M2.25 11.25 V7.5 A2.25 2.25 0 0 1 4.5 5.25 H19.5 A2.25 2.25 0 0 1 21.75 7.5 V11.25 Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M7.5 3 V6.75 M16.5 3 V6.75" />
    </Glyph>
  );
}

/* An account, a profile. */
export function GlyphUserCircle(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="9.75" r="2.25" />
      <path d="M5.25 18 A9 9 0 0 1 18.75 18" />
    </Glyph>
  );
}

/* A group of people, a crowd. */
export function GlyphCrew(props) {
  return (
    <Glyph {...props}>
      <path d="M9.75 7.5 A2.25 2.25 0 0 1 14.25 7.5 A2.25 2.25 0 0 1 9.75 7.5 Z M7.5 20.25 V17.25 A4.5 4.5 0 0 1 16.5 17.25 V20.25" />
      <path d="M3 7.5 A1.5 1.5 0 0 1 6 7.5 A1.5 1.5 0 0 1 3 7.5 Z M3 17.25 V15.75 A3 3 0 0 1 6 12.75" />
      <path d="M18 7.5 A1.5 1.5 0 0 1 21 7.5 A1.5 1.5 0 0 1 18 7.5 Z M21 17.25 V15.75 A3 3 0 0 0 18 12.75" />
    </Glyph>
  );
}

/* A bell, a signal. */
export function GlyphBell(props) {
  return (
    <Glyph {...props}>
      <path d="M3 17.25 H4.5 L6 12.75 V9.75 A6 6 0 0 1 18 9.75 V12.75 L19.5 17.25 H21" />
      <path
        d="M9 17.25 A3 3 0 0 0 15 17.25 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* Sign out of the account. */
export function GlyphSignOut(props) {
  return (
    <Glyph {...props}>
      <path d="M9.75 3.75 H5.25 A1.5 1.5 0 0 0 3.75 5.25 V18.75 A1.5 1.5 0 0 0 5.25 20.25 H9.75" />
      <line x1="9" y1="12" x2="21" y2="12" />
      <polyline points="16.5 7.5 21 12 16.5 16.5" />
    </Glyph>
  );
}

/* Interface language. */
export function GlyphLanguage(props) {
  return (
    <Glyph {...props}>
      <path d="M3 13.5 L6.75 3 L10.5 13.5 M4.5 9.75 H9" />
      <path d="M19.5 21 V10.5 H16.5 A2.25 2.25 0 0 0 16.5 15 H19.5 M17.25 15 L14.25 21" />
    </Glyph>
  );
}

/* The world, a server, the internet. */
export function GlyphGlobe(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3 A4.5 9 0 0 0 12 21 A4.5 9 0 0 0 12 3 Z" />
      <path d="M3.75 8.25 H20.25 M3.75 15.75 H20.25" />
    </Glyph>
  );
}

/* Coming soon, not ready yet. */
export function GlyphHourglass(props) {
  return (
    <Glyph {...props}>
      <path d="M6 3.75 H18 V7.5 L12 12 L18 16.5 V20.25 H6 V16.5 L12 12 L6 7.5 Z" />
      <path
        d="M12 12 L18 16.5 V20.25 H6 V16.5 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* Code, the programming side. */
export function GlyphCode(props) {
  return (
    <Glyph {...props}>
      <polyline points="7.5 7.5 3 12 7.5 16.5" />
      <polyline points="16.5 7.5 21 12 16.5 16.5" />
      <line x1="13.5" y1="4.5" x2="10.5" y2="19.5" />
    </Glyph>
  );
}

/* A viewfinder, an aiming frame. */
export function GlyphScan(props) {
  return (
    <Glyph {...props}>
      <path d="M3 8.25 V4.5 A1.5 1.5 0 0 1 4.5 3 H8.25 M15.75 3 H19.5 A1.5 1.5 0 0 1 21 4.5 V8.25 M21 15.75 V19.5 A1.5 1.5 0 0 1 19.5 21 H15.75 M8.25 21 H4.5 A1.5 1.5 0 0 1 3 19.5 V15.75" />
      <circle cx="12" cy="12" r="2.25" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/* Several pictures. */
export function GlyphImages(props) {
  return (
    <Glyph {...props}>
      <path d="M7.5 9 V4.5 A1.5 1.5 0 0 1 9 3 H19.5 A1.5 1.5 0 0 1 21 4.5 V13.5 A1.5 1.5 0 0 1 19.5 15 H16.5" />
      <rect x="3" y="9" width="13.5" height="12" rx="1.5" />
      <polyline points="3 18.75 8.25 14.25 12 17.25 16.5 13.5" />
      <circle cx="12.75" cy="12.75" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/* No picture, failed to load. */
export function GlyphImageBroken(props) {
  return (
    <Glyph {...props}>
      <path d="M21 7.5 V6 A1.5 1.5 0 0 0 19.5 4.5 H4.5 A1.5 1.5 0 0 0 3 6 V18 A1.5 1.5 0 0 0 4.5 19.5 H9 L12 14.25 L14.25 16.5 L16.5 10.5 Z" />
      <path d="M13.5 19.5 H19.5 A1.5 1.5 0 0 0 21 18 V13.5 L18 15 L16.5 19.5 Z" />
      <circle cx="7.5" cy="9.75" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/* Go to the edge; fold a panel away. */
export function GlyphArrowToEnd(props) {
  return (
    <Glyph {...props}>
      <line x1="3.75" y1="12" x2="16.5" y2="12" />
      <polyline points="12 7.5 16.5 12 12 16.5" />
      <line x1="20.25" y1="3.75" x2="20.25" y2="20.25" />
    </Glyph>
  );
}

/* @compact Skip ahead; push a column to the edge. */
export function GlyphCaretDouble(props) {
  return (
    <Glyph {...props}>
      <polyline points="6 6 12 12 6 18" />
      <polyline points="12 6 18 12 12 18" />
    </Glyph>
  );
}

/* Go to where it is visible; then. */
export function GlyphArrowBend(props) {
  return (
    <Glyph {...props}>
      <path d="M3.75 3.75 V12.75 A3 3 0 0 0 6.75 15.75 H20.25" />
      <polyline points="15.75 11.25 20.25 15.75 15.75 20.25" />
    </Glyph>
  );
}

/* Order, sorting. */
export function GlyphSort(props) {
  return (
    <Glyph {...props}>
      <path d="M7.5 3.75 V20.25 M3.75 16.5 L7.5 20.25 L11.25 16.5" />
      <path d="M16.5 20.25 V3.75 M12.75 7.5 L16.5 3.75 L20.25 7.5" />
    </Glyph>
  );
}

/* Level up, growth. */
export function GlyphLevelUp(props) {
  return (
    <Glyph {...props}>
      <polygon points="12 3 20.25 11.25 15.75 11.25 15.75 16.5 8.25 16.5 8.25 11.25 3.75 11.25" />
      <line x1="6.75" y1="20.25" x2="17.25" y2="20.25" />
    </Glyph>
  );
}

/* Broadcast, a siren, a signal on all sides. */
export function GlyphBroadcast(props) {
  return (
    <Glyph {...props}>
      <path d="M6 6 A9 9 0 0 0 3.75 12 A9 9 0 0 0 6 18 M8.25 8.25 A5.25 5.25 0 0 0 6.75 12 A5.25 5.25 0 0 0 8.25 15.75 M18 6 A9 9 0 0 1 20.25 12 A9 9 0 0 1 18 18 M15.75 8.25 A5.25 5.25 0 0 1 17.25 12 A5.25 5.25 0 0 1 15.75 15.75" />
      <circle cx="12" cy="12" r="2.25" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/* An advertising billboard. */
export function GlyphBillboard(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="3" width="18" height="11.25" rx="1.5" />
      <rect
        x="6.75"
        y="6"
        width="10.5"
        height="5.25"
        fill="currentColor"
        stroke="none"
      />
      <path d="M8.25 14.25 V21 M15.75 14.25 V21" />
    </Glyph>
  );
}

/* The app menu. */
export function GlyphMenu(props) {
  return (
    <Glyph {...props}>
      <path d="M3.75 6 H20.25 M3.75 12 H20.25 M3.75 18 H20.25" />
    </Glyph>
  );
}

/* Mail, a letter. */
export function GlyphMail(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="4.5" width="18" height="15" rx="1.5" />
      <polygon
        points="3 4.5 21 4.5 12 12.75"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* A ticket, a support request. */
export function GlyphTicket(props) {
  return (
    <Glyph {...props}>
      <path d="M4.5 6 H19.5 A1.5 1.5 0 0 1 21 7.5 V9.75 A2.25 2.25 0 0 0 21 14.25 V16.5 A1.5 1.5 0 0 1 19.5 18 H4.5 A1.5 1.5 0 0 1 3 16.5 V14.25 A2.25 2.25 0 0 0 3 9.75 V7.5 A1.5 1.5 0 0 1 4.5 6 Z" />
      <path d="M15.75 7.5 V10.5 M15.75 13.5 V16.5" />
    </Glyph>
  );
}
