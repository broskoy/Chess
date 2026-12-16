import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE, markdownToHtml } from '../src/guide.js';
import { RULERS, CONVERTIBLE_TYPES } from '../src/engine.js';

const ids = group => GUIDE.find(g => g.id === group).entries.map(e => e.id);

test('the guide has Basics, Rulers and Pieces', () => {
    assert.deepEqual(GUIDE.map(g => g.title), ['Basics', 'Rulers', 'Pieces']);
    assert.deepEqual(ids('basics'), ['how-to-play', 'whats-different', 'around-the-board']);
});

test('every ruler and every piece has a guide page', () => {
    assert.deepEqual(ids('rulers'), RULERS);
    assert.deepEqual(ids('pieces'), CONVERTIBLE_TYPES);
});

test('every entry has text and a unique id', () => {
    const entries = GUIDE.flatMap(g => g.entries);
    for (const entry of entries) assert.ok(entry.text.trim().length > 0, entry.title);
    assert.equal(new Set(entries.map(e => e.id)).size, entries.length);
});

test('every page renders without stray Markdown', () => {
    for (const entry of GUIDE.flatMap(g => g.entries)) {
        const html = markdownToHtml(entry.text);
        assert.ok(!html.includes('**'), `${entry.title}: unpaired **`);
        assert.ok(!html.includes('undefined'), `${entry.title}: a missing value`);
    }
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
