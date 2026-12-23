/* Deadline countdown.
 *
 * The site is static, so the deadlines are listed here rather than read from
 * anywhere. It counts down to the next one in the list, rolls on by itself
 * when that one passes, and once the list runs out it says something true
 * instead of sitting at zero looking broken.
 *
 * To extend: add ISO timestamps in UTC, in order. Nothing else to change.
 */
(function () {
  var DEADLINES = [
    "2026-12-26T11:00:00Z",
    "2026-12-29T18:00:00Z"
  ];

  function next() {
    var now = Date.now();
    for (var i = 0; i < DEADLINES.length; i++) {
      var t = Date.parse(DEADLINES[i]);
      if (t > now) return t;
    }
    return null;
  }

  function two(n) { return n < 10 ? "0" + n : String(n); }

  function render() {
    var nodes = document.querySelectorAll("[data-countdown]");
    if (!nodes.length) return;

    var target = next();
    for (var i = 0; i < nodes.length; i++) {
      var value = nodes[i].querySelector("[data-cd-value]");
      var label = nodes[i].querySelector("[data-cd-label]");
      if (!value || !label) continue;

      if (!target) {
        value.textContent = "Under way";
        label.textContent = "Join any gameweek";
        continue;
      }

      var left = target - Date.now();
      if (left < 0) left = 0;

      var days = Math.floor(left / 86400000);
      var hours = Math.floor((left % 86400000) / 3600000);
      var mins = Math.floor((left % 3600000) / 60000);
      var secs = Math.floor((left % 60000) / 1000);

      value.textContent = days > 0
        ? days + "d " + two(hours) + "h " + two(mins) + "m"
        : two(hours) + ":" + two(mins) + ":" + two(secs);

      label.textContent = "Until the next deadline";
    }
  }

  function start() {
    render();
    setInterval(render, 1000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
