// Runs before everything else, in very plain old JavaScript, so that even a phone too old for
// the game can explain itself instead of showing a stuck page.
(function () {
  var ok = 'ResizeObserver' in window && 'PointerEvent' in window && 'Promise' in window && 'fromEntries' in Object;
  try {
    new Function('a', 'return a?.b ?? 1'); // the newest kind of code the game and Firebase use
  } catch (e) {
    ok = false;
  }
  if (ok) return;
  document.getElementById('stage').innerHTML =
    '<section class="panel" id="too-old"><h2>This phone is too old for the game</h2>' +
    '<p>Please borrow another phone. Updating this one in its settings may also help.</p></section>';
})();
