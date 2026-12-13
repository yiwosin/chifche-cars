// Post maker: the Mekina360 post templates drawn on a 1080 × 1080 canvas.
// Each template lists its fields (text and photos) and draws itself with the helpers below.
// Text wraps and shrinks to fit, so long entries never run off the image.

export const SIZE = 1080;
const PAD = 80;
const W = SIZE - PAD * 2;
// Mekina360 palette (design-system/mekina360/MASTER.md): slate background, light red accents, white text.
const NAVY = '#1e293b';
const PANEL = '#0f172a';
const BRASS = '#fca5a5';
const CREAM = '#ffffff';
const SIGNAL = '#dc2626';
// The channel link printed in every footer. Change it here if your channel's username is different.
export const CHANNEL_HANDLE = 't.me/mekina360';
const MUTED = '#cbd5e1';
const RED = '#fca5a5';
const HEAD = "Outfit, 'Noto Sans Ethiopic', system-ui, sans-serif";
const BODY = "Rubik, 'Noto Sans Ethiopic', system-ui, sans-serif";
const FOOTER_TOP = SIZE - PAD - 62; // line above the footer
const LIMIT = FOOTER_TOP - 28; // content must end above this

let fontsReady = null;
export function loadFonts() {
  if (!fontsReady) {
    const faces = [['Outfit', 700], ['Outfit', 800], ['Rubik', 400], ['Rubik', 500], ['Rubik', 600]];
    fontsReady = Promise.all(faces.map(([fam, w]) => {
      const f = new FontFace(fam, `url(/fonts/${fam.toLowerCase()}-${w}.woff2)`, { weight: String(w) });
      return f.load().then((ff) => document.fonts.add(ff)).catch(() => null);
    }));
  }
  return fontsReady;
}

// ---------- drawing helpers ----------
function makeHelpers(ctx, v, imgs, k, preview) {
  // Headings (700+) in Outfit, everything else in Rubik.
  const font = (size, weight = 400) => `${weight >= 700 ? weight : Math.min(weight, 600)} ${Math.round(size)}px ${weight >= 700 ? HEAD : BODY}`;
  const words = (t) => String(t || '').split(/\s+/).filter(Boolean);

  // Rich text: words before the first ": " are bold when boldLead is set.
  function layout(text, size, weight, maxW, boldLead) {
    const toks = [];
    let bold = !!boldLead && String(text).includes(': ');
    for (const w of words(text)) { toks.push({ w, bold }); if (bold && w.endsWith(':')) bold = false; }
    const lines = [];
    let line = [], lw = 0;
    for (const t of toks) {
      ctx.font = font(size, t.bold ? 800 : weight);
      const ww = ctx.measureText(t.w).width;
      const sp = line.length ? ctx.measureText(' ').width : 0;
      if (line.length && lw + sp + ww > maxW) { lines.push(line); line = []; lw = 0; }
      line.push({ ...t, ww });
      lw += (line.length > 1 ? ctx.measureText(' ').width : 0) + ww;
    }
    if (line.length) lines.push(line);
    return lines;
  }
  function text(t, x, y, { size = 30, weight = 400, color = CREAM, maxW = W, lh = 1.3, boldLead = false, align = 'left', maxLines = 0 } = {}) {
    const s = size * k;
    let lines = layout(t, s, weight, maxW, boldLead);
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      const last = lines[maxLines - 1];
      last[last.length - 1] = { ...last[last.length - 1], w: `${last[last.length - 1].w}…` };
    }
    ctx.fillStyle = color;
    ctx.textBaseline = 'alphabetic';
    lines.forEach((line, i) => {
      ctx.font = font(s, weight);
      const sp = ctx.measureText(' ').width;
      const total = line.reduce((a, t2) => a + t2.ww, 0) + sp * (line.length - 1);
      let cx = align === 'right' ? x + maxW - total : align === 'center' ? x + (maxW - total) / 2 : x;
      const base = y + s * lh * i + s * 0.94;
      for (const t2 of line) {
        ctx.font = font(s, t2.bold ? 800 : weight);
        ctx.fillText(t2.w, cx, base);
        cx += t2.ww + sp;
      }
    });
    return y + lines.length * s * lh;
  }
  const height = (t, { size = 30, weight = 400, maxW = W, lh = 1.3, boldLead = false } = {}) => layout(t, size * k, weight, maxW, boldLead).length * size * k * lh;

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function panel(x, y, w, h, { fill = PANEL, stroke, r = 24 } = {}) {
    rr(x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
  }
  function photo(key, x, y, w, h, { r = 24, label = 'Photo' } = {}) {
    const img = imgs[key];
    ctx.save();
    rr(x, y, w, h, r);
    ctx.clip();
    if (img) {
      const s = Math.max(w / img.width, h / img.height);
      const dw = img.width * s, dh = img.height * s;
      ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = PANEL;
      ctx.fillRect(x, y, w, h);
      if (preview) {
        ctx.restore(); ctx.save();
        rr(x + 1, y + 1, w - 2, h - 2, r);
        ctx.setLineDash([10, 8]); ctx.strokeStyle = 'rgba(203,213,225,0.35)'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = MUTED; ctx.font = font(22, 600); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, x + w / 2, y + h / 2);
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      }
    }
    ctx.restore();
  }
  function check(x, y) {
    ctx.fillStyle = SIGNAL; ctx.beginPath(); ctx.arc(x + 15, y + 15, 15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = CREAM; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x + 8.5, y + 15.5); ctx.lineTo(x + 12.7, y + 19.7); ctx.lineTo(x + 21.5, y + 10.7); ctx.stroke();
  }
  function cross(x, y) {
    ctx.strokeStyle = RED; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x + 15, y + 15, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + 10, y + 10); ctx.lineTo(x + 20, y + 20); ctx.moveTo(x + 20, y + 10); ctx.lineTo(x + 10, y + 20); ctx.stroke();
  }
  function num(n, x, y) {
    ctx.fillStyle = SIGNAL; ctx.beginPath(); ctx.arc(x + 26, y + 26, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = CREAM; ctx.font = font(26, 800); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(n), x + 26, y + 27); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }
  function logo(x, y) {
    // The Mekina360 mark ("M" inside a full-turn arrow), then the name.
    ctx.save(); ctx.translate(x, y - 4); ctx.scale(0.72, 0.72);
    ctx.fillStyle = PANEL; rr(0, 0, 64, 64, 15); ctx.fill();
    ctx.translate(32, 33.5); ctx.scale(0.88, 0.88); ctx.translate(-32, -32);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = SIGNAL; ctx.lineWidth = 6; ctx.stroke(new Path2D('M48.1 18.5A21 21 0 1 1 33.5 11.05'));
    const head = new Path2D('M38.4 4.9 46.2 11.6 37.6 16.9Z');
    ctx.fillStyle = SIGNAL; ctx.fill(head); ctx.lineWidth = 1.8; ctx.stroke(head);
    ctx.strokeStyle = CREAM; ctx.lineWidth = 5.6; ctx.stroke(new Path2D('M22.5 40.5V24.5L32 34l9.5-9.5v16'));
    ctx.restore();
    ctx.font = font(32, 800); ctx.textBaseline = 'middle';
    ctx.fillStyle = CREAM; ctx.fillText('Mekina', x + 60, y + 19);
    const cw = ctx.measureText('Mekina').width;
    ctx.fillStyle = BRASS; ctx.fillText('360', x + 60 + cw, y + 19); ctx.textBaseline = 'alphabetic';
  }
  function header(tag) {
    logo(PAD, PAD + 4);
    if (tag) {
      ctx.font = font(24, 700);
      const tw = ctx.measureText(tag).width;
      const pw = tw + 44, px = SIZE - PAD - pw;
      panel(px, PAD, pw, 50, { fill: null, stroke: 'rgba(252,165,165,0.55)', r: 10 });
      ctx.fillStyle = BRASS; ctx.textBaseline = 'middle'; ctx.fillText(tag, px + 22, PAD + 26); ctx.textBaseline = 'alphabetic';
    }
    return PAD + 50 + 40;
  }
  function footer(cta) {
    ctx.fillStyle = 'rgba(203,213,225,0.18)'; ctx.fillRect(PAD, FOOTER_TOP, W, 2);
    ctx.font = font(26, 800);
    const hw = ctx.measureText(CHANNEL_HANDLE).width;
    ctx.fillStyle = BRASS; ctx.textBaseline = 'middle'; ctx.fillText(CHANNEL_HANDLE, SIZE - PAD - hw, FOOTER_TOP + 46);
    ctx.font = font(26, 400); ctx.fillStyle = MUTED;
    let c = String(cta || '');
    while (c && ctx.measureText(c).width > W - hw - 30) c = c.slice(0, -2);
    ctx.fillText(c === String(cta || '') ? c : `${c}…`, PAD, FOOTER_TOP + 46);
    ctx.textBaseline = 'alphabetic';
  }
  function h1(t, y, size = 72, opts = {}) { return text(t, PAD, y, { size, weight: 800, lh: 1.04, ...opts }); }
  function row(icon, t, y, { size = 30, x = PAD, w = W, boldLead = true } = {}) {
    const iw = typeof icon === 'number' ? 52 : 30;
    const th = height(t, { size, maxW: w - iw - 20, boldLead });
    const h = Math.max(iw, th);
    if (typeof icon === 'number') num(icon, x, y + (h - 52) / 2);
    else if (icon === 'check') check(x, y + 4);
    else if (icon === 'cross') cross(x, y + 4);
    const tx = x + (typeof icon === 'number' ? 52 : 30) + 20;
    text(t, tx, typeof icon === 'number' ? y + (h - th) / 2 : y, { size, maxW: w - (tx - x), boldLead });
    return y + h;
  }
  return { ctx, v, k, font, text, height, panel, photo, check, cross, num, header, footer, h1, row, rr, PAD, W, SIZE, LIMIT, NAVY, PANEL, BRASS, CREAM, MUTED, RED };
}

// ---------- templates ----------
const T = [];
const add = (t) => T.push(t);
const f = (key, label, def, type = 'text') => ({ key, label, default: def, type });
const P = (key, label) => ({ key, label, type: 'photo' });

add({ id: 'school', name: 'Car school', group: 'Educational', fields: [
  f('title', 'Headline', 'What does a timing belt do?'), f('oneliner', 'In one line', 'In one line: it keeps the engine’s valves and pistons in step, and a snapped one can wreck the engine.', 'textarea'),
  f('f1', 'Point 1 (Bold part: rest)', '[Feature 1]: [why it matters]'), f('f2', 'Point 2', '[Feature 2]: [why it matters]'), f('f3', 'Point 3', '[Feature 3]: [why it matters]'),
  f('cta', 'Footer', 'Buy, sell or rent on Mekina360')],
  draw(H) {
    let y = H.header('Car school');
    y = H.h1(H.v.title, y) + 40;
    y = H.text(H.v.oneliner, H.PAD, y, { size: 32, color: H.MUTED, lh: 1.35 }) + 40;
    const items = [H.v.f1, H.v.f2, H.v.f3].filter(Boolean);
    const ih = items.reduce((a, t) => a + Math.max(30, H.height(t, { size: 30, maxW: H.W - 72 - 50, boldLead: true })), 0) + 22 * items.length;
    const top = y;
    H.panel(H.PAD, top, H.W, 36 * 2 + 28 + ih);
    let cy = top + 36;
    H.text('What to look for', H.PAD + 36, cy, { size: 22, weight: 700, color: H.BRASS }); cy += 28 + 22;
    for (const t of items) cy = H.row('check', t, cy, { x: H.PAD + 36, w: H.W - 72 }) + 22;
    H.footer(H.v.cta);
    return top + 72 + 28 + ih;
  } });

add({ id: 'checklist', name: "Buyer's checklist", group: 'Educational', fields: [
  f('title', 'Headline', 'Buying a used [car]? Check these 5 things first'),
  ...[1, 2, 3, 4, 5].map((n) => f(`c${n}`, `Check ${n} (Bold part: rest)`, '[Check]: [how, in one line]')),
  f('deal', 'Walk away if', '[one deal-breaker]'), f('cta', 'Footer', 'Fair price right now: [range] birr')],
  draw(H) {
    let y = H.header("Buyer's checklist");
    y = H.h1(H.v.title, y, 58) + 36;
    [1, 2, 3, 4, 5].forEach((n) => { if (H.v[`c${n}`]) y = H.row(n, H.v[`c${n}`], y) + 12; });
    y += 24;
    const t = `Walk away if: ${H.v.deal}`;
    const h = Math.max(30, H.height(t, { size: 28, maxW: H.W - 52 - 50, boldLead: true })) + 44;
    H.panel(H.PAD, y, H.W, h, { fill: 'rgba(229,138,125,0.12)', r: 20 });
    H.cross(H.PAD + 26, y + 22 + 2);
    H.text(t, H.PAD + 26 + 30 + 18, y + 22, { size: 28, maxW: H.W - 52 - 48, boldLead: true });
    H.footer(H.v.cta);
    return y + h;
  } });

add({ id: 'myth', name: 'Myth vs fact', group: 'Educational', fields: [
  f('myth', 'Myth', '“If the engine starts easily, it’s in good shape.”', 'textarea'), f('fact', 'Fact', '[The truth in one or two sentences.]', 'textarea'),
  f('takeaway', 'What it means for you', 'What it means for you: [one practical takeaway]'), f('cta', 'Footer', 'Heard a car myth? Send it to us')],
  draw(H) {
    let y = H.header('Myth vs fact');
    const mh = H.height(H.v.myth, { size: 52, weight: 800, maxW: H.W - 80, lh: 1.1 });
    H.panel(H.PAD, y, H.W, 80 + 34 + 18 + mh, { fill: 'rgba(229,138,125,0.10)', stroke: 'rgba(229,138,125,0.35)', r: 28 });
    H.cross(H.PAD + 40, y + 40); H.text('Myth', H.PAD + 84, y + 40 + 2, { size: 26, weight: 800, color: H.RED });
    H.text(H.v.myth, H.PAD + 40, y + 40 + 34 + 18, { size: 52, weight: 800, maxW: H.W - 80, lh: 1.1 });
    y += 80 + 34 + 18 + mh + 40;
    const fh = H.height(H.v.fact, { size: 36, maxW: H.W - 80 });
    const th = H.height(H.v.takeaway, { size: 26, maxW: H.W - 80, lh: 1.35 });
    H.panel(H.PAD, y, H.W, 80 + 34 + 18 + fh + 18 + th, { fill: H.PANEL, stroke: 'rgba(252,165,165,0.45)', r: 16 });
    H.check(H.PAD + 40, y + 40); H.text('Fact', H.PAD + 84, y + 40 + 2, { size: 26, weight: 800, color: H.BRASS });
    let cy = H.text(H.v.fact, H.PAD + 40, y + 40 + 34 + 18, { size: 36, maxW: H.W - 80 }) + 18;
    cy = H.text(H.v.takeaway, H.PAD + 40, cy, { size: 26, color: H.MUTED, maxW: H.W - 80, lh: 1.35 });
    H.footer(H.v.cta);
    return cy + 40;
  } });

add({ id: 'term', name: 'Term of the week', group: 'Educational', fields: [
  f('kind', 'Word type', 'noun'), f('term', 'Term', 'Torque'), f('meaning', 'Meaning', '[What it means, in one plain sentence.]', 'textarea'),
  f('example', 'Example', '[Where you notice it]'), f('tip', 'Tip', '[How to fix or use it]'), f('cta', 'Footer', '#TermOfTheWeek')],
  draw(H) {
    let y = H.header('Term of the week') + 40;
    y = H.text(H.v.kind, H.PAD, y, { size: 26, weight: 700, color: H.BRASS }) + 10;
    y = H.text(H.v.term, H.PAD, y, { size: 150, weight: 800, lh: 0.95 }) + 40;
    y = H.text(H.v.meaning, H.PAD, y, { size: 40 }) + 40;
    const cw = (H.W - 24) / 2;
    const ch = 60 + 32 + Math.max(H.height(H.v.example, { size: 28, maxW: cw - 60, lh: 1.35 }), H.height(H.v.tip, { size: 28, maxW: cw - 60, lh: 1.35 }));
    [['Example', H.v.example], ['Tip', H.v.tip]].forEach(([l, t], i) => {
      const x = H.PAD + i * (cw + 24);
      H.panel(x, y, cw, ch);
      H.text(l, x + 30, y + 30, { size: 22, weight: 700, color: H.BRASS });
      H.text(t, x + 30, y + 30 + 32, { size: 28, maxW: cw - 60, lh: 1.35 });
    });
    H.footer(H.v.cta);
    return y + ch;
  } });

add({ id: 'legend', name: 'Classic of the week', group: 'Stories', fields: [
  P('photo', 'Car photo'), f('name', 'Car', '[Toyota Corolla E90]'), f('known', 'Known for', '[Known for, e.g. the taxi that never dies]'),
  f('born', 'Made', 'Made: [years], [country]'), f('instrument', 'Engine', 'Engine: [engine]'),
  f('story', 'Story', '[Two sentences: why it mattered and why Ethiopian drivers loved it.]', 'textarea'),
  f('start', 'Buying one', 'Buying one: [what to check]'), f('cta', 'Footer', 'Which car should be next? Reply with a name')],
  draw(H) {
    let y = H.header('Classic of the week');
    H.photo('photo', H.PAD, y, 340, 400, { label: 'Car photo' });
    const rx = H.PAD + 380, rw = H.W - 380;
    let ry = y + 40;
    ry = H.text(H.v.name, rx, ry, { size: 70, weight: 800, lh: 1, maxW: rw }) + 22;
    ry = H.text(H.v.known, rx, ry, { size: 30, weight: 700, color: H.BRASS, maxW: rw }) + 22;
    ry = H.text(H.v.born, rx, ry, { size: 26, color: H.MUTED, maxW: rw }) + 10;
    H.text(H.v.instrument, rx, ry, { size: 26, color: H.MUTED, maxW: rw });
    y += 400 + 40;
    y = H.text(H.v.story, H.PAD, y, { size: 30, lh: 1.4 }) + 40;
    y = H.text(H.v.start, H.PAD, y, { size: 28, boldLead: true });
    H.footer(H.v.cta);
    return y;
  } });

add({ id: 'spotlight', name: 'Spotlight', group: 'Stories', fields: [
  P('photo', 'Full photo'), f('role', 'Role', '[Mechanic, Kality]'), f('name', 'Headline', 'Meet [Name]'),
  f('quote', 'Quote', '“[One quote about their work.]”', 'textarea'),
  f('chip1', 'Detail 1', '[Years in the trade]'), f('chip2', 'Detail 2', '[Speciality]'), f('chip3', 'Detail 3', '[Garage]'),
  f('cta', 'Footer', 'Know someone we should feature? Tell us')],
  draw(H) {
    const { ctx } = H;
    H.photo('photo', 0, 0, H.SIZE, H.SIZE, { r: 0, label: 'Full photo' });
    const g = ctx.createLinearGradient(0, 0, 0, H.SIZE);
    g.addColorStop(0, 'rgba(58,58,58,0.8)'); g.addColorStop(0.2, 'rgba(58,58,58,0.15)'); g.addColorStop(0.38, 'rgba(58,58,58,0.15)'); g.addColorStop(0.72, 'rgba(58,58,58,0.97)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, H.SIZE, H.SIZE);
    H.header('Spotlight');
    // build upwards from the footer
    const chips = [H.v.chip1, H.v.chip2, H.v.chip3].filter(Boolean);
    const qh = H.height(H.v.quote, { size: 34, lh: 1.35 });
    const nh = H.height(H.v.name, { size: 92, weight: 800, lh: 0.98 });
    const rh = H.height(H.v.role, { size: 30, weight: 700 });
    let y = H.LIMIT - (chips.length ? 46 + 18 : 0) - qh - 18 - nh - 18 - rh;
    const top = y;
    y = H.text(H.v.role, H.PAD, y, { size: 30, weight: 700, color: H.BRASS }) + 18;
    y = H.text(H.v.name, H.PAD, y, { size: 92, weight: 800, lh: 0.98 }) + 18;
    y = H.text(H.v.quote, H.PAD, y, { size: 34, lh: 1.35 }) + 18;
    let x = H.PAD;
    ctx.font = H.font(24 * H.k, 400);
    for (const c of chips) {
      const w = ctx.measureText(c).width + 40;
      if (x + w > H.PAD + H.W) break;
      H.panel(x, y, w, 46, { fill: 'rgba(244,236,220,0.14)', r: 23 });
      ctx.fillStyle = H.CREAM; ctx.textBaseline = 'middle'; ctx.fillText(c, x + 20, y + 24); ctx.textBaseline = 'alphabetic';
      x += w + 14;
    }
    H.footer(H.v.cta);
    return top < 140 ? H.LIMIT + 200 : H.LIMIT; // shrink if the text would reach the logo
  } });

add({ id: 'carstory', name: 'Story of a car', group: 'Stories', fields: [
  P('photo', 'Car photo'), f('kicker', 'Small line', 'The story of the'), f('name', 'Car', 'Land Cruiser'),
  f('line', 'What it is', '[One line: what kind of car it is.]', 'textarea'),
  f('from', 'Made in', '[Country]'), f('played', 'Built for', '[What it does best]'), f('heard', 'Seen on', '[Where you see it in Ethiopia]'),
  f('fact', 'Fun fact', 'Fun fact: [one surprising detail]'), f('cta', 'Footer', 'Find one in SUVs on Mekina360')],
  draw(H) {
    let y = H.header('Car stories');
    const lw = H.W - 330 - 40;
    H.photo('photo', H.PAD + lw + 40, y, 330, 360, { label: 'Car photo' });
    const lh = 38 + 16 + H.height(H.v.name, { size: 120, weight: 800, lh: 0.95, maxW: lw }) + 16 + H.height(H.v.line, { size: 30, maxW: lw, lh: 1.35 });
    let ly = y + Math.max(0, (360 - lh) / 2);
    ly = H.text(H.v.kicker, H.PAD, ly, { size: 28, weight: 700, color: H.BRASS, maxW: lw }) + 16;
    ly = H.text(H.v.name, H.PAD, ly, { size: 120, weight: 800, lh: 0.95, maxW: lw }) + 16;
    H.text(H.v.line, H.PAD, ly, { size: 30, color: H.MUTED, maxW: lw, lh: 1.35 });
    y += 360 + 40;
    const cw = (H.W - 40) / 3;
    const cells = [['Made in', H.v.from], ['Built for', H.v.played], ['Seen on', H.v.heard]];
    const ch = 52 + 32 + Math.max(...cells.map(([, t]) => H.height(t, { size: 26, maxW: cw - 52 })));
    cells.forEach(([l, t], i) => {
      const x = H.PAD + i * (cw + 20);
      H.panel(x, y, cw, ch, { r: 22 });
      H.text(l, x + 26, y + 26, { size: 22, weight: 700, color: H.BRASS });
      H.text(t, x + 26, y + 26 + 32, { size: 26, maxW: cw - 52 });
    });
    y += ch + 40;
    y = H.text(H.v.fact, H.PAD, y, { size: 28, lh: 1.35, boldLead: true });
    H.footer(H.v.cta);
    return y;
  } });

add({ id: 'howto', name: 'How-to', group: 'How-to and sales', fields: [
  f('title', 'Headline', 'How to check a used car’s engine'), f('meta', 'Time and tools', '10 minutes · engine cold · you need: a torch and a rag'),
  ...[1, 2, 3, 4, 5].map((n) => f(`s${n}`, `Step ${n}`, `[Step ${['one', 'two', 'three', 'four', 'five'][n - 1]}]`)),
  f('dont', 'Don’t', '[the most common mistake]'), f('cta', 'Footer', 'Save this post for later')],
  draw(H) {
    let y = H.header('How to');
    y = H.h1(H.v.title, y, 60) + 12;
    y = H.text(H.v.meta, H.PAD, y, { size: 28, weight: 700, color: H.BRASS }) + 40;
    [1, 2, 3, 4, 5].forEach((n) => { if (H.v[`s${n}`]) y = H.row(n, H.v[`s${n}`], y, { boldLead: false }) + 16; });
    y += 24;
    const t = `Don’t: ${H.v.dont}`;
    const h = Math.max(30, H.height(t, { size: 28, maxW: H.W - 52 - 50, boldLead: true })) + 44;
    H.panel(H.PAD, y, H.W, h, { fill: 'rgba(229,138,125,0.12)', r: 20 });
    H.cross(H.PAD + 26, y + 24);
    H.text(t, H.PAD + 74, y + 22, { size: 28, maxW: H.W - 100, boldLead: true });
    H.footer(H.v.cta);
    return y + h;
  } });

add({ id: 'picks', name: "This week's picks", group: 'How-to and sales', fields: [
  f('title', 'Headline', 'This week’s picks'), f('sub', 'Subtitle', 'Hand-picked from the channel by the Mekina360 team.'),
  ...[1, 2, 3].flatMap((n) => [P(`p${n}`, `Car ${n} photo`), f(`i${n}`, `Car ${n}`, `[Year Make Model]`), f(`pr${n}`, `Car ${n} price`, '[Price] birr'), f(`a${n}`, `Car ${n} details`, '[km · gearbox · area]')]),
  f('cta', 'Footer', 'Tap any listing to make an offer')],
  draw(H) {
    let y = H.header('Weekly picks');
    y = H.h1(H.v.title, y) + 40;
    y = H.text(H.v.sub, H.PAD, y, { size: 30, color: H.MUTED }) + 40;
    const cw = (H.W - 56) / 3;
    let maxY = y;
    [1, 2, 3].forEach((n, i) => {
      const x = H.PAD + i * (cw + 28);
      H.photo(`p${n}`, x, y, cw, cw, { label: 'Photo' });
      let cy = y + cw + 14;
      cy = H.text(H.v[`i${n}`], x, cy, { size: 26, weight: 700, maxW: cw, lh: 1.25, maxLines: 2 }) + 14;
      cy = H.text(H.v[`pr${n}`], x, cy, { size: 28, weight: 800, color: H.BRASS, maxW: cw }) + 14;
      cy = H.text(H.v[`a${n}`], x, cy, { size: 22, color: H.MUTED, maxW: cw });
      maxY = Math.max(maxY, cy);
    });
    H.footer(H.v.cta);
    return maxY;
  } });

add({ id: 'beforeafter', name: 'Before and after', group: 'How-to and sales', fields: [
  f('title', 'Headline', '[Car], brought back to life'), P('before', 'Before photo'), f('btext', 'Before', 'Before: [problem]'),
  P('after', 'After photo'), f('atext', 'After', 'After: [result]'), f('cta', 'Footer', 'Now listed on Mekina360')],
  draw(H) {
    let y = H.header('Before and after');
    y = H.h1(H.v.title, y) + 40;
    const cw = (H.W - 24) / 2, ph = cw * 5 / 6;
    H.photo('before', H.PAD, y, cw, ph, { label: 'Before photo' });
    H.photo('after', H.PAD + cw + 24, y, cw, ph, { label: 'After photo' });
    const a = H.text(H.v.btext, H.PAD, y + ph + 12, { size: 26, weight: 800, color: H.RED, maxW: cw });
    const b = H.text(H.v.atext, H.PAD + cw + 24, y + ph + 12, { size: 26, weight: 800, color: H.BRASS, maxW: cw });
    H.footer(H.v.cta);
    return Math.max(a, b);
  } });

add({ id: 'thisorthat', name: 'This or that', group: 'Engagement', fields: [
  f('title', 'Question', 'Your first car: which one?'),
  P('pa', 'Photo A'), f('a', 'Option A', '[Option A]'), f('aw', 'Why A', '[Why people pick it]'),
  P('pb', 'Photo B'), f('b', 'Option B', '[Option B]'), f('bw', 'Why B', '[Why people pick it]'), f('cta', 'Footer', 'Vote in the poll below')],
  draw(H) {
    const { ctx } = H;
    let y = H.header('This or that');
    y = H.h1(H.v.title, y) + 40;
    const cw = (H.W - 24) / 2, iw = cw - 60, ph = iw * 9 / 16;
    const hs = [[H.v.a, H.v.aw], [H.v.b, H.v.bw]].map(([t, w]) => H.height(t, { size: 40, weight: 800, maxW: iw }) + 16 + H.height(w, { size: 24, maxW: iw, lh: 1.35 }));
    const ch = 30 + ph + 16 + Math.max(...hs) + 30;
    [['pa', H.v.a, H.v.aw], ['pb', H.v.b, H.v.bw]].forEach(([key, t, w], i) => {
      const x = H.PAD + i * (cw + 24);
      H.panel(x, y, cw, ch, { r: 28 });
      H.photo(key, x + 30, y + 30, iw, ph, { label: i ? 'Photo B' : 'Photo A' });
      const ty = H.text(t, x + 30, y + 30 + ph + 16, { size: 40, weight: 800, maxW: iw }) + 16;
      H.text(w, x + 30, ty, { size: 24, color: H.MUTED, maxW: iw, lh: 1.35 });
    });
    ctx.fillStyle = H.BRASS; ctx.beginPath(); ctx.arc(H.SIZE / 2, y + 30 + ph / 2, 43, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = H.NAVY; ctx.font = H.font(32, 800); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('or', H.SIZE / 2, y + 30 + ph / 2 + 1); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    H.footer(H.v.cta);
    return y + ch;
  } });

add({ id: 'guess', name: 'Guess the car', group: 'Engagement', fields: [
  P('photo', 'Close-up photo'), f('title', 'Headline', 'What is it?'), f('hint', 'Hint', 'Hint: [small clue]'),
  f('badge', 'Badge', 'Answer tomorrow'), f('cta', 'Footer', 'First correct guess gets a shout-out')],
  draw(H) {
    const { ctx } = H;
    const y = H.header('Guess the car');
    ctx.font = H.font(26, 800);
    const bw = ctx.measureText(H.v.badge).width + 52;
    const tw = H.W - bw - 30;
    const th = H.height(H.v.title, { size: 80, weight: 800, lh: 1, maxW: tw }) + 10 + H.height(H.v.hint, { size: 30, maxW: tw });
    const bottom = H.LIMIT;
    const ph = bottom - th - 40 - y;
    H.photo('photo', H.PAD, y, H.W, Math.max(200, ph), { label: 'Close-up photo of the car' });
    let ty = bottom - th;
    ty = H.text(H.v.title, H.PAD, ty, { size: 80, weight: 800, lh: 1, maxW: tw }) + 10;
    H.text(H.v.hint, H.PAD, ty, { size: 30, color: H.MUTED, maxW: tw });
    H.panel(H.PAD + H.W - bw, bottom - 62, bw, 62, { fill: H.BRASS, r: 31 });
    ctx.fillStyle = H.NAVY; ctx.font = H.font(26, 800); ctx.textBaseline = 'middle'; ctx.fillText(H.v.badge, H.PAD + H.W - bw + 26, bottom - 30); ctx.textBaseline = 'alphabetic';
    H.footer(H.v.cta);
    return ph < 200 ? H.LIMIT + 100 : bottom;
  } });

add({ id: 'ask', name: 'Ask the mechanic', group: 'Engagement', fields: [
  f('question', 'Question', '“[The question, in the asker’s words]”', 'textarea'), P('photo', 'Your photo'),
  f('answer', 'Answer', '[Two or three sentences with a clear, practical answer.]', 'textarea'), f('cta', 'Footer', 'Got a question? Reply to this post')],
  draw(H) {
    const { ctx } = H;
    let y = H.header('Ask the mechanic') + 20;
    y = H.text('You asked', H.PAD, y, { size: 26, weight: 700, color: H.BRASS }) + 16;
    y = H.text(H.v.question, H.PAD, y, { size: 58, weight: 800, lh: 1.12 }) + 40;
    const aw = H.W - 72 - 120 - 26;
    const ah = 32 + 12 + H.height(H.v.answer, { size: 30, maxW: aw, lh: 1.4 });
    const ph = 72 + Math.max(120, ah);
    H.panel(H.PAD, y, H.W, ph, { r: 28 });
    ctx.save(); ctx.beginPath(); ctx.arc(H.PAD + 36 + 60, y + 36 + 60, 60, 0, Math.PI * 2); ctx.clip();
    H.photo('photo', H.PAD + 36, y + 36, 120, 120, { r: 60, label: 'Photo' }); ctx.restore();
    const ax = H.PAD + 36 + 120 + 26;
    const ty = H.text('The answer', ax, y + 36, { size: 24, weight: 700, color: H.BRASS }) + 12;
    H.text(H.v.answer, ax, ty, { size: 30, maxW: aw, lh: 1.4 });
    H.footer(H.v.cta);
    return y + ph;
  } });

export const TEMPLATES = T;
export const defaultsFor = (t, saved = {}) => Object.fromEntries(t.fields.filter((x) => x.type !== 'photo').map((x) => [x.key, saved[x.key] ?? x.default]));

// Draws a template; shrinks text step by step until everything fits above the footer.
export function render(canvas, t, values, images, { preview = true } = {}) {
  canvas.width = SIZE; canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  for (let k = 1; k >= 0.6; k -= 0.05) {
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = NAVY; ctx.fillRect(0, 0, SIZE, SIZE);
    const H = makeHelpers(ctx, values, images, k, preview);
    const end = t.draw(H);
    if (end <= LIMIT + 1) return { fits: true, scale: k };
  }
  return { fits: false, scale: 0.6 };
}
