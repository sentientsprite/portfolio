(function () {
  'use strict';

  if (window.__rkSpeedReaderBound) return;
  window.__rkSpeedReaderBound = true;

  var HOST_ID = 'rk-speed-reader-host';
  var reader = null;
  var open = false;
  var sourceText = '';

  function hostEl() {
    return document.getElementById(HOST_ID);
  }

  function playLabel(state) {
    if (state === 'pause') return 'Pause';
    return 'Start';
  }

  function syncControls() {
    var host = hostEl();
    if (!host) return;
    var playBtn = host.querySelector('[data-rk-play]');
    var restartBtn = host.querySelector('[data-rk-restart]');
    var hasPassage = Boolean(reader && reader.hasPassage());
    if (restartBtn) restartBtn.disabled = !hasPassage;
    if (!playBtn) return;
    if (!hasPassage) {
      playBtn.disabled = true;
      playBtn.textContent = playLabel('start');
      return;
    }
    playBtn.disabled = false;
    if (reader.isActive() && !reader.isPaused()) {
      playBtn.textContent = playLabel('pause');
    } else {
      playBtn.textContent = playLabel('start');
    }
  }

  function currentWpm(host) {
    var wpmInput = host.querySelector('#rk-sr-wpm');
    return window.RKSpeedReader.clampWpm(Number(wpmInput && wpmInput.value) || 350);
  }

  function toggleStartPause() {
    var host = hostEl();
    if (!reader || !host) return;
    if (!reader.hasPassage()) return;
    var statusEl = host.querySelector('.rk-sr-status');
    if (reader.isActive() && !reader.isPaused()) {
      reader.pause();
      if (statusEl && statusEl.textContent.indexOf('Word ') === 0) {
        statusEl.textContent = 'Paused · ' + statusEl.textContent;
      }
    } else if (reader.isActive() && reader.isPaused()) {
      reader.resume();
      if (statusEl && statusEl.textContent.indexOf('Paused · ') === 0) {
        statusEl.textContent = statusEl.textContent.slice('Paused · '.length);
      }
    } else {
      reader.setWpm(currentWpm(host));
      reader.play();
    }
    syncControls();
  }

  function restartFromBeginning() {
    var host = hostEl();
    if (!reader || !host || !reader.hasPassage()) return;
    reader.setWpm(currentWpm(host));
    reader.restart();
    syncControls();
  }

  function onKeydown(e) {
    if (!open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closePanel();
      return;
    }
    var target = e.target;
    var tag = target && target.tagName ? String(target.tagName).toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (target && target.isContentEditable)) {
      return;
    }
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      toggleStartPause();
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      restartFromBeginning();
    }
  }

  function ensureHost() {
    var existing = hostEl();
    if (existing) return existing;

    var host = document.createElement('div');
    host.id = HOST_ID;
    host.setAttribute('data-rk-speed-reader', 'true');
    host.innerHTML =
      '<div class="rk-sr-backdrop" data-rk-close></div>' +
      '<section class="rk-sr-panel" role="dialog" aria-label="Speed reader">' +
      '  <header class="rk-sr-head">' +
      '    <p class="rk-sr-brand">RK Speed Reader</p>' +
      '    <button type="button" class="rk-sr-icon" data-rk-close aria-label="Close">×</button>' +
      '  </header>' +
      '  <div class="rk-sr-stage" aria-live="assertive" aria-atomic="true">' +
      '    <p class="rk-sr-guide" aria-hidden="true">―――――――――― ◆ ―――――――――――</p>' +
      '    <div class="rk-sr-word">' +
      '      <span class="rk-sr-before"></span>' +
      '      <span class="rk-sr-focus">S</span>' +
      '      <span class="rk-sr-after"></span>' +
      '    </div>' +
      '    <p class="rk-sr-guide" aria-hidden="true">――――――――――――――――――――――</p>' +
      '    <p class="rk-sr-status">Press Start when you are ready.</p>' +
      '  </div>' +
      '  <div class="rk-sr-controls">' +
      '    <label class="rk-sr-label" for="rk-sr-wpm">WPM</label>' +
      '    <input id="rk-sr-wpm" class="rk-sr-wpm" type="range" min="100" max="1500" step="25" value="350" />' +
      '    <span class="rk-sr-wpm-val" data-rk-wpm-val>350</span>' +
      '    <button type="button" class="rk-sr-btn" data-rk-play>Start</button>' +
      '    <button type="button" class="rk-sr-btn rk-sr-btn-ghost" data-rk-restart>Restart</button>' +
      '  </div>' +
      '  <p class="rk-sr-hint">Start / Pause · Restart from the beginning · Space · R · Esc</p>' +
      '</section>';

    document.documentElement.appendChild(host);

    host.querySelectorAll('[data-rk-close]').forEach(function (el) {
      el.addEventListener('click', closePanel);
    });

    host.querySelector('[data-rk-play]').addEventListener('click', toggleStartPause);
    host.querySelector('[data-rk-restart]').addEventListener('click', restartFromBeginning);

    var wpmInput = host.querySelector('#rk-sr-wpm');
    var wpmVal = host.querySelector('[data-rk-wpm-val]');

    wpmInput.addEventListener('input', function () {
      var wpm = Number(wpmInput.value) || 350;
      wpmVal.textContent = String(wpm);
      if (reader) reader.setWpm(wpm);
      try {
        chrome.runtime.sendMessage({ type: 'RK_SET_WPM', wpm: wpm });
      } catch (_) {}
    });

    return host;
  }

  function closePanel() {
    open = false;
    sourceText = '';
    if (reader) reader.stop();
    var host = hostEl();
    if (host) host.remove();
  }

  function openWithText(text, wpm) {
    if (!window.RKSpeedReader) {
      console.warn('RK Speed Reader engine missing');
      return;
    }
    var host = ensureHost();
    open = true;
    sourceText = String(text || '');
    var beforeEl = host.querySelector('.rk-sr-before');
    var focusEl = host.querySelector('.rk-sr-focus');
    var afterEl = host.querySelector('.rk-sr-after');
    var statusEl = host.querySelector('.rk-sr-status');
    var wpmInput = host.querySelector('#rk-sr-wpm');
    var wpmVal = host.querySelector('[data-rk-wpm-val]');

    var safeWpm = window.RKSpeedReader.clampWpm(wpm || 350);
    wpmInput.value = String(safeWpm);
    wpmVal.textContent = String(safeWpm);

    if (reader) reader.stop();
    reader = window.RKSpeedReader.createSpeedReader({
      onWord: function (parts, index, total) {
        beforeEl.textContent = parts.before;
        focusEl.textContent = parts.focus;
        afterEl.textContent = parts.after;
        if (reader && reader.isActive() && !reader.isPaused()) {
          statusEl.textContent = 'Word ' + (index + 1) + ' of ' + total;
        } else if (reader && reader.isPaused()) {
          statusEl.textContent = 'Paused · Word ' + (index + 1) + ' of ' + total;
        } else {
          statusEl.textContent = 'Ready · Word ' + (index + 1) + ' of ' + total + ' — press Start';
        }
      },
      onDone: function () {
        statusEl.textContent = 'Finished — Restart to read again from the beginning.';
        syncControls();
      },
      onEmpty: function () {
        beforeEl.textContent = '';
        focusEl.textContent = '—';
        afterEl.textContent = '';
        statusEl.textContent = 'No text selected.';
        syncControls();
      },
    });

    reader.prepare(sourceText, safeWpm);
    syncControls();
    host.querySelector('[data-rk-play]').focus();
  }

  window.__rkSpeedRead = openWithText;

  document.addEventListener('keydown', onKeydown, true);

  chrome.runtime.onMessage.addListener(function (message) {
    if (!message || message.type !== 'RK_SPEED_READ') return;
    openWithText(message.text || '', message.wpm);
  });
})();
