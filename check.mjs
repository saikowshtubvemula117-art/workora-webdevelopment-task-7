// check.mjs: checks your code the way a reviewer would.
//
// Run it in this folder:
//
//     node check.mjs
//
// Each line says PASS or FAIL, and a FAIL line says what came back instead. It reads your files fresh
// every time, so just run it again after a change. The checks read your HTML and CSS as text and call your
// JavaScript functions with values of their own, so they run without a browser. You do not need to change
// this file.

import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inspect, isDeepStrictEqual } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const SECONDS = 5;                                // the most time one check may take
const HERE = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- what the checks use
const CHECKS = [];

function check(name, fn) {
  CHECKS.push({ name, fn });
}

class Failed extends Error {}

function fail(message) {
  throw new Failed(message);
}

function show(value) {
  const text = inspect(value, { depth: 5, breakLength: Infinity, maxArrayLength: 40, maxStringLength: 200 });
  return text.length > 400 ? `${text.slice(0, 400)} (and more)` : text;
}

// expect(actual, wanted): the same value, compared all the way down (arrays and objects too).
function expect(actual, wanted, what = '') {
  if (!isDeepStrictEqual(actual, wanted)) {
    fail(`${what ? `${what}: ` : ''}got ${show(actual)}, expected ${show(wanted)}`);
  }
}

// ok(test, message): fail with the message when the test is false.
function ok(test, message) {
  if (!test) fail(message);
}

// near(actual, wanted): numbers equal to within a small tolerance (for sums of decimals).
function near(actual, wanted, what = '', tolerance = 1e-6) {
  if (typeof actual !== 'number' || !(Math.abs(actual - wanted) <= tolerance)) {
    fail(`${what ? `${what}: ` : ''}got ${show(actual)}, expected ${wanted}`);
  }
}

// throws(fn, what): the call must throw an Error; gives back its message.
function throws(fn, what) {
  try {
    fn();
  } catch (err) {
    if (err instanceof Failed || isTodo(err)) throw err;
    return String(err && err.message);
  }
  return fail(`${what}: expected an error, but it gave an answer instead`);
}

// randomFrom(0.5, 0.1): a stand-in for Math.random that gives these numbers in turn, then again.
function randomFrom(...values) {
  let i = 0;
  const random = () => {
    random.calls += 1;
    const v = values[i % values.length];
    i += 1;
    return v;
  };
  random.calls = 0;
  return random;
}

// fakeStorage(): a stand-in for localStorage. Like the real one, it keeps every value as text.
function fakeStorage(start = {}) {
  const data = new Map(Object.entries(start).map(([k, v]) => [k, String(v)]));
  return {
    data,
    get length() { return data.size; },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => (data.has(String(k)) ? data.get(String(k)) : null),
    setItem: (k, v) => { data.set(String(k), String(v)); },
    removeItem: (k) => { data.delete(String(k)); },
    clear: () => { data.clear(); },
  };
}

// load('./tasks.js'): your module, loaded fresh, or a message that says why it would not load.
async function load(file) {
  try {
    return await import(`${pathToFileURL(path.join(HERE, file)).href}?fresh=${Date.now()}`);
  } catch (err) {
    parentPort.postMessage({ type: 'fatal', text: `${file} could not be loaded, so no check ran.\n${describe(err)}` });
    setInterval(() => {}, 60000);              // wait here until the supervisor stops this thread
    return new Promise(() => {});
  }
}

function isTodo(err) {
  return err instanceof Error && /^TODO \d+/.test(err.message);
}

// Where an error happened in your files: "tasks.js line 42".
function whereIn(err) {
  for (const line of String(err && err.stack).split('\n')) {
    const m = line.match(/file:\/\/\/?(.+?):(\d+):\d+\)?$/);
    if (!m) continue;
    const name = path.basename(decodeURIComponent(m[1]).replace(/\?fresh=\d+$/, ''));
    if (name !== 'check.mjs') return `${name} line ${m[2]}`;
  }
  return '';
}

function describe(err) {
  if (err instanceof Failed) return err.message;
  if (isTodo(err)) return `not written yet: ${err.message}`;
  if (!(err instanceof Error)) return `your code threw ${show(err)}, not an Error`;
  const where = whereIn(err);
  let text = `${err.name}: ${err.message}${where ? ` (${where})` : ''}`;
  if (err.name === 'ReferenceError' && /\b(document|window|localStorage|requestAnimationFrame)\b/.test(err.message)) {
    text += '\nThe checks run without a page: keep code that uses the page in main.js';
  } else if (err.name === 'SyntaxError' && !where) {
    const at = String(err.stack).split('\n')[0];
    if (at.includes('file:')) text += `\nat ${at.replace(/^file:\/\/\/?/, '')}`;
  }
  return text;
}

// ---------------------------------------------------------------- reading your HTML and CSS files
// The checks read your files as text, the way a reviewer reads the source. They never open a browser, so
// what a page looks like is for you to test by hand (the test plan in the guide).

// fileText('index.html'): the text of a file in this folder, or a FAIL that says it is missing.
function fileText(file) {
  const full = path.join(HERE, file);
  if (!existsSync(full)) fail(`${file} is missing: it should be in this folder, next to check.mjs`);
  return readFileSync(full, 'utf8');
}

// fileExists('images/one.webp'), and fileSize('images/one.webp') in bytes.
function fileExists(file) {
  return existsSync(path.join(HERE, file));
}

function fileSize(file) {
  return statSync(path.join(HERE, file)).size;
}

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source',
  'track', 'wbr']);
const RAW_TAGS = new Set(['script', 'style', 'textarea', 'title']);
const TAG_RE = /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<[/]([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*([/]?)>/g;
const ATTR_RE = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '(c)', middot: '-' };

function decode(textIn) {
  return textIn.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, name) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return Number.isFinite(code) ? String.fromCodePoint(code) : all;
    }
    return ENTITIES[name.toLowerCase()] ?? all;
  });
}

// page('index.html'): the page as a tree. Each element is { tag, attrs, children, parent, line, file }, and
// the text between tags is kept as { text } children. find(), first() and text() below work on it.
// parseHtml(text, name) does the same for HTML that is not in a file, such as what a component draws.
function page(file) {
  return parseHtml(fileText(file), file);
}

function parseHtml(source, file) {
  const starts = [0];
  for (let i = source.indexOf('\n'); i !== -1; i = source.indexOf('\n', i + 1)) starts.push(i + 1);
  const lineOf = (index) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= index) lo = mid; else hi = mid - 1;
    }
    return lo + 1;
  };
  const root = { tag: '#document', attrs: {}, children: [], parent: null, line: 1, file };
  let node = root;
  let last = 0;
  const re = new RegExp(TAG_RE.source, 'g');
  for (let m = re.exec(source); m; m = re.exec(source)) {
    if (m.index > last) node.children.push({ text: decode(source.slice(last, m.index)) });
    last = re.lastIndex;
    if (m[1]) {
      const name = m[1].toLowerCase();
      for (let n = node; n && n !== root; n = n.parent) {
        if (n.tag === name) {
          node = n.parent;
          break;
        }
      }
    } else if (m[2]) {
      const name = m[2].toLowerCase();
      const attrs = {};
      for (const a of m[3].matchAll(ATTR_RE)) attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? '');
      const el = { tag: name, attrs, children: [], parent: node, line: lineOf(m.index), file };
      node.children.push(el);
      if (RAW_TAGS.has(name)) {
        const close = source.toLowerCase().indexOf(`</${name}`, last);
        const end = close === -1 ? source.length : close;
        el.children.push({ text: name === 'title' || name === 'textarea' ? decode(source.slice(last, end)) : source.slice(last, end) });
        last = close === -1 ? source.length : source.indexOf('>', close) + 1;
        re.lastIndex = last;
      } else if (!VOID_TAGS.has(name) && !m[4]) {
        node = el;
      }
    }
  }
  if (last < source.length) node.children.push({ text: decode(source.slice(last)) });
  return root;
}

function parseSelector(selector) {
  const steps = [];
  let comb = ' ';
  for (const token of selector.trim().replace(/\s*>\s*/g, ' > ').split(/\s+/)) {
    if (token === '>') {
      comb = '>';
      continue;
    }
    const m = /^([a-zA-Z][\w-]*|\*)?((?:#[\w-]+|\.[\w-]+|\[[^\]]+\])*)$/.exec(token);
    if (!m) throw new Error(`check.mjs cannot read the selector "${selector}"`);
    const simple = { tag: m[1] && m[1] !== '*' ? m[1].toLowerCase() : null, id: null, classes: [], attrs: [] };
    for (const part of m[2].match(/#[\w-]+|\.[\w-]+|\[[^\]]+\]/g) || []) {
      if (part[0] === '#') simple.id = part.slice(1);
      else if (part[0] === '.') simple.classes.push(part.slice(1));
      else {
        const a = /^\[\s*([\w:-]+)\s*(?:([~^$*|]?=)\s*["']?([^"'\]]*)["']?\s*)?\]$/.exec(part);
        simple.attrs.push({ name: a[1].toLowerCase(), op: a[2] || null, value: a[3] ?? null });
      }
    }
    steps.push({ simple, comb });
    comb = ' ';
  }
  return steps;
}

function matchesSimple(el, s) {
  if (!el.tag || el.tag === '#document') return false;
  if (s.tag && el.tag !== s.tag) return false;
  if (s.id && el.attrs.id !== s.id) return false;
  const classes = (el.attrs.class || '').split(/\s+/);
  if (s.classes.some((c) => !classes.includes(c))) return false;
  return s.attrs.every(({ name, op, value }) => {
    if (!(name in el.attrs)) return false;
    const v = el.attrs[name];
    if (op === '=') return v === value;
    if (op === '^=') return v.startsWith(value);
    if (op === '$=') return v.endsWith(value);
    if (op === '*=') return v.includes(value);
    if (op === '~=') return v.split(/\s+/).includes(value);
    return true;
  });
}

function matchesAt(el, steps, i) {
  if (!matchesSimple(el, steps[i].simple)) return false;
  if (i === 0) return true;
  if (steps[i].comb === '>') return Boolean(el.parent) && matchesAt(el.parent, steps, i - 1);
  for (let p = el.parent; p; p = p.parent) if (matchesAt(p, steps, i - 1)) return true;
  return false;
}

function allElements(root) {
  const out = [];
  const walk = (n) => {
    for (const c of n.children || []) {
      if (c.tag) {
        out.push(c);
        walk(c);
      }
    }
  };
  walk(root);
  return out;
}

// find(root, 'section > h2'): every element inside root that matches, in page order. A selector is tags,
// #ids, .classes and [attributes] (also [attr="value"], ^= $= *= ~=), joined by spaces or >.
function find(root, selector) {
  const steps = parseSelector(selector);
  return allElements(root).filter((el) => matchesAt(el, steps, steps.length - 1));
}

// first(root, 'h1'): the first match, or null.
function first(root, selector) {
  return find(root, selector)[0] ?? null;
}

function rawText(n) {
  if (n.text !== undefined) return n.text;
  if (n.tag === 'script' || n.tag === 'style' || n.tag === 'template') return '';
  if (n.tag === 'br') return ' ';
  if (n.tag === 'img') return ` ${n.attrs.alt ?? ''} `;
  return n.children.map(rawText).join('');
}

// text(el): the words inside an element (with the alt text of images), runs of spaces made one.
function text(el) {
  return el ? rawText(el).replace(/\s+/g, ' ').trim() : '';
}

// at(el): "index.html line 12", for messages.
function at(el) {
  return `${el.file} line ${el.line}`;
}

// tagOf(el): a short picture of an element for messages, such as <img src="photo.webp">.
function tagOf(el) {
  const keys = ['id', 'class', 'href', 'src', 'name', 'type', 'for'].filter((k) => k in el.attrs);
  return `<${el.tag}${keys.map((k) => ` ${k}="${el.attrs[k]}"`).join('')}>`;
}

// css('style.css'): the rules of a style sheet, in order: { selectors, decls, media, line, file }. A rule
// inside @media keeps its condition in media (null outside); @keyframes and @font-face are left out.
// decls maps each property (lower case) to its last value, as written.
function css(file) {
  const source = fileText(file).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const rules = [];
  let i = 0;
  const lineAt = (pos) => source.slice(0, pos).split('\n').length;
  const skipBlock = () => {
    let depth = 1;
    while (i < source.length && depth > 0) {
      if (source[i] === '{') depth += 1;
      else if (source[i] === '}') depth -= 1;
      i += 1;
    }
  };
  const readBlock = (media) => {
    while (i < source.length) {
      const open = source.indexOf('{', i);
      const close = source.indexOf('}', i);
      const semi = source.indexOf(';', i);
      if (close !== -1 && (open === -1 || close < open)) {
        i = close + 1;
        return;
      }
      if (open === -1) {
        i = source.length;
        return;
      }
      if (semi !== -1 && semi < open && source.slice(i, semi).trim().startsWith('@')) {
        i = semi + 1;
        continue;
      }
      const prelude = source.slice(i, open).trim();
      const line = lineAt(open);
      i = open + 1;
      if (/^@media/i.test(prelude)) {
        const inner = prelude.replace(/^@media\s*/i, '');
        readBlock(media ? `${media} and ${inner}` : inner);
        continue;
      }
      if (/^@(supports|layer|container)/i.test(prelude)) {
        readBlock(media);
        continue;
      }
      if (prelude.startsWith('@')) {
        skipBlock();
        continue;
      }
      const end = source.indexOf('}', i);
      const body = source.slice(i, end === -1 ? source.length : end);
      i = end === -1 ? source.length : end + 1;
      const decls = {};
      for (const part of body.split(';')) {
        const c = part.indexOf(':');
        if (c > 0) decls[part.slice(0, c).trim().toLowerCase()] = part.slice(c + 1).trim().replace(/\s+/g, ' ');
      }
      const selectors = prelude.split(',').map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean);
      rules.push({ selectors, decls, media, line, file });
    }
  };
  readBlock(null);
  return rules;
}

// rulesFor(rules, '.card'): the rules whose selector list has exactly this selector.
function rulesFor(rules, selector) {
  const wanted = selector.trim().replace(/\s+/g, ' ');
  return rules.filter((r) => r.selectors.includes(wanted));
}

// prop(rules, '.card', 'display'): the last value given to a property for a selector, outside media
// queries; prop(rules, '.card', 'display', 'min-width') looks only inside media queries whose condition
// includes that text. null when it is never set.
function prop(rules, selector, property, mediaText = null) {
  let value = null;
  for (const r of rulesFor(rules, selector)) {
    const inMedia = mediaText === null ? r.media === null : r.media !== null && r.media.includes(mediaText);
    if (inMedia && property in r.decls) value = r.decls[property];
  }
  return value;
}

// ---------------------------------------------------------------- the supervisor (the first thread)
// The checks run in a second thread, so a loop that never ends can be stopped after SECONDS and the
// checks after it still run.
function runFrom(from) {
  return new Promise((resolve) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { from }, stdout: true, stderr: true });
    let total = 0;
    let passed = 0;
    let current = null;
    let logs = [];
    let timer = null;
    let settled = false;
    const finish = (stoppedAt) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      resolve({ total, passed, stoppedAt });
    };
    const report = (good, name, detail) => {
      console.log(`  ${good ? 'PASS' : 'FAIL'}  ${name}`);
      if (detail) for (const line of detail.split('\n')) console.log(`        ${line}`);
      for (const line of logs.slice(0, 5)) console.log(`        console.log in your code: ${line}`);
      if (logs.length > 5) console.log(`        (and ${logs.length - 5} more console.log lines)`);
      logs = [];
    };
    worker.stdout.on('data', (d) => process.stdout.write(d));
    worker.stderr.on('data', (d) => process.stdout.write(d));
    worker.on('message', (m) => {
      if (m.type === 'total') total = m.n;
      if (m.type === 'done') finish(null);         // every check ran: stop the thread, even if a tool it used is open
      if (m.type === 'log') logs.push(m.text);
      if (m.type === 'fatal') {
        console.log(m.text);
        finish(null);
      }
      if (m.type === 'start') {
        current = m;
        clearTimeout(timer);
        timer = setTimeout(() => {
          report(false, m.name, `still running after ${SECONDS} seconds: look for a loop that never ends`);
          finish(m.i);
        }, SECONDS * 1000);
      }
      if (m.type === 'result') {
        clearTimeout(timer);
        current = null;
        if (m.ok) passed += 1;
        report(m.ok, m.name, m.detail);
      }
    });
    worker.on('error', (err) => {
      if (settled) return;
      if (current) {
        report(false, current.name, describe(err));
        finish(current.i);
      } else {
        console.log(describe(err));
        finish(null);
      }
    });
    worker.on('exit', () => {
      if (current && !settled) {
        report(false, current.name, 'it waited for something that never happened (a Promise that never settles?)');
        finish(current.i);
      } else {
        finish(null);
      }
    });
  });
}

if (isMainThread) {
  console.log('Checking your code\n');
  let from = 0;
  let total = 0;
  let passed = 0;
  for (;;) {
    const r = await runFrom(from);
    total = Math.max(total, r.total);
    passed += r.passed;
    if (r.stoppedAt === null) break;
    from = r.stoppedAt + 1;
  }
  if (total > 0) console.log(`\n${passed} of ${total} checks passed.`);
  process.exit(total > 0 && passed === total ? 0 : 1);
}

// ---------------------------------------------------------------- the checks (the second thread)
for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
  console[level] = (...args) => parentPort.postMessage({
    type: 'log', text: args.map((a) => (typeof a === 'string' ? a : show(a))).join(' ').slice(0, 300),
  });
}

// Day Board in React: the project files, tasks.js and storage.js (given), and the components in src/.
// Node cannot read JSX on its own, so the checks ask Vite (from npm install) to turn each component into
// plain JavaScript, as npm run dev does for the browser. Then they test each component in two ways:
//   draw(): React draws it to HTML, as a server would, and the checks read that HTML;
//   call(): the component is called as a plain function, with a stand-in for React's hooks, and the checks
//     look at what it returns and press its buttons by calling their onClick and onSubmit functions.
// Neither opens a browser: the test plan in the guide is for that.

const COMPONENTS = ['App', 'Header', 'TaskForm', 'FilterBar', 'TaskList', 'TaskItem', 'Summary'];
const fileOf = (name) => (name === 'App' ? 'src/App.jsx' : `src/components/${name}.jsx`);

// A component's file without its comments, so a TODO comment that names a call does not count as one.
const code = (name) => fileText(fileOf(name)).replace(/[/][*][\s\S]*?[*][/]/g, '').replace(/^\s*[/][/].*$/gm, '');

// ---------------------------------------------------------------- Vite and React, from node_modules
let tools = null;
function vite() {
  tools ??= (async () => {
    if (!fileExists('node_modules/vite/package.json') || !fileExists('node_modules/react/package.json')) {
      throw new Failed('the packages are not installed: run npm install in this folder, then node check.mjs again');
    }
    const os = await import('node:os');
    const { createServer } = await import('vite');
    const react = (await import('@vitejs/plugin-react')).default;
    const server = await createServer({
      root: HERE, configFile: false, plugins: [react()], logLevel: 'silent', appType: 'custom',
      cacheDir: path.join(os.tmpdir(), 'day-board-react-check'),
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      optimizeDeps: { noDiscovery: true, include: [] },
    });
    const reactModule = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    return { server, React: reactModule.default ?? reactModule, renderToStaticMarkup };
  })();
  return tools;
}

// Where in your files an error happened: " (src/components/TaskItem.jsx line 12)".
function placeIn(err) {
  const m = String(err && err.stack).replace(/\\/g, '/').match(/(src\/[\w/.-]+\.jsx?):(\d+):\d+/);
  return m ? ` (${m[1]} line ${m[2]})` : '';
}

function yourError(name, err) {
  if (err instanceof Failed) throw err;
  return fail(`${name} threw ${err && err.name}: ${err && err.message}${placeIn(err)}`);
}

// The component a file exports, as Vite turns it into JavaScript.
async function component(name) {
  const { server } = await vite();
  const file = fileOf(name);
  if (!fileExists(file)) fail(`${file} is missing: keep the file names of the starter`);
  let mod;
  try {
    mod = await server.ssrLoadModule(`/${file}`);
  } catch (err) {
    const where = err && err.loc ? ` (line ${err.loc.line})` : placeIn(err);
    const message = String(err && err.message).split(HERE.replace(/\\/g, '/')).join('').split(HERE).join('');
    fail(`${file} could not be read${where}: ${message.split('\n').slice(0, 4).join('\n')}`);
  }
  ok(typeof mod.default === 'function', `${file} has no "export default function ${name}"`);
  return mod.default;
}

// draw('TaskItem', props): the HTML React makes for the component, read into a tree for find() and first().
async function draw(name, props = {}) {
  const { server, React, renderToStaticMarkup } = await vite();
  const Component = await component(name);
  try {
    return parseHtml(renderToStaticMarkup(React.createElement(Component, props)), `what ${name} draws`);
  } catch (err) {
    if (err && !(err instanceof Failed)) server.ssrFixStacktrace(err);
    return yourError(name, err);
  }
}

// call('TaskForm', props, ['typed words', '']): call the component as a function. useState works only while
// React draws, so a stand-in takes React's place for this one call: useState gives the starting value (or
// the next value of states, to play the part of a user who has typed) and a set function that records what
// it is given; useEffect records the effect and its dependency list without running it. Gives back the
// elements the component returns, as a flat list of { type, props, key }, with the states and the effects.
async function call(name, props, states = []) {
  const { React } = await vite();
  const Component = await component(name);
  const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  ok(internals && 'H' in internals, 'this React version cannot be checked: keep the React 19 of package.json');
  const record = { states: [], effects: [] };
  const fake = {
    useState(start) {
      const i = record.states.length;
      const slot = { lazy: typeof start === 'function', sets: [] };
      if (i < states.length) slot.value = states[i];
      else slot.value = slot.lazy ? start() : start;
      slot.set = (next) => slot.sets.push(next);
      record.states.push(slot);
      return [slot.value, slot.set];
    },
    useEffect(effect, deps) { record.effects.push({ effect, deps }); },
    useLayoutEffect(effect, deps) { record.effects.push({ effect, deps }); },
    useRef: (value) => ({ current: value }),
    useMemo: (make) => make(),
    useCallback: (fn) => fn,
    useId: () => 'r1',
    useContext: (context) => context._currentValue,
    useReducer: (reducer, arg, init) => [init ? init(arg) : arg, () => {}],
  };
  const before = internals.H;
  internals.H = fake;
  let tree;
  try {
    tree = Component(props);
  } catch (err) {
    yourError(name, err);
  } finally {
    internals.H = before;
  }
  const elements = [];
  const walk = (node) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object' && 'type' in node && 'props' in node) {
      elements.push(node);
      walk(node.props.children);
    }
  };
  walk(tree);
  return { elements, ...record };
}

// Elements in a call() list made by one component (the function TaskItem, say).
const elementsOf = (list, type) => list.filter((el) => el.type === type);

// A function that remembers how it was called: spy.calls is a list of argument lists.
function spy() {
  const fn = (...args) => {
    fn.calls.push(args);
  };
  fn.calls = [];
  return fn;
}

// The value a set function ends with, from the start: set(next) or set((current) => next).
function after(slot, start) {
  return slot.sets.reduce((value, next) => (typeof next === 'function' ? next(value) : next), start);
}

const SAMPLE = [
  { id: 1, text: 'Split the board into components', done: true },
  { id: 2, text: 'Read the useEffect page', done: false },
  { id: 4, text: 'Deploy the build', done: false },
];
const savedSample = () => fakeStorage({ 'day-board.tasks': JSON.stringify(SAMPLE) });

// App called with saved tasks: its elements, states and effects, and the two state slots it should have.
async function app(storage = savedSample()) {
  const result = await call('App', { storage });
  const tasksSlot = result.states.find((s) => isDeepStrictEqual(s.value, SAMPLE));
  const filterSlot = result.states.find((s) => s.value === 'all');
  return { ...result, storage, tasksSlot, filterSlot };
}

// ---------------------------------------------------------------- the project (given)
check('package.json lists React and Vite, with the dev, build and preview scripts', () => {
  const pkg = JSON.parse(fileText('package.json'));
  const all = { ...pkg.dependencies, ...pkg.devDependencies };
  for (const name of ['react', 'react-dom', 'vite', '@vitejs/plugin-react']) {
    ok(all[name], `package.json does not list ${name}: put back the starter's package.json`);
  }
  for (const [script, command] of [['dev', 'vite'], ['build', 'vite build'], ['preview', 'vite preview']]) {
    ok(pkg.scripts && pkg.scripts[script] === command, `package.json needs the script "${script}": "${command}"`);
  }
});

check('the packages are installed (npm install), and Vite can read the components', async () => {
  await vite();
});

check('tasks.js and storage.js are the finished ones from Day Board', async () => {
  const t = await load('./src/tasks.js');
  const s = await load('./src/storage.js');
  expect(t.addTask([], '  Buy   milk ')[0], { id: 1, text: 'Buy milk', done: false }, 'addTask([], "  Buy   milk ")');
  expect(t.filterTasks(SAMPLE, 'active').map((x) => x.id), [2, 4], 'filterTasks(sample, "active") ids');
  expect(t.leftText(SAMPLE), '2 tasks left', 'leftText(sample)');
  const storage = fakeStorage();
  ok(s.saveTasks(storage, SAMPLE) === true, 'saveTasks() did not give true');
  expect(s.loadTasks(storage), SAMPLE, 'loadTasks() after saveTasks()');
});

check('there are seven components, each a function exported as the default', async () => {
  for (const name of COMPONENTS) {
    const Component = await component(name);
    ok(/^[A-Z]/.test(Component.name || name), `${fileOf(name)}: a component's name starts with a capital letter`);
  }
});

check('vite.config.js uses the React plugin, and base "./" so the build also works in a folder', () => {
  const config = fileText('vite.config.js');
  ok(/plugins\s*:\s*\[\s*react\(\s*\)/.test(config), 'vite.config.js needs plugins: [react()]');
  ok(/base\s*:\s*['"]\.\/['"]/.test(config), "vite.config.js needs base: './'");
});

check('Header and Summary (given) draw the heading, the tasks left and Clear done', async () => {
  const head = await draw('Header');
  expect(text(first(head, 'h1')), 'Day Board', 'the h1 of Header');
  const foot = await draw('Summary', { tasks: SAMPLE, onClearDone: () => {} });
  expect(text(first(foot, 'p')), '2 tasks left', 'the line in Summary');
  ok(first(foot, 'button'), 'Summary shows no Clear done button when a task is done');
  const none = await draw('Summary', { tasks: SAMPLE.map((x) => ({ ...x, done: false })), onClearDone: () => {} });
  ok(!first(none, 'button'), 'Summary shows Clear done when no task is done');
});

// ---------------------------------------------------------------- App (TODOs 1 to 3)
check('App keeps the tasks (from storage) and the filter ("all") in state (TODO 1)', async () => {
  const { states, tasksSlot, filterSlot } = await app();
  ok(states.length >= 2, `App calls useState ${states.length} time(s): it needs two, for the tasks and the filter`);
  ok(tasksSlot, `no useState in App starts with the saved tasks: they start as ${show(states.map((s) => s.value))}`);
  ok(filterSlot, 'no useState in App starts with "all", for the filter');
});

check('App reads the storage once: useState(() => loadTasks(storage)), with a function (TODO 1)', async () => {
  const { tasksSlot } = await app();
  ok(tasksSlot, 'no useState in App starts with the saved tasks yet');
  ok(tasksSlot.lazy, 'give useState a function, () => loadTasks(storage): React calls it only for the first draw');
});

check('App saves the tasks in a useEffect that depends on storage and tasks (TODO 2)', async () => {
  const storage = savedSample();
  const { effects, tasksSlot, filterSlot } = await app(storage);
  ok(tasksSlot, 'no useState in App starts with the saved tasks yet (TODO 1)');
  const saving = effects.find((e) => Array.isArray(e.deps) && e.deps.includes(tasksSlot.value));
  ok(saving, effects.length ? 'the useEffect needs [storage, tasks] as its dependency list' : 'App has no useEffect yet');
  ok(saving.deps.includes(storage), 'put storage in the dependency list too: the effect uses it');
  ok(!saving.deps.includes(filterSlot && filterSlot.value), 'leave the filter out: a new filter needs no saving');
  storage.clear();
  saving.effect();
  expect(JSON.parse(storage.getItem('day-board.tasks') ?? 'null'), SAMPLE, 'what the effect saved');
});

check('onAdd adds a task with setTasks((current) => addTask(current, text)) (TODO 3)', async () => {
  const { elements, tasksSlot } = await app();
  ok(tasksSlot, 'no useState in App starts with the saved tasks yet (TODO 1)');
  const form = elementsOf(elements, await component('TaskForm'))[0];
  ok(form && typeof form.props.onAdd === 'function', 'App draws no <TaskForm onAdd={handleAdd} />');
  form.props.onAdd('Buy milk');
  ok(tasksSlot.sets.length === 1, `handleAdd called setTasks ${tasksSlot.sets.length} time(s), not once`);
  ok(typeof tasksSlot.sets[0] === 'function', 'give setTasks a function: (current) => addTask(current, text)');
  expect(after(tasksSlot, SAMPLE).at(-1), { id: 5, text: 'Buy milk', done: false }, 'the task it adds');
});

check('onToggle, onDelete and onClearDone change the tasks the same way (TODO 3)', async () => {
  const { elements, tasksSlot } = await app();
  ok(tasksSlot, 'no useState in App starts with the saved tasks yet (TODO 1)');
  const list = elementsOf(elements, await component('TaskList'))[0];
  const summary = elementsOf(elements, await component('Summary'))[0];
  ok(list && summary, 'App draws no TaskList or no Summary');
  const tries = [
    ['onToggle(2)', () => list.props.onToggle(2), [1, 2, 4], [true, true, false]],
    ['onDelete(4)', () => list.props.onDelete(4), [1, 2], [true, false]],
    ['onClearDone()', () => summary.props.onClearDone(), [2, 4], [false, false]],
  ];
  for (const [what, press, ids, done] of tries) {
    tasksSlot.sets.length = 0;
    press();
    ok(tasksSlot.sets.length === 1 && typeof tasksSlot.sets[0] === 'function',
      `${what} should call setTasks once, with a function of the current tasks`);
    const next = after(tasksSlot, SAMPLE);
    expect([next.map((x) => x.id), next.map((x) => x.done)], [ids, done], `the tasks after ${what} (ids, done)`);
  }
});

check('App gives FilterBar the filter and setFilter, and TaskList the filter (TODO 1)', async () => {
  const { elements, filterSlot } = await app();
  ok(filterSlot, 'no useState in App starts with "all" yet');
  const bar = elementsOf(elements, await component('FilterBar'))[0];
  const list = elementsOf(elements, await component('TaskList'))[0];
  ok(bar && list, 'App draws no FilterBar or no TaskList');
  ok(bar.props.onChange === filterSlot.set, 'FilterBar needs onChange={setFilter}, the set function of the filter');
  ok(bar.props.filter === 'all' && list.props.filter === 'all', 'pass filter={filter} to FilterBar and to TaskList');
});

check('App draws the whole board from the saved tasks', async () => {
  const doc = await draw('App', { storage: savedSample() });
  expect(text(first(doc, 'h1')), 'Day Board', 'the heading');
  expect(find(doc, 'li.task label').map(text), SAMPLE.map((x) => x.text), 'the tasks in the list');
  expect(text(first(doc, 'footer p')), '2 tasks left', 'the line under the list');
});

// ---------------------------------------------------------------- TaskForm (TODO 4)
check('TaskForm draws a box with its label, and an Add button (TODO 4)', async () => {
  const doc = await draw('TaskForm', { onAdd: () => {} });
  ok(first(doc, 'form.new-task'), 'no <form className="new-task">');
  const label = first(doc, 'label[for="task-text"]');
  ok(label && text(label) === 'New task', 'no <label htmlFor="task-text">New task</label>');
  const box = first(doc, 'input#task-text');
  ok(box && box.attrs.type === 'text', 'no <input id="task-text" type="text">');
  expect(box.attrs.maxlength, '120', 'maxLength of the box');
  expect(box.attrs.autocomplete, 'off', 'autoComplete of the box');
  const button = first(doc, 'form button');
  ok(button && button.attrs.type === 'submit' && text(button) === 'Add', 'no <button type="submit">Add</button>');
});

check('The box is controlled: its value is the text state, and typing sets it (TODO 4)', async () => {
  const { elements, states } = await call('TaskForm', { onAdd: () => {} }, ['Read the docs', '']);
  ok(states.length >= 2 && states[0].value === 'Read the docs',
    'TaskForm needs two useState calls, text first and error second, each starting as ""');
  const box = elements.find((el) => el.type === 'input');
  ok(box, 'TaskForm draws no input');
  expect(box.props.value, 'Read the docs', 'value of the box (it should be {text})');
  ok(typeof box.props.onChange === 'function', 'the input needs an onChange');
  box.props.onChange({ target: { value: 'Read the docs on hooks' } });
  expect(states[0].sets, ['Read the docs on hooks'], 'what onChange gave setText');
});

check('Adding good words calls onAdd with the clean words and empties the box (TODO 4)', async () => {
  const onAdd = spy();
  const { elements, states } = await call('TaskForm', { onAdd }, ['  Buy   milk ', 'Write a few words first.']);
  const form = elements.find((el) => el.type === 'form');
  ok(form && typeof form.props.onSubmit === 'function', 'no <form onSubmit={handleSubmit}>');
  const event = { preventDefault: spy() };
  form.props.onSubmit(event);
  ok(event.preventDefault.calls.length === 1, 'call event.preventDefault() first, or the page reloads');
  expect(onAdd.calls, [['Buy milk']], 'the calls to onAdd');
  expect([after(states[0], '?'), after(states[1], '?')], ['', ''], 'text and error after adding');
});

check('Adding only spaces shows the message from cleanText and adds nothing (TODO 4)', async () => {
  const onAdd = spy();
  const { elements, states } = await call('TaskForm', { onAdd }, ['   ', '']);
  const form = elements.find((el) => el.type === 'form');
  ok(form && typeof form.props.onSubmit === 'function', 'no <form onSubmit={handleSubmit}>');
  form.props.onSubmit({ preventDefault: () => {} });
  expect(onAdd.calls, [], 'the calls to onAdd');
  expect(after(states[1], ''), 'Write a few words first.', 'the error after adding only spaces');
});

check('The message is in p#task-status with role="status", and the box points to it (TODO 4)', async () => {
  const doc = await draw('TaskForm', { onAdd: () => {} });
  ok(first(doc, 'p#task-status.status[role="status"]'), 'no <p id="task-status" className="status" role="status">');
  expect(first(doc, 'input#task-text').attrs['aria-describedby'], 'task-status', 'aria-describedby of the box');
  const { elements } = await call('TaskForm', { onAdd: () => {} }, ['', 'Write a few words first.']);
  const box = elements.find((el) => el.type === 'input');
  const message = elements.find((el) => el.type === 'p');
  ok(box.props['aria-invalid'] === true || box.props['aria-invalid'] === 'true',
    'with a message showing, the box needs aria-invalid true: aria-invalid={error !== \'\'}');
  ok(message && [].concat(message.props.children).includes('Write a few words first.'), 'the p does not show {error}');
});

// ---------------------------------------------------------------- FilterBar (TODO 5)
check('FilterBar draws All, Active and Done as buttons in a group (TODO 5)', async () => {
  const doc = await draw('FilterBar', { filter: 'all', onChange: () => {} });
  const group = first(doc, 'div.filters[role="group"]');
  ok(group && group.attrs['aria-label'] === 'Show', 'no <div className="filters" role="group" aria-label="Show">');
  const buttons = find(group, 'button');
  expect(buttons.map(text), ['All', 'Active', 'Done'], 'the buttons');
  ok(buttons.every((b) => b.attrs.type === 'button'), 'give each button type="button"');
});

check('aria-pressed is "true" only on the filter that is on (TODO 5)', async () => {
  for (const [filter, wanted] of [['all', ['true', 'false', 'false']], ['done', ['false', 'false', 'true']]]) {
    const doc = await draw('FilterBar', { filter, onChange: () => {} });
    expect(find(doc, 'button').map((b) => b.attrs['aria-pressed']), wanted, `aria-pressed with filter "${filter}"`);
  }
});

check('A filter button calls onChange with its name, on the click and not while drawing (TODO 5)', async () => {
  const onChange = spy();
  const { elements } = await call('FilterBar', { filter: 'all', onChange });
  expect(onChange.calls, [], 'onChange was called while drawing: write onClick={() => onChange(name)}');
  const buttons = elements.filter((el) => el.type === 'button');
  ok(buttons.length === 3 && buttons.every((b) => typeof b.props.onClick === 'function'),
    'FilterBar needs three buttons, each with an onClick');
  ok(buttons.every((b) => b.key !== null), 'give each button made by map() a key: key={name}');
  for (const b of buttons) b.props.onClick();
  expect(onChange.calls, [['all'], ['active'], ['done']], 'the calls to onChange');
});

// ---------------------------------------------------------------- TaskList (TODO 6)
check('TaskList gives each task the filter lets through a TaskItem, with key={task.id} (TODO 6)', async () => {
  const TaskItem = await component('TaskItem');
  const onToggle = () => {};
  const onDelete = () => {};
  for (const [filter, ids] of [['all', [1, 2, 4]], ['active', [2, 4]], ['done', [1]]]) {
    const { elements } = await call('TaskList', { tasks: SAMPLE, filter, onToggle, onDelete });
    const items = elementsOf(elements, TaskItem);
    expect(items.map((el) => el.props.task && el.props.task.id), ids, `the tasks of the TaskItems, filter "${filter}"`);
    expect(items.map((el) => el.key), ids.map(String), `the keys with filter "${filter}"`);
    ok(items.every((el) => el.props.onToggle === onToggle && el.props.onDelete === onDelete),
      'pass onToggle={onToggle} and onDelete={onDelete} to each TaskItem');
    ok(elements[0] && elements[0].type === 'ul' && elements[0].props.className === 'task-list',
      'put the TaskItems in a <ul className="task-list">');
  }
});

check('TaskList shows the empty message that fits the filter (TODO 6)', async () => {
  const none = await draw('TaskList', { tasks: [], filter: 'all', onToggle: () => {}, onDelete: () => {} });
  expect(text(first(none, 'p.empty')), 'Nothing here yet. Add your first task above.', 'the message on an empty board');
  ok(!first(none, 'ul'), 'with nothing to show, TaskList should draw the message instead of the list');
  const allDone = SAMPLE.map((x) => ({ ...x, done: true }));
  const active = await draw('TaskList', { tasks: allDone, filter: 'active', onToggle: () => {}, onDelete: () => {} });
  expect(text(first(active, 'p.empty')), 'Nothing left to do.', 'the message with Active on and every task done');
});

// ---------------------------------------------------------------- TaskItem (TODO 7)
check('TaskItem draws a checkbox, its label and a Delete button that names the task (TODO 7)', async () => {
  const task = { id: 7, text: 'Deploy on Netlify', done: false };
  const doc = await draw('TaskItem', { task, onToggle: () => {}, onDelete: () => {} });
  const li = first(doc, 'li');
  ok(li, 'TaskItem draws no <li>');
  const box = first(li, 'input[type="checkbox"]');
  ok(box && box.attrs.id === 'task-7', 'no <input type="checkbox" id="task-7"> for the task with id 7');
  const label = first(li, 'label');
  ok(label && label.attrs.for === 'task-7' && text(label) === task.text,
    'no <label htmlFor="task-7"> holding the task\'s text');
  const del = first(li, 'button.delete');
  ok(del && del.attrs.type === 'button' && text(del) === 'Delete',
    'no <button type="button" className="delete">Delete</button>');
  expect(del.attrs['aria-label'], 'Delete: Deploy on Netlify', 'aria-label of Delete');
});

check('A task that is done has the class "task done" and a ticked box (TODO 7)', async () => {
  for (const done of [true, false]) {
    const props = { task: { id: 3, text: 'Tick me', done }, onToggle: () => {}, onDelete: () => {} };
    const li = first(await draw('TaskItem', props), 'li');
    ok(li, 'TaskItem draws no <li>');
    expect(li.attrs.class, done ? 'task done' : 'task', `className of the li when done is ${done}`);
    const box = first(li, 'input');
    ok(box, 'TaskItem draws no checkbox');
    expect('checked' in box.attrs, done, `the box is ticked when done is ${done}`);
  }
});

check('The checkbox calls onToggle(id) and Delete calls onDelete(id) (TODO 7)', async () => {
  const onToggle = spy();
  const onDelete = spy();
  const { elements } = await call('TaskItem', { task: { id: 9, text: 'Press me', done: false }, onToggle, onDelete });
  expect([onToggle.calls, onDelete.calls], [[], []], 'calls while drawing (write onChange={() => onToggle(task.id)})');
  const box = elements.find((el) => el.type === 'input');
  const del = elements.find((el) => el.type === 'button');
  ok(box && del, 'TaskItem draws no checkbox or no Delete button');
  ok(typeof box.props.onChange === 'function', 'the checkbox needs an onChange');
  ok(typeof del.props.onClick === 'function', 'the Delete button needs an onClick');
  box.props.onChange({ target: { checked: true } });
  del.props.onClick({});
  expect([onToggle.calls, onDelete.calls], [[[9]], [[9]]], 'the calls to onToggle and onDelete');
});

check('A task\'s words are shown as text, never run as HTML (TODO 7)', async () => {
  const words = '<img src=x onerror=alert(1)>';
  const props = { task: { id: 1, text: words, done: false }, onToggle: () => {}, onDelete: () => {} };
  const doc = await draw('TaskItem', props);
  ok(!first(doc, 'img'), 'the words became an <img> element');
  expect(text(first(doc, 'label')), words, 'the label');
  for (const name of COMPONENTS) {
    ok(!code(name).includes('dangerouslySetInnerHTML'), `${fileOf(name)} uses dangerouslySetInnerHTML: put text in with {}`);
  }
});

parentPort.postMessage({ type: 'total', n: CHECKS.length });
for (let i = workerData.from; i < CHECKS.length; i += 1) {
  const { name, fn } = CHECKS[i];
  parentPort.postMessage({ type: 'start', i, name });
  let detail = null;
  try {
    await fn();
  } catch (err) {
    detail = describe(err);
  }
  parentPort.postMessage({ type: 'result', i, name, ok: detail === null, detail });
}
parentPort.postMessage({ type: 'done' });
