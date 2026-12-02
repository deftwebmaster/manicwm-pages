document.querySelectorAll('header.site-header > nav.site-nav').forEach((nav, index) => {
  const header = nav.parentElement;
  const button = document.createElement('button');
  nav.id ||= `site-menu-${index}`;
  button.className = 'site-menu-toggle';
  button.type = 'button';
  button.textContent = 'Menu';
  button.setAttribute('aria-controls', nav.id);
  button.setAttribute('aria-expanded', 'false');
  nav.before(button);
  header.classList.add('has-mobile-menu');

  button.addEventListener('click', () => {
    button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') === 'false'));
  });
  nav.addEventListener('click', event => {
    if (event.target.closest('a[href]')) button.setAttribute('aria-expanded', 'false');
  });
  header.addEventListener('keydown', event => {
    if (event.key === 'Escape' && button.getAttribute('aria-expanded') === 'true' && button.getClientRects().length) {
      button.setAttribute('aria-expanded', 'false');
      button.focus();
    }
  });
});
