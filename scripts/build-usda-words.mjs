// Rebuilds lib/usda-words.json: every word used in USDA whole-food names, most common first.
// USDA's search has no typo tolerance, so lib/spelling.ts matches misspellings against this list.
// Only needed if USDA publishes new whole foods:  node --env-file=.env scripts/build-usda-words.mjs
import { writeFileSync } from "node:fs";

const key = process.env.USDA_API_KEY || "DEMO_KEY";
const page = async (dataType, pageNumber) => {
  const qs = new URLSearchParams({ query: "", dataType, pageSize: "200", pageNumber: String(pageNumber), api_key: key });
  const res = await fetch(`https://api.nal.usda.gov/fdc/v1/foods/search?${qs}`);
  if (!res.ok) throw new Error(`USDA ${res.status} (${dataType} page ${pageNumber})`);
  return res.json();
};

const first = await Promise.all(["Foundation", "SR Legacy"].map(async (t) => [t, await page(t, 1)]));
const foods = first.flatMap(([, d]) => d.foods);
const todo = first.flatMap(([t, d]) => Array.from({ length: d.totalPages - 1 }, (_, i) => [t, i + 2]));
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let job; (job = todo.shift()); ) foods.push(...(await page(...job)).foods);
}));

const counts = new Map();
for (const f of foods) {
  for (const w of new Set(f.description.toLowerCase().match(/[a-z]{3,}/g) ?? [])) counts.set(w, (counts.get(w) ?? 0) + 1);
}
const words = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([w]) => w);
writeFileSync(new URL("../lib/usda-words.json", import.meta.url), JSON.stringify(words) + "\n");
console.log(`${foods.length} foods, ${words.length} words`);
