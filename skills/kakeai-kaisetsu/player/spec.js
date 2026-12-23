// 図の型の決まり(台本の検査と、画面の両方がこれを見る)。n = 出てくる順番の数
const need = (f, ...k) => k.filter(x => f[x] === undefined || f[x] === '' || (Array.isArray(f[x]) && !f[x].length)).map(x => `「${x}」がありません`)
const cnt = (a, lo, hi, name) => !Array.isArray(a) ? [`「${name}」は [ ] の並びで書きます`] : a.length < lo || a.length > hi ? [`「${name}」は ${lo}〜${hi} 個にします(いま ${a.length} 個)`] : []
const tx = x => typeof x === 'string' ? x : x?.text
export const FIG = {
  title: { n: f => f.sub ? 2 : 1, check: f => need(f, 'text') },
  bullets: { n: f => f.items.length, check: f => [...need(f, 'head'), ...cnt(f.items, 2, 5, 'items'), ...(f.items || []).some?.(x => !tx(x)) ? ['items に文字のない項目があります'] : []] },
  table: { n: f => f.rows.length, check: f => [...need(f, 'head'), ...cnt(f.cols, 2, 4, 'cols'), ...cnt(f.rows, 2, 5, 'rows'), ...(Array.isArray(f.rows) ? f.rows.filter(r => !Array.isArray(r) || r.length !== f.cols?.length).map(r => `rows の 1 行の数が cols と違います: ${JSON.stringify(r)}`) : [])] },
  versus: { n: f => f.verdict ? 3 : 2, check: f => [...need(f, 'head', 'left', 'right'), ...['left', 'right'].flatMap(s => f[s] ? [...need(f[s], 'title').map(m => s + ' に' + m), ...cnt(f[s].items, 1, 4, s + '.items')] : [])] },
  steps: { n: f => f.items.length, check: f => [...need(f, 'head'), ...cnt(f.items, 2, 4, 'items'), ...(Array.isArray(f.items) && f.items.some(x => !tx(x)) ? ['items には text が要ります'] : [])] },
  timeline: { n: f => f.items.length, check: f => [...need(f, 'head'), ...cnt(f.items, 2, 5, 'items'), ...(Array.isArray(f.items) ? f.items.filter(x => !x.year || !x.text).map(() => 'items には year と text が要ります') : [])] },
  bar: { n: f => f.items.length, check: f => [...need(f, 'head', 'note'), ...cnt(f.items, 2, 6, 'items'), ...(Array.isArray(f.items) ? f.items.filter(x => !x.label || !(typeof x.value === 'number' && x.value >= 0)).map(x => `items には label と 0 以上の数の value が要ります: ${JSON.stringify(x)}`) : []), ...((f.unit || '').length > 5 ? [`「unit」は 5 字までです(いま「${f.unit}」)`] : []), ...(Array.isArray(f.items) ? f.items.filter(x => (x?.label || '').replace(/[{}]/g, '').length > 10).map(x => `label は 10 字までです:「${x.label}」`) : []), ...((f.note || '').length > 36 ? [`「note」は 36 字までです(いま ${f.note.length} 字)`] : []), ...(Array.isArray(f.items) ? f.items.filter(x => x && `${x.show ?? x.value.toLocaleString?.('ja-JP')}`.length + (f.unit || '').length > 13).map(x => `値と単位を合わせて 13 字までです(${x.show ?? x.value}${f.unit || ''})。単位を「万」「億」などにまとめます`) : [])] },
  number: { n: f => f.text ? 2 : 1, check: f => need(f, 'head', 'value') },
  term: { n: () => 2, check: f => need(f, 'word', 'mean') },
  quote: { n: () => 2, check: f => need(f, 'text', 'by') },
  quiz: { n: () => 2, check: f => [...need(f, 'q'), ...cnt(f.choices, 2, 4, 'choices'), ...(Number.isInteger(f.answer) && f.answer >= 1 && f.answer <= f.choices?.length ? [] : ['「answer」は正解が何番目か(1 から)'])] },
  image: { n: f => f.caption ? 2 : 1, check: f => need(f, 'src') },
  svg: { n: f => f.n || 1, check: f => need(f, 'src') },
}
export const FACES = ['normal', 'happy', 'surprise', 'trouble', 'think', 'angry', 'point']
export const SCENES = ['lab', 'tech', 'history', 'kitchen', 'study']
export const COLORS = { violet: ['#7c5cd6', '#4a3396', '#ebe4ff', '#d4c6ff'], blue: ['#2f7fe0', '#1b4d96', '#e0efff', '#b9d8ff'], teal: ['#12a594', '#0b6459', '#dcf7f2', '#a9e8de'], orange: ['#f07f23', '#a34b08', '#fff0dd', '#ffd5a6'], rose: ['#e8527f', '#9c2450', '#ffe6ee', '#ffc0d3'], green: ['#4c9f3a', '#2c6620', '#e9f7e1', '#c2e6b2'] }
export const MARKS = ['!', '?', '!?', 'sweat', 'spark', 'anger', 'note', 'idea']
