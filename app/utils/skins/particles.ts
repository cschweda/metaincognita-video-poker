// Coins, confetti and sparks over the machine. Capped, so a big win can't pile up work.
import { TAU, type Ctx } from './paint'

export const MAX_PARTICLES = 320

interface Particle {
  kind: 'coin' | 'spark' | 'confetti'
  x: number
  y: number
  vx: number
  vy: number
  gravity: number
  life: number
  decay: number
  size: number
  color: string
}

export class Particles {
  private pool: Particle[] = []
  get count(): number {
    return this.pool.length
  }

  clear(): void {
    this.pool = []
  }

  private add(p: Particle): void {
    if (this.pool.length < MAX_PARTICLES) this.pool.push(p)
  }

  coins(x: number, y: number, spread: number, n: number): void {
    for (let i = 0; i < n; i++) {
      this.add({ kind: 'coin', x: x + (Math.random() - 0.5) * spread, y, vx: (Math.random() - 0.5) * 13, vy: -9 - Math.random() * 13, gravity: 0.42, life: 1, decay: 0.007, size: 8 + Math.random() * 9, color: '#ffd23f' })
    }
  }

  confetti(x: number, y: number, spread: number, n: number, colors: readonly string[]): void {
    for (let i = 0; i < n; i++) {
      this.add({ kind: 'confetti', x: x + (Math.random() - 0.5) * spread, y, vx: (Math.random() - 0.5) * 8, vy: -3 - Math.random() * 8, gravity: 0.13, life: 1, decay: 0.006, size: 5 + Math.random() * 6, color: colors[i % colors.length]! })
    }
  }

  /** A ring of sparks that hang, fall and fade. */
  burst(x: number, y: number, color: string, n: number, speed: number): void {
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU
      const v = speed * (i % 2 ? 1 : 0.6) + Math.random() * 0.8
      this.add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, gravity: 0.05, life: 1, decay: 0.018, size: 3.6, color })
    }
  }

  step(dt: number, floor: number): void {
    for (const p of this.pool) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vy += p.gravity * dt
      p.life -= p.decay * dt
    }
    this.pool = this.pool.filter(p => p.life > 0 && !(p.vy > 0 && p.y > floor))
  }

  draw(c: Ctx, seconds: number): void {
    const oval = (x: number, y: number, rx: number, ry: number, fill: string): void => {
      c.fillStyle = fill
      c.beginPath()
      c.ellipse(x, y, rx, ry, 0, 0, TAU)
      c.fill()
    }
    for (const p of this.pool) {
      c.globalAlpha = Math.min(1, p.life * 1.6)
      if (p.kind === 'coin') {
        const w = Math.abs(Math.cos(seconds * 9 + p.size * 7)) * p.size + 2 // spinning edge-on
        oval(p.x + 2, p.y + 2, w, p.size, '#a34a00')
        oval(p.x, p.y, w, p.size, p.color)
        oval(p.x - w * 0.2, p.y - p.size * 0.2, w * 0.45, p.size * 0.5, '#fff6b0')
      } else if (p.kind === 'confetti') {
        c.fillStyle = p.color
        c.fillRect(p.x, p.y, p.size, p.size * 1.5 * Math.cos(seconds * 7 + p.size * 9))
      } else {
        oval(p.x, p.y, p.size, p.size, p.color)
      }
    }
    c.globalAlpha = 1
  }
}
