// The guide's Basics pages: how to play, the rules that differ from chess, and what's
// on the screen. The first page opens first. Text is written as in rulers.js.

import { PIECE_VALUES as V } from '../engine.js';

export const BASICS = [
    {
        id: 'how-to-play',
        title: 'How to Play',
        guide: `
Chess, but each side's king is a **ruler** with a special power. Choose **Campaign** on the title screen, pick your ruler, and play white against the computer. If you know chess, you already know most of the game. This guide covers what's different, and some tips for each ruler.
`,
    },
    {
        id: 'whats-different',
        title: "What's different from normal chess",
        guide: `
- **Rulers replace kings.** Every ruler moves like a chess king: one square in any direction.
- **Capture the ruler to win.** There's no checkmate. You're allowed to leave your ruler in danger, but if the opponent captures it, you lose. When your ruler is attacked, its square turns red and a warning sound plays.
- **Moves that would put your ruler in danger** have a red dot. Choosing one shakes the piece instead of moving it; choose it again to play it anyway.
- **No safe moves left?** If every move you have puts your ruler in danger, you still have to pick one. Running out of safe moves (a stalemate in normal chess) is a loss.
- **Draws:** the same position three times is a draw. The turn light then parks in the middle in gray.
- **Pawns move one square at a time**, even on their first move.
- **Pawns promote to a rook**, not a queen.
- **No castling** and **no en passant**.
`,
    },
    {
        id: 'around-the-board',
        title: 'Around the board',
        guide: `
- **The players' columns** are left of the board: your opponent's at the top, yours at the bottom. Each has the ruler's icon in the corner, the **gray box** with total material on the board (pawn ${V.pawn}, knight ${V.knight}, bishop ${V.bishop}, rook ${V.rook}, queen ${V.queen}), and the ruler's power box (for example, the Necromancer's grave). An Alchemist's conversion buttons sit beside yours.
- **The bar on the right** has the main menu, settings, restart and undo buttons. Settings (or Esc) pauses the game. **The light** in the middle slides toward whoever's turn it is, and takes their color. When the game ends, it stays with the winner.
`,
    },
];
