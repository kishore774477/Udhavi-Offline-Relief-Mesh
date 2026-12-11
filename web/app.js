// Free-text notes are rendered via innerHTML -- escaped first. See
// Aria (Day 21) onward for why this matters even for content this
// device's own user typed.
function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const AREAS = ['Velachery', 'Tambaram', 'Chromepet', 'Adyar', 'Mylapore', 'Pallikaranai', 'Perungudi', 'Saidapet'];
const AREA_COORDS = {
  Velachery: [280, 190], Tambaram: [120, 220], Chromepet: [160, 180], Adyar: [320, 110],
  Mylapore: [340, 70], Pallikaranai: [250, 150], Perungudi: [300, 150], Saidapet: [200, 90],
};
const ROOM_ID = 'udhavi-demo-room';

const nodeId = `node-${Math.random().toString(36).slice(2, 8)}`;
const crdtNode = new CRDTNode(nodeId);
let peer = null;

document.getElementById('nodeIdLabel').textContent = nodeId;

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

// --- network status banner (reacts to real browser online/offline events) ---
function renderNetBanner() {
  const banner = document.getElementById('netBanner');
  if (navigator.onLine) {
    banner.textContent = 'Online';
    banner.className = 'net-banner online';
  } else {
    banner.textContent = 'Offline — requests still save locally and will sync when a peer connects';
    banner.className = 'net-banner offline';
  }
}
window.addEventListener('online', renderNetBanner);
window.addEventListener('offline', renderNetBanner);
renderNetBanner();

// --- relief board: form, table, map ---
function populateAreaSelect() {
  document.getElementById('fArea').innerHTML = AREAS.map((a) => `<option value="${a}">${a}</option>`).join('');
}
populateAreaSelect();

function addRequest() {
  const area = document.getElementById('fArea').value;
  const resource_type = document.getElementById('fResource').value;
  const medical_urgency = Number(document.getElementById('fUrgency').value);
  const people_affected = Math.max(1, Number(document.getElementById('fPeople').value) || 1);
  const notes = document.getElementById('fNotes').value;

  crdtNode.createRecord('request', {
    area, resource_type, medical_urgency, people_affected, notes,
    status: 'open', hours_since_request: 0, created_by: nodeId,
  });
  document.getElementById('fNotes').value = '';
  renderBoard();
  syncToPeer();
}

function renderBoard() {
  const state = crdtNode.materialize();
  const rows = Object.entries(state).filter(([, r]) => r.record_type === 'request');

  const scored = rows.map(([id, r]) => ({ id, ...r, ...computePriority(r) }));
  scored.sort((a, b) => b.score - a.score);

  const tbody = document.querySelector('#requestTable tbody');
  tbody.innerHTML = scored.map((r) => `
    <tr>
      <td class="tier-${r.tier}">${r.score} (${r.tier})</td>
      <td>${escapeHtml(r.area || '')}</td>
      <td>${escapeHtml(r.resource_type || '')}</td>
      <td>${escapeHtml(String(r.people_affected || ''))}</td>
      <td>${escapeHtml(r.status || '')}</td>
      <td>${escapeHtml(r.notes || '')}</td>
    </tr>
  `).join('') || '<tr><td colspan="6">No requests logged yet.</td></tr>';

  renderMap(scored);
}

function renderMap(scored) {
  const svg = document.getElementById('mapSvg');
  const dots = Object.entries(AREA_COORDS).map(([area, [x, y]]) => {
    const label = `<text x="${x}" y="${y - 10}" class="map-dot-label" text-anchor="middle">${escapeHtml(area)}</text>`;
    return `<circle cx="${x}" cy="${y}" r="3" fill="#2d3846" />${label}`;
  }).join('');

  const markers = scored.map((r, i) => {
    const base = AREA_COORDS[r.area] || [210, 130];
    const jitterX = ((i % 5) - 2) * 6;
    const jitterY = (Math.floor(i / 5) % 5 - 2) * 6;
    const color = { critical: '#e8613d', high: '#e8a33d', medium: '#e8d23d', low: '#8a96a3' }[r.tier];
    return `<circle cx="${base[0] + jitterX}" cy="${base[1] + jitterY}" r="5" fill="${color}" stroke="#0f1419" stroke-width="1"><title>${escapeHtml(r.area)}: ${escapeHtml(r.resource_type)} (${r.score})</title></circle>`;
  }).join('');

  svg.innerHTML = dots + markers;
}

document.getElementById('btnAddRequest').addEventListener('click', addRequest);

// --- WebRTC peer sync ---
function syncToPeer() {
  if (peer) peer.send({ type: 'crdt-sync', map: crdtNode.map });
}

document.getElementById('btnOpenPeer').addEventListener('click', () => {
  window.open(window.location.href, '_blank');
});

document.getElementById('btnConnect').addEventListener('click', () => {
  if (peer) return;
  const statusEl = document.getElementById('peerStatus');
  statusEl.textContent = 'looking for a peer…';
  peer = new MeshPeer(nodeId, ROOM_ID, {
    onData: (payload) => {
      if (payload.type === 'crdt-sync') {
        crdtNode.mergeFrom(payload.map);
        renderBoard();
      }
    },
    onStateChange: (state) => {
      statusEl.textContent = `peer connection: ${state}`;
      if (state === 'datachannel-open') syncToPeer();
    },
  });
});

// --- verification tab ---
document.getElementById('btnVerifyCrdt').addEventListener('click', async () => {
  const out = document.getElementById('crdtVerifyOut');
  out.innerHTML = '<p class="hint">Running…</p>';
  const data = await (await fetch('/api/crdt/verify?trials=200')).json();
  out.innerHTML = `
    <div class="metric-row">
      <div class="metric ${data.commutative_passed === data.trials ? 'good' : 'bad'}"><div class="v">${data.commutative_passed}/${data.trials}</div><div class="k">commutative</div></div>
      <div class="metric ${data.associative_passed === data.trials ? 'good' : 'bad'}"><div class="v">${data.associative_passed}/${data.trials}</div><div class="k">associative</div></div>
      <div class="metric ${data.idempotent_passed === data.trials ? 'good' : 'bad'}"><div class="v">${data.idempotent_passed}/${data.trials}</div><div class="k">idempotent</div></div>
    </div>
    <p class="hint">${data.all_passed ? 'All three CRDT laws held across every randomized trial.' : 'A counterexample was found -- see server logs.'}</p>
  `;
});

document.getElementById('btnTriageSweep').addEventListener('click', async () => {
  const out = document.getElementById('triageSweepOut');
  out.innerHTML = '<p class="hint">Running…</p>';
  const data = await (await fetch('/api/triage/sweep?n=200')).json();
  const tiers = data.tier_counts;
  out.innerHTML = `
    <div class="metric-row">
      <div class="metric bad"><div class="v">${tiers.critical}</div><div class="k">critical</div></div>
      <div class="metric"><div class="v">${tiers.high}</div><div class="k">high</div></div>
      <div class="metric"><div class="v">${tiers.medium}</div><div class="k">medium</div></div>
      <div class="metric good"><div class="v">${tiers.low}</div><div class="k">low</div></div>
    </div>
    <p class="hint">Ordering check: ${data.ordering_check.held}/${data.ordering_check.comparisons} comparisons held
      (${data.ordering_check.always_held ? 'always' : 'NOT always'}).</p>
  `;
});

// --- PWA service worker registration ---
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/web/service-worker.js').catch(() => {
    /* fine to fail in non-secure/unsupported contexts; the app still works online */
  });
}

renderBoard();
