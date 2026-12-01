// Olouomo Lab — script partagé (léger, sans dépendance externe)
document.addEventListener('DOMContentLoaded', () => {

  // Menu mobile
  const toggle = document.querySelector('.menu-toggle');
  const navMenu = document.querySelector('nav ul');
  if (toggle && navMenu) {
    const setMenu = (open) => {
      navMenu.classList.toggle('show', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    };
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setMenu(!navMenu.classList.contains('show'));
    });
    // Fermeture : clic sur un lien, clic en dehors du panneau, touche Échap
    navMenu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
    document.addEventListener('click', (e) => {
      if (navMenu.classList.contains('show') && !navMenu.contains(e.target)) setMenu(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && navMenu.classList.contains('show')) { setMenu(false); toggle.focus(); }
    });
  }

  // Lien de navigation actif (au cas où non défini côté HTML)
  if (!document.querySelector('nav a.active')) {
    const currentPage = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '');
    document.querySelectorAll('nav a').forEach(link => {
      const href = (link.getAttribute('href') || '').replace(/\.html$/, '');
      if (href === currentPage) link.classList.add('active');
    });
  }

  // Révélation au défilement
  const io = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('in');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));

  // FAQ accordéon fluide (natif <details>, pas de JS nécessaire au-delà du CSS)

  // Compteurs animés (chiffres qui montent au scroll)
  const counters = document.querySelectorAll('[data-count]');
  if (counters.length) {
    const counterIO = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const target = parseInt(el.getAttribute('data-count'), 10) || 0;
        const suffix = el.getAttribute('data-suffix') || '';
        const duration = 1400;
        const start = performance.now();
        function tick(now) {
          const progress = Math.min((now - start) / duration, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          el.textContent = Math.round(eased * target) + suffix;
          if (progress < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
        counterIO.unobserve(el);
      });
    }, { threshold: 0.4 });
    counters.forEach(el => counterIO.observe(el));
  }

  // Formulaire de contact (retour visuel simple, envoi géré par Netlify Forms)
  const form = document.querySelector('form.contact-form[name="contact"]');
  if (form) {
    form.addEventListener('submit', (e) => {
      const successMsg = document.querySelector('.form-success');
      if (form.hasAttribute('data-netlify')) {
        // Laisse Netlify traiter l'envoi ; affichage optimiste
      }
      if (successMsg) {
        setTimeout(() => { successMsg.style.display = 'block'; }, 300);
      }
    });
  }

});

// ---------------------------------------------------------------------------
// Suivi des conversions Google Analytics 4 (événements à marquer « clés » dans GA4)
//   generate_lead  : formulaire de contact / devis envoyé (method: formulaire)
//   contact_email  : clic sur une adresse e-mail (mailto:)
//   contact_phone  : clic sur un numéro de téléphone (tel:)
//   cta_devis      : clic sur un bouton menant au formulaire (contact.html…)
// (L'assistant IA envoie déjà assistant_open, assistant_message et generate_lead.)
// ---------------------------------------------------------------------------
(function () {
  function track(name, params, cb) {
    var done = false;
    var finish = function () { if (!done) { done = true; if (cb) cb(); } };
    try {
      if (window.gtag) {
        window.gtag('event', name, Object.assign({ page_path: location.pathname, transport_type: 'beacon', event_callback: finish }, params || {}));
        if (cb) setTimeout(finish, 900); // n'empêche jamais l'envoi si GA est bloqué
        return;
      }
    } catch (e) {}
    finish();
  }

  // Formulaires Netlify « contact » (page d'accueil + page contact)
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || f.getAttribute('name') !== 'contact' || f.dataset.olabSent) return;
    e.preventDefault();
    f.dataset.olabSent = '1';
    var subj = f.querySelector('[name="subject"]');
    track('generate_lead', {
      method: 'formulaire',
      sujet: subj ? subj.value : 'non précisé',
      emplacement: f.classList.contains('devis-form') ? 'accueil' : 'page_contact'
    }, function () { HTMLFormElement.prototype.submit.call(f); });
  }, true);

  // Clics sur e-mail, téléphone et boutons « devis / contact »
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href') || '';
    var label = (a.textContent || a.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (href.indexOf('mailto:') === 0) {
      track('contact_email', { link_text: label });
    } else if (href.indexOf('tel:') === 0) {
      track('contact_phone', { link_text: label });
    } else if (/(^|\/)contact(\.html)?([?#]|$)/.test(href) && !/(^|\/)contact(\.html)?$/.test(location.pathname)) {
      var m = href.match(/[?&]sujet=([^&#]*)/);
      track('cta_devis', { link_text: label, sujet: m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : 'contact' });
    }
  }, true);
})();
