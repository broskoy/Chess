// The guide: guide.md shown as a compendium. A list on the left picks an entry, and
// the entry's page is shown on the right.
//
// guide.md is the only source of the text. Its structure becomes the list:
// - the text before the first "##", and each "##" section without "###" subsections,
//   are entries in the Basics group (the first one, "How to Play", opens first);
// - each "##" section with "###" subsections is a group of its own ("The rulers"
//   becomes Rulers), with one entry per subsection.

import { RULER_INFO } from './rulers.js';

// Pieces are shown with the filled chess symbols. U+FE0E asks for the text form, so
// phones don't draw the pawn as an emoji.
const PIECE_ART = { Pawn: '♟', Knight: '♞', Bishop: '♝', Rook: '♜', Queen: '♛' };
const TEXT_STYLE = '\uFE0E';

const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// "The rulers" → "Rulers"
const groupTitle = title => {
    const short = title.replace(/^The /i, '');
    return short[0].toUpperCase() + short.slice(1);
};

// Splits guide.md into groups of entries: [{ id, title, entries: [{ id, title, markdown }] }]
export function parseGuide(text) {
    let title = '';
    const intro = [];
    const sections = [];
    let current = intro;
    for (const line of text.replace(/\r/g, '').split('\n')) {
        let match;
        if ((match = line.match(/^# (.*)/))) {
            title = match[1].trim();
        } else if ((match = line.match(/^## (.*)/))) {
            sections.push({ title: match[1].trim(), lines: [], children: [] });
            current = sections.at(-1).lines;
        } else if ((match = line.match(/^### (.*)/))) {
            const entry = { title: match[1].trim(), lines: [] };
            sections.at(-1).children.push(entry);
            current = entry.lines;
        } else {
            current.push(line);
        }
    }

    const entry = (title, lines) => ({ id: slug(title), title, markdown: lines.join('\n').trim() });
    const basics = { id: 'basics', title: 'Basics', entries: [entry(title, intro)] };
    const groups = [basics];
    for (const section of sections) {
        if (section.children.length === 0) {
            basics.entries.push(entry(section.title, section.lines));
        } else {
            const name = groupTitle(section.title);
            groups.push({
                id: slug(name),
                title: name,
                entries: section.children.map(child => entry(child.title, child.lines)),
            });
        }
    }
    return groups;
}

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

// The small part of Markdown that guide.md uses: paragraphs, bullet lists and inline
// styles. A paragraph that is all bold (like "**How it works**") becomes a heading.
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

// What an entry is drawn with: a ruler's art in its color, a piece's symbol, or nothing.
function artFor(group, entry) {
    if (group.id === 'rulers') {
        const info = Object.values(RULER_INFO).find(ruler => ruler.name === entry.title);
        if (info) return { symbol: info.art, accent: info.accent };
    }
    if (group.id === 'pieces' && PIECE_ART[entry.title]) {
        return { symbol: PIECE_ART[entry.title] + TEXT_STYLE, accent: null };
    }
    return null;
}

// Builds the list and shows entries in the page. guide.md is fetched the first time
// the guide opens. Returns open(), which shows the guide's last entry (or the first).
export function setupGuide({ navElement, pageElement, url = 'guide.md' }) {
    let loaded = null;
    let shownId = null;
    const buttons = new Map();

    function show(group, entry) {
        shownId = entry.id;
        for (const [id, button] of buttons) button.classList.toggle('current', id === entry.id);
        const art = artFor(group, entry);
        pageElement.innerHTML = '';
        const header = document.createElement('header');
        if (art) {
            const symbol = document.createElement('span');
            symbol.className = 'guide-art';
            symbol.textContent = art.symbol;
            if (art.accent) symbol.style.color = art.accent;
            header.appendChild(symbol);
        }
        const heading = document.createElement('h2');
        heading.textContent = entry.title;
        header.appendChild(heading);
        pageElement.appendChild(header);
        const body = document.createElement('div');
        body.innerHTML = markdownToHtml(entry.markdown);
        pageElement.appendChild(body);
        pageElement.scrollTop = 0;
    }

    function build(groups) {
        for (const group of groups) {
            const title = document.createElement('h3');
            title.textContent = group.title;
            const items = document.createElement('div');
            items.className = `guide-items guide-${group.id}`;
            for (const entry of group.entries) {
                const button = document.createElement('button');
                const art = artFor(group, entry);
                button.className = art ? 'guide-tile' : 'guide-link';
                if (art) {
                    button.innerHTML = '<span class="tile-art"></span><span class="tile-name"></span>';
                    button.querySelector('.tile-art').textContent = art.symbol;
                    button.querySelector('.tile-name').textContent = entry.title;
                    if (art.accent) button.style.setProperty('--accent', art.accent);
                } else {
                    button.textContent = entry.title;
                }
                button.title = entry.title;
                button.onclick = () => show(group, entry);
                buttons.set(entry.id, button);
                items.appendChild(button);
            }
            navElement.append(title, items);
        }
    }

    async function load() {
        const response = await fetch(url, { cache: 'no-cache' });
        if (!response.ok) throw new Error(`${url}: ${response.status}`);
        const groups = parseGuide(await response.text());
        build(groups);
        return groups;
    }

    return async function open() {
        loaded ??= load().catch(error => {
            loaded = null;   // try again next time
            throw error;
        });
        try {
            const groups = await loaded;
            const pairs = groups.flatMap(group => group.entries.map(entry => [group, entry]));
            const [group, entry] = pairs.find(([, e]) => e.id === shownId) ?? pairs[0];
            show(group, entry);
        } catch {
            pageElement.innerHTML = '<p>The guide could not be loaded. Check your connection and try again.</p>';
        }
    };
}
