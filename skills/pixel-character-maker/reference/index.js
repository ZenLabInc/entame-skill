// pixel-character-maker — Node の入口 / Node entry. const PC = require('./index.js')
'use strict';
for (const f of ['core', 'head', 'parts', 'chibi', 'tall', 'sheet', 'check', 'words', 'dotify', 'tiles', 'gif']) {
  try { require('./' + f + '.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
}
module.exports = globalThis.PixelChar;
