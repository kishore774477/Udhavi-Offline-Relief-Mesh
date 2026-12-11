# Udhavi — Offline-First Disaster Relief Mesh

**Day 27 of 30** — Week 4 (Next-Gen Software Engineering). A PWA for relief volunteers that keeps
working with no internet: requests sync peer-to-peer over a real WebRTC data channel when two devices
meet, merged by a CRDT so it never matters which device synced first, with triage priority computed
entirely on-device. Inspired by the Chennai floods.

Open: http://127.0.0.1:8360 · API docs: http://127.0.0.1:8360/docs

## What makes it different

| | A typical "offline sync" demo | Udhavi |
|---|---|---|
| Conflict resolution | "Last write wins" by arrival order, which depends on who synced first | A Last-Write-Wins Map CRDT keyed by a Hybrid-Logical-Clock-style timestamp — provably commutative, associative and idempotent, verified by a randomized sweep (not assumed) |
| "Peer sync" | Often a stand-in / described, not built | A real `RTCPeerConnection` + `RTCDataChannel` between two browser tabs; BroadcastChannel only carries the SDP/ICE signaling handshake, standing in for a signaling server this single-machine demo doesn't have |
| "AI triage" | A trained/opaque model | A deterministic, fully-explainable weighted score — a coordinator can see exactly why one request outranks another |
| Offline claim | Asserted | A real `manifest.json` + `service-worker.js` caching the app shell — the app actually still loads with devtools' Offline throttling on |

## What you build (per the plan card)

- `udhavi/crdt.py` — a Last-Write-Wins Map CRDT: `Node`, `merge()`, `materialize()`.
- `udhavi/triage.py` — the deterministic triage scorer, mirrored exactly in `web/triage.js` so it runs
  fully client-side.
- `udhavi/evaluate.py` — the randomized CRDT-law sweep and the triage ordering sweep.
- `web/crdt.js` — the browser-side CRDT, structurally identical to `udhavi/crdt.py`.
- `web/signaling.js` / `web/webrtc_peer.js` — BroadcastChannel-based signaling plus a real
  `RTCPeerConnection`/`RTCDataChannel` pair between two tabs.
- `web/service-worker.js` / `web/manifest.json` — real PWA offline caching and installability metadata.

## Quickstart

```powershell
start.bat
```
or
```powershell
cd "Udhavi-Offline-Relief-Mesh"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python run.py
```

**Try the real peer sync**: click "Open a second device (new tab)", then click "Connect to peer" in
*both* tabs. Add a request in one tab — it appears in the other over the actual WebRTC data channel,
not a page reload or a shared backend call.

## Run the tests

```powershell
python -m pytest -q
```
26 tests covering the CRDT (conflict resolution on a hand-constructed concurrent-edit scenario, plus
commutativity/associativity/idempotency as explicit unit tests), the triage scorer's weighting and
clamping, the randomized CRDT-law sweep and triage ordering sweep, and the API — including that
`service-worker.js` and `manifest.json` are actually served.

## What this project found, including the parts that were less clean than hoped

- **A real bug only showed up during live two-tab testing, not in any unit test**: `RTCIceCandidate`
  objects aren't structured-cloneable through `BroadcastChannel.postMessage` in this browser, so every
  ICE candidate silently failed to reach the other tab with an uncaught `DataCloneError`. Fixed by
  sending `candidate.toJSON()` (a plain object) instead of the candidate instance itself —
  `addIceCandidate()` accepts either. No pytest test could have caught this; it only surfaced by
  actually opening two tabs and watching the connection fail to progress past "looking for a peer."
- **CRDT correctness is verified by randomized testing, not just three unit tests.**
  `crdt_property_sweep()` builds 200 trios of simulated devices, each with its own independent
  20-edit history, and checks `merge(A,B) == merge(B,A)`, `merge(merge(A,B),C) == merge(A,merge(B,C))`,
  and `merge(A,A) == A` for every trio — 200/200/200 passed, not "it looked right on the one example in
  the README."
- **An uncomfortable, useful fact surfaced while designing the merge rule**: because timestamps are
  `(physical_ms, node_id, counter)` tuples, a tie on `physical_ms` (very plausible with millisecond
  resolution and two devices editing in the same moment) is broken by comparing `node_id` strings —
  meaning which edit "wins" on an exact-millisecond tie depends on an arbitrary string comparison, not
  on which edit a human would consider more authoritative. That's a real, known property of LWW CRDTs
  (not a bug here), and it's the honest reason this family of CRDT is a poor fit for data where "which
  edit wins" needs to reflect real-world authority rather than an arbitrary deterministic tiebreak.
- **Only the Python CRDT has randomized property verification in this build — `web/crdt.js` is the
  same documented algorithm, checked by inspection, not by a cross-language test harness.** Building
  one would mean running the JS merge logic from Python (via a JS runtime) or vice versa; this build
  doesn't do that, so the browser implementation's correctness rests on the two files visibly
  implementing the same five-line rule, not on a shared test suite.
- **WebRTC without a STUN server works here specifically because both peers are on 127.0.0.1.** ICE
  host candidates alone are sufficient for same-machine loopback connections; this would not work
  across two separate physical devices on different networks without a STUN/TURN server, which this
  demo deliberately doesn't stand up.

## Limitations

- **The "map" is a schematic SVG scatter plot with fixed, made-up coordinates for 8 real Chennai
  locality names — not a real geographic map.** No tile library, no real lat/lng.
- **The WebRTC signaling via BroadcastChannel only works between tabs of the same browser on the same
  machine.** A real deployment needs an actual signaling server (even a tiny one) to connect devices
  that aren't same-origin tabs.
- **The CRDT has no tombstones** — there's no way to truly *delete* a record, only overwrite its fields;
  a real relief app would need deletion to eventually stop syncing resolved requests forever.
- **The triage score is a fixed weighted formula, not learned from outcomes** — consistent with every
  other auditable "AI model" in this series, but it means the weights (medical=40, urgency×15, etc.)
  are a reasoned starting point, not validated against real relief-response data.
