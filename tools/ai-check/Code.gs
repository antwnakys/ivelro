/* IVELRO AI check machine.
   One Google Sheet ("IVELRO AI Check Machine") that does five jobs:
     1. Free AI checks (tab Checks): type a business, choose IVELRO → Run AI check on this row.
        It reads the business's website (Gemini finds it if the row has none), asks Gemini our 5
        questions in Greek and English (from memory and with Google Search), compares, and drafts the report in Notion → Free AI Check
        Log, with a first email in Greek and English. Rows marked Purpose = Study only keep the
        numbers (for the study, no Notion page).
     2. Monthly reports for clients (tab Monitor): on the 1st of each month every active client is
        checked again; the score, the change since last month and a draft report go to Notion →
        AI Monitoring Reports, and a line goes to tab History.
     3. New clients: when a lead's Stage becomes "Client" in Notion → Clients & Leads, it makes the
        Drive folder, the Notion project, the tracker row, a Monitor row (AI Search Presence) and a
        welcome pack with the welcome email, then ticks "Onboarded". Checked every hour.
     Client reports: once a Notion draft has been read and fixed, IVELRO → Make client report turns
        its client part into an IVELRO-styled Google Doc and PDF in Drive → Free AI check reports.
     4. Proposals (tab Proposals): one row → a filled-in copy of the proposal template (Greek or
        English) in Drive → Proposals (Sales), and a PDF.
     5. The study (tab Study): all finished checks combined by sector, no business named, plus a
        draft write-up in Notion under IVELRO HQ.
   A person always reads every draft before anything goes to a client. Never promise rankings or
   guaranteed results.

   Set up once (Handbook → "AI check machine"):
   - Script Properties: GEMINI_API_KEY (free key from aistudio.google.com) and NOTION_TOKEN
     (a Notion integration connected to the whole IVELRO HQ page). Keys live only there,
     never in this file, the sheet or the repo.
   - Reload the sheet, then IVELRO → Set up the sheet, Test the keys, Switch on automatic jobs.
   After changing this file, paste it into the sheet's Apps Script editor again. */

var CHECK_LOG_DB = '4300ece1787581e8b7a1c960a75511ab'; // Notion: Free AI Check Log
var CLIENTS_DB = '4300ece1787581d69e7be4f04a4f0e7b';   // Notion: Clients & Leads
var PROJECTS_DB = '4300ece178758130b0f5e5a8465e6f8b';  // Notion: Projects
var MONITOR_DB = '4310ece1787581ecb6c9da2f02ba6988';   // Notion: AI Monitoring Reports
var HQ_PAGE = '4300ece1787581759c1ee363fa46e49d';      // Notion: IVELRO HQ (study drafts go here)
var CLIENTS_FOLDER = '1TvtUj87vHEeS0oSP7Pq4k1HWi7Ls1CBr';   // Drive: IVELRO → Clients (Sales)
var PROPOSALS_FOLDER = '15iZx6Mol5geTyMnhWKVyCOz0l2jCyz4H'; // Drive: IVELRO → Proposals (Sales)
var TRACKER_SHEET = '1H8dcdQS67kv-rY7MhNc7csP5JnND0sLbtBbEPrFqMqs'; // Client projects tracker
var REPORTS_FOLDER = '1IbG6A2_23hdFhydWyvATmWDFy5mWwzrJ'; // Drive: IVELRO → Free AI check reports (Sales)
var TEMPLATES = { EN: '1WsTjRf8Ary8y7K2UJcA5Mii5_V8xMWt0nbUp5hfzcC0', EL: '14nBKpDC8b5bXrZl8NCOTYlNAe-B9FQPwWPbAidXNRn8' };
var MODEL = 'gemini-3.5-flash-lite';                  // free tier; if Google retires it, set Script property GEMINI_MODEL
var TZ = 'Europe/Athens';
var SHEET_NAME = 'Checks';
var COLS = { business: 1, website: 2, area: 3, type: 4, checkedBy: 5, status: 6, notion: 7, checkedOn: 8, summary: 9, purpose: 10, score: 11, details: 12, report: 13 };
var HEADERS = ['Business', 'Website', 'City / area', 'Type of business', 'Checked by', 'Status', 'Notion draft', 'Checked on', 'Summary', 'Purpose', 'Score', 'Details', 'Client report'];
var TABS = {
  Monitor: ['Client', 'Website', 'City / area', 'Type of business', 'Owner', 'Language', 'Active', 'Last run', 'Score', 'Change', 'Notion report', 'Status'],
  History: ['Date', 'Client', 'Score', 'Mentioned by AI?', 'Right', 'Wrong', 'Missing', 'Unclear', 'Notion report', 'Details'],
  Proposals: ['Client', 'Contact person', 'Language', 'Prepared by', 'Item 1', 'Price 1 (€)', 'Item 2', 'Price 2 (€)', 'Discount %', 'Monthly option', 'Monthly (€)', 'Weeks', 'Status', 'Proposal doc', 'PDF'],
  Study: ['Sector', 'Businesses', 'Average score', 'Mentioned: Yes', 'Partly', 'No', 'Right %', 'Wrong %', 'Missing %', 'Unclear %', 'Weakest question'],
  Log: ['When', 'Client', 'What happened', 'Links']
};
var MON = { client: 1, website: 2, area: 3, type: 4, owner: 5, lang: 6, active: 7, lastRun: 8, score: 9, change: 10, notion: 11, status: 12 };
var PRO = { client: 1, contact: 2, lang: 3, by: 4, item1: 5, price1: 6, item2: 7, price2: 8, discount: 9, monthly: 10, monthlyPrice: 11, weeks: 12, status: 13, doc: 14, pdf: 15 };
var PEOPLE = ['Iasonas', 'Konstantinos', 'Haris', 'Antonis', 'George'];
var TEAM = {
  Iasonas: { full: 'Iasonas Parthenis', el: 'Ιάσονας', email: 'sales@ivelro.com' },
  Konstantinos: { full: 'Konstantinos Papailias', el: 'Κωνσταντίνος', email: 'marketing@ivelro.com' },
  Haris: { full: 'Haralampos Sakalis', el: 'Χάρης', email: 'design@ivelro.com' },
  Antonis: { full: 'Antonis Sigalas', el: 'Αντώνης', email: 'dev@ivelro.com' },
  George: { full: 'George Glykeas', el: 'Γιώργος', email: 'automation@ivelro.com' }
};
var CLIENT_SUBFOLDERS = ['Proposal & agreement', 'From the client', 'Delivered', 'Invoices'];
var MAX_SITE_CHARS = 14000;
var TIME_BUDGET_MS = 5 * 60 * 1000; // Apps Script stops at 6 minutes
var MIN_STUDY = 10;                 // finished checks needed before the study is built
var MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var MONTHS_EL = ['Ιανουάριος', 'Φεβρουάριος', 'Μάρτιος', 'Απρίλιος', 'Μάιος', 'Ιούνιος', 'Ιούλιος', 'Αύγουστος', 'Σεπτέμβριος', 'Οκτώβριος', 'Νοέμβριος', 'Δεκέμβριος'];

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

/* Client-facing words for the monthly report (team-only parts stay in English). */
var WORDS = {
  en: {
    questions: SHORT_Q,
    mark: { right: '✓ right', wrong: '✗ wrong', missing: '– missing', unclear: '? unclear', 'n/a': 'not checked' },
    cols: ['Question', 'Gemini', 'Gemini with Google Search', 'Note'],
    title: 'AI search report: {client}, {month}',
    score: 'Your IVELRO accuracy score this month: {score}/100',
    change: ' ({change} since last month)',
    scoreNote: 'The score is our own way of measuring how correct AI answers about you are. It is not a ranking.',
    changed: 'What changed since last month',
    first: 'This is the first monthly report. From next month, this section shows what changed.',
    same: 'The answers did not change this month.',
    now: 'What AI tools say about you now',
    fix: 'Still to fix',
    focus: 'What we focus on next month',
    close: 'Questions? Reply to this email or write to support@ivelro.com.',
    promise: 'No one can guarantee what an AI tool will say; we make sure what it finds about you is right.'
  },
  el: {
    questions: ['Τι κάνετε', 'Ωράριο', 'Τοποθεσία και επικοινωνία', 'Σας προτείνει στην περιοχή;', 'Κριτικές'],
    mark: { right: '✓ σωστό', wrong: '✗ λάθος', missing: '– λείπει', unclear: '? ασαφές', 'n/a': 'δεν ελέγχθηκε' },
    cols: ['Ερώτηση', 'Gemini', 'Gemini με Google Search', 'Σημείωση'],
    title: 'Αναφορά αναζήτησης AI: {client}, {month}',
    score: 'Ο δείκτης ακρίβειας IVELRO αυτόν τον μήνα: {score}/100',
    change: ' ({change} από τον προηγούμενο μήνα)',
    scoreNote: 'Ο δείκτης είναι δικός μας τρόπος να μετράμε πόσο σωστές είναι οι απαντήσεις των εργαλείων AI για εσάς. Δεν είναι κατάταξη.',
    changed: 'Τι άλλαξε από τον προηγούμενο μήνα',
    first: 'Αυτή είναι η πρώτη μηνιαία αναφορά. Από τον επόμενο μήνα, εδώ θα βλέπετε τι άλλαξε.',
    same: 'Οι απαντήσεις δεν άλλαξαν αυτόν τον μήνα.',
    now: 'Τι λένε σήμερα τα εργαλεία AI για εσάς',
    fix: 'Τι μένει να διορθωθεί',
    focus: 'Σε τι εστιάζουμε τον επόμενο μήνα',
    close: 'Για οποιαδήποτε ερώτηση, απαντήστε σε αυτό το email ή γράψτε μας στο support@ivelro.com.',
    promise: 'Κανείς δεν μπορεί να εγγυηθεί τι θα πει ένα εργαλείο AI· εμείς φροντίζουμε να βρίσκει σωστές πληροφορίες για εσάς.'
  }
};

/* ---------- menu ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('IVELRO')
    .addItem('Run AI check on this row', 'runSelectedRow')
    .addItem('Run all rows without a status', 'runPendingRows')
    .addItem('Make client report (Doc + PDF) from this row', 'makeReportForRow')
    .addSeparator()
    .addItem('Make proposal from this row (tab Proposals)', 'makeProposalForRow')
    .addItem('Make PDF of this proposal', 'makePdfForRow')
    .addSeparator()
    .addItem('Run monthly reports now (tab Monitor)', 'runMonthlyMonitoring')
    .addItem('Check for new clients now', 'checkNewClients')
    .addItem('Build the study from finished checks', 'buildStudy')
    .addSeparator()
    .addItem('Set up the sheet (first time)', 'setUpSheet')
    .addItem('Switch on automatic jobs', 'switchOnAutomaticJobs')
    .addItem('Test the keys', 'testKeys')
    .addToUi();
}

function setUpSheet() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0].setName(SHEET_NAME);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange(2, COLS.checkedBy, 500, 1).setDataValidation(list_(PEOPLE));
  sh.getRange(2, COLS.purpose, 500, 1).setDataValidation(list_(['Lead', 'Study']));
  [220, 240, 140, 160, 120, 200, 220, 110, 420, 80, 70, 120, 220].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  Object.keys(TABS).forEach(function (name) {
    var t = tab_(name);
    t.getRange(1, 1, 1, TABS[name].length).setValues([TABS[name]]).setFontWeight('bold');
    t.setFrozenRows(1);
  });
  var mon = tab_('Monitor');
  mon.getRange(2, MON.owner, 300, 1).setDataValidation(list_(PEOPLE));
  mon.getRange(2, MON.lang, 300, 1).setDataValidation(list_(['EL', 'EN']));
  mon.getRange(2, MON.active, 300, 1).setDataValidation(list_(['Yes', 'No']));
  var pro = tab_('Proposals');
  pro.getRange(2, PRO.lang, 300, 1).setDataValidation(list_(['EL', 'EN']));
  pro.getRange(2, PRO.by, 300, 1).setDataValidation(list_(PEOPLE));
  toast_('Ready. Next: IVELRO → Test the keys, then Switch on automatic jobs.');
}

/* Monthly reports on the 1st at about 09:00, new clients every hour. Safe to run again. */
function switchOnAutomaticJobs() {
  deleteTriggers_(['runMonthlyMonitoring', 'checkNewClients', 'continueMonitoring']);
  ScriptApp.newTrigger('runMonthlyMonitoring').timeBased().onMonthDay(1).atHour(9).inTimezone(TZ).create();
  ScriptApp.newTrigger('checkNewClients').timeBased().everyHours(1).create();
  toast_('On: monthly reports on the 1st of each month, and new clients every hour.');
}

function testKeys() {
  var lines = [];
  var tryLine = function (label, fn) {
    try { fn(); lines.push(label + ': ok'); } catch (e) { lines.push(label + ': ' + String(e.message || e).slice(0, 200)); }
  };
  try {
    var r = gemini_('Reply with the single word: ok', false);
    lines.push('Gemini: ' + (r.text.trim().slice(0, 20) || '(empty answer)'));
  } catch (e) { lines.push('Gemini: ' + e.message); }
  try {
    gemini_('Reply with the single word: ok', true);
    PropertiesService.getScriptProperties().deleteProperty('GEMINI_SEARCH');
    lines.push('Gemini with Google Search: ok');
  } catch (e) {
    if (e.quota === 'search') {
      PropertiesService.getScriptProperties().setProperty('GEMINI_SEARCH', 'off');
      lines.push('Gemini with Google Search: not on the free tier. Checks run without it (that is fine).');
    } else lines.push('Gemini with Google Search: ' + e.message);
  }
  tryLine('Notion, Free AI Check Log', function () { notion_('get', '/databases/' + CHECK_LOG_DB); });
  tryLine('Notion, Clients & Leads', function () { notion_('get', '/databases/' + CLIENTS_DB); });
  tryLine('Notion, Projects', function () { notion_('get', '/databases/' + PROJECTS_DB); });
  tryLine('Notion, AI Monitoring Reports', function () { notion_('get', '/databases/' + MONITOR_DB); });
  tryLine('Notion, IVELRO HQ', function () { notion_('get', '/pages/' + HQ_PAGE); });
  tryLine('Drive, Clients folder', function () { DriveApp.getFolderById(CLIENTS_FOLDER).getName(); });
  tryLine('Drive, Proposals folder', function () { DriveApp.getFolderById(PROPOSALS_FOLDER).getName(); });
  tryLine('Drive, Free AI check reports folder', function () { DriveApp.getFolderById(REPORTS_FOLDER).getName(); });
  tryLine('Drive, proposal templates', function () { DriveApp.getFileById(TEMPLATES.EN).getName(); DriveApp.getFileById(TEMPLATES.EL).getName(); });
  tryLine('Client projects tracker', function () { trackerSheet_(); });
  SpreadsheetApp.getUi().alert(lines.join('\n'));
}

/* ---------- 1. free AI checks ---------- */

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
    var err = runRow_(sh, row);
    if (err && (err.busy || err.quota === 'day')) { toast_(err.message); return; }
    done++;
  }
  toast_(done ? done + ' check(s) done.' : 'No rows without a status.');
}

function runRow_(sh, row) {
  var v = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
  var input = {
    business: String(v[COLS.business - 1] || '').trim(),
    website: normaliseUrl_(v[COLS.website - 1]),
    area: String(v[COLS.area - 1] || 'Athens').trim(),
    type: String(v[COLS.type - 1] || 'business').trim(),
    checkedBy: PEOPLE.indexOf(v[COLS.checkedBy - 1]) >= 0 ? v[COLS.checkedBy - 1] : '',
    lang: 'en'
  };
  var study = String(v[COLS.purpose - 1] || '').trim().toLowerCase() === 'study';
  if (!input.business) return toast_('Row ' + row + ' has no business name.');
  var status = sh.getRange(row, COLS.status);
  status.setValue('Running… (about 1–2 minutes)');
  SpreadsheetApp.flush();
  try {
    var result = runCheck(input);
    var a = result.analysis;
    if (input.websiteFound) sh.getRange(row, COLS.website).setValue(input.website);
    if (!study) {
      var page = saveToNotion_(input, result);
      sh.getRange(row, COLS.notion).setValue(page.url);
    }
    sh.getRange(row, COLS.checkedOn).setValue(today_());
    sh.getRange(row, COLS.summary).setValue(a.summary || '');
    sh.getRange(row, COLS.score).setValue(score_(a.rows));
    sh.getRange(row, COLS.details).setValue(details_(a));
    status.setValue(study ? 'Done (study)' : 'Draft ready: check it in Notion');
  } catch (e) {
    console.error(e);
    // Gemini busy: leave Status empty, so the next "Run all rows without a status" tries this row again.
    status.setValue(e.busy ? '' : 'Error: ' + String(e.message || e).slice(0, 300));
    return e;
  }
}

/* The whole check without the sheet or Notion, so it can be tested on its own. */
function runCheck(input) {
  if (!input.website) {
    input.website = findWebsite_(input);
    input.websiteFound = !!input.website;
  }
  var site = readWebsite_(input.website);
  var answers = {};
  ['en', 'el'].forEach(function (lang) {
    var qs = QUESTIONS[lang].map(function (q) { return fill_(q, input); });
    answers[lang] = {
      memory: parseAnswers_(gemini_(askPrompt_(qs, lang), false).text, qs.length),
      search: (function (t) { return t === null ? null : parseAnswers_(t, qs.length); })(askWithSearch_(askPrompt_(qs, lang)))
    };
  });
  answers.questions = { en: QUESTIONS.en.map(function (q) { return fill_(q, input); }), el: QUESTIONS.el.map(function (q) { return fill_(q, input); }) };
  answers.noSearch = !answers.en.search || !answers.el.search;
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

/* No website in the row: one Gemini search for the business's own site. Directories, booking sites
   and social media don't count. The row shows what was found, so a person can check it. */
var NOT_OWN_SITE = /booking\.|tripadvisor|expedia|hotels\.com|trip\.com|airbnb|doctoranytime|whatclinic|xo\.gr|vrisko|legal500|chambers\.com|facebook|instagram|linkedin|google\.|youtube|wikipedia|yelp|timeout\.com|michelin/i;
function findWebsite_(input) {
  var text = askWithSearch_('What is the official website of "' + input.business + '" (' + input.type + ') in ' + input.area + ', Greece? ' +
    'Reply with the full URL of the business\'s own website only, or the single word none. Not a directory, booking site or social media page.');
  if (text === null) return '';
  var urls = String(text).match(/https?:\/\/[^\s)\]"'<>,]+/gi) || [];
  for (var i = 0; i < urls.length; i++) {
    var u = urls[i].replace(/[.;]+$/, '');
    if (!NOT_OWN_SITE.test(u) && !/vertexaisearch/i.test(u)) return u;
  }
  return '';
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
    if (!answers[lang][mode]) return '(not checked: Google Search is not available)';
    return answers[lang][mode].map(function (a, i) { return 'Q' + (i + 1) + ' (' + SHORT_Q[i] + '): ' + clip_(a, 900); }).join('\n');
  };
  var language = input.lang === 'el'
    ? 'Write "note", "problems", "fixes" and "summary" in natural Greek (the client reads them), short sentences.'
    : 'Write in plain English, short sentences.';
  var prompt = [
    'You help IVELRO, an Athens company that makes businesses clear and correct in AI search answers.',
    'Compare what AI answers say about a business with what its own website says. Be factual and careful:',
    'only call something wrong when the AI states something different from what the website clearly says; if the AI says it does not know',
    'or gives nothing, that is "missing" (not wrong); if the website does not say either, call it "unclear".',
    'Never suggest guaranteed rankings. ' + language,
    '',
    'Business: ' + input.business + ' (' + input.type + ', ' + input.area + ')',
    'Website: ' + (input.website || 'none given'),
    'Website text (may be cut):',
    site.ok ? clip_(site.text, MAX_SITE_CHARS) : '(could not read the website: ' + site.error + '. This may be our own mistake, such as a wrong address, so do not mention the website, an error or a broken site in "hook", "hook_el", "problems" or "fixes"; judge only what Gemini knew.)',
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
    ' "hook":"one or two short sentences in English, past tense, about what Gemini did in this test, speaking to the owner (you, your), e.g. It knew you are a dental practice in Kolonaki, but not your address on Solonos Street or that you open on Saturdays. When we asked it for a dentist in Kolonaki, it didn\'t name you. Use one or two concrete details from the website; say what it got right if anything; no greeting, no question; never claim effects we did not see (such as clients cannot find you); never say currently or lacks memory",',
    ' "hook_el":"the same in simple, natural Greek, past tense, speaking to the owner (εσείς); Gemini is neuter (το Gemini, Δεν ήξερε…); no greeting",',
    ' "summary":"two sentences for the team"}',
    'facts = what the website itself says ("" if it does not say). problems = 2 to 5 concrete issues. fixes = exactly 3, most important first.',
    '"mentioned" = whether the business itself appears in the recommendation answers (Q4).',
    answers.noSearch ? 'B and D were not checked: set every "search" to "n/a" and judge only A and C.' : ''
  ].join('\n');
  // A reply that isn't the JSON asked for would give an empty draft that looks finished: try once more, then stop with an error.
  for (var attempt = 0; attempt < 2; attempt++) {
    var parsed = parseJson_(gemini_(prompt, false, true).text);
    if (parsed && Array.isArray(parsed.rows) && parsed.rows.length) return normaliseAnalysis_(parsed, answers.noSearch);
  }
  throw new Error('Gemini\'s comparison came back empty twice. Clear this row\'s Status and run it again later.');
}

function normaliseAnalysis_(a, noSearch) {
  a = a || {};
  var ok = ['right', 'wrong', 'missing', 'unclear'];
  var rows = [];
  for (var i = 0; i < SHORT_Q.length; i++) {
    var r = (a.rows && a.rows[i]) || {};
    rows.push({
      question: SHORT_Q[i],
      memory: ok.indexOf(String(r.memory).toLowerCase()) >= 0 ? String(r.memory).toLowerCase() : 'unclear',
      search: noSearch ? 'n/a' : ok.indexOf(String(r.search).toLowerCase()) >= 0 ? String(r.search).toLowerCase() : 'unclear',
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
    hookEl: String(a.hook_el || ''),
    summary: String(a.summary || '')
  };
}

/* IVELRO's own accuracy score, 0–100: each of the 10 answers (5 questions × memory/search)
   counts 1 if right, ½ if unclear, 0 if wrong or missing; answers not checked ("n/a") don't count.
   Not a ranking. */
function score_(rows) {
  var pts = { right: 1, unclear: 0.5, wrong: 0, missing: 0 }, total = 0, n = 0;
  rows.forEach(function (r) { ['memory', 'search'].forEach(function (k) { if (pts.hasOwnProperty(r[k])) { total += pts[r[k]]; n++; } }); });
  return n ? Math.round(total / n * 100) : 0;
}

function counts_(rows) {
  var c = { right: 0, wrong: 0, missing: 0, unclear: 0 };
  rows.forEach(function (r) { ['memory', 'search'].forEach(function (k) { if (c.hasOwnProperty(r[k])) c[r[k]]++; }); });
  return c;
}

/* What the sheet keeps of a check, for the history and the study (no answers, no names). */
function details_(a) {
  return JSON.stringify({ rows: a.rows.map(function (r) { return [r.memory, r.search]; }), mentioned: a.mentioned, problems: a.problems });
}

function readDetails_(s) {
  var d = parseJson_(s);
  if (!d.rows || d.rows.length !== SHORT_Q.length) return null;
  d.rows = d.rows.map(function (x) { return { memory: x[0], search: x[1] }; });
  d.problems = d.problems || [];
  return d;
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
  var model = PropertiesService.getScriptProperties().getProperty('GEMINI_MODEL') || MODEL;
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
  for (var attempt = 1; ; attempt++) {
    var res = UrlFetchApp.fetch(url, {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-goog-api-key': key }, payload: JSON.stringify(body)
    });
    var code = res.getResponseCode();
    var raw = code >= 300 ? res.getContentText() : '';
    if (code === 429 && withSearch && NO_FREE_SEARCH.test(raw)) throw quotaError_('search', true);
    if (code === 429 && /PerDay/i.test(raw)) throw quotaError_('day', true);
    if ((code === 429 || code >= 500) && attempt < 4) { Utilities.sleep(15000 * attempt); continue; }
    if (code === 429 && withSearch) throw quotaError_('search', false);
    if (code === 503 || code === 502 || code === 504) {
      var busy = new Error('Gemini is busy right now (on Google\'s side). Run it again in a few minutes.');
      busy.busy = true;
      throw busy;
    }
    if (code >= 300) throw new Error('Gemini said ' + code + ': ' + raw.slice(0, 300));
    var data = JSON.parse(res.getContentText());
    var cand = (data.candidates || [])[0] || {};
    var text = ((cand.content || {}).parts || []).map(function (p) { return p.text || ''; }).join('');
    var sources = (((cand.groundingMetadata || {}).groundingChunks) || [])
      .map(function (c) { return c.web ? (c.web.title || c.web.uri) : ''; }).filter(String);
    return { text: text, sources: sources };
  }
}

/* Google gives no Google Search in Gemini on the free tier for newer models (429, quota 0).
   The check then carries on without it: those answers show as "not checked". */
var NO_FREE_SEARCH = /limit:\s*0|"quotaValue"\s*:\s*"0"|free[_ ]?tier|billing|not available/i;
var SEARCH_OFF = false;
function quotaError_(kind, lasting) {
  var e = new Error(kind === 'day'
    ? 'Gemini\'s free daily limit is used up. Run the rest tomorrow.'
    : 'Gemini with Google Search is not available on the free tier.');
  e.quota = kind;
  e.lasting = lasting;
  return e;
}
function searchOff_() {
  return SEARCH_OFF || PropertiesService.getScriptProperties().getProperty('GEMINI_SEARCH') === 'off';
}
/* A Gemini call with Google Search, or null when search isn't available (then switched off). */
function askWithSearch_(prompt) {
  if (searchOff_()) return null;
  try { return gemini_(prompt, true).text; } catch (e) {
    if (e.quota !== 'search') throw e;
    SEARCH_OFF = true;
    if (e.lasting) PropertiesService.getScriptProperties().setProperty('GEMINI_SEARCH', 'off');
    return null;
  }
}

function parseJson_(raw) {
  var s = String(raw || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(s); } catch (e) { /* fall through */ }
  var a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch (e) { /* fall through */ } }
  return {};
}

/* ---------- Notion: the free check draft ---------- */

function saveToNotion_(input, result) {
  var a = result.analysis;
  var notes = 'AI check machine draft (' + today_() + '). Score ' + score_(a.rows) + '/100. ' + (a.hook ? 'HOOK: ' + a.hook + ' ' : '') + (a.summary || '') +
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
  return createPage_({ database_id: CHECK_LOG_DB }, props, reportBlocks(input, result), '🤖');
}

/* The draft report, in Notion blocks, following Handbook → "Free AI search check: report template". */
function reportBlocks(input, result) {
  var a = result.analysis;
  var b = [];
  b.push(callout_('Draft made by the AI check machine on ' + today_() + '. Read every line against the answers below before sending. ' +
    'Only Gemini was asked: run ChatGPT and Perplexity by hand and add 2–3 screenshots. Never promise rankings.', '🤖', 'yellow_background'));
  if (a.hook) b.push(para_([txt_('Hook for the call: ', true), txt_(a.hook)]));
  if (input.websiteFound) b.push(para_([txt_('No website was given, so Gemini searched for it and found ' + input.website + '. Check that it is theirs.', true)]));
  if (!result.site.ok) b.push(para_([txt_('Could not read the website (' + result.site.error + '), so facts couldn\'t be compared. Check them by hand.', true)]));
  b.push(h_(1, 'Free AI search check: ' + input.business));
  b.push(para_([txt_('Prepared by IVELRO for {contact name} · ' + today_())]));
  b.push(h_(2, '1. What AI tools say about you today'));
  b.push(answersTable_(a, WORDS.en));
  b.push(para_([txt_('(Add ChatGPT and Perplexity columns, and 2–3 screenshots of the most telling answers.)', false, true)]));
  b.push(h_(2, '2. What\'s wrong or missing'));
  (a.problems.length ? a.problems : ['{fill in}']).forEach(function (p) { b.push(bullet_(p)); });
  b.push(h_(2, '3. The 3 fixes that matter most'));
  fixBlocks_(a).forEach(function (x) { b.push(x); });
  b.push(para_([txt_('Some of these you can do yourself today. We\'re happy to explain how.')]));
  b.push(h_(2, '4. Next step'));
  b.push(para_([txt_('If you\'d like us to take care of it, AI Search Presence makes sure the information AI tools find about you is clear, correct and the same everywhere, and we check what they say every month. No one can guarantee what an AI tool will say; we make sure what it finds is right.')]));
  b.push(para_([txt_('Reply to this email or write to info@ivelro.com to book a 20-minute call.')]));
  b.push(para_([txt_('IVELRO · ivelro.com')]));
  b.push({ object: 'block', type: 'divider', divider: {} });
  b.push(h_(2, 'For the team: first email (check it, then send it from your own address)'));
  b.push(para_([txt_('Short, no attachment: offer the free report and send it only if they say yes. Score ' + score_(a.rows) + '/100 (IVELRO\'s own measure, never call it a ranking).', false, true)]));
  [['el', 'Greek'], ['en', 'English']].forEach(function (x) {
    var m = firstEmail_(input, a, x[0]);
    b.push(toggle_('First email in ' + x[1], [para_([txt_('Subject: ', true), txt_(m.subject)]), para_(m.body)]));
  });
  teamBlocks_(result).forEach(function (x) { b.push(x); });
  return b;
}

/* The first email to a lead, in Greek or English, signed by whoever ran the check. */
function firstEmail_(input, a, lang) {
  var p = TEAM[input.checkedBy] || { full: '{your name}', el: '{το όνομά σας}', email: 'info@ivelro.com' };
  if (lang === 'el') {
    return {
      subject: 'Τι απαντά το Gemini όταν ρωτάμε για εσάς',
      body: [
        'Καλησπέρα σας,', '',
        'Ονομάζομαι ' + p.el + ' και είμαι από την IVELRO, μια εταιρεία στην Αθήνα που βοηθά τις επιχειρήσεις να εμφανίζονται σωστά στις απαντήσεις των εργαλείων AI (ChatGPT, Gemini, AI Overviews της Google).', '',
        'Αυτή την εβδομάδα κάναμε στο Gemini πέντε απλές ερωτήσεις που θα έκανε ένας πελάτης για εσάς. ' + (a.hookEl || 'Σε αρκετές δεν είχε σωστή ή πλήρη απάντηση.'), '',
        'Έχουμε συγκεντρώσει τα ευρήματα σε μια σύντομη, δωρεάν αναφορά με 3 πρακτικές διορθώσεις. Θέλετε να σας τη στείλω; Δεν υπάρχει καμία δέσμευση.', '',
        'Κανείς δεν μπορεί να εγγυηθεί τι θα πει ένα εργαλείο AI· εμείς φροντίζουμε να βρίσκει σωστές πληροφορίες για εσάς.', '',
        'Με εκτίμηση,', p.full, 'IVELRO · ' + p.email + ' · ivelro.com'
      ].join('\n')
    };
  }
  return {
    subject: 'What Gemini says about ' + input.business,
    body: [
      'Hello,', '',
      'I\'m ' + p.full.split(' ')[0] + ' from IVELRO, an Athens company that helps businesses appear correctly in the answers of AI tools (ChatGPT, Gemini, Google\'s AI Overviews).', '',
      'This week we asked Gemini five simple questions a customer might ask about you. ' + (a.hook || 'Several answers were wrong or incomplete.'), '',
      'We\'ve put what we found into a short, free report with 3 practical fixes. Would you like me to send it? There\'s no obligation.', '',
      'No one can guarantee what an AI tool will say; we make sure what it finds about you is right.', '',
      'Kind regards,', p.full, 'IVELRO · ' + p.email + ' · ivelro.com'
    ].join('\n')
  };
}

function answersTable_(a, w) {
  var rows = [w.cols];
  a.rows.forEach(function (r, i) { rows.push([w.questions[i], w.mark[r.memory], w.mark[r.search], r.note]); });
  return table_(rows);
}

function fixBlocks_(a) {
  return (a.fixes.length ? a.fixes : [{ fix: '{fill in}', why: '' }]).map(function (f) {
    return numbered_([txt_(f.fix, true)].concat(f.why ? [txt_(' – ' + f.why)] : []));
  });
}

/* Team-only blocks: what the website says and Gemini's answers word for word. */
function teamBlocks_(result) {
  var a = result.analysis, ans = result.answers, b = [];
  b.push({ object: 'block', type: 'divider', divider: {} });
  b.push(h_(2, 'For the team: what the website says'));
  var f = a.facts || {};
  [['What they do', f.what], ['Hours', f.hours], ['Address', f.address], ['Phone', f.phone], ['Email', f.email]].forEach(function (x) {
    b.push(bullet_([txt_(x[0] + ': ', true), txt_(x[1] || 'not on the website')]));
  });
  b.push(h_(2, 'For the team: Gemini\'s answers word for word'));
  [['en', 'memory', 'English, from memory'], ['en', 'search', 'English, with Google Search'], ['el', 'memory', 'Greek, from memory'], ['el', 'search', 'Greek, with Google Search']]
    .forEach(function (x) {
      if (!ans[x[0]][x[1]]) return;
      b.push(toggle_(x[2], ans[x[0]][x[1]].map(function (t, i) { return para_([txt_(ans.questions[x[0]][i] + '\n', true), txt_(t)]); })));
    });
  return b;
}

/* ---------- 2. monthly reports for clients ---------- */

function runMonthlyMonitoring() {
  var sh = tab_('Monitor');
  var start = Date.now(), month = today_().slice(0, 7), done = 0, failed = 0, left = 0;
  for (var row = 2; row <= sh.getLastRow(); row++) {
    var v = sh.getRange(row, 1, 1, TABS.Monitor.length).getValues()[0];
    if (!String(v[MON.client - 1] || '').trim() || String(v[MON.active - 1]).trim() === 'No') continue;
    if (day_(v[MON.lastRun - 1]).slice(0, 7) === month) continue;
    if (Date.now() - start > TIME_BUDGET_MS - 120 * 1000) { left++; continue; }
    if (monitorRow_(sh, row, v)) done++; else failed++;
  }
  if (left) {
    deleteTriggers_(['continueMonitoring']);
    ScriptApp.newTrigger('continueMonitoring').timeBased().after(60 * 1000).create();
  }
  var msg = done + ' monthly report(s) ready in Notion → AI Monitoring Reports' + (failed ? ', ' + failed + ' failed (see Status)' : '') +
    (left ? ', ' + left + ' more in a minute' : '') + '.';
  if (done || failed) log_('', msg, '');
  toast_(msg);
}

function continueMonitoring() {
  deleteTriggers_(['continueMonitoring']);
  runMonthlyMonitoring();
}

function monitorRow_(sh, row, v) {
  var input = {
    business: String(v[MON.client - 1]).trim(),
    website: normaliseUrl_(v[MON.website - 1]),
    area: String(v[MON.area - 1] || 'Athens').trim(),
    type: String(v[MON.type - 1] || 'business').trim(),
    owner: PEOPLE.indexOf(v[MON.owner - 1]) >= 0 ? v[MON.owner - 1] : '',
    lang: String(v[MON.lang - 1] || 'EL').trim().toUpperCase() === 'EN' ? 'en' : 'el'
  };
  var status = sh.getRange(row, MON.status);
  status.setValue('Running…');
  SpreadsheetApp.flush();
  try {
    var result = runCheck(input);
    if (input.websiteFound) sh.getRange(row, MON.website).setValue(input.website);
    var a = result.analysis, score = score_(a.rows);
    var prev = lastHistory_(input.business);
    var change = prev ? score - prev.score : null;
    var page = saveMonitorReport_(input, result, prev);
    var c = counts_(a.rows);
    tab_('History').appendRow([today_(), input.business, score, a.mentioned, c.right, c.wrong, c.missing, c.unclear, page.url, details_(a)]);
    sh.getRange(row, MON.lastRun).setValue(today_());
    sh.getRange(row, MON.score).setValue(score);
    sh.getRange(row, MON.change).setValue(change === null ? 'first report' : signed_(change));
    sh.getRange(row, MON.notion).setValue(page.url);
    status.setValue('Draft ready: check it in Notion');
    return true;
  } catch (e) {
    console.error(e);
    status.setValue('Error: ' + String(e.message || e).slice(0, 300));
    return false;
  }
}

/* The client's newest line in History (score and answers), or null for a first report. */
function lastHistory_(client) {
  var sh = tab_('History'), last = sh.getLastRow(), best = null;
  if (last < 2) return null;
  var rows = sh.getRange(2, 1, last - 1, TABS.History.length).getValues();
  rows.forEach(function (r) {
    if (String(r[1]).trim().toLowerCase() !== client.toLowerCase()) return;
    var d = readDetails_(r[9]);
    if (d) best = { date: day_(r[0]), score: Number(r[2]) || 0, rows: d.rows };
  });
  return best;
}

function saveMonitorReport_(input, result, prev) {
  var a = result.analysis, score = score_(a.rows), w = WORDS[input.lang];
  var t = today_(), m = parseInt(t.slice(5, 7), 10) - 1;
  var month = (input.lang === 'el' ? MONTHS_EL : MONTHS_EN)[m] + ' ' + t.slice(0, 4);
  var props = {
    'Report': { title: [{ text: { content: clip_(input.business + ' – ' + MONTHS_EN[m] + ' ' + t.slice(0, 4), 200) } }] },
    'Client': { rich_text: [{ text: { content: clip_(input.business, 200) } }] },
    'Month': { date: { start: t.slice(0, 7) + '-01' } },
    'Score': { number: score },
    'Status': { select: { name: 'Draft' } }
  };
  if (prev) props['Change'] = { number: score - prev.score };
  if (a.mentioned) props['Mentioned by AI?'] = { select: { name: a.mentioned } };
  if (input.owner) props['Owner'] = { select: { name: input.owner } };

  var b = [];
  b.push(callout_('Draft made by the AI check machine on ' + t + '. Read it against the answers at the bottom, fix anything odd, then send it to the client ' +
    'and set Status to Sent. Only Gemini was asked. Never call the score a ranking, never promise results.', '🤖', 'yellow_background'));
  b.push(h_(1, fillWords_(w.title, { client: input.business, month: month })));
  b.push(para_([txt_(fillWords_(w.score, { score: score }) + (prev ? fillWords_(w.change, { change: signed_(score - prev.score) }) : ''), true)]));
  b.push(para_([txt_(w.scoreNote, false, true)]));
  b.push(h_(2, w.changed));
  if (!prev) b.push(para_(w.first));
  else {
    var changes = [];
    a.rows.forEach(function (r, i) {
      ['memory', 'search'].forEach(function (k) {
        var before = prev.rows[i][k];
        if (before === r[k]) return;
        var tool = k === 'memory' ? 'Gemini' : w.cols[2];
        changes.push(w.questions[i] + ' (' + tool + '): ' + w.mark[before] + ' → ' + w.mark[r[k]]);
      });
    });
    if (changes.length) changes.forEach(function (c) { b.push(bullet_(c)); }); else b.push(para_(w.same));
  }
  b.push(h_(2, w.now));
  b.push(answersTable_(a, w));
  b.push(h_(2, w.fix));
  (a.problems.length ? a.problems : ['{fill in}']).forEach(function (p) { b.push(bullet_(p)); });
  b.push(h_(2, w.focus));
  fixBlocks_(a).forEach(function (x) { b.push(x); });
  b.push(para_(w.close));
  b.push(para_([txt_(w.promise, false, true)]));
  b.push(para_('IVELRO · ivelro.com'));
  teamBlocks_(result).forEach(function (x) { b.push(x); });
  return createPage_({ database_id: MONITOR_DB }, props, b, '📈');
}

/* ---------- 3. new clients ---------- */

/* Every lead in Notion with Stage = Client and Onboarded not ticked gets its welcome pack. */
function checkNewClients() {
  var res = notion_('post', '/databases/' + CLIENTS_DB + '/query', {
    filter: { and: [{ property: 'Stage', status: { equals: 'Client' } }, { property: 'Onboarded', checkbox: { equals: false } }] },
    page_size: 20
  });
  var start = Date.now(), done = [];
  (res.results || []).forEach(function (page) {
    if (Date.now() - start > TIME_BUDGET_MS - 60 * 1000) return;
    var name = prop_(page, 'Company') || 'New client';
    try { onboard_(page); done.push(name); } catch (e) {
      console.error(e);
      log_(name, 'Onboarding failed: ' + String(e.message || e).slice(0, 300), '');
    }
  });
  toast_(done.length ? 'Welcome pack made for: ' + done.join(', ') : 'No new clients.');
}

function onboard_(page) {
  var c = {
    name: prop_(page, 'Company') || 'New client',
    contact: prop_(page, 'Contact person'),
    email: prop_(page, 'Email'),
    phone: prop_(page, 'Phone'),
    website: prop_(page, 'Website'),
    owner: prop_(page, 'Owner'),
    industry: prop_(page, 'Industry'),
    services: prop_(page, 'Interested in') || [],
    monthly: prop_(page, 'Est. value €/month'),
    projects: prop_(page, 'Projects') || []
  };
  var did = [];
  var folder = clientFolder_(c.name);
  did.push('Drive folder');
  var projectUrl = '';
  if (!c.projects.length) {
    var project = createPage_({ database_id: PROJECTS_DB }, projectProps_(c, page.id, folder.getUrl()), projectChecklist_(c), '📁');
    projectUrl = project.url;
    did.push('Notion project');
  }
  if (addTrackerRow_(c)) did.push('tracker row');
  if (c.services.indexOf('AI Search Presence') >= 0 && addMonitorRow_(c)) did.push('Monitor row');
  notion_('patch', '/blocks/' + page.id + '/children', { children: welcomeBlocks_(c, folder.getUrl(), projectUrl) });
  notion_('patch', '/pages/' + page.id, {
    properties: {
      'Onboarded': { checkbox: true },
      'Next step': { rich_text: [txt_('Send the welcome email and book the discovery call (welcome pack on this page)')] }
    }
  });
  log_(c.name, 'Welcome pack: ' + did.join(', '), [folder.getUrl(), projectUrl, page.url].filter(String).join(' '));
}

/* Drive → Clients (Sales) → <client>, with the usual subfolders. Reuses a folder of the same name. */
function clientFolder_(name) {
  var parent = DriveApp.getFolderById(CLIENTS_FOLDER);
  var it = parent.getFoldersByName(name);
  var folder = it.hasNext() ? it.next() : parent.createFolder(name);
  CLIENT_SUBFOLDERS.forEach(function (s) { if (!folder.getFoldersByName(s).hasNext()) folder.createFolder(s); });
  return folder;
}

function projectProps_(c, leadId, folderUrl) {
  var props = {
    'Project': { title: [{ text: { content: clip_(c.name + (c.services.length === 1 ? ' – ' + c.services[0] : ''), 200) } }] },
    'Client': { relation: [{ id: leadId }] },
    'Stage': { status: { name: 'Signed' } },
    'Start': { date: { start: today_() } },
    'Drive folder': { url: folderUrl },
    'Notes': { rich_text: [txt_('Made by the AI check machine when the lead became a client. Services: ' + (c.services.join(', ') || 'not set'))] }
  };
  if (c.services.length === 1) props['Service'] = { select: { name: c.services[0] } };
  if (PEOPLE.indexOf(c.owner) >= 0) props['Lead'] = { select: { name: c.owner } };
  return props;
}

function projectChecklist_(c) {
  var b = [h_(2, 'Start checklist')];
  ['Welcome email sent (draft on the client\'s page in Clients & Leads)',
    'Folder for ' + c.name + ' made in support@ (Ivelro Mail → Settings → Labels → Folder)',
    'Signed proposal saved in Drive → ' + c.name + ' → Proposal & agreement',
    'First invoice (50%) sent',
    'Discovery call booked',
    '"Πελάτης: Τι χρειαζόμαστε από εσάς" sent to the client',
    'Price, go-live date and support package filled in on this page and in the tracker']
    .forEach(function (s) { b.push(todo_(s)); });
  if (c.services.indexOf('AI Search Presence') >= 0) b.push(todo_('Client is in the AI check machine → Monitor (added automatically): check the website and Owner'));
  b.push(para_([txt_('Stages: Handbook → How we deliver a project.', false, true)]));
  return b;
}

/* One row in the Client projects tracker (tab Clients), matched by column name. Skips duplicates. */
function addTrackerRow_(c) {
  var sh = trackerSheet_();
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  var bi = head.indexOf('Business');
  if (bi < 0) throw new Error('the tracker has no Business column');
  if (sh.getLastRow() > 1) {
    var names = sh.getRange(2, bi + 1, sh.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < names.length; i++) if (String(names[i][0]).trim().toLowerCase() === c.name.toLowerCase()) return false;
  }
  var values = {
    'ID': Utilities.getUuid().slice(0, 8),
    'Business': c.name,
    'Industry': c.industry || '',
    'Contact person': c.contact || '',
    'Phone': c.phone || '',
    'Email': c.email || '',
    'Service': c.services.length > 1 ? 'Several services' : (c.services[0] || ''),
    'Stage': 'Signed',
    'Next step': 'Welcome email and discovery call',
    'Responsible': c.owner || '',
    'Start date': today_(),
    'Client website': c.website || '',
    'Monthly fee (€)': c.monthly === null || c.monthly === undefined ? '' : c.monthly,
    'Notes': 'Added by the AI check machine from Notion',
    'Last updated': fmt_(new Date(), "yyyy-MM-dd'T'HH:mm")
  };
  sh.appendRow(head.map(function (h) { return values.hasOwnProperty(h) ? values[h] : ''; }));
  return true;
}

function addMonitorRow_(c) {
  var sh = tab_('Monitor');
  for (var row = 2; row <= sh.getLastRow(); row++) {
    if (String(sh.getRange(row, MON.client).getValues()[0][0]).trim().toLowerCase() === c.name.toLowerCase()) return false;
  }
  var type = { 'Clinic / health': 'clinic', 'Law / accounting': 'law or accounting firm', 'Hospitality': 'hotel', 'Retail': 'shop', 'Engineering': 'engineering firm' }[c.industry] || 'business';
  sh.appendRow([c.name, c.website || '', 'Athens', type, PEOPLE.indexOf(c.owner) >= 0 ? c.owner : '', 'EL', 'Yes', '', '', '', '', 'Check City / area and Type of business']);
  return true;
}

function welcomeBlocks_(c, folderUrl, projectUrl) {
  var p = TEAM[c.owner] || { full: '{your name}', el: '{το όνομά σας}', email: 'info@ivelro.com' };
  var hello = c.contact ? c.contact.split(' ')[0] : '';
  var el = [
    'Καλησπέρα σας' + (hello ? ' ' + hello : '') + ',', '',
    'Σας ευχαριστούμε που μας εμπιστευτήκατε. Ξεκινάμε!', '',
    'Τα επόμενα βήματα:',
    '1. Κλείνουμε ένα σύντομο τηλεφώνημα γνωριμίας (30 λεπτά) για να δούμε μαζί τι χρειάζεστε. Ποιες μέρες και ώρες σας βολεύουν αυτή την εβδομάδα;',
    '2. Θα σας στείλουμε μια σύντομη λίστα με όσα θα χρειαστούμε από εσάς.',
    '3. Για οποιαδήποτε απορία ή βοήθεια, γράψτε μας στο support@ivelro.com.', '',
    'Μην στέλνετε ποτέ κωδικούς πρόσβασης με email. Όταν χρειαστούμε πρόσβαση κάπου, θα σας δείξουμε έναν ασφαλή τρόπο.', '',
    'Με εκτίμηση,', p.full, 'IVELRO · ' + p.email + ' · ivelro.com'
  ].join('\n');
  var en = [
    'Hello' + (hello ? ' ' + hello : '') + ',', '',
    'Thank you for choosing IVELRO. We\'re ready to start!', '',
    'Next steps:',
    '1. A short discovery call (30 minutes) to go through what you need. Which days and times suit you this week?',
    '2. We\'ll send you a short list of what we need from you.',
    '3. For any question or help, write to support@ivelro.com.', '',
    'Please never send passwords by email. When we need access to something, we\'ll show you a safe way to share it.', '',
    'Kind regards,', p.full, 'IVELRO · ' + p.email + ' · ivelro.com'
  ].join('\n');
  var links = [txt_('Drive folder', false, false, folderUrl)];
  if (projectUrl) links.push(txt_(' · '), txt_('Notion project', false, false, projectUrl));
  return [
    { object: 'block', type: 'divider', divider: {} },
    h_(2, 'Welcome pack (made ' + today_() + ')'),
    para_(links),
    todo_('Make a folder for ' + c.name + ' in support@ (Ivelro Mail → Settings → Labels → Folder)'),
    todo_('Send the welcome email below from your own address'),
    todo_('Share the doc "Πελάτης: Τι χρειαζόμαστε από εσάς" (Drive → IVELRO)'),
    todo_('Book the discovery call'),
    toggle_('Welcome email in Greek', [para_([txt_('Subject: ', true), txt_('Καλώς ήρθατε στην IVELRO')]), para_(el)]),
    toggle_('Welcome email in English', [para_([txt_('Subject: ', true), txt_('Welcome to IVELRO')]), para_(en)])
  ];
}

/* ---------- 4. proposals ---------- */

function makeProposalForRow() {
  var sh = tab_('Proposals');
  var row = activeRow_(sh);
  if (!row) return toast_('Open the Proposals tab and click a row first.');
  var status = sh.getRange(row, PRO.status);
  try {
    var v = sh.getRange(row, 1, 1, TABS.Proposals.length).getValues()[0];
    var doc = makeProposal(proposalInput_(v));
    sh.getRange(row, PRO.doc).setValue(doc.url);
    status.setValue('Doc ready: fill in the rest in [brackets], then Make PDF');
  } catch (e) {
    console.error(e);
    status.setValue('Error: ' + String(e.message || e).slice(0, 300));
  }
}

function makePdfForRow() {
  var sh = tab_('Proposals');
  var row = activeRow_(sh);
  if (!row) return toast_('Open the Proposals tab and click a row first.');
  var url = String(sh.getRange(row, PRO.doc).getValues()[0][0] || '');
  var id = (url.match(/\/d\/([\w-]+)/) || [])[1];
  if (!id) return toast_('Make the proposal doc first.');
  var file = DriveApp.getFileById(id);
  var pdf = DriveApp.getFolderById(PROPOSALS_FOLDER).createFile(file.getAs('application/pdf')).setName(file.getName() + '.pdf');
  sh.getRange(row, PRO.pdf).setValue(pdf.getUrl());
  sh.getRange(row, PRO.status).setValue('PDF ready');
}

function proposalInput_(v) {
  var num = function (x) { var n = parseFloat(String(x).replace(',', '.').replace(/[^\d.]/g, '')); return isNaN(n) ? 0 : n; };
  var p = {
    client: String(v[PRO.client - 1] || '').trim(),
    contact: String(v[PRO.contact - 1] || '').trim(),
    lang: String(v[PRO.lang - 1] || 'EL').trim().toUpperCase() === 'EN' ? 'EN' : 'EL',
    by: PEOPLE.indexOf(v[PRO.by - 1]) >= 0 ? v[PRO.by - 1] : '',
    item1: String(v[PRO.item1 - 1] || '').trim(), price1: num(v[PRO.price1 - 1]),
    item2: String(v[PRO.item2 - 1] || '').trim(), price2: num(v[PRO.price2 - 1]),
    discount: num(v[PRO.discount - 1]),
    monthly: String(v[PRO.monthly - 1] || '').trim(), monthlyPrice: num(v[PRO.monthlyPrice - 1]),
    weeks: Math.max(1, Math.round(num(v[PRO.weeks - 1]) || 4))
  };
  if (!p.client) throw new Error('fill in Client');
  if (!p.item1 || !p.price1) throw new Error('fill in Item 1 and Price 1');
  return p;
}

/* Copies the Greek or English template into Proposals (Sales) and fills in what the row says. */
function makeProposal(p) {
  var el = p.lang === 'EL';
  var person = TEAM[p.by];
  var sub = p.price1 + (p.item2 ? p.price2 : 0);
  var off = p.discount ? Math.round(sub * p.discount / 100) : 0;
  var name = (el ? 'Πρόταση – ' : 'Proposal – ') + p.client + ' – ' + today_();
  var copy = DriveApp.getFileById(TEMPLATES[p.lang]).makeCopy(name, DriveApp.getFolderById(PROPOSALS_FOLDER));
  var doc = DocumentApp.openById(copy.getId());
  var body = doc.getBody();
  var T = el ? {
    title: 'Πρότυπο Πρότασης IVELRO', newTitle: 'Πρόταση IVELRO', howto: 'Αντιγράψτε το για κάθε νέο πελάτη',
    client: '[Όνομα πελάτη]', both: '[Επωνυμία, υπεύθυνος επικοινωνίας]', date: '[ΗΗ/ΜΜ/ΕΕΕΕ]', you: '[Το όνομά σας]',
    valid: '[Ημερομηνία, 30 ημέρες από σήμερα]', validLine: 'ισχύει έως [ημερομηνία]', validWord: 'ισχύει έως ',
    weeks: '[Χ]', step: '[Ημερομηνία]', week: 'Εβδομάδα ',
    item1: '[Υπηρεσία από τον τιμοκατάλογο, π.χ. Πακέτο αυτοματοποιήσεων (έως 3 συνδεδεμένες ροές)]',
    item2: '[Επιπλέον, π.χ. Ενσωμάτωση AI]', discountRow: 'Έκπτωση πρώτων πελατών', monthlyRow: 'Προαιρετικά:',
    monthly: '[Υποστήριξη αυτοματοποιήσεων]', contactYou: '[το όνομά σας]', phone: ' ή [τηλέφωνο]'
  } : {
    title: 'IVELRO Proposal Template', newTitle: 'IVELRO Proposal', howto: 'Copy this doc for each new client',
    client: '[Client name]', both: '[Business name, contact person]', date: '[DD/MM/YYYY]', you: '[Your name]',
    valid: '[Date, 30 days from today]', validLine: 'valid until [date]', validWord: 'valid until ',
    weeks: '[X]', step: '[Date]', week: 'Week ',
    item1: '[Service from the price list, e.g. Automation package (up to 3 connected workflows)]',
    item2: '[Extra, e.g. AI integration]', discountRow: 'First-client discount', monthlyRow: 'Optional:',
    monthly: '[Automation support]', contactYou: '[your name]', phone: ' or [phone]'
  };
  var validUntil = fmt_(new Date(Date.now() + 30 * 864e5), 'dd/MM/yyyy');
  removeParagraphWith_(body, T.howto);
  if (!p.item2) removeRowWith_(body, T.item2);
  if (!off) removeRowWith_(body, T.discountRow);
  if (!p.monthly) removeRowWith_(body, T.monthlyRow);
  // the four timeline rows: about a quarter of the time each
  [Math.max(1, Math.round(p.weeks * 0.2)), Math.max(1, Math.round(p.weeks * 0.4)), Math.max(1, p.weeks - 1), p.weeks].forEach(function (wk) {
    var r = body.findText(re_(T.step));
    if (r) r.getElement().asText().replaceText(re_(T.step), T.week + wk);
  });
  var pairs = [
    [T.title, T.newTitle], [T.client, p.client], [T.both, p.contact ? p.client + ', ' + p.contact : p.client],
    [T.date, fmt_(new Date(), 'dd/MM/yyyy')], [T.you, person ? person.full : T.you], [T.valid, validUntil],
    [T.validLine, T.validWord + validUntil], [T.weeks, String(p.weeks)],
    [T.item1, p.item1], ['[400]', money_(p.price1)], [T.item2, p.item2], ['[350]', money_(p.price2)],
    ['[20]', money_(p.discount)], ['[150]', money_(off)], ['[600]', money_(sub - off)],
    [T.monthly, p.monthly], ['[25]', money_(p.monthlyPrice)]
  ];
  if (person) pairs.push([T.contactYou, person.full], ['[email]', person.email], [T.phone, '']);
  pairs.forEach(function (x) { if (x[1] !== undefined) body.replaceText(re_(x[0]), x[1]); });
  doc.saveAndClose();
  return { id: copy.getId(), url: copy.getUrl() };
}

function removeRowWith_(body, text) {
  var r = body.findText(re_(text));
  if (!r) return;
  var el = r.getElement();
  while (el && el.getType() !== DocumentApp.ElementType.TABLE_ROW) el = el.getParent();
  if (el) el.removeFromParent();
}

function removeParagraphWith_(body, text) {
  var r = body.findText(re_(text));
  if (!r) return;
  var el = r.getElement();
  while (el && el.getType() !== DocumentApp.ElementType.PARAGRAPH) el = el.getParent();
  if (el) el.removeFromParent();
}

/* ---------- client reports (Doc + PDF from the checked Notion draft) ---------- */

/* Reads the row's Notion draft as the team left it (their edits count), takes the client part
   (from the "Free AI search check" title down to the first divider) and lays it out in a Google Doc
   in IVELRO's black and white, plus a PDF, in Drive → Free AI check reports (Sales). */
function makeReportForRow() {
  var sh = sheet_();
  var row = sh.getActiveRange().getRow();
  if (row < 2) return toast_('Click the row of a checked business first.');
  var v = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
  var status = sh.getRange(row, COLS.status);
  try {
    var id = notionId_(v[COLS.notion - 1]);
    if (!id) throw new Error('this row has no Notion draft yet: run the check first');
    var r = makeReport(id, String(v[COLS.business - 1] || '').trim());
    sh.getRange(row, COLS.report).setValue(r.pdfUrl);
    status.setValue('Report ready: check the PDF, then send it');
  } catch (e) {
    console.error(e);
    status.setValue('Error: ' + String(e.message || e).slice(0, 300));
  }
}

function makeReport(pageId, business) {
  var blocks = clientBlocks_(notionChildren_(pageId));
  if (!blocks.length) throw new Error('could not find the report in the Notion draft (it starts at the "Free AI search check" title)');
  var name = 'Free AI search check – ' + business + ' – ' + today_();
  var doc = DocumentApp.create(name);
  var body = doc.getBody();
  body.setMarginTop(56).setMarginBottom(56).setMarginLeft(64).setMarginRight(64);
  var brand = body.appendParagraph('I V E L R O');
  brand.editAsText().setFontSize(10).setBold(true).setForegroundColor('#0a0a0a');
  blocks.forEach(function (b) { appendBlock_(body, b, business); });
  var foot = body.appendParagraph('IVELRO · ivelro.com · info@ivelro.com');
  foot.editAsText().setFontSize(9).setForegroundColor('#737373');
  var first = body.getChild(0);
  if (first.getType() === DocumentApp.ElementType.PARAGRAPH && !first.asParagraph().getText()) first.asParagraph().removeFromParent();
  body.editAsText().setFontFamily('Jost');
  doc.saveAndClose();
  var folder = DriveApp.getFolderById(REPORTS_FOLDER);
  var file = DriveApp.getFileById(doc.getId());
  file.moveTo(folder);
  var pdf = folder.createFile(file.getAs('application/pdf')).setName(name + '.pdf');
  return { docUrl: file.getUrl(), pdfUrl: pdf.getUrl() };
}

/* All child blocks of a Notion block, page by page; tables get their rows. */
function notionChildren_(id) {
  var out = [], cursor = '';
  do {
    var res = notion_('get', '/blocks/' + id + '/children?page_size=100' + (cursor ? '&start_cursor=' + cursor : ''));
    (res.results || []).forEach(function (b) {
      if (b.type === 'table' && b.has_children) b.rows = notionChildren_(b.id);
      out.push(b);
    });
    cursor = res.has_more ? res.next_cursor : '';
  } while (cursor);
  return out;
}

/* The part a client sees: from the first heading 1 to the first divider, without notes for the team. */
function clientBlocks_(blocks) {
  var start = -1;
  for (var i = 0; i < blocks.length; i++) if (blocks[i].type === 'heading_1') { start = i; break; }
  if (start < 0) return [];
  var out = [];
  for (var j = start; j < blocks.length && blocks[j].type !== 'divider'; j++) {
    var t = plain_((blocks[j][blocks[j].type] || {}).rich_text);
    if (/^\((Add|Πρόσθεσε)/.test(t)) continue; // the reminder to add ChatGPT screenshots
    out.push(blocks[j]);
  }
  return out;
}

function appendBlock_(body, b, business) {
  var data = b[b.type] || {};
  var runs = (data.rich_text || []).map(function (r) {
    return { text: String(r.plain_text || (r.text && r.text.content) || '').replace(/\{contact name\}/g, business),
             bold: !!(r.annotations && r.annotations.bold), italic: !!(r.annotations && r.annotations.italic) };
  });
  var H = DocumentApp.ParagraphHeading;
  if (b.type === 'table') {
    var cells = (b.rows || []).map(function (r) {
      return ((r.table_row || {}).cells || []).map(function (c) { return plain_(c); });
    });
    if (!cells.length) return;
    var table = body.appendTable(cells);
    table.setBorderColor('#d4d4d4');
    for (var c = 0; c < cells[0].length; c++) table.getRow(0).getCell(c).editAsText().setBold(true);
    return;
  }
  var p;
  if (b.type === 'heading_1') p = body.appendParagraph('').setHeading(H.HEADING1);
  else if (b.type === 'heading_2') p = body.appendParagraph('').setHeading(H.HEADING2);
  else if (b.type === 'heading_3') p = body.appendParagraph('').setHeading(H.HEADING3);
  else if (b.type === 'bulleted_list_item') p = body.appendListItem('').setGlyphType(DocumentApp.GlyphType.BULLET);
  else if (b.type === 'numbered_list_item') p = body.appendListItem('').setGlyphType(DocumentApp.GlyphType.NUMBER);
  else if (b.type === 'paragraph') p = body.appendParagraph('');
  else return; // callouts, toggles and the rest are for the team
  runs.forEach(function (r) {
    if (!r.text) return;
    var t = p.appendText(r.text);
    t.setBold(r.bold).setItalic(r.italic);
  });
  p.editAsText().setForegroundColor('#0a0a0a');
}

function plain_(rich) {
  return (rich || []).map(function (r) { return r.plain_text || (r.text && r.text.content) || ''; }).join('');
}

function notionId_(url) {
  var m = String(url || '').replace(/-/g, '').match(/([0-9a-f]{32})(?:\?|$)/i);
  return m ? m[1] : '';
}

/* ---------- 5. the study ---------- */

var SECTORS = [
  ['Hotels and stays', /hotel|ξενοδοχ|apartment|suites|rooms|hostel|stay/i],
  ['Dental clinics', /dent|οδοντ|oral/i],
  ['Physiotherapy', /physio|φυσικοθερ|rehab/i],
  ['Other health', /clinic|doctor|medical|ιατρ|κλινικ|health|dermatolog|eye|ophthalm/i],
  ['Pilates and fitness', /pilates|gym|fitness|yoga|γυμναστ/i],
  ['Law firms', /law|lawyer|legal|δικηγ/i],
  ['Accountants', /account|tax|λογιστ|φοροτεχν/i]
];
function sector_(type) {
  for (var i = 0; i < SECTORS.length; i++) if (SECTORS[i][1].test(type)) return SECTORS[i][0];
  return 'Other businesses';
}

/* Combines every finished check (Lead and Study rows) by sector. No business is ever named. */
function buildStudy() {
  var sh = sheet_(), last = sh.getLastRow();
  var data = last > 1 ? sh.getRange(2, 1, last - 1, HEADERS.length).getValues() : [];
  var items = [];
  data.forEach(function (v) {
    var d = readDetails_(v[COLS.details - 1]);
    if (!d) return;
    items.push({ name: String(v[COLS.business - 1]), site: String(v[COLS.website - 1] || ''), sector: sector_(String(v[COLS.type - 1] || '')), day: day_(v[COLS.checkedOn - 1]), d: d });
  });
  if (items.length < MIN_STUDY) return toast_('The study needs at least ' + MIN_STUDY + ' finished checks; there are ' + items.length + '.');
  var groups = {};
  items.forEach(function (it) { (groups[it.sector] = groups[it.sector] || []).push(it); });
  var sectors = Object.keys(groups).sort().map(function (s) { return summarise_(s, groups[s]); });
  var all = summarise_('All businesses', items);
  var table = sectors.concat([all]);

  var st = tab_('Study');
  st.clear();
  st.getRange(1, 1, 1, TABS.Study.length).setValues([TABS.Study]).setFontWeight('bold');
  st.getRange(2, 1, table.length, TABS.Study.length).setValues(table.map(function (x) {
    return [x.sector, x.n, x.avg, x.yes, x.partly, x.no, x.pct.right, x.pct.wrong, x.pct.missing, x.pct.unclear, x.weakest];
  }));

  var days = items.map(function (it) { return it.day; }).filter(String).sort();
  var themes = studyThemes_(items, table);
  var t = today_(), m = parseInt(t.slice(5, 7), 10) - 1;
  var title = 'Study draft: How AI tools describe Athens businesses (' + MONTHS_EN[m] + ' ' + t.slice(0, 4) + ')';
  var page = createPage_({ page_id: HQ_PAGE }, { title: { title: [{ text: { content: title } }] } }, studyBlocks_(all, table, themes, days), '🔎');
  log_('', 'Study built from ' + items.length + ' checks', page.url);
  toast_('Study ready: tab Study and Notion → IVELRO HQ.');
  return page;
}

function summarise_(sector, list) {
  var c = { right: 0, wrong: 0, missing: 0, unclear: 0 }, ment = { Yes: 0, Partly: 0, No: 0 }, total = 0, perQ = [0, 0, 0, 0, 0], perQn = [0, 0, 0, 0, 0];
  list.forEach(function (it) {
    total += score_(it.d.rows);
    var k = counts_(it.d.rows);
    Object.keys(c).forEach(function (x) { c[x] += k[x] || 0; });
    if (ment.hasOwnProperty(it.d.mentioned)) ment[it.d.mentioned]++;
    it.d.rows.forEach(function (r, i) {
      ['memory', 'search'].forEach(function (x) {
        if (!c.hasOwnProperty(r[x])) return;
        perQn[i]++;
        if (r[x] === 'wrong' || r[x] === 'missing') perQ[i]++;
      });
    });
  });
  var cells = Math.max(1, c.right + c.wrong + c.missing + c.unclear);
  var qpct = function (i) { return perQn[i] ? Math.round(perQ[i] / perQn[i] * 100) : 0; };
  var pct = {};
  Object.keys(c).forEach(function (x) { pct[x] = Math.round(c[x] / cells * 100); });
  var rates = SHORT_Q.map(function (q, i) { return qpct(i); });
  var worst = rates.indexOf(Math.max.apply(null, rates));
  return {
    sector: sector, n: list.length, avg: Math.round(total / list.length),
    yes: ment.Yes, partly: ment.Partly, no: ment.No, pct: pct, rates: rates,
    weakest: SHORT_Q[worst] + ' (' + rates[worst] + '% wrong or missing)'
  };
}

/* One Gemini call for the patterns, fed only numbers and problems with every name and web address removed
   (any checked business, not only the row's own: a problem can mention a competitor). */
function studyThemes_(items, table) {
  var clean = function (s) { return items.reduce(function (acc, it) { return anonymise_(acc, it); }, String(s || '')); };
  var problems = items.map(function (it) { return it.sector + ': ' + it.d.problems.map(clean).join(' | '); }).join('\n');
  var numbers = table.map(function (x) {
    return x.sector + ': ' + x.n + ' businesses, average score ' + x.avg + '/100, mentioned when AI recommends businesses: Yes ' + x.yes + ', Partly ' + x.partly + ', No ' + x.no +
      ', answers right ' + x.pct.right + '%, wrong ' + x.pct.wrong + '%, missing ' + x.pct.missing + '%, unclear ' + x.pct.unclear + '%, weakest: ' + x.weakest;
  }).join('\n');
  var prompt = [
    'You help IVELRO, an Athens company, write up a small study of how AI tools (Gemini) describe Athens businesses.',
    'Rules: never name or hint at any business; use only the numbers given; never promise rankings or results; plain words, short sentences;',
    'the score is IVELRO\'s own accuracy measure (right answers out of 10 per business), not a ranking.',
    '', 'Numbers per sector:', numbers, '', 'Problems found (one line per business, names removed):', clip_(problems, 20000), '',
    'Reply with JSON only:',
    '{"headline_en":"","headline_el":"","findings_en":["3 to 5 key findings with numbers"],',
    ' "themes":[{"title":"","detail":""}],',
    ' "advice_en":["4 to 6 things any business can do itself"],',
    ' "instagram_el":["6 short carousel slides in natural Greek, first one a hook"],',
    ' "instagram_en":["the same 6 slides in English"],',
    ' "press_en":"one paragraph a journalist could quote"}'
  ].join('\n');
  var t = parseJson_(gemini_(prompt, false, true).text);
  var list = function (x) { return (x || []).map(function (s) { return typeof s === 'string' ? s : JSON.stringify(s); }); };
  return {
    headlineEn: clean(t.headline_en), headlineEl: clean(t.headline_el),
    findings: list(t.findings_en).map(clean),
    themes: (t.themes || []).map(function (x) { return { title: clean(x.title), detail: clean(x.detail) }; }),
    advice: list(t.advice_en).map(clean),
    instaEl: list(t.instagram_el).map(clean), instaEn: list(t.instagram_en).map(clean),
    press: clean(t.press_en)
  };
}

function anonymise_(s, it) {
  var out = String(s);
  var words = [it.name].concat(it.name.split(/\s+[–&-]\s+|\s*,\s*/));
  var host = (it.site.match(/^https?:\/\/(?:www\.)?([^/]+)/i) || [])[1];
  if (host) words.push(host, host.split('.')[0]);
  words.filter(function (w) { return w && w.length > 3; }).forEach(function (w) { out = out.replace(new RegExp(re_(w), 'gi'), 'the business'); });
  return out.replace(/https?:\/\/\S+/g, '(website)');
}

function studyBlocks_(all, table, th, days) {
  var b = [];
  b.push(callout_('Draft for the team, made by the AI check machine on ' + today_() + '. Check every number against tab Study before using it. ' +
    'Never name a business, never call the score a ranking, never promise results.', '🔎', 'yellow_background'));
  b.push(h_(1, th.headlineEn || 'How AI tools describe Athens businesses'));
  if (th.headlineEl) b.push(para_([txt_(th.headlineEl, false, true)]));
  b.push(h_(2, 'Key numbers'));
  b.push(bullet_(all.n + ' Athens businesses checked' + (days.length ? ' between ' + days[0] + ' and ' + days[days.length - 1] : '') + '.'));
  b.push(bullet_('Average IVELRO accuracy score: ' + all.avg + '/100.'));
  b.push(bullet_(all.pct.right + '% of answers were right, ' + all.pct.wrong + '% wrong, ' + all.pct.missing + '% missing and ' + all.pct.unclear + '% could not be checked against the business\'s own website.'));
  b.push(bullet_('When asked for a recommendation in their area, Gemini named ' + all.yes + ' of ' + all.n + ' businesses, partly named ' + all.partly + ' and did not name ' + all.no + '.'));
  b.push(bullet_('The question AI got wrong most often: ' + all.weakest + '.'));
  th.findings.forEach(function (f) { b.push(bullet_(f)); });
  b.push(h_(2, 'By sector'));
  b.push(table_([['Sector', 'Businesses', 'Average score', 'Named in recommendations', 'Wrong or missing', 'Weakest question']].concat(table.map(function (x) {
    return [x.sector, String(x.n), x.avg + '/100', x.yes + ' yes · ' + x.partly + ' partly · ' + x.no + ' no', (x.pct.wrong + x.pct.missing) + '%', x.weakest];
  }))));
  b.push(h_(2, 'By question (all businesses)'));
  b.push(table_([['Question', 'Wrong or missing']].concat(SHORT_Q.map(function (q, i) {
    return [q, all.rates[i] + '%'];
  }))));
  if (th.themes.length) {
    b.push(h_(2, 'What we saw'));
    th.themes.forEach(function (t) { b.push(bullet_([txt_(t.title + ': ', true), txt_(t.detail)])); });
  }
  if (th.advice.length) {
    b.push(h_(2, 'What any business can do'));
    th.advice.forEach(function (a) { b.push(numbered_(a)); });
  }
  b.push(h_(2, 'Instagram carousel (draft)'));
  th.instaEl.forEach(function (s, i) { b.push(para_([txt_('Slide ' + (i + 1) + ': ', true), txt_(s)])); });
  if (th.instaEn.length) b.push(toggle_('The same slides in English', th.instaEn.map(function (s, i) { return para_([txt_('Slide ' + (i + 1) + ': ', true), txt_(s)]); })));
  if (th.press) {
    b.push(h_(2, 'Paragraph for the press and emails (draft)'));
    b.push(para_(th.press));
  }
  b.push(h_(2, 'How we did it, and the limits'));
  ['For each business we asked Gemini 5 everyday questions (what they do, opening hours, location and contact, a recommendation in the area, reviews), in Greek and in English, once from memory and once with Google Search.',
    'We compared every answer with the business\'s own website: right, wrong, missing, or unclear when the website does not say.',
    'The IVELRO accuracy score counts the 10 answers per business: 1 for right, ½ for unclear, 0 for wrong or missing, shown out of 100. It is our own measure, not a ranking.',
    'Only Gemini was asked (with Google Search where the free tier allowed it). ChatGPT, Perplexity and others may answer differently, and AI answers change over time.',
    'The businesses were chosen by us (small and medium businesses in Athens with a website), so this is a snapshot, not a statistical sample.',
    'No business is named in anything we publish.'].forEach(function (s) { b.push(bullet_(s)); });
  return b;
}

/* ---------- Notion ---------- */

function createPage_(parent, props, blocks, emoji) {
  var page = notion_('post', '/pages', { parent: parent, icon: { emoji: emoji }, properties: props, children: blocks.slice(0, 90) });
  for (var i = 90; i < blocks.length; i += 90) notion_('patch', '/blocks/' + page.id + '/children', { children: blocks.slice(i, i + 90) });
  return page;
}

function notion_(method, path, body) {
  var token = PropertiesService.getScriptProperties().getProperty('NOTION_TOKEN');
  if (!token) throw new Error('NOTION_TOKEN is missing in Script Properties');
  var opts = { method: method, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + token, 'Notion-Version': '2022-06-28' } };
  if (body) { opts.contentType = 'application/json'; opts.payload = JSON.stringify(body); }
  var res = UrlFetchApp.fetch('https://api.notion.com/v1' + path, opts);
  if (res.getResponseCode() >= 300) {
    var hint = res.getResponseCode() === 404 ? ' (connect the integration to the IVELRO HQ page: ⋯ → Connections)' : '';
    throw new Error('Notion said ' + res.getResponseCode() + hint + ': ' + res.getContentText().slice(0, 300));
  }
  return JSON.parse(res.getContentText());
}

/* A Notion property as plain text (or a list for multi-select and relations). */
function prop_(page, name) {
  var p = (page.properties || {})[name];
  if (!p) return '';
  var plain = function (arr) { return (arr || []).map(function (t) { return t.plain_text || (t.text && t.text.content) || ''; }).join('').trim(); };
  switch (p.type) {
    case 'title': return plain(p.title);
    case 'rich_text': return plain(p.rich_text);
    case 'email': return p.email || '';
    case 'phone_number': return p.phone_number || '';
    case 'url': return p.url || '';
    case 'select': return p.select ? p.select.name : '';
    case 'status': return p.status ? p.status.name : '';
    case 'multi_select': return (p.multi_select || []).map(function (o) { return o.name; });
    case 'relation': return (p.relation || []).map(function (o) { return o.id; });
    case 'number': return p.number;
    case 'checkbox': return p.checkbox;
    default: return '';
  }
}

/* Notion blocks. Every text piece stays under Notion's 2,000-character limit. */
function txt_(s, bold, italic, link) {
  var t = { type: 'text', text: { content: clip_(String(s == null ? '' : s), 1900) }, annotations: { bold: !!bold, italic: !!italic } };
  if (link) t.text.link = { url: link };
  return t;
}
function rich_(x) { return typeof x === 'string' ? [txt_(x)] : x; }
function para_(r) { return { object: 'block', type: 'paragraph', paragraph: { rich_text: rich_(r) } }; }
function h_(n, s) { var t = 'heading_' + n, o = { object: 'block', type: t }; o[t] = { rich_text: [txt_(s)] }; return o; }
function bullet_(r) { return { object: 'block', type: 'bulleted_list_item', bulleted_list_item: { rich_text: rich_(r) } }; }
function numbered_(r) { return { object: 'block', type: 'numbered_list_item', numbered_list_item: { rich_text: rich_(r) } }; }
function todo_(r) { return { object: 'block', type: 'to_do', to_do: { rich_text: rich_(r), checked: false } }; }
function toggle_(s, kids) { return { object: 'block', type: 'toggle', toggle: { rich_text: [txt_(s)], children: kids } }; }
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
/* A tab of this sheet; made with its headers if it doesn't exist yet. */
function tab_(name) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, TABS[name].length).setValues([TABS[name]]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function trackerSheet_() {
  var sh = SpreadsheetApp.openById(TRACKER_SHEET).getSheetByName('Clients');
  if (!sh) throw new Error('the Client projects tracker has no Clients tab');
  return sh;
}
function activeRow_(sh) {
  var ss = SpreadsheetApp.getActive();
  if (ss.getActiveSheet().getName() !== sh.getName()) return 0;
  var row = sh.getActiveRange().getRow();
  return row >= 2 ? row : 0;
}
function deleteTriggers_(names) {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (names.indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
}
function log_(client, what, links) {
  try { tab_('Log').appendRow([fmt_(new Date(), 'yyyy-MM-dd HH:mm'), client, what, links]); } catch (e) { console.error(e); }
}
function list_(values) { return SpreadsheetApp.newDataValidation().requireValueInList(values, true).setAllowInvalid(false).build(); }
function fill_(q, input) { return q.replace(/\{business\}/g, input.business).replace(/\{area\}/g, input.area).replace(/\{type\}/g, input.type); }
function fillWords_(s, o) { return s.replace(/\{(\w+)\}/g, function (m, k) { return o.hasOwnProperty(k) ? String(o[k]) : m; }); }
function normaliseUrl_(u) { u = String(u || '').trim(); if (!u) return ''; return /^https?:\/\//i.test(u) ? u : 'https://' + u; }
function clip_(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
function re_(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function signed_(n) { return (n > 0 ? '+' : '') + n; }
function money_(n) { return Math.round(n) === n ? String(n) : n.toFixed(2); }
function fmt_(d, pattern) { return Utilities.formatDate(d, TZ, pattern); }
function today_() { return fmt_(new Date(), 'yyyy-MM-dd'); }
/* A sheet cell as yyyy-MM-dd: Sheets turns typed dates into Date objects. */
function day_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return fmt_(v, 'yyyy-MM-dd');
  return String(v || '').trim().slice(0, 10);
}
function toast_(msg) { try { SpreadsheetApp.getActive().toast(msg, 'IVELRO', 8); } catch (e) { console.log(msg); } }
