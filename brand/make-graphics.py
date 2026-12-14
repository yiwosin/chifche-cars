# Renders the Mekina360 brand graphics (bot photo, channel photo, launch posts, banners) and the
# white photo watermark. Run from this folder: python3 make-graphics.py  (needs: pip install playwright; playwright install chromium)
import asyncio
from playwright.async_api import async_playwright
# Mekina360 palette (design-system/mekina360/MASTER.md): navy #0E1525, deep blue #0B1A3D, blue #3B82F6 (#2563EB for buttons), light blue #7FB0FF
import pathlib
import base64
_FD=pathlib.Path(__file__).resolve().parent.parent/'public'/'fonts'
def _font(name): return 'data:font/woff2;base64,'+base64.b64encode((_FD/name).read_bytes()).decode()
SLATE='#0e1525'; DEEP='#0b1a3d'; RED='#3b82f6'; LRED='#7fb0ff'; WHITE='#ffffff'; CHAR=LRED; CORAL=RED; CREAM=WHITE
def tag(w, color='#ffffff', ink=RED, hole=None, tile=False):
    # The Mekina360 mark: an "M" inside a full-turn (360°) arrow. 64 x 64 grid.
    bg = f'<rect width="64" height="64" rx="15" fill="{SLATE}"/>' if tile else ''
    return f'''<svg width="{w}" height="{w}" viewBox="0 0 64 64">{bg}<g transform="translate(32 33.5) scale(0.88) translate(-32 -32)"><path d="M48.1 18.5A21 21 0 1 1 33.5 11.05" fill="none" stroke="{ink}" stroke-width="6" stroke-linecap="round"/>
<path d="M38.4 4.9 46.2 11.6 37.6 16.9Z" fill="{ink}" stroke="{ink}" stroke-width="1.8" stroke-linejoin="round"/><path d="M22.5 40.5V24.5L32 34l9.5-9.5v16" fill="none" stroke="{color}" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"/></g></svg>'''
CSS=f"""@font-face{{font-family:'Plus Jakarta Sans';font-weight:800;src:url({_font('jakarta-800.woff2')})}} @font-face{{font-family:'Plus Jakarta Sans';font-weight:700;src:url({_font('jakarta-700.woff2')})}}
@font-face{{font-family:'Plus Jakarta Sans';font-weight:400;src:url({_font('jakarta-400.woff2')})}} @font-face{{font-family:'Plus Jakarta Sans';font-weight:500;src:url({_font('jakarta-500.woff2')})}} @font-face{{font-family:'Plus Jakarta Sans';font-weight:600;src:url({_font('jakarta-600.woff2')})}}
*{{margin:0;box-sizing:border-box}} body{{font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:{WHITE};-webkit-font-smoothing:antialiased;background:transparent}}
.page{{position:relative;overflow:hidden;background:{SLATE}}}
.word,[style*="font-weight:800"],[style*="font-weight:700"]{{font-family:'Plus Jakarta Sans',sans-serif}}
.word{{display:flex;align-items:center;font-weight:800;letter-spacing:-.01em}}
.word b{{color:{RED};font-weight:800}}
.chip{{display:inline-flex;align-items:center;gap:.45em;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);color:#fff;border-radius:.45em;font-weight:500;padding:.4em .85em;white-space:nowrap}}
.check{{display:inline-grid;place-items:center;width:1.15em;height:1.15em;border-radius:.3em;background:{RED};color:#fff;font-size:.8em;font-weight:800}}
.muted,.chip{{font-family:'Plus Jakarta Sans',sans-serif}} .muted{{color:#c6d3ea}}
.road{{position:absolute;left:0;right:0;height:6px;background:repeating-linear-gradient(90deg,{RED} 0 60px,transparent 60px 110px);opacity:.9}}"""
def page(w,h,body,bg=True): return f'<html><head><style>{CSS}</style></head><body><div class="{"page" if bg else ""}" style="width:{w}px;height:{h}px;position:relative">{body}</div></body></html>'
def word(size, color=WHITE, mark='#ffffff'):
    return f'<div class="word" style="font-size:{size}px;gap:{size*0.4}px;color:{color}">{tag(size*1.45, tile=True)}<span>Mekina<b>360</b></span></div>'
CHIPS=['Reviewed listings','Verified sellers','Cars for rent']
def chips(size): return '<div style="display:flex;flex-wrap:wrap;gap:%dpx">'%(size*0.6)+''.join(f'<span class="chip" style="font-size:{size}px"><span class="check">✓</span>{c}</span>' for c in CHIPS)+'</div>'
HANDLE='t.me/mekina360'
G={}
G['bot-profile-photo-640']=(640,640,f'<div style="position:absolute;inset:0;display:grid;place-items:center">{tag(460)}</div>')
G['channel-photo-640']=(640,640,f'<div style="position:absolute;inset:0;display:grid;place-items:center;align-content:center;gap:22px">{tag(320)}<div class="word" style="font-size:60px;justify-content:center"><span>Mekina<b>360</b></span></div><div style="font-size:24px;font-weight:600;letter-spacing:.16em;color:#c6d3ea">BUY · SELL · RENT</div></div>')
G['bot-description-picture-640x360']=(640,360,f'''<div style="position:absolute;left:40px;top:36px;right:40px">{word(24)}
<div style="font-size:40px;font-weight:800;line-height:1.08;letter-spacing:-.02em;margin-top:30px;max-width:430px">Buy, sell or rent a car, safely.</div>
<div class="muted" style="font-size:18px;margin-top:14px;max-width:400px">Reviewed listings, verified sellers and instant price checks, right inside Telegram.</div></div>
<div class="road" style="bottom:22px"></div>''')
def hero(w,h,title_size,pad):
    return f'''<div style="position:absolute;left:{pad}px;top:{pad}px;right:{pad}px">{word(title_size*0.4)}
<div style="font-size:{title_size}px;font-weight:800;line-height:1.02;letter-spacing:-.03em;margin-top:{pad*0.8}px;max-width:{w*0.75}px">Buy, sell or rent.<br><span style="color:{CHAR}">One tap away.</span></div>
<div class="muted" style="font-size:{title_size*0.3}px;margin-top:{title_size*0.35}px;max-width:{w*0.62}px;line-height:1.35">Used cars for sale and cars for rent across Ethiopia, right inside Telegram.</div>
<div style="margin-top:{title_size*0.5}px">{chips(title_size*0.22)}</div></div>'''
G['telegram-launch-post-1280x720']=(1280,720,hero(1280,720,92,64)+f'<div style="position:absolute;right:40px;bottom:40px;opacity:.9">{tag(380)}</div><div class="road" style="bottom:26px"></div><div style="position:absolute;left:64px;bottom:56px;font-size:26px;font-weight:700;color:#fff">{HANDLE}</div>')
G['instagram-post-1080']=(1080,1080,hero(1080,1080,100,80)+f'<div style="position:absolute;right:70px;bottom:90px">{tag(420)}</div><div class="road" style="bottom:60px"></div><div style="position:absolute;left:80px;bottom:110px;font-size:30px;font-weight:700;color:#fff">Join on Telegram:<br>{HANDLE}</div>')
G['instagram-story-1080x1920']=(1080,1920,f'''<div style="position:absolute;left:90px;right:90px;top:150px">{word(46)}
<div style="font-size:112px;font-weight:800;line-height:1.02;letter-spacing:-.03em;margin-top:110px">Buy, sell<br>or rent.<br><span style="color:{CHAR}">One tap away.</span></div>
<div class="muted" style="font-size:40px;margin-top:44px;line-height:1.35">The safe way to buy, sell and rent cars in Ethiopia.</div>
<div style="display:grid;gap:34px;margin-top:90px">{''.join(f'<div style="display:flex;gap:28px;align-items:center;font-size:40px;font-weight:650"><span style="width:76px;height:76px;border-radius:14px;background:{RED};color:#fff;display:grid;place-items:center;font-weight:900;flex:none">{i+1}</span>{t}</div>' for i,t in enumerate(['Join the Mekina360 channel','Sell or rent out your car in two minutes','Get offers and bookings in Telegram']))}</div></div>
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
WM=(1011,220,f'<div class="word" style="position:absolute;inset:0;justify-content:center;white-space:nowrap;font-size:92px;gap:28px;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.4)"><span style="filter:drop-shadow(0 2px 6px rgba(0,0,0,.4))">{tag(150,"#fff","#fff")}</span>MEKINA360</div>')
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for name,(w,h,body) in G.items():
            pg=await b.new_page(viewport={'width':w,'height':h})
            await pg.set_content(page(w,h,body)); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(200)
            await pg.screenshot(path=f'{name}.png',clip={'x':0,'y':0,'width':w,'height':h}); await pg.close()
        w,h,body=WM
        pg=await b.new_page(viewport={'width':w,'height':h})
        await pg.set_content(page(w,h,body,bg=False)); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(200)
        await pg.screenshot(path='watermark.png',clip={'x':0,'y':0,'width':w,'height':h},omit_background=True); await pg.close()
        await b.close()
asyncio.run(main())
