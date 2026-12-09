// Offline test for tools/ai-check/Code.gs: runs it in Node with fake Apps Script services,
// a fake website, a fake Gemini and a fake Notion. No keys, no network.
//   node tools/ai-check/test.mjs
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const code = readFileSync(new URL('./Code.gs', import.meta.url), 'utf8');

function makeWorld({ geminiFails = 0, siteDown = false, badJson = false } = {}) {
  const calls = { gemini: [], notion: [], fetched: [] };
  const sheetValues = [
    ['Business', 'Website', 'City / area', 'Type of business', 'Checked by', 'Status', 'Notion draft', 'Checked on', 'Summary'],
    ['Demo Physio Athens', 'demo-physio.example', 'Athens', 'physiotherapist', 'George', '', '', '', ''],
    ['', '', '', '', '', '', '', '', ''],
    ['Done Already', 'x.example', 'Athens', 'cafe', 'Haris', 'Draft ready', '', '', '']
  ];
  const range = (r, c, nr = 1, nc = 1) => ({
    getValues: () => sheetValues.slice(r - 1, r - 1 + nr).map(row => row.slice(c - 1, c - 1 + nc)),
    setValue: v => { sheetValues[r - 1][c - 1] = v; },
    setValues: v => { v.forEach((row, i) => row.forEach((x, j) => { (sheetValues[r - 1 + i] ||= [])[c - 1 + j] = x; })); return range(r, c, nr, nc); },
    setFontWeight: () => range(r, c, nr, nc),
    setDataValidation: () => {},
    getRow: () => r
  });
  const sheet = { getRange: range, getLastRow: () => sheetValues.length, getActiveRange: () => range(2, 1), setFrozenRows() {}, setColumnWidth() {} };
  let geminiLeft = geminiFails;
  const resp = (code, body) => ({ getResponseCode: () => code, getContentText: () => (typeof body === 'string' ? body : JSON.stringify(body)) });

  const UrlFetchApp = {
    fetch(url, opts = {}) {
      if (url.includes('generativelanguage.googleapis.com')) {
        const body = JSON.parse(opts.payload);
        calls.gemini.push({ url, body, key: opts.headers['x-goog-api-key'] });
        if (geminiLeft-- > 0) return resp(429, { error: 'quota' });
        const prompt = body.contents[0].parts[0].text;
        let text;
        if (body.generationConfig.responseMimeType === 'application/json') {
          text = badJson ? 'Sorry, here you go:\n```json\n{"mentioned":"Partly","rows":[{"memory":"WRONG","search":"right","note":"old hours"}],"problems":["Two different opening hours"],"fixes":["Pick one set of hours", {"fix":"Say Athens, Greece","why":"US clinics share the name"}],"hook":"Your site shows two opening hours.","summary":"Hours conflict."}\n```'
            : JSON.stringify({
              facts: { what: 'Physiotherapy', hours: 'Mon–Fri 15:00–21:00', address: 'Example St 1', phone: '210 000 0000', email: '' },
              rows: [1, 2, 3, 4, 5].map(i => ({ memory: i === 2 ? 'wrong' : 'right', search: i === 4 ? 'missing' : 'right', note: 'note ' + i })),
              mentioned: 'No', problems: ['p1', 'p2', 'p3'], fixes: [{ fix: 'f1', why: 'w1' }, { fix: 'f2', why: 'w2' }, { fix: 'f3', why: 'w3' }, { fix: 'f4', why: 'extra' }],
              hook: 'Gemini gives the wrong hours.', summary: 'Two sentences.'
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
        calls.notion.push({ url, method: opts.method, body: opts.payload ? JSON.parse(opts.payload) : null });
        if (opts.method === 'get') return resp(200, { id: 'db' });
        return resp(200, { id: 'page-123', url: 'https://www.notion.so/page-123' });
      }
      calls.fetched.push(url);
      if (siteDown) return resp(503, 'down');
      if (url.endsWith('/contact')) return resp(200, '<html><body><p>Call 210 000 0000</p><p>Example St 1</p></body></html>');
      return resp(200, '<html><head><style>.a{}</style><script>var x=1</script></head><body><h1>Demo Physio</h1><p>Mon&nbsp;–&nbsp;Fri 15:00–21:00</p><a href="/contact">Contact</a></body></html>');
    }
  };
  const ctx = {
    console, JSON, Date, Math, String, Array, Object, parseInt, Error,
    UrlFetchApp,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => ({ GEMINI_API_KEY: 'g-key', NOTION_TOKEN: 'n-key' })[k] || null }) },
    Utilities: { sleep() {}, formatDate: () => '2026-12-09' },
    SpreadsheetApp: {
      getActive: () => ({ getSheetByName: () => sheet, getSheets: () => [sheet], toast() {} }),
      getUi: () => ({ alert: m => { calls.alert = m; }, createMenu: () => ({ addItem() { return this; }, addSeparator() { return this; }, addToUi() {} }) }),
      flush() {},
      newDataValidation: () => ({ requireValueInList() { return this; }, setAllowInvalid() { return this; }, build: () => ({}) })
    }
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return { ctx, calls, sheetValues };
}

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok -', name); };

test('parseAnswers_ splits numbered answers and fills gaps', () => {
  const { ctx } = makeWorld();
  const out = ctx.parseAnswers_('intro\n### 1\nA one\n## 2) A two\n#### 4: A four', 5);
  assert.deepEqual(Array.from(out), ['A one', 'A two', '(no answer)', 'A four', '(no answer)']);
  assert.deepEqual(Array.from(ctx.parseAnswers_('', 2)), ['(no answer)', '(no answer)']);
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

test('a full check on a row: 5 Gemini calls, Notion page, sheet updated', () => {
  const { ctx, calls, sheetValues } = makeWorld();
  ctx.runSelectedRow();
  assert.equal(calls.gemini.length, 5, '2 languages × (memory + search) + analysis');
  assert.equal(calls.gemini.filter(c => c.body.tools).length, 2, 'two calls use Google Search');
  assert.ok(calls.gemini.every(c => c.key === 'g-key' && !c.url.includes('key=')), 'key goes in a header, not the URL');
  assert.deepEqual(calls.fetched, ['https://demo-physio.example', 'https://demo-physio.example/contact']);
  const analysisPrompt = calls.gemini[4].body.contents[0].parts[0].text;
  assert.match(analysisPrompt, /Mon – Fri 15:00–21:00/);
  assert.match(analysisPrompt, /\(no answer\)/, 'missing 5th answer reaches the analysis');
  assert.match(calls.gemini[2].body.contents[0].parts[0].text, /Τι κάνει η επιχείρηση Demo Physio Athens στην περιοχή Athens;/, 'Greek questions filled in');
  assert.match(calls.gemini[0].body.contents[0].parts[0].text, /4\. Which physiotherapist would you recommend in Athens\?/);

  const create = calls.notion.find(c => c.url.endsWith('/pages'));
  const p = create.body.properties;
  assert.equal(create.body.parent.database_id, '4300ece1787581e8b7a1c960a75511ab');
  assert.equal(p.Business.title[0].text.content, 'Demo Physio Athens');
  assert.equal(p['Checked by'].select.name, 'George');
  assert.equal(p['Mentioned by AI?'].select.name, 'No');
  assert.equal(p.Website.url, 'https://demo-physio.example');
  assert.deepEqual(p['Tools checked'].multi_select, [{ name: 'Gemini' }]);
  assert.match(p.Notes.rich_text[0].text.content, /HOOK: Gemini gives the wrong hours/);

  const blocks = create.body.children;
  assert.ok(blocks.length <= 90);
  const table = blocks.find(b => b.type === 'table');
  assert.equal(table.table.children.length, 6, 'header + 5 questions');
  assert.equal(table.table.children[2].table_row.cells[1][0].text.content, '✗ wrong');
  assert.equal(table.table.children[4].table_row.cells[2][0].text.content, '– missing');
  assert.equal(blocks.filter(b => b.type === 'numbered_list_item').length, 3, 'exactly 3 fixes');
  const all = JSON.stringify(blocks);
  assert.ok(!/guarantee(?!.*No one can guarantee)/.test(all.replace(/No one can guarantee what an AI tool will say/g, '')), 'no promises');
  // every text object under Notion's limit
  const texts = all.match(/"content":"((?:[^"\\]|\\.)*)"/g).map(s => JSON.parse(s.slice(10)));
  assert.ok(texts.every(t => t.length <= 2000));
  assert.equal(blocks.filter(b => b.type === 'toggle').length, 4);

  assert.equal(sheetValues[1][5], 'Draft ready: check it in Notion');
  assert.equal(sheetValues[1][6], 'https://www.notion.so/page-123');
  assert.equal(sheetValues[1][7], '2026-12-09');
  assert.equal(sheetValues[1][8], 'Two sentences.');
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
  const blocks = calls.notion.find(c => c.url.endsWith('/pages')).body.children;
  assert.match(JSON.stringify(blocks), /Could not read the website \(website answered 503\)/);
});

test('messy JSON from Gemini is tolerated and normalised', () => {
  const { ctx, calls } = makeWorld({ badJson: true });
  ctx.runSelectedRow();
  const create = calls.notion.find(c => c.url.endsWith('/pages'));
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
  assert.equal(calls.notion.filter(c => c.url.endsWith('/pages')).length, 1);
});

test('testKeys reports both services', () => {
  const { ctx, calls } = makeWorld();
  ctx.testKeys();
  assert.match(calls.alert, /Gemini: ok/);
  assert.match(calls.alert, /Notion: ok/);
});

console.log(`\n${passed} tests passed`);
