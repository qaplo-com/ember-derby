// Ember Derby — the "Floodlit Night" look.
// A single token module for everything the eye sees, so the pitch, the
// kits, the crowd and the scoreboard all agree with each other. This is
// a made-up theme, not one of the kit presets: a night match wants navy
// stands, warm gold light, two greens for the grass, and two kits that
// stay apart at a glance — ember red against harbor teal.
//
// Nothing here may name a font that needs downloading: the game makes
// no network requests, so every font is the system stack.

export const THEME = {
  name: 'Floodlit Night',
  colors: {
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
  },
  teams: {
    home: {
      name: 'Ember Foxes',
      short: 'EMB',
      kit: '#e5484d',
      kitDark: '#a92c30',
      shorts: '#f5f0e1',
    },
    away: {
      name: 'Harbor Herons',
      short: 'HAR',
      kit: '#1f9d94',
      kitDark: '#14665f',
      shorts: '#0b2233',
    },
  },
  fonts: {
    display: 'bold 64px system-ui, sans-serif',
    title: 'bold 26px system-ui, sans-serif',
    score: 'bold 26px system-ui, sans-serif',
    team: 'bold 15px system-ui, sans-serif',
    clock: 'bold 13px system-ui, sans-serif',
    hint: '13px system-ui, sans-serif',
    number: 'bold 11px system-ui, sans-serif',
    live: 'bold 11px system-ui, sans-serif',
    bannerSub: '20px system-ui, sans-serif',
  },
};
