// Sandbox setup: choose each side's ruler and who plays it (you, or the bot at one
// of its levels), the
// Alchemist's starting budget, and optionally a copied game to continue from.
// The choices are remembered for next time.

import { DEFAULT_SETTINGS, WHITE, BLACK } from './engine.js';
import { RULER_INFO } from './content/rulers.js';
import { gameFromText } from './notation.js';
import { BOT_LEVELS } from './bot.js';

const MAX_BUDGET = 30;

export const DEFAULT_SANDBOX = {
    rulers: { white: 'king', black: 'king' },
    players: { white: 'you', black: 'hard' },   // 'you' or a bot level
    budget: DEFAULT_SETTINGS.alchemistBudget,
};

const PLAYERS = [['You', 'you'], ['Easy', 'easy'], ['Medium', 'medium'], ['Hard', 'hard']];

// Builds the controls inside `element` and calls onStart({ settings, bots, botOptions, game })
// when Start is pressed. `game` is the pasted game (from gameFromText) or null.
// load() and save() read and keep the choices between visits.
export function setupSandbox({ element, onStart, load, save }) {
    const choice = structuredClone({ ...DEFAULT_SANDBOX, ...load() });
    // Stored choices may be from an older version: a ruler that no longer exists, or
    // a plain bot on/off from before there were levels.
    if (choice.bots && !load().players) {
        choice.players = { white: choice.bots.white ? 'hard' : 'you', black: choice.bots.black ? 'hard' : 'you' };
    }
    delete choice.bots;
    for (const color of [WHITE, BLACK]) {
        if (!(choice.rulers[color] in RULER_INFO)) choice.rulers[color] = DEFAULT_SANDBOX.rulers[color];
        if (!PLAYERS.some(([, value]) => value === choice.players[color])) choice.players[color] = DEFAULT_SANDBOX.players[color];
    }
    let pasted = null;   // a valid pasted game, which decides the rulers and budget

    const sides = element.querySelector('.sandbox-sides');
    const budgetValue = element.querySelector('.budget-value');
    const budgetRow = element.querySelector('.sandbox-budget');
    const paste = element.querySelector('textarea');
    const pasteNote = element.querySelector('.paste-note');
    const rulerButtons = { white: [], black: [] };
    const playerButtons = { white: [], black: [] };

    // One column per side: its ruler as small cards, then You / Bot.
    for (const color of [WHITE, BLACK]) {
        const column = document.createElement('div');
        column.className = 'sandbox-side';
        column.innerHTML = `<h3>${color === WHITE ? 'White' : 'Black'}</h3>
            <div class="sandbox-rulers" role="radiogroup" aria-label="${color} ruler"></div>
            <div class="segmented" role="radiogroup" aria-label="Who plays ${color}"></div>`;
        const rulers = column.querySelector('.sandbox-rulers');
        for (const [ruler, info] of Object.entries(RULER_INFO)) {
            const button = document.createElement('button');
            button.className = 'mini-card';
            button.setAttribute('role', 'radio');
            button.style.setProperty('--accent', info.accent);
            button.innerHTML = '<span class="tile-art"></span><span class="tile-name"></span>';
            button.querySelector('.tile-art').textContent = info.art;
            button.querySelector('.tile-name').textContent = info.name;
            button.dataset.ruler = ruler;
            button.onclick = () => { choice.rulers[color] = ruler; changed(); };
            rulers.appendChild(button);
            rulerButtons[color].push(button);
        }
        const players = column.querySelector('.segmented');
        for (const [label, player] of PLAYERS) {
            const button = document.createElement('button');
            button.setAttribute('role', 'radio');
            button.textContent = label;
            button.dataset.player = player;
            button.onclick = () => { choice.players[color] = player; changed(); };
            players.appendChild(button);
            playerButtons[color].push(button);
        }
        sides.appendChild(column);
    }

    element.querySelector('.budget-down').onclick = () => {
        choice.budget = Math.max(0, choice.budget - 1);
        changed();
    };
    element.querySelector('.budget-up').onclick = () => {
        choice.budget = Math.min(MAX_BUDGET, choice.budget + 1);
        changed();
    };

    // A pasted game is read as soon as it changes. While it's valid, its rulers and
    // budget are shown and can't be changed (the game was played with them).
    paste.oninput = () => {
        pasted = null;
        pasteNote.classList.remove('error');
        const text = paste.value.trim();
        if (text === '') {
            pasteNote.textContent = 'Paste a game copied with the copy button in the game.';
        } else {
            try {
                pasted = gameFromText(text);
                const count = pasted.moves.length;
                pasteNote.textContent = `Continues after ${count} move${count === 1 ? '' : 's'}, with the rulers it was played with.`;
            } catch (error) {
                pasteNote.textContent = error.message;
                pasteNote.classList.add('error');
            }
        }
        render();
    };

    element.querySelector('.sandbox-start').onclick = () => {
        onStart({
            settings: { ...DEFAULT_SETTINGS, whiteRuler: choice.rulers.white, blackRuler: choice.rulers.black, alchemistBudget: choice.budget },
            bots: { white: choice.players.white !== 'you', black: choice.players.black !== 'you' },
            // The bot searches for its usual time; easier levels add mistakes.
            botOptions: {
                white: BOT_LEVELS[choice.players.white] ?? {},
                black: BOT_LEVELS[choice.players.black] ?? {},
            },
            game: pasted,
        });
    };

    function changed() {
        save(choice);
        render();
    }

    function render() {
        const rulers = pasted ? { white: pasted.settings.whiteRuler, black: pasted.settings.blackRuler } : choice.rulers;
        const budget = pasted ? pasted.settings.alchemistBudget : choice.budget;
        for (const color of [WHITE, BLACK]) {
            for (const button of rulerButtons[color]) {
                const on = button.dataset.ruler === rulers[color];
                button.classList.toggle('current', on);
                button.setAttribute('aria-checked', String(on));
                button.disabled = pasted !== null;
            }
            for (const button of playerButtons[color]) {
                const on = choice.players[color] === button.dataset.player;
                button.classList.toggle('current', on);
                button.setAttribute('aria-checked', String(on));
            }
        }
        budgetValue.textContent = budget;
        for (const button of budgetRow.querySelectorAll('button')) button.disabled = pasted !== null;
        // The budget only matters when there's an Alchemist.
        budgetRow.hidden = rulers.white !== 'alchemist' && rulers.black !== 'alchemist';
    }

    paste.oninput();
}
