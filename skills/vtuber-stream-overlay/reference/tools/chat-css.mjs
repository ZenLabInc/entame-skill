// YouTube のコメント欄に当てる CSS を、いまの設定から作る。使い方: node chat-css.mjs > chat-youtube.css(型を変えるなら --theme kissa)
import { createRequire } from 'node:module'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const dir = join(dirname(fileURLToPath(import.meta.url)), '../overlay'), req = createRequire(import.meta.url), S = req(join(dir, 'core/shared.js'));
globalThis.window = globalThis; globalThis.OVERLAY_THEMES = {}; req(join(dir, 'config.js')); const i = process.argv.indexOf('--theme'), id = i < 0 ? OVERLAY_CONFIG.theme : process.argv[i + 1];
req(join(dir, 'themes', id + '.js')); process.stdout.write(S.chatCss(OVERLAY_THEMES[id], OVERLAY_CONFIG));
