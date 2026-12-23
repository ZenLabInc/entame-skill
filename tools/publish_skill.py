"""スキルのフォルダと見本を、まとめて entame-skill.jp に載せる。投稿キーは ~/.config/zenlab/entame-skill-key.txt から読み、表示しない。
使い方: python3 tools/publish_skill.py <meta.json> <skill_dir>
meta.json: upload_skill の引数(files 以外)。直すときは "id" を入れる。
           "contents": [{"kind":"game","title":"…","dir":"<見本のフォルダ>","entry":"index.html","thumb":"thumb.jpg","only":["a.mp4","thumb.jpg"]}] で見本も付ける"""
import hashlib, json, os, pathlib, sys, urllib.request
KEY = open(os.path.expanduser('~/.config/zenlab/entame-skill-key.txt')).read().strip()
UA = 'entame-check'

def call(name, args):
    r = urllib.request.Request('https://entame-skill.jp/mcp', json.dumps({'jsonrpc': '2.0', 'id': 1, 'method': 'tools/call', 'params': {'name': name, 'arguments': args}}).encode(),
                               {'authorization': 'Bearer ' + KEY, 'content-type': 'application/json', 'user-agent': UA})
    d = json.load(urllib.request.urlopen(r, timeout=120))
    if 'error' in d or d['result'].get('isError'): sys.exit(f"{name}: {d.get('error') or d['result']['content'][0]['text']}")
    return json.loads(d['result']['content'][0]['text'])

def walk(root):
    root = pathlib.Path(root)
    return [(str(p.relative_to(root)), p) for p in sorted(root.rglob('*')) if p.is_file() and not any(x.startswith('.') or x in ('__pycache__', 'node_modules') for x in p.relative_to(root).parts)]

meta = json.load(open(sys.argv[1])); contents = meta.pop('contents', [])
meta['files'] = [{'path': k, 'content': p.read_text(encoding='utf-8')} for k, p in walk(sys.argv[2]) if k != 'LICENSE']
s = call('update_skill' if meta.get('id') else 'upload_skill', meta)
bad = [f['path'] for f in (s.get('files') or []) for m in meta['files'] if f['path'] == m['path'] and f.get('sha256') != hashlib.sha256(m['content'].encode()).hexdigest()]
print(s['id'], s['url'], 'v', s.get('version'), 'listed', s.get('listed'), 'sha違い', bad)
for c in contents:
    only = c.pop('only', None); fs = [(k, p) for k, p in walk(c.pop('dir')) if (k in only if only else k != 'LICENSE')]
    c.update(skill_id=s['id'], files=[{'path': k, 'bytes': p.stat().st_size, 'sha256': hashlib.sha256(p.read_bytes()).hexdigest()} for k, p in fs])
    r = call('add_content', c); up = {u['path']: u['url'] for u in r['upload']}
    for k, p in fs:
        urllib.request.urlopen(urllib.request.Request(up[k], p.read_bytes(), {'user-agent': UA, 'content-type': 'application/octet-stream'}, method='PUT'), timeout=300).read()
    print('見本', c['kind'], len(fs), '個', r.get('id') or r.get('content_id'))
