// Where each game sits in the history of video poker. The long version is in the README.

/** What sets each game apart, by the variant names in payTables.ts. */
export const GAME_STORIES: Record<string, { idea: string, trade: string }> = {
  'Jacks or Better': {
    idea: 'The plain game the others grew from: a 52-card deck, five-card draw, and your bet back for a pair of Jacks. Players name its versions by what a full house and a flush pay for each coin, so 9/6 is the one to look for.',
    trade: 'Only those two numbers change from machine to machine. Going from 9/6 to 6/5 takes the return from 99.54% to 95%, and nothing else on the screen looks different.'
  },
  'Bonus Poker': {
    idea: 'Jacks or Better with bigger prizes for the right four of a kind: 80 a coin for Aces and 40 for 2s, 3s and 4s, where the plain game pays 25 for any.',
    trade: 'A full house pays 8 and a flush 5 to cover it. Two pair still pays 2, which keeps this the gentlest of the bonus games.'
  },
  'Bonus Poker Deluxe': {
    idea: 'Every four of a kind pays the same 80 a coin, so there is nothing extra to remember about which rank you hit.',
    trade: 'Two pair drops from 2 to 1. It comes up about once in eight hands, so the small wins that keep a session going get thinner.'
  },
  'Double Bonus': {
    idea: 'The bonuses doubled: 160 a coin for four Aces, 80 for 2s to 4s and 50 for the rest. The 10/7 version returns 100.17% with perfect play, one of the few machines that ever favored the player.',
    trade: 'Two pair pays only 1, and the strategy is harder than it looks. Most people give the edge back in mistakes.'
  },
  'Double Double Bonus': {
    idea: 'The fifth card starts to matter. Four Aces with a 2, 3 or 4 beside them pays 400 a coin: 2,000 for a full bet, half a royal.',
    trade: 'That one prize is paid for by everything else. Long dry spells are normal, even when you play it perfectly.'
  },
  'Deuces Wild': {
    idea: 'All four 2s are wild. Full-pay Deuces returns 100.76% with perfect play, and for years it was the machine professionals crossed town for.',
    trade: 'With four wild cards about, a pair or two pair pays nothing. Three of a kind only returns your bet, and four of a kind pays 5.'
  }
}

export const TIMELINE: readonly { when: string, title: string, text: string }[] = [
  { when: '1970s', title: 'Poker meets the television screen', text: 'Early electronic poker machines appear in Nevada. By the end of the decade draw poker is a coin-operated game on a screen, and players take to it because they get to decide something.' },
  { when: '1990s', title: 'The only beatable machine', text: 'Players work out that some pay tables return more than 100% with perfect play. A small community of mathematicians, accountants and retired engineers starts making a living at it.' },
  { when: '1990s to 2000s', title: 'A thin edge, stacked', text: 'Full-pay Deuces at quarters is worth about $7.60 an hour. Cashback, free rooms and point days are what turn that into $25 to $50.' },
  { when: '2000 to 2010', title: 'The pay tables shrink', text: 'Casinos swap 9/6 machines for 8/5 and 7/5. Full-pay Deuces leaves the Strip for the locals\' casinos, then thins out there too.' },
  { when: '2008 to 2015', title: 'The comps dry up', text: 'Loyalty programs stop rewarding how much you bet and start rewarding how much you are expected to lose. For someone playing perfectly, that is close to nothing.' },
  { when: 'Today', title: 'The math remains', text: 'A few full-pay machines survive downtown and in places nobody thinks to check. The arithmetic has not changed, and this trainer does it for every hand you are dealt.' }
]
