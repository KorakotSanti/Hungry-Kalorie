// Typo tolerance for USDA searches. USDA only finds exact words ("brocolli" → 0 results),
// so each unknown word is swapped for the closest real one by Levenshtein distance.
import WORDS from "./usda-words.json"; // most common first; rebuild with scripts/build-usda-words.mjs

// Dish words that aren't in USDA's whole-food names
const DISHES = [
  "pad", "pho", "sushi", "sashimi", "burrito", "quesadilla", "enchilada", "tikka", "masala", "korma", "vindaloo", "biryani", "naan", "samosa",
  "gyoza", "dumpling", "udon", "soba", "bibimbap", "bulgogi", "kimchi", "gyro", "shawarma", "falafel", "hummus", "kebab", "carbonara",
  "alfredo", "bolognese", "risotto", "gnocchi", "calzone", "panini", "poke", "katsu", "teriyaki", "tempura", "satay", "larb", "laksa",
  "bao", "congee", "mein", "chow", "tso", "wonton", "tamale", "nachos", "fajita", "ceviche", "paella", "gumbo", "jambalaya", "philly",
];
const KNOWN = new Set<string>([...WORDS, ...DISHES]);
const ALL = [...new Set([...WORDS, ...DISHES])];

// Fewest single-letter inserts, deletes or swaps to turn a into b. Stops early once it exceeds max.
export function levenshtein(a: string, b: string, max = Infinity): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (row[j] < best) best = row[j];
    }
    if (best > max) return max + 1;
    prev = row;
  }
  return prev[b.length];
}

function correctWord(word: string): string {
  if (word.length < 3 || KNOWN.has(word)) return word;
  // Simple plurals USDA understands itself
  if (word.endsWith("s") && KNOWN.has(word.slice(0, -1))) return word;
  // Still typing? "brocc" → "broccoli"
  if (word.length >= 4) {
    const longer = ALL.find((w) => w.startsWith(word));
    if (longer) return longer;
  }
  // Longer words are allowed more typos. Ties go to the more common word.
  let limit = word.length <= 4 ? 1 : word.length <= 8 ? 2 : 3;
  let match = word;
  for (const w of ALL) {
    const d = levenshtein(word, w, limit);
    if (d <= limit) {
      match = w;
      limit = d - 1; // from here on, only a strictly closer word wins
      if (limit < 1) break;
    }
  }
  return match;
}

// Same word, allowing for plurals: egg/eggs, tomato/tomatoes, raspberry/raspberries
const sameWord = (a: string, b: string) =>
  a === b || (a.slice(0, 3) === b.slice(0, 3) && (a.endsWith("s") || b.endsWith("s")) && levenshtein(a, b, 3) <= (a.length > 5 ? 3 : 1));

const wordsOf = (s: string) => s.toLowerCase().match(/[a-z]+/g) ?? [];

// Is this result really what was searched for? USDA returns anything sharing one word.
// Longer searches may miss one word: "spicy tuna roll" still finds "Sushi roll, tuna".
export function matchesQuery(query: string, name: string): boolean {
  const want = wordsOf(query).filter((w) => !["with", "and", "the", "of", "a", "in"].includes(w));
  const have = wordsOf(name);
  const missing = want.filter((q) => !have.some((w) => sameWord(q, w))).length;
  return want.length > 0 && missing <= (want.length >= 3 ? 1 : 0);
}

// USDA lists "Oil, avocado" before "Avocados, raw". Put foods *named* what you typed first.
// Lower is better; ties keep USDA's order.
export function nameRank(query: string, name: string): number {
  const want = query.toLowerCase().match(/[a-z]+/g) ?? [];
  const parts = name.toLowerCase().split(",").map((p) => p.match(/[a-z]+/g) ?? []);
  const words = parts.flat();
  const missing = want.filter((q) => !words.some((w) => sameWord(q, w))).length;
  // Which comma-separated part is purely what you asked for? "Fish, salmon, raw" → part 1
  const at = parts.findIndex((p) => p.length > 0 && p.every((w) => want.some((q) => sameWord(q, w))));
  return missing * 10 + (at === -1 ? 4 : Math.min(at, 3)) - (words.includes("raw") ? 0.5 : 0);
}

export function correctQuery(q: string): string {
  return q.toLowerCase().replace(/[a-z]+/g, correctWord);
}
