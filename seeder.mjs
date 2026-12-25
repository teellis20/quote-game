import { writeFileSync } from "node:fs";

const URL = "https://quotes.jepcd.com/quotes/10?show=Friends&short=true";
const MAIN = ["Ross", "Rachel", "Monica", "Chandler", "Joey", "Phoebe"];
const quotes = new Map();

for (let i = 0; i < 60; i++) {
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`API returned ${res.status}`);

for (const { character, text } of await res.json()) {
  const answer = MAIN.find((name) => character?.startsWith(name));
  if (!answer) continue;

  const prefix = `${character}: `;
  if (!text.startsWith(prefix)) {
    console.warn("Skipped:", { character, text });
    continue;
  }

  const line = text.slice(prefix.length).trim();
  if (line.split(/\s+/).length >= 5) quotes.set(line, { text: line, answer });
}
  await new Promise((r) => setTimeout(r, 250)); // go easy on a free API
}

writeFileSync("friends.json", JSON.stringify([...quotes.values()], null, 2));
console.log(`Saved ${quotes.size} quotes`);