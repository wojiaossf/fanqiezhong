// bridge.js — Electron IPC glue for pomodoro.html
if (window.electronAPI?.isElectron) {

  function pushState() {
    window.electronAPI.sendState({
      mode: mode,
      timeLeft: timeLeft,
      running: running,
      formattedTime: formatTime(timeLeft),
      statusText: statusLabel.textContent,
      completedSessions: completedSessions,
    });
  }

  // Wrap existing global functions to push state on every change
  const _tick = tick;
  tick = function () {
    _tick();
    pushState();
  };

  const _toggleTimer = toggleTimer;
  toggleTimer = function () {
    _toggleTimer();
    pushState();
  };

  const _resetTimer = resetTimer;
  resetTimer = function () {
    _resetTimer();
    pushState();
  };

  const _switchMode = switchMode;
  switchMode = function (m) {
    _switchMode(m);
    pushState();
  };

  // Listen for commands from main process (tray menu actions)
  window.electronAPI.onAction(function (data) {
    switch (data.action) {
      case 'toggle':
        toggleTimer();
        break;
      case 'reset':
        resetTimer();
        break;
      case 'mode':
        switchMode(data.mode);
        break;
    }
  });

  // Respond to state requests (e.g. when window is shown after being hidden)
  window.electronAPI.onRequestState(function () {
    pushState();
  });

  // Push initial state
  pushState();
}
