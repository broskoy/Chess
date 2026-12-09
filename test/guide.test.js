import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseGuide, markdownToHtml } from '../src/guide.js';
import { RULER_INFO } from '../src/rulers.js';

const guide = parseGuide(readFileSync(new URL('../guide.md', import.meta.url), 'utf8'));
const titles = group => guide.find(g => g.id === group).entries.map(e => e.title);

test('guide.md becomes Basics, Rulers and Pieces', () => {
    assert.deepEqual(guide.map(g => g.title), ['Basics', 'Rulers', 'Pieces']);
    assert.deepEqual(titles('basics'), ['How to Play', "What's different from normal chess", 'Around the board']);
    assert.deepEqual(titles('pieces'), ['Pawn', 'Knight', 'Bishop', 'Rook', 'Queen']);
});

test('every ruler has a guide page, named as in the game', () => {
    assert.deepEqual(titles('rulers'), Object.values(RULER_INFO).map(r => r.name));
});

test('every entry has text and a unique id', () => {
    const entries = guide.flatMap(g => g.entries);
    for (const entry of entries) assert.ok(entry.markdown.length > 0, entry.title);
    assert.equal(new Set(entries.map(e => e.id)).size, entries.length);
});

test('markdown: paragraphs, bold headings and inline styles', () => {
    assert.equal(markdownToHtml('**How it works**'), '<h3>How it works</h3>');
    assert.equal(markdownToHtml('A **bold** and *soft* line\ncontinued.'),
        '<p>A <strong>bold</strong> and <em>soft</em> line continued.</p>');
    assert.equal(markdownToHtml('a < b & c'), '<p>a &lt; b &amp; c</p>');
});

test('markdown: nested lists', () => {
    assert.equal(markdownToHtml('- one\n  - one a\n  - one b\n- two'),
        '<ul><li>one<ul><li>one a</li><li>one b</li></ul></li><li>two</li></ul>');
    assert.equal(markdownToHtml('- one\n  - deep'), '<ul><li>one<ul><li>deep</li></ul></li></ul>');
});
