import { CANAL } from './canal'
import { GARDEN } from './garden'
import { STRIP } from './strip'
import type { Skin } from './types'

/** The looks a visitor can pick besides Classic, which is the app's own styling. */
export const SKINS: readonly Skin[] = [CANAL, GARDEN, STRIP]
