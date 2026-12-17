/* Renders the Gemini LTD reconstruction from config.js and wires interactions.
 * Vanilla JS, no build step. Placeholder media lives in ./assets.
 */
(function () {
  "use strict";

  var C = window.GEMINI_CONFIG;
  var app = document.getElementById("app");

  function esc(value) {
    return String(value).replace(/[&<>"]/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch];
    });
  }

  /* Internal detail pages are not part of this reconstruction: honest toast instead of a fake page. */
  function actionLink(action, cls, label) {
    var text = label || action.label;
    if (action.unbuilt) {
      return (
        '<a class="' + cls + '" href="#" data-unbuilt="' + esc(text) + '">' + esc(text) + "</a>"
      );
    }
    return '<a class="' + cls + '" href="' + esc(action.href) + '">' + esc(text) + "</a>";
  }

  function detailLink(cls, label) {
    return '<a class="' + cls + '" href="#" data-unbuilt="' + esc(label) + '">' + esc(label) + "</a>";
  }

  /* ---------------- header ---------------- */

  function header() {
    var nav = C.nav
      .map(function (item) {
        return '<a href="' + esc(item.href) + '">' + esc(item.label) + "</a>";
      })
      .join("");
    var mobile = C.nav
      .map(function (item) {
        return '<a href="' + esc(item.href) + '">' + esc(item.label) + "</a>";
      })
      .join("");
    return (
      '<header class="site-header">' +
      '<div class="container header-inner">' +
      '<a class="brand" href="#top" aria-label="' + esc(C.brand.name) + ' home">' +
      '<span class="brand-mark" aria-hidden="true">' + esc(C.brand.mark) + "</span>" +
      '<span class="brand-name">' + esc(C.brand.wordmark) + '<span class="brand-ltd">' + esc(C.brand.wordmarkSub) + "</span></span>" +
      "</a>" +
      '<nav class="desktop-nav" aria-label="Primary">' + nav + "</nav>" +
      '<div class="header-actions">' +
      actionLink(C.navCta, "pill pill-primary") +
      '<button class="menu-btn" type="button" aria-expanded="false" aria-controls="mobile-menu">Menu <span aria-hidden="true">≡</span></button>' +
      "</div></div>" +
      '<div class="mobile-menu" id="mobile-menu" hidden><nav aria-label="Mobile">' + mobile + "</nav>" +
      actionLink(C.navCta, "pill pill-primary mobile-cta") +
      "</div></header>"
    );
  }

  /* ---------------- hero ---------------- */

  function hero() {
    return (
      '<section class="hero" id="top" aria-label="Introduction">' +
      '<div class="hero-stage" aria-hidden="true"><canvas id="hero-canvas"></canvas>' +
      '<svg class="hero-orbits" viewBox="0 0 1100 550" focusable="false">' +
      '<ellipse cx="550" cy="275" rx="470" ry="150"></ellipse>' +
      '<ellipse cx="550" cy="275" rx="420" ry="118" transform="rotate(-10 550 275)"></ellipse>' +
      '<ellipse cx="550" cy="275" rx="510" ry="182" transform="rotate(8 550 275)"></ellipse>' +
      '<g class="orbit-spin"><circle cx="1020" cy="275" r="3.5" fill="#f97316"></circle></g>' +
      "</svg></div>" +
      '<div class="hero-content">' +
      '<p class="eyebrow">' + esc(C.hero.eyebrow) + "</p>" +
      "<h1>" +
      '<span class="h1-light">' + esc(C.hero.titleLight) + "</span>" +
      '<span class="h1-heavy">' + esc(C.hero.titleHeavy) + "</span>" +
      "</h1>" +
      '<p class="hero-copy">' + esc(C.hero.paragraph) + "</p>" +
      '<div class="hero-ctas">' +
      actionLink(C.hero.primaryCta, "pill pill-primary") +
      actionLink(C.hero.secondaryCta, "pill pill-ghost") +
      "</div>" +
      '<a class="scroll-cue" href="#services">' + esc(C.hero.scrollCue) +
      '<span class="scroll-line" aria-hidden="true"></span></a>' +
      "</div></section>"
    );
  }

  /* ---------------- marquee ---------------- */

  function marquee() {
    var items = C.marquee
      .map(function (m) {
        return "<span>" + esc(m) + "</span>";
      })
      .join("");
    return (
      '<div class="marquee" aria-hidden="true"><div class="marquee-track">' + items + items +
      "</div></div>"
    );
  }

  /* ---------------- metrics ---------------- */

  function metrics() {
    var cells = C.metrics
      .map(function (m) {
        return (
          '<div class="metric reveal"><span class="metric-value">' + esc(m.value) + "</span>" +
          '<span class="metric-label">' + esc(m.label) + "</span></div>"
        );
      })
      .join("");
    return '<div class="metrics container" role="list" aria-label="At a glance">' + cells + "</div>";
  }

  /* ---------------- about ---------------- */

  function about() {
    var f = C.about.founder;
    return (
      '<section class="about container" id="about" aria-labelledby="about-title">' +
      '<p class="section-label reveal">' + esc(C.about.label) + "</p>" +
      '<h2 class="statement reveal" id="about-title" data-delay="1">' + esc(C.about.statement) + "</h2>" +
      '<div class="founder reveal" data-delay="2">' +
      '<img src="' + esc(f.image) + '" alt="Portrait placeholder for ' + esc(f.name) + '" width="84" height="84" loading="lazy">' +
      '<div class="founder-info"><strong>' + esc(f.name) + "</strong>" +
      "<span>" + esc(f.role) + " — " + esc(f.note) + "</span></div>" +
      actionLink(f.cta, "link-arrow") +
      "</div></section>"
    );
  }

  /* ---------------- services ---------------- */

  function services() {
    var cards = C.services.items
      .map(function (s, i) {
        var features = s.features
          .map(function (f) {
            return "<li>" + esc(f) + "</li>";
          })
          .join("");
        return (
          '<article class="service-card reveal" data-delay="' + (i % 3) + '">' +
          '<div class="service-media"><img src="' + esc(s.image) + '" alt="' + esc(s.title) + ' imagery placeholder" width="800" height="600" loading="lazy">' +
          '<span class="service-index">' + String(i + 1).padStart(2, "0") + "</span></div>" +
          "<h3>" + esc(s.title) + "</h3>" +
          '<p class="ideal">' + esc(s.ideal) + "</p>" +
          '<ul class="service-features">' + features + "</ul>" +
          detailLink("link-arrow", "View " + s.title) +
          "</article>"
        );
      })
      .join("");
    return (
      '<section class="services" id="services" aria-labelledby="services-title">' +
      '<div class="container">' +
      '<div class="section-head reveal">' +
      "<div><p class=\"section-label\">" + esc(C.services.label) + "</p>" +
      '<h2 id="services-title">' + esc(C.services.heading) + "</h2></div>" +
      '<p class="lede">' + esc(C.services.intro) + "</p>" +
      actionLink(C.services.all, "link-arrow") +
      "</div>" +
      '<div class="service-grid">' + cards + "</div>" +
      "</div></section>"
    );
  }

  /* ---------------- why ---------------- */

  function why() {
    var cards = C.why.items
      .map(function (w, i) {
        return (
          '<article class="why-card reveal" data-delay="' + (i % 4) + '">' +
          '<img src="' + esc(w.image) + '" alt="" width="640" height="420" loading="lazy">' +
          "<h3>" + esc(w.title) + "</h3>" +
          "<p>" + esc(w.desc) + "</p></article>"
        );
      })
      .join("");
    return (
      '<section class="why" aria-labelledby="why-title">' +
      '<div class="container">' +
      '<div class="section-head reveal"><div><p class="section-label">' + esc(C.why.label) + "</p>" +
      '<h2 id="why-title">Why Gemini</h2></div></div>' +
      '<div class="why-grid">' + cards + "</div>" +
      "</div></section>"
    );
  }

  /* ---------------- work ---------------- */

  function work() {
    var cards = C.work.projects
      .map(function (p, i) {
        var tags = p.tags
          .map(function (tag) {
            return "<span>" + esc(tag) + "</span>";
          })
          .join("");
        return (
          '<article class="project-card' + (i === 0 ? " featured" : "") + ' reveal" data-delay="' +
          (i % 3) + '">' +
          '<img src="' + esc(p.cover) + '" alt="' + esc(p.name) + ' cover placeholder" width="900" height="620" loading="lazy">' +
          '<span class="node-label mono">NODE ' + String(i + 1).padStart(2, "0") + " · CASE STUDY</span>" +
          '<div class="project-tags">' + tags + "</div>" +
          "<h3>" + esc(p.name) + "</h3>" +
          "<p>" + esc(p.meta) + "</p>" +
          detailLink("link-arrow", "View project") +
          "</article>"
        );
      })
      .join("");
    return (
      '<section class="work container" id="work" aria-labelledby="work-title">' +
      '<div class="section-head reveal"><div><p class="section-label">' + esc(C.work.label) + "</p>" +
      '<h2 id="work-title">' + esc(C.work.heading) + "</h2></div>" +
      actionLink(C.work.all, "link-arrow") +
      "</div>" +
      '<div class="work-mosaic">' + cards + "</div></section>"
    );
  }

  /* ---------------- process ---------------- */

  function process() {
    var steps = C.process.steps
      .map(function (s, i) {
        return (
          '<div class="step reveal" data-delay="' + (i % 3) + '">' +
          '<span class="step-n">' + esc(s.n) + "</span>" +
          "<h3>" + esc(s.title) + "</h3>" +
          "<p>" + esc(s.desc) + "</p></div>"
        );
      })
      .join("");
    return (
      '<section class="process" aria-labelledby="process-title">' +
      '<div class="container">' +
      '<div class="section-head reveal"><div><p class="section-label">' + esc(C.process.label) + "</p>" +
      '<h2 id="process-title">How we work</h2></div></div>' +
      '<div class="process-grid">' + steps + "</div>" +
      '<div class="trace reveal" data-delay="1">' +
      '<div class="trace-head"><span class="trace-dot" aria-hidden="true"></span>' +
      '<span class="mono">' + esc(C.trace.label) + "</span>" +
      '<span class="mono trace-note">' + esc(C.trace.note) + "</span></div>" +
      '<h3 class="trace-title">' + esc(C.trace.title) + "</h3>" +
      '<div class="trace-body mono">' +
      C.trace.lines
        .map(function (line) {
          return (
            '<div class="trace-line"><span class="trace-who">' + esc(line.who) + "</span>" +
            '<span class="trace-text">' + esc(line.text) + "</span></div>"
          );
        })
        .join("") +
      "</div></div>" +
      "</div></section>"
    );
  }

  /* ---------------- insights ---------------- */

  function insights() {
    var cards = C.insights.articles
      .map(function (a, i) {
        return (
          '<article class="article-card reveal" data-delay="' + (i % 3) + '">' +
          '<img src="' + esc(a.image) + '" alt="Article imagery placeholder for ' + esc(a.title) + '" width="720" height="420" loading="lazy">' +
          '<div class="article-body">' +
          '<span class="article-cat">' + esc(a.category) + "</span>" +
          "<h3>" + esc(a.title) + "</h3>" +
          "<p>" + esc(a.desc) + "</p>" +
          '<span class="article-meta">' + esc(a.meta) + "</span>" +
          detailLink("link-arrow", "Read article") +
          "</div></article>"
        );
      })
      .join("");
    return (
      '<section class="insights" id="insights" aria-labelledby="insights-title">' +
      '<div class="container">' +
      '<div class="section-head reveal"><div><p class="section-label">' + esc(C.insights.label) + "</p>" +
      '<h2 id="insights-title">' + esc(C.insights.heading) + "</h2></div>" +
      actionLink(C.insights.all, "link-arrow") +
      "</div>" +
      '<div class="insight-grid">' + cards + "</div>" +
      "</div></section>"
    );
  }

  /* ---------------- faq ---------------- */

  function faq() {
    var items = C.faq.items
      .map(function (item) {
        return (
          '<details class="faq-item">' +
          "<summary>" + esc(item.q) + "</summary>" +
          "<p>" + esc(item.a) + "</p></details>"
        );
      })
      .join("");
    return (
      '<section class="faq" aria-labelledby="faq-title">' +
      '<div class="container faq-layout">' +
      '<div class="faq-intro reveal"><p class="section-label">' + esc(C.faq.label) + "</p>" +
      '<h2 id="faq-title" style="font-size: clamp(2rem, 3.6vw, 3rem); line-height: 1.05; letter-spacing: -0.03em; margin-top: 1rem;">' +
      esc(C.faq.heading) + "</h2><p>" + esc(C.faq.intro) + "</p></div>" +
      '<div class="faq-list reveal" data-delay="1">' + items + "</div>" +
      "</div></section>"
    );
  }

  /* ---------------- partners ---------------- */

  function partners() {
    var cells = C.partners.items
      .map(function (p) {
        return (
          '<div class="partner-cell"><img src="' + esc(p.logo) + '" alt="' + esc(p.name) + ' logo placeholder" width="240" height="80" loading="lazy"></div>'
        );
      })
      .join("");
    return (
      '<section class="partners" aria-labelledby="partners-title">' +
      '<div class="container">' +
      '<div class="section-head reveal"><div><p class="section-label">' + esc(C.partners.label) + "</p>" +
      '<h2 id="partners-title">' + esc(C.partners.heading) + "</h2></div>" +
      '<p class="lede">' + esc(C.partners.note) + "</p>" +
      actionLink(C.partners.all, "link-arrow") +
      "</div>" +
      '<div class="partner-grid reveal">' + cells + "</div>" +
      '<div class="partner-more reveal"><span>' + esc(C.partners.more) + "</span><span>Logo-only directory</span></div>" +
      "</div></section>"
    );
  }

  /* ---------------- contact ---------------- */

  function contact() {
    return (
      '<section class="contact" id="contact" aria-labelledby="contact-title">' +
      '<div class="container">' +
      '<h2 class="contact-title reveal" id="contact-title">' +
      "<span>" + esc(C.contact.eyebrow) + "</span>" +
      '<span class="warm">' + esc(C.contact.title) + "</span></h2>" +
      '<div class="contact-row reveal" data-delay="1">' +
      '<p class="contact-copy">' + esc(C.contact.text) + "</p>" +
      '<div class="contact-actions">' +
      actionLink(C.contact.primary, "pill pill-primary") +
      actionLink(C.contact.secondary, "pill pill-ghost") +
      "</div></div>" +
      '<div class="contact-direct reveal" data-delay="2">' +
      '<span class="section-label">' + esc(C.contact.directLabel) + "</span>" +
      '<a href="mailto:' + esc(C.contact.email) + '">' + esc(C.contact.email) + "</a>" +
      '<a href="tel:' + esc(C.contact.phone.replace(/[^+\d]/g, "")) + '">' + esc(C.contact.phone) + "</a>" +
      "</div></div></section>"
    );
  }

  /* ---------------- footer ---------------- */

  function footer() {
    var F = C.footer;
    var socials = F.socials
      .map(function (s) {
        return '<a href="' + esc(s.href) + '">' + esc(s.label) + "</a>";
      })
      .join("");
    var pages = F.pages
      .map(function (p) {
        return '<li><a href="' + esc(p.href) + '">' + esc(p.label) + "</a></li>";
      })
      .join("");
    var services = F.services
      .map(function (s) {
        return "<li>" + esc(s) + "</li>";
      })
      .join("");
    var legal = F.legal
      .map(function (l) {
        return '<a href="' + esc(l.href) + '">' + esc(l.label) + "</a>";
      })
      .join("");
    return (
      '<footer class="site-footer">' +
      '<div class="container">' +
      '<div class="footer-top">' +
      '<div class="footer-brand"><h2>' + esc(F.statement) + "</h2><p>" + esc(F.sub) + "</p>" +
      '<div class="footer-socials">' + socials + "</div></div>" +
      '<div class="footer-cols">' +
      '<div class="footer-col"><h3>' + esc(F.pagesLabel) + "</h3><ul>" + pages + "</ul></div>" +
      '<div class="footer-col"><h3>' + esc(F.servicesLabel) + "</h3><ul>" + services + "</ul></div>" +
      '<div class="footer-col"><h3>' + esc(F.studioLabel) + "</h3><address>" + esc(F.studio) + "</address></div>" +
      "</div></div>" +
      '<div class="footer-bottom"><span>' + esc(F.copyright) + "</span>" +
      '<div class="footer-legal">' + legal + "</div>" +
      '<span class="footer-credit">' + esc(F.credit) + "</span></div>" +
      "</div></footer>"
    );
  }

  /* ---------------- mount ---------------- */

  app.innerHTML =
    header() +
    '<main id="main-content">' +
    hero() +
    marquee() +
    metrics() +
    about() +
    services() +
    why() +
    work() +
    process() +
    insights() +
    faq() +
    partners() +
    contact() +
    "</main>" +
    footer();

  /* ---------------- interactions ---------------- */

  var canvas = document.getElementById("hero-canvas");
  if (canvas && window.initHero3D) window.initHero3D(canvas);

  var siteHeader = document.querySelector(".site-header");
  function onScroll() {
    siteHeader.classList.toggle("is-scrolled", window.scrollY > 12);
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  var menuBtn = document.querySelector(".menu-btn");
  var menu = document.getElementById("mobile-menu");
  function setMenu(open) {
    menu.hidden = !open;
    menuBtn.setAttribute("aria-expanded", String(open));
  }
  menuBtn.addEventListener("click", function () {
    setMenu(menu.hidden);
  });
  menu.addEventListener("click", function (e) {
    if (e.target.closest("a")) setMenu(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !menu.hidden) {
      setMenu(false);
      menuBtn.focus();
    }
  });

  /* Scroll-linked states restore on reverse scroll (no one-shot reveals). */
  if ("IntersectionObserver" in window) {
    var revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          entry.target.classList.toggle("is-in", entry.isIntersecting);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -48px 0px" },
    );
    document.querySelectorAll(".reveal").forEach(function (el) {
      revealObserver.observe(el);
    });
  } else {
    document.querySelectorAll(".reveal").forEach(function (el) {
      el.classList.add("is-in");
    });
  }

  var toast = document.getElementById("toast");
  var toastTimer = 0;
  function showToast(message) {
    toast.textContent = message;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.hidden = true;
    }, 2800);
  }
  document.addEventListener("click", function (e) {
    var link = e.target.closest("[data-unbuilt]");
    if (link) {
      e.preventDefault();
      showToast("“" + link.getAttribute("data-unbuilt") + "” detail page is not part of this reconstruction.");
    }
  });
})();
