const { app, BrowserWindow, dialog } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const http = require('node:http');

const HOST = '127.0.0.1';
const PORT = 3080;
const WEB_URL = `http://${HOST}:${PORT}/`;
const STARTUP_TIMEOUT_MS = 60000;

let mainWindow = null;
let serverChild = null;
let startedByApp = false;

// 定位本机的 Node.js 程序（双击打开时，系统环境里通常没有 node 的路径）
function findNode() {
  const candidates = [];
  const home = os.homedir();

  // nvm 安装的 node：找版本号最新的那个
  const nvmDir = path.join(home, '.nvm', 'versions', 'node');
  if (fs.existsSync(nvmDir)) {
    const versions = fs.readdirSync(nvmDir).sort().reverse();
    for (const v of versions) {
      candidates.push(path.join(nvmDir, v, 'bin', 'node'));
    }
  }

  candidates.push(
    path.join(home, '.volta', 'bin', 'node'),
    '/opt/homebrew/bin/node',
    '/usr/local/bin/node',
    '/usr/bin/node',
  );

  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

// 定位 Harness（dsh）的程序入口文件
function findDshBin() {
  const bases = [];
  if (app.isPackaged) {
    bases.push(path.join(process.resourcesPath, 'app', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js'));
    bases.push(path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js'));
  }
  bases.push(path.join(__dirname, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js'));
  bases.push(path.join(app.getAppPath(), 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js'));
  for (const b of bases) {
    if (fs.existsSync(b)) return b;
  }
  return null;
}

function isServerUp() {
  return new Promise((resolve) => {
    const req = http.get(WEB_URL, (res) => {
      res.resume();
      resolve(true);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function waitForServer(timeoutMs) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    (function poll() {
      isServerUp().then((up) => {
        if (up) return resolve();
        if (Date.now() - start > timeoutMs) return reject(new Error('服务启动超时，请稍后重试'));
        setTimeout(poll, 300);
      });
    })();
  });
}

function startServer() {
  const node = findNode();
  const dshBin = findDshBin();
  if (!dshBin) throw new Error('找不到 Harness 程序文件，请确认项目已正确安装。');
  if (!node) throw new Error('找不到 Node.js 运行环境。');

  const env = {
    ...process.env,
    DSH_HOME: process.env.DSH_HOME || path.join(os.homedir(), '.dsh'),
  };

  serverChild = spawn(node, [dshBin, 'web'], {
    env,
    cwd: os.homedir(),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  startedByApp = true;

  let log = '';
  serverChild.stdout.on('data', (d) => { log += d; });
  serverChild.stderr.on('data', (d) => { log += d; });
  serverChild.on('exit', (code) => {
    if (startedByApp && code != null && code !== 0) {
      console.error('[dsh] 意外退出，退出码:', code);
      console.error(log.slice(-2000));
    }
  });
}

async function ensureServer() {
  if (await isServerUp()) {
    startedByApp = false; // 已在运行，直接复用；关闭时不去动它
    return;
  }
  startServer();
  await waitForServer(STARTUP_TIMEOUT_MS);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: 'DeepSeek Harness',
    backgroundColor: '#0f1115',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow.loadURL(WEB_URL);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function stopServerIfOurs() {
  if (startedByApp && serverChild) {
    serverChild.kill();
    serverChild = null;
    startedByApp = false;
  }
}

app.whenReady().then(async () => {
  try {
    await ensureServer();
  } catch (err) {
    dialog.showErrorBox('启动失败', err && err.message ? err.message : String(err));
    app.quit();
    return;
  }

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// 关闭窗口即彻底退出（符合"双击打开、用完就关"的直觉），并停掉由本应用启动的服务
app.on('window-all-closed', () => {
  stopServerIfOurs();
  app.quit();
});

app.on('before-quit', () => {
  stopServerIfOurs();
});
