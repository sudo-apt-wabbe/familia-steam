// Busca jogos e preços na Steam e grava data/steam.json. Roda na GitHub Action.
// Precisa de STEAM_API_KEY (https://steamcommunity.com/dev/apikey).
import fs from 'node:fs/promises';

const KEY = process.env.STEAM_API_KEY;
if (!KEY) { console.error('Falta o secret STEAM_API_KEY.'); process.exit(1); }
const API = 'https://api.steampowered.com';
const WEEK = 7 * 864e5;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url, tries = 4) {
  for (let i = 1; ; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': 'familia-steam' } });
    if (r.ok) return r.json();
    if (i >= tries || ![429, 500, 502, 503].includes(r.status)) throw new Error(`${r.status} em ${url.replace(KEY, '***')}`);
    await sleep(i * 15000);
  }
}

async function resolve(entry) {
  const s = String(entry).trim();
  const id = s.match(/^\d{17}$/)?.[0] || s.match(/profiles\/(\d{17})/)?.[1];
  if (id) return id;
  const vanity = s.match(/\/id\/([^/?#]+)/)?.[1] || s;
  const r = await get(`${API}/ISteamUser/ResolveVanityURL/v1/?key=${KEY}&vanityurl=${encodeURIComponent(vanity)}`);
  if (r.response?.success !== 1) throw new Error(`Não achei o perfil "${s}"`);
  return r.response.steamid;
}

const list = JSON.parse(await fs.readFile('players.json', 'utf8'));
const ids = [...new Set(await Promise.all(list.map(resolve)))];

const sum = await get(`${API}/ISteamUser/GetPlayerSummaries/v2/?key=${KEY}&steamids=${ids.join(',')}`);
const byId = Object.fromEntries(sum.response.players.map(p => [p.steamid, p]));

let old = { apps: {} };
try { old = JSON.parse(await fs.readFile('data/steam.json', 'utf8')); } catch {}
const apps = {};
const players = [];

for (const id of ids) {
  const s = byId[id] || {};
  const r = await get(`${API}/IPlayerService/GetOwnedGames/v1/?key=${KEY}&steamid=${id}&include_appinfo=1&format=json`);
  const games = r.response?.games;
  for (const g of games || []) apps[g.appid] = { ...(old.apps[g.appid] || {}), n: g.name };
  players.push({
    steamid: id,
    name: s.personaname || id,
    avatar: s.avatarfull || s.avatarmedium || '',
    profile: s.profileurl || `https://steamcommunity.com/profiles/${id}`,
    private: !games,
    games: (games || []).map(g => ({ id: g.appid, m: g.playtime_forever || 0, l: g.rtime_last_played || 0 })),
  });
  console.log(`${s.personaname || id}: ${games ? games.length + ' jogos' : 'privado'}`);
}

// Preços da loja brasileira, guardados por uma semana para não estourar o limite da loja.
const now = Date.now();
const stale = Object.keys(apps).filter(a => !apps[a].t || now - apps[a].t > WEEK);
console.log(`Preços para buscar: ${stale.length}`);
for (let i = 0; i < stale.length; i += 50) {
  const chunk = stale.slice(i, i + 50);
  let r;
  try { r = await get(`https://store.steampowered.com/api/appdetails?appids=${chunk.join(',')}&cc=br&filters=price_overview`); }
  catch (e) { console.warn(e.message); await sleep(60000); continue; }
  for (const a of chunk) {
    const x = r?.[a];
    const po = x?.data?.price_overview;
    if (!x || !x.success) Object.assign(apps[a], { p: null, d: 0 });           // fora da loja
    else if (!po) Object.assign(apps[a], { p: 0, d: 0 });                       // grátis
    else Object.assign(apps[a], { p: po.initial, d: po.discount_percent || 0 }); // centavos, preço cheio
    apps[a].t = now;
  }
  await sleep(1500);
}

await fs.mkdir('data', { recursive: true });
await fs.writeFile('data/steam.json', JSON.stringify({ updated: new Date().toISOString(), players, apps }));
console.log('data/steam.json salvo.');
