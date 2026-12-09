/* Hotel guest assistant demo (made-up hotel). Fixed answers, runs in the browser, sends nothing. */
(function () {
  'use strict';

  var LANGS = { en: 'English', el: 'Ελληνικά', de: 'Deutsch', fr: 'Français', it: 'Italiano' };

  // Words that hint at a language (accents removed, lower case).
  var HINTS = {
    en: 'i we is the when where do does you have can what how hello hi thanks thank please breakfast time is there my our',
    de: 'ich wir ist der die das wann wo gibt es und haben sie konnen kann um zum vom bitte danke hallo guten wie viel fruhstuck mein unser',
    fr: 'je nous est le les de comment venir aller quand ou il y a avez vous peut puis du des bonjour merci petit dejeuner quelle quel combien mon notre',
    it: 'io noi il lo gli come dall arrivo andare quando dove c avete posso per del della ciao grazie buongiorno colazione quanto mio nostro si puo'
  };

  // Intents: keywords match the start of a word; a trailing "!" means the whole word.
  var INTENTS = [
    { id: 'luggage', kw: ['luggage', 'bags', 'baggage', 'suitcase', 'αποσκευ', 'βαλιτσ', 'gepack', 'koffer', 'bagage', 'valise', 'bagagl', 'valigi'] },
    { id: 'airport', kw: ['airport', 'transfer', 'taxi', 'metro', 'αεροδρομ', 'ταξι', 'μετρο', 'μεταφορ', 'flughafen', 'aeroport', 'aeroporto'] },
    { id: 'checkin', kw: ['check in', 'check-in', 'checkin', 'arriv', 'early!', 'τσεκ ιν', 'αφιξ', 'φτανουμ', 'φτασουμ', 'ερχομαστ', 'νωρις', 'ankunft', 'anreise', 'einchecken', 'fruh!', 'enregistrement', 'tot!', 'arrivo', 'presto!'] },
    { id: 'checkout', kw: ['check out', 'check-out', 'checkout', 'late!', 'leave', 'depart', 'αναχωρ', 'τσεκ αουτ', 'φευγ', 'αργοτερ', 'abreise', 'auschecken', 'spat!', 'spater', 'partir', 'tard!', 'partenza', 'tardi!', 'lasciare'] },
    { id: 'breakfast', kw: ['breakfast', 'πρωιν', 'fruhstuck', 'petit dejeuner', 'petit-dejeuner', 'colazion'] },
    { id: 'wifi', kw: ['wifi', 'wi-fi', 'wi fi', 'internet', 'password', 'wlan', 'κωδικ', 'ιντερνετ', 'passwort', 'mot de passe'] },
    { id: 'acropolis', kw: ['acropol', 'akropol', 'parthenon', 'museum', 'sightseeing', 'ακροπολ', 'παρθενων', 'μουσει', 'museo', 'musee', 'acropole'] },
    { id: 'parking', kw: ['parking', 'car!', 'park!', 'παρκ', 'αυτοκινητ', 'parken', 'parkplatz', 'auto!', 'garer', 'stationnement', 'voiture', 'parcheggi'] },
    { id: 'pets', kw: ['pet!', 'pets!', 'dog!', 'dogs!', 'cat!', 'σκυλ', 'σκυλακ', 'κατοικιδ', 'γατ', 'hund', 'haustier', 'katze', 'chien', 'chat!', 'animal', 'cane!', 'gatto', 'animal'] },
    { id: 'eat', kw: ['restaurant', 'dinner', 'lunch', 'eat!', 'food', 'taverna', 'φαγητ', 'φαμε', 'εστιατορ', 'ταβερν', 'βραδιν', 'essen', 'abendessen', 'diner', 'manger', 'ristorant', 'mangiare', 'cena!', 'pranzo'] },
    { id: 'rooftop', kw: ['rooftop', 'roof', 'bar!', 'drink', 'cocktail', 'ταρατσ', 'μπαρ', 'ποτο', 'dachterrasse', 'terrasse', 'terrazza', 'bere!'] },
    { id: 'staff', kw: ['book', 'reserv', 'price', 'availab', 'room for', 'complain', 'κρατησ', 'τιμη', 'διαθεσιμ', 'buchen', 'preis', 'reservier', 'prix', 'disponib', 'prenot', 'prezzo'] },
    { id: 'thanks', kw: ['thank', 'ευχαριστ', 'danke', 'merci', 'grazie'] },
    { id: 'hello', kw: ['hello!', 'hi!', 'hey!', 'good morning', 'γεια', 'καλημερ', 'καλησπερ', 'hallo!', 'guten tag', 'bonjour', 'salut!', 'ciao!', 'buongiorno', 'buonasera'] }
  ];

  var A = {
    hello: {
      en: 'Hello and welcome to Ostria Suites! Ask me about check-in, breakfast, Wi-Fi, the airport, the Acropolis or anything else.',
      el: 'Γεια σας και καλώς ήρθατε στο Ostria Suites! Ρωτήστε με για check-in, πρωινό, Wi-Fi, το αεροδρόμιο, την Ακρόπολη ή ό,τι άλλο θέλετε.',
      de: 'Hallo und willkommen im Ostria Suites! Fragen Sie mich zu Check-in, Frühstück, WLAN, Flughafen, Akropolis oder allem anderen.',
      fr: 'Bonjour et bienvenue à l’Ostria Suites ! Posez-moi vos questions sur l’arrivée, le petit-déjeuner, le Wi-Fi, l’aéroport, l’Acropole ou autre chose.',
      it: 'Ciao e benvenuti all’Ostria Suites! Chiedetemi del check-in, della colazione, del Wi-Fi, dell’aeroporto, dell’Acropoli o di qualsiasi altra cosa.'
    },
    checkin: {
      en: 'Check-in is from 15:00. If your room is ready earlier, you can check in from 12:00 at no extra cost. Arriving before that? We keep your bags for free so you can start exploring.',
      el: 'Το check-in ξεκινά στις 15:00. Αν το δωμάτιο είναι έτοιμο νωρίτερα, μπορείτε να μπείτε από τις 12:00 χωρίς χρέωση. Φτάνετε πιο νωρίς; Κρατάμε τις βαλίτσες σας δωρεάν για να βγείτε βόλτα.',
      de: 'Check-in ist ab 15:00 Uhr. Ist Ihr Zimmer früher fertig, können Sie ab 12:00 Uhr ohne Aufpreis einchecken. Sie kommen noch früher? Wir bewahren Ihr Gepäck kostenlos auf.',
      fr: 'L’arrivée se fait à partir de 15 h. Si votre chambre est prête plus tôt, vous pouvez vous installer dès 12 h sans frais. Vous arrivez avant ? Nous gardons vos bagages gratuitement.',
      it: 'Il check-in è dalle 15:00. Se la camera è pronta prima, potete entrare dalle 12:00 senza costi. Arrivate ancora prima? Custodiamo i bagagli gratis così potete andare in giro.'
    },
    checkout: {
      en: 'Check-out is by 11:00. Late check-out until 13:00 costs €20, depending on availability: just tell reception the day before. After check-out we can keep your bags for the rest of the day.',
      el: 'Το check-out είναι έως τις 11:00. Αργότερη αναχώρηση έως τις 13:00 κοστίζει 20 €, ανάλογα με τη διαθεσιμότητα: πείτε το στη ρεσεψιόν την προηγούμενη μέρα. Μετά το check-out κρατάμε τις βαλίτσες σας για την υπόλοιπη μέρα.',
      de: 'Check-out ist bis 11:00 Uhr. Später Check-out bis 13:00 Uhr kostet 20 €, je nach Verfügbarkeit: Sagen Sie es der Rezeption am Vortag. Danach bewahren wir Ihr Gepäck für den Rest des Tages auf.',
      fr: 'Le départ se fait avant 11 h. Un départ tardif jusqu’à 13 h coûte 20 €, selon les disponibilités : prévenez la réception la veille. Après le départ, nous gardons vos bagages pour la journée.',
      it: 'Il check-out è entro le 11:00. Il late check-out fino alle 13:00 costa 20 €, in base alla disponibilità: ditelo alla reception il giorno prima. Dopo il check-out teniamo i bagagli per il resto della giornata.'
    },
    breakfast: {
      en: 'Breakfast is served on the rooftop from 07:30 to 10:30 and is included in your stay. Vegan and gluten-free options are available: let us know the evening before.',
      el: 'Το πρωινό σερβίρεται στην ταράτσα από τις 07:30 έως τις 10:30 και περιλαμβάνεται στη διαμονή σας. Υπάρχουν vegan επιλογές και επιλογές χωρίς γλουτένη: πείτε μας από το προηγούμενο βράδυ.',
      de: 'Frühstück gibt es von 7:30 bis 10:30 Uhr auf der Dachterrasse, es ist im Preis inbegriffen. Vegane und glutenfreie Optionen gibt es auch: Sagen Sie uns am Vorabend Bescheid.',
      fr: 'Le petit-déjeuner est servi sur le toit de 7 h 30 à 10 h 30 et il est inclus. Options végétaliennes et sans gluten sur demande, la veille au soir.',
      it: 'La colazione è servita in terrazza dalle 7:30 alle 10:30 ed è inclusa. Ci sono opzioni vegane e senza glutine: avvisateci la sera prima.'
    },
    wifi: {
      en: 'Wi-Fi is free everywhere in the hotel. Network: Ostria-Guest. The password is printed inside your key card holder.',
      el: 'Το Wi-Fi είναι δωρεάν σε όλο το ξενοδοχείο. Δίκτυο: Ostria-Guest. Ο κωδικός είναι τυπωμένος μέσα στη θήκη της κάρτας του δωματίου σας.',
      de: 'WLAN ist im ganzen Hotel kostenlos. Netzwerk: Ostria-Guest. Das Passwort steht in der Hülle Ihrer Schlüsselkarte.',
      fr: 'Le Wi-Fi est gratuit dans tout l’hôtel. Réseau : Ostria-Guest. Le mot de passe est imprimé dans la pochette de votre carte-clé.',
      it: 'Il Wi-Fi è gratuito in tutto l’hotel. Rete: Ostria-Guest. La password è stampata nella custodia della chiave magnetica.'
    },
    airport: {
      en: 'From the airport:\n• Taxi: about 40 minutes, with a fixed fare to the city centre.\n• Metro: line 3 to Syntagma, then line 2 to Akropoli, then a 5-minute walk (about 1 hour).\n• Private transfer: €50, booked through reception.\nShall I ask reception to book a transfer for you?',
      el: 'Από το αεροδρόμιο:\n• Ταξί: περίπου 40 λεπτά, με σταθερή τιμή για το κέντρο.\n• Μετρό: γραμμή 3 έως Σύνταγμα, μετά γραμμή 2 έως Ακρόπολη και 5 λεπτά με τα πόδια (περίπου 1 ώρα).\n• Ιδιωτική μεταφορά: 50 €, μέσω της ρεσεψιόν.\nΝα ζητήσω από τη ρεσεψιόν να κλείσει μεταφορά για εσάς;',
      de: 'Vom Flughafen:\n• Taxi: etwa 40 Minuten, mit Festpreis ins Zentrum.\n• Metro: Linie 3 bis Syntagma, dann Linie 2 bis Akropoli, dann 5 Minuten zu Fuß (etwa 1 Stunde).\n• Privattransfer: 50 €, über die Rezeption.\nSoll die Rezeption einen Transfer für Sie buchen?',
      fr: 'Depuis l’aéroport :\n• Taxi : environ 40 minutes, avec un tarif fixe pour le centre.\n• Métro : ligne 3 jusqu’à Syntagma, puis ligne 2 jusqu’à Akropoli, puis 5 minutes à pied (environ 1 heure).\n• Transfert privé : 50 €, réservé par la réception.\nVoulez-vous que la réception réserve un transfert ?',
      it: 'Dall’aeroporto:\n• Taxi: circa 40 minuti, con tariffa fissa per il centro.\n• Metro: linea 3 fino a Syntagma, poi linea 2 fino ad Akropoli, poi 5 minuti a piedi (circa 1 ora).\n• Transfer privato: 50 €, prenotato dalla reception.\nVolete che la reception vi prenoti un transfer?'
    },
    acropolis: {
      en: 'The Acropolis is a 10-minute walk, and the Acropolis Museum is on the way. It opens at 08:00: in summer, go early to avoid the heat and the queues, and buy your ticket online.',
      el: 'Η Ακρόπολη είναι 10 λεπτά με τα πόδια και το Μουσείο της Ακρόπολης είναι στον δρόμο. Ανοίγει στις 08:00: το καλοκαίρι πηγαίνετε νωρίς για να αποφύγετε τη ζέστη και τις ουρές, και βγάλτε εισιτήριο online.',
      de: 'Die Akropolis ist 10 Gehminuten entfernt, das Akropolismuseum liegt auf dem Weg. Sie öffnet um 8:00 Uhr: Gehen Sie im Sommer früh, um Hitze und Schlangen zu vermeiden, und kaufen Sie das Ticket online.',
      fr: 'L’Acropole est à 10 minutes à pied, et le musée de l’Acropole est sur le chemin. Elle ouvre à 8 h : en été, partez tôt pour éviter la chaleur et la foule, et achetez votre billet en ligne.',
      it: 'L’Acropoli è a 10 minuti a piedi e il Museo dell’Acropoli è lungo la strada. Apre alle 8:00: d’estate andate presto per evitare caldo e code, e comprate il biglietto online.'
    },
    parking: {
      en: 'The hotel has no parking of its own. There is a public garage 300 m away, about €15 per day. Reception can send you the directions.',
      el: 'Το ξενοδοχείο δεν έχει δικό του πάρκινγκ. Υπάρχει δημόσιο πάρκινγκ σε 300 μέτρα, περίπου 15 € τη μέρα. Η ρεσεψιόν μπορεί να σας στείλει οδηγίες.',
      de: 'Das Hotel hat keine eigenen Parkplätze. 300 m entfernt gibt es ein öffentliches Parkhaus, etwa 15 € pro Tag. Die Rezeption schickt Ihnen gern den Weg.',
      fr: 'L’hôtel n’a pas de parking. Un parking public se trouve à 300 m, environ 15 € par jour. La réception peut vous envoyer l’itinéraire.',
      it: 'L’hotel non ha un parcheggio proprio. C’è un garage pubblico a 300 m, circa 15 € al giorno. La reception può mandarvi le indicazioni.'
    },
    luggage: {
      en: 'Yes: we keep your luggage for free before check-in and after check-out, on the same day.',
      el: 'Ναι: κρατάμε τις αποσκευές σας δωρεάν πριν από το check-in και μετά το check-out, την ίδια μέρα.',
      de: 'Ja: Wir bewahren Ihr Gepäck vor dem Check-in und nach dem Check-out am selben Tag kostenlos auf.',
      fr: 'Oui : nous gardons vos bagages gratuitement avant l’arrivée et après le départ, le jour même.',
      it: 'Sì: custodiamo i bagagli gratuitamente prima del check-in e dopo il check-out, nello stesso giorno.'
    },
    pets: {
      en: 'Small pets up to 10 kg are welcome for €15 per night. Please tell us before you arrive.',
      el: 'Τα μικρά κατοικίδια έως 10 κιλά είναι ευπρόσδεκτα, με 15 € τη βραδιά. Ενημερώστε μας πριν έρθετε.',
      de: 'Kleine Haustiere bis 10 kg sind für 15 € pro Nacht willkommen. Bitte sagen Sie uns vorher Bescheid.',
      fr: 'Les petits animaux jusqu’à 10 kg sont les bienvenus pour 15 € par nuit. Prévenez-nous avant votre arrivée.',
      it: 'Gli animali piccoli fino a 10 kg sono benvenuti a 15 € a notte. Avvisateci prima dell’arrivo.'
    },
    eat: {
      en: 'Our rooftop bar serves light dishes from 18:00 to 23:00. Reception also has a map of our favourite tavernas, all within a 5-minute walk.',
      el: 'Το μπαρ στην ταράτσα σερβίρει ελαφριά πιάτα από τις 18:00 έως τις 23:00. Η ρεσεψιόν έχει και χάρτη με τις αγαπημένες μας ταβέρνες, όλες σε απόσταση 5 λεπτών με τα πόδια.',
      de: 'Unsere Dachbar serviert von 18:00 bis 23:00 Uhr kleine Gerichte. An der Rezeption gibt es eine Karte mit unseren Lieblingstavernen, alle in 5 Gehminuten.',
      fr: 'Notre bar sur le toit sert des plats légers de 18 h à 23 h. La réception a aussi une carte de nos tavernes préférées, toutes à 5 minutes à pied.',
      it: 'Il bar in terrazza serve piatti leggeri dalle 18:00 alle 23:00. La reception ha anche una mappa delle nostre taverne preferite, tutte a 5 minuti a piedi.'
    },
    rooftop: {
      en: 'The rooftop bar is open from 18:00 to 24:00, with a view of the Acropolis. Sunset is the best time.',
      el: 'Το μπαρ στην ταράτσα είναι ανοιχτό από τις 18:00 έως τις 24:00, με θέα την Ακρόπολη. Η καλύτερη ώρα είναι το ηλιοβασίλεμα.',
      de: 'Die Dachbar ist von 18:00 bis 24:00 Uhr geöffnet, mit Blick auf die Akropolis. Am schönsten zum Sonnenuntergang.',
      fr: 'Le bar sur le toit est ouvert de 18 h à minuit, avec vue sur l’Acropole. Le meilleur moment : le coucher du soleil.',
      it: 'Il bar in terrazza è aperto dalle 18:00 alle 24:00, con vista sull’Acropoli. Il momento migliore è il tramonto.'
    },
    thanks: {
      en: 'You’re welcome! Enjoy Athens.',
      el: 'Παρακαλώ! Καλή διαμονή στην Αθήνα.',
      de: 'Gern geschehen! Viel Spaß in Athen.',
      fr: 'Avec plaisir ! Profitez bien d’Athènes.',
      it: 'Prego! Buona permanenza ad Atene.'
    },
    staff: {
      en: 'I’ve passed your message to reception. A member of the team will reply here within 10 minutes (07:00–23:00).',
      el: 'Έστειλα το μήνυμά σας στη ρεσεψιόν. Κάποιος από την ομάδα θα σας απαντήσει εδώ μέσα σε 10 λεπτά (07:00–23:00).',
      de: 'Ich habe Ihre Nachricht an die Rezeption weitergeleitet. Jemand aus dem Team antwortet Ihnen hier innerhalb von 10 Minuten (7:00–23:00 Uhr).',
      fr: 'J’ai transmis votre message à la réception. Un membre de l’équipe vous répondra ici dans les 10 minutes (7 h–23 h).',
      it: 'Ho inoltrato il vostro messaggio alla reception. Qualcuno del team vi risponderà qui entro 10 minuti (7:00–23:00).'
    }
  };

  var SUGGEST = {
    en: ['What time is check-in?', 'How do I get from the airport?', 'Is breakfast included?', 'Can I bring my dog?', 'Do you have a room for 2 nights in May?'],
    el: ['Τι ώρα είναι το check-in;', 'Πώς έρχομαι από το αεροδρόμιο;', 'Περιλαμβάνεται πρωινό;', 'Πόσο απέχει η Ακρόπολη;', 'Έχετε δωμάτιο για 2 βράδια τον Μάιο;'],
    de: ['Wann ist der Check-in?', 'Wie komme ich vom Flughafen?', 'Gibt es Frühstück?', 'Wo kann ich parken?', 'Kann ich ein Zimmer buchen?'],
    fr: ['À quelle heure est l’arrivée ?', 'Comment venir de l’aéroport ?', 'Le petit-déjeuner est-il inclus ?', 'Quel est le code Wi-Fi ?', 'Avez-vous une chambre en mai ?'],
    it: ['A che ora è il check-in?', 'Come arrivo dall’aeroporto?', 'La colazione è inclusa?', 'Posso portare il cane?', 'Avete una camera libera a maggio?']
  };

  var SHORT = { checkin: 'check-in', checkout: 'check-out', breakfast: 'breakfast', wifi: 'Wi-Fi', airport: 'airport', acropolis: 'Acropolis', parking: 'parking', luggage: 'luggage', pets: 'pets', eat: 'food', rooftop: 'rooftop bar', thanks: 'thanks', hello: 'hello' };

  function norm(s) {
    return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ς/g, 'σ').replace(/[’']/g, ' ');
  }

  function words(s) { return s.split(/[^a-zͰ-Ͽ]+/).filter(Boolean); }

  function detect(text, fallback) {
    if (/[Ͱ-Ͽ]/.test(text)) return 'el';
    var w = words(norm(text)), best = fallback, top = 0;
    Object.keys(HINTS).forEach(function (l) {
      var list = HINTS[l].split(' '), n = 0;
      w.forEach(function (x) { if (list.indexOf(x) !== -1) n++; });
      if (n > top) { top = n; best = l; }
    });
    return best;
  }

  var esc = function (k) { return k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  var MATCHERS = INTENTS.map(function (it) {
    var parts = it.kw.map(function (k) {
      var whole = k.slice(-1) === '!';
      var body = esc(norm(whole ? k.slice(0, -1) : k));
      return '(?:^|[^a-z\\u0370-\\u03ff])' + body + (whole ? '(?![a-z\\u0370-\\u03ff])' : '');
    });
    return { id: it.id, re: new RegExp(parts.join('|')) };
  });

  function intentOf(text) {
    var t = norm(text);
    for (var i = 0; i < MATCHERS.length; i++) if (MATCHERS[i].re.test(t)) return MATCHERS[i].id;
    return 'staff';
  }

  // --- UI ---
  var log = document.getElementById('log');
  var feed = document.getElementById('feed');
  var form = document.getElementById('compose');
  var input = document.getElementById('q');
  var suggest = document.getElementById('suggest');
  var langsBox = document.getElementById('langs');
  var detected = document.getElementById('detected');
  var lang = 'en', counts = { auto: 0, staff: 0 }, seen = {};
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function bubble(cls, text, tag) {
    var d = document.createElement('div');
    d.className = 'msg ' + cls;
    d.textContent = text;
    if (tag) { var s = document.createElement('span'); s.className = 'tag'; s.textContent = tag; d.appendChild(s); }
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
  }

  function setLang(l) {
    lang = l;
    detected.textContent = LANGS[l];
    Array.prototype.forEach.call(langsBox.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === l)); });
    suggest.textContent = '';
    SUGGEST[l].forEach(function (q) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.textContent = q; b.lang = l;
      b.addEventListener('click', function () { ask(q); });
      suggest.appendChild(b);
    });
    input.placeholder = { en: 'Type a question…', el: 'Γράψτε μια ερώτηση…', de: 'Ihre Frage…', fr: 'Votre question…', it: 'La vostra domanda…' }[l];
  }

  function record(text, l, id) {
    var empty = feed.querySelector('.empty');
    if (empty) empty.remove();
    var li = document.createElement('li');
    var b = document.createElement('b');
    if (id === 'staff') { li.className = 'alert'; b.textContent = 'For reception · ' + LANGS[l] + ': '; counts.staff++; }
    else { b.textContent = 'Answered (' + SHORT[id] + ') · ' + LANGS[l] + ': '; counts.auto++; }
    li.appendChild(b);
    li.appendChild(document.createTextNode('“' + text + '”'));
    feed.insertBefore(li, feed.firstChild);
    seen[l] = true;
    document.getElementById('s-auto').textContent = counts.auto;
    document.getElementById('s-staff').textContent = counts.staff;
    document.getElementById('s-lang').textContent = Object.keys(seen).length;
  }

  function ask(text) {
    text = text.trim();
    if (!text) return;
    var l = detect(text, lang);
    if (l !== lang) setLang(l);
    bubble('me', text);
    var id = intentOf(text);
    record(text, l, id);
    var t = document.createElement('div');
    t.className = 'typing'; t.textContent = '…';
    log.appendChild(t); log.scrollTop = log.scrollHeight;
    setTimeout(function () {
      t.remove();
      bubble('bot', A[id][l], id === 'staff' ? 'Sent to reception' : LANGS[l]);
    }, reduce ? 0 : 450);
  }

  Object.keys(LANGS).forEach(function (l) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.lang = l; b.lang = l; b.textContent = LANGS[l];
    b.addEventListener('click', function () { setLang(l); bubble('bot', A.hello[l]); });
    langsBox.appendChild(b);
  });

  form.addEventListener('submit', function (e) { e.preventDefault(); ask(input.value); input.value = ''; });
  setLang('en');
  bubble('bot', A.hello.en);

  // For tests.
  window.__hotelDemo = { detect: detect, intentOf: intentOf };
})();
