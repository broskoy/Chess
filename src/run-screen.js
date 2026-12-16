// The campaign run's screen between fights: your formation against the next
// enemy, which you can rearrange before starting the fight. The run is saved after
// every change, so leaving and coming back continues it.

import { WHITE } from './engine.js';
import { RULER_INFO } from './rulers.js';
import { SYMBOLS } from './pieces.js';
import { squareName } from './notation.js';
import {
    newRun, isValidRun, currentFight, fightCount, fightPieces, fightSetup, isFormationSquare,
    movePiece, startFight, abandonFight,
} from './campaign.js';

// element: the screen's section. load/save/clear: the stored run.
// onFight({ settings, start }): play the fight. onAbandon(): the run was given up.
// confirm({ title, text, yes, no }): asks a question, resolves to true or false.
export function setupRunScreen({ element, load, save, clear, onFight, onAbandon, confirm }) {
    const board = element.querySelector('.run-board');
    const step = element.querySelector('.run-step');
    const title = element.querySelector('.run-title');
    const note = element.querySelector('.run-note');
    const fightButton = element.querySelector('.run-fight');
    const abandonButton = element.querySelector('.run-abandon');

    let run = null;
    let selected = null;   // the square of the piece picked up while rearranging

    function update(next) {
        run = next;
        save(run);
        render();
    }

    function handleClick(square) {
        if (run.stage !== 'formation') return;
        const mine = run.army.some(piece => piece.square === square);
        if (selected === null) {
            if (mine) selected = square;
        } else if (selected === square) {
            selected = null;
        } else if (isFormationSquare(square)) {
            const from = selected;
            selected = null;
            update(movePiece(run, from, square));
            return;
        } else {
            selected = null;
        }
        render();
    }

    function renderBoard() {
        board.innerHTML = '';
        const pieces = fightPieces(run);
        const enemyRuler = currentFight(run).enemy.ruler;
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const square = squareName({ r, c });
                const tile = document.createElement('div');
                tile.className = `tile ${(r + c) % 2 === 1 ? 'dark-tile' : 'light-tile'}`;
                if (isFormationSquare(square)) tile.classList.add('formation-square');
                const piece = pieces.find(p => p.r === r && p.c === c);
                if (piece) {
                    tile.textContent = SYMBOLS[`${piece.color}-${piece.type}`];
                    tile.classList.add(`${piece.color}-piece`);
                    if (piece.type === 'king') {
                        tile.classList.add(`ruler-${piece.color === WHITE ? run.ruler : enemyRuler}`);
                    }
                }
                if (square === selected) tile.classList.add('selected');
                if (selected !== null && isFormationSquare(square) && square !== selected) {
                    tile.classList.add('highlight');
                }
                tile.onclick = () => handleClick(square);
                board.appendChild(tile);
            }
        }
    }

    function render() {
        const fight = currentFight(run);
        step.textContent = `Fight ${run.fight + 1} of ${fightCount()}`;
        title.textContent = `${fight.name}`;
        title.style.setProperty('--accent', RULER_INFO[fight.enemy.ruler].accent);
        note.textContent = `Against a ${RULER_INFO[fight.enemy.ruler].name}. `
            + 'Rearrange your army on your first two ranks: click a piece, then a square.';
        renderBoard();
    }

    fightButton.onclick = () => {
        selected = null;
        update(startFight(run));
        onFight(fightSetup(run));
    };

    abandonButton.onclick = async () => {
        const sure = await confirm({
            title: 'Abandon this run?',
            text: 'Your army and progress in this run will be lost.',
            yes: 'Abandon',
            no: 'Keep playing',
        });
        if (!sure) return;
        run = null;
        clear();
        onAbandon();
    };

    return {
        // Whether there's a run to continue.
        hasRun: () => isValidRun(load()),

        start(ruler) {
            selected = null;
            update(newRun(ruler));
        },

        // Continues the stored run. A fight that was left unfinished starts over.
        resume() {
            selected = null;
            update(abandonFight(load()));
        },
    };
}
