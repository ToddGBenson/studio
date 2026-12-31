// The guide inside the app: the user guide cut into sections, where Help opens, and the search.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { GUIDE, parseGuide, plainText, sectionOf, helpFor, searchGuide } from '../src/help';
import { VIEWS } from '../src/state';

const page = readFileSync(new URL('../docs/user-guide.html', import.meta.url), 'utf8');

describe('the guide cut into sections', () => {
  it('takes every section of the page, whole, under its heading', () => {
    expect(GUIDE.sections.length).toBe((page.match(/<section[ >]/g) || []).length);
    expect(GUIDE.sections.length).toBeGreaterThan(20);
    const ids = GUIDE.sections.map(s => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of GUIDE.sections) {
      expect(s.title, s.id).toBeTruthy();
      expect(s.title).not.toMatch(/[<>]/);
      expect(s.text.length, s.id).toBeGreaterThan(20);
      // no section swallowed the start of another, and its heading is shown by the page, not twice
      expect(s.html).not.toMatch(/<\/?section/);
      expect(s.html).not.toMatch(/<h2/);
      // nothing in it can run, load from elsewhere, or take an id the app uses
      expect(s.html).not.toMatch(/<script|<iframe|<img|<link|\son[a-z]+=|javascript:/i);
      for (const m of s.html.matchAll(/ id="([^"]+)"/g)) expect(m[1]).toMatch(/^help-/);
    }
  });
  it('lists every section once in the contents, under the guide’s own headings', () => {
    const listed = GUIDE.groups.flatMap(g => g.items.map(i => i[0]));
    expect(new Set(listed).size).toBe(listed.length);
    expect(listed.slice().sort()).toEqual(GUIDE.sections.map(s => s.id).sort());
    expect(GUIDE.groups.map(g => g.name).slice(0, 2)).toEqual(['Start', 'Reference']);
    GUIDE.groups.forEach(g => g.items.forEach(([, name]) => expect(name).toBeTruthy()));
  });
  it('every link inside the guide leads to a section of it', () => {
    for (const s of GUIDE.sections)
      for (const m of s.html.matchAll(/href="#([^"]+)"/g)) expect(sectionOf(m[1]), `${s.id} → #${m[1]}`).toBeTruthy();
    expect(sectionOf('chords')).toBe('chords');
    expect(sectionOf('sound')).toBe('instruments'); // an anchor inside a section
    expect(sectionOf('no-such-place')).toBeNull();
  });
  it('reads a small page', () => {
    const G = parseGuide(
      '<nav aria-label="Contents"><div><h2>One</h2><ul><li><a href="#a">Alpha</a></li><li><a href="#gone">Gone</a></li></ul></div></nav>' +
        '<section id="a"><h2>Alpha &amp; more</h2><p id="x">Text <b>here</b>.</p></section><section class="part" id="b"><h2>Beta</h2><p>Other.</p></section>'
    );
    expect(G.sections.map(s => [s.id, s.title])).toEqual([
      ['a', 'Alpha & more'],
      ['b', 'Beta']
    ]);
    expect(G.sections[0].html).toBe('<p id="help-x">Text <b>here</b>.</p>');
    expect(G.sections[0].ids).toEqual(['x']);
    expect(G.groups).toEqual([
      { name: 'One', items: [['a', 'Alpha']] },
      { name: 'More', items: [['b', 'Beta']] }
    ]);
    expect(plainText('<p>A &lt;b&gt; &amp;  c</p>')).toBe('A <b> & c');
  });
});

describe('where Help opens', () => {
  it('has a section for every page of the app', () => {
    const ids = new Set(GUIDE.sections.map(s => s.id));
    for (const v of VIEWS) {
      expect(ids.has(helpFor(v, '')), v).toBe(true);
      expect(helpFor(v, ''), v).not.toBe('quick-start');
    }
    expect(helpFor('chords', '')).toBe('chords');
    expect(helpFor('reading', '')).toBe('notation');
    expect(helpFor('improvise', '')).toBe('workshop');
    expect(helpFor('rhythm', '')).toBe('drums');
  });
  it('goes by the overlay page when one is open', () => {
    expect(helpFor('chords', 'repertoire')).toBe('saved');
    expect(helpFor('chords', 'mix')).toBe('mix');
    expect(helpFor('scales', 'rig')).toBe('instruments');
    expect(helpFor('scales', 'library')).toBe('library');
    expect(helpFor('nowhere', '')).toBe('quick-start');
  });
});

describe('searching the guide', () => {
  it('finds the sections that hold every word, the most relevant first', () => {
    expect(searchGuide('')).toEqual([]);
    expect(searchGuide('zzzzqqq')).toEqual([]);
    const drums = searchGuide('drums');
    expect(drums[0].id).toBe('drums'); // a word of the title
    expect(drums.length).toBeGreaterThan(3);
    const kick = searchGuide('With the kick');
    expect(kick.map(h => h.id)).toContain('instruments');
    for (const h of searchGuide('tempo')) {
      expect(h.title).toBeTruthy();
      expect(h.snip.length).toBeGreaterThan(10);
      expect(h.snip.length).toBeLessThan(160);
      expect(h.snip).not.toMatch(/[<>]/);
      expect(h.snip.toLowerCase()).toContain('tempo');
    }
    expect(searchGuide('TEMPO').length).toBe(searchGuide('tempo').length);
    // every word must be there
    expect(searchGuide('tempo zzzzqqq')).toEqual([]);
  });
});
