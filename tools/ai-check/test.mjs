// Offline test for tools/ai-check/Code.gs: runs it in Node with fake Apps Script services
// (sheets, Drive, Docs, triggers), a fake website, a fake Gemini and a fake Notion.
// No keys, no network.
//   node tools/ai-check/test.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const code = readFileSync(new URL('./Code.gs', import.meta.url), 'utf8');
const NOW = Date.parse('2026-12-09T10:00:00Z');

const HEAD = ['Business', 'Website', 'City / area', 'Type of business', 'Checked by', 'Status', 'Notion draft', 'Checked on', 'Summary', 'Purpose', 'Score', 'Details', 'Client report'];
const TRACKER_HEAD = ['ID', 'Business', 'Industry', 'Contact person', 'Phone', 'Email', 'Service', 'Stage', 'Next step', 'Responsible', 'Start date', 'Launch date', 'Client website', 'Systems and tools', 'Runs on', 'Renewal of', 'Next renewal', 'Project price (€)', 'Support package', 'Monthly fee (€)', 'Last monthly check', 'Notes', 'Last updated'];

// A fake proposal template: one item per paragraph or table row, as in the real doc.
const TEMPLATE_EN = [
  ['p', 'IVELRO Proposal Template'],
  ['p', 'Copy this doc for each new client and replace everything in [square brackets]. Prices come from the IVELRO price list.'],
  ['p', 'Proposal for [Client name]'],
  ['row', 'Client | [Business name, contact person]'],
  ['row', 'Date | [DD/MM/YYYY]'],
  ['row', 'Prepared by | [Your name], IVELRO'],
  ['row', 'Valid until | [Date, 30 days from today]'],
  ['p', 'We start once you accept and the first payment arrives. Total time: about [X] weeks.'],
  ['row', '1. Discovery | We map your workflows | [Date]'],
  ['row', '2. Plan | We show you how | [Date]'],
  ['row', '3. Build | We build it | [Date]'],
  ['row', '4. Go live | It goes live | [Date]'],
  ['p', 'To keep to these dates, we\'ll need from you: [e.g. access] by [date].'],
  ['row', '[Service from the price list, e.g. Automation package (up to 3 connected workflows)] | €[400]'],
  ['row', '[Extra, e.g. AI integration] | €[350]'],
  ['row', 'First-client discount ([20]%) | −€[150]'],
  ['row', 'Total | €[600]'],
  ['row', 'Optional: [Automation support] | €[25] / month'],
  ['p', 'This proposal is valid until [date]. Questions? Contact [your name] at [email] or [phone].']
];

function makeWorld({ geminiFails = 0, siteDown = false, badJson = false, emptyAnalysis = 0, busy = 0, checks, leads = [], tick = 0, searchQuota = false, dailyLimit = false, props = {}, notionBlocks = {}, foundSite = 'Found it: https://www.booking.com/hotel/x.html and https://demo-found.example/en/.' } = {}) {
  let clock = NOW;
  const calls = { gemini: [], notion: [], fetched: [], toasts: [], triggers: [], created: [], deletedTriggers: [], folders: [], files: [] };

  // ---- sheets ----
  function makeSheet(name, values) {
    const sh = {
      values, name,
      getName: () => name,
      setName: n => { sh.name = n; return sh; },
      getRange: (r, c, nr = 1, nc = 1) => range(sh, r, c, nr, nc),
      getLastRow: () => { let n = values.length; while (n > 0 && values[n - 1].every(x => x === '' || x === undefined)) n--; return n; },
      getLastColumn: () => Math.max(0, ...values.map(r => r.length)),
      appendRow: row => { values.splice(sh.getLastRow(), 0, row.slice()); },
      getActiveRange: () => range(sh, sh.activeRow || 2, 1),
      setFrozenRows() {}, setColumnWidth() {},
      clear: () => { values.length = 0; }
    };
    return sh;
  }
  function range(sh, r, c, nr, nc) {
    const v = sh.values;
    return {
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => ((v[r - 1 + i] || [])[c - 1 + j] ?? ''))),
      setValue: x => { (v[r - 1] ||= [])[c - 1] = x; },
      setValues: x => { x.forEach((row, i) => row.forEach((y, j) => { (v[r - 1 + i] ||= [])[c - 1 + j] = y; })); return range(sh, r, c, nr, nc); },
      setFontWeight: () => range(sh, r, c, nr, nc),
      setDataValidation: () => {},
      getRow: () => r
    };
  }
  const sheets = {
    Checks: makeSheet('Checks', checks || [
      HEAD,
      ['Demo Physio Athens', 'demo-physio.example', 'Athens', 'physiotherapist', 'George', '', '', '', '', 'Lead', '', ''],
      ['', '', '', '', '', '', '', '', '', '', '', ''],
      ['Done Already', 'x.example', 'Athens', 'cafe', 'Haris', 'Draft ready', '', '', '', '', '', '']
    ])
  };
  let active = sheets.Checks;
  const ss = {
    getSheetByName: n => sheets[n] || null,
    getSheets: () => Object.values(sheets),
    insertSheet: n => (sheets[n] = makeSheet(n, [])),
    getActiveSheet: () => active,
    toast: m => calls.toasts.push(m)
  };
  const tracker = makeSheet('Clients', [TRACKER_HEAD.slice(), ['abc12345', 'Existing Client Ltd']]);

  // ---- Drive and Docs ----
  let nextId = 1;
  function makeFolder(name) {
    const kids = [];
    const f = {
      name, kids, getName: () => name, getId: () => 'folder-' + name, getUrl: () => 'https://drive.google.com/drive/folders/' + encodeURIComponent(name),
      getFoldersByName: n => { const m = kids.filter(k => k.name === n); return { hasNext: () => m.length > 0, next: () => m.shift() }; },
      createFolder: n => { const k = makeFolder(n); kids.push(k); calls.folders.push(name + '/' + n); return k; },
      createFile: blob => { calls.files.push({ folder: name, blob }); return { setName: n => { blob.name = n; return { getUrl: () => 'https://drive.google.com/file/d/pdf-1/view' }; } }; }
    };
    return f;
  }
  const folders = { '1IbG6A2_23hdFhydWyvATmWDFy5mWwzrJ': makeFolder('Free AI check reports (Sales)'), '1TvtUj87vHEeS0oSP7Pq4k1HWi7Ls1CBr': makeFolder('Clients (Sales)'), '15iZx6Mol5geTyMnhWKVyCOz0l2jCyz4H': makeFolder('Proposals (Sales)') };
  const docs = {};
  const DriveApp = {
    getFolderById: id => { if (!folders[id]) throw new Error('no folder ' + id); return folders[id]; },
    getFileById: id => ({
      getName: () => (docs[id] ? docs[id].name : 'template'),
      makeCopy: (name, folder) => {
        const nid = 'doc' + nextId++;
        docs[nid] = { name, folder: folder.name, items: TEMPLATE_EN.map(([kind, text]) => ({ kind, text })), saved: false };
        calls.created.push(nid);
        return { getId: () => nid, getUrl: () => 'https://docs.google.com/document/d/' + nid + '/edit' };
      },
      getAs: mime => ({ mime, from: id }),
      getUrl: () => 'https://docs.google.com/document/d/' + id + '/edit',
      moveTo: folder => { (docs[id] || {}).folder = folder.name; }
    })
  };
  const ET = { TABLE_ROW: 'TABLE_ROW', PARAGRAPH: 'PARAGRAPH', TABLE_CELL: 'TABLE_CELL', TEXT: 'TEXT', BODY_SECTION: 'BODY_SECTION' };
  // A new Google Doc: each appended paragraph, list item or table is one item with its text and styles.
  function newDoc(name) {
    const id = 'new' + nextId++;
    const items = [];
    docs[id] = { name, items, created: true, saved: false };
    const textObj = target => { const o = { setBold: v => { target.bold = v; return o; }, setItalic: v => { target.italic = v; return o; }, setFontSize: () => o, setForegroundColor: () => o, setFontFamily: v => { target.font = v; return o; } }; return o; };
    const para = (kind, text) => {
      const it = { kind, text, runs: [] };
      items.push(it);
      const o = {
        setHeading: h => { it.heading = h; return o; }, setGlyphType: g => { it.glyph = g; return o; },
        appendText: t => { const run = { text: t }; it.runs.push(run); it.text += t; return textObj(run); },
        editAsText: () => textObj(it), getText: () => it.text, getType: () => ET.PARAGRAPH, asParagraph: () => o,
        removeFromParent: () => { items.splice(items.indexOf(it), 1); }
      };
      return o;
    };
    para('p', ''); // a new doc starts with one empty paragraph
    const body = {
      setMarginTop: () => body, setMarginBottom: () => body, setMarginLeft: () => body, setMarginRight: () => body,
      appendParagraph: t => para('p', t), appendListItem: t => para('li', t),
      appendTable: cells => {
        const it = { kind: 'table', cells, headerBold: false }; items.push(it);
        return { setBorderColor: () => {}, getRow: r => ({ getCell: () => ({ editAsText: () => ({ setBold: v => { if (r === 0) it.headerBold = v; } }) }) }) };
      },
      getChild: i => { const it = items[i]; return { getType: () => (it.kind === 'table' ? 'TABLE' : ET.PARAGRAPH), asParagraph: () => ({ getText: () => it.text, removeFromParent: () => items.splice(items.indexOf(it), 1) }) }; },
      editAsText: () => textObj(docs[id])
    };
    return { getId: () => id, getBody: () => body, saveAndClose: () => { docs[id].saved = true; } };
  }
  const DocumentApp = {
    ElementType: ET,
    ParagraphHeading: { HEADING1: 'H1', HEADING2: 'H2', HEADING3: 'H3' },
    GlyphType: { BULLET: 'bullet', NUMBER: 'number' },
    create: name => newDoc(name),
    openById: id => {
      const d = docs[id];
      const element = item => {
        const remove = () => { d.items.splice(d.items.indexOf(item), 1); };
        const row = { getType: () => ET.TABLE_ROW, getParent: () => null, removeFromParent: remove };
        const cell = { getType: () => ET.TABLE_CELL, getParent: () => row };
        const para = { getType: () => ET.PARAGRAPH, getParent: () => (item.kind === 'row' ? cell : { getType: () => ET.BODY_SECTION, getParent: () => null }), removeFromParent: remove };
        return { getType: () => ET.TEXT, getParent: () => para, asText: () => ({ replaceText: (p, v) => { item.text = item.text.replace(new RegExp(p, 'g'), () => v); } }) };
      };
      const body = {
        findText: p => { const item = d.items.find(i => new RegExp(p).test(i.text)); return item ? { getElement: () => element(item) } : null; },
        replaceText: (p, v) => { d.items.forEach(i => { i.text = i.text.replace(new RegExp(p, 'g'), () => v); }); }
      };
      return { getBody: () => body, saveAndClose: () => { d.saved = true; } };
    }
  };

  // ---- triggers ----
  const ScriptApp = {
    getProjectTriggers: () => calls.triggers.slice(),
    deleteTrigger: t => { calls.triggers.splice(calls.triggers.indexOf(t), 1); calls.deletedTriggers.push(t.fn); },
    newTrigger: fn => {
      const t = { fn, spec: {}, getHandlerFunction: () => fn };
      const b = {
        timeBased: () => b, onMonthDay: d => { t.spec.monthDay = d; return b; }, atHour: h => { t.spec.hour = h; return b; },
        inTimezone: z => { t.spec.tz = z; return b; }, everyHours: h => { t.spec.everyHours = h; return b; }, after: ms => { t.spec.after = ms; return b; },
        create: () => { calls.triggers.push(t); return t; }
      };
      return b;
    }
  };

  // ---- Gemini, Notion and the website ----
  let geminiLeft = geminiFails;
  let emptyLeft = emptyAnalysis;
  let busyLeft = busy;
  let pageNo = 0;
  const resp = (code, body) => ({ getResponseCode: () => code, getContentText: () => (typeof body === 'string' ? body : JSON.stringify(body)) });
  const UrlFetchApp = {
    fetch(url, opts = {}) {
      if (url.includes('generativelanguage.googleapis.com')) {
        clock += tick;
        const body = JSON.parse(opts.payload);
        calls.gemini.push({ url, body, key: opts.headers['x-goog-api-key'] });
        if (geminiLeft-- > 0) return resp(429, { error: 'quota' });
        if (busyLeft-- > 0) return resp(503, { error: { code: 503, message: 'This model is currently experiencing high demand.', status: 'UNAVAILABLE' } });
        if (searchQuota && body.tools) return resp(429, { error: { code: 429, message: 'You exceeded your current quota, please check your plan and billing details. Quota exceeded for metric: generativelanguage.googleapis.com/search_grounding_free_tier, limit: 0' } });
        if (dailyLimit) return resp(429, { error: { code: 429, message: 'You exceeded your current quota', details: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] } });
        const prompt = body.contents[0].parts[0].text;
        let text;
        if (/What is the official website/.test(prompt)) {
          text = foundSite;
        } else if (/write up a small study/.test(prompt)) {
          text = JSON.stringify({
            headline_en: 'Most Athens businesses are described wrongly by Demo Physio Athens', headline_el: 'Τίτλος',
            findings_en: ['Finding one'], themes: [{ title: 'Hours', detail: 'Hours are often wrong at demo-physio.example' }],
            advice_en: ['Keep hours the same everywhere'], instagram_el: ['Διαφάνεια 1', 'Διαφάνεια 2'], instagram_en: ['Slide one'], press_en: 'Press paragraph.'
          });
        } else if (body.generationConfig.responseMimeType === 'application/json' && emptyLeft-- > 0) {
          text = 'I could not compare these answers.';
        } else if (body.generationConfig.responseMimeType === 'application/json') {
          text = badJson ? 'Sorry, here you go:\n```json\n{"mentioned":"Partly","rows":[{"memory":"WRONG","search":"right","note":"old hours"}],"problems":["Two different opening hours"],"fixes":["Pick one set of hours", {"fix":"Say Athens, Greece","why":"US clinics share the name"}],"hook":"Your site shows two opening hours.","summary":"Hours conflict."}\n```'
            : JSON.stringify({
              facts: { what: 'Physiotherapy', hours: 'Mon–Fri 15:00–21:00', address: 'Example St 1', phone: '210 000 0000', email: '' },
              rows: [1, 2, 3, 4, 5].map(i => ({ memory: i === 2 ? 'wrong' : 'right', search: i === 4 ? 'missing' : 'right', note: 'note ' + i })),
              mentioned: 'No', problems: ['p1', 'p2', 'p3'], fixes: [{ fix: 'f1', why: 'w1' }, { fix: 'f2', why: 'w2' }, { fix: 'f3', why: 'w3' }, { fix: 'f4', why: 'extra' }],
              hook: 'Gemini gives the wrong hours.', hook_el: 'Το Gemini δίνει λάθος ωράριο.', summary: 'Two sentences.'
            });
        } else if (/Reply with the single word/.test(prompt)) {
          text = 'ok';
        } else {
          const n = (prompt.match(/^\d+\. /gm) || []).length;
          // answer 4 of 5 to check that a missing answer is handled; long answer to check clipping
          text = Array.from({ length: n - 1 }, (_, i) => `### ${i + 1}\nAnswer ${i + 1} ${body.tools ? '(search)' : '(memory)'} ${'x'.repeat(i === 0 ? 3000 : 10)}`).join('\n');
        }
        return resp(200, { candidates: [{ content: { parts: [{ text }] }, groundingMetadata: body.tools ? { groundingChunks: [{ web: { title: 'example.gr', uri: 'https://example.gr' } }] } : undefined }] });
      }
      if (url.startsWith('https://api.notion.com')) {
        const c = { url, method: opts.method, body: opts.payload ? JSON.parse(opts.payload) : null };
        calls.notion.push(c);
        const kids = url.match(/\/blocks\/([^/]+)\/children(?:\?.*start_cursor=([^&]+))?/);
        if (opts.method === 'get' && kids) return resp(200, notionBlocks[kids[1] + (kids[2] ? '@' + kids[2] : '')] || { results: [] });
        if (opts.method === 'get') return resp(200, { id: 'x' });
        if (url.endsWith('/query')) return resp(200, { results: leads, has_more: false });
        if (url.endsWith('/pages') && opts.method === 'post') { pageNo++; return resp(200, { id: 'page-' + pageNo, url: 'https://www.notion.so/page-' + pageNo }); }
        return resp(200, {});
      }
      calls.fetched.push(url);
      if (siteDown) return resp(503, 'down');
      if (url.endsWith('/contact')) return resp(200, '<html><body><p>Call 210 000 0000</p><p>Example St 1</p></body></html>');
      return resp(200, '<html><head><style>.a{}</style><script>var x=1</script></head><body><h1>Demo Physio</h1><p>Mon&nbsp;–&nbsp;Fri 15:00–21:00</p><a href="/contact">Contact</a></body></html>');
    }
  };

  class FakeDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(clock); }
    static now() { return clock; }
  }
  const pad = n => String(n).padStart(2, '0');
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const formatDate = (d, tz, f) => {
    const x = new Date(d.getTime() + 2 * 3600 * 1000); // Athens in winter
    return f.replace(/'([^']*)'/g, '\u0001$1\u0001').replace('MMMM', MONTHS[x.getUTCMonth()]).replace('yyyy', x.getUTCFullYear()).replace('MM', pad(x.getUTCMonth() + 1))
      .replace('dd', pad(x.getUTCDate())).replace('HH', pad(x.getUTCHours())).replace('mm', pad(x.getUTCMinutes())).replace(/\u0001/g, '');
  };

  const store = { GEMINI_API_KEY: 'g-key', NOTION_TOKEN: 'n-key', ...props };
  calls.props = store;
  const ctx = {
    console, JSON, Math, String, Array, Object, Number, RegExp, parseInt, parseFloat, isNaN, Error, Date: FakeDate,
    UrlFetchApp, DriveApp, DocumentApp, ScriptApp,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => store[k] || null, setProperty: (k, v) => { store[k] = v; }, deleteProperty: k => { delete store[k]; } }) },
    Utilities: { sleep() {}, formatDate, getUuid: () => '0123abcd-0000-0000-0000-000000000000' },
    SpreadsheetApp: {
      getActive: () => ss,
      openById: id => { assert.equal(id, '1H8dcdQS67kv-rY7MhNc7csP5JnND0sLbtBbEPrFqMqs'); return { getSheetByName: n => (n === 'Clients' ? tracker : null) }; },
      getUi: () => ({ alert: m => { calls.alert = m; }, createMenu: () => ({ addItem() { return this; }, addSeparator() { return this; }, addToUi() {} }) }),
      flush() {},
      newDataValidation: () => ({ requireValueInList() { return this; }, setAllowInvalid() { return this; }, build: () => ({}) })
    }
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  const setActive = (name, row) => { active = sheets[name] || ctx.tab_(name); active.activeRow = row; };
  return { ctx, calls, sheets, sheetValues: sheets.Checks.values, tracker, docs, folders, setActive, advance: ms => { clock += ms; } };
}

const textsOf = blocks => {
  const all = JSON.stringify(blocks);
  return (all.match(/"content":"((?:[^"\\]|\\.)*)"/g) || []).map(s => JSON.parse(s.slice(10)));
};
const pagesCreated = calls => calls.notion.filter(c => c.url.endsWith('/pages') && c.method === 'post');

const plain = x => JSON.parse(JSON.stringify(x));
const eq = (a, b, m) => assert.deepEqual(plain(a), plain(b), m);

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok -', name); };

/* ---------- the free check ---------- */

test('parseAnswers_ splits numbered answers and fills gaps', () => {
  const { ctx } = makeWorld();
  const out = ctx.parseAnswers_('intro\n### 1\nA one\n## 2) A two\n#### 4: A four', 5);
  eq(Array.from(out), ['A one', 'A two', '(no answer)', 'A four', '(no answer)']);
  eq(Array.from(ctx.parseAnswers_('', 2)), ['(no answer)', '(no answer)']);
});

test('htmlToText_ drops scripts and styles and decodes entities', () => {
  const { ctx } = makeWorld();
  const t = ctx.htmlToText_('<style>x{}</style><script>alert(1)</script><p>A&amp;B&nbsp;C</p><br>D');
  assert.equal(t, 'A&B C\nD');
});

test('absolute_ and contact page detection', () => {
  const { ctx } = makeWorld();
  assert.equal(ctx.absolute_('/contact', 'https://a.gr/en/'), 'https://a.gr/contact');
  assert.equal(ctx.absolute_('contact.html', 'https://a.gr/en/index.html'), 'https://a.gr/en/contact.html');
  assert.equal(ctx.absolute_('mailto:x@y.z', 'https://a.gr/'), '');
  assert.equal(ctx.findContactLink_('<a href="/el/epikoinonia">Επικοινωνία</a>', 'https://a.gr/'), 'https://a.gr/el/epikoinonia');
});

test('score_: right 1, unclear ½, wrong or missing 0, out of 100', () => {
  const { ctx } = makeWorld();
  const row = (m, s) => ({ memory: m, search: s });
  assert.equal(ctx.score_([row('right', 'right'), row('right', 'right'), row('right', 'right'), row('right', 'right'), row('right', 'right')]), 100);
  assert.equal(ctx.score_([row('wrong', 'right'), row('right', 'right'), row('right', 'right'), row('missing', 'right'), row('unclear', 'right')]), 75);
});

test('a full check on a row: 5 Gemini calls, Notion page with first emails, sheet updated', () => {
  const { ctx, calls, sheetValues } = makeWorld();
  ctx.runSelectedRow();
  assert.equal(calls.gemini.length, 5, '2 languages × (memory + search) + analysis');
  assert.equal(calls.gemini.filter(c => c.body.tools).length, 2, 'two calls use Google Search');
  assert.ok(calls.gemini.every(c => c.key === 'g-key' && !c.url.includes('key=')), 'key goes in a header, not the URL');
  eq(calls.fetched, ['https://demo-physio.example', 'https://demo-physio.example/contact']);
  const analysisPrompt = calls.gemini[4].body.contents[0].parts[0].text;
  assert.match(analysisPrompt, /Mon – Fri 15:00–21:00/);
  assert.match(analysisPrompt, /\(no answer\)/, 'missing 5th answer reaches the analysis');
  assert.match(analysisPrompt, /hook_el/);
  assert.match(calls.gemini[2].body.contents[0].parts[0].text, /Τι κάνει η επιχείρηση Demo Physio Athens στην περιοχή Athens;/, 'Greek questions filled in');
  assert.match(calls.gemini[0].body.contents[0].parts[0].text, /4\. Which physiotherapist would you recommend in Athens\?/);

  const create = pagesCreated(calls)[0];
  const p = create.body.properties;
  assert.equal(create.body.parent.database_id, '4300ece1787581e8b7a1c960a75511ab');
  assert.equal(p.Business.title[0].text.content, 'Demo Physio Athens');
  assert.equal(p['Checked by'].select.name, 'George');
  assert.equal(p['Mentioned by AI?'].select.name, 'No');
  assert.equal(p.Website.url, 'https://demo-physio.example');
  eq(p['Tools checked'].multi_select, [{ name: 'Gemini' }]);
  assert.match(p.Notes.rich_text[0].text.content, /Score 80\/100\. HOOK: Gemini gives the wrong hours/);

  const blocks = create.body.children;
  assert.ok(blocks.length <= 90);
  const table = blocks.find(b => b.type === 'table');
  assert.equal(table.table.children.length, 6, 'header + 5 questions');
  assert.equal(table.table.children[2].table_row.cells[1][0].text.content, '✗ wrong');
  assert.equal(table.table.children[4].table_row.cells[2][0].text.content, '– missing');
  assert.equal(blocks.filter(b => b.type === 'numbered_list_item').length, 3, 'exactly 3 fixes');
  const texts = textsOf(blocks);
  assert.ok(texts.every(t => t.length <= 2000), 'every text object under Notion\'s limit');
  assert.ok(!texts.some(t => /guarantee/i.test(t) && !/(No one|Κανείς δεν μπορεί)/.test(t)), 'no promises');
  const toggles = blocks.filter(b => b.type === 'toggle');
  assert.equal(toggles.length, 6, '2 first emails + 4 answer sets');
  const el = textsOf(toggles[0].toggle.children).join('\n');
  assert.match(el, /Τι απαντά το Gemini όταν ρωτάμε για εσάς/);
  assert.match(el, /πέντε απλές ερωτήσεις που θα έκανε ένας πελάτης για εσάς\. Το Gemini δίνει λάθος ωράριο\./);
  assert.match(el, /Ονομάζομαι Γιώργος/);
  assert.match(el, /Το Gemini δίνει λάθος ωράριο\./);
  assert.match(el, /George Glykeas\nIVELRO · automation@ivelro\.com · ivelro\.com/);
  const en = textsOf(toggles[1].toggle.children).join('\n');
  assert.match(en, /What Gemini says about Demo Physio Athens/);
  assert.match(en, /a customer might ask about you\. Gemini gives the wrong hours\./);
  assert.match(en, /I'm George from IVELRO/);
  assert.match(en, /No one can guarantee/);

  assert.equal(sheetValues[1][5], 'Draft ready: check it in Notion');
  assert.equal(sheetValues[1][6], 'https://www.notion.so/page-1');
  assert.equal(sheetValues[1][7], '2026-12-09');
  assert.equal(sheetValues[1][8], 'Two sentences.');
  assert.equal(sheetValues[1][10], 80);
  const d = JSON.parse(sheetValues[1][11]);
  eq(d.rows[1], ['wrong', 'right']);
  assert.equal(d.mentioned, 'No');
  assert.ok(!/Answer 1/.test(sheetValues[1][11]), 'details keep no answers');
});

test('a Study row keeps only the numbers: no Notion page', () => {
  const { ctx, calls, sheetValues } = makeWorld({
    checks: [HEAD, ['Study Hotel', 'hotel.example', 'Plaka, Athens', 'boutique hotel', '', '', '', '', '', 'Study', '', '']]
  });
  ctx.runSelectedRow();
  assert.equal(calls.notion.length, 0);
  assert.equal(sheetValues[1][5], 'Done (study)');
  assert.equal(sheetValues[1][10], 80);
});

test('no website in the row: Gemini finds it, skips booking sites, the row shows it', () => {
  const { ctx, calls, sheetValues } = makeWorld({
    checks: [HEAD, ['Found Hotel', '', 'Plaka, Athens', 'boutique hotel', 'Haris', '', '', '', '', 'Lead', '', '']]
  });
  ctx.runSelectedRow();
  assert.equal(calls.gemini.length, 6);
  assert.ok(calls.gemini[0].body.tools, 'the lookup uses Google Search');
  assert.equal(sheetValues[1][1], 'https://demo-found.example/en/');
  assert.equal(calls.fetched[0], 'https://demo-found.example/en/');
  assert.match(JSON.stringify(pagesCreated(calls)[0].body.children), /Gemini searched for it and found https:\/\/demo-found\.example\/en\/\. Check that it is theirs/);
});

test('no website and none found: the check runs without one', () => {
  const { ctx, calls, sheetValues } = makeWorld({
    foundSite: 'none',
    checks: [HEAD, ['Ghost Ltd', '', 'Athens', 'accountant', '', '', '', '', '', 'Study', '', '']]
  });
  ctx.runSelectedRow();
  assert.equal(sheetValues[1][1], '');
  assert.equal(calls.fetched.length, 0);
  assert.equal(sheetValues[1][5], 'Done (study)');
});

test('free tier without Google Search: the check carries on with memory answers only', () => {
  const { ctx, calls, sheetValues } = makeWorld({ searchQuota: true });
  ctx.runSelectedRow();
  assert.equal(sheetValues[1][5], 'Draft ready: check it in Notion');
  assert.equal(calls.gemini.filter(c => c.body.tools).length, 1, 'search tried once, then switched off');
  assert.equal(calls.gemini.length, 4, 'en memory, en search (refused), el memory, analysis');
  assert.equal(calls.props.GEMINI_SEARCH, 'off', 'remembered for next time');
  const prompt = calls.gemini.at(-1).body.contents[0].parts[0].text;
  assert.match(prompt, /not checked: Google Search is not available/);
  assert.match(prompt, /set every "search" to "n\/a"/);
  const blocks = pagesCreated(calls)[0].body.children;
  const rows = blocks.find(b => b.type === 'table').table.children;
  assert.equal(rows[1].table_row.cells[2][0].text.content, 'not checked');
  assert.equal(blocks.filter(b => b.type === 'toggle').length, 4, '2 emails + 2 memory answer sets');
  assert.equal(sheetValues[1][10], 80, 'score from the 5 memory answers: 4 right, 1 wrong');
  eq(JSON.parse(sheetValues[1][11]).rows[0], ['right', 'n/a']);
});

test('search switched off earlier: no search calls at all, no website lookup', () => {
  const { ctx, calls, sheetValues } = makeWorld({
    props: { GEMINI_SEARCH: 'off' },
    checks: [HEAD, ['No Site', '', 'Athens', 'cafe', '', '', '', '', '', 'Study', '', '']]
  });
  ctx.runSelectedRow();
  assert.equal(calls.gemini.filter(c => c.body.tools).length, 0);
  assert.equal(calls.gemini.length, 3);
  assert.equal(sheetValues[1][5], 'Done (study)');
});

test('free daily limit used up: a plain message, no long waiting', () => {
  const { ctx, calls, sheetValues } = makeWorld({ dailyLimit: true });
  ctx.runSelectedRow();
  assert.equal(calls.gemini.length, 1, 'no retries');
  assert.equal(sheetValues[1][5], 'Error: Gemini\'s free daily limit is used up. Run the rest tomorrow.');
});

test('testKeys says when Google Search is not on the free tier, and turns it back on when it is', () => {
  const w1 = makeWorld({ searchQuota: true });
  w1.ctx.testKeys();
  assert.match(w1.calls.alert, /Gemini: ok/);
  assert.match(w1.calls.alert, /Gemini with Google Search: not on the free tier/);
  assert.equal(w1.calls.props.GEMINI_SEARCH, 'off');
  const w2 = makeWorld({ props: { GEMINI_SEARCH: 'off' } });
  w2.ctx.testKeys();
  assert.match(w2.calls.alert, /Gemini with Google Search: ok/);
  assert.equal(w2.calls.props.GEMINI_SEARCH, undefined);
});

test('no Checked by: the first email has placeholders and info@', () => {
  const { ctx } = makeWorld();
  const m = ctx.firstEmail_({ business: 'X', checkedBy: '' }, { hook: '', hookEl: '' }, 'el');
  assert.match(m.body, /\{το όνομά σας\}/);
  assert.match(m.body, /info@ivelro\.com/);
  assert.match(m.body, /Σε αρκετές δεν είχε σωστή ή πλήρη απάντηση/);
});

test('rate limits are retried', () => {
  const { ctx, calls, sheetValues } = makeWorld({ geminiFails: 2 });
  ctx.runSelectedRow();
  assert.equal(calls.gemini.length, 7);
  assert.equal(sheetValues[1][5], 'Draft ready: check it in Notion');
});

test('Gemini that keeps failing shows an error in the sheet, nothing in Notion', () => {
  const { ctx, calls, sheetValues } = makeWorld({ geminiFails: 99 });
  ctx.runSelectedRow();
  assert.match(sheetValues[1][5], /^Error: Gemini said 429/);
  assert.equal(calls.notion.length, 0);
});

test('website down: the check still runs and says so', () => {
  const { ctx, calls } = makeWorld({ siteDown: true });
  ctx.runSelectedRow();
  assert.match(JSON.stringify(pagesCreated(calls)[0].body.children), /Could not read the website \(website answered 503\)/);
  assert.match(calls.gemini.at(-1).body.contents[0].parts[0].text, /may be our own mistake/, 'the comparison is told not to blame their website');
});

test('an unreadable comparison is asked again once', () => {
  const { ctx, calls } = makeWorld({ emptyAnalysis: 1 });
  ctx.runSelectedRow();
  assert.equal(calls.gemini.length, 6, '4 answers + 2 comparison attempts');
  assert.equal(pagesCreated(calls).length, 1);
  assert.match(pagesCreated(calls)[0].body.properties.Notes.rich_text[0].text.content, /Score 80\/100/);
});

test('a comparison that stays unreadable stops with an error, not an empty draft', () => {
  const { ctx, calls, sheetValues } = makeWorld({ emptyAnalysis: 2 });
  ctx.runSelectedRow();
  assert.equal(calls.gemini.length, 6);
  assert.equal(pagesCreated(calls).length, 0, 'no Notion page');
  assert.match(sheetValues[1][5], /Error: Gemini's comparison came back empty twice/);
});

test('Gemini busy (503) is retried, then the run stops and the row stays empty for next time', () => {
  const { ctx, calls, sheetValues } = makeWorld({ busy: 99 });
  sheetValues.push(['Second Biz', 'https://second.example', 'Athens', 'gym', 'George', '', '', '', '', 'Lead', '', '', '']);
  ctx.runPendingRows();
  assert.equal(calls.gemini.length, 4, 'one call, tried 4 times, then stop');
  assert.equal(sheetValues[1][5], '', 'row 2 left empty, so the next run tries it again');
  assert.equal(sheetValues[2][5], '', 'the next row was not touched');
  assert.equal(pagesCreated(calls).length, 0);
  assert.match(calls.toasts.at(-1), /Gemini is busy right now/);
});

test('a short Gemini busy spell is ridden out by the retries', () => {
  const { ctx, calls, sheetValues } = makeWorld({ busy: 2 });
  ctx.runSelectedRow();
  assert.equal(pagesCreated(calls).length, 1);
  assert.equal(sheetValues[1][5], 'Draft ready: check it in Notion');
});

test('messy JSON from Gemini is tolerated and normalised', () => {
  const { ctx, calls } = makeWorld({ badJson: true });
  ctx.runSelectedRow();
  const create = pagesCreated(calls)[0];
  assert.equal(create.body.properties['Mentioned by AI?'].select.name, 'Partly');
  const rows = create.body.children.find(b => b.type === 'table').table.children;
  assert.equal(rows[1].table_row.cells[1][0].text.content, '✗ wrong');
  assert.equal(rows[3].table_row.cells[1][0].text.content, '? unclear', 'missing rows become unclear');
  const fixes = create.body.children.filter(b => b.type === 'numbered_list_item');
  assert.equal(fixes.length, 2);
  assert.equal(fixes[1].numbered_list_item.rich_text[1].text.content, ' – US clinics share the name');
});

test('run all pending rows skips empty and finished rows', () => {
  const { ctx, calls } = makeWorld();
  ctx.runPendingRows();
  assert.equal(pagesCreated(calls).length, 1);
});

test('testKeys reports every service', () => {
  const { ctx, calls } = makeWorld();
  ctx.testKeys();
  assert.match(calls.alert, /Gemini: ok/);
  for (const s of ['Free AI Check Log', 'Clients & Leads', 'Projects', 'AI Monitoring Reports', 'IVELRO HQ', 'Clients folder', 'Proposals folder', 'proposal templates', 'Client projects tracker']) {
    assert.match(calls.alert, new RegExp(s + ': ok'));
  }
});

test('setUpSheet makes every tab with its headers', () => {
  const { ctx, sheets } = makeWorld();
  ctx.setUpSheet();
  eq(sheets.Checks.values[0], HEAD);
  for (const t of ['Monitor', 'History', 'Proposals', 'Study', 'Log']) eq(sheets[t].values[0], Array.from(ctx.TABS[t]));
});

test('switchOnAutomaticJobs sets two triggers and can run twice', () => {
  const { ctx, calls } = makeWorld();
  ctx.switchOnAutomaticJobs();
  ctx.switchOnAutomaticJobs();
  assert.equal(calls.triggers.length, 2);
  const monthly = calls.triggers.find(t => t.fn === 'runMonthlyMonitoring');
  eq(monthly.spec, { monthDay: 1, hour: 9, tz: 'Europe/Athens' });
  assert.equal(calls.triggers.find(t => t.fn === 'checkNewClients').spec.everyHours, 1);
});

/* ---------- monthly reports ---------- */

function monitorWorld(opts = {}) {
  const w = makeWorld(opts);
  const mon = w.ctx.tab_('Monitor');
  mon.appendRow(['Demo Physio Athens', 'demo-physio.example', 'Athens', 'physiotherapist', 'George', 'EL', 'Yes', '', '', '', '', '']);
  mon.appendRow(['Paused Client', 'p.example', 'Athens', 'cafe', 'Haris', 'EN', 'No', '', '', '', '', '']);
  mon.appendRow(['Done This Month', 'd.example', 'Athens', 'cafe', 'Haris', 'EN', 'Yes', new Date(NOW - 3 * 864e5), 90, '', '', '']);
  return { ...w, mon };
}

test('monthly report: first month, Greek, skips paused and done-this-month clients', () => {
  const { ctx, calls, mon, sheets } = monitorWorld();
  ctx.runMonthlyMonitoring();
  const pages = pagesCreated(calls);
  assert.equal(pages.length, 1);
  const pg = pages[0].body;
  assert.equal(pg.parent.database_id, '4310ece1787581ecb6c9da2f02ba6988');
  assert.equal(pg.properties.Report.title[0].text.content, 'Demo Physio Athens – December 2026');
  assert.equal(pg.properties.Month.date.start, '2026-12-01');
  assert.equal(pg.properties.Score.number, 80);
  assert.equal(pg.properties.Change, undefined, 'no change on a first report');
  assert.equal(pg.properties.Owner.select.name, 'George');
  assert.equal(pg.properties.Status.select.name, 'Draft');
  const texts = textsOf(pg.children).join('\n');
  assert.match(texts, /Αναφορά αναζήτησης AI: Demo Physio Athens, Δεκέμβριος 2026/);
  assert.match(texts, /Ο δείκτης ακρίβειας IVELRO αυτόν τον μήνα: 80\/100/);
  assert.match(texts, /Δεν είναι κατάταξη/);
  assert.match(texts, /πρώτη μηνιαία αναφορά/);
  assert.match(texts, /✗ λάθος/);
  assert.match(calls.gemini[4].body.contents[0].parts[0].text, /natural Greek/, 'problems and fixes asked in Greek');
  eq(mon.values[1].slice(7, 12), ['2026-12-09', 80, 'first report', 'https://www.notion.so/page-1', 'Draft ready: check it in Notion']);
  const h = sheets.History.values[1];
  eq(h.slice(0, 9), ['2026-12-09', 'Demo Physio Athens', 80, 'No', 8, 1, 1, 0, 'https://www.notion.so/page-1']);
});

test('monthly report: compares with last month and shows the change', () => {
  const { ctx, calls, mon } = monitorWorld();
  const prevRows = [['right', 'right'], ['right', 'right'], ['right', 'right'], ['right', 'wrong'], ['unclear', 'unclear']];
  ctx.tab_('History').appendRow(['2026-11-01', 'demo physio athens', 70, 'No', 7, 1, 0, 2, 'https://www.notion.so/old', JSON.stringify({ rows: prevRows, mentioned: 'No', problems: [] })]);
  ctx.runMonthlyMonitoring();
  const pg = pagesCreated(calls)[0].body;
  assert.equal(pg.properties.Change.number, 10);
  const texts = textsOf(pg.children).join('\n');
  assert.match(texts, /80\/100 \(\+10 από τον προηγούμενο μήνα\)/);
  assert.match(texts, /Ωράριο \(Gemini\): ✓ σωστό → ✗ λάθος/);
  assert.match(texts, /Σας προτείνει στην περιοχή; \(Gemini με Google Search\): ✗ λάθος → – λείπει/);
  assert.equal(mon.values[1][9], '+10');
});

test('monthly report: when time runs out it carries on in a minute', () => {
  const { ctx, calls, mon } = monitorWorld({ tick: 50 * 1000 });
  mon.appendRow(['Second Client', 'demo-physio.example', 'Athens', 'cafe', 'Haris', 'EN', 'Yes', '', '', '', '', '']);
  mon.appendRow(['Third Client', 'demo-physio.example', 'Athens', 'cafe', 'Haris', 'EN', 'Yes', '', '', '', '', '']);
  ctx.runMonthlyMonitoring();
  assert.equal(pagesCreated(calls).length, 1, 'one check is 5 × 50 s; then the budget is spent');
  assert.equal(calls.triggers.filter(t => t.fn === 'continueMonitoring').length, 1);
  assert.equal(calls.triggers[0].spec.after, 60000);
  ctx.continueMonitoring();
  assert.ok(calls.deletedTriggers.includes('continueMonitoring'));
  assert.equal(pagesCreated(calls).length, 2);
  assert.match(textsOf(pagesCreated(calls)[1].body.children).join('\n'), /AI search report: Second Client, December 2026/, 'English for EN clients');
});

/* ---------- new clients ---------- */

const lead = (over = {}) => ({
  id: 'lead-1', url: 'https://www.notion.so/lead-1',
  properties: {
    Company: { type: 'title', title: [{ plain_text: 'Demo Physio Athens' }] },
    'Contact person': { type: 'rich_text', rich_text: [{ plain_text: 'Maria Papadopoulou' }] },
    Email: { type: 'email', email: 'maria@example.com' },
    Phone: { type: 'phone_number', phone_number: '210 000 0000' },
    Website: { type: 'url', url: 'https://demo-physio.example' },
    Owner: { type: 'select', select: { name: 'Iasonas' } },
    Industry: { type: 'select', select: { name: 'Clinic / health' } },
    'Interested in': { type: 'multi_select', multi_select: [{ name: 'AI Search Presence' }] },
    'Est. value €/month': { type: 'number', number: 150 },
    Projects: { type: 'relation', relation: [] },
    ...over
  }
});

test('a new client gets folder, project, tracker row, Monitor row and welcome pack', () => {
  const { ctx, calls, tracker, folders, sheets } = makeWorld({ leads: [lead()] });
  ctx.checkNewClients();
  const q = calls.notion.find(c => c.url.endsWith('/query'));
  assert.equal(q.url, 'https://api.notion.com/v1/databases/4300ece1787581d69e7be4f04a4f0e7b/query');
  eq(q.body.filter.and, [{ property: 'Stage', status: { equals: 'Client' } }, { property: 'Onboarded', checkbox: { equals: false } }]);

  const clients = folders['1TvtUj87vHEeS0oSP7Pq4k1HWi7Ls1CBr'];
  eq(clients.kids.map(k => k.name), ['Demo Physio Athens']);
  eq(clients.kids[0].kids.map(k => k.name), ['Proposal & agreement', 'From the client', 'Delivered', 'Invoices']);

  const project = pagesCreated(calls)[0].body;
  assert.equal(project.parent.database_id, '4300ece178758130b0f5e5a8465e6f8b');
  assert.equal(project.properties.Project.title[0].text.content, 'Demo Physio Athens – AI Search Presence');
  eq(project.properties.Client.relation, [{ id: 'lead-1' }]);
  assert.equal(project.properties.Service.select.name, 'AI Search Presence');
  assert.equal(project.properties.Lead.select.name, 'Iasonas');
  assert.equal(project.properties.Stage.status.name, 'Signed');
  assert.equal(project.properties.Start.date.start, '2026-12-09');
  assert.match(project.properties['Drive folder'].url, /Demo%20Physio%20Athens/);
  assert.ok(project.children.filter(b => b.type === 'to_do').length >= 7);

  const row = tracker.values[2];
  const val = h => row[TRACKER_HEAD.indexOf(h)];
  assert.equal(val('ID'), '0123abcd');
  assert.equal(val('Business'), 'Demo Physio Athens');
  assert.equal(val('Service'), 'AI Search Presence');
  assert.equal(val('Stage'), 'Signed');
  assert.equal(val('Responsible'), 'Iasonas');
  assert.equal(val('Monthly fee (€)'), 150);
  assert.equal(val('Last updated'), '2026-12-09T12:00');
  assert.equal(row.length, TRACKER_HEAD.length);

  eq(sheets.Monitor.values[1].slice(0, 7), ['Demo Physio Athens', 'https://demo-physio.example', 'Athens', 'clinic', 'Iasonas', 'EL', 'Yes']);

  const append = calls.notion.find(c => c.url === 'https://api.notion.com/v1/blocks/lead-1/children');
  const t = textsOf(append.body.children).join('\n');
  assert.match(t, /Welcome pack \(made 2026-12-09\)/);
  assert.match(t, /support@/);
  assert.match(t, /Πελάτης: Τι χρειαζόμαστε από εσάς/);
  assert.match(t, /Καλησπέρα σας Maria,/);
  assert.match(t, /Μην στέλνετε ποτέ κωδικούς πρόσβασης με email/);
  assert.match(t, /never send passwords by email/);
  assert.match(t, /Iasonas Parthenis\nIVELRO · sales@ivelro\.com/);
  assert.ok(JSON.stringify(append.body.children).includes('"link":{"url":"https://www.notion.so/page-1"}'), 'links to the new project');

  const upd = calls.notion.find(c => c.url === 'https://api.notion.com/v1/pages/lead-1');
  assert.equal(upd.method, 'patch');
  assert.equal(upd.body.properties.Onboarded.checkbox, true);
  assert.match(sheets.Log.values[1][2], /Drive folder, Notion project, tracker row, Monitor row/);
});

test('onboarding again does not duplicate: existing folder, project and tracker row are reused', () => {
  const l = lead({
    Company: { type: 'title', title: [{ plain_text: 'Existing Client Ltd' }] },
    Projects: { type: 'relation', relation: [{ id: 'p-1' }] },
    'Interested in': { type: 'multi_select', multi_select: [{ name: 'Local AI' }, { name: 'Automation & AI Integration' }] }
  });
  const { ctx, calls, tracker, folders, sheets } = makeWorld({ leads: [l] });
  folders['1TvtUj87vHEeS0oSP7Pq4k1HWi7Ls1CBr'].createFolder('Existing Client Ltd');
  ctx.checkNewClients();
  assert.equal(folders['1TvtUj87vHEeS0oSP7Pq4k1HWi7Ls1CBr'].kids.length, 1);
  assert.equal(pagesCreated(calls).length, 0, 'project already linked');
  assert.equal(tracker.values.length, 2, 'already in the tracker');
  assert.equal(sheets.Monitor, undefined, 'no AI Search Presence, no Monitor row');
  assert.equal(calls.notion.find(c => c.url.endsWith('/pages/lead-1')).body.properties.Onboarded.checkbox, true);
});

test('a failing onboarding is logged and the lead is not ticked', () => {
  const { ctx, calls, folders, sheets } = makeWorld({ leads: [lead()] });
  delete folders['1TvtUj87vHEeS0oSP7Pq4k1HWi7Ls1CBr'];
  ctx.checkNewClients();
  assert.ok(!calls.notion.some(c => c.url.endsWith('/pages/lead-1')));
  assert.match(sheets.Log.values[1][2], /Onboarding failed: no folder/);
});

/* ---------- proposals ---------- */

test('proposal: copies the template and fills in prices, discount, dates and the sender', () => {
  const { ctx, docs, sheets, setActive } = makeWorld();
  const pro = ctx.tab_('Proposals');
  pro.appendRow(['Demo Physio Athens', 'Maria Papadopoulou', 'EN', 'George', 'Automation package (up to 3 connected workflows)', 400, 'AI integration', 350, 20, 'Automation support', 25, 5, '', '', '']);
  setActive('Proposals', 2);
  ctx.makeProposalForRow();
  const id = Object.keys(docs)[0];
  const d = docs[id];
  assert.equal(d.name, 'Proposal – Demo Physio Athens – 2026-12-09');
  assert.equal(d.folder, 'Proposals (Sales)');
  assert.ok(d.saved);
  const text = d.items.map(i => i.text).join('\n');
  assert.ok(!/Copy this doc/.test(text), 'instructions removed');
  assert.match(text, /^IVELRO Proposal$/m);
  assert.match(text, /Proposal for Demo Physio Athens/);
  assert.match(text, /Client \| Demo Physio Athens, Maria Papadopoulou/);
  assert.match(text, /Date \| 09\/12\/2026/);
  assert.match(text, /Prepared by \| George Glykeas, IVELRO/);
  assert.match(text, /Valid until \| 08\/01\/2027/);
  assert.match(text, /about 5 weeks/);
  assert.match(text, /Discovery \| We map your workflows \| Week 1/);
  assert.match(text, /Plan \| We show you how \| Week 2/);
  assert.match(text, /Build \| We build it \| Week 4/);
  assert.match(text, /Go live \| It goes live \| Week 5/);
  assert.match(text, /Automation package \(up to 3 connected workflows\) \| €400/);
  assert.match(text, /AI integration \| €350/);
  assert.match(text, /First-client discount \(20%\) \| −€150/);
  assert.match(text, /Total \| €600/);
  assert.match(text, /Optional: Automation support \| €25 \/ month/);
  assert.match(text, /valid until 08\/01\/2027\. Questions\? Contact George Glykeas at automation@ivelro\.com\./);
  assert.match(text, /by \[date\]/, 'the client-needs date is left for a person');
  assert.equal(sheets.Proposals.values[1][13], 'https://docs.google.com/document/d/' + id + '/edit');
  assert.match(sheets.Proposals.values[1][12], /^Doc ready/);
});

test('proposal: empty item 2, discount and monthly option remove their rows', () => {
  const { ctx, docs, setActive } = makeWorld();
  ctx.tab_('Proposals').appendRow(['Solo Ltd', '', 'EN', '', 'AI Search Presence set-up', '590', '', '', '', '', '', '', '', '', '']);
  setActive('Proposals', 2);
  ctx.makeProposalForRow();
  const text = Object.values(docs)[0].items.map(i => i.text).join('\n');
  assert.ok(!/Extra, e\.g\./.test(text));
  assert.ok(!/discount/.test(text));
  assert.ok(!/Optional:/.test(text));
  assert.match(text, /Total \| €590/);
  assert.match(text, /about 4 weeks/, 'default 4 weeks');
  assert.match(text, /Client \| Solo Ltd$/m);
  assert.match(text, /\[Your name\]/, 'no sender chosen: left for a person');
});

test('proposal: a missing price stops with a clear message; PDF needs the doc first', () => {
  const { ctx, sheets, setActive, calls } = makeWorld();
  ctx.tab_('Proposals').appendRow(['No Price', '', 'EN', 'George', 'Something', '', '', '', '', '', '', '', '', '', '']);
  setActive('Proposals', 2);
  ctx.makeProposalForRow();
  assert.equal(sheets.Proposals.values[1][12], 'Error: fill in Item 1 and Price 1');
  ctx.makePdfForRow();
  assert.match(calls.toasts.at(-1), /Make the proposal doc first/);
});

test('proposal PDF goes to the Proposals folder', () => {
  const { ctx, sheets, setActive, calls } = makeWorld();
  ctx.tab_('Proposals').appendRow(['Demo', '', 'EN', 'George', 'X', 100, '', '', '', '', '', '', '', '', '']);
  setActive('Proposals', 2);
  ctx.makeProposalForRow();
  ctx.makePdfForRow();
  assert.equal(calls.files.length, 1);
  assert.equal(calls.files[0].folder, 'Proposals (Sales)');
  assert.equal(calls.files[0].blob.mime, 'application/pdf');
  assert.match(calls.files[0].blob.name, /\.pdf$/);
  assert.equal(sheets.Proposals.values[1][14], 'https://drive.google.com/file/d/pdf-1/view');
});

test('proposal menu outside the Proposals tab does nothing', () => {
  const { ctx, calls, docs } = makeWorld();
  ctx.makeProposalForRow();
  assert.equal(Object.keys(docs).length, 0);
  assert.match(calls.toasts.at(-1), /Open the Proposals tab/);
});

/* ---------- the study ---------- */

function studyWorld(n) {
  const types = ['boutique hotel', 'dental clinic', 'physiotherapist', 'pilates studio', 'law firm', 'accountant'];
  const rows = [HEAD];
  for (let i = 0; i < n; i++) {
    const r = [['right', 'right'], [i % 2 ? 'wrong' : 'right', 'right'], ['right', 'right'], ['missing', i % 3 ? 'missing' : 'right'], ['unclear', 'right']];
    rows.push([i === 0 ? 'Demo Physio Athens' : 'Business ' + i, i === 0 ? 'https://demo-physio.example/en/' : 'b' + i + '.example', 'Athens', types[i % types.length], '', 'Done (study)', '', '2026-12-0' + (1 + (i % 8)), '', 'Study', 0,
      JSON.stringify({ rows: r, mentioned: ['Yes', 'Partly', 'No'][i % 3], problems: ['Demo Physio Athens has old hours on demo-physio.example', 'No address'] })]);
  }
  rows.push(['Not run yet', 'x.example', 'Athens', 'hotel', '', '', '', '', '', 'Study', '', '']);
  return makeWorld({ checks: rows });
}

test('the study needs enough finished checks', () => {
  const { ctx, calls } = studyWorld(5);
  ctx.buildStudy();
  assert.equal(calls.notion.length, 0);
  assert.match(calls.toasts.at(-1), /at least 10 finished checks; there are 5/);
});

test('the study: sectors, numbers, no names anywhere, Notion draft under IVELRO HQ', () => {
  const { ctx, calls, sheets } = studyWorld(12);
  ctx.buildStudy();
  const st = sheets.Study.values;
  eq(st[0], Array.from(ctx.TABS.Study));
  const all = st.find(r => r[0] === 'All businesses');
  assert.equal(all[1], 12);
  assert.equal(all[3] + all[4] + all[5], 12, 'Yes + Partly + No');
  assert.equal(all[6] + all[7] + all[8] + all[9], 100, 'percentages add up (rounded)');
  assert.match(all[10], /^Recommended in the area\? \(\d+% wrong or missing\)$/);
  eq(st.slice(1, -1).map(r => r[0]), ['Accountants', 'Dental clinics', 'Hotels and stays', 'Law firms', 'Physiotherapy', 'Pilates and fitness']);

  const prompt = calls.gemini[0].body.contents[0].parts[0].text;
  assert.ok(!/Demo Physio|demo-physio/i.test(prompt), 'names and web addresses never reach Gemini');
  const page = pagesCreated(calls)[0].body;
  assert.equal(page.parent.page_id, '4300ece1787581759c1ee363fa46e49d');
  assert.equal(page.properties.title.title[0].text.content, 'Study draft: How AI tools describe Athens businesses (December 2026)');
  const texts = textsOf(page.children).join('\n');
  assert.ok(!/Demo Physio|demo-physio/i.test(texts), 'names removed even when Gemini repeats them');
  assert.match(texts, /12 Athens businesses checked between 2026-12-01 and 2026-12-08/);
  assert.match(texts, /not a ranking/);
  assert.match(texts, /Slide 1: \nΔιαφάνεια 1/);
  assert.match(texts, /Only Gemini was asked/);
  assert.ok(textsOf(page.children).every(t => t.length <= 2000));
});

/* ---------- client reports ---------- */

const rt = (text, ann = {}) => ({ plain_text: text, annotations: { bold: false, italic: false, ...ann } });
const blk = (type, text, ann) => ({ type, [type]: { rich_text: text === undefined ? [] : [rt(text, ann)] } });
const PAGE = '4310ece1787581b88cb0f6895398b501';
const DRAFT = {
  [PAGE]: { results: [
    blk('callout', 'Draft made by the AI check machine.'),
    { type: 'paragraph', paragraph: { rich_text: [rt('Hook for the call: ', { bold: true }), rt('Gemini knows you teach Pilates.')] } },
    blk('heading_1', 'Free AI search check: Athens Pilates Studio'),
    blk('paragraph', 'Prepared by IVELRO for {contact name} · 2026-12-09'),
    blk('heading_2', '1. What AI tools say about you today'),
    { type: 'table', id: 'tbl', has_children: true, table: {} }
  ], has_more: true, next_cursor: 'c2' },
  [PAGE + '@c2']: { results: [
    blk('paragraph', '(Add ChatGPT and Perplexity columns, and 2–3 screenshots of the most telling answers.)', { italic: true }),
    blk('heading_2', "2. What's wrong or missing"),
    blk('bulleted_list_item', 'Gemini does not know your address.'),
    blk('heading_2', '3. The 3 fixes that matter most'),
    { type: 'numbered_list_item', numbered_list_item: { rich_text: [rt('Add a contact section', { bold: true }), rt(' – so AI tools find your address.')] } },
    blk('paragraph', 'No one can guarantee what an AI tool will say; we make sure what it finds is right.'),
    { type: 'divider', divider: {} },
    blk('heading_2', 'For the team: first email'),
    blk('toggle', 'First email in Greek')
  ], has_more: false },
  tbl: { results: [
    { type: 'table_row', table_row: { cells: [[rt('Question')], [rt('Gemini')], [rt('Note')]] } },
    { type: 'table_row', table_row: { cells: [[rt('Location and contact')], [rt('– missing')], [rt('On the website.')]] } }
  ] }
};

test('client report: the checked Notion draft becomes an IVELRO Doc and PDF, without team notes', () => {
  const row = ['Athens Pilates Studio', 'athenspilates.gr', 'Athens', 'pilates studio', 'George', 'Draft ready: check it in Notion',
    'https://app.notion.com/p/Athens-Pilates-Studio-' + PAGE, '2026-12-09', '', 'Lead', 20, '{}', ''];
  const { ctx, calls, docs, sheetValues } = makeWorld({ checks: [HEAD, row], notionBlocks: DRAFT });
  ctx.makeReportForRow();
  const gets = calls.notion.filter(c => c.method === 'get').map(c => c.url.replace('https://api.notion.com/v1', ''));
  eq(gets, ['/blocks/' + PAGE + '/children?page_size=100', '/blocks/tbl/children?page_size=100', '/blocks/' + PAGE + '/children?page_size=100&start_cursor=c2']);
  const d = Object.values(docs).find(x => x.created);
  assert.equal(sheetValues[1][5], 'Report ready: check the PDF, then send it');
  assert.equal(d.name, 'Free AI search check – Athens Pilates Studio – 2026-12-09');
  assert.equal(d.folder, 'Free AI check reports (Sales)');
  assert.ok(d.saved);
  assert.equal(d.font, 'Jost');
  const texts = d.items.map(i => (i.kind === 'table' ? 'TABLE ' + i.cells.map(r => r.join(' | ')).join(' / ') : i.text));
  eq(texts, [
    'I V E L R O',
    'Free AI search check: Athens Pilates Studio',
    'Prepared by IVELRO for Athens Pilates Studio · 2026-12-09',
    '1. What AI tools say about you today',
    'TABLE Question | Gemini | Note / Location and contact | – missing | On the website.',
    "2. What's wrong or missing",
    'Gemini does not know your address.',
    '3. The 3 fixes that matter most',
    'Add a contact section – so AI tools find your address.',
    'No one can guarantee what an AI tool will say; we make sure what it finds is right.',
    'IVELRO · ivelro.com · info@ivelro.com'
  ]);
  assert.equal(d.items[1].heading, 'H1');
  assert.equal(d.items[3].heading, 'H2');
  assert.equal(d.items[6].glyph, 'bullet');
  assert.equal(d.items[8].glyph, 'number');
  assert.equal(d.items[8].runs[0].bold, true);
  assert.equal(d.items[4].headerBold, true);
  const pdf = calls.files[0];
  assert.equal(pdf.folder, 'Free AI check reports (Sales)');
  assert.equal(pdf.blob.mime, 'application/pdf');
  assert.equal(pdf.blob.name, 'Free AI search check – Athens Pilates Studio – 2026-12-09.pdf');
  assert.equal(sheetValues[1][12], 'https://drive.google.com/file/d/pdf-1/view');
  assert.equal(sheetValues[1][5], 'Report ready: check the PDF, then send it');
});

test('client report: a row without a Notion draft says so', () => {
  const { ctx, sheetValues, calls } = makeWorld({ checks: [HEAD, ['Not Checked', '', 'Athens', 'cafe', '', '', '', '', '', 'Lead', '', '', '']] });
  ctx.makeReportForRow();
  assert.match(sheetValues[1][5], /^Error: this row has no Notion draft yet/);
  assert.equal(calls.files.length, 0);
});

test('client report: a draft without the report title stops with a clear message', () => {
  const { ctx, sheetValues } = makeWorld({
    checks: [HEAD, ['X', '', 'Athens', 'cafe', '', 'Draft ready', 'https://www.notion.so/' + PAGE, '', '', 'Lead', '', '', '']],
    notionBlocks: { [PAGE]: { results: [blk('paragraph', 'Someone deleted the report')], has_more: false } }
  });
  ctx.makeReportForRow();
  assert.match(sheetValues[1][5], /could not find the report in the Notion draft/);
});

console.log(`\n${passed} tests passed`);
