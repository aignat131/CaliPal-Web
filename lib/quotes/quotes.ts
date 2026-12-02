/**
 * Quote of the day. Our own quotes (no authors), RO + EN.
 * Built-in list — used until an admin saves the list in Admin → Citate
 * (app_config/quotes), and as a fallback if that doc can't be read.
 * Everyone gets the same quote on the same day: day number % list length.
 */
export interface Quote {
  RO: string
  EN: string
}

export const QUOTE_LIMITS = { text: 200, quotes: 500 } as const

const q = (RO: string, EN: string): Quote => ({ RO, EN })

export const DEFAULT_QUOTES: Quote[] = [
  // Consistency
  q('Nu trebuie să fii motivat. Trebuie doar să apari.', "You don't need motivation. You just need to show up."),
  q('Disciplina bate talentul când talentul nu vine la antrenament.', 'Discipline beats talent when talent skips training.'),
  q('Un antrenament scurt e mai bun decât unul ratat.', 'A short workout beats a skipped one.'),
  q('Nu antrenamentul perfect te schimbă, ci cel făcut în fiecare săptămână.', "It's not the perfect workout that changes you, it's the one you do every week."),
  q('Motivația te pornește. Obiceiul te ține în mișcare.', 'Motivation gets you started. Habit keeps you going.'),
  q('Zilele în care nu ai chef contează dublu.', "The days you don't feel like it count double."),
  q('Parcul e plin de scuze. Fii tu cel care se antrenează.', 'The park is full of excuses. Be the one who trains.'),
  q('Nu aștepta luni. Azi e o zi bună de început.', "Don't wait for Monday. Today is a good day to start."),
  q('Încă o repetare. Mereu încă una.', 'One more rep. Always one more.'),
  q('Ploaie, frig, oboseală — bara e tot acolo.', "Rain, cold, tired — the bar is still there."),
  q('Fă azi ce o să-ți mulțumească mâine.', "Do today what tomorrow's you will thank you for."),
  q('Consecvența e o superputere pe care o are oricine.', 'Consistency is a superpower anyone can have.'),

  // Patience with progress
  q('Prima tracțiune e cea mai grea. Restul vin din ea.', 'The first pull-up is the hardest. The rest come from it.'),
  q('Fiecare skill a fost odată imposibil.', 'Every skill was once impossible.'),
  q('Progresul mic e tot progres.', 'Small progress is still progress.'),
  q('Azi greu, mâine ușor. Asta e toată magia.', "Hard today, easy tomorrow. That's all the magic there is."),
  q('Nu te compara cu alții. Compară-te cu tine de luna trecută.', "Don't compare yourself to others. Compare yourself to last month's you."),
  q('Negativele de azi sunt repetările de mâine.', "Today's negatives are tomorrow's reps."),
  q('Forța se construiește încet și se simte deodată.', 'Strength builds slowly, then shows up all at once.'),
  q('Handstand-ul vine după o mie de căderi.', 'The handstand comes after a thousand falls.'),
  q('O secundă în plus la hold e tot un record.', 'One more second in the hold is still a record.'),
  q('Nu sări peste pași. Fiecare progresie te învață ceva.', "Don't skip steps. Every progression teaches you something."),
  q('Platoul nu e un zid. E o pauză înainte de următorul salt.', "A plateau isn't a wall. It's a pause before the next jump."),
  q('Cei care fac muscle-up azi au fost și ei începători.', 'Everyone doing muscle-ups today was once a beginner.'),
  q('Tuck, advanced tuck, straddle, full. Un pas pe rând.', 'Tuck, advanced tuck, straddle, full. One step at a time.'),
  q('Nu număra zilele. Fă zilele să conteze.', "Don't count the days. Make the days count."),
  q('Ce azi pare greu, peste o lună e încălzirea ta.', 'What feels hard today will be your warm-up in a month.'),
  q('Răbdarea e și ea un mușchi. Antreneaz-o.', 'Patience is a muscle too. Train it.'),

  // Form & technique
  q('Calitatea repetării contează mai mult decât numărul lor.', 'The quality of a rep matters more than the count.'),
  q('Formă bună întâi. Numerele vin după.', 'Good form first. The numbers come after.'),
  q('Controlează coborârea. Acolo se construiește forța.', "Control the way down. That's where strength is built."),
  q('Un singur muscle-up curat valorează mai mult decât cinci urâte.', 'One clean muscle-up is worth more than five ugly ones.'),
  q('Corpul tău e singura sală pe care o iei peste tot.', 'Your body is the only gym you take everywhere.'),
  q('Fără greutăți, fără scuze. Doar tu și gravitația.', 'No weights, no excuses. Just you and gravity.'),
  q('Bara nu te judecă. Doar te așteaptă.', "The bar doesn't judge you. It just waits."),
  q('Strânge abdomenul, ține umerii activi, respiră.', 'Brace your core, keep your shoulders active, breathe.'),

  // Rest & recovery
  q('Odihna face parte din antrenament.', 'Rest is part of training.'),
  q('Mușchii cresc când te odihnești, nu când te epuizezi.', 'Muscles grow when you rest, not when you wear yourself out.'),
  q('Somnul e cel mai ieftin supliment.', 'Sleep is the cheapest supplement there is.'),
  q('Ascultă-ți corpul. Durerea nu e progres.', 'Listen to your body. Pain is not progress.'),
  q('O zi de pauză nu strică nimic. O accidentare strică luni.', 'A rest day ruins nothing. An injury ruins months.'),
  q('Încălzirea nu e timp pierdut. E timp câștigat pentru anii care vin.', "Warming up isn't wasted time. It's time banked for the years ahead."),
  q('Mobilitatea de azi e forța de mâine.', "Today's mobility is tomorrow's strength."),
  q('Antrenează-te ca să poți face asta și peste 30 de ani.', "Train so you can still do this 30 years from now."),

  // Mindset
  q('Mintea renunță prima. Corpul mai are de dat.', 'The mind gives up first. The body still has more.'),
  q('Nu e despre a fi cel mai bun. E despre a fi mai bun ca ieri.', "It's not about being the best. It's about being better than yesterday."),
  q('Fiecare cădere e o lecție, nu un eșec.', 'Every fall is a lesson, not a failure.'),
  q('Greu nu înseamnă imposibil. Înseamnă doar că încă nu e ușor.', "Hard doesn't mean impossible. It just means it isn't easy yet."),
  q('Încrederea vine din repetări, nu din vorbe.', 'Confidence comes from reps, not words.'),
  q('Nu ai nevoie de o sală scumpă. Ai nevoie de un motiv.', "You don't need an expensive gym. You need a reason."),
  q('Fii mândru de fiecare repetare pe care ai crezut că n-o poți face.', "Be proud of every rep you thought you couldn't do."),
  q('Obiectivul mare se cucerește cu antrenamente mici.', 'Big goals are won with small workouts.'),
  q('Lucrul greu pe care îl eviți e exact cel de care ai nevoie.', "The hard thing you're avoiding is exactly what you need."),

  // Community
  q('Singur mergi repede. Împreună ajungi departe.', 'Alone you go fast. Together you go far.'),
  q('Antrenamentul în grup transformă efortul în distracție.', 'Training together turns effort into fun.'),
  q('Ajută pe cineva azi să facă prima lui tracțiune.', 'Help someone do their first pull-up today.'),
  q('Cel mai bun partener de antrenament e cel care apare.', 'The best training partner is the one who shows up.'),
  q('Bucură-te de recordurile altora. Și ale tale vin.', "Celebrate other people's records. Yours are coming too."),
  q('Comunitatea te ține pe drum când motivația pleacă.', 'Community keeps you going when motivation leaves.'),
  q('Ne vedem la bară.', 'See you at the bar.'),
]

/** Days since 1 Jan 2026 in the user's local time (changes at local midnight). */
export function dayNumber(date: Date = new Date()): number {
  const start = Date.UTC(2026, 0, 1)
  const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  return Math.floor((today - start) / 86_400_000)
}

export function quoteOfTheDay(list: Quote[], date: Date = new Date()): Quote {
  const quotes = list.length ? list : DEFAULT_QUOTES
  const n = quotes.length
  return quotes[((dayNumber(date) % n) + n) % n]
}

/** Clean a stored list: trims, caps lengths, fills a missing language from the other, drops empties. */
export function normalizeQuotes(raw: unknown): Quote[] {
  if (!Array.isArray(raw)) return []
  const out: Quote[] = []
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue
    const e = x as Record<string, unknown>
    const RO = typeof e.RO === 'string' ? e.RO.trim().slice(0, QUOTE_LIMITS.text) : ''
    const EN = typeof e.EN === 'string' ? e.EN.trim().slice(0, QUOTE_LIMITS.text) : ''
    if (!RO && !EN) continue
    out.push({ RO: RO || EN, EN: EN || RO })
    if (out.length >= QUOTE_LIMITS.quotes) break
  }
  return out
}
