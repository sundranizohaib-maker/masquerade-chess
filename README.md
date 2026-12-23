# masquerade-chess
Basically chess with a simple twist, this chess game lets you and your opponent swap two pieces of there choice and then you play 

Play it at https://masquerade-chess.onrender.com: a friend online, the computer,
or two people sharing one phone.

    npm start        # needs Node 18+, no packages to install
    npm test

## Rules

- **Swap:** before the first move, each player may trade the places of two of
  their own pieces of different kinds. The other side is not told.
- **Disguise:** swapped pieces look like the ones that normally stand there, but
  move as what they really are. They keep the false look even after odd moves.
- **Mask off:** when a disguised piece is captured, or the game ends, that
  player's two swapped pieces are revealed.
- Otherwise it is normal chess: check, checkmate, draws, and optional clocks of
  1, 3 or 10 minutes. White starts unless Black's king begins in check.

## Files

- `engine.js`: rules and computer player, used by both the page and the server
- `game.js`: one online game, including `viewFor`, which decides what each player may know
- `server.js`: rooms, invite codes and live updates
- `index.html`: the page

Online games live in memory, so a server restart or a new deploy ends them.
