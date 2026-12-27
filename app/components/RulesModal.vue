<script setup lang="ts">
import { formatDollars, formatSignedDollars } from '~/utils/format'
import { FEATURE_LIST, featureReturn, per100Hands, tickets } from '~/utils/multipliers'
import { PAY_TABLES, PAY_TABLE_GROUPS } from '~/utils/payTables'
import { VARIANT_RULES } from '~/utils/variantRules'

const props = defineProps<{
  variant: string
}>()

const open = defineModel<boolean>('open', { default: false })
const trophies = useTrophyStore()
watch(open, (now) => {
  if (now) trophies.earn('rules')
})

const rules = computed(() => VARIANT_RULES[props.variant])
/** The best pay table of this game, for the price of the extras */
const extrasTable = computed(() => PAY_TABLES[PAY_TABLE_GROUPS.find(g => g.variant === props.variant)?.tables[0] ?? 'job-9-6']!)
</script>

<template>
  <UModal
    v-model:open="open"
    :title="rules ? `${rules.variant} — Rules & Strategy` : 'Rules'"
    close-icon="i-lucide-x"
  >
    <template #body>
      <div
        v-if="rules"
        class="rules-body"
      >
        <!-- Overview -->
        <section class="rules-section">
          <h3 class="rules-heading">
            Overview
          </h3>
          <p class="rules-text">
            {{ rules.overview }}
          </p>
        </section>

        <!-- Quick facts -->
        <section class="rules-section">
          <h3 class="rules-heading">
            Quick Facts
          </h3>
          <div class="rules-facts">
            <div class="rules-fact">
              <span class="rules-fact__label">Deck</span>
              <span class="rules-fact__value">{{ rules.deckSize }} cards</span>
            </div>
            <div class="rules-fact">
              <span class="rules-fact__label">Wild Cards</span>
              <span class="rules-fact__value">{{ rules.wildCards }}</span>
            </div>
            <div class="rules-fact">
              <span class="rules-fact__label">Min. Paying Hand</span>
              <span class="rules-fact__value">{{ rules.minPayingHand }}</span>
            </div>
          </div>
        </section>

        <!-- Hand rankings -->
        <section class="rules-section">
          <h3 class="rules-heading">
            Hand Rankings (highest to lowest)
          </h3>
          <ol class="rules-rankings">
            <li
              v-for="(hand, i) in rules.handRankings"
              :key="i"
              class="rules-ranking"
            >
              {{ hand }}
            </li>
          </ol>
        </section>

        <!-- Pay table variants (JoB has multiple) -->
        <section
          v-if="rules.payTableVariants?.length"
          class="rules-section"
        >
          <h3 class="rules-heading">
            Pay Table Variants
          </h3>
          <div class="rules-ptv">
            <div
              v-for="(ptv, i) in rules.payTableVariants"
              :key="i"
              class="rules-ptv__item"
            >
              <div class="rules-ptv__header">
                <span class="rules-ptv__name">{{ ptv.name }}</span>
                <span
                  class="rules-ptv__return"
                  :class="{
                    'rules-ptv__return--good': ptv.returnPct >= 99,
                    'rules-ptv__return--ok': ptv.returnPct >= 97 && ptv.returnPct < 99,
                    'rules-ptv__return--bad': ptv.returnPct < 97
                  }"
                >
                  {{ ptv.returnPct }}%
                </span>
              </div>
              <p class="rules-ptv__desc">
                {{ ptv.description }}
              </p>
            </div>
          </div>
        </section>

        <!-- Multipliers -->
        <section class="rules-section">
          <h3 class="rules-heading">
            Multipliers
          </h3>
          <p class="rules-text">
            Two extra bets, both optional. <strong>Head Start</strong> doubles the bet: when you're dealt a paying hand, a multiplier from ×2 to ×100 (×3 on average) appears before you draw, and it applies to whatever the hand ends up paying. <strong>Lucky Dip</strong> triples the bet: every winning hand is multiplied, from ×2 to ×10.
          </p>
          <p class="rules-text">
            The best cards to hold never change. A multiplier scales every way of playing the hand by the same amount, so the best one stays the best.
          </p>
          <table
            class="rules-extras"
            data-test="rules-extras"
          >
            <thead>
              <tr>
                <th>{{ extrasTable.shortName }}, bet at 25¢ a coin</th>
                <th>Pays back</th>
                <th>100 hands</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="f in FEATURE_LIST"
                :key="f.id"
              >
                <td>{{ f.name }}, ${{ formatDollars(5 * f.cost, 0.25) }}</td>
                <td>{{ featureReturn(extrasTable.id, f.id) }}%</td>
                <td>{{ formatSignedDollars(per100Hands(extrasTable.id, f.id, 5), 0.25) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="rules-text">
            <template
              v-for="f in FEATURE_LIST.slice(1)"
              :key="f.id"
            >
              {{ f.name }}, out of {{ tickets(f).toLocaleString('en-US') }} tickets: {{ f.bag.map(([m, n]) => `×${m} on ${n}`).join(', ') }}.
            </template>
          </p>
          <p class="rules-text">
            These are our own rules. Casinos have machines like these, but we couldn't find their makers' odds published, so don't expect the same numbers there.
          </p>
        </section>

        <!-- Strategy notes -->
        <section class="rules-section">
          <h3 class="rules-heading">
            Strategy Notes
          </h3>
          <ul class="rules-strategy">
            <li
              v-for="(note, i) in rules.strategyNotes"
              :key="i"
              class="rules-strategy-item"
            >
              {{ note }}
            </li>
          </ul>
        </section>

        <!-- How this differs from other variants -->
        <section
          v-if="rules.strategyDifferences?.length"
          class="rules-section rules-section--diff"
        >
          <h3 class="rules-heading">
            How Strategy Differs from Other Variants
          </h3>
          <ul class="rules-strategy">
            <li
              v-for="(diff, i) in rules.strategyDifferences"
              :key="i"
              class="rules-strategy-item rules-strategy-item--diff"
            >
              {{ diff }}
            </li>
          </ul>
        </section>

        <!-- Strategy complexity -->
        <section
          v-if="rules.strategyComplexity"
          class="rules-section"
        >
          <h3 class="rules-heading">
            Strategy Complexity
          </h3>
          <p class="rules-text">
            {{ rules.strategyComplexity }}
          </p>
        </section>

        <!-- Pay table tip -->
        <section class="rules-section rules-section--tip">
          <h3 class="rules-heading">
            Pay Table Tip
          </h3>
          <p class="rules-text">
            {{ rules.payTableTip }}
          </p>
        </section>
      </div>
    </template>
  </UModal>
</template>

<style scoped>
.rules-extras { width: 100%; margin: 8px 0; border-collapse: collapse; font-size: 0.8rem; color: #dcdcf6; }
.rules-extras th { padding: 4px 6px; text-align: left; font-weight: 600; color: #b9b9dc; }
.rules-extras td { padding: 4px 6px; border-top: 1px solid #33335a; font-variant-numeric: tabular-nums; }

.rules-body {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 4px 0;
  font-family: system-ui, -apple-system, sans-serif;
  color: #e0e0ee;
  font-size: 0.85rem;
  line-height: 1.6;
}

.rules-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rules-heading {
  font-size: 0.78rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #8b9cf7;
  margin: 0;
}

.rules-text {
  margin: 0;
  color: #c8c8da;
}

.rules-facts {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.rules-fact {
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 6px;
  padding: 8px 10px;
  text-align: center;
}

.rules-fact__label {
  display: block;
  font-size: 0.62rem;
  color: #8890b8;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.rules-fact__value {
  display: block;
  font-family: 'Fira Code', monospace;
  font-weight: 700;
  font-size: 0.85rem;
  color: #ffffff;
  margin-top: 2px;
}

.rules-rankings {
  margin: 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.rules-ranking {
  font-family: 'Fira Code', monospace;
  font-size: 0.75rem;
  color: #d0d0e0;
}

.rules-strategy {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.rules-strategy-item {
  color: #c8c8da;
  font-size: 0.82rem;
}

/* Pay table variants */
.rules-ptv {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rules-ptv__item {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 6px;
  padding: 10px 12px;
}

.rules-ptv__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}

.rules-ptv__name {
  font-family: 'Fira Code', monospace;
  font-weight: 700;
  font-size: 0.82rem;
  color: #e0e0ee;
}

.rules-ptv__return {
  font-family: 'Fira Code', monospace;
  font-weight: 700;
  font-size: 0.82rem;
}

.rules-ptv__return--good { color: var(--vp-win); }
.rules-ptv__return--ok { color: #fbbf24; }
.rules-ptv__return--bad { color: var(--vp-loss); }

.rules-ptv__desc {
  font-size: 0.78rem;
  color: #a0a0b8;
  line-height: 1.5;
  margin: 0;
}

.rules-section--diff {
  background: rgba(99, 102, 241, 0.06);
  border: 1px solid rgba(99, 102, 241, 0.15);
  border-radius: 8px;
  padding: 12px 14px;
}

.rules-section--diff .rules-heading {
  color: #818cf8;
}

.rules-strategy-item--diff {
  color: #c4b5fd !important;
  font-size: 0.8rem;
}

.rules-section--tip {
  background: rgba(201, 162, 39, 0.08);
  border: 1px solid rgba(201, 162, 39, 0.2);
  border-radius: 8px;
  padding: 12px 14px;
}

.rules-section--tip .rules-heading {
  color: #fbbf24;
}

.rules-section--tip .rules-text {
  color: #e0d0a0;
}
</style>
