// The campaign run's screen between fights. What it shows depends on the run's stage:
//   formation   your formation against the next enemy; rearrange it, then Fight
//   reward      the cards offered after a win; pick one
//   place       your formation; click an empty square to put the new piece there
//   won / lost  how the run ended
// The run is saved after every change, so leaving and coming back continues it.

import { WHITE, PIECE_VALUES } from './engine.js';
import { RULER_INFO } from './content/rulers.js';
import { SYMBOLS } from './pieces.js';
import { squareName } from './notation.js';
import {
    newRun, isValidRun, currentFight, fightCount, fightPieces, fightSetup, isFormationSquare,
    movePiece, startFight, abandonFight, finishFight, chooseCard, placePiece, attackedSquares, isRulerSafe,
    objectiveText,
} from './campaign.js';

const capitalize = text => text[0].toUpperCase() + text.slice(1);

// element: the screen's section. load/save/clear: the stored run.
// onFight({ settings, start, bot, objective }): play the fight. onExit(): the run
// was given up or is over, and the screen should be left. confirm({ title, text,
// yes, no }): asks a question, resolves to true or false.
export function setupRunScreen({ element, load, save, clear, onFight, onExit, confirm }) {
    const board = element.querySelector('.run-board');
    const step = element.querySelector('.run-step');
    const title = element.querySelector('.run-title');
    const note = element.querySelector('.run-note');
    const cards = element.querySelector('.run-cards');
    const fightButton = element.querySelector('.run-fight');
    const finishButton = element.querySelector('.run-finish');
    const abandonButton = element.querySelector('.run-abandon');

    let run = null;
    let selected = null;   // the square of the piece picked up while rearranging

    function update(next) {
        run = next;
        save(run);
        render();
    }

    const occupied = square => run.army.some(piece => piece.square === square);

    function handleClick(square) {
        if (run.stage === 'place') {
            update(placePiece(run, square));
            return;
        }
        if (run.stage !== 'formation') return;
        if (selected === null) {
            if (occupied(square)) selected = square;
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

    // Before a fight the enemy army is shown too; otherwise only yours.
    function renderBoard() {
        board.innerHTML = '';
        const withEnemy = run.stage === 'formation';
        const pieces = fightPieces(run).filter(piece => withEnemy || piece.color === WHITE);
        const enemyRuler = currentFight(run).enemy.ruler;
        const editing = run.stage === 'formation' || run.stage === 'place';
        // The enemy moves first, so squares it attacks at the start are marked.
        const attacked = withEnemy ? attackedSquares(run) : [];
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const square = squareName({ r, c });
                const tile = document.createElement('div');
                tile.className = `tile ${(r + c) % 2 === 1 ? 'dark-tile' : 'light-tile'}`;
                if (editing && isFormationSquare(square)) tile.classList.add('formation-square');
                if (attacked.includes(square)) tile.classList.add('attacked-square');
                const piece = pieces.find(p => p.r === r && p.c === c);
                if (piece) {
                    tile.textContent = SYMBOLS[`${piece.color}-${piece.type}`];
                    tile.classList.add(`${piece.color}-piece`);
                    if (piece.type === 'king') {
                        tile.classList.add(`ruler-${piece.color === WHITE ? run.ruler : enemyRuler}`);
                    }
                }
                if (square === selected) tile.classList.add('selected');
                const target = run.stage === 'place'
                    ? isFormationSquare(square) && !occupied(square)
                    : selected !== null && isFormationSquare(square) && square !== selected;
                if (target) tile.classList.add('highlight');
                if (!editing) tile.classList.add('still');
                tile.onclick = () => handleClick(square);
                board.appendChild(tile);
            }
        }
    }

    function renderCards() {
        cards.innerHTML = '';
        cards.hidden = run.stage !== 'reward';
        if (cards.hidden) return;
        run.offer.forEach((type, index) => {
            const card = document.createElement('button');
            card.className = 'reward-card';
            card.innerHTML = '<span class="reward-art white-piece"></span><span class="reward-name"></span><span class="reward-value"></span>';
            card.querySelector('.reward-art').textContent = SYMBOLS[`white-${type}`];
            card.querySelector('.reward-name').textContent = capitalize(type);
            card.querySelector('.reward-value').textContent = `${PIECE_VALUES[type]} point${PIECE_VALUES[type] === 1 ? '' : 's'}`;
            card.onclick = () => update(chooseCard(run, index));
            cards.appendChild(card);
        });
    }

    function renderText() {
        const fight = currentFight(run);
        const ruler = RULER_INFO[run.ruler];
        const enemy = RULER_INFO[fight.enemy.ruler];
        title.style.removeProperty('--accent');
        const set = (stepText, titleText, noteText) => {
            step.textContent = stepText;
            title.textContent = titleText;
            note.textContent = noteText;
        };
        const level = capitalize(run.difficulty ?? 'medium');
        if (run.stage === 'formation') {
            const danger = !isRulerSafe(run)
                ? 'Your ruler stands where the enemy can capture it on its first move. Move it to start.'
                : attackedSquares(run).length > 0
                    ? 'The enemy moves first: red squares are attacked.'
                    : 'The enemy moves first.';
            const goal = fight.objective ? `${objectiveText(fight.objective)} ` : '';
            set(`Fight ${run.fight + 1} of ${fightCount()} · ${level}`, fight.name,
                `Against a ${enemy.name}. ${goal}Click a piece, then a square on your first two ranks, to rearrange your army. ${danger}`);
            title.style.setProperty('--accent', enemy.accent);
        } else if (run.stage === 'reward') {
            set(`Fight ${run.fight + 1} of ${fightCount()} won`, 'Choose a reward', 'Pick one piece to add to your army.');
        } else if (run.stage === 'place') {
            set(`Fight ${run.fight + 1} of ${fightCount()} won`, `Place your ${run.placing}`,
                'Click an empty square on your first two ranks.');
        } else if (run.stage === 'won') {
            set(`Run complete · ${level}`, 'Victory', `The ${ruler.name} won all ${fightCount()} fights.`);
            title.style.setProperty('--accent', ruler.accent);
        } else if (run.stage === 'lost') {
            set(`Run over · ${level}`, 'Defeat', `The ${ruler.name} fell in fight ${run.fight + 1} of ${fightCount()}: ${fight.name}.`);
        }
    }

    function render() {
        element.dataset.stage = run.stage;
        renderText();
        renderBoard();
        renderCards();
        const over = run.stage === 'won' || run.stage === 'lost';
        fightButton.hidden = run.stage !== 'formation';
        fightButton.disabled = run.stage === 'formation' && !isRulerSafe(run);
        finishButton.hidden = !over;
        abandonButton.hidden = over;
    }

    fightButton.onclick = () => {
        selected = null;
        update(startFight(run));
        onFight(fightSetup(run));
    };

    // A finished run is cleared, and its screen left.
    finishButton.onclick = () => {
        run = null;
        clear();
        onExit();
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
        onExit();
    };

    return {
        // Whether there's a run to continue.
        hasRun: () => isValidRun(load()),

        start(ruler, difficulty) {
            selected = null;
            update(newRun(ruler, difficulty));
        },

        // Continues the stored run. A fight that was left unfinished starts over.
        resume() {
            selected = null;
            update(abandonFight(load()));
        },

        isLastFight: () => run.fight === fightCount() - 1,

        // The fight on screen ended: 'won', 'lost' or 'draw'.
        finish(result) {
            update(finishFight(run, result));
        },
    };
}
