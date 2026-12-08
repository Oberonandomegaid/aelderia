import re, base64, html
T = "The Queen Within"
ACC = "#2f6f96"
BASE = "https://oberonandomegaid.github.io/aelderia/oneshots/queen-within"
tpl = open('template.md').read()
styles = re.findall(r'<style>.*?</style>', tpl, flags=re.S)

# ---- symbol: a cut gem under a tiny crown, with a wind curl ----
SYM = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" fill="none" stroke="currentColor" color="%s" '
       'stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="100" cy="100" r="86"/>'
       '<circle cx="100" cy="100" r="77" stroke-width="1"/>'
       '<path d="M70 92h60l14 18-44 52-44-52z"/><path d="M70 92l16 18h28l16-18M86 110l14 52 14-52M56 110h88"/>'
       '<path d="M78 80l-6-24 16 12 12-18 12 18 16-12-6 24z" fill="currentColor" fill-opacity=".85"/>'
       '<path d="M40 70q-14 18 6 30t30-6" stroke-width="2.4"/><path d="M160 130q14-18-6-30t-30 6" stroke-width="2.4"/></svg>') % ACC
SYMB64 = base64.b64encode(SYM.encode()).decode()
wm = styles[1]
wm = re.sub(r'data:image/svg\+xml;base64,[A-Za-z0-9+/=]+', 'data:image/svg+xml;base64,' + SYMB64, wm)

# ---- cover art (SVG painting until the GPT art arrives) ----
COVER = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 640" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f2f4a"/><stop offset=".55" stop-color="#3f7fa6"/><stop offset="1" stop-color="#cfe4ef"/></linearGradient>
<radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff9e0" stop-opacity=".95"/><stop offset=".35" stop-color="#9fd8ff" stop-opacity=".55"/><stop offset="1" stop-color="#9fd8ff" stop-opacity="0"/></radialGradient>
<linearGradient id="gem" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8fbff"/><stop offset=".5" stop-color="#5fb7e8"/><stop offset="1" stop-color="#1d5d8a"/></linearGradient></defs>
<rect width="800" height="640" fill="url(#sky)"/>
<g fill="#fff" opacity=".7"><circle cx="90" cy="70" r="1.6"/><circle cx="160" cy="130" r="1.2"/><circle cx="640" cy="60" r="1.8"/><circle cx="720" cy="150" r="1.2"/><circle cx="520" cy="40" r="1.1"/><circle cx="300" cy="50" r="1.4"/></g>
<path d="M0 560q120-60 260-30t280-20 260 10v120H0z" fill="#1d3f2c" opacity=".9"/>
<path d="M0 590q160-40 330-10t300-10 170 20v50H0z" fill="#132b1e"/>
<g fill="none" stroke="#e8f6ff" stroke-linecap="round" opacity=".75">
<path d="M-20 300q180-120 360-20t300 10 200-80" stroke-width="4"/><path d="M-20 360q200-90 380 0t280 0 200-60" stroke-width="2.5" opacity=".7"/>
<path d="M60 220q120-70 240 0t200-10" stroke-width="2" opacity=".6"/><path d="M420 420q120 60 240-10t180-40" stroke-width="3" opacity=".6"/></g>
<path d="M310 150q90 120 90 180M490 150q-90 120-90 180" stroke="#d9b45a" stroke-width="5" fill="none"/>
<circle cx="400" cy="370" r="150" fill="url(#glow)"/>
<path d="M352 330h96l22 28-70 84-70-84z" fill="url(#gem)" stroke="#e9f8ff" stroke-width="3"/>
<path d="M352 330l26 28h44l26-28M378 358l22 84 22-84M330 358h140" stroke="#ffffff" stroke-opacity=".7" stroke-width="2" fill="none"/>
<path d="M366 318l-6-20 14 10 10-14 10 14 14-10-6 20z" fill="#e8c766" stroke="#a8862f" stroke-width="1.5"/>
<circle cx="400" cy="372" r="7" fill="#fffbe6"/><circle cx="400" cy="372" r="16" fill="#fffbe6" opacity=".35"/>
</svg>'''
COVERURI = 'data:image/svg+xml;base64,' + base64.b64encode(COVER.encode()).decode()

pages = []
def page(body, label="GM", wide=False, extra_cls=""):
    n = len(pages) + 1
    cls = "pf-body stat widepg" if wide else "pf-body columns"
    if extra_cls: cls += " " + extra_cls
    pages.append(f'<div class="running" style="--accent:{ACC}"><span>{T}</span><span>{label}</span></div>'
                 f'<div class="{cls}" style="--accent:{ACC}">{body}</div>'
                 f'<div class="folio-footer"><span>{T}</span><span>{n}</span></div>')
def cols(a, b): return f'<div class="layout-cols"><div class="flow-col">{a}</div><div class="flow-col">{b}</div></div>'
def ra(*ps): return '<blockquote data-label="READ ALOUD">' + ''.join(f'<p><em>{p}</em></p>' for p in ps) + '</blockquote>'
def note(h, *ps): return f'<div class="gm-note"><h4>{h}</h4>' + ''.join(f'<p>{p}</p>' for p in ps) + '</div>'
def combat(h, *ps): return f'<div class="combat-note"><h4>{h}</h4>' + ''.join(f'<p>{p}</p>' for p in ps) + '</div>'
def ul(*items): return '<ul>' + ''.join(f'<li>{i}</li>' for i in items) + '</ul>'
def table(head, rows):
    h = ''.join(f'<th style="text-align:left">{x}</th>' for x in head)
    r = ''.join('<tr>' + ''.join(f'<td style="text-align:left">{c}</td>' for c in row) + '</tr>' for row in rows)
    return f'<table><thead><tr>{h}</tr></thead><tbody>{r}</tbody></table>'
def notes_page():
    pages.append(f'<div class="running" style="--accent:#51584e"><span>{T}</span><span>NOTES</span></div>'
                 f'<div class="pf-body oo-notes" style="--accent:{ACC}"><h2>Game Master’s notes</h2>' + '<div class="nl"></div>' * 28 + '</div>')

def statcard(name, sub, line1, ab, line2, cr, traits=(), actions=(), bonus=(), reactions=()):
    a = ab
    abt = (f'<table class="sb-ab"><tr><td><b>Str</b> {a[0]}</td><td><b>Dex</b> {a[1]}</td><td><b>Con</b> {a[2]}</td></tr>'
           f'<tr><td><b>Int</b> {a[3]}</td><td><b>Wis</b> {a[4]}</td><td><b>Cha</b> {a[5]}</td></tr></table>')
    def sec(title, items):
        if not items: return ''
        return f'<h5>{title}</h5>' + ''.join(f'<p class="sb-a"><b><em>{k}.</em></b> {v}</p>' for k, v in items)
    return (f'<div class="stat-card sb "><h4>{name}</h4><p class="sb-sub"><em>{sub}</em></p><p class="sb-l">{line1}</p>{abt}'
            f'<p class="sb-l">{line2}</p><p class="sb-l"><b>CR</b> {cr}</p>' + sec('Traits', traits) + sec('Actions', actions)
            + sec('Bonus Actions', bonus) + sec('Reactions', reactions) + '</div>')

def statpage(label, title, line, cards, after=''):
    n = len(pages) + 1
    pages.append(f'<div class="running" style="--accent:{ACC}"><span>{T}</span><span>{label}</span></div>'
                 f'<div class="pf-body stat sbwide" style="--accent:{ACC}"><h3 class="sbh">{title}</h3><p class="sbline">{line}</p>'
                 f'<div class="sbgrid">{"".join(cards)}</div>{after}</div>'
                 f'<div class="folio-footer"><span>{T}</span><span>{n}</span></div>')

exec(open('content.py').read())

# ---------- assemble ----------
out = styles[0] + '\n' + wm + '\n' + styles[2] + '\n' + styles[3] + '\n' + EXTRA_CSS + '\n'
out += '\n\\page\n'.join(pages)
open('queen-within.md', 'w').write(out)
print(len(pages), 'pages', len(out), 'chars')
