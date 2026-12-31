/* Studio — the Notebook's word data, made when the site is built.
   The CMU Pronouncing Dictionary (from the npm package cmu-pronouncing-dictionary) is cut down to ordinary words and
   packed one character to a sound, and handed to the site as the module "virtual:studio-words". The site loads it as
   its own file (assets/words.js) the first time the Notebook is opened; nothing is fetched from anywhere else.
   What is left out, to keep the file small: names, places and abbreviations (any word that is not in the plain English
   word list of the npm package word-list), second pronunciations of a word, and possessives (the site works those out). */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';
import { dictionary } from 'cmu-pronouncing-dictionary';
import { pack } from '../src/notebook';

/** Words kept though the plain word list leaves them out: the one-letter words, the days and months, and the places and
 *  given names a song is most likely to want. This list is the app's own. */
const EXTRA =
  'a i o monday tuesday wednesday thursday friday saturday sunday january february april june july august september october ' +
  'november december christmas easter halloween america american africa asia europe england ireland scotland france spain italy ' +
  'mexico canada china japan india brazil texas tennessee georgia carolina virginia california louisiana mississippi alabama ' +
  'kentucky ohio montana dakota nevada arizona colorado oklahoma kansas missouri arkansas florida oregon alaska hawaii ' +
  'memphis nashville chicago detroit boston brooklyn manhattan hollywood vegas reno houston dallas austin denver phoenix ' +
  'seattle london paris rome berlin dublin tokyo jesus god lord mary john jack joe jim bill billy bobby johnny annie sally ' +
  'maggie jenny lucy rosie susie jane james tom tommy sam mike danny eddie frank charlie peggy betty ruby stella';
/** A contraction or a clipped word ("don't", "we'll", "'til"): kept as it is. Possessives are not: the site works them out. */
const CONTRACTION = /^[a-z]+(n't|'ll|'ve|'re|'d|'m)$|^'(til|cause|em|bout|round|twas|tis|n)$|^o'clock$|^(ma'am|y'all|ne'er|e'er|o'er)$/;

/** The word data as text: one word to a line, a tab, its sounds packed (see pack in src/notebook.ts). */
export function wordData(): { text: string; kept: number; from: number } {
  const require = createRequire(import.meta.url),
    listFile = join(dirname(require.resolve('word-list')), 'words.txt'),
    plain = new Set(readFileSync(listFile, 'utf8').split('\n')),
    lines: string[] = [];
  EXTRA.split(' ').forEach(w => plain.add(w));
  const all = Object.keys(dictionary);
  all.forEach(w => {
    if (!(plain.has(w) || CONTRACTION.test(w))) return;
    const code = pack(dictionary[w]);
    if (code) lines.push(w + '\t' + code);
  });
  lines.sort();
  return { text: lines.join('\n'), kept: lines.length, from: all.length };
}

const ID = 'virtual:studio-words',
  RESOLVED = '\0' + ID;
/** The Vite plug-in that serves the word data as a module. */
export function studioWords(): Plugin {
  let cached = '';
  return {
    name: 'studio-words',
    resolveId: id => (id === ID ? RESOLVED : null),
    // the licence of the dictionary goes out with the site
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'THIRD-PARTY-NOTICES.txt', source: readFileSync('THIRD-PARTY-NOTICES.md', 'utf8') });
    },
    load(id) {
      if (id !== RESOLVED) return null;
      if (!cached) cached = 'export default ' + JSON.stringify(wordData().text) + ';';
      return cached;
    }
  };
}
