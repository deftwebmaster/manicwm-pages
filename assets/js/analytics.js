(() => {
  'use strict';

  const MEASUREMENT_ID = 'G-Q78NF1P1T0';
  const PRODUCTION_HOSTS = new Set(['manicwebmaster.com', 'www.manicwebmaster.com']);
  const CTA_PATHS = new Set(['/fix/', '/design/', '/logos/']);
  const params = new URLSearchParams(location.search);
  const debug = params.get('ga_debug') === '1';
  const production = PRODUCTION_HOSTS.has(location.hostname);

  if (!production && !debug) return;

  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments);
  }
  window.gtag = gtag;

  gtag('js', new Date());
  const config = { transport_type: 'beacon' };
  if (debug) config.debug_mode = true;
  gtag('config', MEASUREMENT_ID, config);

  const tag = document.createElement('script');
  tag.async = true;
  tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + MEASUREMENT_ID;
  document.head.appendChild(tag);

  function pagePath() {
    return location.pathname;
  }

  function track(name, eventParams) {
    const payload = Object.assign({
      transport_type: 'beacon',
      page_path: pagePath()
    }, eventParams || {});
    if (debug) payload.debug_mode = true;
    gtag('event', name, payload);
  }

  window.mwTrackEvent = track;

  function normalizedPath() {
    let path = location.pathname;
    if (path.endsWith('/index.html')) path = path.slice(0, -'index.html'.length);
    if (!path.endsWith('/')) path += '/';
    return path;
  }

  function ctaSelector() {
    const path = normalizedPath();
    if (path === '/fix/') {
      return [
        'nav.site-nav a[href*="homepage-inquiry-form"]',
        '.hero-actions a.button',
        '.service-grid a[href="#inquiry"]',
        'a.button[href*="homepage-inquiry-form"]',
        'a[href^="mailto:"]',
        'a[href^="tel:"]'
      ].join(',');
    }
    if (path === '/design/') {
      return [
        'nav.site-nav a[href*="homepage-inquiry-form"]',
        '.hero-actions a.button',
        '.website-service a[href="#inquiry"]',
        'a.button[href*="homepage-inquiry-form"]',
        'a[href^="mailto:"]',
        'a[href^="tel:"]'
      ].join(',');
    }
    if (path === '/logos/') {
      return [
        'nav.site-nav a[href*="homepage-inquiry-form"]',
        '.logo-actions a.button',
        '.logo-contact a[href^="mailto:"]',
        '.logo-contact a[href^="tel:"]',
        '.logo-contact a[href^="sms:"]',
        'a.logo-submit',
        'a[href^="mailto:"]',
        'a[href^="tel:"]'
      ].join(',');
    }
    return '';
  }

  function bindCtas() {
    if (!CTA_PATHS.has(normalizedPath())) return;
    const selector = ctaSelector();
    if (!selector) return;
    document.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target.closest(selector) : null;
      if (!target) return;
      const text = (target.innerText || target.textContent || '').replace(/\s+/g, ' ').trim();
      track('cta_click', {
        cta_text: text,
        cta_href: target.getAttribute('href') || ''
      });
    }, true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindCtas);
  } else {
    bindCtas();
  }
})();
