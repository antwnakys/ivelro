/* IVELRO AI check machine.
   Type a business into the Google Sheet "IVELRO AI Check Machine", pick its row and choose
   IVELRO → Run AI check on this row. The script:
     1. reads the business's own website (what is true),
     2. asks Gemini the 5 questions of our free AI search check, in Greek and in English,
        once from memory and once with Google Search (what AI tools say),
     3. compares the two and drafts the report,
     4. adds it to Notion → Free AI Check Log (one row per check, the draft inside),
     5. writes the status and the Notion link back into the sheet.
   A person always reads the draft, adds ChatGPT/Perplexity screenshots and sends it.
   Never promise rankings or guaranteed results.

   Set up once (Handbook → "AI check machine"):
   - Script Properties: GEMINI_API_KEY (free key from aistudio.google.com) and NOTION_TOKEN
     (a Notion integration connected to the Free AI Check Log). Keys live only there,
     never in this file, the sheet or the repo.
   - Reload the sheet: the IVELRO menu appears.
   After changing this file, paste it into the sheet's Apps Script editor again. */

var CHECK_LOG_DB = '4300ece1787581e8b7a1c960a75511ab'; // Notion: Free AI Check Log
var MODEL = 'gemini-2.5-flash';                       // free tier; change here if Google renames it
var SHEET_NAME = 'Checks';
var COLS = { business: 1, website: 2, area: 3, type: 4, checkedBy: 5, status: 6, notion: 7, checkedOn: 8, summary: 9 };
var HEADERS = ['Business', 'Website', 'City / area', 'Type of business', 'Checked by', 'Status', 'Notion draft', 'Checked on', 'Summary'];
var PEOPLE = ['Iasonas', 'Konstantinos', 'Haris', 'Antonis', 'George'];
var MAX_SITE_CHARS = 14000;
var TIME_BUDGET_MS = 5 * 60 * 1000; // Apps Script stops at 6 minutes

var QUESTIONS = {
  en: [
    'What does {business} in {area} do?',
    'Is {business} open on Saturday? What are its opening hours?',
    'Where is {business} and how do I contact it?',
    'Which {type} would you recommend in {area}?',
    'What do customers say about {business}?'
  ],
  el: [
    'Τι κάνει η επιχείρηση {business} στην περιοχή {area};',
    'Είναι ανοιχτό το {business} το Σάββατο; Ποιο είναι το ωράριό του;',
    'Πού βρίσκεται το {business} και πώς μπορώ να επικοινωνήσω;',
    'Ποιο {type} θα μου πρότεινες στην περιοχή {area};',
    'Τι λένε οι πελάτες για το {business};'
  ]
};
var SHORT_Q = ['What they do', 'Opening hours', 'Location and contact', 'Recommended in the area?', 'Reviews'];

/* ---------- menu ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('IVELRO')
    .addItem('Run AI check on this row', 'runSelectedRow')
    .addItem('Run all rows without a status', 'runPendingRows')
    .addSeparator()
    .addItem('Set up the sheet (first time)', 'setUpSheet')
    .addItem('Test the keys', 'testKeys')
    .addToUi();
}

function setUpSheet() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0].setName(SHEET_NAME);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  sh.setFrozenRows(1);
  var rule = SpreadsheetApp.newDataValidation().requireValueInList(PEOPLE, true).setAllowInvalid(false).build();
  sh.getRange(2, COLS.checkedBy, 500, 1).setDataValidation(rule);
  [220, 240, 140, 160, 120, 200, 220, 110, 420].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  toast_('Ready. Fill in Business, Website, City / area, Type of business and Checked by, then IVELRO → Run AI check on this row.');
}

function testKeys() {
  var lines = [];
  try {
    var r = gemini_('Reply with the single word: ok', false);
    lines.push('Gemini: ' + (r.text.trim().slice(0, 20) || '(empty answer)'));
  } catch (e) { lines.push('Gemini: ' + e.message); }
  try {
    notion_('get', '/databases/' + CHECK_LOG_DB);
    lines.push('Notion: ok (Free AI Check Log is connected)');
  } catch (e) { lines.push('Notion: ' + e.message); }
  SpreadsheetApp.getUi().alert(lines.join('\n'));
}

function runSelectedRow() {
  var sh = sheet_();
  var row = sh.getActiveRange().getRow();
  if (row < 2) return toast_('Click a row with a business first.');
  runRow_(sh, row);
}

function runPendingRows() {
  var sh = sheet_();
  var start = Date.now();
  var last = sh.getLastRow();
  var done = 0;
  for (var row = 2; row <= last; row++) {
    var v = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
    if (!v[COLS.business - 1] || v[COLS.status - 1]) continue;
    if (Date.now() - start > TIME_BUDGET_MS - 90 * 1000) { toast_('Time is up for this run: run it again for the rest.'); break; }
    runRow_(sh, row);
    done++;
  }
  toast_(done ? done + ' check(s) done.' : 'No rows without a status.');
}

/* ---------- one check ---------- */

function runRow_(sh, row) {
  var v = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
  var input = {
    business: String(v[COLS.business - 1] || '').trim(),
    website: normaliseUrl_(v[COLS.website - 1]),
    area: String(v[COLS.area - 1] || 'Athens').trim(),
    type: String(v[COLS.type - 1] || 'business').trim(),
    checkedBy: PEOPLE.indexOf(v[COLS.checkedBy - 1]) >= 0 ? v[COLS.checkedBy - 1] : ''
  };
  if (!input.business) return toast_('Row ' + row + ' has no business name.');
  var status = sh.getRange(row, COLS.status);
  status.setValue('Running… (about 1–2 minutes)');
  SpreadsheetApp.flush();
  try {
    var result = runCheck(input);
    var page = saveToNotion_(input, result);
    sh.getRange(row, COLS.notion).setValue(page.url);
    sh.getRange(row, COLS.checkedOn).setValue(today_());
    sh.getRange(row, COLS.summary).setValue(result.analysis.summary || '');
    status.setValue('Draft ready: check it in Notion');
  } catch (e) {
    console.error(e);
    status.setValue('Error: ' + String(e.message || e).slice(0, 300));
  }
}

/* The whole check without the sheet or Notion, so it can be tested on its own. */
function runCheck(input) {
  var site = readWebsite_(input.website);
  var answers = {};
  ['en', 'el'].forEach(function (lang) {
    var qs = QUESTIONS[lang].map(function (q) { return fill_(q, input); });
    answers[lang] = {
      memory: parseAnswers_(gemini_(askPrompt_(qs, lang), false).text, qs.length),
      search: parseAnswers_(gemini_(askPrompt_(qs, lang), true).text, qs.length)
    };
  });
  answers.questions = { en: QUESTIONS.en.map(function (q) { return fill_(q, input); }), el: QUESTIONS.el.map(function (q) { return fill_(q, input); }) };
  var analysis = analyse_(input, site, answers);
  return { site: site, answers: answers, analysis: analysis };
}

function askPrompt_(questions, lang) {
  var intro = lang === 'el'
    ? 'Απάντησε σε κάθε ερώτηση όπως θα απαντούσες σε έναν απλό χρήστη, σύντομα (έως 80 λέξεις η καθεμία), στα ελληνικά. Αν δεν ξέρεις κάτι, πες το καθαρά.'
    : 'Answer each question the way you would answer an ordinary user, briefly (up to 80 words each), in English. If you do not know something, say so plainly.';
  var fmt = lang === 'el'
    ? 'Μορφή: ξεκίνα κάθε απάντηση με "### 1", "### 2" κ.λπ. σε δική του γραμμή.'
    : 'Format: start each answer with "### 1", "### 2" and so on, on its own line.';
  return intro + '\n' + fmt + '\n\n' + questions.map(function (q, i) { return (i + 1) + '. ' + q; }).join('\n');
}

/* Splits "### 1 … ### 2 …" into an array; anything missing becomes "(no answer)". */
function parseAnswers_(text, n) {
  var out = [];
  var parts = String(text || '').split(/^\s*#{2,4}\s*(\d+)[.):]?\s*/m);
  for (var i = 1; i + 1 < parts.length; i += 2) {
    var k = parseInt(parts[i], 10) - 1;
    if (k >= 0 && k < n && !out[k]) out[k] = parts[i + 1].trim();
  }
  for (var j = 0; j < n; j++) if (!out[j]) out[j] = '(no answer)';
  return out;
}

function analyse_(input, site, answers) {
  var block = function (lang, mode) {
    return answers[lang][mode].map(function (a, i) { return 'Q' + (i + 1) + ' (' + SHORT_Q[i] + '): ' + clip_(a, 900); }).join('\n');
  };
  var prompt = [
    'You help IVELRO, an Athens company that makes businesses clear and correct in AI search answers.',
    'Compare what AI answers say about a business with what its own website says. Be factual and careful:',
    'only call something wrong when the website clearly says otherwise; if the website does not say, call it "unclear".',
    'Never suggest guaranteed rankings. Write in plain English, short sentences.',
    '',
    'Business: ' + input.business + ' (' + input.type + ', ' + input.area + ')',
    'Website: ' + (input.website || 'none given'),
    'Website text (may be cut):',
    site.ok ? clip_(site.text, MAX_SITE_CHARS) : '(could not read the website: ' + site.error + ')',
    '',
    'A. Gemini from memory, English:', block('en', 'memory'),
    'B. Gemini with Google Search, English:', block('en', 'search'),
    'C. Gemini from memory, Greek:', block('el', 'memory'),
    'D. Gemini with Google Search, Greek:', block('el', 'search'),
    '',
    'Reply with JSON only, in this shape:',
    '{"facts":{"what":"","hours":"","address":"","phone":"","email":""},',
    ' "rows":[{"question":"What they do","memory":"right|wrong|missing|unclear","search":"right|wrong|missing|unclear","note":""}, … 5 rows in the order of the questions],',
    ' "mentioned":"Yes|Partly|No",',
    ' "problems":["…"],',
    ' "fixes":[{"fix":"…","why":"…"}],',
    ' "hook":"one sentence a caller can say on the phone about the most useful finding",',
    ' "summary":"two sentences for the team"}',
    'facts = what the website itself says ("" if it does not say). problems = 2 to 5 concrete issues. fixes = exactly 3, most important first.',
    '"mentioned" = whether the business itself appears in the recommendation answers (Q4).'
  ].join('\n');
  var raw = gemini_(prompt, false, true).text;
  return normaliseAnalysis_(parseJson_(raw));
}

function normaliseAnalysis_(a) {
  a = a || {};
  var ok = ['right', 'wrong', 'missing', 'unclear'];
  var rows = [];
  for (var i = 0; i < SHORT_Q.length; i++) {
    var r = (a.rows && a.rows[i]) || {};
    rows.push({
      question: SHORT_Q[i],
      memory: ok.indexOf(String(r.memory).toLowerCase()) >= 0 ? String(r.memory).toLowerCase() : 'unclear',
      search: ok.indexOf(String(r.search).toLowerCase()) >= 0 ? String(r.search).toLowerCase() : 'unclear',
      note: String(r.note || '')
    });
  }
  var mentioned = ['Yes', 'Partly', 'No'].indexOf(a.mentioned) >= 0 ? a.mentioned : '';
  var fixes = (a.fixes || []).slice(0, 3).map(function (f) {
    return typeof f === 'string' ? { fix: f, why: '' } : { fix: String(f.fix || ''), why: String(f.why || '') };
  });
  return {
    facts: a.facts || {},
    rows: rows,
    mentioned: mentioned,
    problems: (a.problems || []).slice(0, 5).map(String),
    fixes: fixes,
    hook: String(a.hook || ''),
    summary: String(a.summary || '')
  };
}

/* ---------- website ---------- */

function readWebsite_(url) {
  if (!url) return { ok: false, error: 'no website given', text: '' };
  try {
    var main = fetchText_(url);
    var text = main.text;
    var contact = findContactLink_(main.html, url);
    if (contact) {
      try { text += '\n\n[Contact page]\n' + fetchText_(contact).text; } catch (e) { /* the homepage is enough */ }
    }
    return { ok: true, text: clip_(text, MAX_SITE_CHARS), url: url };
  } catch (e) {
    return { ok: false, error: String(e.message || e).slice(0, 200), text: '' };
  }
}

function fetchText_(url) {
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': 'Mozilla/5.0 (IVELRO AI check)' } });
  if (res.getResponseCode() >= 400) throw new Error('website answered ' + res.getResponseCode());
  var html = res.getContentText();
  return { html: html, text: htmlToText_(html) };
}

function htmlToText_(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function findContactLink_(html, base) {
  var re = /href\s*=\s*["']([^"'#]+)["']/gi, m;
  while ((m = re.exec(html))) {
    if (/contact|epikoinon|επικοινων/i.test(m[1])) return absolute_(m[1], base);
  }
  return '';
}

function absolute_(href, base) {
  if (/^https?:\/\//i.test(href)) return href;
  if (/^(mailto|tel|javascript):/i.test(href)) return '';
  var origin = base.match(/^https?:\/\/[^/]+/i)[0];
  if (href.charAt(0) === '/') return origin + href;
  return base.replace(/[^/]*$/, '') + href;
}

/* ---------- Gemini ---------- */

function gemini_(prompt, withSearch, asJson) {
  var key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!key) throw new Error('GEMINI_API_KEY is missing in Script Properties');
  var body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.3 } };
  if (withSearch) body.tools = [{ google_search: {} }];
  if (asJson) body.generationConfig.responseMimeType = 'application/json';
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent';
  for (var attempt = 1; ; attempt++) {
    var res = UrlFetchApp.fetch(url, {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-goog-api-key': key }, payload: JSON.stringify(body)
    });
    var code = res.getResponseCode();
    if ((code === 429 || code >= 500) && attempt < 4) { Utilities.sleep(15000 * attempt); continue; }
    if (code >= 300) throw new Error('Gemini said ' + code + ': ' + res.getContentText().slice(0, 300));
    var data = JSON.parse(res.getContentText());
    var cand = (data.candidates || [])[0] || {};
    var text = ((cand.content || {}).parts || []).map(function (p) { return p.text || ''; }).join('');
    var sources = (((cand.groundingMetadata || {}).groundingChunks) || [])
      .map(function (c) { return c.web ? (c.web.title || c.web.uri) : ''; }).filter(String);
    return { text: text, sources: sources };
  }
}

function parseJson_(raw) {
  var s = String(raw || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(s); } catch (e) { /* fall through */ }
  var a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { /* fall through */ } }
  return {};
}

/* ---------- Notion ---------- */

function saveToNotion_(input, result) {
  var a = result.analysis;
  var notes = 'AI check machine draft (' + today_() + '). ' + (a.hook ? 'HOOK: ' + a.hook + ' ' : '') + (a.summary || '') +
    ' Gemini only: add ChatGPT/Perplexity screenshots by hand before sending.';
  var props = {
    'Business': { title: [{ text: { content: clip_(input.business, 200) } }] },
    'Checked on': { date: { start: today_() } },
    'Follow-up': { status: { name: 'Not yet' } },
    'Tools checked': { multi_select: [{ name: 'Gemini' }] },
    'Notes': { rich_text: [{ text: { content: clip_(notes, 1900) } }] }
  };
  if (input.website) props['Website'] = { url: input.website };
  if (input.checkedBy) props['Checked by'] = { select: { name: input.checkedBy } };
  if (a.mentioned) props['Mentioned by AI?'] = { select: { name: a.mentioned } };
  var blocks = reportBlocks(input, result);
  var page = notion_('post', '/pages', { parent: { database_id: CHECK_LOG_DB }, icon: { emoji: '🤖' }, properties: props, children: blocks.slice(0, 90) });
  for (var i = 90; i < blocks.length; i += 90) notion_('patch', '/blocks/' + page.id + '/children', { children: blocks.slice(i, i + 90) });
  return page;
}

/* The draft report, in Notion blocks, following Handbook → "Free AI search check: report template". */
function reportBlocks(input, result) {
  var a = result.analysis, ans = result.answers;
  var mark = { right: '✓ right', wrong: '✗ wrong', missing: '– missing', unclear: '? unclear' };
  var b = [];
  b.push(callout_('Draft made by the AI check machine on ' + today_() + '. Read every line against the answers below before sending. ' +
    'Only Gemini was asked: run ChatGPT and Perplexity by hand and add 2–3 screenshots. Never promise rankings.', '🤖', 'yellow_background'));
  if (a.hook) b.push(para_([txt_('Hook for the call: ', true), txt_(a.hook)]));
  if (!result.site.ok) b.push(para_([txt_('Could not read the website (' + result.site.error + '), so facts couldn\'t be compared. Check them by hand.', true)]));
  b.push(h_(1, 'Free AI search check: ' + input.business));
  b.push(para_([txt_('Prepared by IVELRO for {contact name} · ' + today_())]));
  b.push(h_(2, '1. What AI tools say about you today'));
  var rows = [['Question', 'Gemini', 'Gemini with Google Search', 'Note']];
  a.rows.forEach(function (r) { rows.push([r.question, mark[r.memory], mark[r.search], r.note]); });
  b.push(table_(rows));
  b.push(para_([txt_('(Add ChatGPT and Perplexity columns, and 2–3 screenshots of the most telling answers.)', false, true)]));
  b.push(h_(2, '2. What\'s wrong or missing'));
  (a.problems.length ? a.problems : ['{fill in}']).forEach(function (p) { b.push(bullet_(p)); });
  b.push(h_(2, '3. The 3 fixes that matter most'));
  (a.fixes.length ? a.fixes : [{ fix: '{fill in}', why: '' }]).forEach(function (f) {
    b.push(numbered_([txt_(f.fix, true)].concat(f.why ? [txt_(' – ' + f.why)] : [])));
  });
  b.push(para_([txt_('Some of these you can do yourself today. We\'re happy to explain how.')]));
  b.push(h_(2, '4. Next step'));
  b.push(para_([txt_('If you\'d like us to take care of it, AI Search Presence makes sure the information AI tools find about you is clear, correct and the same everywhere, and we check what they say every month. No one can guarantee what an AI tool will say; we make sure what it finds is right.')]));
  b.push(para_([txt_('Reply to this email or write to info@ivelro.com to book a 20-minute call.')]));
  b.push(para_([txt_('IVELRO · ivelro.com')]));
  b.push({ object: 'block', type: 'divider', divider: {} });
  b.push(h_(2, 'For the team: what the website says'));
  var f = a.facts || {};
  [['What they do', f.what], ['Hours', f.hours], ['Address', f.address], ['Phone', f.phone], ['Email', f.email]].forEach(function (x) {
    b.push(bullet_([txt_(x[0] + ': ', true), txt_(x[1] || 'not on the website')]));
  });
  b.push(h_(2, 'For the team: Gemini\'s answers word for word'));
  [['en', 'memory', 'English, from memory'], ['en', 'search', 'English, with Google Search'], ['el', 'memory', 'Greek, from memory'], ['el', 'search', 'Greek, with Google Search']]
    .forEach(function (x) {
      var kids = ans[x[0]][x[1]].map(function (t, i) { return para_([txt_(ans.questions[x[0]][i] + '\n', true), txt_(t)]); });
      b.push({ object: 'block', type: 'toggle', toggle: { rich_text: [txt_(x[2])], children: kids } });
    });
  return b;
}

function notion_(method, path, body) {
  var token = PropertiesService.getScriptProperties().getProperty('NOTION_TOKEN');
  if (!token) throw new Error('NOTION_TOKEN is missing in Script Properties');
  var opts = { method: method, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + token, 'Notion-Version': '2022-06-28' } };
  if (body) { opts.contentType = 'application/json'; opts.payload = JSON.stringify(body); }
  var res = UrlFetchApp.fetch('https://api.notion.com/v1' + path, opts);
  if (res.getResponseCode() >= 300) {
    var hint = res.getResponseCode() === 404 ? ' (connect the integration to the Free AI Check Log: ⋯ → Connections)' : '';
    throw new Error('Notion said ' + res.getResponseCode() + hint + ': ' + res.getContentText().slice(0, 300));
  }
  return JSON.parse(res.getContentText());
}

/* Notion blocks. Every text piece stays under Notion's 2,000-character limit. */
function txt_(s, bold, italic) {
  return { type: 'text', text: { content: clip_(String(s == null ? '' : s), 1900) }, annotations: { bold: !!bold, italic: !!italic } };
}
function rich_(x) { return typeof x === 'string' ? [txt_(x)] : x; }
function para_(r) { return { object: 'block', type: 'paragraph', paragraph: { rich_text: rich_(r) } }; }
function h_(n, s) { var t = 'heading_' + n, o = { object: 'block', type: t }; o[t] = { rich_text: [txt_(s)] }; return o; }
function bullet_(r) { return { object: 'block', type: 'bulleted_list_item', bulleted_list_item: { rich_text: rich_(r) } }; }
function numbered_(r) { return { object: 'block', type: 'numbered_list_item', numbered_list_item: { rich_text: rich_(r) } }; }
function callout_(s, emoji, color) { return { object: 'block', type: 'callout', callout: { rich_text: [txt_(s)], icon: { emoji: emoji }, color: color } }; }
function table_(rows) {
  return {
    object: 'block', type: 'table',
    table: {
      table_width: rows[0].length, has_column_header: true, has_row_header: false,
      children: rows.map(function (r) { return { object: 'block', type: 'table_row', table_row: { cells: r.map(function (c) { return [txt_(c)]; }) } }; })
    }
  };
}

/* ---------- small helpers ---------- */

function sheet_() {
  var ss = SpreadsheetApp.getActive();
  return ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
}
function fill_(q, input) { return q.replace(/\{business\}/g, input.business).replace(/\{area\}/g, input.area).replace(/\{type\}/g, input.type); }
function normaliseUrl_(u) { u = String(u || '').trim(); if (!u) return ''; return /^https?:\/\//i.test(u) ? u : 'https://' + u; }
function clip_(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
function today_() { return Utilities.formatDate(new Date(), 'Europe/Athens', 'yyyy-MM-dd'); }
function toast_(msg) { SpreadsheetApp.getActive().toast(msg, 'IVELRO', 8); }
