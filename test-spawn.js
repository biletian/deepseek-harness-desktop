// 自测脚本：验证「找到 node → 找到 dsh → 启动 → 等待就绪」这条链路
// 用法：node test-spawn.js [测试端口]
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const http = require('node:http');

const TEST_PORT = Number(process.argv[2] || 3099);
const TEST_URL = `http://127.0.0.1:${TEST_PORT}/`;

function findNode() {
  const candidates = [];
  const home = os.homedir();
  const nvmDir = path.join(home, '.nvm', 'versions', 'node');
  if (fs.existsSync(nvmDir)) {
    const versions = fs.readdirSync(nvmDir).sort().reverse();
    for (const v of versions) candidates.push(path.join(nvmDir, v, 'bin', 'node'));
  }
  candidates.push(path.join(home, '.volta', 'bin', 'node'), '/opt/homebrew/bin/node', '/usr/local/bin/node', '/usr/bin/node');
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return null;
}

function findDshBin() {
  const bases = [
    path.join(__dirname, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js'),
    path.join(__dirname, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js'),
  ];
  for (const b of bases) if (fs.existsSync(b)) return b;
  return null;
}

function isUp(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => { res.resume(); resolve(true); });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => { req.destroy(); resolve(false); });
  });
}

(async () => {
  const node = findNode();
  console.log('① 找到 node：', node || '❌ 未找到');
  if (!node) process.exit(1);

  const dshBin = findDshBin();
  console.log('② 找到 dsh：', dshBin || '❌ 未找到');
  if (!dshBin) process.exit(1);

  console.log(`③ 在端口 ${TEST_PORT} 启动 Harness…`);
  const env = { ...process.env, DSH_HOME: process.env.DSH_HOME || path.join(os.homedir(), '.dsh') };
  const child = spawn(node, [dshBin, 'web', '--port', String(TEST_PORT)], {
    env,
    cwd: os.homedir(),
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });

  const deadline = Date.now() + 60000;
  let ok = false;
  while (Date.now() < deadline) {
    if (await isUp(TEST_URL)) { ok = true; break; }
    if (child.exitCode != null) break;
    await new Promise((r) => setTimeout(r, 300));
  }

  if (ok) {
    console.log('④ ✅ 服务成功启动并响应，自测通过。');
    child.kill();
    process.exit(0);
  } else {
    console.log('④ ❌ 服务未能就绪。退出码：', child.exitCode);
    console.log('—— 日志末尾 ——');
    console.log(log.slice(-3000));
    child.kill();
    process.exit(1);
  }
})();
