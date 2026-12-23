/* 立ち絵の代わりの見本(自作の絵)。preview.html だけが使う。配信では自分の立ち絵を OBS で重ねる */
window.sampleAvatar = function (accent, sub) {
  const K = '#2b2c40', H = '#d99a62', H2 = '#b06f42', H3 = '#f3c795', SK = '#fde4d4', SK2 = '#f2bfa8', C = '#31405f', C2 = '#243048';
  const st = `stroke="${K}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`;
  const eye = (x, s) => `<g class="eye" style="transform-origin:${x}px 330px"><path d="M${x - 33} 318Q${x} 286 ${x + 33} 318Q${x + 32} 366 ${x} 370 ${x - 32} 366 ${x - 33} 318Z" fill="#fff"/><path d="M${x - 24} 312Q${x} 294 ${x + 24} 312Q${x + 27} 364 ${x} 368 ${x - 27} 364 ${x - 24} 312Z" fill="#5a4a86"/><path d="M${x - 22} 344Q${x} 334 ${x + 22} 344Q${x + 16} 366 ${x} 367 ${x - 16} 366 ${x - 22} 344Z" fill="#b79ad0"/><ellipse cx="${x}" cy="332" rx="11" ry="16" fill="#2a2148"/><circle cx="${x - 10}" cy="318" r="9" fill="#fff"/><circle cx="${x + 11}" cy="350" r="5" fill="#fff"/>
    <path d="M${x - s * 36} 330Q${x - s * 34} 302 ${x} 294 ${x + s * 26} 294 ${x + s * 38} 318" fill="none" stroke="${K}" stroke-width="9" stroke-linecap="round"/><path d="M${x + s * 38} 318l${s * 9}-4M${x + s * 34} 310l${s * 9}-8" stroke="${K}" stroke-width="5" stroke-linecap="round"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 880" class="avatar">
<g ${st}>
 <path d="M250 180C196 250 196 350 210 420 206 456 184 476 162 484 196 504 232 500 254 484 250 508 238 522 224 532 270 536 306 510 322 470L330 380ZM550 180C604 250 604 350 590 420 594 456 616 476 638 484 604 504 568 500 546 484 550 508 562 522 576 532 530 536 494 510 478 470L470 380Z" fill="${H}"/>
 <path d="M400 62C270 62 208 160 212 292 214 372 226 430 246 474L330 480H470L554 474C574 430 586 372 588 292 592 160 530 62 400 62Z" fill="${H2}"/>
 <path d="M362 430H438V530H362Z" fill="${SK2}"/>
 <path d="M150 880C146 740 170 640 262 590 310 564 340 548 352 520 372 552 428 552 448 520 460 548 490 564 538 590 630 640 654 740 650 880Z" fill="${C}"/>
 <path d="M214 880C222 800 226 740 220 690M586 880C578 800 574 740 580 690" fill="none"/>
 <path d="M352 512C300 530 268 560 258 606 300 640 350 662 400 700 450 662 500 640 542 606 532 560 500 530 448 512 440 560 420 590 400 604 380 590 360 560 352 512Z" fill="#f6efe0"/>
 <path d="M400 640L330 610 322 690ZM400 640L470 610 478 690Z" fill="${accent}"/><path d="M400 650L372 760 400 742ZM400 650L428 760 400 742Z" fill="${accent}"/><rect x="380" y="622" width="40" height="38" rx="9" fill="${sub}"/>
</g>
<path d="M228 880h344v-44H228z" fill="${C2}"/><path d="M228 836H572" stroke="#f6efe0" stroke-width="6" stroke-dasharray="16 12"/>
<path d="M364 474Q400 506 436 474V492Q400 520 364 492Z" fill="#d99a84"/>
<path d="M276 236C272 372 316 440 400 474 484 440 528 372 524 236Q400 150 276 236Z" fill="${SK}" ${st}/>
<path d="M292 392q18-9 36-4M472 388q18-5 36 4" stroke="#f0907e" stroke-width="13" stroke-linecap="round" opacity=".5" fill="none"/>
<path d="M280 250Q400 180 520 250V290Q400 236 280 290Z" fill="${SK2}" opacity=".75"/>
${eye(338, 1)}${`<g transform="translate(800 0) scale(-1 1)">${eye(338, 1)}</g>`}
<path d="M306 280q26-14 50-4M494 280q-26-14-50-4" stroke="${H2}" stroke-width="7" stroke-linecap="round" fill="none"/>
<path d="M398 378l4 5" stroke="#d99a84" stroke-width="5" stroke-linecap="round"/>
<path d="M372 404Q400 418 428 404Q424 438 400 439 376 438 372 404Z" fill="#b8453f" stroke="${K}" stroke-width="4" stroke-linejoin="round"/><path d="M384 430Q400 420 416 430 408 438 400 438 392 438 384 430Z" fill="#f59a8c"/>
<g ${st}>
 <path d="M400 70C296 70 236 140 234 262 232 340 246 400 268 440 280 400 280 340 292 286 306 268 322 238 330 206 340 246 334 274 326 300 356 276 380 238 388 196 402 236 404 262 400 292 430 270 446 236 450 200 466 234 480 262 508 284 520 340 520 400 532 440 554 400 568 340 566 262 564 140 504 70 400 70Z" fill="${H}"/>
 <path d="M396 74C386 40 410 14 452 20 432 32 424 50 428 78" fill="${H}"/>
</g>
<path d="M270 190Q300 128 366 112M536 196Q520 150 484 128" stroke="${H3}" stroke-width="15" stroke-linecap="round" fill="none"/><path d="M256 280q0 60 10 100M546 280q0 60-10 100" stroke="${H2}" stroke-width="7" stroke-linecap="round" fill="none"/>
<g ${st}><path d="M222 268C214 120 300 40 400 40S586 120 578 268" fill="none" stroke="${K}" stroke-width="32"/><path d="M222 268C214 120 300 40 400 40S586 120 578 268" fill="none" stroke="${accent}" stroke-width="21"/>
 <rect x="188" y="246" width="60" height="112" rx="28" fill="${accent}"/><rect x="552" y="246" width="60" height="112" rx="28" fill="${accent}"/><rect x="176" y="268" width="24" height="68" rx="12" fill="${sub}"/><rect x="600" y="268" width="24" height="68" rx="12" fill="${sub}"/></g>
<g transform="translate(520 168) rotate(18)" ${st}><path d="M0 0C-14-30-44-30-46-8-46 12-16 16 0 0ZM0 0C14-30 44-30 46-8 46 12 16 16 0 0Z" fill="${sub}"/><circle r="10" fill="${accent}"/></g>
</svg>`;
};
