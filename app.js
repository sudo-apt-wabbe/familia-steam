// Família Steam — lê data/steam.json (gerado pela Action) e desenha tudo no navegador.
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const hrs = m => { const h = m / 60; return (h >= 100 ? Math.round(h) : h.toFixed(1)).toLocaleString('pt-BR') + ' h'; };
const cap = id => `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${id}/capsule_184x69.jpg`;
const store = id => `https://store.steampowered.com/app/${id}`;
const imgFail = `onerror="if(!this.dataset.f){this.dataset.f=1;this.src=this.src.replace('shared.cloudflare.steamstatic.com/store_item_assets','cdn.cloudflare.steamstatic.com')}else this.style.visibility='hidden'"`;

let D, P = [];          // dados e jogadores já com totais
const ui = {};          // estado de busca/ordem por aba

async function boot() {
  try {
    const r = await fetch('data/steam.json?' + Date.now());
    if (!r.ok) throw 0;
    D = await r.json();
  } catch {
    $('#app').innerHTML = `<div class="panel empty"><h3>Ainda sem dados</h3>
      Os dados aparecem depois que a Action <code>Atualizar dados</code> rodar com a chave da Steam configurada.</div>`;
    return;
  }
  P = D.players.map(p => {
    let spent = 0, priced = 0, mins = 0;
    for (const g of p.games) {
      const a = D.apps[g.id];
      mins += g.m;
      if (a && a.p != null) { spent += a.p; priced++; }
    }
    return { ...p, spent, priced, mins };
  }).sort((a, b) => b.spent - a.spent);
  $('#upd').textContent = 'Atualizado ' + new Date(D.updated).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  addEventListener('hashchange', route);
  const tb = $('#tabs');
  tb.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { tb.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  tb.addEventListener('scroll', fade, { passive: true });
  addEventListener('resize', fade);
  route();
}

function tabs(cur) {
  const t = [`<a class="tab ${cur === '' ? 'on' : ''}" href="#">🏆 <span>Ranking</span></a>`,
             `<a class="tab ${cur === 'familia' ? 'on' : ''}" href="#familia">📚 <span>Família</span></a>`];
  for (const p of P) t.push(`<a class="tab ${cur === p.steamid ? 'on' : ''}" href="#u/${p.steamid}"><img src="${esc(p.avatar)}" alt="">${esc(p.name)}</a>`);
  $('#tabs').innerHTML = t.join('');
  const box = $('#tabs'), on = $('#tabs .on');
  if (on) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
  fade();
}

// sem barra de rolagem: a roda do mouse rola as abas e as bordas somem num degradê
function fade() {
  const b = $('#tabs');
  b.classList.toggle('fl', b.scrollLeft > 4);
  b.classList.toggle('fr', b.scrollLeft + b.clientWidth < b.scrollWidth - 4);
}

function route() {
  const h = location.hash.slice(1);
  scrollTo(0, 0);
  if (h.startsWith('u/')) { const p = P.find(x => x.steamid === h.slice(2)); if (p) return tabs(p.steamid), profile(p); }
  if (h === 'familia') return tabs('familia'), family();
  tabs(''); home();
}

/* ---------- Ranking ---------- */
function home() {
  const all = new Map();
  for (const p of P) for (const g of p.games) all.set(g.id, (all.get(g.id) || 0) + g.m);
  const total = P.reduce((s, p) => s + p.spent, 0);
  const mins = P.reduce((s, p) => s + p.mins, 0);
  const owned = P.reduce((s, p) => s + p.games.length, 0);
  const top = [...all].sort((a, b) => b[1] - a[1])[0];
  const max = Math.max(1, ...P.map(p => p.spent));
  const nameOf = id => D.apps[id]?.n || 'App ' + id;
  const pod = P.filter(p => !p.private).slice(0, 3);
  const podium = pod.length < 2 ? '' : `<section class="podium">${[1, 0, 2].filter(i => pod[i]).map(i => `
    <a class="pod p${i + 1}" href="#u/${pod[i].steamid}">
      <img class="av" src="${esc(pod[i].avatar)}" alt="">
      <b>${esc(pod[i].name)}</b><span class="money">${brl(pod[i].spent)}</span>
      <div class="step">${i + 1}º</div>
    </a>`).join('')}</section>`;

  const rows = P.map((p, i) => `
    <tr class="go r${i + 1}" onclick="location.hash='u/${p.steamid}'">
      <td class="rank">${i + 1}</td>
      <td><div class="who"><img class="av" src="${esc(p.avatar)}" alt="">${esc(p.name)}${p.private ? '<span class="tag priv">privado</span>' : ''}</div></td>
      <td class="num hide-s">${p.games.length}</td>
      <td class="num hide-m">${hrs(p.mins)}</td>
      <td class="num" style="width:30%"><span class="money">${brl(p.spent)}</span><div class="bar"><i style="width:${p.spent / max * 100}%"></i></div></td>
    </tr>`).join('');

  // jogo mais jogado de cada um
  const fav = P.filter(p => p.games.length).map(p => {
    const g = p.games.reduce((a, b) => b.m > a.m ? b : a);
    return `<tr class="go" onclick="location.hash='u/${p.steamid}'"><td><div class="game"><img class="cap" src="${cap(g.id)}" ${imgFail} alt="">
      <div>${esc(nameOf(g.id))}<br><small class="off">${esc(p.name)}</small></div></div></td><td class="num">${hrs(g.m)}</td></tr>`;
  }).join('');

  $('#app').innerHTML = podium + `
    <div class="stats">
      <div class="stat"><span>Gasto total da família</span><b class="money">${brl(total)}</b><i>${P.length} jogadores</i></div>
      <div class="stat"><span>Jogos (com repetidos)</span><b>${owned.toLocaleString('pt-BR')}</b><i>${all.size.toLocaleString('pt-BR')} jogos diferentes</i></div>
      <div class="stat"><span>Horas jogadas</span><b>${hrs(mins)}</b><i>somando todo mundo</i></div>
      <div class="stat"><span>Jogo mais jogado</span><b style="font-size:16px">${top ? esc(nameOf(top[0])) : '—'}</b><i>${top ? hrs(top[1]) + ' no total' : ''}</i></div>
    </div>
    <div class="grid2">
      <section class="panel"><h2>🏆 Quem gastou mais <small>clique para ver os jogos</small></h2>
        <table><thead><tr><th>#</th><th>Jogador</th><th class="num hide-s">Jogos</th><th class="num hide-m">Horas</th><th class="num">Gasto estimado</th></tr></thead>
        <tbody>${rows}</tbody></table></section>
      <section class="panel"><h2>🎮 Jogo favorito de cada um</h2><table><tbody>${fav}</tbody></table></section>
    </div>`;
}

/* ---------- tabela de jogos (perfil e família) ---------- */
function gameTable(key, items, cols, extraTools = '') {
  const st = ui[key] ||= { q: '', sort: cols.find(c => c.def).k, dir: -1, dup: false };
  const box = document.createElement('section');
  box.className = 'panel';
  box.innerHTML = `<h2>🎮 Jogos <small class="cnt"></small></h2>
    <div class="tools"><input type="search" placeholder="Buscar jogo…" value="${esc(st.q)}">${extraTools}</div>
    <table><thead><tr>${cols.map(c => `<th class="s ${c.num ? 'num' : ''} ${c.cls || ''}" data-k="${c.k}">${c.t}</th>`).join('')}</tr></thead><tbody></tbody></table>`;
  const draw = () => {
    const q = st.q.toLowerCase();
    const c = cols.find(c => c.k === st.sort);
    let list = items.filter(it => it.name.toLowerCase().includes(q) && (!st.dup || it.dup));
    list.sort((a, b) => { const x = c.v(a), y = c.v(b); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * st.dir; });
    box.querySelector('tbody').innerHTML = list.map(it => `<tr class="${it.dup ? 'dup' : ''}">${cols.map(c => `<td class="${c.num ? 'num' : ''} ${c.cls || ''}">${c.h(it)}</td>`).join('')}</tr>`).join('')
      || `<tr><td colspan="${cols.length}" class="loading">Nada encontrado.</td></tr>`;
    box.querySelector('.cnt').textContent = `${list.length} de ${items.length}`;
    box.querySelectorAll('th').forEach(th => th.classList.toggle('on', th.dataset.k === st.sort));
  };
  box.querySelector('input').oninput = e => { st.q = e.target.value; draw(); };
  box.querySelectorAll('th').forEach(th => th.onclick = () => {
    st.dir = st.sort === th.dataset.k ? -st.dir : (th.dataset.k === 'name' ? 1 : -1);
    st.sort = th.dataset.k; draw();
  });
  const dup = box.querySelector('.dupchk');
  if (dup) { dup.checked = st.dup; dup.onchange = () => { st.dup = dup.checked; draw(); }; }
  draw();
  return box;
}

const priceCell = a => !a || a.p == null ? '<span class="off">—</span>'
  : a.p === 0 ? '<span class="off">Grátis</span>'
  : `${brl(a.p)}${a.d ? `<span class="disc">-${a.d}% agora</span>` : ''}`;
const gameCell = it => `<a class="game" href="${store(it.id)}" target="_blank" rel="noopener"><img class="cap" loading="lazy" src="${cap(it.id)}" ${imgFail} alt="">${esc(it.name)}</a>`;

/* ---------- Perfil ---------- */
function profile(p) {
  const items = p.games.map(g => ({ id: g.id, name: D.apps[g.id]?.n || 'App ' + g.id, m: g.m, l: g.l || 0, a: D.apps[g.id] }));
  const most = items.reduce((a, b) => (b.m > (a?.m || 0) ? b : a), null);
  $('#app').innerHTML = `
    <section class="panel hero">
      <img class="av" src="${esc(p.avatar)}" alt="">
      <div><h1>${esc(p.name)}</h1><p><a href="${esc(p.profile)}" target="_blank" rel="noopener">Perfil na Steam ↗</a></p></div>
      <div class="stats">
        <div class="stat"><span>Gasto estimado</span><b class="money">${brl(p.spent)}</b><i>${p.priced} jogos com preço</i></div>
        <div class="stat"><span>Jogos</span><b>${p.games.length}</b><i>${hrs(p.mins)} jogadas</i></div>
        <div class="stat"><span>Mais jogado</span><b style="font-size:16px">${most ? esc(most.name) : '—'}</b><i>${most ? hrs(most.m) : ''}</i></div>
      </div>
    </section>`;
  if (p.private) {
    $('#app').insertAdjacentHTML('beforeend', `<div class="panel empty"><h3>Perfil privado</h3>
      Em Steam → Perfil → Editar perfil → Privacidade, deixe <b>Detalhes de jogos</b> como <b>Público</b>.</div>`);
    return;
  }
  $('#app').append(gameTable(p.steamid, items, [
    { k: 'name', t: 'Jogo', v: i => i.name, h: gameCell },
    { k: 'm', t: 'Horas', num: 1, def: 1, v: i => i.m, h: i => i.m ? hrs(i.m) : '<span class="off">nunca jogou</span>' },
    { k: 'l', t: 'Última vez', num: 1, cls: 'hide-m', v: i => i.l, h: i => i.l ? new Date(i.l * 1000).toLocaleDateString('pt-BR') : '<span class="off">—</span>' },
    { k: 'p', t: 'Preço', num: 1, v: i => i.a?.p ?? -1, h: i => priceCell(i.a) },
  ]));
}

/* ---------- Biblioteca da família ---------- */
function family() {
  const map = new Map();
  for (const p of P) for (const g of p.games) {
    const it = map.get(g.id) || { id: g.id, name: D.apps[g.id]?.n || 'App ' + g.id, a: D.apps[g.id], owners: [], m: 0 };
    it.owners.push(p); it.m += g.m; map.set(g.id, it);
  }
  const items = [...map.values()];
  items.forEach(it => it.dup = it.owners.length > 1);
  const dups = items.filter(i => i.dup);
  const wasted = dups.reduce((s, i) => s + (i.a?.p || 0) * (i.owners.length - 1), 0);
  const value = items.reduce((s, i) => s + (i.a?.p || 0), 0);
  $('#app').innerHTML = `
    <div class="stats">
      <div class="stat"><span>Jogos diferentes</span><b>${items.length}</b><i>na biblioteca compartilhada</i></div>
      <div class="stat"><span>Valor da biblioteca</span><b class="money">${brl(value)}</b><i>cada jogo contado uma vez</i></div>
      <div class="stat"><span>Jogos repetidos</span><b>${dups.length}</b><i>mais de uma pessoa comprou</i></div>
      <div class="stat"><span>Gasto em repetidos</span><b style="color:var(--gold)">${brl(wasted)}</b><i>dava pra ter compartilhado 😅</i></div>
    </div>`;
  $('#app').append(gameTable('familia', items, [
    { k: 'name', t: 'Jogo', v: i => i.name, h: gameCell },
    { k: 'o', t: 'Quem tem', def: 1, v: i => i.owners.length, h: i => `<div class="owners">${i.owners.map(o => `<img src="${esc(o.avatar)}" title="${esc(o.name)}" alt="${esc(o.name)}">`).join('')}</div>` },
    { k: 'm', t: 'Horas (todos)', num: 1, cls: 'hide-m', v: i => i.m, h: i => i.m ? hrs(i.m) : '<span class="off">—</span>' },
    { k: 'p', t: 'Preço', num: 1, v: i => i.a?.p ?? -1, h: i => priceCell(i.a) },
  ], '<label><input type="checkbox" class="dupchk"> só repetidos</label>'));
}

boot();
