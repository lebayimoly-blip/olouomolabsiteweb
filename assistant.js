/* Assistant OLOUOMO LAB — bulle de discussion du site
   À inclure sur chaque page, juste avant la fin du body : script src="/assistant.js" defer
   Envoie à Google Analytics : assistant_open, assistant_message (sujet), generate_lead. */
(function () {
  if (window.__olabAssist) return; window.__olabAssist = true;

  var API = '/api/assistant';
  var DEMO = !!window.OLAB_ASSISTANT_DEMO; // mode démonstration : réponses simulées, sans IA
  var page = location.pathname.replace(/\.html$/, '') || '/';
  var KEY = 'olab-assist-v1';

  // ---------- Accueil adapté à la page visitée ----------
  var CONTEXT = [
    [/formation/, 'Vous vous intéressez à nos formations ? Je peux vous présenter les modules, les formats (entreprise, école, grand public) ou vous aider à demander un devis.',
      ['Former mon équipe', 'Prochaines sessions', 'Formation gratuite ?'], 'Former votre équipe à l\'IA ? Posez-moi vos questions.'],
    [/services|tarif/, 'Une question sur nos services ou nos tarifs ? Dites-moi ce que vous voulez réaliser, je vous oriente vers la bonne formule.',
      ['Prix d\'un site web', 'Installer des caméras', 'Audit cybersécurité'], 'Quelle formule pour votre projet ? Je vous oriente.'],
    [/archiva/, 'ARCHIVA numérise et classe les archives et le courrier. Vous souhaitez une solution semblable pour votre structure ?',
      ['Une solution pour mon administration', 'Comment ça marche ?'], 'Une solution d\'archivage pour votre structure ?'],
    [/caisseami/, 'CAISSEAMI aide les commerçantes à suivre leurs ventes et dépenses, sans internet. Une question sur l\'application ?',
      ['Comment l\'installer ?', 'Comment noter une vente ?'], 'Une question sur CAISSEAMI ?'],
    [/outils|revisia/, 'Bienvenue dans nos outils gratuits ! Je peux vous expliquer RévisIA, CAISSEAMI ou le Hub des IA.',
      ['C\'est quoi RévisIA ?', 'Le Hub des IA', 'Une appli sur mesure'], 'Besoin d\'aide avec nos outils gratuits ?'],
    [/.*/, 'Bonjour ! Je suis l\'assistant d\'OLOUOMO LAB. Site web, application, caméras, cybersécurité ou formation à l\'IA : que puis-je faire pour vous ?',
      ['Créer un site web', 'Une application sur mesure', 'Installer des caméras', 'Se former à l\'IA'], 'Un projet en tête ? Posez-moi votre question, je réponds tout de suite.']
  ];
  var ctx = CONTEXT.find(function (c) { return c[0].test(page); });

  // ---------- État de la conversation (gardé pendant la visite) ----------
  var state = { messages: [], leadSent: false, session: null };
  try { var saved = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (saved) state = saved; } catch (e) {}
  if (!state.session) state.session = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
  function track(name, params) { try { if (window.gtag) window.gtag('event', name, params || {}); } catch (e) {} }

  // ---------- Construction de l'interface ----------
  if (!document.querySelector('link[href$="assistant.css"]')) {
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/assistant.css'; document.head.appendChild(css);
  }
  var ICON_CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  var ICON_SEND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>';

  var root = document.createElement('div');
  root.className = 'olab-assist'; root.dataset.open = 'false';
  root.innerHTML =
    '<div class="olab-assist__teaser" hidden><button type="button" aria-label="Masquer">×</button><span></span></div>' +
    '<button type="button" class="olab-assist__btn" aria-haspopup="dialog" aria-label="Ouvrir l\'assistant"><span class="olab-assist__dot">' + ICON_CHAT + '</span><span class="olab-assist__label">Une question ?</span></button>' +
    '<div class="olab-assist__panel" role="dialog" aria-label="Assistant OLOUOMO LAB">' +
      '<div class="olab-assist__head"><img src="/assets/logo-symbole.png" alt=""><div><strong>Assistant OLOUOMO LAB</strong><small>Répond tout de suite</small></div>' +
      '<button type="button" class="olab-assist__close" aria-label="Fermer">×</button></div>' +
      '<div class="olab-assist__body" aria-live="polite"></div>' +
      '<form class="olab-assist__form"><label class="sr-only" for="olab-q" style="position:absolute;left:-9999px">Votre message</label>' +
      '<textarea id="olab-q" rows="1" maxlength="1200" placeholder="Écrivez votre question…"></textarea>' +
      '<button type="submit" aria-label="Envoyer">' + ICON_SEND + '</button></form>' +
      '<div class="olab-assist__foot">Assistant IA : vérifiez les informations importantes avec notre équipe. Questions enregistrées anonymement pour améliorer le service. <a href="/legal">Confidentialité</a></div>' +
    '</div>';
  document.body.appendChild(root);

  var body = root.querySelector('.olab-assist__body');
  var form = root.querySelector('.olab-assist__form');
  var input = root.querySelector('textarea');
  var sendBtn = form.querySelector('button');
  var teaser = root.querySelector('.olab-assist__teaser');
  var busy = false;

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // Liens vers les pages du site et l'e-mail rendus cliquables ; **gras** simple
  function format(t) {
    return esc(t)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[\s(])\/(services|formation|outils|caisseami|revisia|archiva|about|contact|blog|outils#hub-ia)(?=[\s.,;:!?)]|$)/g, '$1<a href="/$2">/$2</a>')
      .replace(/contact@olouomolab\.com/g, '<a href="mailto:contact@olouomolab.com">contact@olouomolab.com</a>');
  }
  function bubble(role, text) {
    var d = document.createElement('div');
    d.className = 'olab-msg olab-msg--' + (role === 'user' ? 'user' : 'bot');
    d.innerHTML = role === 'user' ? esc(text) : format(text);
    body.appendChild(d); body.scrollTop = body.scrollHeight; return d;
  }
  function chips(list) {
    var w = document.createElement('div'); w.className = 'olab-chips';
    list.forEach(function (c) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = c;
      b.onclick = function () { w.remove(); send(c); }; w.appendChild(b);
    });
    body.appendChild(w); body.scrollTop = body.scrollHeight;
  }

  // ---------- Formulaire prospect (Netlify Forms : « assistant-prospect ») ----------
  function leadForm(sujet) {
    if (state.leadSent || body.querySelector('.olab-lead')) return;
    var f = document.createElement('form'); f.className = 'olab-lead';
    f.innerHTML = '<p>Laissez vos coordonnées, l\'équipe vous recontacte sous 2 h ouvrées</p>' +
      '<input name="nom" required maxlength="80" placeholder="Votre nom" autocomplete="name">' +
      '<input name="coordonnees" required maxlength="120" placeholder="Téléphone ou e-mail" autocomplete="email">' +
      '<input name="organisation" maxlength="100" placeholder="Organisation (facultatif)" autocomplete="organization">' +
      '<button type="submit">Être recontacté</button><small>Vos coordonnées servent uniquement à vous répondre.</small>';
    f.onsubmit = function (e) {
      e.preventDefault();
      var fd = new FormData(f);
      var recap = state.messages.filter(function (m) { return m.role === 'user'; }).map(function (m) { return '- ' + m.content; }).join('\n').slice(0, 1500);
      var data = new URLSearchParams({ 'form-name': 'assistant-prospect', nom: fd.get('nom'), coordonnees: fd.get('coordonnees'),
        organisation: fd.get('organisation') || '', sujet: sujet || '', page: page, conversation: recap });
      f.querySelector('button').disabled = true;
      var done = function () {
        state.leadSent = true; save(); track('generate_lead', { method: 'assistant', sujet: sujet || 'autre' });
        f.className = 'olab-lead olab-lead--ok'; f.textContent = 'Merci ' + fd.get('nom') + ' ! Votre demande est bien transmise à l\'équipe.';
      };
      if (DEMO) return done();
      fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: data.toString() })
        .then(function (r) { if (!r.ok) throw 0; done(); })
        .catch(function () { f.querySelector('button').disabled = false; f.querySelector('small').textContent = 'Envoi impossible. Écrivez-nous à contact@olouomolab.com.'; });
    };
    body.appendChild(f); body.scrollTop = body.scrollHeight;
  }

  // ---------- Envoi d'un message ----------
  function ask(messages) {
    if (DEMO) return demoReply(messages[messages.length - 1].content);
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: messages, page: page, session: state.session }) })
      .then(function (r) { return r.json(); });
  }
  function send(text) {
    text = String(text || '').trim(); if (!text || busy) return;
    busy = true; sendBtn.disabled = true;
    body.querySelectorAll('.olab-chips').forEach(function (c) { c.remove(); });
    bubble('user', text); state.messages.push({ role: 'user', content: text }); save();
    var typing = document.createElement('div'); typing.className = 'olab-msg olab-msg--bot olab-msg--typing';
    typing.innerHTML = '<span></span><span></span><span></span>'; body.appendChild(typing); body.scrollTop = body.scrollHeight;
    ask(state.messages.slice(-8)).then(function (res) {
      typing.remove();
      var reply = (res && (res.reply || res.error)) || 'Désolé, je n\'ai pas pu répondre. Écrivez-nous à contact@olouomolab.com.';
      bubble('bot', reply); state.messages.push({ role: 'assistant', content: reply }); save();
      track('assistant_message', { sujet: (res && res.sujet) || 'autre', page_path: page });
      if (res && res.contact) leadForm(res.sujet);
    }).catch(function () {
      typing.remove(); bubble('bot', 'Connexion impossible pour le moment. Vous pouvez nous écrire à contact@olouomolab.com.');
    }).then(function () { busy = false; sendBtn.disabled = false; input.focus(); });
  }

  // ---------- Ouverture / fermeture ----------
  function open() {
    root.dataset.open = 'true'; teaser.hidden = true;
    if (!body.childElementCount) {
      if (state.messages.length) state.messages.forEach(function (m) { bubble(m.role, m.content); });
      else { bubble('bot', ctx[1]); chips(ctx[2]); }
    }
    track('assistant_open', { page_path: page });
    setTimeout(function () { input.focus(); }, 50);
  }
  root.querySelector('.olab-assist__btn').onclick = open;
  root.querySelector('.olab-assist__close').onclick = function () { root.dataset.open = 'false'; };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && root.dataset.open === 'true') root.dataset.open = 'false'; });
  form.onsubmit = function (e) { e.preventDefault(); var t = input.value; input.value = ''; input.style.height = ''; send(t); };
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  input.addEventListener('input', function () { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 110) + 'px'; });

  // Petite invitation après 12 s, une seule fois par visite
  try {
    if (!sessionStorage.getItem(KEY + '-teaser') && !state.messages.length) {
      setTimeout(function () {
        if (root.dataset.open === 'true') return;
        teaser.querySelector('span').textContent = ctx[3];
        teaser.hidden = false; sessionStorage.setItem(KEY + '-teaser', '1');
      }, DEMO ? 1500 : 12000);
    }
  } catch (e) {}
  teaser.querySelector('button').onclick = function (e) { e.stopPropagation(); teaser.hidden = true; };
  teaser.querySelector('span').onclick = open;

  // ---------- Réponses simulées (mode démonstration uniquement) ----------
  function demoReply(q) {
    var t = q.toLowerCase(), r;
    if (/prix|tarif|co[uû]t|combien/.test(t) && /site/.test(t) || /site web|cr[ée]er un site/.test(t))
      r = { reply: 'Nous avons deux formules : **Starter à 150 000 FCFA** (5 pages, SEO de base, hébergement 1 an) et **Pro à 350 000 FCFA** (15 pages + blog, SEO pro, maintenance 3 mois). Livraison en 2 à 5 jours si vous avez vos textes et votre logo.\n\nC\'est pour quel type d\'activité ?', sujet: 'site_web', contact: false };
    else if (/cam[ée]ra|surveillance|biom/.test(t))
      r = { reply: 'Nous installons des caméras IP 4K Hikvision / Dahua, visibles depuis votre téléphone, avec stockage cloud 30 jours. L\'installation se fait en 48 h.\n\nLe prix dépend du nombre de caméras et des locaux : laissez vos coordonnées et un technicien vous fait un devis.', sujet: 'cameras', contact: true };
    else if (/form|ia\b|intelligence|excel|word/.test(t))
      r = { reply: 'Nous formons à l\'IA et à la bureautique (Word, Excel, PowerPoint) : en entreprise, en établissement scolaire ou en session grand public gratuite. Plus de 200 personnes formées en 2026.\n\nVous souhaitez former une équipe ou vous former vous-même ? Voir /formation', sujet: 'formation', contact: false };
    else if (/[ée]quipe|entreprise|devis|projet|application|appli/.test(t))
      r = { reply: 'Avec plaisir ! Pour vous préparer un devis précis, l\'équipe a besoin de quelques détails sur votre projet. Laissez vos coordonnées ci-dessous : réponse sous 2 h ouvrées.', sujet: 'application', contact: true };
    else r = { reply: 'Je peux vous renseigner sur nos sites web, applications, caméras, cybersécurité et formations. Que souhaitez-vous réaliser ?', sujet: 'autre', contact: false };
    return new Promise(function (res) { setTimeout(function () { res(r); }, 900); });
  }
})();
