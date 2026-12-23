import http from 'node:http';
import { randomBytes, randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as chess from './game.js';

const PORT = process.env.PORT || 3000;
const IDLE_MS = 6 * 60 * 60 * 1000;
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const file = (name, type) => ({ type, body: readFileSync(new URL(name, import.meta.url)) });
const files = {
  '/': file('./index.html', 'text/html; charset=utf-8'),
  '/engine.js': file('./engine.js', 'text/javascript; charset=utf-8'),
};
const rooms = new Map(); // kept in memory: restarting the server ends all games

const newSeat = side => ({ token: randomBytes(18).toString('base64url'), side, streams: new Set() });

function createRoom({ me, tc }) {
  let code;
  do code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(code));
  const seat = newSeat(me === -1 ? -1 : 1);
  const game = chess.newGame(chess.CLOCKS.includes(tc) ? tc : 0);
  const room = { code, seats: [seat], game, round: 1, rematch: new Set(), used: Date.now(), timer: null };
  rooms.set(code, room);
  return { room, seat };
}

function broadcast(room) {
  for (const seat of room.seats) {
    const rival = room.seats.find(s => s !== seat);
    const data = JSON.stringify({
      ...chess.viewFor(room.game, seat.side),
      id: `${room.code}-${room.round}`,
      there: !rival ? 'none' : rival.streams.size ? 'online' : 'away',
      again: { me: room.rematch.has(seat), them: room.rematch.has(rival) },
    });
    for (const res of seat.streams) res.write(`data: ${data}\n\n`);
  }
  // Wake up when the running clock would hit zero.
  clearTimeout(room.timer);
  const left = chess.timeLeft(room.game);
  if (left !== null) room.timer = setTimeout(broadcast, Math.max(0, left) + 5, room);
}

const actions = {
  check: () => {}, // succeeds if the room and seat still exist
  setup: (room, seat, b) => chess.lockSetup(room.game, seat.side, b.swap),
  move: (room, seat, b) => chess.move(room.game, seat.side, b.m),
  resign: (room, seat) => chess.resign(room.game, seat.side),
  draw: (room, seat) => chess.offerDraw(room.game, seat.side),
  rematch: (room, seat) => {
    if (!room.game.now?.end) throw new chess.GameError('Finish this game first.');
    room.rematch.add(seat);
    if (room.rematch.size < 2) return;
    room.rematch.clear();
    room.round++;
    room.game = chess.newGame(room.game.tc);
    for (const s of room.seats) s.side = -s.side;
  },
};

async function readJson(req) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 2000) throw new chess.GameError('Request too large.');
  }
  try {
    const body = JSON.parse(text || '{}');
    if (body && typeof body === 'object') return body;
  } catch { /* fall through */ }
  throw new chess.GameError('Bad request.');
}

const roomFor = code => {
  const room = rooms.get(String(code || '').trim().toUpperCase());
  if (!room) throw new chess.GameError('No game with that code. It may have expired.');
  room.used = Date.now();
  return room;
};
const seatFor = (room, token) => {
  const seat = room.seats.find(s => s.token === token);
  if (!seat) throw new chess.GameError('You are not a player in this game.');
  return seat;
};

export const server = http.createServer(async (req, res) => {
  const json = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && Object.hasOwn(files, url.pathname)) {
      const { type, body } = files[url.pathname];
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
      return res.end(body);
    }
    if (req.method === 'GET' && url.pathname === '/api/events') {
      const room = roomFor(url.searchParams.get('room'));
      const seat = seatFor(room, url.searchParams.get('token'));
      res.writeHead(200, {
        'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no',
      });
      seat.streams.add(res);
      req.on('close', () => { seat.streams.delete(res); broadcast(room); });
      return broadcast(room);
    }
    if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
      const name = url.pathname.slice(5);
      const body = await readJson(req);
      if (name === 'create') {
        const { room, seat } = createRoom(body);
        return json(200, { room: room.code, token: seat.token });
      }
      const room = roomFor(body.room);
      if (name === 'join') {
        if (room.seats.length > 1) throw new chess.GameError('That game already has two players.');
        const seat = newSeat(-room.seats[0].side);
        room.seats.push(seat);
        json(200, { room: room.code, token: seat.token });
        return broadcast(room);
      }
      if (Object.hasOwn(actions, name)) {
        actions[name](room, seatFor(room, body.token), body);
        json(200, { ok: true });
        return name === 'check' ? undefined : broadcast(room);
      }
    }
    json(404, { error: 'Not found.' });
  } catch (err) {
    if (!(err instanceof chess.GameError)) console.error(err);
    if (res.headersSent) return res.end();
    json(err instanceof chess.GameError ? 400 : 500, { error: err instanceof chess.GameError ? err.message : 'Something went wrong.' });
  }
});

setInterval(() => {
  for (const [code, room] of rooms) {
    const streams = room.seats.flatMap(s => [...s.streams]);
    for (const res of streams) res.write(': ping\n\n'); // keeps proxies from closing the stream
    if (!streams.length && Date.now() - room.used > IDLE_MS) rooms.delete(code);
  }
}, 20000).unref();

server.listen(PORT, () => console.log(`Masquerade Chess: http://localhost:${server.address().port}`));
