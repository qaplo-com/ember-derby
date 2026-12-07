// Ember Derby — theme: "Floodlit Night".
// One clear job: every visual token the game draws with, in one place,
// so the pitch, the kits, the crowd and the scoreboard all agree.
// This is a custom theme in the theme-factory sense: none of the ten
// presets fits a night football match. Midnight Galaxy is purple and
// cosmic, Golden Hour is autumnal; a floodlit derby wants deep navy
// stands, warm gold light, grass green, and two kits that read apart
// at a glance — ember red against harbor teal.
//
// Tokens, not values scattered through the drawing code:
// - colors.*   — surfaces and lines
// - teams.*    — each side's kit, dark rim and shorts
// - fonts.*    — system stacks only; the game loads no webfonts and
//                makes no network requests, so nothing here may name
//                a font that needs downloading
// - type.*     — the sizes the scoreboard and banners set

export const THEME = {
  name: 'Floodlit Night',
  colors: {
    stand: '#14213d', // navy stands around the pitch
    standEdge: '#0b1526', // page background, darkest navy
    board: '#0f1b2d', // scoreboard and hint bar
    gold: '#f2c14e', // floodlight gold: rings, clock, banners
    white: '#ffffff',
    grassA: '#2e8b3a', // mown stripes, light
    grassB: '#2a7f35', // mown stripes, dark
    line: 'rgba(255,255,255,0.92)', // pitch markings
    floodlight: 'rgba(242,193,78,0.20)', // warm glow from the corners
    vignette: 'rgba(5,10,20,0.38)', // night air at the frame edges
  },
  teams: {
    home: {
      name: 'Ember Foxes',
      short: 'EMB',
      kit: '#e5484d', // ember red
      kitDark: '#a92c30',
      shorts: '#f5f0e1', // off-white shorts
    },
    away: {
      name: 'Harbor Herons',
      short: 'HAR',
      kit: '#1f9d94', // harbor teal
      kitDark: '#14665f',
      shorts: '#0b2233', // dark navy shorts
    },
  },
  fonts: {
    display: 'bold 64px system-ui, sans-serif', // GOAL! / FULL TIME
    title: 'bold 26px system-ui, sans-serif', // KICK-OFF line
    score: 'bold 26px system-ui, sans-serif',
    team: 'bold 15px system-ui, sans-serif',
    clock: 'bold 13px system-ui, sans-serif',
    hint: '13px system-ui, sans-serif',
    number: 'bold 11px system-ui, sans-serif',
    live: 'bold 11px system-ui, sans-serif',
    bannerSub: '20px system-ui, sans-serif',
  },
};
