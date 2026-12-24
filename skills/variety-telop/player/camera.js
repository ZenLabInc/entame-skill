// カメラの演出(寄る・揺れる)。画面の点検・sheet・ffmpeg の 3 か所で同じ式を使う
// Camera moves (push-in, shake). The checker, the stills and ffmpeg all use this one formula.
// 1 件 = { a, b: 始まりと終わり(秒), z: 寄る倍率, x, y: 寄る先(px), amp: 揺れの大きさ(px), d: 寄り切るまでの秒, drift: 寄り続ける速さ }
(function (root) {
  const F = 6.5, KX = 57, KY = 47, clip = (v, a, b) => Math.max(a, Math.min(b, v))
  function at(cams, t, W, H) { // → { z, l, t }。元の絵の (l, t) から W/z x H/z を画面いっぱいに出す / source window shown full screen
    const c = cams.find(c => t >= c.a && t < c.b); if (!c) return { z: 1, l: 0, t: 0 }
    const q = t - c.a, p = clip(q / c.d, 0, 1), z = 1 + (c.z - 1) * (1 - Math.pow(1 - p, 3)) + c.drift * q, s = c.amp * Math.exp(-F * q)
    return { z, l: clip(c.x - W / z * .5 + s * Math.sin(KX * q), 0, W - W / z), t: clip(c.y - H / z * .47 + s * Math.cos(KY * q), 0, H - H / z) }
  }
  function rect(c, r) { return [(r[0] - c.l) * c.z, (r[1] - c.t) * c.z, r[2] * c.z, r[3] * c.z] } // 元の四角が画面のどこに来るか / where a source rect lands
  function filter(cams, W, H, fps, from) { // ffmpeg の perspective(小数の位置で動くので、がたつかない) / sub-pixel moves, no jitter
    const n = v => (+v).toFixed(5)
    return cams.map(c => {
      const q = `(on/${n(fps)}+${n(from - c.a)})`, z = `(1+${n(c.z - 1)}*(1-pow(1-clip(${q}/${n(c.d)},0,1),3))+${n(c.drift)}*${q})`, s = `${n(c.amp)}*exp(-${F}*${q})`
      const l = `clip(${n(c.x)}-${W}/${z}*.5+${s}*sin(${KX}*${q}),0,${W}-${W}/${z})`, t = `clip(${n(c.y)}-${H}/${z}*.47+${s}*cos(${KY}*${q}),0,${H}-${H}/${z})`
      return `perspective=x0='${l}':y0='${t}':x1='${l}+${W}/${z}':y1='${t}':x2='${l}':y2='${t}+${H}/${z}':x3='${l}+${W}/${z}':y3='${t}+${H}/${z}':interpolation=cubic:sense=source:eval=frame:enable='gte(t,${n(c.a - from - .001)})*lt(t,${n(c.b - from - .001)})'`
    })
  }
  const api = { at, rect, filter }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else root.TELOP_CAMERA = api
})(typeof globalThis !== 'undefined' ? globalThis : this)
