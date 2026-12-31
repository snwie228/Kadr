const { app, BrowserWindow, session, desktopCapturer } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };

app.whenReady().then(() => {
    session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    const [screen] = await desktopCapturer.getSources({ types: ['screen'] });
    callback({ video: screen, audio: 'loopback' });
  });
  http.createServer((req, res) => {
    const file = path.join(__dirname, new URL(req.url, 'http://x').pathname);
    const type = types[path.extname(file)];
    if (!type || !file.startsWith(__dirname + path.sep) || !fs.existsSync(file)) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
    res.end(fs.readFileSync(file));
  }).listen(8888, '127.0.0.1', () => {
    const win = new BrowserWindow({ width: 1100, height: 750, backgroundColor: '#1b1464', autoHideMenuBar: true });
    win.loadURL('http://127.0.0.1:8888/text-player.html');
        win.webContents.on('did-finish-load', () => {
      if (win.webContents.getURL().startsWith('http://127.0.0.1:8888/')) {
        win.webContents.executeJavaScript('document.body.dispatchEvent(new Event("ready"))', true);
      }
    });
  });
});

app.on('window-all-closed', () => app.quit());