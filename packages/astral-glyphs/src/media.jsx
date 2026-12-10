import { Glyph } from "./Glyph.jsx";

// Sound and film marks for the studio and the media editors. A body that makes noise
// (speaker, note head, wedge) is solid; what it emits (waves, traces) is line.

// A speaker with two sound waves; the speaker body is solid.
export function GlyphSpeaker(props) {
  return (
    <Glyph {...props}>
      <path
        d="M5.25 8.25 H7.5 L10.5 5.25 Q12 3.75 12 5.25 V18.75 Q12 20.25 10.5 18.75 L7.5 15.75 H5.25 Q3 15.75 3 13.5
           V10.5 Q3 8.25 5.25 8.25 Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M15 8.25 A2.25 3.75 0 0 1 15 15.75 M17.25 5.25 A3 6.75 0 0 1 17.25 18.75" />
    </Glyph>
  );
}

// The same speaker with a single, quiet wave.
export function GlyphSpeakerLow(props) {
  return (
    <Glyph {...props}>
      <path
        d="M5.25 8.25 H7.5 L10.5 5.25 Q12 3.75 12 5.25 V18.75 Q12 20.25 10.5 18.75 L7.5 15.75 H5.25 Q3 15.75 3 13.5
           V10.5 Q3 8.25 5.25 8.25 Z"
        fill="currentColor"
        stroke="none"
      />
      <path d="M15 8.25 A2.25 3.75 0 0 1 15 15.75" />
    </Glyph>
  );
}

// One recorded track: a jagged line with peaks of uneven height.
export function GlyphWaveform(props) {
  return (
    <Glyph {...props}>
      <polyline points="3 12 5.25 9 7.5 15 9.75 4.5 12 19.5 14.25 7.5 16.5 15.75 18.75 10.5 21 12" />
    </Glyph>
  );
}

// One period of a smooth sine tone.
export function GlyphSine(props) {
  return (
    <Glyph {...props}>
      <path d="M3 12 C6.75 3.75 8.25 3.75 12 12 C15.75 20.25 17.25 20.25 21 12" />
    </Glyph>
  );
}

// Two outlined note heads with stems, joined by a slanted solid beam.
export function GlyphMusic(props) {
  return (
    <Glyph {...props}>
      <circle cx="7.5" cy="18.75" r="2.25" />
      <circle cx="16.5" cy="18.75" r="2.25" />
      <line x1="9.75" y1="18.75" x2="9.75" y2="10.5" />
      <line x1="18.75" y1="18.75" x2="18.75" y2="8.25" />
      <path
        d="M9.75 6.75 L18.75 4.5 V8.25 L9.75 10.5 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// A round plate with a groove arc and a solid hub.
export function GlyphDisc(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6.75 A5.25 5.25 0 0 1 17.25 12" />
      <circle cx="12" cy="12" r="2.25" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// A film strip with sprocket notches along both edges and a solid frame in the middle.
export function GlyphFilm(props) {
  return (
    <Glyph {...props}>
      <path
        d="M3 4.5 H5.25 V6.75 H8.25 V4.5 H10.5 V6.75 H13.5 V4.5 H15.75 V6.75 H18.75 V4.5 H21 V19.5 H18.75 V17.25
           H15.75 V19.5 H13.5 V17.25 H10.5 V19.5 H8.25 V17.25 H5.25 V19.5 H3 Z"
      />
      <rect
        x="6.75"
        y="9"
        width="10.5"
        height="6"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// A clapperboard: a slate with a line, and a raised solid clapstick hinged at the left.
export function GlyphClapper(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="12.75" width="18" height="8.25" rx="1.5" />
      <path d="M3 16.5 H21" />
      <path
        d="M3 9.75 L21 3.75 V7.5 L3 13.5 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Three list rows and a note; the note head is solid.
export function GlyphPlaylist(props) {
  return (
    <Glyph {...props}>
      <path d="M3 6 H12 M3 12 H12 M3 18 H10.5" />
      <circle cx="15.75" cy="18" r="2.25" fill="currentColor" stroke="none" />
      <path d="M18 18 V6 Q18 8.25 21 9.75" />
    </Glyph>
  );
}

/* @compact: a solid rounded square, the stop button */
export function GlyphStop(props) {
  return (
    <Glyph {...props}>
      <rect
        x="6"
        y="6"
        width="12"
        height="12"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// A ring around a solid rounded square.
export function GlyphStopCircle(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="9" />
      <rect
        x="8.25"
        y="8.25"
        width="7.5"
        height="7.5"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

/* @compact: a solid play wedge against a vertical bar, skip to next */
export function GlyphSkip(props) {
  return (
    <Glyph {...props}>
      <path
        d="M6 7.5 L13.5 11.25 Q15 12 13.5 12.75 L6 16.5 Q4.5 17.25 4.5 15.75 V8.25 Q4.5 6.75 6 7.5 Z"
        fill="currentColor"
        stroke="none"
      />
      <line x1="19.5" y1="6.75" x2="19.5" y2="17.25" />
    </Glyph>
  );
}
