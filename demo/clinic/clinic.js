/* Clinic booking confirmations and reminders demo (made-up clinic). Runs in the browser, sends nothing. */
(function () {
  'use strict';

  var T = {
    el: {
      label: 'Demo · Κλινικές',
      title: 'Επιβεβαιώσεις και υπενθυμίσεις ραντεβού, μόνες τους.',
      lead: 'Ο ασθενής κλείνει ραντεβού, παίρνει αμέσως επιβεβαίωση και υπενθύμιση την προηγούμενη μέρα, επιβεβαιώνει ή διαλέγει άλλη ώρα, και το ημερολόγιο ενημερώνεται χωρίς τηλέφωνα.',
      note: '<b>Demo από την IVELRO.</b> Η «Kinesis Physio» είναι φανταστική κλινική. Όλα τρέχουν στον browser σας: δεν στέλνεται κανένα μήνυμα. Στην πράξη, τα μηνύματα πάνε με Viber, SMS ή email, από το σύστημα κρατήσεων που ήδη έχει η κλινική.',
      clinicSide: 'Η κλινική',
      name: 'Όνομα ασθενή', service: 'Υπηρεσία', slot: 'Ώρα',
      bBook: '1 · Κλείσιμο ραντεβού', bDay: '2 · Μια μέρα πριν', bSilent: 'Ή: δεν απαντά', bAfter: '3 · Μετά την επίσκεψη', bReset: 'Από την αρχή',
      calendar: 'Ημερολόγιο', activity: 'Τι βλέπει η γραμματεία',
      sender: 'Kinesis Physio', phoneNote: 'Το κινητό του ασθενή',
      footer: '© 2026 IVELRO. Demo με φανταστική κλινική.',
      services: ['Πρώτη αξιολόγηση', 'Συνεδρία φυσικοθεραπείας', 'Θεραπευτική μάλαξη'],
      defaultName: 'Μαρία', locale: 'el-GR',
      badge: { booked: 'Κλεισμένο', wait: 'Περιμένει επιβεβαίωση', ok: 'Επιβεβαιώθηκε', call: 'Τηλεφώνημα', free: 'Ελεύθερο', done: 'Ολοκληρώθηκε' },
      start: 'Κλείστε ένα ραντεβού για να ξεκινήσει.',
      now: 'Τώρα', dayBefore: 'Μια μέρα πριν, 10:00', evening: 'Μια μέρα πριν, 18:00', after: 'Μετά την επίσκεψη',
      confirmMsg: function (n, s, d, t) { return 'Γεια σας ' + n + '! Το ραντεβού σας για ' + s.toLowerCase() + ' στην Kinesis Physio κλείστηκε για ' + d + ' στις ' + t + '. Θα σας στείλουμε υπενθύμιση μια μέρα πριν.'; },
      remindMsg: function (n, d, t) { return n + ', σας θυμίζουμε το ραντεβού σας αύριο, ' + d + ', στις ' + t + '. Πατήστε παρακάτω για να το επιβεβαιώσετε ή να το αλλάξετε.'; },
      nudgeMsg: function (t) { return 'Ένα γρήγορο «ναι» μας βοηθά πολύ: θα έρθετε αύριο στις ' + t + ';'; },
      rConfirm: '✓ Επιβεβαίωση', rChange: '↻ Άλλη ώρα', rCancel: '✕ Ακύρωση',
      okMsg: function (t) { return 'Ευχαριστούμε! Σας περιμένουμε αύριο στις ' + t + '.'; },
      pickMsg: 'Διαλέξτε μια ελεύθερη ώρα για αύριο:',
      movedMsg: function (t) { return 'Έγινε! Το ραντεβού σας άλλαξε για αύριο στις ' + t + '.'; },
      cancelMsg: 'Το ραντεβού ακυρώθηκε. Όποτε θέλετε, κλείστε νέο απαντώντας σε αυτό το μήνυμα.',
      thanksMsg: function (n) { return 'Ευχαριστούμε για την επίσκεψη σήμερα, ' + n + '! Πώς σας φάνηκε; Μια σύντομη κριτική μάς βοηθά πολύ.'; },
      followMsg: 'Ο φυσικοθεραπευτής σας προτείνει επόμενη συνεδρία σε 2 εβδομάδες. Να την κλείσουμε;',
      rReview: '★ Κριτική', rFollow: 'Ναι, κλείσ’ τη',
      reviewMsg: 'Ευχαριστούμε! (Εδώ θα άνοιγε η σελίδα κριτικών της κλινικής.)',
      followOk: function (d, t) { return 'Κλείστηκε: ' + d + ' στις ' + t + '. Θα λάβετε υπενθύμιση μια μέρα πριν.'; },
      log: {
        booked: function (n, t) { return ['Νέο ραντεβού', n + ' στις ' + t + '. Η επιβεβαίωση στάλθηκε αμέσως.']; },
        reminded: function (n) { return ['Υπενθύμιση', 'στάλθηκε στον/στην ' + n + '.']; },
        confirmed: function (n) { return ['Επιβεβαίωση', n + ' θα έρθει. Κανένα τηλεφώνημα.']; },
        moved: function (n, a, b) { return ['Αλλαγή ώρας', n + ': ' + a + ' → ' + b + '. Η ' + a + ' προτάθηκε στη λίστα αναμονής.']; },
        cancelled: function (n, t) { return ['Ακύρωση', n + '. Η ' + t + ' προτάθηκε στη λίστα αναμονής.']; },
        silent: function (n) { return ['Καμία απάντηση', 'από ' + n + ' ως τις 18:00. Στάλθηκε δεύτερο μήνυμα και μπήκε υπενθύμιση για τηλεφώνημα.']; },
        visit: function (n) { return ['Μετά την επίσκεψη', 'στάλθηκε ευχαριστώ και αίτημα κριτικής στον/στην ' + n + '.']; },
        follow: function (n, d) { return ['Επόμενο ραντεβού', n + ': ' + d + '.']; }
      }
    },
    en: {
      label: 'Demo · Clinics',
      title: 'Booking confirmations and reminders that send themselves.',
      lead: 'A patient books, gets a confirmation at once and a reminder the day before, confirms or picks another time, and the calendar updates without a single phone call.',
      note: '<b>Demo by IVELRO.</b> "Kinesis Physio" is a made-up clinic. Everything runs in your browser: no message is sent. In real life the messages go by Viber, SMS or email, from the booking system the clinic already uses.',
      clinicSide: 'The clinic',
      name: 'Patient name', service: 'Service', slot: 'Time',
      bBook: '1 · Book', bDay: '2 · The day before', bSilent: 'Or: no reply', bAfter: '3 · After the visit', bReset: 'Start again',
      calendar: 'Calendar', activity: 'What reception sees',
      sender: 'Kinesis Physio', phoneNote: 'The patient’s phone',
      footer: '© 2026 IVELRO. Demo with a made-up clinic.',
      services: ['First assessment', 'Physiotherapy session', 'Therapeutic massage'],
      defaultName: 'Maria', locale: 'en-GB',
      badge: { booked: 'Booked', wait: 'Waiting to confirm', ok: 'Confirmed', call: 'Call', free: 'Free', done: 'Done' },
      start: 'Book an appointment to start.',
      now: 'Now', dayBefore: 'The day before, 10:00', evening: 'The day before, 18:00', after: 'After the visit',
      confirmMsg: function (n, s, d, t) { return 'Hi ' + n + '! Your ' + s.toLowerCase() + ' at Kinesis Physio is booked for ' + d + ' at ' + t + '. We’ll send you a reminder the day before.'; },
      remindMsg: function (n, d, t) { return n + ', a reminder of your appointment tomorrow, ' + d + ', at ' + t + '. Tap below to confirm or change it.'; },
      nudgeMsg: function (t) { return 'A quick “yes” helps us a lot: will you come tomorrow at ' + t + '?'; },
      rConfirm: '✓ Confirm', rChange: '↻ Another time', rCancel: '✕ Cancel',
      okMsg: function (t) { return 'Thank you! See you tomorrow at ' + t + '.'; },
      pickMsg: 'Pick a free time tomorrow:',
      movedMsg: function (t) { return 'Done! Your appointment is now tomorrow at ' + t + '.'; },
      cancelMsg: 'Your appointment is cancelled. Reply to this message whenever you’d like to book again.',
      thanksMsg: function (n) { return 'Thank you for your visit today, ' + n + '! How was it? A short review helps us a lot.'; },
      followMsg: 'Your physiotherapist suggests a follow-up in 2 weeks. Shall we book it?',
      rReview: '★ Review', rFollow: 'Yes, book it',
      reviewMsg: 'Thank you! (The clinic’s review page would open here.)',
      followOk: function (d, t) { return 'Booked: ' + d + ' at ' + t + '. You’ll get a reminder the day before.'; },
      log: {
        booked: function (n, t) { return ['New booking', n + ' at ' + t + '. Confirmation sent at once.']; },
        reminded: function (n) { return ['Reminder', 'sent to ' + n + '.']; },
        confirmed: function (n) { return ['Confirmed', n + ' is coming. No phone call needed.']; },
        moved: function (n, a, b) { return ['Time changed', n + ': ' + a + ' → ' + b + '. ' + a + ' offered to the waiting list.']; },
        cancelled: function (n, t) { return ['Cancelled', n + '. ' + t + ' offered to the waiting list.']; },
        silent: function (n) { return ['No reply', 'from ' + n + ' by 18:00. A second message went out and a call reminder was added.']; },
        visit: function (n) { return ['After the visit', 'thank-you and review request sent to ' + n + '.']; },
        follow: function (n, d) { return ['Follow-up booked', n + ': ' + d + '.']; }
      }
    }
  };

  var DAY = [
    { t: '09:00', who: 'Γ. Π.' }, { t: '10:00' }, { t: '11:30', who: 'Ε. Κ.' }, { t: '13:00' },
    { t: '15:00', who: 'Δ. Μ.' }, { t: '17:00', who: 'Σ. Α.' }, { t: '18:30' }
  ];

  var $ = function (id) { return document.getElementById(id); };
  var log = $('log'), replies = $('replies'), feed = $('feed'), cal = $('cal');
  var lang = 'el', L = T.el, state;
  var apptDate = new Date(); apptDate.setDate(apptDate.getDate() + 3);
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function fmt(d) { return d.toLocaleDateString(L.locale, { weekday: 'long', day: 'numeric', month: 'long' }); }

  function fresh() {
    return { slots: DAY.map(function (s) { return { t: s.t, who: s.who || '', status: s.who ? 'booked' : 'free', mine: false }; }), stage: 0, time: '', name: '' };
  }

  function apply() {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-t]').forEach(function (el) {
      var v = L[el.dataset.t];
      if (el.dataset.t === 'note') el.innerHTML = v; else el.textContent = v;
    });
    document.querySelectorAll('[data-set-lang]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.setLang === lang)); });
    var sv = $('service'); sv.textContent = '';
    L.services.forEach(function (s, i) { var o = document.createElement('option'); o.value = i; o.textContent = s; sv.appendChild(o); });
    $('name').value = L.defaultName;
    $('caldate').textContent = fmt(apptDate);
  }

  function fillSlots() {
    var sel = $('slot'); sel.textContent = '';
    state.slots.forEach(function (s) {
      if (s.status !== 'free') return;
      var o = document.createElement('option'); o.value = s.t; o.textContent = s.t; sel.appendChild(o);
    });
  }

  function drawCal(flash) {
    cal.textContent = '';
    state.slots.forEach(function (s) {
      var li = document.createElement('li');
      if (flash && flash.indexOf(s.t) !== -1) li.className = 'new';
      var tm = document.createElement('time'); tm.textContent = s.t;
      var who = document.createElement('span'); who.className = 'who'; who.textContent = s.status === 'free' ? '—' : s.who;
      var b = document.createElement('span'); b.className = 'badge';
      var st = s.status;
      b.textContent = L.badge[st];
      if (st === 'ok' || st === 'done') b.className += ' ok';
      else if (st === 'wait' || st === 'call') b.className += ' wait';
      else if (st === 'free') b.className += ' free';
      li.appendChild(tm); li.appendChild(who); li.appendChild(b);
      cal.appendChild(li);
    });
  }

  function note(pair, alert) {
    var empty = feed.querySelector('.empty'); if (empty) empty.remove();
    var li = document.createElement('li'); if (alert) li.className = 'alert';
    var b = document.createElement('b'); b.textContent = pair[0] + ': ';
    li.appendChild(b); li.appendChild(document.createTextNode(pair[1]));
    feed.insertBefore(li, feed.firstChild);
  }

  function when(text) { var d = document.createElement('div'); d.className = 'when'; d.textContent = text; log.appendChild(d); }
  function msg(cls, text) {
    var d = document.createElement('div'); d.className = 'msg ' + cls; d.textContent = text;
    log.appendChild(d); log.scrollTop = log.scrollHeight;
  }
  function later(fn) { setTimeout(fn, reduce ? 0 : 400); }

  function setReplies(list) {
    replies.textContent = '';
    list.forEach(function (r) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = r[0];
      b.addEventListener('click', function () { setReplies([]); msg('me', r[0]); later(r[1]); });
      replies.appendChild(b);
    });
  }

  function buttons() {
    var s = state.stage;
    $('b-book').disabled = s !== 0;
    $('b-day').disabled = s !== 1;
    $('b-silent').disabled = s !== 2;
    $('b-after').disabled = s !== 3;
    ['name', 'service', 'slot'].forEach(function (id) { $(id).disabled = s !== 0; });
  }

  function slot(t) { return state.slots.filter(function (s) { return s.t === t; })[0]; }

  function reset() {
    state = fresh();
    log.textContent = ''; feed.textContent = ''; replies.textContent = '';
    var li = document.createElement('li'); li.className = 'empty'; li.textContent = L.start; feed.appendChild(li);
    fillSlots(); drawCal(); buttons();
  }

  function book() {
    var name = $('name').value.trim() || L.defaultName;
    var t = $('slot').value; if (!t) return;
    state.name = name; state.time = t;
    var s = slot(t); s.status = 'wait'; s.who = name; s.mine = true;
    drawCal([t]);
    when(L.now);
    msg('bot', L.confirmMsg(name, L.services[$('service').value], fmt(apptDate), t));
    note(L.log.booked(name, t));
    state.stage = 1; buttons();
  }

  function respond() {
    setReplies([
      [L.rConfirm, function () {
        slot(state.time).status = 'ok'; drawCal([state.time]);
        msg('bot', L.okMsg(state.time)); note(L.log.confirmed(state.name));
        state.stage = 3; buttons();
      }],
      [L.rChange, function () {
        msg('bot', L.pickMsg);
        var free = state.slots.filter(function (s) { return s.status === 'free'; }).map(function (s) { return s.t; });
        setReplies(free.map(function (t) {
          return [t, function () {
            var old = state.time, o = slot(old), n = slot(t);
            o.status = 'free'; o.who = ''; o.mine = false;
            n.status = 'ok'; n.who = state.name; n.mine = true;
            state.time = t; drawCal([old, t]);
            msg('bot', L.movedMsg(t)); note(L.log.moved(state.name, old, t));
            state.stage = 3; buttons();
          }];
        }));
      }],
      [L.rCancel, function () {
        var s = slot(state.time); s.status = 'free'; s.who = ''; s.mine = false; drawCal([state.time]);
        msg('bot', L.cancelMsg); note(L.log.cancelled(state.name, state.time), true);
        state.stage = 4; buttons();
      }]
    ]);
  }

  function dayBefore() {
    when(L.dayBefore);
    msg('bot', L.remindMsg(state.name, fmt(apptDate), state.time));
    note(L.log.reminded(state.name));
    respond();
    state.stage = 2; buttons();
  }

  function silent() {
    when(L.evening);
    slot(state.time).status = 'call'; drawCal([state.time]);
    msg('bot', L.nudgeMsg(state.time));
    note(L.log.silent(state.name), true);
    respond();
    $('b-silent').disabled = true;
  }

  function after() {
    slot(state.time).status = 'done'; drawCal([state.time]);
    when(L.after);
    msg('bot', L.thanksMsg(state.name));
    later(function () { msg('bot', L.followMsg); });
    note(L.log.visit(state.name));
    var next = new Date(apptDate); next.setDate(next.getDate() + 14);
    setReplies([
      [L.rFollow, function () { msg('bot', L.followOk(fmt(next), state.time)); note(L.log.follow(state.name, fmt(next) + ' ' + state.time)); }],
      [L.rReview, function () { msg('bot', L.reviewMsg); }]
    ]);
    state.stage = 5; buttons();
  }

  $('b-book').addEventListener('click', book);
  $('b-day').addEventListener('click', dayBefore);
  $('b-silent').addEventListener('click', silent);
  $('b-after').addEventListener('click', after);
  $('b-reset').addEventListener('click', reset);
  $('book').addEventListener('submit', function (e) { e.preventDefault(); });
  document.querySelectorAll('[data-set-lang]').forEach(function (b) {
    b.addEventListener('click', function () { lang = b.dataset.setLang; L = T[lang]; apply(); reset(); });
  });

  if (/^en/.test((new URLSearchParams(location.search)).get('lang') || '')) { lang = 'en'; L = T.en; }
  apply(); reset();
})();
