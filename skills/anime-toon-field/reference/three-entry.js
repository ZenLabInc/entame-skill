// three.js を「1 本の普通のスクリプト」にまとめるための入口。ネットなしで動かす・ゲームを配るとき用。
// (試すだけなら要らない。example-toon-only.html / example-full.html は、版を固定した three.js を CDN から読むので、Node なしで開ける)
// toon.js は three.js の本体だけを使う(後処理の追加の道具は要らない)。
// 作り方(手元で 1 回だけ。無料)。three の版は、確かめた 0.187.0(r187)に固定する:
//   npm install three@0.187.0 esbuild
//   npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js
//   node_modules/three/LICENSE を assets/LICENSE-three.txt に写す(MIT。配るときも一緒に置く)
// できた assets/three.min.js を <script src="assets/three.min.js"></script> で読むと、window.THREE に入る(file:// でも動く)。
// 例のページでは、CDN を読む 2 つの <script>(importmap と module)を、この 1 行に置き換える。
//
// English: entry file for bundling three.js into ONE classic script (offline use / shipping your game).
// Not needed just to try the skill: example-toon-only.html / example-full.html loads the pinned three@0.187.0 from a CDN, no Node required.
// toon.js only needs three.js core (no addons).
//   npm install three@0.187.0 esbuild
//   npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js
// Then, in the example page, replace the two CDN <script> tags (importmap + module) with <script src="assets/three.min.js"></script>.
// Keep three's LICENSE (MIT) next to it as assets/LICENSE-three.txt.
import * as THREE from 'three';
window.THREE = THREE;
