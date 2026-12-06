/* Sukhameva POS — REPORT: numbers for any period, Excel, email report, day close (galla count). */
'use strict';

function repRange() {
  const today = dayStart(Date.now());
  switch (S.rep) {
    case 'today': return [today, addDays(today, 1)];
    case 'yest': return [addDays(today, -1), today];
    case 'week': return [addDays(today, -6), addDays(today, 1)];
    case 'month': { const d = new Date(today); return [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), addDays(today, 1)]; }
    case 'lmonth': { const d = new Date(today); return [new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime(), new Date(d.getFullYear(), d.getMonth(), 1).getTime()]; }
    default: { // custom: dates picked the wrong way round still work
      const a = fromYmd(S.repFrom), b = fromYmd(S.repTo);
      return [Math.min(a, b), addDays(Math.max(a, b), 1)];
    }
  }
}
RENDER.report = function () {
  const [from, to] = repRange(), R = calcReport(from, to);
  const oneDay = to - from <= 864e5 + 3600e3;
  const sm = stockMap(), lows = DB.all('products').filter(p => p.active !== false && isLow(p, sm[p.id] || 0));
  const items = Object.values(R.items).sort((a, b) => b.a - a.a);
  const topC = Object.values(R.custs).sort((a, b) => b.a - a.a).slice(0, 8);
  let bars;
  if (oneDay) { // busy hours
    const hrs = []; for (let h = 7; h <= 22; h++) hrs.push([h, R.hours[h] || 0]);
    const mx = Math.max(1, ...hrs.map(x => x[1]));
    bars = { title: t('busy_hours'), html: hrs.map(([h, v]) => `<div class="b" title="${money(v)}">${v ? `<em>${money0(v)}</em>` : ''}<i style="height:${(v / mx * 130).toFixed(0)}px"></i><span>${h % 12 || 12}${h < 12 ? 'a' : 'p'}</span></div>`).join('') };
  } else {
    const days = []; for (let d = from; d < to && days.length < 31; d = addDays(d, 1)) days.push([d, R.days[ymd(d)] || 0]);
    const mx = Math.max(1, ...days.map(x => x[1]));
    bars = { title: t('daywise'), html: days.map(([d, v]) => `<div class="b" title="${fmtDate(d)} ${money(v)}">${days.length <= 10 && v ? `<em>${money0(v)}</em>` : ''}<i style="height:${(v / mx * 130).toFixed(0)}px"></i><span>${new Date(d).getDate()}</span></div>`).join('') };
  }
  const chip = (k, l) => `<button class="chip ${S.rep === k ? 'on' : ''}" data-act="rep" data-r="${k}">${l}</button>`;
  const isToday = S.rep === 'today';
  const opening = isToday ? openingCash(dayStart(Date.now())) : 0;
  const closed = isToday && DB.all('closings').find(c => c.day === ymd(Date.now()) && (c.dev || '') === (CFG.dev || ''));
  const payTot = Math.max(1, R.cash + R.upi + R.card);
  $('#main').innerHTML = `
    <div class="toolbar">
      <div class="chips">${chip('today', t('today'))}${chip('yest', t('yesterday'))}${chip('week', t('last7'))}${chip('month', t('this_month'))}${chip('lmonth', t('last_month'))}${chip('custom', t('custom'))}</div>
      ${S.rep === 'custom' ? `<input type="date" id="rFrom" value="${S.repFrom}"> → <input type="date" id="rTo" value="${S.repTo}">` : `<span class="muted">${fmtDate(from)}${oneDay ? '' : ' → ' + fmtDate(addDays(to, -1))}</span>`}
      <span class="grow"></span>
      <button class="btn" data-act="csvSales">${ic('file-spreadsheet')}${t('export_bills')}</button>
      <button class="btn" data-act="csvItems">${ic('file-spreadsheet')}${t('export_items')}</button>
      <button class="btn" data-act="mailReport">${ic('mail')}${t('email_report')}</button>
      ${isToday ? `<button class="btn primary" data-act="dayClose">${ic('coins')}${t('day_close')}</button>` : ''}
    </div>
    ${closed ? `<div class="banner info">${ic('circle-check')}<span class="grow">${t('day_closed')} · ${t('counted')} ${money(closed.counted)} · ${t('difference')} ${money(closed.diff)}</span></div>` : ''}
    <div class="kpis">
      ${kpi('wallet', t('total_sale'), money(R.total), 'brand')}
      ${kpi('receipt', t('bills'), R.bills + (R.returns ? ` <small class="muted" style="font-size:14px">+${R.returns} ${t('returns')}</small>` : ''), 'info')}
      ${kpi('chart-column', t('profit'), money0(R.net), R.net >= 0 ? 'ok' : 'bad')}
      ${kpi('coins', t('cash_drawer'), money(opening + R.drawerIn), 'warn')}
    </div>
    <div class="grid2 section">
      <div class="card"><div class="card-h">${ic('chart-column')}<h3>${bars.title}</h3></div><div class="card-b"><div class="bars">${bars.html}</div></div></div>
      <div class="card"><div class="card-h">${ic('wallet')}<h3>${t('money_in_by')}</h3></div><div class="card-b stack">
        ${[['cash', 'banknote', R.cash, 'var(--cash)'], ['upi', 'smartphone', R.upi, 'var(--upi)'], ['card', 'credit-card', R.card, 'var(--card)']].map(([k, i, v, col]) => `
          <div><div class="row between"><span class="row" style="gap:8px">${ic(i, 'ic-sm')}${t(k)}</span><b class="num">${money(v)}</b></div>
          <div style="height:8px;border-radius:8px;background:var(--surface-2);margin-top:6px;overflow:hidden"><i style="display:block;height:100%;width:${Math.max(0, v / payTot * 100).toFixed(1)}%;background:${col}"></i></div></div>`).join('')}
        <div class="row between"><span class="row" style="gap:8px">${ic('book-open', 'ic-sm')}${t('udhaar_given')}</span><b class="num">${money(R.credit)}</b></div>
        <div class="row between"><span class="row" style="gap:8px">${ic('hand-coins', 'ic-sm')}${t('udhaar_recv')}</span><b class="num">${money(R.recv)}</b></div>
        <div class="row between"><span class="row" style="gap:8px">${ic('wallet', 'ic-sm')}${t('nav_exp')}${R.expCash !== R.exp ? ` <small class="muted">(${t('from_galla')} ${money(R.expCash)})</small>` : ''}</span><b class="num">${money(R.exp)}</b></div>
        ${R.supCash ? `<div class="row between"><span class="row" style="gap:8px">${ic('truck', 'ic-sm')}${t('paid_suppliers')}</span><b class="num">${money(R.supCash)}</b></div>` : ''}
        ${isToday ? `<div class="row between"><span class="row" style="gap:8px">${ic('coins', 'ic-sm')}${t('opening_cash')}</span><b class="num">${money(opening)}</b></div>` : ''}
      </div></div>
    </div>
    <div class="card section"><div class="card-h">${ic('info')}<h3>${t('profit_how')}</h3></div><div class="card-b">
      ${t('total_sale')} <b>${money(R.total)}</b> − ${t('maal_cost')} <b>${money0(R.cost)}</b>${R.tax ? ' − GST <b>' + money(R.tax) + '</b>' : ''} = ${t('gross_profit')} <b>${money0(R.gross)}</b><br>
      ${t('gross_profit')} − ${t('nav_exp')} <b>${money(R.exp)}</b>${R.waste ? ' − ' + t('wastage') + ' <b>' + money0(R.waste) + '</b>' : ''} = <b>${t('profit')} ${money0(R.net)}</b></div></div>
    <div class="grid2 section">
      <div><h3 style="margin-bottom:8px">${t('itemwise')}</h3>
        ${items.length ? `<div class="table-wrap"><table><thead><tr><th>${t('product')}</th><th class="n">${t('qty')}</th><th class="n">${t('amount')}</th><th class="n">${t('profit')}</th></tr></thead><tbody>
        ${items.map(x => `<tr><td>${esc(iname(x))}</td><td class="n">${fmtQty(x.q, x.u)}</td><td class="n">${money(x.a)}</td><td class="n">${money0(x.p)}</td></tr>`).join('')}</tbody></table></div>` : emptyBox('receipt', t('no_bills'))}</div>
      <div><h3 style="margin-bottom:8px">${t('top_customers')}</h3>
        ${topC.length ? `<div class="table-wrap"><table><tbody>${topC.map(x => `<tr><td><div class="cell-item"><span class="avatar">${esc((x.name || '?')[0].toUpperCase())}</span><b>${esc(x.name)}</b></div></td><td class="n">${x.n} ${t('bills')}</td><td class="n"><b>${money(x.a)}</b></td></tr>`).join('')}</tbody></table></div>` : emptyBox('users', '—')}
        <h3 style="margin:16px 0 8px">${t('low_stock')}</h3>
        ${lows.length ? `<div class="chips">${lows.map(p => `<span class="badge ${(sm[p.id] || 0) <= 0 ? 'bad' : 'warn'}">${esc(pname(p))}: ${fmtQty(sm[p.id] || 0, isOnSale(p) ? 'pcs' : p.unit)}</span>`).join('')}</div>` : `<div class="notice">${ic('circle-check')}${t('all_ok')}</div>`}</div>
    </div>
    ${closeRows(from, to)}${lossCard(from, to)}`;
  if (S.rep === 'custom') {
    $('#rFrom').addEventListener('change', e => { S.repFrom = e.target.value; RENDER.report(); });
    $('#rTo').addEventListener('change', e => { S.repTo = e.target.value; RENDER.report(); });
  }
};

/* galla count of every day closed in the period (all counters), newest first */
function closeRows(from, to) {
  const list = DB.all('closings').filter(c => fromYmd(c.day) >= from && fromYmd(c.day) < to).sort((a, b) => b.day.localeCompare(a.day) || (a.dev || '').localeCompare(b.dev || ''));
  if (!list.length) return '';
  const multi = list.some(c => c.dev);
  return `<h3 class="section" style="margin-bottom:8px">${t('close_history')}</h3><div class="table-wrap"><table><thead><tr><th>${t('date')}</th>${multi ? `<th>${t('device_code')}</th>` : ''}
    <th class="n">${t('expected_cash')}</th><th class="n">${t('counted')}</th><th class="n">${t('difference')}</th><th class="n">${t('keep_tomorrow')}</th></tr></thead><tbody>
    ${list.map(c => `<tr><td class="num">${fmtDate(fromYmd(c.day))}</td>${multi ? `<td>${esc(c.dev || '—')}</td>` : ''}<td class="n">${money(c.expected)}</td><td class="n">${money(c.counted)}</td>
      <td class="n"><span class="badge ${Math.abs(num(c.diff)) < 1 ? 'ok' : num(c.diff) < 0 ? 'bad' : 'info'}">${money(c.diff)}</span></td><td class="n">${money(c.keep)}</td></tr>`).join('')}
    </tbody></table></div>`;
}

/* loss: wastage, sorting dust, broken pieces and powder per loose item (packets counted in kg under their item) */
function lossCard(from, to) {
  const rows = lossRows(from, to);
  if (!rows.length) return '';
  const tot = rows.reduce((a, x) => a + x.loss, 0);
  return `<h3 class="section" style="margin-bottom:8px">${t('loss_report')} <small class="muted">· ${t('loss_total')} ${money0(tot)}</small></h3>
    <div class="table-wrap"><table><thead><tr><th>${t('product')}</th><th class="n">${t('bought')}</th><th class="n">${t('sold')}</th><th class="n">${t('by_made')}</th>
      <th class="n">${t('wastage')}</th><th class="n">${t('loss_pct')}</th><th class="n">${t('loss_rs')}</th></tr></thead><tbody>
    ${rows.map(x => { const p = DB.get('products', x.pid); return `<tr><td><div class="cell-item">${pic(p)}<div><b>${esc(pname(p))}</b>
        <small>${Object.entries(x.why).filter(([, v]) => v > 0).map(([k, v]) => t('w_' + k) + ' ' + fmtQty(v, 'kg')).join(' · ')}</small></div></div></td>
      <td class="n">${x.bought ? fmtQty(x.bought, 'kg') : '—'}</td><td class="n">${fmtQty(x.sold, 'kg')}</td><td class="n">${x.by ? fmtQty(x.by, 'kg') : '—'}</td>
      <td class="n"><b>${fmtQty(x.waste, 'kg')}</b></td><td class="n"><span class="badge ${x.pct >= 5 ? 'bad' : x.pct >= 2 ? 'warn' : 'ok'}">${x.pct}%</span></td><td class="n">${money0(x.loss)}</td></tr>`; }).join('')}
    </tbody></table></div><p class="muted" style="margin-top:6px">${t('loss_help')}</p>`;
}

/* ---------- Excel (CSV) ---------- */
function salesCsv(R) {
  const rows = [['Bill No', 'Date', 'Time', 'Customer', 'Payment', 'Items', 'Subtotal', 'Discount', 'Total', 'Cash', 'UPI', 'Card', 'Udhaar', 'GST']];
  for (const s of R.sales.slice().sort((a, b) => a.date - b.date)) {
    const p = salePays(s);
    rows.push([s.no, fmtDate(s.date), fmtTime(s.date), s.custName || '', s.mode + (isReturn(s) ? ' (return)' : ''), s.items.map(i => `${iname(i, 'en')} ${fmtQty(i.q, i.u)}`).join('; '),
      s.sub, s.disc, s.total, p.cash, p.upi, p.card, s.due, s.tax || 0]);
  }
  return toCsv(rows);
}
function itemsCsv(R) {
  const rows = [['Item', 'Qty', 'Unit', 'Amount', 'Profit']];
  for (const x of Object.values(R.items).sort((a, b) => b.a - a.a)) rows.push([iname(x, 'en'), +x.q.toFixed(3), x.u, r2(x.a), Math.round(x.p)]);
  return toCsv(rows);
}

/* ---------- email report (sent when online; waits in the outbox when offline) ---------- */
function reportMail(from, to) {
  const R = calcReport(from, to), L = 'en';
  const label = to - from <= 864e5 + 3600e3 ? fmtDate(from) : fmtDate(from) + ' → ' + fmtDate(addDays(to, -1));
  const sm = stockMap(), lows = DB.all('products').filter(p => p.active !== false && isLow(p, sm[p.id] || 0));
  const row = (k, v, b) => `<tr><td style="padding:6px 10px;border-bottom:1px solid #e5e7eb;color:#374151">${k}</td><td style="padding:6px 10px;border-bottom:1px solid #e5e7eb;text-align:right;${b ? 'font-weight:700' : ''}">${v}</td></tr>`;
  const top = Object.values(R.items).sort((a, b) => b.a - a.a).slice(0, 10);
  const html = `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#111827">
    <h2 style="margin:0 0 4px">${esc(CFG.shop)}</h2><div style="color:#6b7280;margin-bottom:14px">Sales report · ${label}</div>
    <table style="width:100%;border-collapse:collapse;margin-bottom:16px">
      ${row('Total sale', money(R.total), 1)}${row('Bills', R.bills)}${row('Returns', R.returns ? money(R.retAmt) : '0')}
      ${row('Cash', money(R.cash))}${row('UPI', money(R.upi))}${row('Card', money(R.card))}
      ${row('Udhaar given', money(R.credit))}${row('Udhaar received', money(R.recv))}${row('Expenses', money(R.exp) + (R.expCash !== R.exp ? ' (galla ' + money(R.expCash) + ')' : ''))}
      ${row('Wastage loss', money0(R.waste))}${row('Paid to suppliers', money(R.supPaid))}${row('Profit', money0(R.net), 1)}
      ${row('Cash in − cash out (drawer)', money(R.drawerIn))}</table>
    <h3 style="margin:0 0 6px">Top items</h3><table style="width:100%;border-collapse:collapse;margin-bottom:16px">
      ${top.map(x => row(esc(iname(x, L)) + ' · ' + fmtQty(x.q, x.u), money(x.a))).join('') || row('—', '')}</table>
    ${lows.length ? `<h3 style="margin:0 0 6px">Low stock</h3><div style="color:#b45309">${lows.map(p => esc(p.name.en) + ' (' + fmtQty(sm[p.id] || 0, p.unit) + ')').join(', ')}</div>` : ''}
    <p style="color:#9ca3af;font-size:12px;margin-top:20px">Sent by Sukhameva POS · bills and items are attached for Excel.</p></div>`;
  const text = `${CFG.shop} — Sales report ${label}\nTotal sale: ${money(R.total)}\nBills: ${R.bills}\nCash: ${money(R.cash)}  UPI: ${money(R.upi)}  Card: ${money(R.card)}\nUdhaar given: ${money(R.credit)}  received: ${money(R.recv)}\nExpenses: ${money(R.exp)}\nProfit: ${money0(R.net)}`;
  const tag = ymd(from);
  return { to: CFG.mail.to, subject: `${CFG.shop} — ${t('report_of')} ${label} — ${money(R.total)}`, html, text,
    attachments: [{ filename: `bills_${tag}.csv`, content: salesCsv(R), contentType: 'text/csv' }, { filename: `items_${tag}.csv`, content: itemsCsv(R), contentType: 'text/csv' }] };
}
function mailReportNow() {
  if (!CFG.mail.to) { toast(t('mail_setup'), 'err'); S.set = 'mail'; return go('settings'); }
  const [from, to] = repRange();
  queueMail(reportMail(from, to));
}

/* ---------- day close (count the galla) ---------- */
const DENOMS = [500, 200, 100, 50, 20, 10, 5, 2, 1];
function dayClose() {
  const day = dayStart(Date.now()), R = calcReport(day, addDays(day, 1));
  const opening = openingCash(day), expected = r2(opening + R.drawerIn);
  const old = DB.all('closings').find(c => c.day === ymd(day) && (c.dev || '') === (CFG.dev || ''));
  const cnt = old ? old.notes || {} : {};
  openModal(dlg({
    title: t('day_close'), icon: 'coins',
    body: `<div class="grid2"><div><div class="table-wrap"><table><thead><tr><th>${t('note_coin')}</th><th class="n">${t('count')}</th><th class="n">${t('amount')}</th></tr></thead><tbody>
      ${DENOMS.map(d => `<tr><td><span class="note n${d >= 10 ? d : ''} ${d < 10 ? 'coin' : ''}" style="height:34px;width:84px;font-size:15px;display:inline-flex">₹${d}</span></td>
        <td class="n"><input autocomplete="off" data-den="${d}" value="${cnt[d] || ''}" style="width:90px;text-align:right" inputmode="numeric"></td><td class="n" id="den${d}">—</td></tr>`).join('')}
      </tbody></table></div></div>
      <div class="stack">
        <div class="kpi info"><span class="kic">${ic('coins')}</span><div><div class="k">${t('opening_cash')}</div><div class="v">${money(opening)}</div></div></div>
        <div class="kpi brand"><span class="kic">${ic('wallet')}</span><div><div class="k">${t('expected_cash')}</div><div class="v">${money(expected)}</div><small class="muted">${t('expected_help')}</small></div></div>
        <div class="kpi"><span class="kic">${ic('hand-coins')}</span><div><div class="k">${t('counted')}</div><div class="v" id="dcCount">₹0</div></div></div>
        <div class="change neutral" id="dcDiff"></div>
        <label class="field"><span>${t('keep_tomorrow')}</span><input id="dcKeep" inputmode="decimal" autocomplete="off" value="${old ? old.keep : ''}" placeholder="0"></label>
        <label class="field"><span>${t('note')}</span><input id="dcNote" value="${esc(old ? old.note || '' : '')}"></label>
      </div></div>`,
    foot: `${btnCancel()}<button class="btn primary lg" data-act="dcSave">${ic('check')}${t('close_day')}</button>`
  }), 'wide');
  const upd = () => {
    let sum = 0;
    for (const d of DENOMS) { const n = Math.max(0, Math.floor(num(($(`[data-den="${d}"]`) || {}).value))); sum += n * d; $('#den' + d).textContent = n ? money(n * d) : '—'; }
    $('#dcCount').textContent = money(sum);
    const diff = r2(sum - expected), el = $('#dcDiff');
    el.className = 'change ' + (Math.abs(diff) < 1 ? '' : diff < 0 ? 'err' : 'neutral');
    el.innerHTML = `<span>${Math.abs(diff) < 1 ? t('cash_matches') : diff < 0 ? t('cash_short') : t('cash_extra')}</span><span class="num">${money(diff)}</span>`;
    return { sum, diff };
  };
  $$('[data-den]').forEach(i => i.addEventListener('input', upd)); upd();
  ACT.dcSave = () => {
    const { sum, diff } = upd(), notes = {};
    for (const d of DENOMS) { const n = Math.max(0, Math.floor(num($(`[data-den="${d}"]`).value))); if (n) notes[d] = n; }
    const rec = old || { id: 'cl_' + ymd(day) + '_' + (CFG.dev || 'x'), day: ymd(day), dev: CFG.dev || '' };
    Object.assign(rec, { date: Date.now(), opening, expected, counted: r2(sum), diff, notes, keep: Math.max(0, r2(num($('#dcKeep').value))), note: $('#dcNote').value.trim(),
      sale: R.total, cash: R.cash, upi: R.upi, card: R.card });
    DB.put('closings', rec); closeModal(); toast(t('day_closed'), 'ok'); render();
    // the day's report goes now; the daily automatic email then skips this day (no second copy)
    if (CFG.mail.to && CFG.mail.auto && mailRoute() && DB.getKV('lastAutoMail', '') < ymd(day)) { DB.setKV('lastAutoMail', ymd(day)); queueMail(reportMail(day, addDays(day, 1)), true); }
  };
}

Object.assign(ACT, {
  rep: el => { S.rep = el.dataset.r; RENDER.report(); },
  csvSales: () => { const [f, to] = repRange(); download(`bills_${ymd(f)}_${ymd(addDays(to, -1))}.csv`, salesCsv(calcReport(f, to)), 'text/csv'); },
  csvItems: () => { const [f, to] = repRange(); download(`items_${ymd(f)}_${ymd(addDays(to, -1))}.csv`, itemsCsv(calcReport(f, to)), 'text/csv'); },
  mailReport: () => mailReportNow(),
  dayClose: () => dayClose()
});
