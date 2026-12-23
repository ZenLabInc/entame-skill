// three.js を「1 本の普通のスクリプト」にまとめるための入口(file:// で開くページは ES モジュールを読めないため)。
// 作り方(手元で 1 回だけ。無料):
//   npm install three esbuild
//   npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js
//   node_modules/three/LICENSE を assets/LICENSE-three.txt に写す(MIT。配るときも一緒に置く)
// できた assets/three.min.js を <script src="assets/three.min.js"></script> で読むと、window.THREE に本体が入る。
// gacha-reveal.js は three.js の本体だけを使う(後処理も自前のシェーダーなので、addons は要らない)。
import * as THREE from 'three';
window.THREE = Object.assign({}, THREE);
