// A campaign run: the state that lasts between fights, and the steps that change it.
// No DOM access, so it can be tested in Node. The run is plain data, so it's saved
// in the browser as JSON after every step.
//
// A run moves through stages:
//   formation   arrange your army, then start the fight
//   fight       the fight is being played
//   reward      you won: choose one of the offered cards
//   place       put the chosen piece on an empty square of your first two ranks
//   won / lost  the run is over
// After placing, the run goes on to the next fight's formation. Winning the last
// fight ends the run as a victory; losing any fight ends it.

import { createCustomState, isSquareAttacked, DEFAULT_SETTINGS, WHITE, BLACK } from './engine.js';
import { parsePlacedPiece, parseSquare, squareName } from './notation.js';
import { STARTING_ARMY, FIGHTS, CARD_WEIGHTS, CARDS_OFFERED } from './content/campaign.js';
import { BOT_LEVELS } from './bot.js';

export const RUN_VERSION = 1;

// Your pieces may stand on ranks 1 and 2.
export function isFormationSquare(square) {
    const { r } = parseSquare(square);
    return r === 6 || r === 7;
}

export const DIFFICULTIES = ['easy', 'medium', 'hard'];

// difficulty: how well the enemy bots play (see BOT_LEVELS); chosen for the whole run.
export function newRun(ruler, difficulty = 'medium') {
    return {
        version: RUN_VERSION,
        ruler,
        difficulty,
        // Your army and its formation: each piece and the square it starts fights on.
        army: STARTING_ARMY.map(text => {
            const { type, r, c } = parsePlacedPiece(text, WHITE);
            return { type, square: squareName({ r, c }) };
        }),
        fight: 0,          // index into FIGHTS of the current fight
        stage: 'formation',
        offer: null,       // the cards offered, while choosing a reward
        placing: null,     // the piece type to place, after choosing a card
    };
}

// A saved run is used only if it's from this version of the format and looks whole.
export function isValidRun(run) {
    return run !== null && typeof run === 'object' && run.version === RUN_VERSION
        && Array.isArray(run.army) && Number.isInteger(run.fight) && FIGHTS[run.fight] !== undefined;
}

export function currentFight(run) {
    return FIGHTS[run.fight];
}

export function fightCount() {
    return FIGHTS.length;
}

// Every piece on the board at the start of the current fight: { type, color, r, c }.
export function fightPieces(run) {
    const mine = run.army.map(({ type, square }) => ({ type, color: WHITE, ...parseSquare(square) }));
    const theirs = currentFight(run).enemy.army.map(text => parsePlacedPiece(text, BLACK));
    return [...mine, ...theirs];
}

// The rules for the current fight, the position it starts from, and how well the
// enemy plays (options for the bot's search): the fight sets how far it looks
// ahead, the run's difficulty how many mistakes it makes. The enemy moves first:
// it reacts to your formation, so a piece left where it's attacked is at risk.
export function fightSetup(run) {
    const fight = currentFight(run);
    const settings = { ...DEFAULT_SETTINGS, whiteRuler: run.ruler, blackRuler: fight.enemy.ruler };
    const start = createCustomState(fightPieces(run), settings, { turn: BLACK });
    const level = BOT_LEVELS[run.difficulty] ?? BOT_LEVELS.medium;
    return { settings, start, bot: { ...fight.bot, ...level }, objective: fight.objective ?? null };
}

// How far a fight's objective is, given the fight's positions so far (from its
// start) and the side you play. Returns null for a fight without an objective.
//   survive: a turn is your move and the enemy's reply, so turnsLeft counts your
//   moves still to make. It's met once the enemy has answered your last one; the
//   game checks that your ruler still stands.
export function objectiveProgress(objective, history, color = WHITE) {
    if (!objective) return null;
    if (objective.type === 'survive') {
        const yourMoves = history.slice(0, -1).filter(state => state.turn === color).length;
        const turnsLeft = Math.max(0, objective.turns - yourMoves);
        return { turnsLeft, met: turnsLeft === 0 && history.at(-1).turn === color };
    }
    throw new Error(`Unknown objective: ${objective.type}`);
}

// The objective in a sentence, for the formation screen.
export function objectiveText(objective) {
    if (!objective) return '';
    if (objective.type === 'survive') {
        return `Survive ${objective.turns} turns: a turn is your move and the enemy's reply. Capturing their ruler wins too.`;
    }
    throw new Error(`Unknown objective: ${objective.type}`);
}

// The squares of your first two ranks the enemy attacks at the start of the fight,
// so the formation screen can warn about them.
export function attackedSquares(run) {
    const { start } = fightSetup(run);
    const squares = [];
    for (const r of [6, 7]) {
        for (let c = 0; c < 8; c++) {
            if (isSquareAttacked(start, r, c, BLACK)) squares.push(squareName({ r, c }));
        }
    }
    return squares;
}

// Your ruler may not start a fight where the enemy's first move could capture it.
export function isRulerSafe(run) {
    const ruler = run.army.find(piece => piece.type === 'king');
    return !attackedSquares(run).includes(ruler.square);
}

const pieceAt = (run, square) => run.army.find(piece => piece.square === square);

// Editing the formation: a piece moves to an empty square of ranks 1-2, or swaps
// places with the piece standing there.
export function movePiece(run, from, to) {
    if (run.stage !== 'formation' || !isFormationSquare(to)) return run;
    const moving = pieceAt(run, from);
    if (!moving || from === to) return run;
    const other = pieceAt(run, to);
    return {
        ...run,
        army: run.army.map(piece =>
            piece === moving ? { ...piece, square: to }
            : piece === other ? { ...piece, square: from }
            : piece),
    };
}

export function startFight(run) {
    return run.stage === 'formation' && isRulerSafe(run) ? { ...run, stage: 'fight' } : run;
}

// Leaving a fight unfinished (for example by reloading the page) sends you back
// to the formation, and the fight starts over.
export function abandonFight(run) {
    return run.stage === 'fight' ? { ...run, stage: 'formation' } : run;
}

// result: 'won', 'lost' or 'draw'. A draw plays the fight again.
export function finishFight(run, result, random = Math.random) {
    if (run.stage !== 'fight') return run;
    if (result === 'draw') return { ...run, stage: 'formation' };
    if (result === 'lost') return { ...run, stage: 'lost' };
    if (run.fight === FIGHTS.length - 1) return { ...run, stage: 'won' };
    return { ...run, stage: 'reward', offer: offerCards(random) };
}

// Different piece types, drawn by weight.
export function offerCards(random = Math.random) {
    const pool = { ...CARD_WEIGHTS };
    const offer = [];
    while (offer.length < CARDS_OFFERED && Object.keys(pool).length > 0) {
        const total = Object.values(pool).reduce((sum, weight) => sum + weight, 0);
        let roll = random() * total;
        for (const [type, weight] of Object.entries(pool)) {
            roll -= weight;
            if (roll < 0) {
                offer.push(type);
                delete pool[type];
                break;
            }
        }
    }
    return offer;
}

export function chooseCard(run, index) {
    if (run.stage !== 'reward' || run.offer[index] === undefined) return run;
    return { ...run, stage: 'place', placing: run.offer[index], offer: null };
}

// Puts the chosen piece on an empty square of ranks 1-2, then goes on to the
// next fight.
export function placePiece(run, square) {
    if (run.stage !== 'place' || !isFormationSquare(square) || pieceAt(run, square)) return run;
    return {
        ...run,
        army: [...run.army, { type: run.placing, square }],
        placing: null,
        fight: run.fight + 1,
        stage: 'formation',
    };
}
