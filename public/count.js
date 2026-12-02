// Counts one visit with GoatCounter (ADR-0057): no cookies, nothing stored in the browser.
// Sends this page's path and title, and the linking site's origin only (never its path or query,
// which can carry search terms or ids). Nothing is read from the device: no screen size.
// Only on modelpin.app itself, never on a preview, CI or local copy.
// Adapted from GoatCounter's count.js (ISC licence, https://www.goatcounter.com).
(function () {
  var s = document.currentScript;
  var endpoint = s && s.getAttribute('data-goatcounter');
  if (!endpoint || location.hostname !== 'modelpin.app' || navigator.webdriver) return;
  var origin = function (ref) {
    try {
      var u = new URL(ref);
      return u.protocol === 'https:' || u.protocol === 'http:' ? u.origin : '';
    } catch (e) {
      return '';
    }
  };
  var send = function () {
    var q = { p: location.pathname, r: origin(document.referrer), t: document.title, rnd: Math.random().toString(36).slice(2, 7) };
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
