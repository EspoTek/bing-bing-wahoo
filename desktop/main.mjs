// The game as a program of its own, so that Steam can start it and Moonlight can stream it.
import { app, BrowserWindow, Menu } from 'electron';
import path from 'node:path';

app.setPath('userData', path.join(app.getPath('appData'), 'bing-bing-wahoo'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); // pressing a gamepad button doesn't count as a gesture

// The pointer is only there while the mouse is being used: with a gamepad it would sit in the middle of the picture.
const POINTER = `let still; addEventListener('mousemove', () => {
  document.documentElement.classList.add('mouse'); clearTimeout(still); still = setTimeout(() => document.documentElement.classList.remove('mouse'), 2500);
});`;

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({ fullscreen: true, backgroundColor: '#000000', title: 'Bing Bing Wahoo' });
  win.webContents.on('dom-ready', () => { win.webContents.insertCSS('html:not(.mouse) * { cursor: none !important; }'); win.webContents.executeJavaScript(POINTER); });
  win.webContents.on('console-message', e => { if (e.level === 'error') console.error(e.message); });
  win.webContents.on('render-process-gone', (_e, d) => { console.error(`the game stopped: ${d.reason}`); app.exit(1); });
  await win.loadFile('game/index.html', { hash: 'desktop' });
});
app.on('window-all-closed', () => app.quit());
