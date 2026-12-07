// Ember Derby — the "Floodlit Night" look.
// A single token module for everything the eye sees, so the pitch, the
// kits, the crowd and the scoreboard all agree with each other. This is
// a made-up theme, not one of the kit presets: a night match wants navy
// stands, warm gold light, two greens for the grass, and two kits that
// stay apart at a glance — ember red against harbor teal.
//
// Nothing here may name a font that needs downloading: the game makes
// no network requests, so every font is the system stack.
//
// The theme is assembled from three small tables — the palette, the two
// team kits, and the type scale — instead of one big literal, so a
// colour or a size is changed in exactly one place.

const PALETTE = {
  stand: '#14213d',
  standEdge: '#0b1526',
  board: '#0f1b2d',
  gold: '#f2c14e',
  white: '#ffffff',
  grassA: '#2e8b3a',
  grassB: '#2a7f35',
  line: 'rgba(255,255,255,0.92)',
  floodlight: 'rgba(242,193,78,0.20)',
  vignette: 'rgba(5,10,20,0.38)',
  dust: 'rgba(255,255,255,0.30)',
  tired: '#ffb020',
};

const KITS = {
  home: { name: 'Ember Foxes', short: 'EMB', kit: '#e5484d', kitDark: '#a92c30', shorts: '#f5f0e1' },
  away: { name: 'Harbor Herons', short: 'HAR', kit: '#1f9d94', kitDark: '#14665f', shorts: '#0b2233' },
};

// Type scale: weight, size, family. The display face is the big GOAL!
// banner; the rest are the scoreboard, the chips and the hint bar.
const TYPE = [
  ['display', 'bold', 64],
  ['title', 'bold', 26],
  ['score', 'bold', 26],
  ['team', 'bold', 15],
  ['clock', 'bold', 13],
  ['hint', '', 13],
  ['number', 'bold', 11],
  ['live', 'bold', 11],
  ['bannerSub', '', 20],
];

function buildFonts() {
  const fonts = {};
  for (const [name, weight, size] of TYPE) {
    fonts[name] = `${weight ? weight + ' ' : ''}${size}px system-ui, sans-serif`;
  }
  return fonts;
}

export const THEME = {
  name: 'Floodlit Night',
  colors: { ...PALETTE },
  teams: {
    home: { ...KITS.home },
    away: { ...KITS.away },
  },
  fonts: buildFonts(),
};
