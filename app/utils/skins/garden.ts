// Garden: a conservatory in red and gold, with flowers the size of people.
// paintGarden() is painted once; drawGarden() moves.
import { disc, fade, glow, scatter, TAU, type Ctx } from './paint'
import { WORLD, type Skin } from './types'

const FLOOR = 720
const GOLD = '#ffd77a'

/** One flower: rings of petals, lightest in the middle. `open` runs from about 0.9 to 1.3. */
function flower(c: Ctx, x: number, y: number, r: number, colors: readonly [string, string, string], turn: number, open = 1): void {
  c.save()
  c.translate(x, y)
  c.rotate(turn)
  for (const [ring, color] of colors.entries()) {
    const size = r * open * (1 - ring * 0.27)
    const petals = 10 - ring * 2
    for (let i = 0; i < petals; i++) {
      c.save()
      c.rotate((i + ring * 0.5) / petals * TAU)
      c.fillStyle = color
      c.strokeStyle = '#4a051a55'
      c.lineWidth = Math.max(1, r * 0.02)
      c.beginPath()
      c.ellipse(0, -size * 0.6, size * 0.27, size * 0.42, 0, 0, TAU)
      c.fill()
      c.stroke()
      c.restore()
    }
  }
  disc(c, 0, 0, r * 0.2, '#ffcf4a')
  for (let i = 0; i < 8; i++) disc(c, Math.cos(i / 8 * TAU) * r * 0.13, Math.sin(i / 8 * TAU) * r * 0.13, r * 0.03, '#a85a00')
  c.restore()
}

const RUBY = ['#b3062f', '#e8244f', '#ff7a8f'] as const
const PEACH = ['#e8602a', '#ff9a4a', '#ffd9a0'] as const
const ORCHID = ['#8a1a8a', '#d048c0', '#ffb0ea'] as const
const IVORY = ['#e8c890', '#fff0d0', '#ffffff'] as const

/** The big ones, mirrored on both sides: distance from the middle, height, size. */
const BLOOMS = [
  { d: 1130, y: 640, r: 150, colors: RUBY }, { d: 930, y: 720, r: 130, colors: PEACH },
  { d: 760, y: 650, r: 118, colors: ORCHID }, { d: 610, y: 760, r: 104, colors: RUBY },
  { d: 450, y: 700, r: 84, colors: IVORY }, { d: 1030, y: 850, r: 120, colors: IVORY },
  { d: 800, y: 860, r: 110, colors: RUBY }, { d: 330, y: 800, r: 92, colors: PEACH }
] as const

function paintGarden(c: Ctx): void {
  const { x: X0, y: Y0, w: W, h: H } = WORLD
  const rand = scatter(2005)
  c.fillStyle = fade(c, Y0, FLOOR, ['#3a0212', '#7a0a2a', '#c4243a', '#ff7a4a', '#ffc878'])
  c.fillRect(X0, Y0, W, H)
  glow(c, 640, 420, 900, '#ffdc8acc')

  // the glass roof: gold ribs meeting above the machine
  c.strokeStyle = '#ffd77a99'
  for (let i = -12; i <= 12; i++) {
    c.lineWidth = i % 3 === 0 ? 9 : 4
    c.beginPath()
    c.moveTo(640 + i * 14, Y0)
    c.quadraticCurveTo(640 + i * 66, 60, 640 + i * 118, 470)
    c.stroke()
  }
  for (let ring = 1; ring <= 4; ring++) {
    c.lineWidth = 5
    c.beginPath()
    c.ellipse(640, Y0, ring * 370, ring * 118, 0, 0, Math.PI)
    c.stroke()
  }

  // columns wound with flowers
  for (const d of [1180, 880, 580]) {
    for (const side of [-1, 1]) {
      const x = 640 + side * d
      const g = c.createLinearGradient(x - 34, 0, x + 34, 0)
      for (const [at, color] of [[0, '#8a4a1a'], [0.35, '#fff0c0'], [0.6, '#e8b04a'], [1, '#7a3a12']] as const) g.addColorStop(at, color)
      c.fillStyle = g
      c.fillRect(x - 30, 150, 60, FLOOR - 130)
      c.fillRect(x - 46, 132, 92, 26)
      for (let i = 0; i < 15; i++) flower(c, x + Math.sin(i * 0.9) * 34, 180 + i * 36, 21, [RUBY, IVORY, PEACH][i % 3]!, i)
    }
  }

  // hedges, then a mosaic floor
  for (const [y, color] of [[FLOOR - 70, '#0a4a34'], [FLOOR - 20, '#0f6a44']] as const) {
    for (let i = 0; i < 74; i++) disc(c, X0 + i * 37, y + rand() * 26, 42 + rand() * 16, color)
  }
  c.fillStyle = fade(c, FLOOR, Y0 + H, ['#a8323a', '#4a0820'])
  c.fillRect(X0, FLOOR + 10, W, Y0 + H - FLOOR)
  c.strokeStyle = '#ffd77a66'
  c.lineWidth = 4
  for (let i = -14; i <= 14; i++) {
    c.beginPath()
    c.moveTo(640 + i * 46, FLOOR + 10)
    c.lineTo(640 + i * 170, Y0 + H)
    c.stroke()
  }
  for (let i = 0; i < 260; i++) {
    const x = X0 + rand() * W
    disc(c, x, FLOOR - 90 + rand() * 90, 3 + rand() * 5, ['#ff8fa0', '#ffe9b0', '#ffb060', '#e88ae0'][i % 4]!)
  }
}

const PARASOLS = [
  { d: 1010, y: 120, r: 92, colors: ['#e8244f', '#ffe0a0'] }, { d: 730, y: 60, r: 78, colors: ['#ff8a3a', '#fff0d0'] },
  { d: 480, y: 130, r: 66, colors: ['#c03ab0', '#ffd0f0'] }, { d: 250, y: 40, r: 58, colors: ['#e8244f', '#ffd77a'] }
] as const

function parasol(c: Ctx, x: number, y: number, r: number, colors: readonly [string, string], tilt: number): void {
  c.strokeStyle = GOLD
  c.lineWidth = 2
  c.beginPath()
  c.moveTo(x, WORLD.y)
  c.lineTo(x, y - r * 0.7)
  c.stroke()
  c.save()
  c.translate(x, y)
  c.rotate(tilt)
  for (let i = 0; i < 8; i++) {
    c.fillStyle = colors[i % 2]!
    c.beginPath()
    c.moveTo(0, -r * 0.75)
    c.quadraticCurveTo(-r + i * r / 4, -r * 0.6, -r + i * r / 4, 0)
    c.quadraticCurveTo(-r + (i + 0.5) * r / 4, r * 0.16, -r + (i + 1) * r / 4, 0)
    c.quadraticCurveTo(-r + (i + 1) * r / 4, -r * 0.6, 0, -r * 0.75)
    c.fill()
    disc(c, -r + (i + 0.5) * r / 4, r * 0.18, 3.5, GOLD)
  }
  c.restore()
}

function butterfly(c: Ctx, x: number, y: number, s: number, flap: number, color: string): void {
  c.save()
  c.translate(x, y)
  c.rotate(Math.sin(flap * 0.2) * 0.4)
  const wing = 0.35 + Math.abs(Math.sin(flap)) * 0.65
  for (const side of [-1, 1]) {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(side * 13 * s * wing, -7 * s, 13 * s * wing, 15 * s, side * 0.5, 0, TAU)
    c.ellipse(side * 10 * s * wing, 11 * s, 9 * s * wing, 10 * s, -side * 0.4, 0, TAU)
    c.fill()
    disc(c, side * 15 * s * wing, -9 * s, 4 * s, '#fff6d0')
  }
  c.fillStyle = '#4a1a08'
  c.fillRect(-1.6 * s, -13 * s, 3.2 * s, 30 * s)
  c.restore()
}

function drawGarden(c: Ctx, t: number, fury: number): void {
  for (const side of [-1, 1]) {
    PARASOLS.forEach((p, i) => {
      const y = p.y + Math.sin(t * 0.6 + i * 1.4 + side) * 26
      parasol(c, 640 + side * p.d, y, p.r, p.colors, Math.sin(t * 0.9 + i + side) * (0.1 + fury * 0.12))
    })
    // the flowers breathe, and throw themselves open on a win
    BLOOMS.forEach((b, i) => {
      const x = 640 + side * b.d
      if (fury > 0.1) glow(c, x, b.y, b.r * 1.9, `#ffe08a${Math.round(Math.min(1, fury * 0.5) * 200).toString(16).padStart(2, '0')}`)
      flower(c, x, b.y, b.r, b.colors, Math.sin(t * 0.5 + i * 1.9 + side) * 0.12, 0.96 + Math.sin(t * 0.9 + i * 1.3) * 0.04 + fury * 0.13)
    })
  }
  for (let i = 0; i < 26; i++) { // falling petals
    const y = (i * 71 + t * (26 + i % 5 * 9)) % 1120 - 150
    c.save()
    c.translate(-560 + (i * 397) % 2400 + Math.sin(t * 0.8 + i) * 44, y)
    c.rotate(t * 0.7 + i)
    c.fillStyle = ['#ff8fa0', '#ffe0b0', '#ff5a7a', '#ffc0ea'][i % 4]!
    c.beginPath()
    c.ellipse(0, 0, 9, 5, 0, 0, TAU)
    c.fill()
    c.restore()
  }
  for (let i = 0; i < 12; i++) {
    const x = 640 + Math.sin(t * 0.17 + i * 2.1) * 1150
    const y = 330 + Math.sin(t * 0.43 + i * 1.7) * 230
    butterfly(c, x, y, 0.9 + i % 3 * 0.35, t * (5 + i % 4) + i, ['#ffb02a', '#ff5a8a', '#7ae0ff', '#d08aff'][i % 4]!)
  }
}

export const GARDEN: Skin = {
  id: 'garden',
  name: 'Garden',
  sign: 'Golden Garden',
  confetti: ['#ff5a7a', '#ffd77a', '#ffffff', '#d048c0', '#ff9a4a'],
  // a music box, five notes and nothing sour
  tune: { step: 0.08, root: 74, lead: 'sine', deal: [0, 4, 7, 9, 12, 9, 7, 4], draw: [2, 7, 9, 12, 14, 12, 9, 16], win: [0, 4, 7, 9, 12, 14, 16, 19] },
  paint: paintGarden,
  draw: drawGarden
}
