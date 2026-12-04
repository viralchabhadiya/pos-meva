/* Barcode drawing for labels: EAN-13 (shop & weighing-scale codes) and Code 128 (any text). Returns SVG markup.
 * Written for Sukhameva POS, no outside code. */
const BARCODE = (() => {
  const C128 = ['212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', '221312', '231212',
    '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', '311222',
    '321122', '321221', '312212', '322112', '322211', '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113',
    '132311', '211313', '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', '231131',
    '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
    '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', '122411', '142112', '142211', '241211', '221114',
    '413111', '241112', '134111', '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
    '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', '114131', '311141', '411131',
    '211412', '211214', '211232', '2331112'];
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const R = L.map(s => s.replace(/./g, c => (c === '0' ? '1' : '0')));
  const G = R.map(s => s.split('').reverse().join(''));
  const PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

  /* check digit for a 12-digit EAN body */
  function eanCheck(d12) {
    let s = 0;
    for (let i = 0; i < 12; i++) s += (+d12[i]) * (i % 2 ? 3 : 1);
    return String((10 - (s % 10)) % 10);
  }
  const isEan13 = c => /^\d{13}$/.test(c) && eanCheck(c.slice(0, 12)) === c[12];

  /* EAN-13 → string of 95 modules '1'/'0' */
  function ean13Modules(code) {
    const p = PAR[+code[0]];
    let m = '101';
    for (let i = 1; i <= 6; i++) m += (p[i - 1] === 'L' ? L : G)[+code[i]];
    m += '01010';
    for (let i = 7; i <= 12; i++) m += R[+code[i]];
    return m + '101';
  }

  /* Code 128: uses set C for long digit runs, set B otherwise. → array of width strings */
  function code128Widths(text) {
    const vals = [];
    let i = 0, set = null;
    const digitsAhead = k => { let n = 0; while (k + n < text.length && /\d/.test(text[k + n])) n++; return n; };
    while (i < text.length) {
      const d = digitsAhead(i);
      if (d >= 4 || (set === 'C' && d >= 2)) {
        if (set !== 'C') { vals.push(set === null ? 105 : 99); set = 'C'; }
        while (digitsAhead(i) >= 2) { vals.push(+text.substr(i, 2)); i += 2; }
      } else {
        if (set !== 'B') { vals.push(set === null ? 104 : 100); set = 'B'; }
        const cc = text.charCodeAt(i);
        vals.push(cc >= 32 && cc <= 127 ? cc - 32 : 0); // non-ASCII becomes a space
        i++;
      }
    }
    let sum = vals[0];
    for (let k = 1; k < vals.length; k++) sum += vals[k] * k;
    vals.push(sum % 103);
    return vals.map(v => C128[v]).concat(C128[106]);
  }
  function widthsToModules(ws) {
    let m = '';
    for (const w of ws) for (let k = 0; k < w.length; k++) m += (k % 2 ? '0' : '1').repeat(+w[k]);
    return m;
  }

  /* SVG for a code. quiet = blank modules on each side. */
  function svg(code, opts) {
    code = String(code || '');
    const o = Object.assign({ height: 40, quiet: 10 }, opts || {});
    const mods = isEan13(code) ? ean13Modules(code) : widthsToModules(code128Widths(code));
    const w = mods.length + o.quiet * 2;
    let rects = '', run = 0;
    for (let k = 0; k <= mods.length; k++) {
      if (mods[k] === '1') run++;
      else if (run) { rects += `<rect x="${o.quiet + k - run}" y="0" width="${run}" height="${o.height}"/>`; run = 0; }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${o.height}" preserveAspectRatio="none" shape-rendering="crispEdges"><rect width="${w}" height="${o.height}" fill="#fff"/><g fill="#000">${rects}</g></svg>`;
  }

  /* make a valid EAN-13 from 12 digits */
  const makeEan = d12 => d12 + eanCheck(d12);

  return { svg, eanCheck, isEan13, makeEan, ean13Modules, code128Widths };
})();
