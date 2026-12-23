// server.json を公式の MCP Registry に出す(このドメインの鍵で署名する)。使い方:node tools/publish_registry.mjs
// 版は一度出すと上書きできないので、変えたら server.json の version を上げる
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
const R = 'https://registry.modelcontextprotocol.io/v0.1', H = { 'content-type': 'application/json' };
const key = createPrivateKey(readFileSync(homedir() + '/.config/zenlab/mcp-registry-key.pem'));
const timestamp = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
const a = await fetch(R + '/auth/http', { method: 'POST', headers: H, body: JSON.stringify({ domain: 'entame-skill.jp', timestamp, signed_timestamp: sign(null, Buffer.from(timestamp), key).toString('hex') }) });
if (!a.ok) throw new Error('auth ' + a.status + ' ' + await a.text());
const { registry_token } = await a.json();
const p = await fetch(R + '/publish', { method: 'POST', headers: { ...H, authorization: 'Bearer ' + registry_token }, body: readFileSync(new URL('../server.json', import.meta.url)) });
console.log(p.status, (await p.text()).slice(0, 800));
