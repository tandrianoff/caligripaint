// The writing kit: brushes, inks and papers.

/*
  kind   how the tip touches the page (see painter.js)
  pool   how strongly ink gathers at the edge of a stroke as it dries
  bleed  how far it feathers into the parchment
  attack distance (in brush widths) over which the tip settles at the start
  flick  a quick release trails off into a taper
*/
export const BRUSHES = [
  { id: 'broad', name: 'Broad nib', hint: 'Italic, blackletter, uncial', kind: 'nib', size: 34, min: 6, max: 110, angle: 40, thick: 0.07, rough: 0.012, pool: 0.13, bleed: 0.12, alpha: 0.95 },
  { id: 'pointed', name: 'Pointed pen', hint: 'Copperplate: thick going down, hairline going up', kind: 'pointed', size: 17, min: 4, max: 50, pool: 0.08, bleed: 0.08, alpha: 0.96, attack: 0.5, flick: 0.8 },
  { id: 'quill', name: 'Goose quill', hint: 'Springy, and it catches on the page', kind: 'nib', size: 22, min: 5, max: 70, angle: 32, thick: 0.13, rough: 0.05, flex: 0.75, spatter: 0.5, pool: 0.18, bleed: 0.2, alpha: 0.93, attack: 0.4, flick: 0.5 },
  { id: 'reed', name: 'Reed qalam', hint: 'Steep cut, for Arabic and Persian hands', kind: 'nib', size: 42, min: 8, max: 130, angle: 62, thick: 0.12, rough: 0.035, flex: 0.2, pool: 0.2, bleed: 0.16, alpha: 0.93 },
  { id: 'scroll', name: 'Scroll nib', hint: 'A split tip that lays two lines at once', kind: 'nib', size: 40, min: 12, max: 120, angle: 40, thick: 0.05, rough: 0.012, split: [[-1, 0.12], [0.5, 1]], pool: 0.12, bleed: 0.1, alpha: 0.95 },
  { id: 'fude', name: 'Ink brush', hint: 'Slow swells, fast runs dry', kind: 'bristle', size: 58, min: 10, max: 180, tip: 'round', hairs: 64, pool: 0.1, bleed: 0.3, alpha: 0.95, attack: 0.35, flick: 1.1, spatter: 0.25 },
  { id: 'hake', name: 'Flat brush', hint: 'Wide, streaky, split bristles', kind: 'bristle', size: 74, min: 16, max: 220, angle: 38, tip: 'flat', hairs: 90, dry: 0.3, pool: 0.06, bleed: 0.18, alpha: 0.92 },
  { id: 'wash', name: 'Wash mop', hint: 'Thin, watery colour that dries with an edge', kind: 'round', size: 80, min: 14, max: 260, pool: 0.62, bleed: 0.3, alpha: 0.82, wobble: 0.16, attack: 0.3 },
  { id: 'knife', name: 'Scraping knife', hint: 'Scrapes ink back off the parchment', kind: 'round', size: 34, min: 6, max: 200, erase: true, alpha: 1 },
]

/* thin → deep: colour where ink lies sparse, and where it gathers */
export const INKS = [
  { id: 'gall', name: 'Iron gall', thin: [84, 66, 58], deep: [30, 25, 28] },
  { id: 'sumi', name: 'Sumi black', thin: [44, 43, 50], deep: [10, 10, 14] },
  { id: 'walnut', name: 'Walnut', thin: [139, 88, 46], deep: [70, 38, 20] },
  { id: 'vermilion', name: 'Vermilion', thin: [212, 72, 38], deep: [158, 34, 18] },
  { id: 'madder', name: 'Rose madder', thin: [176, 52, 92], deep: [108, 20, 54] },
  { id: 'lapis', name: 'Lapis', thin: [52, 92, 186], deep: [22, 40, 112] },
  { id: 'verdigris', name: 'Verdigris', thin: [48, 142, 122], deep: [16, 78, 72] },
  { id: 'gold', name: 'Gold leaf', thin: [226, 178, 84], deep: [172, 116, 34], metal: true },
  { id: 'shell', name: 'Shell white', thin: [250, 246, 236], deep: [236, 228, 212] },
]

export const PAPERS = [
  { id: 'vellum', name: 'Vellum', tones: [[245, 235, 212], [236, 222, 192], [222, 202, 164]], fibre: [120, 88, 50], edge: [128, 88, 44], stain: 0.5 },
  { id: 'aged', name: 'Old parchment', tones: [[232, 209, 164], [216, 186, 134], [184, 146, 92]], fibre: [92, 58, 26], edge: [92, 52, 20], stain: 1 },
  { id: 'rice', name: 'Rice paper', tones: [[250, 248, 241], [244, 241, 231], [235, 230, 217]], fibre: [160, 146, 118], edge: [150, 138, 112], stain: 0.2, fibres: 3 },
  { id: 'indigo', name: 'Indigo sheet', tones: [[34, 45, 82], [27, 36, 70], [19, 26, 54]], fibre: [120, 138, 190], edge: [6, 8, 22], stain: 0.6, dark: true },
]

export const GUIDES = [
  { id: 'none', name: 'No lines' },
  { id: 'ruled', name: 'Ruled' },
  { id: 'slant', name: 'Slanted' },
  { id: 'squares', name: 'Squares' },
]

const finder = (list) => (id) => list.find((x) => x.id === id) ?? list[0]
export const brushOf = finder(BRUSHES)
export const inkOf = finder(INKS)
export const paperOf = finder(PAPERS)
