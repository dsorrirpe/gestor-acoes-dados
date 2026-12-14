// Baixa os dados públicos do Fundamentus e grava fundamentus.json
// (usado pela planilha Gestor de Ações, que não consegue acessar o site direto).
const fs = require('fs');

const URL = 'https://www.fundamentus.com.br/resultado.php';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const SETORES = 43;
const espera = ms => new Promise(r => setTimeout(r, ms));

async function baixar(url) {
  // O site limita acessos seguidos (devolve página vazia): tenta de novo com pausas maiores
  for (let t = 1; t <= 5; t++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'pt-BR' } });
      if (r.status !== 200) throw new Error('HTTP ' + r.status);
      const html = new TextDecoder('latin1').decode(await r.arrayBuffer());
      if (html.indexOf('<tbody>') < 0) throw new Error('página sem tabela');
      return html;
    } catch (e) {
      if (t === 5) throw new Error(url + ': ' + e.message);
      await espera(5000 * t);
    }
  }
}

function numBR(s) {
  s = String(s || '').trim();
  if (!s) return null;
  const pct = s.endsWith('%');
  const n = Number(s.replace('%', '').replace(/\./g, '').replace(',', '.'));
  if (!isFinite(n)) return null;
  return pct ? Number((n / 100).toFixed(6)) : n;
}

function parsear(html) {
  const corpo = html.split('<tbody>')[1];
  if (!corpo) throw new Error('Formato inesperado da página.');
  const out = [];
  for (const l of corpo.split('</tr>')) {
    const m = l.match(/title="([^"]*)"[^>]*><a href="detalhes\.php\?papel=([A-Z0-9]+)"/);
    if (!m) continue;
    const tds = (l.match(/<td[^>]*>[\s\S]*?<\/td>/g) || []).map(td => td.replace(/<[^>]*>/g, '').trim());
    if (tds.length < 22) continue;
    out.push({ ticker: m[2], empresa: m[1], v: tds.slice(1, 22).map(numBR) });
  }
  return out;
}

(async () => {
  const acoes = parsear(await baixar(URL));
  if (acoes.length < 300) throw new Error('Poucas ações lidas: ' + acoes.length);
  const setores = {};
  for (let id = 1; id <= SETORES; id++) {
    await espera(2500);
    try {
      parsear(await baixar(URL + '?setor=' + id)).forEach(x => { setores[x.ticker] = id; });
    } catch (e) { console.warn('setor ' + id + ': ' + e.message); }
  }
  if (Object.keys(setores).length < 300) throw new Error('Poucos setores lidos.');
  const saida = { geradoEm: new Date().toISOString(), fonte: URL, acoes, setores };
  fs.writeFileSync('fundamentus.json', JSON.stringify(saida));
  console.log('OK:', acoes.length, 'ações,', Object.keys(setores).length, 'com setor');
})().catch(e => { console.error(e.message); process.exit(1); });
