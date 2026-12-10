import { Glyph } from "./Glyph.jsx";

// Three service marks for an author's link row. Each keeps the silhouette people
// know, redrawn as an outline plus one solid part.

// A wide mascot head: two round shoulder peaks with a soft valley between, tapering to
// two feet around a concave chin; the two vertical pill eyes are solid.
export function GlyphDiscord(props) {
  return (
    <Glyph {...props}>
      <path
        d="M6.75 6 C9 6 9.75 8.25 12 8.25 C14.25 8.25 15 6 17.25 6 C19.5 6 21 7.5 21 9.75 L19.5 17.25
           Q19.5 18.75 18 18.75 Q12 15 6 18.75 Q4.5 18.75 4.5 17.25 L3 9.75 C3 7.5 4.5 6 6.75 6 Z"
      />
      <path
        d="M7.5 11.25 A1.5 1.5 0 0 1 10.5 11.25 V13.5 A1.5 1.5 0 0 1 7.5 13.5 Z
           M13.5 11.25 A1.5 1.5 0 0 1 16.5 11.25 V13.5 A1.5 1.5 0 0 1 13.5 13.5 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// A rounded wide screen with a solid play triangle.
export function GlyphYouTube(props) {
  return (
    <Glyph {...props}>
      <path d="M6 5.25 H18 A3 3 0 0 1 21 8.25 V15.75 A3 3 0 0 1 18 18.75 H6 A3 3 0 0 1 3 15.75 V8.25 A3 3 0 0 1 6 5.25 Z" />
      <path
        d="M11.25 9 L15.75 11.25 Q17.25 12 15.75 12.75 L11.25 15 Q9.75 15.75 9.75 14.25 V9.75 Q9.75 8.25 11.25 9 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// A paper plane flying up and right, with a crease and a solid folded wing facet.
export function GlyphTelegram(props) {
  return (
    <Glyph {...props}>
      <path d="M21 3 L3 10.5 L9.75 14.25 L13.5 21 Z M21 3 L14.25 9.75" />
      <path
        d="M9.75 14.25 L14.25 9.75 L13.5 21 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}
