/* Sukhameva POS — bills (thermal / A4), barcode labels, lists, WhatsApp text, UPI QR. */
'use strict';

function qrSvg(text, cell) {
  try { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag(cell || 4, 2); } catch (e) { return ''; }
}
function upiLink(amount, note) {
  let s = 'upi://pay?pa=' + encodeURIComponent(CFG.upi) + '&pn=' + encodeURIComponent(CFG.shop || 'Shop') + '&cu=INR';
  if (amount) s += '&am=' + r2(amount).toFixed(2);
  if (note) s += '&tn=' + encodeURIComponent(note);
  return s;
}
const MODE_ICON = { cash: 'banknote', upi: 'smartphone', card: 'credit-card', credit: 'book-open', split: 'layers' };
const modeName = m => t(m === 'credit' ? 'udhaar' : m === 'split' ? 'split' : m);

/* put HTML in the print area and print (desktop app can print without the dialog, on the printer chosen in Settings).
 * kind 'label' = barcode labels: own printer and paper size (o.mm = [width, height]) */
function printHtml(html, cls, pageCss, kind, o) {
  if (NATIVE.mobile) return false;
  const el = $('#print');
  el.innerHTML = (pageCss ? `<style>@media print{@page{${pageCss}}}</style>` : '') + html;
  el.className = cls || '';
  setTimeout(() => {
    if (NATIVE.desktop) {
      const label = kind === 'label', dev = (CFG.printer || {})[label ? 'label' : 'bill'] || '';
      const job = { silent: !!CFG.silentPrint && (!label || !!dev) }; // labels go silently only to a chosen label printer
      if (dev) job.deviceName = dev;
      if (label && o && o.mm) job.pageSize = { width: Math.round(o.mm[0] * 1000), height: Math.round(o.mm[1] * 1000) };
      window.posDesktop.print(job).catch(e => toast(String(e.message || e), 'err'));
    } else window.print();
  }, 80);
  return true;
}

/* ---------- bill ---------- */
function billHtml(s) {
  const L = CFG.billLang === 'ui' ? LANG : (CFG.billLang || 'en');
  const tl = k => (I18N[L] && I18N[L][k]) || I18N.en[k] || k;
  const fq = (q, u) => { const a = Math.abs(q); return (q < 0 ? '-' : '') + (u === 'kg' ? (a < 1 ? Math.round(a * 1000) + 'g' : (+a.toFixed(3)) + 'kg') : (+a.toFixed(3)) + ''); };
  const ret = isReturn(s);
  const bal = s.bal != null ? num(s.bal) : 0; // udhaar right after this bill (old bills: not shown)
  const k = isReturn(s) ? -1 : 1;              // a return shows its numbers as positive amounts
  const gst = {};
  for (const it of s.items) if (it.g && it.tx) gst[it.g] = r2((gst[it.g] || 0) + it.tx);
  const saved = s.items.reduce((a, it) => a + (num(it.mrp) > num(it.r) ? (num(it.mrp) - num(it.r)) * num(it.q) : 0), 0) + num(s.disc);
  const pays = salePays(s);
  const payLines = ['cash', 'upi', 'card'].filter(m => pays[m]).map(m => `<div class="tot"><span>${tl(m)}</span><span>${r2(pays[m] * k).toFixed(2)}</span></div>`).join('');
  const orig = ret && DB.get('sales', s.ret);
  return `<div class="rcpt">
    <div class="c shop">${esc(CFG.shop)}</div>
    ${CFG.addr ? `<div class="c">${esc(CFG.addr)}</div>` : ''}
    ${CFG.phone ? `<div class="c">${tl('phone')}: ${esc(CFG.phone)}</div>` : ''}
    ${CFG.gstin ? `<div class="c">GSTIN: ${esc(CFG.gstin)}</div>` : ''}
    ${ret ? `<div class="c" style="font-weight:700;margin-top:4px">${tl('return_bill')}</div>` : (s.tax ? `<div class="c" style="font-weight:700;margin-top:4px">${tl('tax_invoice')}</div>` : '')}
    <hr><div class="tot"><span>${tl('bill_no')}: <b>${esc(s.no)}</b></span><span>${fmtDate(s.date)} ${fmtTime(s.date)}</span></div>
    ${orig ? `<div>${tl('against_bill')}: ${esc(orig.no)}</div>` : ''}
    ${s.custName ? `<div>${tl('customer')}: ${esc(s.custName)}</div>` : ''}
    ${s.custGst ? `<div>GSTIN: ${esc(s.custGst)}</div>` : ''}
    ${s.deleted ? `<div class="c" style="font-size:16px;font-weight:700">*** ${tl('cancelled')} ***</div>` : ''}
    <hr><table><tr><th>${tl('item')}</th><th class="n">${tl('qty')}</th><th class="n">${tl('rate')}</th><th class="n">${tl('amount')}</th></tr>
    ${s.items.map(it => `<tr><td>${esc(iname(it, L))}${it.cond === 'waste' ? `<br><small>${tl('cond_damaged')}</small>` : ''}${num(it.mrp) > num(it.r) ? `<br><small>MRP ${r2(it.mrp)}</small>` : ''}${s.tax && it.hsn ? `<br><small>HSN ${esc(it.hsn)}</small>` : ''}</td>
      <td class="n">${fq(it.q * k, it.u)}</td><td class="n">${r2(it.r)}</td><td class="n">${r2(it.a * k).toFixed(2)}</td></tr>`).join('')}
    </table><hr>
    <div class="tot"><span>${tl('subtotal')}</span><span>${r2(s.sub * k).toFixed(2)}</span></div>
    ${s.disc ? `<div class="tot"><span>${tl('discount')}</span><span>-${r2(s.disc * k).toFixed(2)}</span></div>` : ''}
    ${s.round ? `<div class="tot"><span>${tl('round_off')}</span><span>${s.round * k > 0 ? '+' : ''}${r2(s.round * k).toFixed(2)}</span></div>` : ''}
    <div class="tot grand"><span>${tl(ret ? 'refund' : 'total')}</span><span>₹${r2(Math.abs(s.total)).toFixed(2)}</span></div>
    ${payLines}
    ${!ret && num(s.given) > pays.cash + 0.001 ? `<div class="tot"><span>${tl('cash_given')}</span><span>${r2(s.given).toFixed(2)}</span></div><div class="tot"><span>${tl('give_back')}</span><span>${r2(num(s.given) - pays.cash).toFixed(2)}</span></div>` : ''}
    ${s.due > 0 ? `<div class="tot"><b>${tl('udhaar')}</b><b>${r2(s.due).toFixed(2)}</b></div>` : ''}
    ${s.due < 0 ? `<div class="tot"><span>${tl('udhaar_less')}</span><span>${r2(-s.due).toFixed(2)}</span></div>` : ''}
    ${s.cust && bal > 0 ? `<div class="tot"><span>${tl('total_udhaar')}</span><span>${r2(bal).toFixed(2)}</span></div>` : ''}
    ${saved > 0.5 && !ret ? `<div class="c" style="font-weight:700;margin-top:4px">${tl('you_saved')} ₹${r2(saved).toFixed(2)}</div>` : ''}
    ${s.tax ? `<hr><div class="c">${tl('gst_incl')}</div>${Object.entries(gst).map(([g, v]) =>
      `<div class="tot"><span>CGST ${g / 2}% + SGST ${g / 2}%</span><span>${(v / 2).toFixed(2)} + ${(v / 2).toFixed(2)}</span></div>`).join('')}` : ''}
    <hr>${CFG.footer ? `<div class="c">${esc(CFG.footer)}</div>` : ''}
    ${CFG.printQr && CFG.upi && !ret ? `<div class="qr">${qrSvg(upiLink(s.due > 0 ? s.due : 0, 'Bill ' + s.no), 3)}<div>UPI: ${esc(CFG.upi)}</div></div>` : ''}
    <div class="c" style="font-size:9px;margin-top:6px">Sukhameva POS</div></div>`;
}
function printBill(s) {
  if (NATIVE.mobile) { mobileShareText(billText(s)).catch(() => {}); return; }
  printHtml(billHtml(s), 'p' + (CFG.paper || '80'), CFG.paper === 'A4' ? 'size:A4;margin:12mm' : 'margin:2mm');
}
function billText(s) {
  const lines = [`*${CFG.shop}*`, `${t('bill_no')}: ${s.no} | ${fmtDate(s.date)}`, ''];
  for (const it of s.items) lines.push(`${iname(it)} ${fmtQty(it.q, it.u)} = ₹${r2(it.a)}`);
  if (s.disc) lines.push(`${t('discount')}: -₹${r2(s.disc)}`);
  lines.push('', `*${t(isReturn(s) ? 'refund' : 'total')}: ₹${r2(Math.abs(s.total))}*`);
  if (s.due > 0) lines.push(`${t('udhaar')}: ₹${r2(s.due)}`);
  if (CFG.upi && s.due > 0) lines.push(`UPI: ${CFG.upi}`);
  if (CFG.footer) lines.push('', CFG.footer);
  return lines.join('\n');
}
/* phone for WhatsApp: any digits (also ૯૮… / ९८…), spaces, +91, a leading 0 → 91XXXXXXXXXX */
function waPhone(phone) {
  let p = digitsOnly(phone).replace(/^0+/, '');
  if (p.length === 10) p = '91' + p;
  return p;
}
function waOpen(phone, text) {
  const p = waPhone(phone);
  const url = 'https://wa.me/' + p + '?text=' + encodeURIComponent(text);
  if (NATIVE.mobile) location.href = url; else window.open(url, '_blank');
}

/* ---------- barcode labels ---------- */
const LABEL_SIZES = { '50x25': [50, 25], '38x25': [38, 25], '50x30': [50, 30], '75x50': [75, 50] };
/* one label. o = {name, line2, price, mrp, code, packed, best} */
function labelHtml(o) {
  const [w, h] = LABEL_SIZES[CFG.label.size] || LABEL_SIZES['50x25'];
  return `<div class="lbl" style="width:${w}mm;height:${h}mm">
    <div class="l1"><span>${CFG.label.showShop ? esc(CFG.shop) : ''}</span><span>${esc(o.line2 || '')}</span></div>
    <div class="nm">${esc(o.name)}</div>
    ${o.code ? BARCODE.svg(o.code, { height: 30 }) : ''}<div class="code">${esc(o.code || '—')}</div>
    <div class="l3"><span>${o.packed ? t('pkd') + ' ' + esc(o.packed) : ''}${o.best ? '<br>' + t('best_before') + ' ' + esc(o.best) : ''}</span>
      <span style="text-align:right">${o.mrp ? `<small>MRP ₹${r2(o.mrp)}</small><br>` : ''}<span class="pr">₹${r2(o.price)}</span></span></div></div>`;
}
function printLabels(list) {
  const [w, h] = LABEL_SIZES[CFG.label.size] || LABEL_SIZES['50x25'];
  if (NATIVE.mobile) { toast(t('labels_pc_only'), 'err'); return; }
  printHtml(list.map(labelHtml).join(''), 'labels', `size:${w}mm ${h}mm;margin:0`, 'label', { mm: [w, h] });
}

/* ---------- simple printable list (rate list, order list) ---------- */
function printList(title, head, rows) {
  if (NATIVE.mobile) { // phone app: share the list as text (WhatsApp, printer app…)
    mobileShareText(`*${CFG.shop}* — ${title} ${fmtDate(Date.now())}\n\n` + rows.map(r => r.join(': ')).join('\n')).catch(() => {});
    return;
  }
  printHtml(`<div class="plist-print"><h2>${esc(CFG.shop)} — ${esc(title)}</h2><div>${fmtDate(Date.now())}</div><br>
    <table><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>`,
    'pA4', 'size:A4;margin:12mm');
}
