/* صيد المافيا — تفاعلات الموقع */
(function () {
  'use strict';

  var doc = document;
  var html = doc.documentElement;

  /* السنة الحالية */
  var year = doc.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  /* روابط الأقسام عند فتح الصفحة مباشرة بلاحقة # */
  if (location.hash) {
    var target = doc.getElementById(location.hash.slice(1));
    if (target) {
      html.style.scrollBehavior = 'auto';
      target.scrollIntoView();
      requestAnimationFrame(function () {
        html.style.scrollBehavior = '';
      });
    }
  }

  /* ظل الهيدر عند التمرير */
  var header = doc.getElementById('siteHeader');
  if (header) {
    var onScroll = function () {
      header.classList.toggle('is-scrolled', window.scrollY > 8);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* قائمة الجوال */
  var nav = doc.getElementById('primaryNav');
  var navToggle = doc.getElementById('navToggle');
  var closeNav = function () {
    if (!nav || !navToggle) return;
    nav.classList.remove('is-open');
    navToggle.setAttribute('aria-expanded', 'false');
    navToggle.setAttribute('aria-label', 'فتح القائمة');
  };

  if (nav && navToggle) {
    navToggle.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      navToggle.setAttribute('aria-label', open ? 'إغلاق القائمة' : 'فتح القائمة');
    });

    nav.addEventListener('click', function (event) {
      if (event.target.closest('a')) closeNav();
    });

    doc.addEventListener('click', function (event) {
      if (!nav.classList.contains('is-open')) return;
      if (nav.contains(event.target) || navToggle.contains(event.target)) return;
      closeNav();
    });

    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closeNav();
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth > 900) closeNav();
    });
  }

  /* كشف العناصر عند التمرير */
  var revealItems = Array.prototype.slice.call(doc.querySelectorAll('.reveal'));
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!('IntersectionObserver' in window) || reduceMotion) {
    revealItems.forEach(function (item) { item.classList.add('is-visible'); });
  } else {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -36px 0px' });

    revealItems.forEach(function (item) { observer.observe(item); });
  }

  /* عارض لقطات الشاشة */
  var lightbox = doc.getElementById('lightbox');
  var lightboxImg = doc.getElementById('lightboxImg');
  var lightboxCap = doc.getElementById('lightboxCap');
  var lightboxClose = doc.getElementById('lightboxClose');
  var shots = Array.prototype.slice.call(doc.querySelectorAll('.shot[data-shot]'));
  var lastFocus = null;

  if (lightbox && lightboxImg && lightboxCap && lightboxClose && shots.length) {
    var openLightbox = function (shot) {
      var img = shot.querySelector('img');
      lastFocus = doc.activeElement;
      lightboxImg.src = shot.getAttribute('data-shot');
      lightboxImg.alt = img ? img.alt : '';
      lightboxCap.textContent = shot.getAttribute('data-caption') || '';
      lightbox.classList.add('is-open');
      lightbox.setAttribute('aria-hidden', 'false');
      doc.body.classList.add('no-scroll');
      lightboxClose.focus();
    };

    var closeLightbox = function () {
      lightbox.classList.remove('is-open');
      lightbox.setAttribute('aria-hidden', 'true');
      doc.body.classList.remove('no-scroll');
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
      lastFocus = null;
      window.setTimeout(function () {
        if (lightbox.classList.contains('is-open')) return;
        lightboxImg.removeAttribute('src');
        lightboxCap.textContent = '';
      }, 220);
    };

    shots.forEach(function (shot) {
      shot.addEventListener('click', function () { openLightbox(shot); });
    });

    lightboxClose.addEventListener('click', closeLightbox);

    lightbox.addEventListener('click', function (event) {
      if (event.target === lightbox) closeLightbox();
    });

    doc.addEventListener('keydown', function (event) {
      if (!lightbox.classList.contains('is-open')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeLightbox();
      } else if (event.key === 'Tab') {
        /* العنصر الوحيد القابل للتركيز داخل العارض هو زر الإغلاق */
        event.preventDefault();
        lightboxClose.focus();
      }
    });
  }

  /* نسخ بصمة SHA-256 */
  var copyBtn = doc.getElementById('copySha');
  if (copyBtn) {
    var label = copyBtn.querySelector('span');
    var defaultLabel = label ? label.textContent : '';
    var resetTimer = 0;

    var fallbackCopy = function (text) {
      var area = doc.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      doc.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = doc.execCommand('copy'); } catch (err) { ok = false; }
      doc.body.removeChild(area);
      return ok;
    };

    copyBtn.addEventListener('click', function () {
      var text = copyBtn.getAttribute('data-copy') || '';
      if (!text) return;

      var done = function (ok) {
        if (!label) return;
        label.textContent = ok ? 'تم النسخ' : 'تعذّر النسخ';
        window.clearTimeout(resetTimer);
        resetTimer = window.setTimeout(function () {
          label.textContent = defaultLabel;
        }, 2200);
      };

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () {
          done(fallbackCopy(text));
        });
      } else {
        done(fallbackCopy(text));
      }
    });
  }
})();
