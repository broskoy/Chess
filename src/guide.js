// The guide: a compendium. A list on the left picks an entry, and the entry's page is
// shown on the right. The text lives with the content it describes: the Basics pages in
// content/basics.js, each ruler's page in content/rulers.js and each piece's in
// content/pieces.js, so a new ruler or piece shows up in the guide by itself.

import { BASICS } from './content/basics.js';
import { RULER_INFO } from './content/rulers.js';
import { PIECE_INFO } from './content/pieces.js';

// U+FE0E asks for the text form of a symbol, so phones don't draw the pawn as an emoji.
const TEXT_STYLE = '\uFE0E';

// The guide's groups and entries: [{ id, title, entries: [{ id, title, text, art }] }].
// An entry's art (a ruler's symbol in its color, or a piece's symbol) makes it a tile
// in the list; entries without art are text links.
export const GUIDE = [
    {
        id: 'basics',
        title: 'Basics',
        entries: BASICS.map(({ id, title, guide }) => ({ id, title, text: guide, art: null })),
    },
    {
        id: 'rulers',
        title: 'Rulers',
        entries: Object.entries(RULER_INFO).map(([id, ruler]) => ({
            id, title: ruler.name, text: ruler.guide, art: { symbol: ruler.art, accent: ruler.accent },
        })),
    },
    {
        id: 'pieces',
        title: 'Pieces',
        entries: Object.entries(PIECE_INFO).map(([id, piece]) => ({
            id, title: piece.name, text: piece.guide, art: { symbol: piece.art + TEXT_STYLE, accent: null },
        })),
    },
];

const escapeHtml = text => text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Bold, italics, code and links within a line.
function inline(text) {
    return escapeHtml(text)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/`(.+?)`/g, '<code>$1</code>')
        .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>');
}

// Bullet lists, nested by indentation (two spaces per level).
function list(items) {
    let html = '';
    let depth = -1;
    for (const { level, text } of items) {
        if (level > depth) {
            while (depth < level) { html += '<ul><li>'; depth++; }
        } else {
            html += '</li>';
            while (depth > level) { html += '</ul></li>'; depth--; }
            html += '<li>';
        }
        html += inline(text);
    }
    html += '</li>';
    while (depth > 0) { html += '</ul></li>'; depth--; }
    return html + '</ul>';
}

// The small part of Markdown that the guide's text uses: paragraphs, bullet lists and
// inline styles. A paragraph that is all bold (like "**How it works**") becomes a heading.
export function markdownToHtml(markdown) {
    const blocks = [];
    let paragraph = [];
    let items = [];
    const flush = () => {
        if (paragraph.length) {
            const text = paragraph.join(' ');
            const heading = text.match(/^\*\*([^*]+)\*\*$/);
            blocks.push(heading ? `<h3>${inline(heading[1])}</h3>` : `<p>${inline(text)}</p>`);
        }
        if (items.length) blocks.push(list(items));
        paragraph = [];
        items = [];
    };
    for (const line of markdown.split('\n')) {
        const item = line.match(/^(\s*)[-*] (.*)/);
        if (line.trim() === '') {
            flush();
        } else if (item) {
            if (paragraph.length) flush();
            items.push({ level: Math.floor(item[1].length / 2), text: item[2] });
        } else if (items.length) {
            items.at(-1).text += ' ' + line.trim();   // a list item continued on the next line
        } else {
            paragraph.push(line.trim());
        }
    }
    flush();
    return blocks.join('\n');
}

// Builds the list (the first time the guide opens) and shows entries in the page.
// Returns open(), which shows the entry seen last (or the first).
export function setupGuide({ navElement, pageElement }) {
    let built = false;
    let shown = GUIDE[0].entries[0];
    const buttons = new Map();

    function show(entry) {
        shown = entry;
        for (const [id, button] of buttons) button.classList.toggle('current', id === entry.id);
        pageElement.innerHTML = '';
        const header = document.createElement('header');
        if (entry.art) {
            const symbol = document.createElement('span');
            symbol.className = 'guide-art';
            symbol.textContent = entry.art.symbol;
            if (entry.art.accent) symbol.style.color = entry.art.accent;
            header.appendChild(symbol);
        }
        const heading = document.createElement('h2');
        heading.textContent = entry.title;
        header.appendChild(heading);
        pageElement.appendChild(header);
        const body = document.createElement('div');
        body.innerHTML = markdownToHtml(entry.text);
        pageElement.appendChild(body);
        pageElement.scrollTop = 0;
    }

    function build() {
        for (const group of GUIDE) {
            const title = document.createElement('h3');
            title.textContent = group.title;
            const items = document.createElement('div');
            items.className = `guide-items guide-${group.id}`;
            for (const entry of group.entries) {
                const button = document.createElement('button');
                button.className = entry.art ? 'guide-tile' : 'guide-link';
                if (entry.art) {
                    button.innerHTML = '<span class="tile-art"></span><span class="tile-name"></span>';
                    button.querySelector('.tile-art').textContent = entry.art.symbol;
                    button.querySelector('.tile-name').textContent = entry.title;
                    if (entry.art.accent) button.style.setProperty('--accent', entry.art.accent);
                } else {
                    button.textContent = entry.title;
                }
                button.title = entry.title;
                button.onclick = () => show(entry);
                buttons.set(entry.id, button);
                items.appendChild(button);
            }
            navElement.append(title, items);
        }
    }

    return function open() {
        if (!built) build();
        built = true;
        show(shown);
    };
}
