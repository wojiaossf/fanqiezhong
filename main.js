const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

// ── Settings persistence ──────────────────────────────────────────
const settingsPath = path.join(app.getPath('userData'), 'settings.json');

const DEFAULTS = {
  windowBounds: { width: 440, height: 680, x: undefined, y: undefined },
  alwaysOnTop: false,
};

function loadSettings() {
  try {
    if (fs.existsSync(settingsPath)) {
      return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(settingsPath, 'utf-8')) };
    }
  } catch (_) { /* corrupted file, use defaults */ }
  return { ...DEFAULTS };
}

function saveSettings(settings) {
  try {
    fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf-8');
  } catch (_) { /* best-effort */ }
}

// ── Globals ───────────────────────────────────────────────────────
let mainWindow = null;
let tray = null;
let isQuitting = false;
let settings = loadSettings();
let timerState = {
  mode: 'work',
  timeLeft: 25 * 60,
  running: false,
  formattedTime: '25:00',
  statusText: '准备开始',
  completedSessions: 0,
};

// ── Window ────────────────────────────────────────────────────────
function createWindow() {
  const bounds = settings.windowBounds;
  const winOptions = {
    width: bounds.width,
    height: bounds.height,
    show: false,
    alwaysOnTop: settings.alwaysOnTop,
    title: '番茄钟',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  };

  // Restore previous position if valid
  if (bounds.x !== undefined && bounds.y !== undefined) {
    winOptions.x = bounds.x;
    winOptions.y = bounds.y;
    // Verify the position is on a current display
    const displays = screen.getAllDisplays();
    const visible = displays.some((d) => {
      const { x, y, width, height } = d.workArea;
      return bounds.x >= x && bounds.x < x + width &&
             bounds.y >= y && bounds.y < y + height;
    });
    if (!visible) {
      delete winOptions.x;
      delete winOptions.y;
    }
  }

  const win = new BrowserWindow(winOptions);

  win.loadFile('pomodoro.html');

  win.once('ready-to-show', () => {
    win.show();
  });

  // Persist window bounds on move/resize (debounced)
  let saveTimeout;
  function persistBounds() {
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => {
      if (!win.isDestroyed() && !win.isMinimized()) {
        const b = win.getBounds();
        settings.windowBounds = { width: b.width, height: b.height, x: b.x, y: b.y };
        saveSettings(settings);
      }
    }, 500);
  }

  win.on('resize', persistBounds);
  win.on('move', persistBounds);

  // Close to tray
  win.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      win.hide();
    }
  });

  // Track always-on-top changes from tray menu
  win.on('always-on-top-changed', () => {
    settings.alwaysOnTop = win.isAlwaysOnTop();
    saveSettings(settings);
  });

  return win;
}

// ── Tray ──────────────────────────────────────────────────────────
function createTray() {
  // Create a 16x16 icon for tray from a larger source, or use a simple data URL
  let trayIcon;
  const iconPath = path.join(__dirname, 'icon.png');
  if (fs.existsSync(iconPath)) {
    const img = nativeImage.createFromPath(iconPath);
    trayIcon = img.resize({ width: 16, height: 16 });
  } else {
    // Fallback: generate a simple red circle icon programmatically
    trayIcon = nativeImage.createEmpty();
    // Use Electron's default icon as fallback
  }

  tray = new Tray(trayIcon);
  tray.setToolTip('番茄钟 - ' + timerState.formattedTime);

  // Left-click toggles window visibility
  tray.on('click', () => {
    if (mainWindow) {
      mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
    }
  });

  updateTrayMenu();
}

function updateTrayMenu() {
  if (!tray) return;

  tray.setToolTip('番茄钟 - ' + (timerState.running ? timerState.formattedTime : '已暂停'));

  const contextMenu = Menu.buildFromTemplate([
    {
      label: mainWindow && mainWindow.isVisible() ? '隐藏窗口' : '显示窗口',
      click: () => {
        if (mainWindow) {
          mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
        }
      },
    },
    { type: 'separator' },
    {
      label: '窗口置顶',
      type: 'checkbox',
      checked: settings.alwaysOnTop,
      click: (menuItem) => {
        if (mainWindow) {
          mainWindow.setAlwaysOnTop(menuItem.checked);
        }
      },
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
}

// ── IPC ───────────────────────────────────────────────────────────
ipcMain.on('timer-state', (_event, state) => {
  timerState = state;
  updateTrayMenu();
});

// ── App lifecycle ─────────────────────────────────────────────────
app.whenReady().then(() => {
  mainWindow = createWindow();
  createTray();
});

app.on('window-all-closed', () => {
  // On Windows, don't quit — the app lives in the tray
  // No-op here; the close-to-tray logic in createWindow handles it
});

app.on('before-quit', () => {
  isQuitting = true;
  saveSettings(settings);
});

app.on('activate', () => {
  // Windows taskbar re-click
  if (mainWindow) {
    mainWindow.show();
  }
});
