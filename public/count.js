// Counts one visit with GoatCounter (ADR-0057): no cookies, nothing stored in the browser, no
// query string sent. Only on modelpin.app itself, never on a preview, CI or local copy.
// Adapted from GoatCounter's count.js (ISC licence, https://www.goatcounter.com).
(function () {
  var s = document.currentScript;
  var endpoint = s && s.getAttribute('data-goatcounter');
  if (!endpoint || location.hostname !== 'modelpin.app' || navigator.webdriver) return;
  var send = function () {
    var q = { p: location.pathname, r: document.referrer, t: document.title, s: screen.width, rnd: Math.random().toString(36).slice(2, 7) };
    var url = endpoint + '?' + Object.keys(q)
      .filter(function (k) { return q[k] !== ''; })
      .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]); })
      .join('&');
    if (!(navigator.sendBeacon && navigator.sendBeacon(url))) new Image().src = url;
  };
  if (document.visibilityState && document.visibilityState !== 'visible') {
    var onVisible = function () {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', onVisible);
      send();
    };
    document.addEventListener('visibilitychange', onVisible);
  } else if (window.requestIdleCallback) requestIdleCallback(send, { timeout: 3000 });
  else setTimeout(send, 0);
})();
