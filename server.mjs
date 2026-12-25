// Who Said It? - run with: node server.mjs
// No dependencies. Needs Node 18+ and friends.json: [{ "text": "...", "answer": "..." }]
import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createSocket } from "node:dgram";
import { networkInterfaces, release } from "node:os";
import { randomInt, randomUUID } from "node:crypto";

const PORT = Number(process.env.PORT) || 3000;
const file = (name) => new URL(name, import.meta.url);

// ---------- Quotes ----------
let quotes;
try {
  quotes = JSON.parse(readFileSync(file("friends.json"), "utf8")).filter((q) => q?.text && q?.answer);
} catch (err) {
  console.error(`Couldn't read friends.json. It needs to be next to server.mjs.\n${err.message}`);
  process.exit(1);
}
const choices = [...new Set(quotes.map((q) => q.answer))].sort();
if (choices.length < 2) {
  console.error("friends.json needs quotes from at least two characters.");
  process.exit(1);
}

// ---------- Pictures ----------
// Any image next to server.mjs can be served. A character's photo is the file named
// after them (any case), or one of their nicknames. The logo is any file with "logo" in its name.
const images = readdirSync(fileURLToPath(file("."))).filter((f) => /^[\w-]+\.(jpe?g|png|webp|avif|gif)$/i.test(f));
const NICKNAMES = { phoebe: ["pheebs"], joey: ["joe"], chandler: ["bing"], rachel: ["rach"], monica: ["mon"] };
const base = (f) => f.replace(/\.\w+$/, "").toLowerCase();
const faces = Object.fromEntries(
  choices.flatMap((name) => {
    const names = [name.toLowerCase(), ...(NICKNAMES[name.toLowerCase()] ?? [])];
    const found = images.find((f) => names.includes(base(f)));
    return found ? [[name, `/img/${found}`]] : [];
  })
);
const logoFile = images.find((f) => base(f).includes("logo"));
const logo = logoFile ? `/img/${logoFile}` : null;

// Some of the photos are WebP or AVIF saved as .jpg, so go by the file's first bytes.
function imageType(buf) {
  const ascii = (start, end) => buf.toString("latin1", start, end);
  if (buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (ascii(1, 4) === "PNG") return "image/png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(4, 8) === "ftyp" && /avi[fs]/.test(ascii(8, 12))) return "image/avif";
  if (ascii(0, 3) === "GIF") return "image/gif";
  return "application/octet-stream";
}

let deck = [];
function drawQuote() {
  if (!deck.length) {
    deck = [...quotes];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
  }
  return deck.pop();
}

// ---------- Game state ----------
const players = new Map(); // secret id -> player
const hosts = new Set(); // open host screens
const devicesSeen = new Set(); // other devices that have loaded the join page
let mainAddress = null; // the address this computer uses to reach the network
const game = { phase: "lobby", round: 0, rounds: 10, seconds: 20, quote: null, deadline: 0, timer: null };
let nextTag = 1;

const rankOf = (p) => 1 + [...players.values()].filter((o) => o.score > p.score).length;

function sharedState() {
  const { phase, round, rounds, quote } = game;
  return {
    phase,
    round,
    rounds,
    choices,
    faces,
    logo,
    quote: phase === "question" || phase === "reveal" ? quote.text : null,
    // The answer only leaves the server once the round is over.
    answer: phase === "reveal" ? quote.answer : null,
    remainingMs: phase === "question" ? Math.max(0, game.deadline - Date.now()) : 0,
    totalMs: game.seconds * 1000,
  };
}

function hostState() {
  const revealed = game.phase === "reveal";
  return {
    ...sharedState(),
    joinUrls: lanAddresses().map((ip) => `http://${ip}:${PORT}`),
    devicesSeen: devicesSeen.size,
    players: [...players.values()]
      .map((p) => ({
        tag: p.tag,
        name: p.name,
        score: p.score,
        rank: rankOf(p),
        connected: p.streams.size > 0,
        answered: p.choice !== null,
        choice: revealed ? p.choice : null,
        gained: revealed ? p.gained : 0,
      }))
      .sort((a, b) => b.score - a.score || a.tag - b.tag),
  };
}

function playerState(p) {
  return {
    ...sharedState(),
    you: { name: p.name, score: p.score, choice: p.choice, gained: p.gained, rank: rankOf(p), of: players.size },
  };
}

const push = (stream, data) => stream.write(`data: ${JSON.stringify(data)}\n\n`);
const updateHosts = () => hosts.forEach((s) => push(s, hostState()));
const updatePlayer = (p) => p.streams.forEach((s) => push(s, playerState(p)));
function updateAll() {
  updateHosts();
  players.forEach(updatePlayer);
}

// ---------- Game flow ----------
function clearChoices() {
  for (const p of players.values()) Object.assign(p, { choice: null, gained: 0 });
}

function startQuestion() {
  clearTimeout(game.timer);
  clearChoices();
  game.quote = drawQuote();
  game.phase = "question";
  game.deadline = Date.now() + game.seconds * 1000;
  game.timer = setTimeout(reveal, game.seconds * 1000);
  updateAll();
}

function reveal() {
  if (game.phase !== "question") return;
  clearTimeout(game.timer);
  game.phase = "reveal";
  for (const p of players.values()) p.score += p.gained;
  updateAll();
}

function revealIfEveryoneAnswered() {
  if (game.phase !== "question") return;
  const active = [...players.values()].filter((p) => p.streams.size > 0);
  if (active.length && active.every((p) => p.choice !== null)) reveal();
}

const hostActions = {
  start({ rounds, seconds }) {
    if (game.phase !== "lobby" || !players.size) return;
    game.rounds = Math.min(50, Math.max(1, Number(rounds) || 10));
    game.seconds = Math.min(60, Math.max(5, Number(seconds) || 20));
    game.round = 1;
    players.forEach((p) => (p.score = 0));
    startQuestion();
  },
  next() {
    if (game.phase !== "reveal") return;
    if (game.round >= game.rounds) {
      game.phase = "final";
      return updateAll();
    }
    game.round++;
    startQuestion();
  },
  skip() {
    if (game.phase === "question") startQuestion(); // same round number, new quote
  },
  reveal,
  lobby() {
    clearTimeout(game.timer);
    clearChoices();
    Object.assign(game, { phase: "lobby", round: 0, quote: null });
    players.forEach((p) => (p.score = 0));
    updateAll();
  },
  remove({ tag }) {
    for (const [id, p] of players) {
      if (p.tag !== tag) continue;
      players.delete(id);
      p.streams.forEach((s) => {
        push(s, { gone: true });
        s.end();
      });
    }
    updateHosts();
    revealIfEveryoneAnswered();
  },
};

function join({ name }) {
  name = String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 16);
  if (!name) return [400, { error: "Enter your name to join." }];
  for (const [id, p] of players) {
    if (p.name.toLowerCase() !== name.toLowerCase()) continue;
    if (p.streams.size) return [409, { error: "Someone's already using that name. Try another." }];
    return [200, { id }]; // they dropped off, so let them back in with their score
  }
  const id = randomUUID();
  players.set(id, { tag: nextTag++, name, score: 0, choice: null, gained: 0, streams: new Set() });
  updateHosts();
  return [200, { id }];
}

function answer({ id, round, choice }) {
  const p = players.get(id);
  if (!p) return [404, { error: "You're not in this game. Refresh to rejoin." }];
  const open = game.phase === "question" && round === game.round && Date.now() <= game.deadline;
  if (open && p.choice === null && choices.includes(choice)) {
    p.choice = choice;
    // 500 for being right, plus up to 500 for speed.
    const speed = (game.deadline - Date.now()) / (game.seconds * 1000);
    p.gained = choice === game.quote.answer ? 500 + Math.round(500 * speed) : 0;
    // Only this phone and the host update, so other phones don't redraw mid-tap.
    p.streams.forEach((s) => push(s, { ...playerState(p), you: { ...playerState(p).you, gained: 0 } }));
    updateHosts();
    revealIfEveryoneAnswered();
  }
  return [200, { ok: true }];
}

// ---------- HTTP ----------
function lanAddresses() {
  const virtual = /docker|veth|vethernet|virtual|vmware|utun|tun|tailscale|br-/i;
  return Object.entries(networkInterfaces())
    .filter(([name]) => !virtual.test(name))
    .flatMap(([, list]) => list)
    // 169.254.x.x is what Windows gives adapters that aren't connected to anything.
    .filter((a) => a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254."))
    .map((a) => a.address)
    .sort((a, b) => (b === mainAddress) - (a === mainAddress) || b.startsWith("192.168.") - a.startsWith("192.168."));
}

// Asks the OS which address it would use to go online. Nothing is actually sent.
function findMainAddress() {
  return new Promise((resolve) => {
    const socket = createSocket("udp4");
    const done = (address) => {
      socket.close();
      resolve(address);
    };
    socket.on("error", () => done(null));
    socket.connect(53, "1.1.1.1", () => done(socket.address().address));
  });
}

function noteDevice(req) {
  const ip = req.socket.remoteAddress?.replace("::ffff:", "");
  if (!ip || ip.startsWith("127.") || ip === "::1" || lanAddresses().includes(ip) || devicesSeen.has(ip)) return;
  devicesSeen.add(ip);
  console.log(`A device at ${ip} reached the join page.`);
  updateHosts();
}

function openStream(req, res, onOpen, onClose) {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  res.write("retry: 1000\n\n");
  const heartbeat = setInterval(() => res.write(": hi\n\n"), 15000);
  onOpen();
  res.on("close", () => {
    clearInterval(heartbeat);
    onClose();
  });
}

async function readJson(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 5000) throw new Error("Too much data");
  }
  const data = JSON.parse(body || "{}");
  if (!data || typeof data !== "object") throw new Error("Expected an object");
  return data;
}

const pages = { "/": "play.html", "/host": "host.html" };

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const json = (status, data) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };

  try {
    if (req.method === "GET" && pages[url.pathname]) {
      if (url.pathname === "/") noteDevice(req);
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(readFileSync(file(pages[url.pathname])));
    }

    if (req.method === "GET" && url.pathname.startsWith("/img/")) {
      const name = decodeURIComponent(url.pathname.slice(5));
      if (images.includes(name)) {
        const buf = readFileSync(file(name));
        res.writeHead(200, { "Content-Type": imageType(buf), "Cache-Control": "max-age=3600" });
        return res.end(buf);
      }
    }

    if (req.method === "GET" && url.pathname === "/events/host") {
      return openStream(req, res, () => (hosts.add(res), push(res, hostState())), () => hosts.delete(res));
    }

    if (req.method === "GET" && url.pathname === "/events/player") {
      const p = players.get(url.searchParams.get("id"));
      if (!p) {
        return openStream(req, res, () => (push(res, { gone: true }), res.end()), () => {});
      }
      return openStream(
        req,
        res,
        () => {
          p.streams.add(res);
          const state = playerState(p);
          if (game.phase === "question") state.you.gained = 0;
          push(res, state);
          updateHosts();
        },
        () => {
          p.streams.delete(res);
          updateHosts();
          revealIfEveryoneAnswered();
        }
      );
    }

    if (req.method === "POST") {
      const body = await readJson(req);
      if (url.pathname === "/api/join") return json(...join(body));
      if (url.pathname === "/api/answer") return json(...answer(body));
      if (url.pathname === "/api/host" && Object.hasOwn(hostActions, body.action)) {
        hostActions[body.action](body);
        return json(200, { ok: true });
      }
    }
    json(404, { error: "Not found" });
  } catch (err) {
    if (!res.headersSent) json(400, { error: err.message });
  }
});

server.on("error", (err) => {
  console.error(
    err.code === "EADDRINUSE" ? `Port ${PORT} is busy. Try: PORT=3001 node server.mjs` : err.message
  );
  process.exit(1);
});

mainAddress = await findMainAddress();
server.listen(PORT, "0.0.0.0", () => {
  console.log(`\nWho Said It? is running with ${quotes.length} quotes.`);
  const noFace = choices.filter((c) => !faces[c]);
  if (noFace.length) console.log(`No photo found for: ${noFace.join(", ")}. Name the file after them, like ross.jpg.`);
  console.log();
  console.log(`Host screen (TV or laptop): http://localhost:${PORT}/host`);
  for (const ip of lanAddresses()) console.log(`Players join at:            http://${ip}:${PORT}`);
  if (/microsoft/i.test(release())) {
    console.log("\nYou're running inside WSL, which phones usually can't reach. Run this from PowerShell instead.");
  }
  console.log("\nPress Ctrl+C to stop.");
});
