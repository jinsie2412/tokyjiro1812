export const TRANSLATE_MICRO_SITUATIONS: readonly string[] = [
  'ordering food or asking about ingredients at a busy street stall',
  'dealing with a delayed flight and asking about boarding updates at the gate',
  'returning a faulty electronic product with a receipt at a store counter',
  'asking a landlord about fixing a leaking pipe or broken air conditioner',
  'asking a noisy neighbor to lower the music volume late at night',
  'splitting a group dinner bill fairly with friends at a restaurant',
  'troubleshooting a video call with bad audio or frozen internet connection',
  'booking or rescheduling a haircut appointment at a salon',
  'realizing you lost your phone or left it behind in a ride-share car',
  'rescheduling a dentist or clinic appointment for next week',
  'asking a pharmacist which over-the-counter medicine fits your symptoms',
  'negotiating a price or asking for a bundle discount at a weekend market',
  'reporting a package that arrived damaged or was delivered to the wrong door',
  'asking a coworker to swap shifts or cover an afternoon task',
  'reminding a teammate about missing numbers before a morning presentation',
  'asking a passerby for directions to a subway or bus stop when your map freezes',
  'checking into a hotel early and asking to store your suitcase until check-in',
  'filing a missing-luggage report at an airport baggage claim desk',
  'asking a gym trainer how to adjust a workout machine safely',
  'cancelling an automatic monthly subscription before the renewal charge',
  'asking a bank clerk or cashier why a debit card payment was declined',
  'borrowing a laptop charger or power adapter from someone sitting nearby',
  'asking a restaurant server to pack leftovers or leave out peanuts',
  'describing a strange rattling noise in a motorbike or car to a mechanic',
  'asking a friend to water your balcony plants while you are away for three days',
  'coordinating a morning carpool pickup point with colleagues',
  'explaining to a client why a design draft needs two extra days',
  'asking a bookstore clerk or librarian to look up an out-of-stock book',
  'politely reporting a wrong meal item delivered by a food courier',
  'asking a dry cleaner when a stained coat will be ready for pickup',
  'helping a parent or relative connect a tablet to home Wi-Fi',
  'asking a parking attendant where to pay or validate a parking ticket',
  'choosing cinema seats and showtimes online with a friend',
  'declining a Friday dinner invitation because of an early morning train',
  'asking a print shop to print and trim passport photos quickly',
  'dividing weekly kitchen and trash chores fairly with a roommate',
  'asking a tailor to shorten a pair of trousers before a wedding on Saturday',
  'warning a friend about road construction and traffic jams on a bridge',
  'asking a coworking space receptionist for the Wi-Fi password and printer access',
  'asking a museum ticket desk whether backpacks must be placed in a locker',
  'leaving feeding and walking instructions with a neighbor for your dog or cat',
  'questioning an unexpectedly high monthly internet or electricity bill',
  'asking a colleague to proofread an important client email before sending',
  'exchanging cash at an airport or bank currency counter before a trip',
  'asking a host for a quieter table away from the kitchen or speakers',
  'reminding a family member to lock the front gate and unplug the iron',
  'asking a bicycle rental shop about helmet sizes and late-return fees',
  'explaining to a supervisor why a flat tire made you twenty minutes late',
  'picking a practical birthday gift for a friend who cooks or hikes',
  'asking a neighbor to hold a parcel delivery while you are out at work',
];

export const TRANSLATE_SENTENCE_FUNCTIONS: readonly string[] = [
  'asking a polite question',
  'making a request',
  'giving an opinion',
  'describing something that happened yesterday',
  'talking about a plan',
  'complaining politely',
  'giving advice',
  'expressing a feeling',
  'offering help',
  'explaining a reason',
  'comparing two things',
  'apologizing',
  'agreeing or disagreeing',
  'giving an instruction',
  'making a prediction',
];

export function pickRandomItem<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function createRandomTag(): string {
  return `${Math.random().toString(36).slice(2, 6)}${Date.now().toString(36).slice(-4)}`;
}

export function normalizeWordsWithoutDiacritics(text: string): Set<string> {
  const normalized = text
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();

  if (!normalized) return new Set<string>();

  const words = normalized.split(/\s+/).filter(Boolean);
  return new Set(words);
}

export function computeJaccardOverlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const word of a) {
    if (b.has(word)) {
      intersection += 1;
    }
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function maxJaccardOverlap(
  candidates: string[],
  recentSentences: string[]
): number {
  if (recentSentences.length === 0) return 0;

  const recentSets = recentSentences
    .map((s) => normalizeWordsWithoutDiacritics(s))
    .filter((set) => set.size > 0);

  if (recentSets.length === 0) return 0;

  let maxScore = 0;
  for (const candidate of candidates) {
    const candidateSet = normalizeWordsWithoutDiacritics(candidate);
    if (candidateSet.size === 0) continue;
    for (const recentSet of recentSets) {
      const score = computeJaccardOverlap(candidateSet, recentSet);
      if (score > maxScore) {
        maxScore = score;
      }
    }
  }
  return maxScore;
}
