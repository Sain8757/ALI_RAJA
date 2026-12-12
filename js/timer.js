/* =========================================================
   ALI RAJA | timer.js
   Reliable deadline-based countdown timer resilient to page
   refresh, Safari backgrounding, and system sleep.
   ========================================================= */

(function (global) {
  'use strict';

  function formatDuration(totalSeconds) {
    const sec = Math.max(0, Math.floor(totalSeconds));
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const rem = sec % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function formatHumanDuration(totalSeconds) {
    const sec = Math.max(0, Math.round(totalSeconds));
    if (sec < 60) return `${sec}s`;
    const mins = Math.floor(sec / 60);
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    if (hrs > 0) {
      return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
    }
    const remSec = sec % 60;
    return remSec > 0 && mins < 5 ? `${mins}m ${remSec}s` : `${mins}m`;
  }

  class DeadlineTimer {
    constructor({ deadlineMs, startedAtMs, onTick, onExpire }) {
      this.deadlineMs = deadlineMs;
      this.startedAtMs = startedAtMs || Date.now();
      this.onTick = onTick;
      this.onExpire = onExpire;
      this._intervalId = null;
      this._expired = false;
      this._boundWake = () => this.tick();
    }

    start() {
      this.stop();
      this._expired = false;
      this.tick();
      this._intervalId = global.setInterval(() => this.tick(), 250);
      if (global.document) {
        global.document.addEventListener('visibilitychange', this._boundWake);
      }
      global.addEventListener('pageshow', this._boundWake);
      global.addEventListener('focus', this._boundWake);
    }

    tick() {
      const now = Date.now();
      const remainingMs = Math.max(0, this.deadlineMs - now);
      const remainingSec = Math.ceil(remainingMs / 1000);
      const elapsedSec = Math.max(0, Math.floor((now - this.startedAtMs) / 1000));

      if (typeof this.onTick === 'function') {
        this.onTick({
          remainingMs,
          remainingSec,
          elapsedSec,
          formatted: formatDuration(remainingSec),
          isWarning: remainingSec <= 900 && remainingSec > 300,
          isCritical: remainingSec <= 300
        });
      }

      if (remainingMs <= 0 && !this._expired) {
        this._expired = true;
        this.stop();
        if (typeof this.onExpire === 'function') {
          this.onExpire();
        }
      }
    }

    stop() {
      if (this._intervalId !== null) {
        global.clearInterval(this._intervalId);
        this._intervalId = null;
      }
      if (global.document) {
        global.document.removeEventListener('visibilitychange', this._boundWake);
      }
      global.removeEventListener('pageshow', this._boundWake);
      global.removeEventListener('focus', this._boundWake);
    }
  }

  global.ARTimer = {
    DeadlineTimer,
    formatDuration,
    formatHumanDuration
  };
})(window);
