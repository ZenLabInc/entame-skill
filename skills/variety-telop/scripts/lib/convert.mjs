// 字幕(Whisper の JSON・SRT・VTT)から台本の下書きを作る / draft a telop script from subtitles
import { stop } from './util.mjs'

const tc = s => { const m = /(?:(\d+):)?(\d+):(\d+)[.,](\d+)/.exec(s); return m ? (+(m[1] || 0)) * 3600 + +m[2] * 60 + +m[3] + +('0.' + m[4]) : NaN }

export function parse(text, meta = false) { const raw = []; const segs = read(text, raw); return meta ? { segs, raw } : segs }
function read(text, raw) {
  const t = text.trim()
  if (t.startsWith('{') || t.startsWith('[')) {
    let j; try { j = JSON.parse(t) } catch (e) { stop('JSON として読めません / invalid JSON: ' + e.message) }
    const segs = Array.isArray(j) ? j : j.segments || j.results || j.chunks
    if (!Array.isArray(segs)) stop('segments が見つかりません(Whisper の JSON か、[{start,end,text}] を渡す) / no "segments" array found')
    return segs.map(s => ({ start: +(s.start ?? s.timestamp?.[0] ?? s.t ?? 0), end: +(s.end ?? s.timestamp?.[1] ?? (s.start ?? 0) + 2), text: String(s.text ?? '').trim(), s })).filter(s => s.text).map(({ s, ...r }) => { raw.push(s); return r })
  }
  const out = []
  for (const block of t.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n').filter(l => l.trim() && !/^WEBVTT/.test(l)), i = lines.findIndex(l => l.includes('-->')); if (i < 0) continue
    const [a, b] = lines[i].split('-->').map(tc), text = lines.slice(i + 1).join('').replace(/<[^>]+>/g, '').trim()
    if (text && !isNaN(a) && !isNaN(b)) out.push({ start: a, end: b, text })
  }
  if (!out.length) stop('字幕が読めません(.json .srt .vtt) / could not read any cue')
  return out
}

// 言葉から気持ちを当てる(下書き。あとで AI が直す) / guess the feeling from the words (a draft; the agent must review it)
const RULES = {
  ja: [
    ['shout', /[!!]{2,}|[ぁ-んァ-ンー]ー{2,}[!!]|あ{3,}|ぎゃ|うわあ/], ['odoroki', /[!!][??]|[??][!!]|えっ|ええ[っ!!]|まじ|マジ|うそ|ウソ|嘘でしょ|すご|スゴ|やば|ヤバ|なにこれ|何これ/],
    ['tsukkomi', /なんでやねん|やないか|ちゃうわ|ちゃうねん|かよ[!!]?$|だろ[!!]|やろ[!!]|じゃねえ|じゃないわ|おい[!!、]|いやいや|違うだろ|どこが|聞けよ/], ['ikari', /ふざけ|許さ|ムカ|怒る|怒った|なめんな|いい加減/],
    ['kowai', /怖|こわ[いっ]|ひぃ|ぞっと|呪|おばけ|幽霊/], ['kanashimi', /…$|\.\.\.$|はぁ|つらい|悲し|さみし|寂し|ごめん|終わった|だめだ|ダメだ/],
    ['yorokobi', /やった|最高|嬉し|うれし|おいし|美味|うま[いっ!!]|わーい|イェ|いえーい|楽し|幸せ/], ['wara', /笑|w{2,}|www|ははは|あはは|ウケる|草$/],
    ['tere', /照れ|恥ずかし|はずかし|ほめ|褒め/], ['doya', /計算通り|天才|完璧|どうだ|ドヤ|さすが私|さすが俺/], ['gimon', /[??]$|かな$|だっけ|なんで|どうして|なぜ/]
  ],
  en: [
    ['shout', /!{2,}|A{3,}|a{4,}|NOOO/], ['odoroki', /\?!|!\?|\bwhat\b.*[!?]|no way|wow|whoa|oh my|seriously|for real/i], ['tsukkomi', /why would|come on|hold on|wait a|are you kidding|that's not|excuse me|hey[,!]/i],
    ['ikari', /shut up|how dare|i'm done|furious|damn it/i], ['kowai', /scar(y|ed)|creepy|ghost|haunted|terrif/i], ['kanashimi', /\.\.\.$|sorry|sad|ruined|it's over|oh no/i],
    ['yorokobi', /yes!|yay|awesome|amazing|delicious|we did it|love it|perfect/i], ['wara', /haha|lol|hilarious|lmao/i], ['tere', /blush|embarrass|flatter|stop it/i], ['doya', /as planned|genius|nailed it|told you/i], ['gimon', /\?$/]
  ]
}
export function guess(text, lang) { for (const [st, re] of RULES[lang] || RULES.ja) if (re.test(text)) return st; return 'normal' }

function split(text, max, lang) { // 長い文を、区切りのよい所で分ける / split long text at natural breaks
  const n = [...text].length; if (n <= max) return [text]
  const parts = lang === 'en' ? text.split(/(?<=[,.!?;])\s+/) : text.split(/(?<=[、。!?!?…])/)
  const out = []; let cur = ''
  const push = s => { if (lang === 'en') { let line = ''; for (const w of s.split(/\s+/)) { if (line && (line + ' ' + w).length > max) { out.push(line); line = w } else line = line ? line + ' ' + w : w } if (line) out.push(line) } else { const c = [...s], k = Math.ceil(c.length / max), each = Math.ceil(c.length / k); for (let i = 0; i < c.length; i += each) out.push(c.slice(i, i + each).join('')) } }
  for (const p of parts) { if (!p) continue; const j = lang === 'en' && cur ? cur + ' ' + p : cur + p; if ([...j].length <= max) cur = j; else { if (cur) out.push(cur); if ([...p].length > max) { push(p); cur = '' } else cur = p } }
  if (cur) out.push(cur)
  return out.map(s => s.trim()).filter(Boolean)
}

export function fromWhisper(text, { max = null, lang = null, portrait = false } = {}) {
  const segs = parse(text)
  lang ||= /[\u3040-\u30ff\u4e00-\u9fff]/.test(segs.map(s => s.text).join('')) ? 'ja' : 'en'
  max ||= lang === 'en' ? (portrait ? 28 : 42) : (portrait ? 14 : 20)
  const telops = []
  for (const s of segs) {
    const parts = split(s.text.replace(/\s+/g, lang === 'en' ? ' ' : ''), max, lang), total = parts.reduce((a, p) => a + [...p].length, 0) || 1; let t = s.start
    for (const p of parts) { const d = (s.end - s.start) * [...p].length / total; telops.push({ t: +t.toFixed(2), end: +(t + d).toFixed(2), say: [+t.toFixed(2), +(t + d).toFixed(2)], [lang === 'en' ? 'text_en' : 'text']: p.replace(/[。.]$/, ''), style: guess(p, lang) }); t += d }
  }
  // 出ている時間を、読める長さまで伸ばす(次のテロップの手前まで) / extend each telop to a readable length, up to the next one
  telops.forEach((t, i) => { const n = [...(t.text || t.text_en)].length, need = (lang === 'en' ? n / 15 : n / 6.5) + .5, nx = telops[i + 1], lim = nx ? nx.t - .04 : t.end + 2; t.end = +Math.max(t.end, Math.min(lim, t.t + need)).toFixed(2) })
  return { lang, note: 'style は言葉からの当て推量。映像を見て直す / styles are guesses, review them against the footage', faces: [], telops }
}
