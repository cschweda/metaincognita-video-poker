export type SkinId = 'classic' | 'canal' | 'garden' | 'strip'

export interface Tune {
  /** seconds per step */
  step: number
  /** MIDI note the numbers below count from */
  root: number
  lead: OscillatorType
  /** eight steps as the cards go out, eight more on the draw; null rests */
  deal: readonly (number | null)[]
  draw: readonly (number | null)[]
  /** climbs again and again for as long as the win lasts */
  win: readonly number[]
}

export interface Skin {
  id: Exclude<SkinId, 'classic'>
  name: string
  /** the lettering over the machine */
  sign: string
  confetti: readonly string[]
  tune: Tune
  /** the still part of the scene, painted once per window size */
  paint: (c: CanvasRenderingContext2D) => void
  /** what moves; `fury` runs from 0 (calm) to 2 (a royal) and fades */
  draw: (c: CanvasRenderingContext2D, t: number, fury: number) => void
}

/** Every scene is painted in this space, centered on x = 640, and cropped to the window. */
export const WORLD = { x: -680, y: -160, w: 2640, h: 1160 } as const
