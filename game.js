// Rules engine. Squares are 0..63: file + rank * 8, so a1 = 0 and h8 = 63.
// Every piece has a true type `t` and a `look`, which is what the opponent sees.

const BACK = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const JUMP = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];

const fileOf = s => s & 7;
const rankOf = s => s >> 3;
const other = c => (c === 'w' ? 'b' : 'w');
const isSquare = s => Number.isInteger(s) && s >= 0 && s < 64;

export class GameError extends Error {}

export function newGame() {
  const board = Array(64).fill(null);
  const put = (s, c, t) => { board[s] = { c, t, look: t, moved: false }; };
  for (let f = 0; f < 8; f++) {
    put(f, 'w', BACK[f]);
    put(8 + f, 'w', 'p');
    put(48 + f, 'b', 'p');
    put(56 + f, 'b', BACK[f]);
  }
  return {
    board, phase: 'setup', ready: { w: false, b: false }, turn: 'w',
    ep: null, quiet: 0, seen: {}, log: [], winner: null, reason: null, drawOffer: null,
  };
}

// `swap` is null (keep the normal setup) or a pair of the player's own squares.
export function lockSetup(g, color, swap) {
  if (g.phase !== 'setup') throw new GameError('The game has already started.');
  if (g.ready[color]) throw new GameError('You have already locked in.');
  if (swap != null) {
    if (!Array.isArray(swap) || swap.length !== 2 || !swap.every(isSquare)) throw new GameError('Pick two pieces.');
    const [p, q] = swap.map(s => g.board[s]);
    if (p?.c !== color || q?.c !== color) throw new GameError('You can only swap your own pieces.');
    if (p.t === q.t) throw new GameError('Pick two different kinds of piece.');
    [p.t, q.t] = [q.t, p.t]; // looks stay put: that is the disguise
  }
  g.ready[color] = true;
  if (g.ready.w && g.ready.b) g.phase = 'play';
}

// Where the piece on `from` could go if it were of type `t`. There is no check
// rule: refusing a move for exposing the king would leak where enemies hide.
function reach(g, from, t, special = true) {
  const { board } = g;
  const { c, moved } = board[from];
  const f = fileOf(from), r = rankOf(from), out = [];
  const at = (df, dr) => {
    const x = f + df, y = r + dr;
    return x < 0 || x > 7 || y < 0 || y > 7 ? -1 : x + y * 8;
  };
  const step = dirs => {
    for (const [a, b] of dirs) {
      const s = at(a, b);
      if (s >= 0 && board[s]?.c !== c) out.push(s);
    }
  };
  const slide = dirs => {
    for (const [a, b] of dirs) {
      for (let i = 1; i < 8; i++) {
        const s = at(a * i, b * i);
        if (s < 0 || board[s]?.c === c) break;
        out.push(s);
        if (board[s]) break;
      }
    }
  };
  if (t === 'n') step(JUMP);
  if (t === 'b' || t === 'q') slide(DIAG);
  if (t === 'r' || t === 'q') slide(ORTH);
  if (t === 'k') {
    step([...DIAG, ...ORTH]);
    const home = c === 'w' ? 4 : 60;
    if (special && from === home && !moved) {
      const rook = s => board[s]?.c === c && board[s].t === 'r' && !board[s].moved;
      if (rook(home + 3) && !board[home + 1] && !board[home + 2]) out.push(home + 2);
      if (rook(home - 4) && !board[home - 1] && !board[home - 2] && !board[home - 3]) out.push(home - 2);
    }
  }
  if (t === 'p') {
    const d = c === 'w' ? 1 : -1;
    const one = at(0, d);
    if (one >= 0 && !board[one]) {
      out.push(one);
      const two = at(0, 2 * d);
      if (r === (c === 'w' ? 1 : 6) && !board[two]) out.push(two);
    }
    for (const df of [-1, 1]) {
      const s = at(df, d);
      if (s < 0) continue;
      if (board[s] ? board[s].c !== c : special && g.ep?.square === s && g.ep.by === other(c)) out.push(s);
    }
  }
  return out;
}

export function movesFor(g, color) {
  const out = {};
  if (g.phase !== 'play' || g.turn !== color) return out;
  g.board.forEach((p, s) => {
    if (p?.c !== color) return;
    const list = reach(g, s, p.t);
    if (list.length) out[s] = list;
  });
  return out;
}

function finish(g, winner, reason) {
  g.phase = 'over';
  g.winner = winner;
  g.reason = reason;
  g.drawOffer = null;
}

export function move(g, color, from, to, promo = 'q') {
  if (g.phase !== 'play') throw new GameError('The game is not in progress.');
  if (g.turn !== color) throw new GameError('It is not your turn.');
  const p = isSquare(from) ? g.board[from] : null;
  if (p?.c !== color || !reach(g, from, p.t).includes(to)) throw new GameError('That move is not allowed.');

  const lastRank = color === 'w' ? 7 : 0;
  const promotes = p.t === 'p' && rankOf(to) === lastRank;
  if (promotes && !['q', 'r', 'b', 'n'].includes(promo)) throw new GameError('Pick a piece to promote to.');

  const enPassant = p.t === 'p' && fileOf(from) !== fileOf(to) && !g.board[to];
  const castles = p.t === 'k' && Math.abs(from - to) === 2 && rankOf(from) === rankOf(to);
  const before = p.look;

  // The disguise holds only while the move is one the fake piece could have made.
  let blown = p.look !== p.t && (
    enPassant || promotes || !reach(g, from, p.look, false).includes(to) ||
    (p.look === 'p' && rankOf(to) === lastRank));

  const takenAt = enPassant ? g.ep.victim : to;
  const taken = g.board[takenAt];
  g.board[takenAt] = null;
  g.board[from] = null;
  g.board[to] = p;
  if (castles) {
    const [a, b] = to > from ? [to + 1, to - 1] : [to - 2, to + 1];
    g.board[b] = g.board[a];
    g.board[a] = null;
    g.board[b].moved = true;
  }
  const mover = p.t;
  if (promotes) p.t = promo;
  if (blown || promotes) p.look = p.t;
  p.moved = true;

  // En passant follows appearances, or offering it would expose a fake pawn.
  const looksPawn = p.look === 'p' && Math.abs(from - to) === 16;
  g.ep = looksPawn ? { square: (from + to) / 2, victim: to, by: color } : null;

  g.log.push({
    c: color, from, to, t: mover, look: blown ? mover : before,
    exposed: blown ? before : null,
    taken: taken ? { t: taken.t, look: taken.look } : null,
    castles, promo: promotes ? promo : null,
  });
  g.quiet = taken || mover === 'p' ? 0 : g.quiet + 1;
  g.turn = other(color);
  if (g.drawOffer === g.turn) g.drawOffer = null; // moving declines an offer

  const key = g.turn + (g.ep?.square ?? '-') + g.board.map(q => (q ? q.c + q.t + q.look + +q.moved : '.')).join('');
  g.seen[key] = (g.seen[key] || 0) + 1;

  if (taken?.t === 'k') finish(g, color, 'king');
  else if (!Object.keys(movesFor(g, g.turn)).length) finish(g, null, 'no-moves');
  else if (g.seen[key] >= 3) finish(g, null, 'repetition');
  else if (g.quiet >= 100) finish(g, null, 'fifty');
}

export function resign(g, color) {
  if (g.phase !== 'play') throw new GameError('The game is not in progress.');
  finish(g, other(color), 'resign');
}

export function offerDraw(g, color) {
  if (g.phase !== 'play') throw new GameError('The game is not in progress.');
  if (g.drawOffer === other(color)) finish(g, null, 'agreed');
  else g.drawOffer = color;
}

// Everything `color` is allowed to know. This is the only state sent to a player,
// so an enemy's true type must never appear here before it is exposed.
export function viewFor(g, color) {
  const over = g.phase === 'over';
  const board = g.board.map(p => {
    if (!p) return null;
    if (p.c === color || over) return { c: p.c, t: p.t, look: p.look };
    return { c: p.c, t: p.look, look: p.look };
  });
  // Warn only about threats this player can see. Disguised attackers stay silent.
  const king = g.board.findIndex(p => p?.c === color && p.t === 'k');
  const danger = g.phase === 'play' && king >= 0 &&
    g.board.some((p, s) => p && p.c !== color && reach(g, s, p.look, false).includes(king));
  return {
    color, phase: g.phase, turn: g.turn, ready: { ...g.ready }, board,
    moves: movesFor(g, color),
    danger: danger ? king : null,
    log: g.log.map(m => ({ ...m, t: m.c === color || over ? m.t : m.look, look: undefined })),
    winner: g.winner, reason: g.reason, drawOffer: g.drawOffer,
  };
}
