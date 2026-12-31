/* Studio — the user guide inside the app. The guide is one hand-written page (docs/user-guide.html); this cuts it into its
   sections, so the Help page can show the one for the page you were on, list the rest, and search them all.
   Pure functions over the guide's text: no DOM. */
import raw from '../docs/user-guide.html?raw';

/** One section of the guide. html: its body without its heading, with every anchor inside renamed "help-…" so none can
 *  clash with the app's own ids; ids: the anchors inside it as the guide names them; text: its words, in lower case, for the search. */
export interface HelpSection {
  id: string;
  title: string;
  html: string;
  ids: string[];
  text: string;
}
/** A heading of the contents list and the sections under it: [section id, name]. */
export interface HelpGroup {
  name: string;
  items: [string, string][];
}
export interface Guide {
  groups: HelpGroup[];
  sections: HelpSection[];
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };
/** Text without its tags, entities as the characters they stand for. */
export const plainText = (html: string): string =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#?\w+);/g, (m, e: string) => ENT[e] ?? m)
    .replace(/\s+/g, ' ')
    .trim();

/** The guide page cut into its contents list and its sections. */
export function parseGuide(page: string): Guide {
  const sections: HelpSection[] = [];
  for (const m of page.matchAll(/<section(?: class="[^"]*")? id="([^"]+)">([\s\S]*?)<\/section>/g)) {
    const h = /<h2>([\s\S]*?)<\/h2>/.exec(m[2]),
      body = m[2].replace(/<h2>[\s\S]*?<\/h2>/, '').trim();
    sections.push({
      id: m[1],
      title: h ? plainText(h[1]) : m[1],
      html: body.replace(/ id="([^"]+)"/g, ' id="help-$1"'),
      ids: [...body.matchAll(/ id="([^"]+)"/g)].map(x => x[1]),
      text: plainText(m[2]).toLowerCase()
    });
  }
  const groups: HelpGroup[] = [],
    toc = /<nav aria-label="Contents">([\s\S]*?)<\/nav>/.exec(page);
  if (toc)
    for (const g of toc[1].matchAll(/<h2>([\s\S]*?)<\/h2>\s*<ul>([\s\S]*?)<\/ul>/g)) {
      const items = [...g[2].matchAll(/<a href="#([^"]+)">([\s\S]*?)<\/a>/g)]
        .map((a): [string, string] => [a[1], plainText(a[2])])
        .filter(([id]) => sections.some(s => s.id === id));
      if (items.length) groups.push({ name: plainText(g[1]), items });
    }
  // a section the contents list does not name is still reachable
  const listed = new Set(groups.flatMap(g => g.items.map(i => i[0]))),
    rest = sections.filter(s => !listed.has(s.id)).map((s): [string, string] => [s.id, s.title]);
  if (rest.length) groups.push({ name: 'More', items: rest });
  return { groups, sections };
}

export const GUIDE: Guide = parseGuide(raw);

/** The section an address of the guide is in: a section's own id, or an anchor inside one (null: neither). */
export const sectionOf = (anchor: string, G: Guide = GUIDE): string | null => {
  const s = G.sections.find(x => x.id === anchor) || G.sections.find(x => x.ids.includes(anchor));
  return s ? s.id : null;
};

/** The guide's section for each page of the app: by the overlay page open (Saved, Progressions, Mix, an instrument's
 *  page), else by the page behind it. */
const BY_PAGE: Record<string, string> = { repertoire: 'saved', library: 'library', mix: 'mix', rig: 'instruments' };
const BY_VIEW: Record<string, string> = {
  chords: 'chords',
  scales: 'scales',
  arpeggios: 'arpeggios',
  reading: 'notation',
  exercises: 'exercises',
  progressions: 'rehearsal',
  write: 'workshop',
  improvise: 'workshop',
  notebook: 'notebook',
  songmap: 'song-map',
  rhythm: 'drums',
  jam: 'jam'
};
/** Where Help opens: the section about the page the player was on (Quick start when there is none). */
export const helpFor = (view: string, page: string, G: Guide = GUIDE): string => {
  const id = BY_PAGE[page] || BY_VIEW[view] || 'quick-start';
  return G.sections.some(s => s.id === id) ? id : G.sections[0] ? G.sections[0].id : '';
};

export interface HelpHit {
  id: string;
  title: string;
  /** the words around the first match */
  snip: string;
  /** how many times the words come up */
  n: number;
}
/** The sections that hold every word asked for, the ones that say them most first (a match in the title counts for ten). */
export function searchGuide(q: string, G: Guide = GUIDE): HelpHit[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits: HelpHit[] = [];
  for (const s of G.sections) {
    if (!words.every(w => s.text.includes(w))) continue;
    const title = s.title.toLowerCase(),
      n = words.reduce((a, w) => a + (s.text.split(w).length - 1) + (title.includes(w) ? 10 : 0), 0),
      at = Math.min(...words.map(w => s.text.indexOf(w, title.length))),
      from = Math.max(0, (at < 0 ? 0 : at) - 50),
      plain = plainText(s.html.replace(/ id="help-[^"]+"/g, '')),
      // the same place in the text as written (the lower-case copy starts with the heading)
      off = Math.max(0, from - title.length - 1),
      snip = (off > 0 ? '…' : '') + plain.slice(off, off + 150).trim() + (off + 150 < plain.length ? '…' : '');
    hits.push({ id: s.id, title: s.title, snip, n });
  }
  return hits.sort((a, b) => b.n - a.n);
}
