const { app, BrowserWindow, Menu, shell, protocol, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const DIST = path.join(__dirname, '..', 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

// Serve the built SPA over a privileged custom scheme: ES modules and
// localStorage both misbehave under plain file:// in Chromium.
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'netlab',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
]);

const got = app.requestSingleInstanceLock();
if (!got) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) {
      if (w.isMinimized()) w.restore();
      w.focus();
    }
  });
}

Menu.setApplicationMenu(null);

const createWindow = () => {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'NetLab 数通实验室',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    backgroundColor: '#e9ebee',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });
  win.loadURL('netlab://app/index.html');

  // Unsaved-canvas reminder: renderer decides whether closing may proceed.
  win.on('close', (e) => {
    if (win.__netlabAllowExit || process.argv.includes('--selftest')) return;
    e.preventDefault();
    win.webContents.send('netlab:request-close');
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // dev-only: main-process closes equivalent to the user clicking the window X,
  // used by the automated exit-reminder test (node electron-close-test.mjs)
  if (process.argv.includes('--closetest')) {
    setTimeout(() => win.close(), 15000);
    setTimeout(() => win.close(), 30000);
  }

  // headless self-check: render, capture, quit (used by packaging verification)
  if (process.argv.includes('--selftest')) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const img = await win.webContents.capturePage();
          fs.writeFileSync(path.join(os.tmpdir(), 'netlab-selftest.png'), img.toPNG());
        } catch (e) {
          fs.writeFileSync(path.join(os.tmpdir(), 'netlab-selftest.png'), Buffer.from(String(e)));
        }
        app.quit();
      }, 2500);
    });
  }
  return win;
};

app.whenReady().then(() => {
  protocol.handle('netlab', (req) => {
    const u = new URL(req.url);
    let p = decodeURIComponent(u.pathname);
    if (p === '/' || p === '') p = '/index.html';
    const file = path.normalize(path.join(DIST, p));
    if (!file.startsWith(DIST)) return new Response('forbidden', { status: 403 });
    try {
      const data = fs.readFileSync(file);
      return new Response(data, {
        headers: { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' },
      });
    } catch {
      return new Response('not found', { status: 404 });
    }
  });
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  app.quit();
});

ipcMain.on('netlab:allow-exit', (event) => {
  const w = BrowserWindow.fromWebContents(event.sender);
  if (w) {
    w.__netlabAllowExit = true;
    w.close();
  }
});