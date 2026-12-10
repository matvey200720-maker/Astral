import { Glyph } from "./Glyph.jsx";

/*
 * World group: weather, nature, sky and space, city and transport.
 *
 * The nine cloud glyphs share one silhouette: a flat base, one big dome and two small lobes.
 * It is drawn in two sizes. The full cloud sits in the middle of the canvas (Cloud, CloudDown,
 * CloudUp, CloudOff). The small cloud is the same shape, scaled to about five sixths and raised
 * to the top, so that rain, fog, bolt, snow or the sun can sit beside or below it.
 * Every other sign is one outline plus at most one solid part that carries the meaning.
 */

// A whole cloud: flat base, big dome, two small lobes; pure outline.
export function GlyphCloud(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 7.5 18 A 4.5 4.5 0 0 1 3 13.5 A 4.5 4.5 0 0 1 8.25 9 A 5.25 5.25 0 0 1 12.75 6
           A 5.25 5.25 0 0 1 18 10.5 A 3.75 3.75 0 0 1 21 14.25 A 3.75 3.75 0 0 1 17.25 18 Z"
      />
    </Glyph>
  );
}

// Rain: the raised cloud and three slanted drops; pure outline.
export function GlyphCloudRain(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 8.25 12.75 A 3.75 3.75 0 0 1 4.5 9 A 3.75 3.75 0 0 1 9 5.25 A 4.5 4.5 0 0 1 12.75 3
           A 4.5 4.5 0 0 1 17.25 6.75 A 3 3 0 0 1 19.5 9.75 A 3 3 0 0 1 16.5 12.75 Z"
      />
      <path d="M 8.25 15.75 L 6.75 20.25 M 12.75 15.75 L 11.25 20.25 M 17.25 15.75 L 15.75 20.25" />
    </Glyph>
  );
}

// Sun behind a cloud: a solid disc with a bite taken out by the cloud in front.
export function GlyphCloudSun(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 9.75 18 A 3.75 3.75 0 0 1 6 14.25 A 3.75 3.75 0 0 1 10.5 10.5 A 4.5 4.5 0 0 1 14.25 8.25
           A 4.5 4.5 0 0 1 18.75 12 A 3 3 0 0 1 21 15 A 3 3 0 0 1 18 18 Z"
      />
      <path
        d="M 4.5 12 A 5.25 5.25 0 0 1 3.75 9 A 5.25 5.25 0 0 1 9 3.75 A 5.25 5.25 0 0 1 13.5 6.75
           A 6 6 0 0 0 9.75 9 A 5.25 5.25 0 0 0 4.5 12 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Fog: the raised cloud over two drifting bars; pure outline.
export function GlyphCloudFog(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 8.25 12.75 A 3.75 3.75 0 0 1 4.5 9 A 3.75 3.75 0 0 1 9 5.25 A 4.5 4.5 0 0 1 12.75 3
           A 4.5 4.5 0 0 1 17.25 6.75 A 3 3 0 0 1 19.5 9.75 A 3 3 0 0 1 16.5 12.75 Z"
      />
      <path d="M 4.5 16.5 H 15.75 M 8.25 20.25 H 19.5" />
    </Glyph>
  );
}

// Thunderstorm: the raised cloud with a solid bolt hanging from its base.
export function GlyphCloudLightning(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 8.25 12.75 A 3.75 3.75 0 0 1 4.5 9 A 3.75 3.75 0 0 1 9 5.25 A 4.5 4.5 0 0 1 12.75 3
           A 4.5 4.5 0 0 1 17.25 6.75 A 3 3 0 0 1 19.5 9.75 A 3 3 0 0 1 16.5 12.75 Z"
      />
      <polygon
        points="11.25,12.75 15,12.75 12.75,16.5 15.75,16.5 9.75,21 11.25,17.25 8.25,17.25"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Snow: the raised cloud over two small six-armed flakes; pure outline.
export function GlyphCloudSnow(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 8.25 12.75 A 3.75 3.75 0 0 1 4.5 9 A 3.75 3.75 0 0 1 9 5.25 A 4.5 4.5 0 0 1 12.75 3
           A 4.5 4.5 0 0 1 17.25 6.75 A 3 3 0 0 1 19.5 9.75 A 3 3 0 0 1 16.5 12.75 Z"
      />
      <path d="M 4.5 18 L 10.5 18 L 7.5 18 L 6 15.75 L 9 20.25 L 7.5 18 L 9 15.75 L 6 20.25" />
      <path d="M 13.5 18 L 19.5 18 L 16.5 18 L 15 15.75 L 18 20.25 L 16.5 18 L 18 15.75 L 15 20.25" />
    </Glyph>
  );
}

// Download from the cloud: whole cloud with a down arrow inside, solid arrowhead.
export function GlyphCloudDown(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 7.5 18 A 4.5 4.5 0 0 1 3 13.5 A 4.5 4.5 0 0 1 8.25 9 A 5.25 5.25 0 0 1 12.75 6
           A 5.25 5.25 0 0 1 18 10.5 A 3.75 3.75 0 0 1 21 14.25 A 3.75 3.75 0 0 1 17.25 18 Z"
      />
      <path d="M 12 9 V 12.75" />
      <path
        d="M 9.75 12.75 H 14.25 Q 15 12.75 14.25 13.5 L 12.75 15 Q 12 15.75 11.25 15 L 9.75 13.5 Q 9 12.75 9.75 12.75 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Upload to the cloud: whole cloud with an up arrow inside, solid arrowhead.
export function GlyphCloudUp(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 7.5 18 A 4.5 4.5 0 0 1 3 13.5 A 4.5 4.5 0 0 1 8.25 9 A 5.25 5.25 0 0 1 12.75 6
           A 5.25 5.25 0 0 1 18 10.5 A 3.75 3.75 0 0 1 21 14.25 A 3.75 3.75 0 0 1 17.25 18 Z"
      />
      <path d="M 12 11.25 V 15" />
      <path
        d="M 9.75 11.25 H 14.25 Q 15 11.25 14.25 10.5 L 12.75 9 Q 12 8.25 11.25 9 L 9.75 10.5 Q 9 11.25 9.75 11.25 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// No connection: whole cloud cut in two by a diagonal slash; pure outline.
export function GlyphCloudOff(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 10.5 6.75 A 5.25 5.25 0 0 1 12.75 6 A 5.25 5.25 0 0 1 18 10.5 A 3.75 3.75 0 0 1 21 14.25
           A 3.75 3.75 0 0 1 20.25 16.5"
      />
      <path d="M 14.25 18 H 7.5 A 4.5 4.5 0 0 1 3 13.5 A 4.5 4.5 0 0 1 6 9.75" />
      <path d="M 4.5 4.5 L 19.5 19.5" />
    </Glyph>
  );
}

// Snowflake: three crossing rays with forked tips; the solid part is the hub.
export function GlyphSnowflake(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 10.5 3 L 12 4.5 L 13.5 3 L 12 4.5 L 12 19.5 L 10.5 21 L 12 19.5 L 13.5 21
           M 19.5 6 L 18.75 8.25 L 21 9 L 18.75 8.25 L 5.25 15.75 L 3 15 L 5.25 15.75 L 4.5 18
           M 4.5 6 L 5.25 8.25 L 3 9 L 5.25 8.25 L 18.75 15.75 L 21 15 L 18.75 15.75 L 19.5 18"
      />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Rainbow: two nested arcs standing on a solid half-disc core.
export function GlyphRainbow(props) {
  return (
    <Glyph {...props}>
      <path d="M 3 16.5 A 9 9 0 0 1 21 16.5" />
      <path d="M 6.75 16.5 A 5.25 5.25 0 0 1 17.25 16.5" />
      <path
        d="M 9.75 16.5 H 14.25 Q 15 16.5 15 15.75 A 3 3 0 0 0 9 15.75 Q 9 16.5 9.75 16.5 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Wind: three gusts, the top one curls up and the bottom one curls down; pure outline.
export function GlyphWind(props) {
  return (
    <Glyph {...props}>
      <path d="M 3 9 H 14.25 A 3 3 0 1 0 11.25 6" />
      <path d="M 6 12 H 20.25" />
      <path d="M 3 15 H 13.5 A 3 3 0 1 1 10.5 18" />
    </Glyph>
  );
}

// Water: three stacked swells; pure outline.
export function GlyphWaves(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 3 7.5 C 4.5 5.25 6 5.25 7.5 7.5 C 9 9.75 10.5 9.75 12 7.5
           C 13.5 5.25 15 5.25 16.5 7.5 C 18 9.75 19.5 9.75 21 7.5"
      />
      <path
        d="M 3 12 C 4.5 9.75 6 9.75 7.5 12 C 9 14.25 10.5 14.25 12 12
           C 13.5 9.75 15 9.75 16.5 12 C 18 14.25 19.5 14.25 21 12"
      />
      <path
        d="M 3 16.5 C 4.5 14.25 6 14.25 7.5 16.5 C 9 18.75 10.5 18.75 12 16.5
           C 13.5 14.25 15 14.25 16.5 16.5 C 18 18.75 19.5 18.75 21 16.5"
      />
    </Glyph>
  );
}

// Flame: a licking outline with two tongues; the hot core is solid.
export function GlyphFire(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 12 21 A 6.75 6.75 0 0 1 5.25 14.25 C 5.25 11.25 6.75 9 8.25 7.5 C 8.25 9 9 10.5 10.5 11.25
           C 10.5 8.25 11.25 5.25 13.5 3 C 15 6 18.75 9.75 18.75 14.25 A 6.75 6.75 0 0 1 12 21 Z"
      />
      <path
        d="M 12 13.5 L 14.25 16.5 A 2.25 2.25 0 1 1 9.75 16.5 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Spiral: one line unwinding from the centre in half-turns; pure outline.
export function GlyphSpiral(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 10.5 11.25 A 1.5 1.5 0 0 1 13.5 11.25 A 3 3 0 0 1 7.5 11.25 A 4.5 4.5 0 0 1 16.5 11.25
           A 6 6 0 0 1 4.5 11.25 A 7.5 7.5 0 0 1 12 3.75 A 7.5 7.5 0 0 1 19.5 11.25 A 9 9 0 0 1 10.5 20.25"
      />
    </Glyph>
  );
}

// Shooting star: a solid star ahead, three trailing streaks behind.
export function GlyphShootingStar(props) {
  return (
    <Glyph {...props}>
      <polygon
        points="16.5,3 18,6 21,6 18.75,8.25 19.5,11.25 16.5,9.75 13.5,11.25 14.25,8.25 12,6 15,6"
        fill="currentColor"
        stroke="none"
      />
      <path d="M 11.25 12.75 L 3.75 20.25 M 9 9.75 L 4.5 14.25 M 15 14.25 L 9.75 19.5" />
    </Glyph>
  );
}

// Tree: a puffy seven-lobed crown on a trunk with one branch; pure outline.
export function GlyphTree(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 12 15 A 4.5 4.5 0 0 1 6 12.75 A 3 3 0 0 1 4.5 8.25 A 3.75 3.75 0 0 1 9 5.25 A 3.75 3.75 0 0 1 12 3.75
           A 3.75 3.75 0 0 1 15 5.25 A 3.75 3.75 0 0 1 19.5 8.25 A 3 3 0 0 1 18 12.75 A 4.5 4.5 0 0 1 12 15 Z"
      />
      <path d="M 12 15 V 21 M 12 19.5 L 14.25 17.25" />
    </Glyph>
  );
}

// Leaf: a pointed blade whose midrib runs on into the stalk; pure outline.
export function GlyphLeaf(props) {
  return (
    <Glyph {...props}>
      <path d="M 8.25 15.75 A 10.5 10.5 0 0 1 20.25 3.75 A 10.5 10.5 0 0 1 8.25 15.75 Z" />
      <path d="M 3.75 20.25 L 15.75 8.25" />
    </Glyph>
  );
}

// Sprout: a stem, a small outline leaf and a solid young leaf at the top.
export function GlyphPlant(props) {
  return (
    <Glyph {...props}>
      <path d="M 12 21 V 13.5" />
      <path d="M 12 17.25 A 6.75 6.75 0 0 1 5.25 10.5 A 6.75 6.75 0 0 1 12 17.25 Z" />
      <path
        d="M 12 13.5 A 7.5 7.5 0 0 1 19.5 4.5 A 7.5 7.5 0 0 1 12 13.5 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Moon: a narrow crescent opening to the upper right; pure outline.
export function GlyphMoon(props) {
  return (
    <Glyph {...props}>
      <path d="M 8.25 3.75 A 9 9 0 0 0 3.75 11.25 A 9 9 0 0 0 12.75 20.25 A 9 9 0 0 0 20.25 15.75 A 9 9 0 0 1 8.25 3.75 Z" />
    </Glyph>
  );
}

// Dimmed sun: an empty disc ringed by eight short rays, all one outline.
export function GlyphSunDim(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 15.75 12 L 20.25 12 L 15.75 12 A 3.75 3.75 0 0 1 15 14.25 L 17.25 16.5 L 15 14.25
           A 3.75 3.75 0 0 1 12 15.75 L 12 20.25 L 12 15.75 A 3.75 3.75 0 0 1 9 14.25 L 6.75 16.5 L 9 14.25
           A 3.75 3.75 0 0 1 8.25 12 L 3.75 12 L 8.25 12 A 3.75 3.75 0 0 1 9 9.75 L 6.75 7.5 L 9 9.75
           A 3.75 3.75 0 0 1 12 8.25 L 12 3.75 L 12 8.25 A 3.75 3.75 0 0 1 15 9.75 L 17.25 7.5 L 15 9.75
           A 3.75 3.75 0 0 1 15.75 12 Z"
      />
    </Glyph>
  );
}

// Drop: a teardrop outline, the lower half of its round body filled with water.
export function GlyphDrop(props) {
  return (
    <Glyph {...props}>
      <path d="M 12 3 L 17.25 12 A 6 6 0 0 1 18 15 A 6 6 0 0 1 12 21 A 6 6 0 0 1 6 15 A 6 6 0 0 1 6.75 12 Z" />
      <path
        d="M 8.25 15 A 3.75 3.75 0 0 0 15.75 15 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Planet: a ball with a tilted ring that passes in front of it; pure outline.
export function GlyphPlanet(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="12" r="5.25" />
      <path
        d="M 6.75 12 C 3.75 13.5 3 15 4.5 15.75 C 6 15.75 9 15.75 12.75 14.25 C 16.5 12.75 19.5 11.25 20.25 9.75
           C 21 8.25 18.75 8.25 15.75 8.25"
      />
    </Glyph>
  );
}

// Rocket: slim body with two fins and a porthole; the exhaust flame is solid.
export function GlyphRocket(props) {
  return (
    <Glyph {...props}>
      <path d="M 12 3 C 13.5 3.75 15.75 5.25 15.75 8.25 V 15.75 H 8.25 V 8.25 C 8.25 5.25 10.5 3.75 12 3 Z" />
      <path d="M 15.75 11.25 L 19.5 16.5 L 15.75 15.75 M 8.25 11.25 L 4.5 16.5 L 8.25 15.75" />
      <circle cx="12" cy="8.25" r="1.5" />
      <path
        d="M 10.5 18 H 13.5 Q 13.5 20.25 12 21 Q 10.5 20.25 10.5 18 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Atom: three orbits at sixty degrees around a solid nucleus.
export function GlyphAtom(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 21 12 C 21 14.25 17.25 15.75 12 15.75 C 6.75 15.75 3 14.25 3 12 C 3 9.75 6.75 8.25 12 8.25
           C 17.25 8.25 21 9.75 21 12 Z"
      />
      <path
        d="M 16.5 4.5 C 18 6 17.25 9.75 15 14.25 C 12.75 18.75 9 21 7.5 19.5 C 6 18 6.75 14.25 9 9.75
           C 11.25 5.25 15 3 16.5 4.5 Z"
      />
      <path
        d="M 7.5 4.5 C 6 6 6.75 9.75 9 14.25 C 11.25 18.75 15 21 16.5 19.5 C 18 18 17.25 14.25 15 9.75
           C 12.75 5.25 9 3 7.5 4.5 Z"
      />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Light bulb: round glass with a neck; the screw cap is solid.
export function GlyphLightbulb(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 9.75 16.5 V 15.75 A 6.75 6.75 0 0 1 5.25 9.75 A 6.75 6.75 0 0 1 12 3 A 6.75 6.75 0 0 1 18.75 9.75
           A 6.75 6.75 0 0 1 14.25 15.75 V 16.5"
      />
      <rect
        x="9"
        y="17.25"
        width="6"
        height="3.75"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Desk lamp: a solid shade on a pole with a flat base.
export function GlyphLamp(props) {
  return (
    <Glyph {...props}>
      <polygon
        points="8.25,3.75 15.75,3.75 19.5,11.25 4.5,11.25"
        fill="currentColor"
        stroke="none"
      />
      <path d="M 12 11.25 V 20.25 M 7.5 20.25 H 16.5" />
    </Glyph>
  );
}

// Buildings: a tall tower with windows beside a low block whose door is solid.
export function GlyphBuildings(props) {
  return (
    <Glyph {...props}>
      <path d="M 3 21 V 4.5 A 1.5 1.5 0 0 1 4.5 3 H 10.5 A 1.5 1.5 0 0 1 12 4.5 V 10.5 H 19.5 A 1.5 1.5 0 0 1 21 12 V 21 Z" />
      <path d="M 6 7.5 H 9 M 6 11.25 H 9 M 6 15 H 9" />
      <path
        d="M 15 20.25 V 16.5 A 1.5 1.5 0 0 1 18 16.5 V 20.25 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Factory: saw-tooth roof, a chimney at the end and a wide solid gate.
export function GlyphFactory(props) {
  return (
    <Glyph {...props}>
      <path d="M 3 21 V 12 L 7.5 8.25 V 12 L 12 8.25 V 12 L 16.5 8.25 V 3 H 19.5 V 21 Z" />
      <path
        d="M 6 20.25 V 16.5 Q 6 14.25 8.25 14.25 H 11.25 Q 13.5 14.25 13.5 16.5 V 20.25 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Warehouse: a low gabled hall with a big solid roller gate.
export function GlyphWarehouse(props) {
  return (
    <Glyph {...props}>
      <path d="M 3 21 V 10.5 L 12 4.5 L 21 10.5 V 21 Z" />
      <path
        d="M 7.5 20.25 V 15 Q 7.5 12.75 9.75 12.75 H 14.25 Q 16.5 12.75 16.5 15 V 20.25 Z"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Wall: a frame of three brick courses, one brick solid.
export function GlyphWall(props) {
  return (
    <Glyph {...props}>
      <rect x="3" y="5.25" width="18" height="13.5" rx="1.5" />
      <path d="M 3 9.75 H 21 M 3 14.25 H 21" />
      <path d="M 9 5.25 V 9.75 H 6 V 14.25 H 9 V 18.75 V 14.25 H 12 V 9.75 H 15 V 5.25 V 9.75 H 18 V 14.25 H 15 V 18.75" />
      <rect
        x="6"
        y="9.75"
        width="6"
        height="4.5"
        fill="currentColor"
        stroke="none"
      />
    </Glyph>
  );
}

// Door: a leaf standing on its threshold; the handle is solid.
export function GlyphDoor(props) {
  return (
    <Glyph {...props}>
      <path d="M 3 21 H 6 V 4.5 A 1.5 1.5 0 0 1 7.5 3 H 16.5 A 1.5 1.5 0 0 1 18 4.5 V 21 H 21" />
      <circle cx="14.25" cy="12.75" r="1.5" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

// Ladder: two rails and three rungs; pure outline.
export function GlyphLadder(props) {
  return (
    <Glyph {...props}>
      <path d="M 7.5 3 V 21 M 16.5 3 V 21 M 7.5 7.5 H 16.5 M 7.5 12 H 16.5 M 7.5 16.5 H 16.5" />
    </Glyph>
  );
}

// Road: edges meeting toward the horizon with a dashed centre line; pure outline.
export function GlyphRoad(props) {
  return (
    <Glyph {...props}>
      <path d="M 3 21 L 9 3 M 21 21 L 15 3" />
      <path d="M 12 3.75 V 6.75 M 12 9.75 V 13.5 M 12 17.25 V 21" />
    </Glyph>
  );
}

// Airplane: top view, nose up, swept wings and tailplane; pure outline.
export function GlyphAirplane(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 12 3 L 14.25 6 V 9.75 L 21 14.25 V 16.5 L 14.25 14.25 V 17.25 L 17.25 19.5 V 21 L 12 19.5
           L 6.75 21 V 19.5 L 9.75 17.25 V 14.25 L 3 16.5 V 14.25 L 9.75 9.75 V 6 Z"
      />
    </Glyph>
  );
}

// Bus: front view, a solid windscreen, two headlights and wheel stubs.
export function GlyphBus(props) {
  return (
    <Glyph {...props}>
      <rect x="4.5" y="3.75" width="15" height="14.25" rx="1.5" />
      <rect
        x="6.75"
        y="6"
        width="10.5"
        height="4.5"
        rx="2.25"
        fill="currentColor"
        stroke="none"
      />
      <circle cx="8.25" cy="14.25" r="1.5" />
      <circle cx="15.75" cy="14.25" r="1.5" />
      <path d="M 7.5 18 V 21 M 16.5 18 V 21" />
    </Glyph>
  );
}

// Car: side view, a low body with two wheels and a solid glass cabin.
export function GlyphCar(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 5.25 15.75 H 3 V 12 Q 3 10.5 4.5 10.5 H 19.5 Q 21 10.5 21 12 V 15.75 H 18.75
           M 14.25 15.75 H 9.75"
      />
      <polygon
        points="7.5,9.75 9.75,6 14.25,6 17.25,9.75"
        fill="currentColor"
        stroke="none"
      />
      <circle cx="7.5" cy="15.75" r="2.25" />
      <circle cx="16.5" cy="15.75" r="2.25" />
    </Glyph>
  );
}

// Anchor: ring, shank with stock, and curved arms ending in flukes; pure outline.
export function GlyphAnchor(props) {
  return (
    <Glyph {...props}>
      <circle cx="12" cy="4.5" r="1.5" />
      <path d="M 12 6 V 21 M 8.25 9.75 H 15.75" />
      <path
        d="M 3.75 12.75 L 5.25 14.25 L 6.75 12.75 L 5.25 14.25 A 6.75 6.75 0 0 0 18.75 14.25 L 17.25 12.75
           L 18.75 14.25 L 20.25 12.75"
      />
    </Glyph>
  );
}

// Storefront: a solid scalloped awning over a display window and a door.
export function GlyphStorefront(props) {
  return (
    <Glyph {...props}>
      <path
        d="M 4.5 3.75 H 19.5 L 21 8.25 A 1.5 1.5 0 0 1 18 8.25 A 1.5 1.5 0 0 1 15 8.25 A 1.5 1.5 0 0 1 12 8.25
           A 1.5 1.5 0 0 1 9 8.25 A 1.5 1.5 0 0 1 6 8.25 A 1.5 1.5 0 0 1 3 8.25 Z"
        fill="currentColor"
        stroke="none"
      />
      <rect x="4.5" y="12.75" width="6.75" height="6" rx="1.5" />
      <rect x="14.25" y="12" width="5.25" height="9" rx="1.5" />
    </Glyph>
  );
}

// Shopping bag: a boxy bag with an arched handle; pure outline.
export function GlyphShoppingBag(props) {
  return (
    <Glyph {...props}>
      <rect x="4.5" y="8.25" width="15" height="12.75" rx="1.5" />
      <path d="M 8.25 8.25 V 6.75 A 3.75 3.75 0 0 1 12 3 A 3.75 3.75 0 0 1 15.75 6.75 V 8.25" />
    </Glyph>
  );
}

// Shopping cart: a handle leading into a basket on two wheels; pure outline.
export function GlyphShoppingCart(props) {
  return (
    <Glyph {...props}>
      <path d="M 3 4.5 H 5.25 L 8.25 15.75 H 17.25 L 20.25 7.5 H 6" />
      <circle cx="9.75" cy="19.5" r="1.5" />
      <circle cx="16.5" cy="19.5" r="1.5" />
    </Glyph>
  );
}
