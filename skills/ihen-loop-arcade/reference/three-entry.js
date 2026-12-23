// three.js を「1 本の普通のスクリプト」にまとめるための入口。ネットなしで動かす・ゲームを配るとき用。
// (試すだけなら要らない。example-arcade.html は、版を固定した three.js を CDN から読むので、Node なしで開ける)
// arcade.js は、本体に加えて下の後処理の道具(EffectComposer など)と BufferGeometryUtils を使う。
// 作り方(手元で 1 回だけ。無料)。three の版は、確かめた 0.187.0(r187)に固定する:
//   npm install three@0.187.0 esbuild
//   npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js
//   node_modules/three/LICENSE を assets/LICENSE-three.txt に写す(MIT。配るときも一緒に置く)
// できた assets/three.min.js を <script src="assets/three.min.js"></script> で読むと、window.THREE に入る(file:// でも動く)。
// 例のページでは、CDN を読む 2 つの <script>(importmap と module)を、この 1 行に置き換える。
//
// English: entry file for bundling three.js into ONE classic script (offline use / shipping your game).
// Not needed just to try the skill: example-arcade.html loads the pinned three@0.187.0 from a CDN, no Node required.
// arcade.js needs three.js core plus the post-processing addons and BufferGeometryUtils listed below.
//   npm install three@0.187.0 esbuild
//   npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js
// Then, in the example page, replace the two CDN <script> tags (importmap + module) with <script src="assets/three.min.js"></script>.
// Keep three's LICENSE (MIT) next to it as assets/LICENSE-three.txt.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
window.THREE = Object.assign({}, THREE, { EffectComposer, RenderPass, ShaderPass, UnrealBloomPass, OutputPass, BufferGeometryUtils });
