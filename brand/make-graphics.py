# Renders the Chifche Cars brand graphics (bot photo, channel photo, launch posts, banners) and the
# white photo watermark. Run from this folder: python3 make-graphics.py  (needs: pip install playwright; playwright install chromium)
import asyncio
from playwright.async_api import async_playwright
# Chifche Cars palette: coral #DD6652, yellow #ECB000, charcoal #434343, cream #FAF7F2
INK='#c4513e'; INK2='#b8452f'; CORAL='#dd6652'; AMBER='#ecb000'; CREAM='#ffffff'; CHAR='#434343'
def tag(w, color='#ffffff', ink=CORAL, hole=None):
    # The Chifche Cars mark: a tag (price tag for selling, key tag for renting) with a car on it. 64 x 48 grid.
    hole = hole or ink
    return f'''<svg width="{w}" height="{w*0.75}" viewBox="0 0 64 48"><path fill="{color}" d="M3.2 21.6 17 7.8A6 6 0 0 1 21.2 6H56a6 6 0 0 1 6 6v24a6 6 0 0 1-6 6H21.2a6 6 0 0 1-4.2-1.8L3.2 26.4a3.4 3.4 0 0 1 0-4.8z"/>
<circle cx="15" cy="24" r="3.6" fill="{hole}"/><g transform="translate(23 13) scale(0.56)"><path fill="{ink}" d="M4 40v-6c0-2.5 1.8-4.2 4.5-4.6l5.6-.9 5.6-8.2c1-1.4 2.5-2.3 4.3-2.3h15c1.6 0 3.1.7 4.1 2l6.3 8.3 3.6.8c2.3.5 3 2.2 3 4.3V40z"/>
<path fill="{color}" d="M18.5 29l4.6-6.6c.4-.6 1-.9 1.7-.9H31V29zM34 29v-7.5h9.2c.7 0 1.3.3 1.7.8L49.8 29z"/><circle cx="16" cy="41" r="7" fill="{color}"/><circle cx="16" cy="41" r="4" fill="{ink}"/><circle cx="48" cy="41" r="7" fill="{color}"/><circle cx="48" cy="41" r="4" fill="{ink}"/></g></svg>'''
def car(w, color='#ffffff', hole=CORAL):
    # Side view of a hatchback, drawn on a 64 x 40 grid and scaled to width w.
    return f'''<svg width="{w}" height="{w*40/64}" viewBox="0 10 64 40"><path fill="{color}" d="M4 40v-6c0-2.5 1.8-4.2 4.5-4.6l5.6-.9 5.6-8.2c1-1.4 2.5-2.3 4.3-2.3h15c1.6 0 3.1.7 4.1 2l6.3 8.3 3.6.8c2.3.5 3 2.2 3 4.3V40z"/>
<path fill="{hole}" d="M18.5 29l4.6-6.6c.4-.6 1-.9 1.7-.9H31V29zM34 29v-7.5h9.2c.7 0 1.3.3 1.7.8L49.8 29z"/>
<circle cx="16" cy="41" r="7" fill="{hole}"/><circle cx="16" cy="41" r="4" fill="{color}"/><circle cx="48" cy="41" r="7" fill="{hole}"/><circle cx="48" cy="41" r="4" fill="{color}"/></svg>'''
CSS=f"""*{{margin:0;box-sizing:border-box}} body{{font-family:Inter,'Inter Display',system-ui,sans-serif;color:{CREAM};-webkit-font-smoothing:antialiased;background:transparent}}
.page{{position:relative;overflow:hidden;background:radial-gradient(120% 100% at 0% 0%, #f08a6f 0%, {CORAL} 50%, {INK} 100%)}}
.page:after{{content:'';position:absolute;left:-10%;right:-10%;bottom:-62%;height:80%;border-radius:50%;background:#faf7f2;opacity:.12}}
.word{{display:flex;align-items:center;font-weight:900;letter-spacing:.01em;text-transform:uppercase}}
.chip{{display:inline-flex;align-items:center;gap:.4em;border:0;background:#fff;color:{CHAR};border-radius:999px;font-weight:650;padding:.35em .9em;white-space:nowrap}}
.check{{display:inline-grid;place-items:center;width:1.1em;height:1.1em;border-radius:50%;background:{CORAL};color:#fff;font-size:.8em;font-weight:900}}
.muted{{color:rgba(255,255,255,.85)}}
.road{{position:absolute;left:0;right:0;height:6px;background:repeating-linear-gradient(90deg,#fff 0 60px,transparent 60px 110px);opacity:.45}}"""
def page(w,h,body,bg=True): return f'<html><head><style>{CSS}</style></head><body><div class="{"page" if bg else ""}" style="width:{w}px;height:{h}px;position:relative">{body}</div></body></html>'
def word(size, color=CREAM, mark='#ffffff'):
    return f'<div class="word" style="font-size:{size}px;gap:{size*0.35}px;color:{color}">{tag(size*1.5)}Chifche Cars.</div>'
CHIPS=['Reviewed listings','Verified sellers','Cars for rent']
def chips(size): return '<div style="display:flex;flex-wrap:wrap;gap:%dpx">'%(size*0.6)+''.join(f'<span class="chip" style="font-size:{size}px"><span class="check">✓</span>{c}</span>' for c in CHIPS)+'</div>'
HANDLE='t.me/chifchecars'
G={}
G['bot-profile-photo-640']=(640,640,f'<div style="position:absolute;inset:0;display:grid;place-items:center">{tag(440)}</div>')
G['channel-photo-640']=(640,640,f'<div style="position:absolute;inset:0;display:grid;place-items:center;align-content:center;gap:24px">{tag(340)}<div class="word" style="font-size:58px;justify-content:center">Chifche Cars.</div><div style="font-size:26px;font-weight:700;letter-spacing:.12em;opacity:.9">BUY · SELL · RENT</div></div>')
G['bot-description-picture-640x360']=(640,360,f'''<div style="position:absolute;left:40px;top:36px;right:40px">{word(24)}
<div style="font-size:40px;font-weight:800;line-height:1.08;letter-spacing:-.02em;margin-top:30px;max-width:430px">Buy, sell or rent a car, safely.</div>
<div class="muted" style="font-size:18px;margin-top:14px;max-width:400px">Reviewed listings, verified sellers and instant price checks, right inside Telegram.</div></div>
<div class="road" style="bottom:22px"></div>''')
def hero(w,h,title_size,pad):
    return f'''<div style="position:absolute;left:{pad}px;top:{pad}px;right:{pad}px">{word(title_size*0.4)}
<div style="font-size:{title_size}px;font-weight:800;line-height:1.02;letter-spacing:-.03em;margin-top:{pad*0.8}px;max-width:{w*0.75}px">Buy, sell or rent. <span style="color:{CHAR}">One tap away.</span></div>
<div class="muted" style="font-size:{title_size*0.3}px;margin-top:{title_size*0.35}px;max-width:{w*0.62}px;line-height:1.35">Used cars for sale and cars for rent across Ethiopia, right inside Telegram.</div>
<div style="margin-top:{title_size*0.5}px">{chips(title_size*0.22)}</div></div>'''
G['telegram-launch-post-1280x720']=(1280,720,hero(1280,720,92,64)+f'<div style="position:absolute;right:40px;bottom:40px;opacity:.9">{tag(380)}</div><div class="road" style="bottom:26px"></div><div style="position:absolute;left:64px;bottom:56px;font-size:26px;font-weight:700;color:#fff">{HANDLE}</div>')
G['instagram-post-1080']=(1080,1080,hero(1080,1080,100,80)+f'<div style="position:absolute;right:70px;bottom:90px">{tag(420)}</div><div class="road" style="bottom:60px"></div><div style="position:absolute;left:80px;bottom:110px;font-size:30px;font-weight:700;color:#fff">Join on Telegram:<br>{HANDLE}</div>')
G['instagram-story-1080x1920']=(1080,1920,f'''<div style="position:absolute;left:90px;right:90px;top:150px">{word(46)}
<div style="font-size:112px;font-weight:800;line-height:1.02;letter-spacing:-.03em;margin-top:110px">Buy, sell<br>or rent.<br><span style="color:{CHAR}">One tap away.</span></div>
<div class="muted" style="font-size:40px;margin-top:44px;line-height:1.35">The safe way to buy, sell and rent cars in Ethiopia.</div>
<div style="display:grid;gap:34px;margin-top:90px">{''.join(f'<div style="display:flex;gap:28px;align-items:center;font-size:40px;font-weight:650"><span style="width:76px;height:76px;border-radius:50%;background:#fff;color:{CORAL};display:grid;place-items:center;font-weight:900;flex:none">{i+1}</span>{t}</div>' for i,t in enumerate(['Join the Chifche Cars channel','Sell or rent out your car in two minutes','Get offers and bookings in Telegram']))}</div></div>
<div style="position:absolute;left:0;right:0;bottom:330px;display:flex;justify-content:center">{tag(400)}</div><div class="road" style="bottom:300px"></div>
<div style="position:absolute;left:0;right:0;bottom:190px;text-align:center;font-size:48px;font-weight:800;color:#fff">{HANDLE}</div>''')
RULES=['Check the libre and plate match the car and the seller’s ID.','Test drive with the seller present.','Have your own mechanic check it before you pay.','Never pay a deposit to strangers.','Renting? Check the licence, bolo and insurance.']
G['telegram-safety-rules-1080']=(1080,1080,f'''<div style="position:absolute;left:90px;right:90px;top:84px">{word(38)}
<div style="font-size:96px;font-weight:800;letter-spacing:-.03em;margin-top:64px">Buy safely.</div>
<div style="display:grid;gap:26px;margin-top:48px">{''.join(f'<div style="display:flex;gap:24px;align-items:flex-start;font-size:38px;font-weight:600;line-height:1.25"><span class="check" style="font-size:40px;margin-top:6px;flex:none">✓</span>{t}</div>' for t in RULES)}</div></div>
<div class="road" style="bottom:40px"></div>''')
def banner(w,h,size,safe):
    return f'''<div style="position:absolute;top:0;bottom:0;left:{(w-safe)//2}px;width:{safe}px;display:flex;align-items:center;justify-content:space-between">
<div>{word(size*0.5)}<div style="font-size:{size}px;font-weight:800;letter-spacing:-.03em;line-height:1.05;margin-top:{size*0.35}px;white-space:nowrap">Buy, sell or rent. <span style="color:{CHAR}">One tap away.</span></div>
<div class="muted" style="font-size:{size*0.34}px;margin-top:{size*0.25}px">Buy, sell and rent cars safely · {HANDLE}</div></div>
{tag(h*0.62)}</div><div class="road" style="bottom:{h*0.08}px"></div>'''
G['facebook-cover-1640x624']=(1640,624,banner(1640,624,56,1240))
G['x-header-1500x500']=(1500,500,banner(1500,500,56,1180))
# White mark on a transparent background for watermarking photos (lib/assets and public).
WM=(1011,220,f'<div class="word" style="position:absolute;inset:0;justify-content:center;white-space:nowrap;font-size:88px;gap:28px;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.35)"><span style="filter:drop-shadow(0 2px 6px rgba(0,0,0,.35))">{tag(150,"#fff","rgba(0,0,0,.45)","rgba(0,0,0,.45)")}</span>CHIFCHE CARS.</div>')
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for name,(w,h,body) in G.items():
            pg=await b.new_page(viewport={'width':w,'height':h})
            await pg.set_content(page(w,h,body)); await pg.wait_for_timeout(150)
            await pg.screenshot(path=f'{name}.png',clip={'x':0,'y':0,'width':w,'height':h}); await pg.close()
        w,h,body=WM
        pg=await b.new_page(viewport={'width':w,'height':h})
        await pg.set_content(page(w,h,body,bg=False)); await pg.wait_for_timeout(150)
        await pg.screenshot(path='watermark.png',clip={'x':0,'y':0,'width':w,'height':h},omit_background=True); await pg.close()
        await b.close()
asyncio.run(main())
