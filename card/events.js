(() => {
  if (location.hostname !== 'manicwebmaster.com' || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;

  function record(action) {
    const url = `/card/events?event=${encodeURIComponent(action)}`;
    fetch(url, {
      method: 'POST',
      mode: 'same-origin',
      credentials: 'omit',
      referrerPolicy: 'origin',
      keepalive: true,
    }).catch(() => {});
  }

  function recordLink(event) {
    const link = event.target.closest('a[data-card-event]');
    if (link) record(link.dataset.cardEvent);
  }

  record('visit');
  document.addEventListener('click', recordLink);
  document.addEventListener('auxclick', event => {
    if (event.button === 1) recordLink(event);
  });
})();
