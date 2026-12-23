/* visual-novel-kit / art.js — 立ち絵と背景をコード(SVG の文字列)で作る部品。DOM を使わないので Node からも読める。
   Character sprites and backgrounds as SVG strings. No DOM needed, so the checker can load it in Node too. MIT License. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.VNArt = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- 色の計算 / colour helpers ---------- */
  const hex = c => { c = c.replace('#', ''); if (c.length === 3) c = c.replace(/./g, '$&$&'); return [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)); };
  const mix = (a, b, t) => { const p = hex(a), q = hex(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const dark = (c, t) => mix(c, '#140f2e', t);   // 影は黒でなく紺へ寄せる / shade toward navy, not black
  const light = (c, t) => mix(c, '#fff4e4', t);

  /* ---------- 表情 / faces ----------
     eye: open の倍率(0 は閉じる)  shape: 'open' | 'happy'(弓なり) | 'closed'(伏せ)
     brow: [内側の高さ, 外側の高さ, 反り]  look: 瞳のずれ  mouth: 口の形  tilt: 首のかしげ */
  const FACES = {
    normal:   { eye: .95,   brow: [0, 0, 6],     mouth: 'line',   tilt: -1.5 },
    smile:    { eye: .92,  brow: [-3, 0, 8],    mouth: 'smile',  tilt: -4, blush: .5 },
    laugh:    { shape: 'happy', brow: [-7, -2, 10], mouth: 'laugh', tilt: -5, blush: .75 },
    serious:  { eye: .82,  brow: [9, -3, 2],    mouth: 'flat',   tilt: 0 },
    sad:      { eye: .78,  brow: [-9, 7, 1],    mouth: 'frown',  tilt: 4, look: [0, 5] },
    surprise: { eye: 1.14, brow: [-11, -9, 9],  mouth: 'o',      tilt: 0, iris: .84 },
    shy:      { eye: .8,   brow: [-7, 4, 5],    mouth: 'wave',   tilt: 5, blush: 1, look: [-6, 4] },
    gentle:   { shape: 'closed', brow: [-4, 2, 6], mouth: 'smile', tilt: 3, blush: .45 },
    tears:    { eye: .84,  brow: [-10, 6, 2],   mouth: 'smile',  tilt: 3, blush: .7, tears: 1 }
  };

  /* ---------- 目 / eyes ----------
     左目(画面の左)の座標で描き、右目は裏返す。外側がマイナス */
  function eye(side, f, o, id) {
    const m = o.type === 'm', w = m ? 1.04 : 1.17, h = (m ? .72 : 1.12), k = (f.eye == null ? 1 : f.eye) * h;
    const X = side < 0 ? 351 : 449, Y = m ? 329 : 330, sc = side < 0 ? 1 : -1, lash = dark(o.hairColor, .72);
    const g = s => `<g transform="translate(${X} ${Y}) scale(${sc * w} 1)">${s}</g>`;
    const u = y => (y * k).toFixed(1), d = y => (y * (m ? .8 : 1.04)).toFixed(1);
    const closed = arc => arc === 'happy'
      ? `<path d="M-32,9 C-22,-13 14,-17 30,6 C14,-7 -14,-6 -32,9Z" fill="${lash}" stroke="${lash}" stroke-width="3" stroke-linejoin="round"/><path d="M-30,6 l-9,-3 M-25,0 l-8,-6" stroke="${lash}" stroke-width="3" stroke-linecap="round"/>`
      : `<path d="M-33,2 C-18,19 14,20 30,7 C14,14 -14,12 -33,2Z" fill="${lash}" stroke="${lash}" stroke-width="3" stroke-linejoin="round"/><path d="M-30,6 l-8,5 M-22,12 l-6,7" stroke="${lash}" stroke-width="2.6" stroke-linecap="round"/>`;
    if (f.shape) return g(closed(f.shape));
    const white = `M-29,${d(5)} C-27,${u(-17)} -10,${u(-28)} 7,${u(-27)} C20,${u(-25)} 28,${u(-12)} 29,${d(6)} C25,${d(19)} 14,${d(25)} 1,${d(25)} C-13,${d(25)} -25,${d(18)} -29,${d(5)}Z`;
    const [lx, ly] = f.look || [0, 0], ir = (f.iris || 1) * (m ? .9 : 1), c = o.eyeColor;
    const ix = 2 + lx * sc, iy = ly - (m ? .5 : 1) + (1 - (f.eye || 1)) * 9, rx = 20.8 * ir, ry = 28.5 * ir * (m ? .8 : 1);
    const open = `
      <clipPath id="${id}w${side}"><path d="${white}"/></clipPath>
      <path d="${white}" fill="#fffdfb"/>
      <g clip-path="url(#${id}w${side})">
        <ellipse cx="${ix}" cy="${iy}" rx="${rx}" ry="${ry}" fill="url(#${id}iris)" stroke="${dark(c, .72)}" stroke-width="2.6"/>
        <ellipse cx="${ix}" cy="${iy + ry * .52}" rx="${rx * .68}" ry="${ry * .36}" fill="${light(c, .62)}" opacity=".6"/>
        <ellipse cx="${ix}" cy="${iy - 1}" rx="${rx * .42}" ry="${ry * .46}" fill="${dark(c, .86)}"/>
        <path d="M-34,${u(-34)} H34 V${u(-10)} C14,${u(-22)} -12,${u(-20)} -34,${u(2)}Z" fill="${dark(o.skin, .55)}" opacity=".34"/>
        <g transform="translate(${ix} ${iy}) scale(${sc} 1)"><ellipse cx="${-6.5 * ir}" cy="${-10 * ir * (m ? .8 : 1)}" rx="${6.4 * ir}" ry="${7.6 * ir}" fill="#fff"/><circle cx="${7.5 * ir}" cy="${9 * ir}" r="${3.2 * ir}" fill="#fff" opacity=".92"/><circle cx="${-8 * ir}" cy="${8 * ir}" r="1.7" fill="#fff" opacity=".8"/></g>
      </g>
      <path d="M-24,${d(16)} C-14,${d(26)} 10,${d(29)} 21,${d(19)}" fill="none" stroke="${mix(lash, o.skin, .35)}" stroke-width="2.1" stroke-linecap="round"/>
      <path d="M-40,${u(-2)} C-37,${u(-4)} -34,${u(-7)} -32,${u(-12)} C-25,${u(-32)} -9,${u(-38.5)} 8,${u(-36)} C22,${u(-34)} 31,${u(-18)} 32,${u(1)} C27,${u(-15)} 19,${u(-25)} 6,${u(-26.5)} C-10,${u(-28)} -23,${u(-17)} -27,${d(8)} C-31,${d(4)} -35,${d(1)} -39,${u(-3)}Z" fill="${lash}"/>
      ${m ? '' : `<path d="M-30,${u(-14)} C-35,${u(-15)} -39,${u(-18)} -42,${u(-23)} C-36,${u(-21)} -31,${u(-21)} -27,${u(-22)}Z" fill="${lash}"/>`}
      <path d="M-22,${u(-37) - 3} C-10,${u(-44) - 3} 8,${u(-45) - 3} 22,${u(-36) - 3}" fill="none" stroke="${dark(o.skin, .5)}" stroke-width="2" stroke-linecap="round" opacity=".75"/>`;
    const tear = f.tears ? `<path d="M-20,${d(20)} C-10,${d(29)} 8,${d(30)} 18,${d(20)} C12,${d(33)} -12,${d(33)} -20,${d(20)}Z" fill="#dff3ff" opacity=".95"/><path d="M-16,${d(27)} C-22,48 -20,64 -14,66 C-8,64 -9,48 -12,${d(29)}Z" fill="#cfeaff" stroke="#9cc8e8" stroke-width="1.4" opacity=".92"/>` : '';
    return g(`<g class="vn-eo">${open}</g><g class="vn-ec">${closed('closed')}</g>${tear}`);
  }

  function brow(side, f, o) {
    const [a, b, c] = f.brow, m = o.type === 'm', X = side < 0 ? 353 : 447, s = side < 0 ? 1 : -1, y = m ? 296 : 281, t = m ? 7.5 : 4.6;
    return `<path transform="translate(${X} ${y}) scale(${s} 1)" d="M-33,${b + 3} C-18,${b - c - 3} 6,${a - c} 27,${a + 1} L26,${a + t} C6,${a - c + t} -16,${b - c + t - 2} -33,${b + 3}Z" fill="${dark(o.hairColor, .5)}"/>`;
  }

  /* ---------- 口 / mouths ---------- */
  function mouth(kind, o) {
    const l = dark(o.skin, .72), s = `fill="none" stroke="${l}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"`, r = '#a8404c', t = '#ec8a86', Y = o.type === 'm' ? 5 : 0;
    const M = {
      line:  `<path d="M385,397 C393,401 407,401 415,396" ${s}/>`,
      flat:  `<path d="M385,399 H415" ${s}/>`,
      smile: `<path d="M379,393 C389,406 411,406 421,392" ${s}/><path d="M392,409 C397,411 404,411 408,409" ${s} opacity=".35"/>`,
      frown: `<path d="M385,402 C393,395 407,395 415,402" ${s}/>`,
      wave:  `<path d="M382,398 C387,393 393,393 398,398 C403,403 410,402 417,396" ${s}/>`,
      o:     `<path d="M400,390 C409,390 412,397 411,404 C410,411 405,414 400,414 C395,414 390,411 389,404 C388,397 391,390 400,390Z" fill="${r}" stroke="${l}" stroke-width="2.6"/><ellipse cx="400" cy="409" rx="7" ry="4" fill="${t}"/>`,
      laugh: `<path d="M374,388 C390,393 410,393 426,388 C425,408 414,420 400,420 C386,420 375,408 374,388Z" fill="${r}" stroke="${l}" stroke-width="3" stroke-linejoin="round"/><path d="M378,390 C392,395 408,395 422,390 L420,396 C408,400 392,400 380,396Z" fill="#fff"/><path d="M386,413 C394,405 406,405 414,413 C410,418 405,419 400,419 C395,419 390,418 386,413Z" fill="${t}"/>`,
      talk:  `<path d="M384,391 C394,394 406,394 416,391 C417,402 409,411 400,411 C391,411 383,402 384,391Z" fill="${r}" stroke="${l}" stroke-width="2.6" stroke-linejoin="round"/><path d="M387,393 C395,396 405,396 413,393 L412,396 C404,398 396,398 388,396Z" fill="#fff"/><path d="M391,407 C396,402 404,402 409,407 C404,411 396,411 391,407Z" fill="${t}"/>`
    };
    return `<g transform="translate(0 ${Y})">${M[kind]}</g>`;
  }

  /* ---------- 髪 / hair ----------
     front は前髪と横髪、back は後ろ髪。lines は毛の流れ、shade は暗い房 */
  const HAIR = {
    bob: {
      back: 'M400,112 C300,106 250,184 252,288 C254,350 246,410 258,452 C264,474 282,488 304,486 C300,480 298,474 298,468 C312,484 336,488 356,478 L444,478 C464,488 488,484 502,468 C502,474 500,480 496,486 C518,488 536,474 542,452 C554,410 546,350 548,288 C550,184 500,106 400,112Z',
      front: 'M412,112 C312,102 256,176 257,280 C257,340 246,392 262,440 C268,458 282,468 298,470 C294,462 292,454 292,446 C298,456 308,462 320,462 C310,438 306,410 308,372 C309,332 314,306 326,280 C327,292 327,300 330,310 C340,296 349,280 354,258 C356,280 361,296 370,308 C382,292 390,270 394,246 C400,270 407,288 420,301 C426,284 430,264 431,244 C438,264 448,284 462,298 C464,286 465,276 465,264 C476,284 488,306 491,340 C495,384 494,430 480,462 C492,462 502,456 508,446 C508,454 506,462 502,470 C518,468 532,458 538,440 C554,392 543,340 543,280 C544,178 502,114 412,112Z',
      lines: ['M420,124 C364,140 330,196 326,280', 'M422,124 C392,160 366,206 354,258', 'M424,124 C408,160 398,200 394,246', 'M428,124 C428,164 429,200 431,244', 'M434,124 C452,164 462,210 465,264', 'M400,120 C320,134 280,200 280,296 C280,350 270,400 292,446', 'M440,122 C500,142 520,206 520,296 C520,350 530,400 508,446'],
      shade: ['M326,280 C314,306 309,332 308,372 C306,410 310,438 320,462 C312,462 304,460 298,454 C288,420 286,376 290,334 C294,306 308,290 326,280Z', 'M465,264 C476,284 488,306 491,340 C495,384 494,430 480,462 C490,462 498,458 504,450 C512,420 514,376 510,334 C502,302 484,276 465,264Z']
    },
    long: {
      back: 'M400,110 C292,104 236,184 238,296 C238,400 226,520 206,640 C200,690 214,720 226,744 C240,716 248,706 258,690 C262,720 270,740 284,760 C296,700 330,600 346,480 L454,480 C470,600 504,700 516,760 C530,740 538,720 542,690 C552,706 560,716 574,744 C586,720 600,690 594,640 C574,520 562,400 562,296 C564,184 508,104 400,110Z',
      front: 'M396,110 C300,102 244,178 245,286 C245,372 236,452 246,540 C254,560 262,570 272,580 C290,520 308,440 308,356 C310,322 318,296 336,268 C350,248 366,226 376,200 C376,238 372,272 362,304 C388,284 404,256 412,214 C416,250 426,280 444,303 C450,286 452,268 450,248 C470,276 486,310 491,350 C494,440 510,520 528,580 C538,570 546,560 554,540 C564,452 555,372 555,286 C556,178 500,102 396,110Z',
      lines: ['M392,120 C352,150 338,210 336,268', 'M396,120 C386,150 380,176 376,200', 'M402,120 C408,150 412,180 412,214', 'M408,120 C432,160 446,204 450,248', 'M384,118 C310,136 274,210 274,310 C274,400 264,480 262,560', 'M418,118 C492,136 526,210 526,310 C526,400 536,480 538,560'],
      shade: ['M336,268 C318,296 310,322 308,356 C308,440 290,520 272,580 L266,573 C284,500 290,410 292,340 C296,306 312,284 336,268Z', 'M450,248 C470,276 486,310 491,350 C494,440 510,520 528,580 L534,573 C518,500 510,410 508,340 C500,300 478,266 450,248Z']
    },
    ponytail: {
      back: 'M470,150 C560,120 640,190 640,320 C640,430 612,520 640,620 C590,600 560,560 552,520 C546,548 548,570 554,592 C510,540 500,440 512,360 C520,290 500,210 470,150Z M400,112 C300,106 246,184 250,296 C252,350 262,396 288,430 L512,430 C538,396 548,350 550,296 C554,184 500,106 400,112Z',
      front: 'M388,112 C298,106 250,178 251,280 C251,336 262,392 292,446 C300,420 304,390 306,352 C308,322 314,298 326,274 C330,288 332,298 338,308 C354,282 372,252 380,212 C388,250 398,280 416,304 C424,284 426,262 424,238 C442,262 458,284 474,300 C476,288 476,278 474,268 C486,292 492,320 494,352 C496,390 500,420 508,446 C538,392 549,336 549,280 C550,178 496,108 388,112Z',
      lines: ['M384,122 C346,150 328,210 326,274', 'M388,122 C384,150 381,180 380,212', 'M394,122 C408,160 420,200 424,238', 'M402,122 C446,160 466,214 474,268', 'M376,120 C310,140 278,210 280,310', 'M420,120 C490,140 522,210 520,310'],
      shade: ['M326,274 C314,298 308,322 306,352 C304,390 300,420 292,446 L284,430 C290,390 288,340 294,316 C300,296 312,284 326,274Z', 'M474,268 C486,292 492,320 494,352 C496,390 500,420 508,446 L516,430 C510,390 512,340 508,316 C500,294 488,280 474,268Z']
    },
    short: {
      back: 'M400,112 C300,104 252,176 254,280 C254,316 262,344 278,366 C284,364 288,360 290,354 C296,384 306,410 324,436 C330,430 334,424 336,416 C342,436 350,450 362,462 L438,462 C450,450 458,436 464,416 C466,424 470,430 476,436 C494,410 504,384 510,354 C512,360 516,364 522,366 C538,344 546,316 546,280 C548,176 500,104 400,112Z',
      front: 'M430,102 C420,96 404,96 392,104 C376,96 352,100 340,112 C318,112 296,130 288,150 C266,166 254,198 254,230 C240,252 240,280 250,300 C254,316 262,330 274,340 C278,354 286,366 298,376 C296,356 298,340 302,326 C304,306 308,288 318,270 C320,288 324,302 332,314 C340,292 352,272 370,252 C368,276 370,298 380,318 C392,294 408,270 418,240 C424,264 432,284 446,304 C450,286 452,270 452,254 C466,272 476,292 482,316 C490,300 494,288 494,274 C500,292 500,310 500,326 C502,340 504,356 502,376 C514,366 522,354 526,340 C538,330 546,316 550,300 C560,280 560,252 546,230 C546,198 534,166 512,148 C500,124 472,108 446,110 C442,106 436,104 430,102Z',
      lines: ['M412,118 C366,146 326,206 318,270', 'M418,118 C396,160 376,206 370,252', 'M424,118 C424,160 422,200 418,240', 'M432,118 C446,160 452,206 452,254', 'M442,120 C478,160 492,216 494,274', 'M396,116 C320,136 282,200 270,300', 'M452,122 C512,150 530,220 530,310'],
      shade: ['M318,270 C308,288 304,306 302,326 C298,340 296,356 298,376 C290,370 284,362 280,352 C284,326 292,294 318,270Z', 'M494,274 C500,292 500,310 500,326 C502,340 504,356 502,376 C510,370 516,362 520,352 C516,326 508,296 494,274Z', 'M418,240 C408,270 392,294 380,318 C376,308 373,298 371,288 C390,276 406,260 418,240Z']
    }
  };

  /* ---------- 服 / outfits ---------- */
  function outfit(o, id) {
    const m = o.type === 'm', A = o.color, D = dark(A, .42), L = light(A, .16), N = dark(A, .72), ac = o.accent, sw = 'stroke-linejoin="round" stroke-linecap="round"';
    // 肩幅 / shoulders
    const body = m
      ? 'M352,486 C318,508 262,520 226,540 C186,562 174,610 166,680 C158,750 148,830 142,910 H658 C652,830 642,750 634,680 C626,610 614,562 574,540 C538,520 482,508 448,486Z'
      : 'M362,492 C340,514 304,526 278,542 C246,562 236,604 228,664 C220,736 212,820 208,910 H592 C588,820 580,736 572,664 C564,604 554,562 522,542 C496,526 460,514 438,492Z';
    const armL = m ? 'M236,650 C240,730 236,820 232,910' : 'M288,640 C300,700 304,740 298,784 C290,830 284,870 280,910';
    const armR = m ? 'M564,650 C560,730 564,820 568,910' : 'M512,640 C500,700 496,740 502,784 C510,830 516,870 520,910';
    const shade = m
      ? 'M448,486 C482,508 538,520 574,540 C614,562 626,610 634,680 C642,750 652,830 658,910 H566 C564,820 562,730 552,640 C530,600 480,560 448,540Z M236,650 C214,700 206,800 206,910 H232 C236,820 240,730 236,650Z'
      : 'M438,492 C460,514 496,526 522,542 C554,562 564,604 572,664 C580,736 588,820 592,910 H520 C516,870 510,830 502,784 C496,740 500,700 512,640 C500,600 470,560 438,540Z M288,640 C266,700 258,800 254,910 H280 C284,870 290,830 298,784 C304,740 300,700 288,640Z M330,910 C340,850 350,800 352,760 C356,810 352,860 350,910Z';
    const base = `<clipPath id="${id}b"><path d="${body}"/></clipPath><path d="${body}" fill="url(#${id}cl)" stroke="${N}" stroke-width="3.4" ${sw}/><path d="${shade}" fill="${D}" opacity=".62" clip-path="url(#${id}b)"/>`;
    const arms = `<path d="${armL} M${armR.slice(1)}" fill="none" stroke="${N}" stroke-width="3" ${sw}/><path d="M${m ? 196 : 232},700 c16,10 30,12 44,8 M${m ? 604 : 568},700 c-16,10 -30,12 -44,8" fill="none" stroke="${N}" stroke-width="2.2" opacity=".5" ${sw}/>`;
    const btn = (x, y) => `<circle cx="${x}" cy="${y}" r="9" fill="url(#${id}br)" stroke="#6b4413" stroke-width="2"/><circle cx="${x - 2.5}" cy="${y - 3}" r="2.6" fill="#fff6d8"/>`;
    const collar = (c, s) => `<path d="M362,474 C372,500 386,522 400,536 L372,572 C352,548 342,518 344,490Z M438,474 C428,500 414,522 400,536 L428,572 C448,548 458,518 456,490Z" fill="${c}" stroke="${s}" stroke-width="2.8" ${sw}/>`;
    const O = {
      // 駅員・乗務員の制服 / station staff uniform
      station: () => `${base}
        <path d="M352,500 L400,650 L448,500 L428,478 H372Z" fill="#fbfaf7" stroke="#8b90ab" stroke-width="2.4"/>
        <path d="M400,650 L448,500 L436,488 C430,540 414,590 392,626Z" fill="#c9cde2" opacity=".8"/>
        ${collar('#ffffff', '#8b90ab')}
        <path d="M384,540 L400,532 L416,540 L411,562 H389Z" fill="${ac}" stroke="${dark(ac, .55)}" stroke-width="2.6" ${sw}/>
        <path d="M389,562 H411 L424,640 L400,668 L376,640Z" fill="${ac}" stroke="${dark(ac, .55)}" stroke-width="2.6" ${sw}/><path d="M402,563 H411 L424,640 L402,666Z" fill="${dark(ac, .3)}" opacity=".6"/>
        <path d="M344,492 C326,506 316,518 312,534 L330,566 L318,580 L396,742 L400,660 C376,610 356,556 352,500Z" fill="${L}" stroke="${N}" stroke-width="3" ${sw}/>
        <path d="M456,492 C474,506 484,518 488,534 L470,566 L482,580 L404,742 L400,660 C424,610 444,556 448,500Z" fill="${A}" stroke="${N}" stroke-width="3" ${sw}/>
        <path d="M314,536 L331,566 L321,580 L394,730 M486,536 L469,566 L479,580 L406,730" fill="none" stroke="${ac}" stroke-width="2.6" opacity=".9" ${sw}/>
        <path d="M398,740 C404,800 404,860 402,910" fill="none" stroke="${N}" stroke-width="3"/>
        ${btn(362, 762)}${btn(438, 762)}${btn(358, 832)}${btn(442, 832)}
        <path d="M310,664 h44 l-3,26 h-38Z M446,664 h44 l-3,26 h-38Z" fill="${D}" stroke="${N}" stroke-width="2.4" ${sw} opacity=".9"/>
        ${arms}
        <g stroke-width="2" ${sw}><rect x="446" y="636" width="46" height="17" rx="3" fill="#f7f2e4" stroke="#6b4413"/><path d="M452,642 h22 M452,647 h30" stroke="#3a3450" fill="none"/></g>
        <path d="M228,662 C246,674 272,678 292,672 L298,714 C272,720 244,716 222,706Z" fill="${ac}" stroke="${dark(ac, .55)}" stroke-width="2.6" ${sw}/><path d="M236,688 C254,696 270,698 286,695" stroke="#fff6e4" stroke-width="5" fill="none" ${sw}/>
        <path d="M276,543 C292,536 310,528 324,520 L332,534 C314,544 296,552 280,560Z M524,543 C508,536 490,528 476,520 L468,534 C486,544 504,552 520,560Z" fill="${ac}" stroke="${dark(ac, .55)}" stroke-width="2.4" ${sw}/>`,
      // コートとタートルネック / overcoat over a turtleneck
      coat: () => { const k = o.inner || '#e9e2d6'; return `${base}
        <path d="M340,500 L372,910 H440 L460,500Z" fill="${k}" stroke="${dark(k, .5)}" stroke-width="2.6"/><path d="M430,500 L416,910 H444 L462,500Z" fill="${dark(k, .28)}" opacity=".6"/>
        <path d="M352,452 C366,466 434,466 448,452 L456,506 C440,532 360,532 344,506Z" fill="${k}" stroke="${dark(k, .5)}" stroke-width="2.8" ${sw}/><path d="M366,466 l-3,48 M384,470 l-1,52 M402,471 v53 M420,470 l1,52 M436,465 l3,46" stroke="${dark(k, .32)}" stroke-width="2" fill="none"/>
        <path d="M346,484 C318,494 296,510 286,530 L304,604 L286,622 L374,910 H384 C372,780 356,640 342,530Z" fill="${L}" stroke="${N}" stroke-width="3.2" ${sw}/>
        <path d="M454,484 C482,494 504,510 514,530 L496,604 L514,622 L436,910 H426 C436,780 446,640 458,530Z" fill="${A}" stroke="${N}" stroke-width="3.2" ${sw}/>
        <path d="M304,604 L346,580 M496,604 L456,580" stroke="${N}" stroke-width="2.6" fill="none"/>
        ${arms}<path d="M270,522 L470,910 H498 L292,512Z" fill="${ac}" stroke="${dark(ac, .6)}" stroke-width="2.6" ${sw}/><path d="M300,560 l18,-10 M306,572 l18,-10" stroke="${dark(ac, .6)}" stroke-width="2.4"/>`; },
      // パーカー / hoodie
      hoodie: () => `${base}
        <path d="M366,486 L400,560 L434,486Z" fill="#f4f1ea" stroke="#8b90ab" stroke-width="2.2"/>
        <path d="M350,470 C312,486 292,512 296,544 C328,574 372,588 398,592 C378,556 362,520 362,486Z" fill="${L}" stroke="${N}" stroke-width="3.2" ${sw}/>
        <path d="M450,470 C488,486 508,512 504,544 C472,574 428,588 402,592 C422,556 438,520 438,486Z" fill="${D}" stroke="${N}" stroke-width="3.2" ${sw}/>
        <path d="M378,580 C374,620 378,650 374,690 M422,580 C426,620 422,646 427,680" stroke="#f4f1ea" stroke-width="5" fill="none" ${sw}/><path d="M374,684 v14 M427,676 v14" stroke="${ac}" stroke-width="7" ${sw}/>
        <path d="M312,800 L340,770 H460 L488,800 L496,910 H304Z" fill="${D}" opacity=".45" stroke="${N}" stroke-width="2.6"/>${arms}`,
      // シャツとカーディガン / shirt and cardigan
      cardigan: () => `${base}
        <path d="M350,500 L376,910 H424 L450,500 L428,476 H372Z" fill="#fcfaf5" stroke="#8b90ab" stroke-width="2.4"/><path d="M432,520 L412,910 H426 L450,500Z" fill="#cfd1e4" opacity=".8"/>
        ${collar('#ffffff', '#8b90ab')}<path d="M400,560 V910" stroke="#a9adc6" stroke-width="2.2"/><circle cx="400" cy="600" r="4" fill="#a9adc6"/><circle cx="400" cy="672" r="4" fill="#a9adc6"/><circle cx="400" cy="744" r="4" fill="#a9adc6"/>
        <path d="M344,498 C326,512 318,526 318,544 L372,790 V910 H352 L300,560 C304,534 318,512 344,494Z M456,498 C474,512 482,526 482,544 L428,790 V910 H448 L500,560 C496,534 482,512 456,494Z" fill="${L}" stroke="${N}" stroke-width="2.8" ${sw}/>
        ${o.apron ? `<path d="M340,640 H460 L480,910 H320Z" fill="${ac}" stroke="${dark(ac, .5)}" stroke-width="3"/><path d="M346,640 L352,520 M454,640 L448,520" stroke="${ac}" stroke-width="10"/>` : ''}${arms}`
    };
    return (O[o.outfit] || O.cardigan)();
  }

  function cap(o, id) {   // 制帽 / uniform cap
    const A = o.color, N = dark(A, .72);
    return `<g transform="translate(24 6) rotate(-6 400 170) scale(.94 .9)"><path d="M262,190 C232,150 262,96 330,78 C380,66 450,68 492,84 C552,104 566,150 538,190 C470,168 330,168 262,190Z" fill="url(#${id}cl)" stroke="${N}" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M538,190 C566,150 552,104 492,84 C474,78 456,74 438,72 C490,96 510,136 496,178Z" fill="${dark(A, .42)}" opacity=".65"/>
      <path d="M268,186 C336,162 464,162 532,186 L530,218 C462,194 338,194 270,218Z" fill="${dark(A, .5)}" stroke="${N}" stroke-width="3"/><path d="M269,208 C338,184 462,184 531,208" fill="none" stroke="${o.accent}" stroke-width="5"/>
      <path d="M284,210 C340,192 460,192 516,210 C500,238 452,250 400,250 C348,250 300,238 284,210Z" fill="#181a33" stroke="#0e0f22" stroke-width="3"/><path d="M306,217 C350,204 430,203 470,210 C430,212 350,216 318,228Z" fill="#8f96c4" opacity=".6"/>
      <g transform="translate(400 172)"><path d="M0,-19 C11,-15 15,-6 13,4 C10,12 4,16 0,19 C-4,16 -10,12 -13,4 C-15,-6 -11,-15 0,-19Z" fill="url(#${id}br)" stroke="#6b4413" stroke-width="2"/><path d="M-6,1 C-2,-8 2,-8 6,1 M-6,6 H6" stroke="#6b4413" stroke-width="2.2" fill="none"/></g></g>`;
  }

  const LOOK = { type: 'f', hair: 'bob', hairColor: '#3b4a78', inner: '', eyeColor: '#e0913a', skin: '#ffe6d6', outfit: 'cardigan', color: '#7c86b8', accent: '#e8973a', cap: 0, glasses: 0, earring: 0, streak: '', apron: 0 };

  /* 立ち絵 1 枚を SVG の文字列で返す / returns one sprite as an SVG string */
  function character(look, face, uid) {
    const o = Object.assign({}, LOOK, look), f = FACES[face] || FACES.normal, id = 'v' + (uid || 'x') + '_', m = o.type === 'm';
    const H = HAIR[o.hair] || HAIR.bob, hc = o.hairColor, hd = dark(hc, .45), hl = light(hc, .5), hs = dark(hc, .68), sk = o.skin, ss = mix(sk, '#d9788a', .38), so = dark(sk, .58);
    const Fc = m
      ? 'M302,262 C300,330 306,366 326,396 C348,424 380,450 400,452 C420,450 452,424 474,396 C494,366 500,330 498,262 C498,196 460,166 400,166 C340,166 302,196 302,262Z'
      : 'M303,266 C300,328 305,360 325,388 C347,414 381,440 400,441 C419,440 453,414 475,388 C495,360 500,328 497,266 C497,198 460,168 400,168 C340,168 303,198 303,266Z';
    const neck = m ? 'M356,400 C358,446 354,474 340,494 C370,530 430,530 460,494 C446,474 442,446 444,400Z' : 'M368,400 C369,446 366,474 352,496 C376,530 424,530 448,496 C434,474 431,446 432,400Z';
    const front = `<path d="${H.front}" fill="url(#${id}hr)" stroke="${hs}" stroke-width="3.2" stroke-linejoin="round"/>
      <clipPath id="${id}f"><path d="${H.front}"/></clipPath><g clip-path="url(#${id}f)">
      ${H.shade.map(p => `<path d="${p}" fill="${hd}" opacity=".7"/>`).join('')}
      ${o.streak ? `<path d="M${o.hair === 'short' ? '418,118 C396,160 376,206 370,252 L380,318 L418,240 C422,200 424,160 424,118' : '300,130 C262,190 262,330 262,480 L286,480 C288,340 290,210 340,130'}Z" fill="${o.streak}" opacity=".9"/>` : ''}
      <path d="M262,250 L274,226 L284,224 L292,208 L304,208 L314,192 L330,194 L344,180 L360,186 L378,174 L392,182 L408,172 L424,182 L440,176 L456,188 L472,186 L484,202 L498,204 L508,220 L522,226 L538,250 L528,236 L522,262 L510,222 L500,242 L486,206 L474,226 L462,196 L448,218 L436,190 L420,206 L404,187 L388,212 L372,190 L358,216 L342,195 L330,228 L314,206 L304,244 L290,222 L280,264 L272,238Z" fill="${hl}" opacity=".55" stroke="${hl}" stroke-width="2" stroke-linejoin="round"/>
      ${H.lines.map(p => `<path d="${p}" fill="none" stroke="${hs}" stroke-width="2.2" stroke-linecap="round" opacity=".55"/>`).join('')}</g>`;
    const blush = f.blush ? `<g opacity="${f.blush}"><ellipse cx="333" cy="372" rx="24" ry="12" fill="url(#${id}bl)"/><ellipse cx="467" cy="372" rx="24" ry="12" fill="url(#${id}bl)"/><path d="M324,374 l5,-9 M333,375 l5,-9 M342,374 l5,-9 M454,374 l5,-9 M463,375 l5,-9 M472,374 l5,-9" stroke="#e0607a" stroke-width="2.2" stroke-linecap="round" opacity=".7"/></g>` : '';
    const ear = `<path d="M306,310 C290,300 280,316 285,336 C289,356 300,366 310,360Z M494,310 C510,300 520,316 515,336 C511,356 500,366 490,360Z" fill="${sk}" stroke="${so}" stroke-width="2.8"/><path d="M302,322 C294,322 292,334 298,346 M498,322 C506,322 508,334 502,346" fill="none" stroke="${ss}" stroke-width="3"/>`;
    const talkMouth = f.mouth === 'o' || f.mouth === 'laugh' ? mouth(f.mouth === 'o' ? 'talk' : 'smile', o) : mouth('talk', o);
    return `<svg class="vn-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 900" aria-hidden="true" focusable="false"><defs>
      <linearGradient id="${id}hr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light(hc, .1)}"/><stop offset=".45" stop-color="${hc}"/><stop offset="1" stop-color="${o.inner ? mix(hc, o.inner, .55) : dark(hc, .16)}"/></linearGradient>
      <linearGradient id="${id}bk" x1="0" y1="0" x2="0" y2="1"><stop offset=".2" stop-color="${hd}"/><stop offset="1" stop-color="${o.inner ? dark(o.inner, .22) : dark(hc, .3)}"/></linearGradient>
      <linearGradient id="${id}iris" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dark(o.eyeColor, .74)}"/><stop offset=".42" stop-color="${dark(o.eyeColor, .22)}"/><stop offset="1" stop-color="${light(o.eyeColor, .14)}"/></linearGradient>
      <linearGradient id="${id}cl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light(o.color, .12)}"/><stop offset=".6" stop-color="${o.color}"/><stop offset="1" stop-color="${dark(o.color, .25)}"/></linearGradient>
      <linearGradient id="${id}br" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".55" stop-color="#dba540"/><stop offset="1" stop-color="#9a6420"/></linearGradient>
      <radialGradient id="${id}bl"><stop offset="0" stop-color="#ff8a94" stop-opacity=".75"/><stop offset="1" stop-color="#ff8a94" stop-opacity="0"/></radialGradient>
      <clipPath id="${id}fc"><path d="${Fc}"/></clipPath><clipPath id="${id}n"><path d="${neck}"/></clipPath></defs>
      <g class="vn-head" transform="rotate(${f.tilt} 400 480)"><path d="${H.back}" fill="url(#${id}bk)" stroke="${hs}" stroke-width="3.2" stroke-linejoin="round"/>${o.hair === 'ponytail' ? `<path d="M486,158 l34,-12 l10,28 l-34,14Z" fill="${o.accent}" stroke="${dark(o.accent, .55)}" stroke-width="3" stroke-linejoin="round"/>` : ''}</g>
      <path d="${neck}" fill="${sk}" stroke="${so}" stroke-width="2.8"/><path d="M340,396 H460 V446 C440,474 420,482 400,482 C384,482 366,470 350,440Z" fill="${ss}" opacity=".85" clip-path="url(#${id}n)"/>
      ${outfit(o, id)}
      <g class="vn-head" transform="rotate(${f.tilt} 400 480)">
        ${ear}<path d="${Fc}" fill="${sk}" stroke="${so}" stroke-width="2.9"/>
        <g clip-path="url(#${id}fc)"><path d="${H.front}" transform="translate(5 15)" fill="${ss}" opacity=".62"/><path d="M500,280 C492,350 470,396 410,440 L480,440 L510,330Z" fill="${ss}" opacity=".45"/></g>
        ${blush}
        <path d="M399,${m ? 356 : 361} L${m ? 394 : 396},${m ? 374 : 371} L402,${m ? 376 : 373}" fill="none" stroke="${so}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" opacity=".7"/><path d="M401,340 L404,362 L399,364Z" fill="#fff" opacity=".55"/>
        <g class="vn-mc">${mouth(f.mouth, o)}</g><g class="vn-mo">${talkMouth}</g>
        ${eye(-1, f, o, id)}${eye(1, f, o, id)}
        ${o.glasses ? `<g fill="#cfe6ff" fill-opacity=".16" stroke="${dark(o.accent, .6)}" stroke-width="4"><rect x="314" y="300" width="76" height="58" rx="22"/><rect x="410" y="300" width="76" height="58" rx="22"/><path d="M390,324 C396,318 404,318 410,324" fill="none"/></g>` : ''}
        ${front}<g opacity=".82">${brow(-1, f, o)}${brow(1, f, o)}</g>
        ${o.earring ? `<path d="M${m ? 290 : 296},364 v14" stroke="${o.accent}" stroke-width="3"/><circle cx="${m ? 290 : 296}" cy="384" r="6" fill="${o.accent}" stroke="${dark(o.accent, .5)}" stroke-width="2"/>` : ''}
        ${o.cap ? cap(o, id) : ''}</g></svg>`;
  }

  /* ---------- 背景 / backgrounds ----------
     1600×900。縦長の画面では中央だけが見えるので、大事な物は x=500〜1100 に置く */
  const TIME = {
    night: { sky: ['#0b1236', '#1c2a63', '#41528f'], sea: ['#26366f', '#0d1538'], far: '#141d47', lit: '#ffcf7a', orb: '#fff3cf', glow: '#8fb0ff', ink: '#0d1230', floor: ['#3a4474', '#1a2148'], stars: 1 },
    dawn:  { sky: ['#5a78b8', '#e8a7a4', '#ffe0a8'], sea: ['#f0b49a', '#4f6da0'], far: '#5b6597', lit: '#fff0c0', orb: '#fff6da', glow: '#ffd58a', ink: '#39426e', floor: ['#c9b3b4', '#6f77a0'], stars: 0 },
    day:   { sky: ['#3f8fdc', '#8cc8f2', '#e2f4fb'], sea: ['#4fb0d8', '#2271ac'], far: '#7ba6c4', lit: '#ffffff', orb: '#ffffff', glow: '#ffffff', ink: '#3b5273', floor: ['#dcdfe2', '#a5b0bd'], stars: 0 },
    dusk:  { sky: ['#3c3a78', '#c8627c', '#ffb25e'], sea: ['#e88560', '#453a72'], far: '#4b3a69', lit: '#ffdd9a', orb: '#ffe9ae', glow: '#ff9d5c', ink: '#33284f', floor: ['#a8708a', '#4d3f70'], stars: 0 }
  };
  const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lg = (id, cs, h) => `<linearGradient id="${id}" x1="0" y1="0" x2="${h ? 1 : 0}" y2="${h ? 0 : 1}">${cs.map((c, i) => `<stop offset="${i / (cs.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const glow = (id, c, a) => `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${a}"/><stop offset=".5" stop-color="${c}" stop-opacity="${a * .3}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
  const cloud = (x, y, s, c, a) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0,40 C-30,40 -34,8 -4,8 C2,-22 48,-26 58,0 C76,-14 110,-4 108,18 C134,18 134,40 112,40Z" fill="${c}" opacity="${a}"/>`;
  const R = (x, y, w, h, f, e) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${e || ''}/>`;

  function outside(t, hy, id, rain) {   // 空・海・街明かり / sky, sea and town lights. hy は水平線の高さ
    const r = rnd(41), T = TIME[t];
    let s = R(0, 0, 1600, hy + 2, `url(#${id}sky)`);
    if (T.stars && !rain) for (let i = 0; i < 90; i++) s += `<circle cx="${(r() * 1600).toFixed(0)}" cy="${(r() * hy * .8).toFixed(0)}" r="${(.6 + r() * 1.7).toFixed(1)}" fill="#fff" opacity="${(.3 + r() * .7).toFixed(2)}"/>`;
    const ox = t === 'dawn' ? 1010 : 1060, oy = t === 'night' ? 190 : t === 'day' ? 150 : hy - 46;
    if (!rain) s += `<circle cx="${ox}" cy="${oy}" r="${t === 'night' ? 230 : 420}" fill="url(#${id}orb)"/><circle cx="${ox}" cy="${oy}" r="${t === 'night' ? 40 : 54}" fill="${T.orb}"/>`;
    if (rain) s += R(0, 0, 1600, hy, '#6f7ba6', 'opacity=".28"') + [40, 420, 800, 1180].map((x, i) => cloud(x, 20 + i % 2 * 60, 3.6, '#8a97c4', .2)).join('');
    const cc = t === 'night' ? '#5e70b4' : t === 'day' ? '#ffffff' : '#ffe0cc';
    s += cloud(250, 170, 2.4, cc, .28) + cloud(700, 250, 1.7, cc, .3) + cloud(1230, 270, 2.6, cc, .26) + cloud(60, 330, 1.5, cc, .22) + cloud(930, 110, 1.2, cc, .22);
    s += `<path d="M0,${hy} V${hy - 60} C120,${hy - 120} 240,${hy - 118} 330,${hy - 66} C420,${hy - 44} 520,${hy - 30} 640,${hy}Z M1600,${hy} V${hy - 90} C1500,${hy - 130} 1400,${hy - 90} 1330,${hy - 40} L1240,${hy}Z" fill="${T.far}"/>`;
    s += `<path d="M1390,${hy - 60} l6,-106 h16 l6,106Z" fill="${mix(T.far, '#ffffff', .4)}"/><path d="M1393,${hy - 170} h22 v-14 h-22Z" fill="${T.lit}"/>`;
    if (t !== 'day') { s += `<circle cx="1404" cy="${hy - 177}" r="70" fill="url(#${id}lit)"/>`; for (let i = 0; i < 46; i++) { const x = r() * 520; s += R(x.toFixed(0), (hy - 8 - r() * Math.max(6, 62 - Math.abs(x - 240) * .17)).toFixed(0), 4, 4, T.lit, `opacity="${(.4 + r() * .6).toFixed(2)}"`); } }
    s += R(0, hy, 1600, 900 - hy, `url(#${id}sea)`);
    for (let i = 0; i < 34; i++) { const y = hy + 4 + i * i * .22 + i * 2, w = 20 + r() * 60 + i * 3; s += R((ox - w / 2 + (r() - .5) * (30 + i * 4)).toFixed(0), y.toFixed(0), w.toFixed(0), (1.5 + i * .09).toFixed(1), T.orb, `opacity="${((rain ? .28 : .75) - i * (rain ? .006 : .017)).toFixed(2)}" rx="1"`); }
    for (let i = 0; i < 40; i++) { const y = hy + 8 + r() * 200; s += R((r() * 1600).toFixed(0), y.toFixed(0), (30 + r() * 90).toFixed(0), 2, '#fff', 'opacity=".09"'); }
    return s;
  }
  const outDefs = (t, id) => { const T = TIME[t]; return lg(id + 'sky', T.sky) + lg(id + 'sea', T.sea) + glow(id + 'orb', T.glow, t === 'day' ? .7 : .6) + glow(id + 'lit', T.lit, .75) + lg(id + 'fl', T.floor); };

  const SCENES = {
    // 海辺の駅のホーム / seaside platform   sign=駅名
    platform(o) {
      const t = o.time, T = TIME[t], id = 'p', K = T.ink, on = t === 'night' || t === 'dusk', roof = dark(T.floor[1], .5);
      let s = outside(t, 520, id, +o.rain);
      s += `<path d="M0,592 H1600" stroke="${K}" stroke-width="7"/><path d="M0,628 H1600" stroke="${K}" stroke-width="4"/>`; for (let x = 20; x < 1600; x += 80) s += R(x, 588, 6, 80, K);
      s += `<path d="M0,662 H1600 V900 H0Z" fill="url(#pfl)"/><path d="M0,662 H1600" stroke="${light(T.floor[0], .4)}" stroke-width="4"/><path d="M0,790 H1600 V822 H0Z" fill="${mix('#f0bb3d', T.floor[1], on ? .3 : .1)}"/>`;
      for (let x = 6; x < 1600; x += 26) s += `<circle cx="${x}" cy="800" r="3.6" fill="#fff4c4" opacity=".4"/><circle cx="${x + 13}" cy="812" r="3.6" fill="#6b4a12" opacity=".35"/>`;
      for (let x = -400; x < 2000; x += 170) s += `<path d="M${800 + (x - 800) * .72},664 L${x},900" stroke="${K}" stroke-width="2" opacity=".22"/>`;
      s += `<path d="M0,0 H1600 V78 L0,118Z" fill="${roof}"/><path d="M0,118 L1600,78 V94 L0,138Z" fill="${light(roof, .22)}"/>`;
      for (let x = 60; x < 1600; x += 190) s += `<path d="M${x},0 l26,${112 - x * .025} h14 l-14,-${112 - x * .025}Z" fill="${dark(roof, .35)}"/>`;
      for (const x of [180, 1330]) s += `<path d="M${x},92 h34 v590 h-34Z" fill="${dark(T.floor[1], .32)}"/><path d="M${x},92 h9 v590 h-9Z" fill="${light(T.floor[1], .3)}" opacity=".7"/><path d="M${x - 14},664 h62 v20 h-62Z" fill="${K}"/><path d="M${x + 17},120 l-70,-20 M${x + 17},120 l70,-22" stroke="${dark(T.floor[1], .4)}" stroke-width="12"/>`;
      for (const x of [420, 800, 1150]) s += `<path d="M${x + 60},90 v44 M${x + 120},88 v46" stroke="${K}" stroke-width="4"/>${R(x + 30, 132, 120, 14, on ? '#fff8dc' : '#e6e9ee', 'rx="6"')}${on ? `<ellipse cx="${x + 90}" cy="150" rx="250" ry="210" fill="url(#plit)" opacity=".62"/><ellipse cx="${x + 90}" cy="730" rx="230" ry="52" fill="url(#plit)" opacity=".5"/>` : ''}`;
      // 駅名標 / station sign(sign=none で消える)
      if (o.sign !== 'none') s += `<path d="M300,300 v380 M560,300 v380" stroke="${K}" stroke-width="11"/>${R(280, 286, 300, 142, mix('#fdfcf6', T.floor[1], on ? .06 : 0), `rx="6" stroke="${K}" stroke-width="5"`)}${R(283, 382, 294, 22, '#2fa39a')}<path d="M416,370 l28,23 l-28,23Z" fill="#e8973a"/>
        <text x="430" y="342" text-anchor="middle" font-family="Hiragino Sans,Yu Gothic,Noto Sans JP,sans-serif" font-weight="700" font-size="46" fill="#222a4a">${o.sign || '夜凪'}</text><text x="430" y="370" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-size="20" fill="#222a4a">${o.sub || 'Yonagi'}</text>`;
      // 自動販売機とベンチ / vending machine and bench
      s += `<ellipse cx="1220" cy="620" rx="230" ry="220" fill="url(#plit)" opacity="${on ? .7 : .1}"/>${R(1150, 432, 138, 256, '#d9473f', `rx="8" stroke="${K}" stroke-width="4"`)}${R(1164, 448, 110, 130, on ? '#fdf8e6' : '#dfe8ee', 'rx="4"')}`;
      ['#e8973a', '#2fa39a', '#e4d04a', '#6b4a35', '#4f79c8', '#e06a7c', '#ffffff', '#8bc34a'].forEach((c, i) => { s += R(1172 + (i % 4) * 25, 456 + (i >> 2) * 60, 18, 40, c, `rx="4" stroke="${K}" stroke-width="1.5"`) + R(1174 + (i % 4) * 25, 500 + (i >> 2) * 60, 14, 6, '#d9473f'); });
      s += R(1172, 594, 56, 14, '#8e2924') + R(1246, 590, 24, 32, '#3a3450', 'rx="3"') + R(1168, 640, 102, 28, '#3a1f2a', 'rx="4"');
      s += `<path d="M690,612 h330 v14 h-330Z M690,566 h330 v12 h-330Z M690,588 h330 v12 h-330Z" fill="#a2673f"/><path d="M680,640 h350 v16 h-350Z" fill="#c08150"/><path d="M712,560 v140 M998,560 v140" stroke="${K}" stroke-width="9"/><ellipse cx="855" cy="706" rx="190" ry="10" fill="${K}" opacity=".35"/>`;
      return [outDefs(t, id), s];
    },
    // 忘れもの預かり所・受付・店の中 / lost-and-found counter (also works as an old shop)
    office(o) {
      const t = o.time, id = 'o', W = '#6a4a3f', K = '#2a1a2a', r = rnd(9);
      let s = R(0, 0, 1600, 900, 'url(#owall)');
      for (let x = 0; x < 1600; x += 64) s += `<path d="M${x},0 V900" stroke="#3b2530" stroke-width="2" opacity=".28"/>`;
      // 窓 / window
      s += `<svg x="1130" y="150" width="380" height="370" viewBox="500 160 760 740" preserveAspectRatio="xMidYMid slice">${outside(t, 560, 'p', +o.rain)}</svg><path d="M1130,150 h380 v370 h-380Z M1320,150 v370 M1130,330 h380" fill="none" stroke="${W}" stroke-width="16"/><path d="M1112,520 h416 v22 h-416Z" fill="#8a6350"/>`;
      if (+o.rain) for (let i = 0; i < 46; i++) { const x = 1142 + r() * 356, y = 160 + r() * 340; s += `<path d="M${x.toFixed(0)},${y.toFixed(0)} l-3,${(8 + r() * 22).toFixed(0)}" stroke="#cfe0ff" stroke-width="2" opacity=".5" stroke-linecap="round"/>`; }
      // 棚 / shelves
      s += R(120, 120, 900, 520, '#4a2f35') + R(120, 120, 900, 520, 'url(#oshade)');
      const tag = (x, y) => `<path d="M${x},${y} v14" stroke="#e9dcc0" stroke-width="2"/><path d="M${x - 9},${y + 14} h18 v24 h-18Z" fill="#f6ecd2" stroke="#6b4a35" stroke-width="1.6"/><path d="M${x - 5},${y + 22} h10 M${x - 5},${y + 28} h7" stroke="#6b4a35" stroke-width="1.6"/>`;
      const shelf = y => `<path d="M110,${y} h920 v18 h-920Z" fill="#9b6b4d"/><path d="M110,${y + 18} h920 v9 h-920Z" fill="#3a232b"/>`;
      const box = (x, y, w, h, c) => `${R(x, y - h, w, h, c, `stroke="${K}" stroke-width="3" rx="3"`)}${R(x + w * .12, y - h + 8, w * .5, h * .2, '#f6ecd2', 'opacity=".85"')}${R(x + w * .8, y - h, w * .2, h, K, 'opacity=".22"')}`;
      // 1 段目
      s += box(140, 262, 84, 74, '#7b8a9c') + box(236, 262, 60, 92, '#b9634b') + `<path d="M322,262 c0,-40 22,-60 52,-60 s52,20 52,60Z" fill="#c9a24b" stroke="${K}" stroke-width="3"/><path d="M308,262 h132" stroke="#a07f35" stroke-width="10" stroke-linecap="round"/>` + tag(374, 214) + `<path d="M470,262 v-66 q36,-30 72,0 v66Z" fill="#2f6f78" stroke="${K}" stroke-width="3"/><path d="M486,196 q20,-34 40,0" fill="none" stroke="${K}" stroke-width="5"/>${R(482, 222, 48, 26, '#3f8f96', `stroke="${K}" stroke-width="2.4" rx="4"`)}` + box(566, 262, 100, 58, '#8d7a5a') + box(576, 204, 74, 44, '#5a6b94') + `<circle cx="740" cy="226" r="35" fill="#e2dccb" stroke="${K}" stroke-width="3"/><path d="M740,191 q-20,35 0,70 M740,191 q20,35 0,70 M706,220 h68" stroke="#b64c42" stroke-width="3" fill="none"/>` + `<path d="M812,262 l6,-84 h54 l6,84Z" fill="#d9c7a0" stroke="${K}" stroke-width="3"/><path d="M830,178 q15,-26 30,0" stroke="${K}" stroke-width="4" fill="none"/>` + tag(846, 194) + box(904, 262, 96, 84, '#6f4a63') + shelf(262);
      // 2 段目:クマのぬいぐるみ・缶・帽子 / plush bear, tins, hat
      s += `<g stroke="${K}" stroke-width="3" fill="#b98352"><circle cx="196" cy="356" r="12"/><circle cx="240" cy="356" r="12"/><path d="M184,440 c-6,-50 74,-50 68,0Z"/><circle cx="218" cy="374" r="30"/></g><circle cx="208" cy="370" r="3.6" fill="${K}"/><circle cx="228" cy="370" r="3.6" fill="${K}"/><ellipse cx="218" cy="383" rx="11" ry="8" fill="#ecd0a2"/><circle cx="218" cy="380" r="3" fill="${K}"/>` + tag(218, 402);
      s += box(280, 440, 74, 96, '#44566f') + box(362, 440, 46, 80, '#c4884a') + box(414, 440, 38, 100, '#8f4a48');
      s += `<rect x="488" y="376" width="116" height="64" rx="10" fill="#2fa39a" stroke="${K}" stroke-width="3"/><rect x="484" y="366" width="124" height="18" rx="8" fill="#46c0b4" stroke="${K}" stroke-width="3"/><circle cx="546" cy="412" r="15" fill="#f6ecd2"/><path d="M539,414 q7,8 14,0 M541,406 v2 M551,406 v2" stroke="${K}" stroke-width="2.4" fill="none"/>` + tag(596, 384);
      s += box(640, 440, 92, 62, '#a0563f') + `<path d="M760,440 l10,-72 h64 l10,72Z" fill="#5a6b94" stroke="${K}" stroke-width="3"/><path d="M850,440 v-20 q42,-42 92,0 v20Z" fill="#303a5c" stroke="${K}" stroke-width="3"/>` + box(950, 440, 58, 90, '#7a8f66') + shelf(440);
      // 3 段目
      for (let i = 0; i < 12; i++) s += box(136 + i * 74, 620, 62, 60 + (i * 37 % 60), ['#75566b', '#8d7a5a', '#4b6076', '#a0563f', '#5e7a6c'][i % 5]);
      s += shelf(620);
      // 傘立て / umbrellas
      ['#c8483f', '#31508f', '#e0b040', '#e9e4da', '#2f7f74', '#8a4a78'].forEach((c, i) => { const x = 1160 + i * 34; s += `<path d="M${x},690 l${-9 + i * 2},-128 h12 l8,128Z" fill="${c}" stroke="${K}" stroke-width="2.6"/><path d="M${x - 4 + i * 2},562 v-26 q0,-15 13,-15 q12,0 12,12" fill="none" stroke="#c39a62" stroke-width="6" stroke-linecap="round"/>`; });
      s += `<path d="M1130,640 h240 l-14,120 h-212Z" fill="#5a3b3a" stroke="${K}" stroke-width="3"/>`;
      // 時計 / clock
      const h = (o.hour == null ? 0.2 : +o.hour) * 30, mi = ((o.hour == null ? .2 : +o.hour) % 1) * 360;
      s += `<circle cx="1070" cy="96" r="58" fill="#f8f1de" stroke="${W}" stroke-width="11"/>${Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30} 1070 96)" d="M1070,50 v9" stroke="${K}" stroke-width="3.4"/>`).join('')}<path transform="rotate(${h} 1070 96)" d="M1070,102 V68" stroke="${K}" stroke-width="7" stroke-linecap="round"/><path transform="rotate(${mi} 1070 96)" d="M1070,104 V56" stroke="${K}" stroke-width="4.4" stroke-linecap="round"/><circle cx="1070" cy="96" r="5" fill="#c8483f"/>`;
      // 灯りとカウンター / lamps and counter
      for (const x of [380, 830]) s += `<path d="M${x},0 V56" stroke="${K}" stroke-width="5"/><path d="M${x - 62},104 q14,-50 62,-50 t62,50Z" fill="#2f6f78" stroke="${K}" stroke-width="3"/><ellipse cx="${x}" cy="106" rx="36" ry="13" fill="#fff6d2"/><ellipse cx="${x}" cy="170" rx="470" ry="440" fill="url(#oglow)"/>`;
      s += `<path d="M0,742 H1600 V782 H0Z" fill="#b57f58"/><path d="M0,742 H1600" stroke="#e8b98a" stroke-width="5"/><path d="M0,782 H1600 V900 H0Z" fill="#54343a"/>`; for (let x = 40; x < 1600; x += 260) s += `<path d="M${x},806 h210 v94 h-210Z" fill="none" stroke="#7d5350" stroke-width="6"/>`;
      s += `<ellipse cx="1010" cy="742" rx="46" ry="9" fill="${K}"/><path d="M970,738 q40,-58 80,0Z" fill="#e2b552" stroke="${K}" stroke-width="3"/><circle cx="1010" cy="702" r="6" fill="#e2b552" stroke="${K}" stroke-width="2.6"/><path d="M500,742 l22,-22 h190 l22,22Z" fill="#f6ecd2" stroke="${K}" stroke-width="3"/><path d="M617,720 v22 M540,728 h60 M534,735 h66 M634,728 h60 M634,735 h66" stroke="#6b4a35" stroke-width="2"/>`;
      return [outDefs(t, 'p') + lg('owall', ['#7c5648', '#4b3038']) + lg('oshade', ['#2a1a2a00', '#1c1024aa']) + glow('oglow', '#ffd68a', .46), s];
    },
    // 部室・自分の部屋 / club room or bedroom with a big window
    room(o) {
      const t = o.time, T = TIME[t], K = T.ink, w = mix('#cdb9a6', T.sky[1], t === 'day' ? .12 : .5), id = 'p';
      let s = R(0, 0, 1600, 900, w) + R(0, 0, 1600, 900, 'url(#rsh)');
      s += `<svg x="470" y="90" width="700" height="430" viewBox="380 60 1000 614" preserveAspectRatio="xMidYMid slice">${outside(t, 540, id, +o.rain)}</svg><path d="M470,90 h700 v430 h-700Z M820,90 v430" fill="none" stroke="${light(w, .5)}" stroke-width="18"/><path d="M448,520 h744 v24 h-744Z" fill="${light(w, .35)}"/>`;
      const cu = mix('#5d7fa6', T.sky[0], .4); s += `<path d="M420,66 h118 C520,240 540,380 500,590 h-90 C430,400 410,240 420,66Z M1220,66 h-118 C1120,240 1100,380 1140,590 h90 C1210,400 1230,240 1220,66Z" fill="${cu}"/><path d="M450,70 C456,240 450,420 440,588 M492,70 C492,240 496,400 474,588 M1190,70 C1184,240 1190,420 1200,588 M1148,70 C1148,240 1144,400 1166,588" stroke="${dark(cu, .35)}" stroke-width="5" fill="none"/>${R(400, 54, 840, 14, K, 'rx="7"')}`;
      s += `<path d="M0,650 H1600 V900 H0Z" fill="${mix('#a9764f', T.sky[0], .32)}"/>`; for (let i = 0; i < 6; i++) s += `<path d="M0,${668 + i * i * 9} H1600" stroke="${K}" stroke-width="2" opacity=".28"/>`;
      if (t !== 'night') s += `<path d="M520,660 L800,660 L700,900 L260,900Z M850,660 L1130,660 L1240,900 L830,900Z" fill="${T.orb}" opacity=".3"/>`;
      // ポスター / posters
      [['#e8973a', 90, 150, 130, 180], ['#2fa39a', 240, 200, 110, 150], ['#c8576c', 1330, 140, 140, 190]].forEach(([c, x, y, a, b], i) => { const q = mix(c, T.sky[0], .3); s += `<g transform="rotate(${i - 1.5} ${x} ${y})">${R(x, y, a, b, q, `stroke="${K}" stroke-width="3"`)}<circle cx="${x + a / 2}" cy="${y + b * .4}" r="${a * .28}" fill="${light(q, .55)}"/>${R(x + 16, y + b * .74, a - 32, 9, light(q, .7))}${R(x + 16, y + b * .84, a - 56, 7, light(q, .7))}</g>`; });
      // アンプとギター / amp and guitar
      s += `${R(150, 510, 210, 190, '#2d2838', `stroke="${K}" stroke-width="4" rx="8"`)}${R(166, 552, 178, 132, '#57506a', 'rx="4"')}<circle cx="255" cy="618" r="52" fill="#3a344a" stroke="#7a7290" stroke-width="4"/><circle cx="255" cy="618" r="18" fill="#7a7290"/>${[0, 1, 2, 3, 4].map(i => `<circle cx="${180 + i * 30}" cy="531" r="8" fill="#d9c7a0"/>`).join('')}
        <g transform="rotate(9 420 560)" stroke="${K}" stroke-width="4"><path d="M412,330 h20 v210 h-20Z" fill="#8a5a3a"/><path d="M406,286 h32 l-4,50 h-24Z" fill="#5d3a28"/><path d="M422,520 c-46,-8 -56,40 -34,66 c-40,30 -26,112 34,112 s74,-82 34,-112 c22,-26 12,-74 -34,-66Z" fill="#d98a3f"/><circle cx="422" cy="600" r="20" fill="#3a2018"/><path d="M402,660 h40" stroke-width="7"/><path d="M417,300 V655 M422,300 V655 M427,300 V655" stroke="#f6ecd2" stroke-width="1.4"/></g>`;
      // キーボードと机 / desk, keyboard, tape deck
      s += `<path d="M1090,600 h420 v20 h-420Z" fill="#b98352" stroke="${K}" stroke-width="3"/><path d="M1112,620 v170 M1488,620 v170" stroke="${K}" stroke-width="12"/>${R(1110, 566, 250, 34, '#2d2838', `stroke="${K}" stroke-width="3" rx="4"`)}${R(1120, 582, 230, 16, '#f8f4ea')}${Array.from({ length: 15 }, (_, i) => i % 7 === 2 || i % 7 === 6 ? '' : R(1130 + i * 15, 582, 8, 10, '#2d2838')).join('')}
        ${R(1376, 536, 118, 64, '#8d93a8', `stroke="${K}" stroke-width="3" rx="6"`)}<circle cx="1404" cy="570" r="15" fill="#2d2838"/><circle cx="1466" cy="570" r="15" fill="#2d2838"/>${R(1422, 556, 26, 24, '#e9e4da')}<path d="M1386,536 q50,-34 98,0" fill="none" stroke="${K}" stroke-width="5"/>`;
      return [outDefs(t, id) + lg('rsh', ['#ffffff22', '#1a103055']), s];
    },
    // 電車の中 / inside a commuter train
    train(o) {
      const t = o.time, on = t === 'night', K = '#232a4a', wall = on ? '#c9c7bb' : '#e6e4da';
      let s = R(0, 0, 1600, 900, wall);
      for (const x of [90, 610, 1130]) s += `<svg x="${x}" y="190" width="400" height="290" viewBox="${x * .8} 230 700 508" preserveAspectRatio="xMidYMid slice">${outside(t, 540, 'p', +o.rain)}</svg>${R(x, 190, 400, 290, 'none', `stroke="#8c94a6" stroke-width="16" rx="18"`)}<path d="M${x + 40},470 L${x + 170},200 h50 L${x + 90},470Z" fill="#fff" opacity=".1"/>`;
      s += R(0, 0, 1600, 74, '#f4f1e4') + `<path d="M0,74 H1600" stroke="#9aa0b2" stroke-width="6"/>`; for (let i = 0; i < 6; i++) s += R(60 + i * 260, 84, 200, 84, ['#f3d9a8', '#bcd9d6', '#f0c0bf', '#cfd4ee'][i % 4], `stroke="#9aa0b2" stroke-width="3"`) + R(76 + i * 260, 104, 90, 12, K, 'opacity=".5"') + R(76 + i * 260, 126, 140, 8, K, 'opacity=".3"');
      s += `<path d="M0,176 H1600" stroke="#b8becc" stroke-width="12"/>`; for (let x = 50; x < 1600; x += 100) s += `<path d="M${x},176 l-5,62" stroke="#ece7d6" stroke-width="7"/><circle cx="${x - 7}" cy="258" r="21" fill="none" stroke="#f8f4e6" stroke-width="8"/><circle cx="${x - 7}" cy="258" r="25" fill="none" stroke="#8c94a6" stroke-width="1.6"/>`;
      for (const x of [20, 545, 1065]) { s += `<path d="M${x},540 q8,-22 30,-22 h420 q22,0 30,22 v120 h-480Z" fill="#2f6f78" stroke="${K}" stroke-width="4"/><path d="M${x - 8},640 h496 q8,0 8,14 v36 h-512 v-36 q0,-14 8,-14Z" fill="#3f8f96" stroke="${K}" stroke-width="4"/>`; for (let i = 1; i < 6; i++) s += `<path d="M${x + i * 80},524 v116" stroke="#1f4f58" stroke-width="3" opacity=".7"/>`; s += R(x, 690, 480, 70, '#7d8496'); }
      for (const x of [532, 1052]) s += `<path d="M${x},74 V760" stroke="#e2e6ee" stroke-width="12"/><path d="M${x + 4},74 V760" stroke="#8c94a6" stroke-width="3"/>`;
      s += R(0, 760, 1600, 140, '#8a7f86') + `<path d="M0,760 H1600" stroke="${K}" stroke-width="4"/><ellipse cx="800" cy="840" rx="760" ry="46" fill="#fff" opacity=".12"/>`;
      if (on) s += R(0, 0, 1600, 900, '#1a2150', 'opacity=".22"');
      return [outDefs(t, 'p'), s];
    },
    // 一枚絵:缶とカセットテープ / close-up: a tin and a cassette   label=手書きの文字
    tape(o) {
      const K = '#2a1a2a'; let s = R(0, 0, 1600, 900, 'url(#twood)');
      for (let i = 0; i < 9; i++) s += `<path d="M0,${60 + i * 108} C400,${40 + i * 108} 900,${84 + i * 108} 1600,${56 + i * 108}" stroke="#3a2026" stroke-width="3" fill="none" opacity=".4"/>`;
      s += `<ellipse cx="800" cy="380" rx="900" ry="640" fill="url(#tg)"/><ellipse cx="820" cy="640" rx="560" ry="80" fill="#1c0f1c" opacity=".42"/>`;
      s += `<g transform="rotate(-4 800 450)"><rect x="380" y="150" width="840" height="500" rx="54" fill="#1f7f78" stroke="${K}" stroke-width="6"/><rect x="404" y="172" width="792" height="450" rx="42" fill="#f1e6cd" stroke="${K}" stroke-width="4"/><path d="M404,214 q0,-42 42,-42 h708 q42,0 42,42 v26 q-20,-30 -60,-30 h-672 q-46,0 -60,34Z" fill="#8c7a6a" opacity=".5"/>
        <path d="M430,560 l90,-300 l70,60 l110,-90 l100,80 l120,-70 l90,90 l130,-40 l20,260 q0,40 -40,40 h-640 q-50,0 -50,-30Z" fill="#fffaf0" stroke="#d8c8a8" stroke-width="3"/><path d="M520,260 l40,190 M700,230 l-20,240 M920,240 l30,220 M1010,330 l-30,180" stroke="#d8c8a8" stroke-width="3" fill="none"/>
        <g transform="rotate(7 800 400)"><rect x="516" y="222" width="568" height="352" rx="22" fill="#3b4058" stroke="${K}" stroke-width="6"/><rect x="528" y="234" width="544" height="20" rx="10" fill="#7f88aa" opacity=".6"/><rect x="556" y="262" width="488" height="206" rx="12" fill="#fbf4e2" stroke="${K}" stroke-width="4"/><path d="M556,300 v-26 q0,-12 12,-12 h464 q12,0 12,12 v26Z" fill="#e8973a"/><path d="M584,346 h432 M584,440 h432" stroke="#c9b48e" stroke-width="3"/>
        <text x="800" y="338" text-anchor="middle" font-family="Klee One,Klee,YuKyokasho,Hiragino Maru Gothic ProN,Comic Sans MS,cursive" font-size="34" fill="#2b3563">${o.label || '七月の曲(仮)'}</text>
        <rect x="640" y="360" width="320" height="72" rx="36" fill="#22263a" stroke="${K}" stroke-width="4"/><rect x="748" y="372" width="104" height="48" rx="6" fill="#6d5746"/>${[690, 910].map(x => `<circle cx="${x}" cy="396" r="27" fill="#f4f1ea" stroke="${K}" stroke-width="4"/>${[0, 60, 120, 180, 240, 300].map(a => `<path transform="rotate(${a} ${x} 396)" d="M${x},371 v10" stroke="${K}" stroke-width="5"/>`).join('')}`).join('')}
        <path d="M620,574 l22,-74 h316 l22,74Z" fill="#2f3348" stroke="${K}" stroke-width="4"/><circle cx="690" cy="544" r="10" fill="${K}"/><circle cx="910" cy="544" r="10" fill="${K}"/>${[[540, 246], [1060, 246], [540, 550], [1060, 550]].map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="8" fill="#a3aac6" stroke="${K}" stroke-width="2.4"/>`).join('')}<path d="M540,600 L760,222 h70 L610,600Z" fill="#fff" opacity=".07"/></g></g>`;
      s += `<g transform="rotate(9 1290 330)"><path d="M1190,240 h230 v300 h-230Z" fill="#f6ecd2" stroke="${K}" stroke-width="4"/><circle cx="1305" cy="268" r="11" fill="#54343a"/><path d="M1305,268 C1280,170 1180,190 1120,250" fill="none" stroke="#c8483f" stroke-width="5"/>${[320, 356, 392, 428, 464, 500].map((y, i) => `<path d="M1214,${y} h182" stroke="#c9b48e" stroke-width="2"/><path d="M1222,${y - 8} q14,-12 26,0 t26,0 t26,-2 ${i % 2 ? '' : 't26,2 t22,0'}" stroke="#2b3563" stroke-width="3" fill="none"/><circle cx="1376" cy="${y - 11}" r="9" fill="none" stroke="#c8483f" stroke-width="2.6"/>`).join('')}</g>`;
      return [lg('twood', ['#7d4f3c', '#4a2c30']) + glow('tg', '#ffdc9a', .6), s];
    },
    // 空と海だけ / just the sky and sea
    sky(o) { return [outDefs(o.time, 'p'), outside(o.time, 640, 'p', +o.rain)]; }
  };
  /* 背景 1 枚を SVG の文字列で返す。例:background('platform', { time: 'dawn' }) */
  function background(name, opt) {
    const o = Object.assign({ time: 'night' }, opt); if (!TIME[o.time]) o.time = 'night';
    const [d, s] = (SCENES[name] || SCENES.sky)(o);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900" preserveAspectRatio="xMidYMid slice"><defs>${d}</defs>${s}</svg>`;
  }
  return { character, background, SCENES: Object.keys(SCENES), TIMES: Object.keys(TIME), FACES: Object.keys(FACES), HAIRS: Object.keys(HAIR), OUTFITS: ['station', 'coat', 'hoodie', 'cardigan'], LOOK, mix, dark, light };
});
