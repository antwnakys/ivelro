/* IVELRO website form → Notion.
   The ivelro.com contact form and the free AI check page (free-ai-check/, el/dorean-elegxos-ai/)
   send each message here as well as to info@ivelro.com,
   and this script adds it to Notion → Clients & Leads as a new lead.

   Set up once (Handbook → "Website form → Notion"):
   - Script Properties: NOTION_TOKEN = the "Website form" Notion integration secret.
     The secret lives only there, never in this file or in the repo.
   - Deploy → Web app, Execute as: Me, Who has access: Anyone.
   After changing this file, paste it into Apps Script and deploy a new version. */

var DATABASE_ID = '4300ece1787581d69e7be4f04a4f0e7b'; // Notion: Clients & Leads
var MAX_PER_HOUR = 30;                               // simple spam brake

function doPost(e) {
  try {
    var d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.botcheck) return done_();                    // the hidden box only bots fill in
    var name = clip_(d.name, 100);
    var email = clip_(d.email, 200);
    var message = clip_(d.message, 1800);
    if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return done_();
    if (tooMany_()) return done_();
    addLead_(name, email, clip_(d.business, 150), message, d.lang === 'el' ? 'Greek page' : 'English page',
             d.kind === 'free-check', clip_(d.website, 300));
  } catch (err) {
    console.error(err);
  }
  return done_();
}

/* Run this once from the editor (select testNotion → Run) to check the set-up.
   It adds a row called "Test from website form – delete me". */
function testNotion() {
  addLead_('Test from website form – delete me', 'test@example.com', '', 'Test message from Apps Script.', 'test');
  console.log('Done: check Clients & Leads in Notion.');
}

function addLead_(name, email, business, message, page, freeCheck, website) {
  var token = PropertiesService.getScriptProperties().getProperty('NOTION_TOKEN');
  if (!token) throw new Error('NOTION_TOKEN is missing in Script Properties');
  var when = Utilities.formatDate(new Date(), 'Europe/Athens', 'd MMM yyyy, HH:mm');
  var props = {
    'Company': { title: [{ text: { content: business || name } }] },
    'Contact person': { rich_text: [{ text: { content: name } }] },
    'Email': { email: email },
    'Source': { select: { name: 'Website form' } },
    'Stage': { status: { name: 'New lead' } },
    'Owner': { select: { name: 'Iasonas' } },
    'Next step': { rich_text: [{ text: { content: 'Reply from info@ within one working day (the message is in info@ too)' } }] },
    'Notes': { rich_text: [{ text: { content: 'ivelro.com form, ' + page + ', ' + when + ':\n' + message } }] }
  };
  // From the free AI search check page: mark the interest and say what to do first.
  if (freeCheck) {
    props['Interested in'] = { multi_select: [{ name: 'AI Search Presence' }] };
    props['Next step'] = { rich_text: [{ text: { content: 'Free AI check request: add it to the AI check machine (sheet, Purpose Lead), run it, then send the report within a few working days' } }] };
  }
  if (/^https?:\/\/\S+$|^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(website || '')) {
    props['Website'] = { url: /^https?:/i.test(website) ? website : 'https://' + website };
  }
  var res = UrlFetchApp.fetch('https://api.notion.com/v1/pages', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token, 'Notion-Version': '2022-06-28' },
    payload: JSON.stringify({ parent: { database_id: DATABASE_ID }, properties: props }),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() >= 300) throw new Error('Notion said ' + res.getResponseCode() + ': ' + res.getContentText());
}

function tooMany_() {
  var cache = CacheService.getScriptCache();
  var key = 'count-' + Utilities.formatDate(new Date(), 'UTC', 'yyyyMMddHH');
  var n = Number(cache.get(key) || 0) + 1;
  cache.put(key, String(n), 3600);
  return n > MAX_PER_HOUR;
}

function clip_(v, max) {
  return String(v == null ? '' : v).trim().slice(0, max);
}

function done_() {
  return ContentService.createTextOutput('ok');
}
