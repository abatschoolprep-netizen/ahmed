/**
 * ESMS — منظومة الإدارة المدرسية الإلكترونية
 * Main Process — Electron + SQLite + نظام ترخيص مبسّط
 * Developer: Ahmad Abd El-Shakour
 */

const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path   = require('path');
const fs     = require('fs');
const os     = require('os');
const crypto = require('crypto');

// ── SQLite ───────────────────────────────────────────────────────────────────
let Database;
try { Database = require('better-sqlite3'); } catch(e){ Database = null; }

// ── Paths ────────────────────────────────────────────────────────────────────
const USER_DATA = app.getPath('userData');
const DB_PATH   = path.join(USER_DATA, 'esms.db');
const LIC_PATH  = path.join(USER_DATA, 'license.dat');

// ── Hardware ID (مختصر وواضح 16 حرف) ────────────────────────────────────────
function getHWID() {
  const cpus   = os.cpus();
  const cpu    = cpus.length > 0 ? cpus[0].model : 'X';
  const macs   = [];
  Object.values(os.networkInterfaces()).forEach(list =>
    list.forEach(i => { if (!i.internal && i.mac !== '00:00:00:00:00:00') macs.push(i.mac); })
  );
  const raw = cpu + (macs[0] || 'NOMAC') + os.hostname();
  const h   = crypto.createHash('sha256').update(raw).digest('hex').toUpperCase();
  // تنسيق XXXX-XXXX-XXXX-XXXX أسهل للنسخ والإملاء
  return h.substring(0,4)+'-'+h.substring(4,8)+'-'+h.substring(8,12)+'-'+h.substring(12,16);
}

// ── نظام الترخيص ──────────────────────────────────────────────────────────────
// المفتاح = ESMS-YYYYMMDD-HWID8-SIG6
// بسيط جداً: يمكن للمطور توليده يدوياً أو بالأداة

const SALT = 'ESMS2025AHMEDABDELSHAKOUR';

function makeKey(hwid, expiryDate) {
  // expiryDate: "YYYYMMDD"
  const clean = hwid.replace(/-/g,'').substring(0,8);
  const raw   = clean + expiryDate + SALT;
  const sig   = crypto.createHash('md5').update(raw).digest('hex').toUpperCase().substring(0,6);
  return `ESMS-${expiryDate}-${clean}-${sig}`;
}

function verifyKey(key) {
  try {
    const parts = key.trim().toUpperCase().replace(/\s+/g,'').split('-');
    // ESMS - YYYYMMDD - HWID8 - SIG6
    if (parts.length !== 4) return { ok: false, msg: 'تنسيق المفتاح غير صحيح' };
    if (parts[0] !== 'ESMS') return { ok: false, msg: 'المفتاح غير صالح' };

    const dateStr = parts[1]; // YYYYMMDD
    const hwid8   = parts[2];
    const sig     = parts[3];

    // تحقق التاريخ
    const y = parseInt(dateStr.substring(0,4));
    const m = parseInt(dateStr.substring(4,6))-1;
    const d = parseInt(dateStr.substring(6,8));
    const expiry = new Date(y, m, d, 23, 59, 59);
    if (isNaN(expiry.getTime())) return { ok: false, msg: 'تاريخ انتهاء غير صحيح في المفتاح' };

    // تحقق HWID
    const myHWID8 = getHWID().replace(/-/g,'').substring(0,8);
    if (hwid8 !== myHWID8) return { ok: false, msg: 'هذا المفتاح مخصص لجهاز مختلف' };

    // تحقق التوقيع
    const raw      = hwid8 + dateStr + SALT;
    const expected = crypto.createHash('md5').update(raw).digest('hex').toUpperCase().substring(0,6);
    if (sig !== expected) return { ok: false, msg: 'المفتاح مزوّر أو تالف' };

    // تحقق الانتهاء
    const now      = new Date();
    if (now > expiry) return { ok: false, msg: `انتهت صلاحية الترخيص بتاريخ ${formatDate(expiry)}` };

    const daysLeft = Math.ceil((expiry - now) / 86400000);
    return { ok: true, expiry: formatDate(expiry), daysLeft };
  } catch(e) {
    return { ok: false, msg: 'المفتاح غير صالح' };
  }
}

function formatDate(d) {
  return `${d.getFullYear()}/${String(d.getMonth()+1).padStart(2,'0')}/${String(d.getDate()).padStart(2,'0')}`;
}

function loadSavedKey() {
  try {
    if (!fs.existsSync(LIC_PATH)) return null;
    return fs.readFileSync(LIC_PATH, 'utf8').trim();
  } catch { return null; }
}

function checkLicenseStatus() {
  const key = loadSavedKey();
  if (!key) return { activated: false, msg: 'البرنامج غير مفعّل' };
  const v = verifyKey(key);
  if (!v.ok) return { activated: false, msg: v.msg };
  return { activated: true, expiry: v.expiry, daysLeft: v.daysLeft };
}

// ── SQLite ────────────────────────────────────────────────────────────────────
let db = null;
function initDB() {
  if (!Database) return false;
  try {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.exec(`CREATE TABLE IF NOT EXISTS app_data (key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
    return true;
  } catch(e) { console.error('DB:', e); return false; }
}

// ── IPC Handlers ──────────────────────────────────────────────────────────────
function registerIPC() {
  ipcMain.handle('db-get',  (_e,k)   => { if(!db) return null; const r=db.prepare('SELECT value FROM app_data WHERE key=?').get(k); return r?r.value:null; });
  ipcMain.handle('db-set',  (_e,k,v) => { if(!db) return false; db.prepare('INSERT OR REPLACE INTO app_data(key,value)VALUES(?,?)').run(k,v); return true; });
  ipcMain.handle('db-del',  (_e,k)   => { if(!db) return false; db.prepare('DELETE FROM app_data WHERE key=?').run(k); return true; });

  ipcMain.handle('get-hwid',   () => getHWID());
  ipcMain.handle('get-status', () => checkLicenseStatus());

  ipcMain.handle('activate', (_e, key) => {
    const v = verifyKey(key);
    if (v.ok) fs.writeFileSync(LIC_PATH, key.trim(), 'utf8');
    return v;
  });

  ipcMain.on('win-minimize', () => win && win.minimize());
  ipcMain.on('win-maximize', () => win && (win.isMaximized() ? win.unmaximize() : win.maximize()));
  ipcMain.on('win-close',    () => win && win.close());
  ipcMain.on('go-to-app',    () => win && win.loadFile(path.join(__dirname,'index.html')));
  ipcMain.handle('open-folder', () => shell.openPath(USER_DATA));
}

// ── Window ────────────────────────────────────────────────────────────────────
let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 900, minHeight: 600,
    frame: false,
    webPreferences: { preload: path.join(__dirname,'preload.js'), contextIsolation: true, nodeIntegration: false },
    icon: path.join(__dirname,'icon.png'),
    title: 'ESMS'
  });

  const status = checkLicenseStatus();
  win.loadFile(path.join(__dirname, status.activated ? 'index.html' : 'activate.html'));
}

app.whenReady().then(() => {
  if (!fs.existsSync(USER_DATA)) fs.mkdirSync(USER_DATA, { recursive: true });
  initDB();
  registerIPC();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length===0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform!=='darwin') app.quit(); });
