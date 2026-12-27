import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import type { Card } from '~/utils/cards'
import { createDeck, cryptoRandomInt, shuffle } from '~/utils/cards'
import { classifyForPayTable } from '~/utils/classify'
import { PAY_TABLES, getPayForHand } from '~/utils/payTables'
import type { PayTableDef } from '~/utils/payTables'
import type { HoldAnalysis } from '~/utils/evCalculator'
import { analyzeHandAsync } from '~/utils/evAnalysisClient'
import { replayHandsThroughPersona, PERSONAS } from '~/utils/botPersonas'
import { formatDollars } from '~/utils/format'
import type { DealtHand, PersonaResult } from '~/utils/botPersonas'
import { averageMultiplier, drawMultiplier, FEATURES, featureReturn } from '~/utils/multipliers'
import type { FeatureId } from '~/utils/multipliers'
import { BUY_IN, DEFAULT_GOAL } from '~/utils/sessionGoal'

export type GamePhase = 'idle' | 'dealing' | 'dealt' | 'drawing' | 'result'

export interface HandHistoryEntry {
  handNumber: number
  /** The machine it was played on */
  payTableId: string
  dealtCards: Card[]
  finalCards: Card[]
  playerHeld: number[]
  optimalHeld: number[]
  playerEV: number
  optimalEV: number
  mistakeCost: number
  /** The exact-EV analysis for this hand has landed (false: pending or failed) */
  analyzed: boolean
  /** Same test as stats.totalMistakes — the one definition of a mistake */
  wasMistake: boolean
  /** The optimal play was on show at some point before the draw */
  hinted: boolean
  handResult: string | null
  payout: number
  /** Every coin riding on it, the extra bet included */
  bet: number
  feature: FeatureId
  /** What the pay was multiplied by; 1 when nothing was */
  multiplier: number
  /** Credits on the machine once this hand was paid (reflects inserted credits) */
  balanceAfter: number
}

/** EV-per-coin gap below which two holds count as equally good (float noise) */
export const MISTAKE_EV_TOLERANCE = 0.0001

export interface SessionStats {
  handsPlayed: number
  handsWon: number
  totalWagered: number
  totalReturned: number
  totalMistakes: number
  totalEVLost: number
}

export const useGameStore = defineStore('game', () => {
  // --- Configuration ---
  const payTableId = ref<string>('job-9-6')
  const denomination = ref<number>(0.25)
  /** The pay table's column. The whole bet is betTotal. */
  const coinsBet = ref<number>(5)
  /** The extra being paid for. Like the hints, a preference that outlives a session. */
  const feature = ref<FeatureId>('none')
  const betTotal = computed(() => coinsBet.value * FEATURES[feature.value].cost)
  /** What is riding on the hand on the table, or rode on the last one */
  const handBet = ref<number>(5)
  /** The multiplier on show for this hand. Null until there is one, and a losing hand never learns what it missed. */
  const multiplier = ref<number | null>(null)
  // Show the optimal play while the player is still deciding. Off = quiz
  // mode: the analysis is revealed only after the draw, so the mistake count
  // measures the player's own decisions. A preference, not session state —
  // it survives resetSession.
  const showHints = ref<boolean>(true)

  // --- Game state ---
  const phase = ref<GamePhase>('idle')
  const credits = ref<number>(BUY_IN)
  /** Coins to leave with, or null for practice. A goal session has no cash machine. */
  const goal = ref<number | null>(DEFAULT_GOAL)
  /** Every coin put in this session: what up and down are measured from */
  const bought = ref<number>(BUY_IN)
  /** The money is in your pocket. Only a new session deals again. */
  const cashedOut = ref<boolean>(false)
  const hand = ref<(Card | null)[]>([null, null, null, null, null])
  const held = ref<boolean[]>([false, false, false, false, false])
  const faceDown = ref<boolean[]>([true, true, true, true, true])
  const deck = ref<Card[]>([])

  // --- Result ---
  const resultHandName = ref<string | null>(null)
  const resultPayout = ref<number>(0)
  const winningRowIndex = ref<number>(-1)

  // --- EV Analysis (Phase 2) ---
  const allHoldOptions = ref<HoldAnalysis[]>([])
  const optimalPlay = ref<HoldAnalysis | null>(null)
  const playerAnalysis = ref<HoldAnalysis | null>(null)
  const lastMistakeCost = ref<number>(0)
  const wasOptimal = ref<boolean>(true)
  const analysisPending = ref<boolean>(false)
  const analysisError = ref<boolean>(false)

  // Guards against stale worker responses (new deal / reset supersedes old analysis)
  let analysisToken = 0
  // Drawn with the cards, shown when its moment comes
  let ticket = 1
  // Hands the player drew before their analysis arrived, keyed by the deal's
  // analysis token, each carrying the wager it was played for. A map, not a
  // slot: a fast player can draw two hands before either analysis lands, and
  // every one of them must still be back-filled when its own analysis arrives.
  interface PendingDrawReconcile {
    playerHeldIndices: number[]
    handNumber: number
    wagerDollars: number
  }
  const pendingDrawReconciles = new Map<number, PendingDrawReconcile>()

  // --- Hand history ---
  // Uncapped, like dealtDecks: the profit trend, sparkline, export and counts
  // all fold over the whole session, so truncating here would silently
  // desynchronize them from `stats`. Views that only need recent hands slice.
  const handHistory = ref<HandHistoryEntry[]>([])

  // --- Dealt decks for persona replay ---
  const dealtDecks = ref<DealtHand[]>([])

  // --- Session timing ---
  const sessionStartTime = ref<number>(Date.now())
  // Reactive clock: Date.now() in a computed never re-evaluates on its own.
  // BankrollPanel ticks this on an interval; draw() ticks it per hand.
  const now = ref<number>(Date.now())

  // Deal/draw animation timers, cancelled on reset so a pending flip can't
  // mutate a session that no longer owns it (e.g. navigating home mid-draw)
  let animationTimers: ReturnType<typeof setTimeout>[] = []

  function scheduleAnimation(fn: () => void, ms: number) {
    const timer = setTimeout(() => {
      animationTimers = animationTimers.filter(t => t !== timer)
      fn()
    }, ms)
    animationTimers.push(timer)
  }

  function clearAnimationTimers() {
    for (const timer of animationTimers) clearTimeout(timer)
    animationTimers = []
  }

  // --- Persona comparison results ---
  const personaResults = ref<PersonaResult[]>([])
  const sessionEnded = ref<boolean>(false)

  // --- Session stats ---
  const stats = ref<SessionStats>({
    handsPlayed: 0,
    handsWon: 0,
    totalWagered: 0,
    totalReturned: 0,
    totalMistakes: 0,
    totalEVLost: 0
  })

  // --- Computed ---
  const payTable = computed<PayTableDef>(() => PAY_TABLES[payTableId.value]!)

  const canBet = computed(() => phase.value === 'idle' || phase.value === 'result')
  const canHold = computed(() => phase.value === 'dealt')
  const canDeal = computed(() => canBet.value && !cashedOut.value && credits.value >= betTotal.value)
  const canDraw = computed(() => phase.value === 'dealt')
  const anyHeld = computed(() => held.value.some(h => h))

  const creditsAsDollars = computed(() => formatDollars(credits.value, denomination.value))
  const betAsDollars = computed(() => formatDollars(betTotal.value, denomination.value))

  /** Up or down on the session. A bet leaves the moment it is made. */
  const netCoins = computed(() => credits.value - bought.value)
  /** Every machine with a finished hand this session, in the order first played. */
  const tablesPlayed = computed<PayTableDef[]>(() =>
    [...new Set(handHistory.value.map(h => h.payTableId).reverse())].map(id => PAY_TABLES[id]!))
  /** There is money to take to another machine, and no bet still riding on this one. */
  const canMove = computed(() => canBet.value && !cashedOut.value && (goal.value === null ? credits.value > 0 : credits.value >= coinsBet.value))
  const goalReached = computed(() => goal.value !== null && canBet.value && credits.value >= goal.value)
  const broke = computed(() => goal.value !== null && canBet.value && credits.value < coinsBet.value)

  /** What perfect play returns on this machine with this extra, in percent */
  const expectedReturn = computed(() => featureReturn(payTableId.value, feature.value))

  const effectiveReturn = computed(() => {
    if (stats.value.totalWagered === 0) return 0
    return (stats.value.totalReturned / stats.value.totalWagered) * 100
  })

  const sessionElapsedMinutes = computed(() => {
    return Math.round((now.value - sessionStartTime.value) / 60000)
  })

  const handsPerHour = computed(() => {
    const minutes = (now.value - sessionStartTime.value) / 60000
    if (minutes < 0.5) return 0
    return Math.round(stats.value.handsPlayed / minutes * 60)
  })

  const effectiveHourlyRate = computed(() => {
    const minutes = (now.value - sessionStartTime.value) / 60000
    if (minutes < 0.5) return 0
    const netCredits = stats.value.totalReturned - stats.value.totalWagered
    const netDollars = netCredits * denomination.value
    return (netDollars / minutes) * 60
  })

  function tickClock() {
    now.value = Date.now()
  }

  // Live analysis: matches current hold selection against the precomputed 32 options
  const currentHoldAnalysis = computed<HoldAnalysis | null>(() => {
    if (phase.value !== 'dealt' || allHoldOptions.value.length === 0) return null
    const heldIndices = held.value
      .map((h, i) => h ? i : -1)
      .filter(i => i >= 0)
    return findHoldOption(heldIndices)
  })

  function findHoldOption(heldIndices: number[]): HoldAnalysis | null {
    return allHoldOptions.value.find(opt =>
      opt.heldIndices.length === heldIndices.length
      && opt.heldIndices.every(idx => heldIndices.includes(idx))
    ) ?? null
  }

  // --- Actions ---

  function setPayTable(id: string) {
    if (!canBet.value) return
    if (!PAY_TABLES[id]) return
    payTableId.value = id
    // Walking to another machine takes the session along: the money, the goal
    // and the hands so far. Each dealt hand remembers the table it was dealt on.
    if (cashedOut.value) {
      resetSession()
    } else {
      resetGame()
    }
  }

  /** Another way to bet, between hands only. */
  function setFeature(id: FeatureId) {
    if (canBet.value) feature.value = id
  }

  function toggleHold(index: number) {
    if (!canHold.value) return
    if (index < 0 || index > 4) return
    const updated = [...held.value]
    updated[index] = !updated[index]
    held.value = updated
  }

  function classifyCurrentHand(cards: Card[]): string | null {
    const result = classifyForPayTable(cards, payTable.value)
    return result === 'Nothing' ? null : result
  }

  function deal() {
    if (!canDeal.value) return

    // Dealing after "End Session" resumes the session: the frozen persona
    // comparison no longer matches live play, so clear it until the next end.
    if (sessionEnded.value) {
      sessionEnded.value = false
      personaResults.value = []
    }

    hinted = showHints.value

    // Deduct bet
    handBet.value = betTotal.value
    credits.value -= handBet.value
    multiplier.value = null

    // Reset state
    resultHandName.value = null
    resultPayout.value = 0
    winningRowIndex.value = -1
    held.value = [false, false, false, false, false]
    allHoldOptions.value = []
    optimalPlay.value = null
    playerAnalysis.value = null
    lastMistakeCost.value = 0
    wasOptimal.value = true
    analysisError.value = false

    // Shuffle and deal 5 cards, keep rest as draw pile
    const fullDeck = shuffle(createDeck())
    hand.value = fullDeck.slice(0, 5)
    deck.value = fullDeck.slice(5)

    // Start face down, flip with stagger
    faceDown.value = [true, true, true, true, true]
    phase.value = 'dealing'

    // Save dealt deck for persona replay
    const dealtCards = fullDeck.slice(0, 5)
    const remainingCards = fullDeck.slice(5)
    const pt = payTable.value
    // Settled now, with the cards, so nothing the player does can change it
    const extra = FEATURES[feature.value]
    ticket = extra.id === 'none' || (extra.id === 'head-start' && classifyCurrentHand(dealtCards) === null)
      ? 1
      : drawMultiplier(extra, cryptoRandomInt)
    // A replay never draws more than five cards, so only the top five of the
    // draw pile are kept — the full 47 added ~4KB to every hand of a session.
    dealtDecks.value.push({ cards: [...dealtCards], remaining: remainingCards.slice(0, 5), payTableId: pt.id, bet: handBet.value, multiplier: ticket })
    const deckEntryIndex = dealtDecks.value.length - 1

    // Start EV computation in the worker, in parallel with the deal animation
    const coins = coinsBet.value
    const token = ++analysisToken
    analysisPending.value = true

    analyzeHandAsync(dealtCards, pt.id, remainingCards, coins).then((options) => {
      // A newer deal or a reset may have superseded this hand on screen, but
      // the analysis still belongs to its own hand for record-keeping.
      const isCurrent = token === analysisToken

      // Record the exact optimal hold so Perfect Pat replays true optimal
      // (guard against the session having been reset in the meantime)
      const entry = dealtDecks.value[deckEntryIndex]
      if (entry && entry.cards.every((cd, i) => cd.id === dealtCards[i]!.id)) {
        entry.optimalHeld = options[0]?.heldIndices ?? []
        // The session was ended before this analysis landed, so Perfect Pat
        // replayed this hand from the strategy table; replay with the exact hold
        if (sessionEnded.value && deckEntryIndex < stats.value.handsPlayed) endSession()
      }

      // If the player already drew this hand, back-fill mistake tracking
      reconcilePendingDraw(token, options, isCurrent)

      if (!isCurrent) return
      analysisPending.value = false
      allHoldOptions.value = options
      optimalPlay.value = options[0] || null
    }).catch((err) => {
      console.error('EV analysis failed for this hand:', err)
      // A reconcile recorded for this hand can never complete now
      pendingDrawReconciles.delete(token)
      if (token !== analysisToken) return
      analysisPending.value = false
      analysisError.value = true
    })

    for (let i = 0; i < 5; i++) {
      scheduleAnimation(() => {
        const updated = [...faceDown.value]
        updated[i] = false
        faceDown.value = updated
      }, (i + 1) * 100)
    }

    scheduleAnimation(() => {
      faceDown.value = [false, false, false, false, false]
      if (feature.value === 'head-start' && ticket > 1) multiplier.value = ticket
      phase.value = 'dealt'
    }, 600)
  }

  function draw() {
    if (!canDraw.value) return

    // Capture player's held indices before draw
    const playerHeldIndices = held.value
      .map((h, i) => h ? i : -1)
      .filter(i => i >= 0)

    // Capture dealt hand for history, and the wager this hand is played for
    const dealtCards = [...hand.value] as Card[]
    // A misplayed card costs what the hand would have paid, so multiplied hands
    // cost more. A Lucky Dip isn't known yet: it counts at its average.
    const wagerDollars = coinsBet.value * denomination.value
      * (feature.value === 'lucky-dip' ? averageMultiplier(FEATURES['lucky-dip']) : ticket)

    phase.value = 'drawing'

    // Flip non-held cards face down
    const newFd = held.value.map(h => !h)
    faceDown.value = newFd

    scheduleAnimation(() => {
      // Replace non-held cards from deck
      const newHand = [...hand.value] as Card[]
      let drawIndex = 0
      for (let i = 0; i < 5; i++) {
        if (!held.value[i]) {
          newHand[i] = deck.value[drawIndex]!
          drawIndex++
        }
      }
      hand.value = newHand

      // Flip replacements back face-up with stagger
      let delay = 0
      for (let i = 0; i < 5; i++) {
        if (!held.value[i]) {
          const cardIdx = i
          scheduleAnimation(() => {
            const updated = [...faceDown.value]
            updated[cardIdx] = false
            faceDown.value = updated
          }, delay + 200)
          delay += 100
        }
      }

      scheduleAnimation(() => {
        faceDown.value = [false, false, false, false, false]

        // Evaluate hand
        const finalCards = hand.value.filter((c): c is Card => c !== null)
        const handName = classifyCurrentHand(finalCards)
        resultHandName.value = handName

        if (handName) {
          const payout = getPayForHand(payTable.value, handName, coinsBet.value) * ticket
          resultPayout.value = payout
          multiplier.value = ticket > 1 ? ticket : null
          credits.value += payout
          winningRowIndex.value = payTable.value.hands.findIndex(h => h.name === handName)
          // Paid less than it cost is not a win
          if (payout >= handBet.value) stats.value.handsWon++
          stats.value.totalReturned += payout
        } else {
          resultPayout.value = 0
          winningRowIndex.value = -1
        }

        // Update stats
        stats.value.handsPlayed++
        stats.value.totalWagered += handBet.value
        tickClock()

        // Evaluate the player's decision against optimal. The analysis runs
        // in a worker, so a fast player can reach the result before it lands;
        // in that case the hand is reconciled when the analysis arrives.
        const optimal = optimalPlay.value
        const playerOption = findHoldOption(playerHeldIndices)
        const analysisReady = optimal !== null && playerOption !== null

        if (analysisReady) {
          playerAnalysis.value = playerOption
          const evDiff = optimal.expectedValue - playerOption.expectedValue
          wasOptimal.value = evDiff < MISTAKE_EV_TOLERANCE
          lastMistakeCost.value = evDiff * wagerDollars
          if (!wasOptimal.value) {
            stats.value.totalMistakes++
            stats.value.totalEVLost += lastMistakeCost.value
          }
        } else {
          // analysisToken still identifies this hand's deal: nothing
          // increments it between deal and draw except a reset, which
          // cancels this timer
          pendingDrawReconciles.set(analysisToken, {
            playerHeldIndices,
            handNumber: stats.value.handsPlayed,
            wagerDollars
          })
        }

        // Add to hand history
        handHistory.value.unshift({
          handNumber: stats.value.handsPlayed,
          payTableId: payTableId.value,
          dealtCards: dealtCards.filter((c): c is Card => c !== null),
          finalCards: [...finalCards],
          playerHeld: playerHeldIndices,
          optimalHeld: analysisReady ? optimal.heldIndices : [],
          playerEV: analysisReady ? playerOption.expectedValue : 0,
          optimalEV: analysisReady ? optimal.expectedValue : 0,
          mistakeCost: analysisReady ? lastMistakeCost.value : 0,
          analyzed: analysisReady,
          wasMistake: analysisReady && !wasOptimal.value,
          hinted,
          handResult: handName,
          payout: resultPayout.value,
          bet: handBet.value,
          feature: feature.value,
          multiplier: handName ? ticket : 1,
          balanceAfter: credits.value
        })

        // The inactivity timeout may have ended the session while this hand
        // was live; now that it is complete, the bots replay it too, so
        // "You" and the personas keep scoring the same hands.
        if (sessionEnded.value) endSession()

        phase.value = 'result'
      }, delay + 400)
    }, 400)
  }

  /**
   * The player drew before the worker finished analyzing the deal.
   * Back-fill mistake tracking for that hand now that the analysis is in —
   * even if the player has already dealt the next hand.
   */
  function reconcilePendingDraw(token: number, options: HoldAnalysis[], isCurrent: boolean) {
    const pending = pendingDrawReconciles.get(token)
    if (!pending) return
    pendingDrawReconciles.delete(token)
    const { playerHeldIndices, handNumber, wagerDollars } = pending

    const optimal = options[0]
    const playerOption = options.find(opt =>
      opt.heldIndices.length === playerHeldIndices.length
      && opt.heldIndices.every(idx => playerHeldIndices.includes(idx))
    )
    if (!optimal || !playerOption) return

    const evDiff = optimal.expectedValue - playerOption.expectedValue
    const optimalNow = evDiff < MISTAKE_EV_TOLERANCE
    // Priced at the wager the hand was played for, not today's denomination
    const cost = evDiff * wagerDollars

    const entry = handHistory.value.find(h => h.handNumber === handNumber)
    if (entry) {
      entry.optimalHeld = optimal.heldIndices
      entry.playerEV = playerOption.expectedValue
      entry.optimalEV = optimal.expectedValue
      entry.mistakeCost = cost
      entry.analyzed = true
      entry.wasMistake = !optimalNow
    }

    if (!optimalNow) {
      stats.value.totalMistakes++
      stats.value.totalEVLost += cost
    }

    // Only touch the live "last hand" indicators while that hand is on screen
    if (isCurrent) {
      playerAnalysis.value = playerOption
      wasOptimal.value = optimalNow
      lastMistakeCost.value = cost
    }
  }

  // Hints seen at any point before the draw count, so switching them off last doesn't hide it
  let hinted = false
  watch(showHints, (on) => {
    if (on && phase.value !== 'drawing') hinted = true
  }, { flush: 'sync' })

  function dealOrDraw() {
    if (phase.value === 'dealt') {
      draw()
    } else if (canBet.value) {
      deal()
    }
  }

  function insertCredits() {
    // Like feeding a real machine: adds money, the session continues
    if (goal.value !== null) return
    credits.value += BUY_IN
    bought.value += BUY_IN
  }

  /**
   * Change the denomination. Every dollar figure in the session is coins ×
   * denomination, so a change mid-session would silently re-price hands
   * already played; once a hand has been dealt the change starts a fresh
   * session instead, exactly as PLAY on the setup page does.
   */
  function setDenomination(value: number) {
    if (!(value > 0)) return
    if (stats.value.handsPlayed > 0 || phase.value !== 'idle') {
      resetSession()
    }
    denomination.value = value
  }

  function resetGame() {
    // Invalidate any in-flight worker analysis — it belongs to a cleared hand
    analysisToken++
    analysisPending.value = false
    analysisError.value = false

    // A pending flip timer must never mutate the cleared table
    clearAnimationTimers()

    phase.value = 'idle'
    hand.value = [null, null, null, null, null]
    held.value = [false, false, false, false, false]
    faceDown.value = [true, true, true, true, true]
    deck.value = []
    resultHandName.value = null
    resultPayout.value = 0
    winningRowIndex.value = -1
    multiplier.value = null
    allHoldOptions.value = []
    optimalPlay.value = null
    playerAnalysis.value = null
    lastMistakeCost.value = 0
    wasOptimal.value = true
  }

  function resetSession() {
    stats.value = { handsPlayed: 0, handsWon: 0, totalWagered: 0, totalReturned: 0, totalMistakes: 0, totalEVLost: 0 }
    credits.value = BUY_IN
    bought.value = BUY_IN
    cashedOut.value = false
    handHistory.value = []
    dealtDecks.value = []
    // Only here, not in resetGame: a pay-table switch within a variant keeps
    // the session, so hands already drawn must still be graded
    pendingDrawReconciles.clear()
    personaResults.value = []
    sessionEnded.value = false
    sessionStartTime.value = Date.now()
    now.value = Date.now()
    resetGame()
  }

  /**
   * End the session and run persona comparison.
   * Replays the completed hands through each bot persona to show
   * how they would have done with the same cards. A hand that was dealt
   * but never drawn is excluded — the player never finished it.
   */
  function endSession() {
    const completed = dealtDecks.value.slice(0, stats.value.handsPlayed)
    if (completed.length === 0) return

    const results: PersonaResult[] = []
    for (const persona of PERSONAS) {
      results.push(
        replayHandsThroughPersona(
          persona.id,
          completed,
          payTable.value,
          coinsBet.value
        )
      )
    }
    personaResults.value = results
    sessionEnded.value = true
  }

  /** Take the money and stop. Losing the last of it counts: there is nothing left to stop. */
  function cashOut() {
    if (cashedOut.value || !canBet.value || stats.value.handsPlayed === 0) return
    endSession()
    cashedOut.value = true
  }

  /** What to leave with. It is set before a session, never during one. */
  function setGoal(coins: number | null) {
    if (stats.value.handsPlayed === 0 && phase.value === 'idle') goal.value = coins
  }

  return {
    // State
    payTableId,
    denomination,
    coinsBet,
    feature,
    betTotal,
    handBet,
    multiplier,
    showHints,
    phase,
    credits,
    goal,
    bought,
    cashedOut,
    hand,
    held,
    faceDown,
    deck,
    resultHandName,
    resultPayout,
    winningRowIndex,
    stats,

    // EV Analysis
    allHoldOptions,
    optimalPlay,
    playerAnalysis,
    lastMistakeCost,
    wasOptimal,
    analysisPending,
    analysisError,
    handHistory,

    // Persona comparison
    personaResults,
    sessionEnded,
    dealtDecks,

    // Computed
    payTable,
    canBet,
    canHold,
    canDeal,
    canDraw,
    anyHeld,
    creditsAsDollars,
    betAsDollars,
    netCoins,
    goalReached,
    tablesPlayed,
    canMove,
    broke,
    effectiveReturn,
    expectedReturn,
    currentHoldAnalysis,
    sessionElapsedMinutes,
    handsPerHour,
    effectiveHourlyRate,

    // Actions
    setPayTable,
    setFeature,
    toggleHold,
    deal,
    draw,
    dealOrDraw,
    insertCredits,
    setDenomination,
    tickClock,
    resetGame,
    resetSession,
    endSession,
    cashOut,
    setGoal
  }
})
