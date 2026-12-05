/* Sukhameva POS — EXPENSE: one tap per type, month list. */
'use strict';

const EXP = [['rent', 'house'], ['salary', 'users'], ['light', 'zap'], ['transport', 'truck'], ['tea', 'coins'], ['packing', 'package'], ['repair', 'settings'], ['other', 'notebook-pen']];
RENDER.exp = function () {
  const [y, m] = S.expMonth.split('-').map(Number);
  const from = new Date(y, m - 1, 1).getTime(), to = new Date(y, m, 1).getTime();
  const list = DB.all('expenses').filter(e => e.date >= from && e.date < to).sort((a, b) => b.date - a.date);
  const today = dayStart(Date.now());
  const tToday = DB.all('expenses').filter(e => e.date >= today).reduce((a, e) => a + num(e.amt), 0);
  const byCat = {}; for (const e of list) byCat[e.cat] = (byCat[e.cat] || 0) + num(e.amt);
  $('#main').innerHTML = `
    <p class="muted" style="margin:0 0 10px">${t('exp_tap')}</p>
    <div class="egrid">${EXP.map(([k, i]) => `<button data-act="addExp" data-k="${k}"><span class="eic">${ic(i)}</span>${t('exp_' + k)}${byCat[k] ? `<small class="muted num">${money(byCat[k])}</small>` : ''}</button>`).join('')}</div>
    <div class="kpis">${kpi('calendar', t('today'), money(tToday), 'warn')}${kpi('wallet', t('this_month'), money(list.reduce((a, e) => a + num(e.amt), 0)), 'bad')}</div>
    <div class="toolbar"><input type="month" id="expMonth" value="${S.expMonth}" aria-label="${t('this_month')}"></div>
    ${list.length ? `<div class="table-wrap"><table><thead><tr><th>${t('date')}</th><th>${t('type')}</th><th>${t('note')}</th><th class="n">${t('amount')}</th><th></th></tr></thead><tbody>
      ${list.map(e => { const d = EXP.find(x => x[0] === e.cat) || EXP[7]; return `<tr><td class="num">${fmtDate(e.date)}</td><td><span class="row" style="gap:8px">${ic(d[1], 'ic-sm')}${t('exp_' + d[0])}</span></td>
        <td>${e.mode === 'bank' ? `<span class="badge info">${t('from_bank')}</span> ` : ''}${esc(e.note || '')}</td><td class="n"><b>${money(e.amt)}</b></td><td class="n"><button class="btn sm icon ghost" data-act="delExp" data-id="${e.id}" aria-label="${t('delete')}">${ic('trash-2', 'ic-sm')}</button></td></tr>`; }).join('')}
    </tbody></table></div>` : emptyBox('wallet', t('no_expense'))}`;
  $('#expMonth').addEventListener('change', e => { S.expMonth = e.target.value || ymd(Date.now()).slice(0, 7); RENDER.exp(); });
};
function addExp(k) {
  const d = EXP.find(x => x[0] === k);
  askNumber({
    title: t('exp_' + k), icon: d[1], unit: '₹', quick: [[50, '₹50'], [100, '₹100'], [500, '₹500'], [1000, '₹1000']],
    top: `<div class="seg" style="margin-bottom:10px"><button class="on" type="button" data-act="payFrom" data-m="cash">${ic('coins')}${t('from_galla')}</button><button type="button" data-act="payFrom" data-m="bank">${ic('smartphone')}${t('from_bank')}</button></div>
      <label class="field" style="margin-bottom:12px"><span>${t('note')} <small>${t('optional')}</small></span><input id="exNote"></label>`,
    onOk: v => {
      if (!(v > 0)) return toast(t('enter_amount'), 'err');
      // paid from the galla (cash) lowers the cash expected in the drawer; paid from bank / UPI does not
      const mode = ($('[data-act="payFrom"].on') || {}).dataset?.m || 'cash';
      DB.put('expenses', { id: uid(), date: Date.now(), cat: k, amt: r2(v), mode, note: $('#exNote').value.trim() });
      closeModal(); beep(); toast(t('saved'), 'ok'); RENDER.exp();
    }
  });
}
Object.assign(ACT, {
  addExp: el => addExp(el.dataset.k),
  delExp: el => needPin(() => confirmBox(t('delete_confirm'), () => { DB.del('expenses', el.dataset.id); RENDER.exp(); }, true, t('delete')))
});
