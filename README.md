# masquerade-chess
Basically chess with a simple twist, this chess game lets you and your opponent swap two pieces of there choice and then you play 

Two-player online chess. Before the game, each player may secretly swap two of
their own pieces. The opponent still sees the normal starting position.

    npm start        # needs Node 18+, no packages to install
    npm test

Open http://localhost:3000, create a game and send the invite link. Set `PORT`
to change the port. Games live in memory, so a server restart ends them.

## Rules that differ from chess

- **Swap:** any two of your own pieces of different kinds, king included, or none.
- **Disguise:** a swapped piece moves as what it really is. It keeps its disguise
  until it makes a move its fake self could not, reaches the last rank dressed as
  a pawn, or is captured.
- **Winning:** capture the real king. There is no check or checkmate, because
  enforcing them would give away hidden pieces. You get a warning when a piece
  you can see through threatens your king, but not when the attacker is disguised.
- **Castling:** needs your real king and rook on their home squares, unmoved, with
  a clear path. Attacked squares do not matter.
- **En passant:** goes by appearances, so a fake pawn can be taken that way.
- **Draws:** agreement, threefold repetition, 50 quiet moves each, or no moves.

`game.js` holds the rules, `server.js` the rooms, `public/index.html` the page.
The server sends each player only what they may know (`viewFor` in `game.js`).
