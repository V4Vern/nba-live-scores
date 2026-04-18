const SCOREBOARD_URL = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard';
const SUMMARY_URL    = id => `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${id}`;
const REFRESH_MS = 30_000;

// Allowlisted ESPN CDN origins for image URLs
const ALLOWED_IMG_ORIGINS = ['https://a.espncdn.com', 'https://espncdn.com'];

let allEvents = [];
let activeFilter = 'all';

// ── Security helpers ──────────────────────────────────────────────────────────

const $ = id => document.getElementById(id);

// Escapes characters that would break out of an HTML text node or attribute
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Only allow image URLs from ESPN's CDN; returns '' for anything else
function safeImgSrc(url) {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return '';
    if (!ALLOWED_IMG_ORIGINS.some(o => parsed.origin === o)) return '';
    return url;
  } catch {
    return '';
  }
}

// Event IDs must be numeric to prevent URL injection in the summary fetch
function isSafeId(id) {
  return /^\d+$/.test(String(id));
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtTime(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function fmtDate(iso) {
  return new Date(iso + 'T12:00:00').toLocaleDateString([], {
    weekday: 'long', month: 'long', day: 'numeric'
  });
}

function scoreClass(a, b) {
  if (a > b) return 'leader';
  if (a < b) return 'trailer';
  return 'even';
}

// ── Score card ─────────────────────────────────────────────────────────────────

function buildLinescoreTable(competitors) {
  const away = competitors.find(c => c.homeAway === 'away');
  const home = competitors.find(c => c.homeAway === 'home');
  if (!away?.linescores?.length) return '';

  const qs = away.linescores.map((_, i) => i < 4 ? `Q${i+1}` : `OT${i-3}`);

  const row = t => {
    const cells = t.linescores.map(l => `<td>${esc(l.value ?? '-')}</td>`).join('');
    return `<tr>
      <td class="abbr">${esc(t.team.abbreviation)}</td>
      ${cells}
      <td class="total">${esc(t.score)}</td>
    </tr>`;
  };

  return `<div class="linescore-bar">
    <table class="linescore-table">
      <thead><tr>
        <th></th>
        ${qs.map(q=>`<th>${esc(q)}</th>`).join('')}
        <th style="border-left:1px solid var(--border)">T</th>
      </tr></thead>
      <tbody>${row(away)}${row(home)}</tbody>
    </table>
  </div>`;
}

function gameCard(event) {
  if (!isSafeId(event.id)) return '';

  const comp = event.competitions[0];
  const comps = comp.competitors;
  const away = comps.find(c => c.homeAway === 'away');
  const home = comps.find(c => c.homeAway === 'home');

  const aScore = parseInt(away.score || 0);
  const hScore = parseInt(home.score || 0);
  const state  = event.status.type.state;
  const isLive = state === 'in';
  const isPost = state === 'post';
  const isScored = isLive || isPost;

  // Status pill — shortDetail is API text, must be escaped
  let pill;
  if (isLive) {
    pill = `<div class="status-pill live"><div class="live-dot"></div>${esc(event.status.type.shortDetail)}</div>`;
  } else if (isPost) {
    pill = `<div class="status-pill final">Final</div>`;
  } else {
    // fmtTime goes through the Date constructor, output is locale-formatted — still escape for safety
    pill = `<div class="status-pill pre">${esc(fmtTime(comp.date))}</div>`;
  }

  const teamRow = (team, myScore, theirScore) => {
    const cls    = isScored ? scoreClass(myScore, theirScore) : '';
    const record = team.records?.[0]?.summary ?? '';
    const logo   = safeImgSrc(team.team.logo);
    return `<div class="team-row">
      ${logo
        ? `<img class="team-logo" src="${logo}" alt="${esc(team.team.abbreviation)}" onerror="this.style.display='none'">`
        : `<div class="team-logo"></div>`}
      <div class="team-info">
        <span class="team-name">${esc(team.team.shortDisplayName)}</span>
        ${record ? `<span class="team-record">${esc(record)}</span>` : ''}
      </div>
      <span class="team-score ${esc(cls)}">${isScored ? esc(myScore) : ''}</span>
    </div>`;
  };

  const showLines = isScored && away.linescores?.length;

  return `<div class="game-card ${isLive ? 'live' : ''}" data-id="${esc(event.id)}">
    <div class="card-top">
      ${pill}
    </div>
    <div class="teams">
      ${teamRow(away, aScore, hScore)}
      ${teamRow(home, hScore, aScore)}
    </div>
    ${showLines ? buildLinescoreTable(comps) : ''}
  </div>`;
}

// ── Box score modal ────────────────────────────────────────────────────────────

function buildBoxscoreSection(teamData) {
  const { team, statistics } = teamData;
  if (!statistics?.length) return '';

  const labels  = statistics[0].labels ?? [];
  const names   = statistics[0].names  ?? [];
  const players = statistics[0].athletes ?? [];

  const want = ['MIN','FG','3PT','FT','REB','AST','STL','BLK','TO','PTS'];
  const indices   = want.map(w => names.indexOf(w)).filter(i => i >= 0);
  const colLabels = indices.map(i => labels[i] ?? names[i]);

  const logo = safeImgSrc(team.logo);
  const rows = players.map(p => {
    const stats  = p.stats ?? [];
    const picked = indices.map(i => stats[i] ?? '-');
    return statsRowPicked(p, picked, colLabels);
  }).join('');

  return `<div class="boxscore-section">
    <div class="section-header">
      ${logo ? `<img class="section-logo" src="${logo}" alt="">` : ''}
      <span class="section-title">${esc(team.displayName)}</span>
    </div>
    <div style="overflow-x:auto">
      <table class="stats-table">
        <thead><tr>
          <th style="text-align:left;min-width:130px">Player</th>
          ${colLabels.map(l => `<th>${esc(l)}</th>`).join('')}
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>`;
}

function statsRowPicked(player, picked, colLabels) {
  const isStarter = player.starter;
  const name = esc(player.athlete?.shortName ?? player.athlete?.displayName ?? '—');
  const pos  = esc(player.athlete?.position?.abbreviation ?? '');
  const min  = picked[0];

  if (!min || min === '0' || min === '--' || min === '-') {
    return `<tr class="${isStarter ? 'starter' : ''}">
      <td>${name} <span style="color:var(--muted);font-size:0.68rem">${pos}</span></td>
      <td colspan="${esc(colLabels.length)}" class="dnp">DNP</td>
    </tr>`;
  }

  const highlight = (label, val) => {
    if (label === 'PTS' && parseInt(val) >= 20) return true;
    if (label === 'REB' && parseInt(val) >= 10) return true;
    if (label === 'AST' && parseInt(val) >= 10) return true;
    return false;
  };

  return `<tr class="${isStarter ? 'starter' : ''}">
    <td>${name} <span style="color:var(--muted);font-size:0.68rem">${pos}</span></td>
    ${picked.map((v, i) => `<td class="${highlight(colLabels[i], v) ? 'stat-highlight' : ''}">${esc(v)}</td>`).join('')}
  </tr>`;
}

async function openModal(eventId) {
  if (!isSafeId(eventId)) return;

  const overlay = $('modal-overlay');
  const content = $('modal-content');
  overlay.classList.remove('hidden');

  content.innerHTML = `<div style="clear:both"></div>
    <div class="modal-loading">
      <div class="spinner"></div>
      <span>Loading box score…</span>
    </div>`;

  try {
    const summaryRes = await fetch(SUMMARY_URL(eventId));
    const data = await summaryRes.json();

    const header = data.header;
    const comps  = header.competitions[0].competitors;
    const away   = comps.find(c => c.homeAway === 'away');
    const home   = comps.find(c => c.homeAway === 'home');
    const aScore = parseInt(away.score ?? 0);
    const hScore = parseInt(home.score ?? 0);
    const state  = header.competitions[0].status.type.state;
    const detail = header.competitions[0].status.type.shortDetail;
    const isScored = state === 'in' || state === 'post';

    const teamLogo = t => {
      const src = safeImgSrc(t.team?.logo);
      return src
        ? `<img class="modal-logo" src="${src}" alt="">`
        : '<div class="modal-logo"></div>';
    };

    const hero = `<div class="modal-hero">
      <div class="modal-team">
        ${teamLogo(away)}
        <span class="modal-team-name">${esc(away.team?.shortDisplayName ?? '')}</span>
      </div>
      <div class="modal-score-wrap">
        <div class="modal-scores">
          <span class="modal-score ${isScored ? scoreClass(aScore,hScore) : ''}">${isScored ? esc(aScore) : ''}</span>
          <span class="modal-dash">–</span>
          <span class="modal-score ${isScored ? scoreClass(hScore,aScore) : ''}">${isScored ? esc(hScore) : ''}</span>
        </div>
        <div class="modal-status">${esc(detail)}</div>
      </div>
      <div class="modal-team">
        ${teamLogo(home)}
        <span class="modal-team-name">${esc(home.team?.shortDisplayName ?? '')}</span>
      </div>
    </div>`;

    const boxscore = data.boxscore?.players ?? [];
    const sections = boxscore.map(buildBoxscoreSection).join('');

    content.innerHTML = `<div style="clear:both"></div>${hero}${sections || '<div class="modal-loading" style="padding:3rem"><span style="color:var(--muted)">Box score not yet available</span></div>'}`;
  } catch {
    content.innerHTML = `<div class="modal-loading" style="padding:3rem">
      <span style="color:var(--muted)">Failed to load box score. Please try again.</span>
    </div>`;
  }
}

// ── Filters ───────────────────────────────────────────────────────────────────

const VALID_FILTERS = new Set(['all', 'in', 'pre', 'post']);

document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const f = btn.dataset.filter;
    if (!VALID_FILTERS.has(f)) return;
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeFilter = f;
    renderBoard();
  });
});

function renderBoard() {
  const board = $('scoreboard');
  const filtered = activeFilter === 'all'
    ? allEvents
    : allEvents.filter(e => e.status.type.state === activeFilter);

  if (filtered.length === 0) {
    const label = activeFilter === 'in' ? 'live' : activeFilter === 'pre' ? 'upcoming' : 'finished';
    board.innerHTML = `<div class="empty">
      <h2>No games</h2>
      <p>${activeFilter === 'all' ? 'No games scheduled today.' : `No ${label} games right now.`}</p>
    </div>`;
    return;
  }

  const order = { in: 0, pre: 1, post: 2 };
  const sorted = [...filtered].sort((a, b) =>
    (order[a.status.type.state] ?? 9) - (order[b.status.type.state] ?? 9)
  );

  board.innerHTML = sorted.map(gameCard).join('');

  board.querySelectorAll('.game-card').forEach(card => {
    card.addEventListener('click', () => openModal(card.dataset.id));
  });
}

// ── Modal close ───────────────────────────────────────────────────────────────

$('modal-close').addEventListener('click', () => {
  $('modal-overlay').classList.add('hidden');
});

$('modal-overlay').addEventListener('click', e => {
  if (e.target === $('modal-overlay')) $('modal-overlay').classList.add('hidden');
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') $('modal-overlay').classList.add('hidden');
});

// ── Fetch & refresh ───────────────────────────────────────────────────────────

function renderSkeletons() {
  return Array.from({ length: 6 }, () => `
    <div class="skeleton">
      <div class="skel" style="width:30%;height:10px;margin-bottom:1.2rem"></div>
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:0.9rem">
        <div class="skel" style="width:44px;height:44px;border-radius:50%"></div>
        <div style="flex:1"><div class="skel" style="height:12px;width:60%;margin-bottom:6px"></div><div class="skel" style="height:9px;width:30%"></div></div>
        <div class="skel" style="width:44px;height:28px"></div>
      </div>
      <div style="display:flex;align-items:center;gap:12px">
        <div class="skel" style="width:44px;height:44px;border-radius:50%"></div>
        <div style="flex:1"><div class="skel" style="height:12px;width:60%;margin-bottom:6px"></div><div class="skel" style="height:9px;width:30%"></div></div>
        <div class="skel" style="width:44px;height:28px"></div>
      </div>
    </div>
  `).join('');
}

async function fetchAndRender() {
  try {
    const res  = await fetch(SCOREBOARD_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    allEvents = data.events ?? [];

    if (data.day?.date) {
      $('date-label').textContent = fmtDate(data.day.date);
    }

    renderBoard();

    const live = allEvents.filter(e => e.status.type.state === 'in').length;
    $('last-updated').textContent = live
      ? `${live} game${live > 1 ? 's' : ''} live · refreshes every 30s`
      : `Updated ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}`;
  } catch {
    $('scoreboard').innerHTML = `<div class="empty"><h2>Error</h2><p>Could not load scores. Check your connection.</p></div>`;
    $('last-updated').textContent = 'Failed to load';
  }
}

// Init
$('scoreboard').innerHTML = renderSkeletons();
fetchAndRender();
setInterval(fetchAndRender, REFRESH_MS);
