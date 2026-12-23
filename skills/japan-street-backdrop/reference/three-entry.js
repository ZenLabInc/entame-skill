// three.js を「1 本の普通のスクリプト」にまとめるための入口(file:// で開くページは ES モジュールを読めないため)。
// 作り方(手元で 1 回だけ。無料):
//   npm install three esbuild
//   npx esbuild three-entry.js --bundle --minify --format=iife --outfile=assets/three.min.js
//   node_modules/three/LICENSE を assets/LICENSE-three.txt に写す(MIT。配るときも一緒に置く)
// できた assets/three.min.js を <script src="assets/three.min.js"></script> で読むと、window.THREE に本体と下の道具が入る。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
window.THREE = Object.assign({}, THREE, { EffectComposer, RenderPass, ShaderPass, UnrealBloomPass, OutputPass, BufferGeometryUtils });
