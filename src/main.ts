// Studio entry point: the page (app.ts) starts itself when loaded.
// The two typefaces are served with the site (Latin letters only), so the page asks no other site for anything.
import '@fontsource/instrument-sans/latin-400.css';
import '@fontsource/instrument-sans/latin-500.css';
import '@fontsource/instrument-sans/latin-600.css';
import '@fontsource/instrument-sans/latin-700.css';
import '@fontsource/sofia-sans-condensed/latin-700.css';
import '@fontsource/sofia-sans-condensed/latin-800.css';
// expose.ts puts the modules on window.ST for looking around from the browser console; not in the built site.
import './expose';
import './app';
