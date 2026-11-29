/* app.js – Main application controller. KJV Study PWA v7.0.47
Client-side only. Personal data never leaves the device.
Highlight system: solid background fills + mandatory pure black/white contrast text.
*/
import { initNameVariants, findGroupFor, otherSpellings, addSpelling, removeSpelling, allGroups } from './name-variants.js';

import * as storage from './storage.js';
import * as bible from './bible.js';
import * as analyze from './analyze.js';
import { getChapterContext } from './context-data.js';
import { buildThenKindNow } from './then-kind-now.js';
import * as gloss from './kjv-glossary.js';
import * as subj from './subject-lists.js';
import { suggestSubjectHeadings, getSubjectHeading, formatSubjectRef } from './subject-aliases.js';
import { lookupPackTopics, packTopicCount } from './topics-search.js';
import * as precision from './precision.js';
import { getLiteraryStructure } from './literary-structures.js';
import { createFocusedSearch } from './focused-search.js';
import * as hl from './search-highlight.js';

// ---------- App version (keep in lockstep with sw.js CACHE_NAME and version.json) ----------
const APP_VERSION = '7.0.47';
const THEO_API = 'https://bible.helloao.org/api/d/theographic';
let theoPlacesIndex = null;
let theoPlacesIndexPromise = null;

function theoFetchJson(url) {
  return fetch(url, { cache: 'default' }).then((r) => {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  });
}

function loadTheoPlacesIndex() {
  if (theoPlacesIndex) return Promise.resolve(theoPlacesIndex);
  if (theoPlacesIndexPromise) return theoPlacesIndexPromise;
  theoPlacesIndexPromise = theoFetchJson(THEO_API + '/places.json')
    .then((data) => {
      theoPlacesIndex = Array.isArray(data.places) ? data.places : [];
      return theoPlacesIndex;
    })
    .catch((err) => {
      theoPlacesIndexPromise = null;
      throw err;
    });
  return theoPlacesIndexPromise;
}

function formatPlaceRef(ref) {
  if (!ref) return '';
  const book = ref.book || '';
  const ch = ref.chapter != null ? ref.chapter : '';
  const v = ref.verse != null ? ref.verse : '';
  return v ? book + ' ' + ch + ':' + v : book + ' ' + ch;
}

function placeDisplayName(p) {
  return (p && (p.kjvName || p.name)) || 'Place';
}

function placeCoords(p) {
  const lat = Number(p && p.latitude);
  const lon = Number(p && p.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

function haversineMiles(a, b) {
  const R = 3958.7613;
  const rad = (d) => d * Math.PI / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const s = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

function formatMilesKm(miles) {
  const km = miles * 1.609344;
  const mTxt = miles >= 10 ? miles.toFixed(0) : miles.toFixed(1);
  const kTxt = km >= 10 ? km.toFixed(0) : km.toFixed(1);
  return mTxt + ' mi / ' + kTxt + ' km';
}

function walkEstimate(miles) {
  if (miles < 8) return 'under 1 day on foot';
  const d = Math.max(1, Math.round(miles / 18));
  return '~' + d + (d === 1 ? ' day' : ' days') + ' on foot';
}

function sameMapPoint(a, b) {
  return Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lon - b.lon) < 0.01;
}

function placeNameKey(s) {
  return String(s || '').toLowerCase().replace(/[^a-z]/g, '').replace(/h$/, '');
}

function chapterRegionPhrases(bookId, chapter) {
  const re = /\b(?:mount|land of(?: the)?|city of)\s+([A-Za-z][A-Za-z'-]+)/gi;
  const out = [];
  const seen = new Set();
  let empty = 0;
  for (let v = 1; v <= 90; v++) {
    const text = bible.getVerseText(books, bookId, chapter, v);
    if (!text) {
      empty += 1;
      if (empty >= 2 && v > 2) break;
      continue;
    }
    empty = 0;
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      const label = m[0].replace(/\s+/g, ' ');
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ label, verse: v, name: m[1] });
    }
  }
  return out;
}


async function placesMentionedInChapter(bookId, chapter) {
  const index = await loadTheoPlacesIndex().catch(() => []);
  if (!index || !index.length) return [];
  const byKey = new Map();
  index.forEach((p) => {
    const names = [p.kjvName, p.name, p.id].filter(Boolean);
    names.forEach((n) => {
      const k = placeNameKey(n);
      if (k && k.length >= 4 && !byKey.has(k)) byKey.set(k, p);
    });
  });
  const found = new Map();
  let empty = 0;
  const candidates = [];
  byKey.forEach((p, k) => {
    const display = placeDisplayName(p);
    if (display && display.length >= 4) candidates.push({ key: k, p, display: display.toLowerCase() });
  });
  for (let v = 1; v <= 90; v++) {
    const text = bible.getVerseText(books, bookId, chapter, v);
    if (!text) {
      empty += 1;
      if (empty >= 2 && v > 2) break;
      continue;
    }
    empty = 0;
    const lower = text.toLowerCase();
    for (const c of candidates) {
      if (lower.includes(c.display)) {
        const id = c.p.id || c.key;
        if (!found.has(id)) {
          found.set(id, {
            id: c.p.id,
            name: c.p.name,
            kjvName: c.p.kjvName,
            featureType: c.p.featureType,
            verses: [v],
            latitude: c.p.latitude,
            longitude: c.p.longitude
          });
        } else {
          const existing = found.get(id);
          if (!existing.verses.includes(v)) existing.verses.push(v);
        }
      }
    }
  }
  return Array.from(found.values());
}

function chapterWalkHtml(places) {
  const ordered = (places || []).slice().sort((a, b) => {
    const av = (a.verses && a.verses[0]) || 0;
    const bv = (b.verses && b.verses[0]) || 0;
    return av - bv || naturalCompare(placeDisplayName(a), placeDisplayName(b));
  });
  if (!ordered.length) {
    return '<p class="theme-note">No named places in this chapter’s place file.</p>';
  }
  const rows = ordered.map((p) => {
    const verses = Array.isArray(p.verses) && p.verses.length ? p.verses.join(', ') : '';
    const kind = p.featureType ? ' · ' + escapeHtml(p.featureType) : '';
    const coord = placeCoords(p);
    return '<li>' + escapeHtml(placeDisplayName(p)) +
      (verses ? ' · v. ' + escapeHtml(verses) : '') +
      kind +
      (coord ? '' : ' · no coordinates') +
      '</li>';
  }).join('');
  const coords = ordered.map(placeCoords).filter(Boolean);
  let route = '';
  if (coords.length < 2) {
    route = '<p class="theme-note">Not enough coordinates to measure a walk.</p>';
  } else if (coords.every((c) => sameMapPoint(c, coords[0]))) {
    route = '<p class="theme-note">Not a measured route. These names share one map point, so a line would read 0 miles. That is not how far they walked.</p>';
  } else {
    let miles = 0;
    for (let i = 1; i < coords.length; i++) miles += haversineMiles(coords[i - 1], coords[i]);
    route = '<p class="theme-note">Straight-line legs in verse order: ' + formatMilesKm(miles) + ' · ' + walkEstimate(miles) + '. Not a road path.</p>';
  }
  const keys = new Set(ordered.map((p) => placeNameKey(placeDisplayName(p))));
  const missing = chapterRegionPhrases(currentBookId, currentChapter).filter((ph) => !keys.has(placeNameKey(ph.name)));
  const missingHtml = missing.length
    ? '<p class="theme-note">In the verse, not a separate map point: ' +
      missing.map((ph) => escapeHtml(ph.label) + ' (v. ' + ph.verse + ')').join('; ') + '.</p>'
    : '';
  return '<div class="places-walk"><p class="theme-step">Places in this chapter</p><ol class="places-walk-list">' +
    rows + '</ol>' + route + missingHtml +
    '<p class="theme-note">Tap a name for the map. Add place still measures two cities only when their coordinates differ.</p></div>';
}


const CHAPTER_PICTURES = {
  "1sa:9": {
    title: "1 Samuel 9 · donkey search",
    note: "Picture only. Gold is a usual site. Blue is a proposed district. Rings are regions, not towns. Shalishah and Shaalim are disputed. The place file puts those names on one point; that point is not used here.",
    marks: [
      { name: "Gibeah", kind: "town", role: "Home, named in 1 Samuel 10:26. Usual site: Tell el-Ful.", lat: 31.8233, lon: 35.2311, order: 1, certainty: "usual" },
      { name: "Mount Ephraim", kind: "region", role: "Hill country they passed through (v. 4). Not a town.", lat: 32.02, lon: 35.12, radius: 16000, certainty: "region" },
      { name: "Shalishah", kind: "district", role: "Proposed: Khirbet Sirisiya, the Baal-shalishah site about 15 Roman miles north of Lydda.", lat: 32.1105, lon: 35.0126, order: 2, certainty: "proposed" },
      { name: "Shaalim", kind: "district", role: "Proposed: land of Shual near Ophrah of Benjamin (et-Taiyibeh). Site disputed.", lat: 31.9533, lon: 35.2994, order: 3, certainty: "proposed" },
      { name: "Land of Benjamin", kind: "region", role: "Tribe district they passed through (v. 4). Not a town.", lat: 31.90, lon: 35.25, radius: 14000, certainty: "region" },
      { name: "Zuph", kind: "district", role: "District of Ramah. Usual site: er-Ram. Samuel’s city is in this land (v. 5–6).", lat: 31.8500, lon: 35.2317, order: 4, certainty: "usual" }
    ]
  }
};

function chapterPicture() {
  return CHAPTER_PICTURES[currentBookId + ":" + currentChapter] || null;
}

function openChapterPicture() {
  recordPlace('Places / Map', 'map', {});
  const cur = getNearestVerseKey();
  if (cur) trailPush(cur, 'map');
  const pic = chapterPicture();
  if (!pic) return;
  const stops = pic.marks.filter((m) => m.order).sort((a, b) => a.order - b.order);
  const legs = [];
  let total = 0;
  for (let i = 1; i < stops.length; i++) {
    const miles = haversineMiles(stops[i - 1], stops[i]);
    total += miles;
    legs.push(stops[i - 1].name + " → " + stops[i].name + ": " + formatMilesKm(miles));
  }
  const mileLine = "Straight line " + formatMilesKm(total) + " · " + walkEstimate(total) + ". Not a road.";
  const overlay = showOverlay(`
    <div class="places-fs">
      <div class="places-fs-bar">
        <h2 class="places-fs-title">${escapeHtml(pic.title)}</h2>
        <button type="button" class="places-fs-close" id="pic-close">Close</button>
      </div>
      <div class="places-fs-map-wrap">
        <div id="pic-map" class="places-fs-map"></div>
        <div class="pic-legend" id="pic-legend"></div>
        <div class="places-compass" aria-hidden="true">
          <span class="places-compass-n">N</span>
          <span class="places-compass-e">E</span>
          <span class="places-compass-s">S</span>
          <span class="places-compass-w">W</span>
          <span class="places-compass-needle"></span>
        </div>
      </div>
      <div class="places-fs-dist" id="pic-dist">${escapeHtml(mileLine)}</div>
      <div class="places-fs-dock">
        <button type="button" class="places-fs-notes-btn" id="pic-notes-btn">Notes</button>
        <button type="button" class="places-fs-close" id="pic-close-2">Close</button>
      </div>
      <div class="places-fs-notes" id="pic-notes" hidden></div>
    </div>
  `);
  const close = () => closeOverlay(overlay);
  const c1 = $("#pic-close", overlay);
  const c2 = $("#pic-close-2", overlay);
  if (c1) c1.onclick = close;
  if (c2) c2.onclick = close;
  const distEl = $("#pic-dist", overlay);
  const notesEl = $("#pic-notes", overlay);
  const notesBtn = $("#pic-notes-btn", overlay);
  if (notesEl) {
    notesEl.innerHTML = "<p class=\"theme-note\">" + escapeHtml(pic.note) + "</p>" +
      legs.map((line) => "<div>" + escapeHtml(line) + "</div>").join("") +
      "<p class=\"theme-note\">" + escapeHtml(mileLine) + "</p>" +
      pic.marks.map((m) => "<div><strong>" + escapeHtml(m.order ? (m.order + " " + m.name) : m.name) + "</strong> · " + escapeHtml(m.kind) + " · " + escapeHtml(m.role) + "</div>").join("");
  }
  if (notesBtn && notesEl) {
    notesBtn.onclick = () => {
      const open = notesEl.hasAttribute("hidden");
      if (open) notesEl.removeAttribute("hidden");
      else notesEl.setAttribute("hidden", "");
      notesBtn.textContent = open ? "Hide notes" : "Notes";
    };
  }
  const legend = $("#pic-legend", overlay);
  if (legend) {
    legend.innerHTML = stops.map((m) => "<div><b>" + m.order + "</b> " + escapeHtml(m.name) + "</div>").join("") +
      "<div class=\"pic-legend-key\">Gold usual · Blue proposed · Ring region</div>";
  }
  ensureLeaflet().then((L) => {
    const el = $("#pic-map", overlay);
    if (!el || !L) return;
    const map = L.map(el, { zoomControl: true, attributionControl: true }).setView([31.95, 35.15], 9);
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 19,
      attribution: "Tiles &copy; Esri"
    }).addTo(map);
    const bounds = [];
    pic.marks.forEach((m) => {
      if (m.kind === "region") {
        const circle = L.circle([m.lat, m.lon], {
          radius: m.radius || 12000,
          color: "#c9a227",
          weight: 1,
          fillColor: "#c9a227",
          fillOpacity: 0.06
        }).addTo(map);
        circle.on("click", () => { if (distEl) distEl.textContent = m.name + " · region. " + m.role; });
        return;
      }
      bounds.push([m.lat, m.lon]);
      const proposed = m.certainty === "proposed";
      const fill = proposed ? "#3d8bfd" : "#e0a100";
      const icon = L.divIcon({
        className: "pic-pin-wrap",
        html: "<span class=\"pic-pin\" style=\"background:" + fill + "\">" + m.order + "</span>",
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });
      L.marker([m.lat, m.lon], { icon: icon, title: m.name }).addTo(map)
        .on("click", () => { if (distEl) distEl.textContent = m.order + " " + m.name + " · " + m.kind + ". " + m.role; });
    });
    if (stops.length > 1) {
      L.polyline(stops.map((m) => [m.lat, m.lon]), {
        color: "#f0c14a",
        weight: 3,
        opacity: 0.9,
        dashArray: "8 6"
      }).addTo(map);
    }
    if (bounds.length) map.fitBounds(bounds, { padding: [48, 48], maxZoom: 10 });
    const size = () => map.invalidateSize();
    setTimeout(size, 50);
    setTimeout(size, 300);
  }).catch(() => {
    const el = $("#pic-map", overlay);
    if (el) el.innerHTML = "<p class=\"theme-note\" style=\"padding:1rem\">Map could not load.</p>";
  });
}

function searchTheoPlaces(all, qRaw) {
  const q = String(qRaw || '').trim().toLowerCase();
  if (q.length < 2) return [];
  return all.filter((p) => {
    const n = String(p.name || '').toLowerCase();
    const k = String(p.kjvName || '').toLowerCase();
    const id = String(p.id || '').toLowerCase();
    return n.includes(q) || k.includes(q) || id.includes(q);
  }).slice(0, 20);
}

function osmEmbedSrc(lat, lon) {
  const pad = 0.18;
  const west = lon - pad;
  const east = lon + pad;
  const south = lat - pad * 0.7;
  const north = lat + pad * 0.7;
  return 'https://www.openstreetmap.org/export/embed.html?bbox=' +
    encodeURIComponent(west + ',' + south + ',' + east + ',' + north) +
    '&layer=mapnik&marker=' + encodeURIComponent(lat + ',' + lon);
}

let leafletLoading = null;
function ensureLeaflet() {
  if (window.L && typeof window.L.map === 'function') return Promise.resolve(window.L);
  if (leafletLoading) return leafletLoading;
  leafletLoading = new Promise((resolve, reject) => {
    const cssId = 'leaflet-css';
    if (!document.getElementById(cssId)) {
      const link = document.createElement('link');
      link.id = cssId;
      link.rel = 'stylesheet';
      link.href = './leaflet.css';
      document.head.appendChild(link);
    }
    const script = document.createElement('script');
    script.src = './leaflet.js';
    script.onload = () => resolve(window.L);
    script.onerror = () => {
      leafletLoading = null;
      reject(new Error('Leaflet failed to load'));
    };
    document.head.appendChild(script);
  });
  return leafletLoading;
}

function openPlaceMapScreen(place) {
  recordPlace(place && place.name ? ('Map: ' + place.name) : 'Map', 'map', {});
  if (activeMapSession && typeof activeMapSession.close === 'function') {
    activeMapSession.close();
  }
  const isBlank = !!(place && place.blank);
  let name = isBlank ? 'New route' : placeDisplayName(place);
  let origin = isBlank ? null : placeCoords(place);
  let originIdValue = isBlank ? '' : String(place.id || name);
  let hasCoord = !!origin;
  const desc = Array.isArray(place.description) ? place.description.join(' ') : (place.description || '');
  const refs = Array.isArray(place.references) ? place.references : [];
  const shown = refs.slice(0, 40);
  const extra = refs.length > 40 ? ' +' + (refs.length - 40) + ' more' : '';
  const atlasQ = encodeURIComponent(name);
  const mapOverlay = showOverlay(`
    <div class="places-fs">
      <div class="places-fs-bar">
        <h2 class="places-fs-title" id="places-fs-title">${escapeHtml(name)}</h2>
        <button type="button" class="places-fs-close" id="places-fs-close">Close</button>
      </div>
      <div class="places-fs-map-wrap">
        <div id="places-fs-map" class="places-fs-map">${hasCoord ? '' : '<p class="theme-note" style="padding:1rem">No coordinates for this place.</p>'}</div>
        ${hasCoord ? `<div class="places-compass" aria-hidden="true">
          <span class="places-compass-n">N</span>
          <span class="places-compass-e">E</span>
          <span class="places-compass-s">S</span>
          <span class="places-compass-w">W</span>
          <span class="places-compass-needle"></span>
        </div>` : ''}
      </div>
      <div class="places-fs-dist" id="places-fs-dist" hidden></div>
      <div class="places-fs-dock places-fs-dock-main">
        <button type="button" class="places-fs-notes-btn" id="places-fs-notes-btn">Notes</button>
        <button type="button" class="places-fs-add-btn" id="places-fs-add-btn">Add place</button>
        <button type="button" class="places-fs-add-btn" id="places-fs-new-route">New route</button>
        <button type="button" class="places-fs-add-btn" id="places-fs-legs-btn">Distances</button>
        <button type="button" class="places-fs-add-btn" id="places-fs-save-img">Save image</button>
        <button type="button" class="places-fs-add-btn" id="places-fs-min-btn">Minimize</button>
        <button type="button" class="places-fs-add-btn" id="places-fs-pic-btn">Chapter picture</button>
        <button type="button" class="places-fs-close" id="places-fs-close-2">Close</button>
      </div>
      <div class="places-fs-add" id="places-fs-add" hidden>
        <p class="theme-step" id="places-fs-add-title">Add a place</p>
        <p class="theme-note">Set the start first, even if it is outside this chapter. Then add stops in order. New route keeps this army and starts another.</p>
        <div class="places-search-row">
          <input type="search" id="places-fs-q" class="places-q" placeholder="Type a name or pick below…" autocomplete="off">
          <button type="button" id="places-fs-go">Search</button>
        </div>
        <div id="places-fs-chapter" class="places-fs-chapter"></div>
        <div id="places-fs-hits"></div>
        <div id="places-fs-onmap"></div>
        <button type="button" id="places-fs-copy-route" class="places-fs-add-btn" style="margin-top:0.5rem">Copy route summary</button>
      </div>
      <div class="places-fs-notes" id="places-fs-notes" hidden>
        <p class="theme-note">${escapeHtml(place.featureType || 'Place')}${hasCoord ? ' · ' + origin.lat.toFixed(4) + ', ' + origin.lon.toFixed(4) : ''}</p>
        ${desc ? `<p class="research-note places-fs-desc">${escapeHtml(desc)}</p>` : '<p class="theme-note">No footnote text in Theographic for this place.</p>'}
        ${shown.length ? `<p class="theme-step">Verses</p><p class="research-note">${shown.map(formatPlaceRef).map(escapeHtml).join('; ')}${escapeHtml(extra)}</p>` : ''}
        <p class="places-links">
          ${hasCoord ? `<a href="https://www.openstreetmap.org/?mlat=${origin.lat}&amp;mlon=${origin.lon}#map=10/${origin.lat}/${origin.lon}" target="_blank" rel="noopener">OpenStreetMap</a> · ` : ''}
          <a href="https://www.openbible.info/geo/?q=${atlasQ}" target="_blank" rel="noopener">OpenBible atlas</a>
        </p>
      </div>
    </div>
  `);
  mapOverlay.classList.add('places-fs-overlay');
  const miniBar = document.createElement('div');
  miniBar.className = 'map-mini-bar';
  miniBar.hidden = true;
  miniBar.innerHTML = '<button type="button" class="map-mini-restore" id="map-mini-restore">Show map</button>' +
    '<span class="map-mini-label" id="map-mini-label"></span>' +
    '<button type="button" class="map-mini-close" id="map-mini-close">Close</button>';
  document.body.appendChild(miniBar);

  function sessionSummary() {
    let extraNames = [];
    try {
      if (Array.isArray(extras)) extraNames = extras.map((ex) => ex.name).filter(Boolean);
    } catch (_) {
      extraNames = [];
    }
    const parts = [name].concat(extraNames);
    return parts.join(' → ') + (extraNames.length ? ' · ' + extraNames.length + ' stop' + (extraNames.length === 1 ? '' : 's') : '');
  }

  function refreshMiniLabel() {
    const lab = miniBar.querySelector('#map-mini-label');
    if (lab) lab.textContent = sessionSummary();
  }

  function restoreMap() {
    mapOverlay.classList.remove('is-minimized');
    miniBar.hidden = true;
    setTimeout(() => {
      if (mapObj && mapObj.invalidateSize) mapObj.invalidateSize();
    }, 60);
    setTimeout(() => {
      if (mapObj && mapObj.invalidateSize) mapObj.invalidateSize();
    }, 250);
  }

  function minimizeMap() {
    mapOverlay.classList.add('is-minimized');
    refreshMiniLabel();
    miniBar.hidden = false;
  }

  function closeMap() {
    if (activeMapSession && activeMapSession.overlay === mapOverlay) activeMapSession = null;
    if (miniBar.parentNode) miniBar.parentNode.removeChild(miniBar);
    closeOverlay(mapOverlay);
  }

  activeMapSession = {
    overlay: mapOverlay,
    summary: sessionSummary,
    restore: restoreMap,
    close: closeMap,
    refreshLabel: refreshMiniLabel
  };

  mapOverlay.querySelectorAll('.places-fs-close').forEach((btn) => { btn.onclick = closeMap; });
  const minBtn = $('#places-fs-min-btn', mapOverlay);
  if (minBtn) minBtn.onclick = minimizeMap;
  const miniRestore = miniBar.querySelector('#map-mini-restore');
  const miniClose = miniBar.querySelector('#map-mini-close');
  if (miniRestore) miniRestore.onclick = restoreMap;
  if (miniClose) miniClose.onclick = closeMap;
  const miniLab = miniBar.querySelector('#map-mini-label');
  if (miniLab) miniLab.textContent = name;
  const notesBtn = $('#places-fs-notes-btn', mapOverlay);
  const notesEl = $('#places-fs-notes', mapOverlay);
  const addBtn = $('#places-fs-add-btn', mapOverlay);
  const addEl = $('#places-fs-add', mapOverlay);
  const distEl = $('#places-fs-dist', mapOverlay);
  const titleEl = $('#places-fs-title', mapOverlay);
  const qEl = $('#places-fs-q', mapOverlay);
  const hitsEl = $('#places-fs-hits', mapOverlay);
  const onMapEl = $('#places-fs-onmap', mapOverlay);
  const legsBtn = $('#places-fs-legs-btn', mapOverlay);
  let legsOpen = false;
  function setLegsOpen(open) {
    legsOpen = !!open;
    if (distEl) {
      if (legsOpen && ((extras && extras.length) || lockedRoutes.length)) distEl.removeAttribute('hidden');
      else distEl.setAttribute('hidden', '');
    }
    if (legsBtn) legsBtn.textContent = legsOpen ? 'Hide distances' : 'Distances';
  }
  if (legsBtn) legsBtn.onclick = () => setLegsOpen(!legsOpen);

  function setPanel(which) {
    if (notesEl) {
      if (which === 'notes') notesEl.removeAttribute('hidden');
      else notesEl.setAttribute('hidden', '');
    }
    if (addEl) {
      if (which === 'add') addEl.removeAttribute('hidden');
      else addEl.setAttribute('hidden', '');
    }
    if (notesBtn) notesBtn.textContent = which === 'notes' ? 'Hide notes' : 'Notes';
    if (addBtn) addBtn.textContent = which === 'add' ? 'Hide add' : 'Add place';
    if (which === 'add' && qEl) setTimeout(() => qEl.focus(), 50);
  }
  if (notesBtn) notesBtn.onclick = () => setPanel(notesEl && notesEl.hasAttribute('hidden') ? 'notes' : null);
  if (addBtn) addBtn.onclick = () => setPanel(addEl && addEl.hasAttribute('hidden') ? 'add' : null);

  // Populate one-tap chapter places for easy add
  (async function loadChapterAddList() {
    const box = $('#places-fs-chapter', mapOverlay);
    if (!box) return;
    try {
      let withCoord = [];
      try {
        const chap = await theoFetchJson(THEO_API + "/" + encodeURIComponent(bible.toApiBookCode(currentBookId)) + "/" + currentChapter + ".json");
        const places = (chap.chapter && chap.chapter.places) || [];
        withCoord = places.filter((p) => placeCoords(p));
      } catch (_) {}
      if (!withCoord.length) {
        box.innerHTML = '<p class="theme-note">No other mapped places found in this chapter.</p>';
        return;
      }
      box.innerHTML = '<p class="theme-step">From this chapter (tap to add)</p>' +
        withCoord.map((p) => {
          const label = placeDisplayName(p);
          return `<button type="button" class="place-hit" data-id="${escapeHtml(p.id)}" data-name="${escapeHtml(label)}"><strong>${escapeHtml(label)}</strong> <span>v. ${(p.verses||[]).join(',')}</span></button>`;
        }).join('');
      box.querySelectorAll('.place-hit').forEach((btn) => {
        btn.onclick = () => addById(btn.dataset.id, btn.dataset.name);
      });
    } catch (_) {
      box.innerHTML = '<p class="theme-note">Chapter list unavailable.</p>';
    }
  })();

  const copyRouteBtn = $('#places-fs-copy-route', mapOverlay);
  if (copyRouteBtn) {
    copyRouteBtn.onclick = async () => {
      const names = [name].concat(extras.map((e) => e.name));
      let miles = 0;
      const pts = [origin].concat(extras.map((e) => e.coord)).filter(Boolean);
      for (let i = 1; i < pts.length; i++) miles += haversineMiles(pts[i-1], pts[i]);
      const summary = 'Route in ' + (bible.CANONICAL_BOOKS.find(b => b.id === currentBookId) || {}).name + ' ' + currentChapter + ':\n' +
        names.map((n, i) => (i+1) + '. ' + n).join('\n') +
        (pts.length >= 2 ? '\nStraight-line total: ' + formatMilesKm(miles) + ' (not road distance).' : '');
      try {
        await navigator.clipboard.writeText(summary);
        copyRouteBtn.textContent = 'Copied';
        setTimeout(() => { copyRouteBtn.textContent = 'Copy route summary'; }, 1500);
      } catch (_) {
        prompt('Copy this route summary:', summary);
      }
    };
  }

  const picBtn = $('#places-fs-pic-btn', mapOverlay);
  if (picBtn) {
    if (!chapterPicture()) picBtn.setAttribute('hidden', '');
    else picBtn.onclick = () => openChapterPicture();
  }


  const saveImgBtn = $('#places-fs-save-img', mapOverlay);
  if (saveImgBtn) {
    saveImgBtn.onclick = async () => {
      saveImgBtn.textContent = 'Saving…';
      saveImgBtn.disabled = true;
      try {
        if (typeof html2canvas === 'undefined') {
          await new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = './html2canvas.min.js';
            s.onload = resolve;
            s.onerror = reject;
            document.head.appendChild(s);
          });
        }
        const mapEl = document.getElementById('places-fs-map');
        if (!mapEl) throw new Error('no map');
        const compass = mapEl.parentElement && mapEl.parentElement.querySelector('.places-compass');
        const legsWasOpen = legsOpen;
        setLegsOpen(false);
        if (compass) compass.style.display = 'none';
        if (mapObj && mapObj.invalidateSize) mapObj.invalidateSize();
        if (typeof fitAll === 'function') fitAll();
        await new Promise((r) => setTimeout(r, 350));
        // Hide Leaflet marker/line panes so html2canvas cannot misplace them.
        const hideSel = ['.leaflet-marker-pane', '.leaflet-tooltip-pane', '.leaflet-overlay-pane', '.leaflet-shadow-pane'];
        const hidden = [];
        hideSel.forEach((sel) => {
          mapEl.querySelectorAll(sel).forEach((el) => {
            hidden.push([el, el.style.display]);
            el.style.display = 'none';
          });
        });
        const mapCanvas = await html2canvas(mapEl, {
          useCORS: true,
          allowTaint: false,
          backgroundColor: '#d8d4c8',
          scale: 2
        });
        hidden.forEach(([el, prev]) => { el.style.display = prev; });
        if (compass) compass.style.display = '';
        if (legsWasOpen) setLegsOpen(true);
        const blocks = routeBlocks();
        if (!blocks.length) throw new Error('no route');
        const legendLines = [];
        blocks.forEach((rt) => {
          legendLines.push(rt.name);
          rt.stops.forEach((s, i) => legendLines.push('  ' + (i + 1) + '. ' + s.name));
        });
        const legendH = Math.max(64, 28 + legendLines.length * 32);
        const out = document.createElement('canvas');
        out.width = mapCanvas.width;
        out.height = mapCanvas.height + legendH;
        const ctx = out.getContext('2d');
        ctx.fillStyle = '#0f1724';
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(mapCanvas, 0, 0);
        const scale = mapCanvas.width / Math.max(1, mapEl.clientWidth || mapCanvas.width);
        function pt(coord) {
          if (!mapObj || !coord) return null;
          const p = mapObj.latLngToContainerPoint([coord.lat, coord.lon]);
          return { x: p.x * scale, y: p.y * scale };
        }
        blocks.forEach((rt) => {
          const drawn = rt.stops.map((s) => pt(s.coord)).filter(Boolean);
          if (drawn.length >= 2) {
            ctx.beginPath();
            ctx.strokeStyle = rt.color || '#2a6f97';
            ctx.lineWidth = 6;
            ctx.lineJoin = 'round';
            ctx.lineCap = 'round';
            drawn.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
            ctx.stroke();
          }
          drawn.forEach((p, i) => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, i === 0 ? 18 : 15, 0, Math.PI * 2);
            ctx.fillStyle = rt.color || '#4a9fd8';
            ctx.fill();
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#111';
            ctx.stroke();
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 18px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(i + 1), p.x, p.y + 1);
          });
        });
        ctx.fillStyle = '#e8e4d8';
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        legendLines.forEach((line, i) => {
          ctx.fillText(line, 28, mapCanvas.height + 36 + i * 32);
        });
        out.toBlob(async (blob) => {
          if (!blob) throw new Error('blob failed');
          const filename = (name || 'map').replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '-map.png';
          // Prefer clipboard on Chromebook / Chrome
          try {
            if (navigator.clipboard && window.ClipboardItem) {
              await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
              saveImgBtn.textContent = 'Copied to clipboard';
              setTimeout(() => { saveImgBtn.textContent = 'Save image'; saveImgBtn.disabled = false; }, 2000);
              return;
            }
          } catch (_) {}
          // Fallback download
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 100);
          saveImgBtn.textContent = 'Downloaded';
          setTimeout(() => { saveImgBtn.textContent = 'Save image'; saveImgBtn.disabled = false; }, 2000);
        }, 'image/png');
      } catch (err) {
        saveImgBtn.textContent = 'Failed — try again';
        setTimeout(() => { saveImgBtn.textContent = 'Save image'; saveImgBtn.disabled = false; }, 2500);
        console.error(err);
      }
    };
  }

  const extras = [];
  const lockedRoutes = [];
  const routeColors = ['#c62828', '#1565c0', '#c9a227', '#2e7d32', '#6a1b9a'];
  let mapObj = null;
  let lineLayer = null;
  const MAX_EXTRAS = 12;

  function originId() {
    return String(originIdValue || name || '');
  }

  function routeBlocks() {
    const blocks = lockedRoutes.map((rt) => ({ name: rt.name, color: rt.color, stops: rt.stops.slice() }));
    if (origin) {
      blocks.push({
        name: name || 'Current',
        color: '#2a6f97',
        stops: [{ id: originIdValue, name: name, coord: origin }].concat(extras.map((ex) => ({ id: ex.id, name: ex.name, coord: ex.coord })))
      });
    }
    return blocks;
  }
  function paintRouteNotes() {
    const host = $('#places-fs-route-notes', mapOverlay);
    if (!host) return;
    const blocks = routeBlocks();
    if (!blocks.length) {
      host.innerHTML = '<p class="theme-note">No route yet. Set a start, then add stops in order.</p>';
      return;
    }
    host.innerHTML = blocks.map((rt) => {
      let total = 0;
      const lines = rt.stops.map((s, i) => {
        if (i) total += haversineMiles(rt.stops[i - 1].coord, s.coord);
        return '<div>' + (i + 1) + '. ' + escapeHtml(s.name) + '</div>';
      }).join('');
      const totalLine = rt.stops.length >= 2
        ? '<div style="margin-top:0.2rem;font-weight:600">Total in order: ' + formatMilesKm(total) + ' · ' + walkEstimate(total) + '</div>'
        : '';
      return '<div style="margin:0 0 0.8rem"><p class="theme-step" style="margin:0 0 0.25rem">' + escapeHtml(rt.name) + '</p>' + lines + totalLine + '</div>';
    }).join('');
  }
  function refreshChrome() {
    if (titleEl) {
      titleEl.textContent = extras.length
        ? name + ' + ' + extras.length
        : name;
    }
    if (activeMapSession && activeMapSession.overlay === mapOverlay && typeof activeMapSession.refreshLabel === 'function') {
      activeMapSession.refreshLabel();
    }
    if (onMapEl) {
      if (!extras.length) {
        onMapEl.innerHTML = `<p class="theme-note">On map: ${escapeHtml(name)} (gold). Search, then tap a result.</p>`;
      } else {
        onMapEl.innerHTML = extras.map((ex, i) => {
          const prev = i === 0 ? origin : extras[i - 1].coord;
          const miles = haversineMiles(prev, ex.coord);
          return `<div class="places-fs-onitem">
            <span>${i + 1}. ${escapeHtml(ex.name)} · ${formatMilesKm(miles)} from previous</span>
            <button type="button" class="places-fs-remove" data-i="${i}">Remove</button>
          </div>`;
        }).join('');
        onMapEl.querySelectorAll('.places-fs-remove').forEach((btn) => {
          btn.onclick = () => removeExtra(Number(btn.dataset.i));
        });
      }
    }
    if (distEl) {
      const blocks = routeBlocks();
      if (!blocks.length) {
        distEl.setAttribute('hidden', '');
        distEl.textContent = '';
      } else {
        if (legsOpen) distEl.removeAttribute('hidden');
        else distEl.setAttribute('hidden', '');
        distEl.innerHTML = blocks.map((rt) => {
          let total = 0;
          const legs = [];
          for (let i = 1; i < rt.stops.length; i++) {
            const miles = haversineMiles(rt.stops[i - 1].coord, rt.stops[i].coord);
            total += miles;
            legs.push('<div>' + i + '. ' + escapeHtml(rt.stops[i - 1].name) + ' → ' + escapeHtml(rt.stops[i].name) + ': ' + formatMilesKm(miles) + ' · ' + walkEstimate(miles) + '</div>');
          }
          const totalLine = rt.stops.length >= 2
            ? '<div style="margin-top:0.2rem;font-weight:600">Total in order: ' + formatMilesKm(total) + ' · ' + walkEstimate(total) + '</div>'
            : '<div>Start only.</div>';
          return '<div style="margin:0.35rem 0 0.55rem"><strong>' + escapeHtml(rt.name) + '</strong>' + legs.join('') + totalLine + '</div>';
        }).join('');
      }
    }
    paintRouteNotes();
  }

  function fitAll() {
    if (!mapObj || !window.L) return;
    const pts = [];
    lockedRoutes.forEach((rt) => rt.stops.forEach((s) => pts.push([s.coord.lat, s.coord.lon])));
    if (origin) pts.push([origin.lat, origin.lon]);
    extras.forEach((ex) => pts.push([ex.coord.lat, ex.coord.lon]));
    if (!pts.length) { mapObj.setView([31.5, 35.1], 8); return; }
    if (pts.length === 1) mapObj.setView(pts[0], 11);
    else mapObj.fitBounds(pts, { padding: [48, 48], maxZoom: 12 });
  }

  function redrawLines() {
    if (!mapObj || !window.L) return;
    if (lineLayer) {
      mapObj.removeLayer(lineLayer);
      lineLayer = null;
    }
    if (!origin || !extras.length) return;
    lineLayer = window.L.layerGroup();
    const path = [[origin.lat, origin.lon]].concat(extras.map((ex) => [ex.coord.lat, ex.coord.lon]));
    if (path.length >= 2) {
      window.L.polyline(path, {
        color: '#2a6f97',
        weight: 4,
        opacity: 0.9
      }).addTo(lineLayer);
    }
    lineLayer.addTo(mapObj);
  }

  const routeMarkers = [];
  const tipDirs = ['right', 'left', 'top', 'bottom'];
  function markerLabel(index, full) {
    return full ? ((index + 1) + ' ' + routeMarkers[index].name) : String(index + 1);
  }
  function relabelMarkers(full) {
    routeMarkers.forEach((m, i) => {
      if (m.marker && m.marker.setTooltipContent) m.marker.setTooltipContent(markerLabel(i, full));
    });
  }
  function addMarker(L, coord, label, gold) {
    const index = routeMarkers.length;
    const marker = L.circleMarker([coord.lat, coord.lon], {
      radius: gold ? 13 : 11,
      color: gold ? '#8a6d12' : '#1d4f70',
      weight: 3,
      fillColor: gold ? '#c9a227' : '#4a9fd8',
      fillOpacity: 1
    }).addTo(mapObj);
    marker.bindTooltip(String(index + 1), {
      permanent: true,
      direction: tipDirs[index % tipDirs.length],
      offset: [12, 0],
      className: gold ? 'place-en-label' : 'place-en-label place-en-label-alt',
      opacity: 1
    });
    if (gold) marker.on('click', () => setPanel('notes'));
    routeMarkers.push({ marker, name: label, gold });
    relabelMarkers(false);
    return marker;
  }

  function removeExtra(i) {
    const ex = extras[i];
    if (!ex) return;
    if (ex.marker && mapObj) mapObj.removeLayer(ex.marker);
    extras.splice(i, 1);
    redrawLines();
    refreshChrome();
    fitAll();
  }

  let lockedLayer = null;
  function drawLocked() {
    if (!mapObj || !window.L) return;
    if (lockedLayer) { mapObj.removeLayer(lockedLayer); lockedLayer = null; }
    if (!lockedRoutes.length) return;
    lockedLayer = window.L.layerGroup();
    lockedRoutes.forEach((rt) => {
      const path = rt.stops.map((s) => [s.coord.lat, s.coord.lon]);
      if (path.length >= 2) {
        window.L.polyline(path, { color: rt.color, weight: 4, opacity: 0.9 }).addTo(lockedLayer);
      }
      rt.stops.forEach((s, i) => {
        const m = window.L.circleMarker([s.coord.lat, s.coord.lon], {
          radius: i === 0 ? 11 : 9,
          color: rt.color,
          weight: 2,
          fillColor: rt.color,
          fillOpacity: 0.85
        }).addTo(lockedLayer);
        m.bindTooltip(rt.name + ' ' + (i + 1), { permanent: true, direction: 'right', offset: [10, 0], className: 'place-en-label' });
      });
    });
    lockedLayer.addTo(mapObj);
  }
  function lockCurrentRoute() {
    if (!origin) {
      showAppStatus('Set a start before starting another route.', 'fail');
      return;
    }
    const suggested = ['Saul', 'Philistines', 'David', 'Route'][lockedRoutes.length] || ('Route ' + (lockedRoutes.length + 1));
    const label = prompt('Name this route (one army):', suggested);
    if (!label) return;
    const stops = [{ id: originIdValue, name: name, coord: origin }].concat(extras.map((ex) => ({ id: ex.id, name: ex.name, coord: ex.coord })));
    lockedRoutes.push({ name: label.trim() || suggested, color: routeColors[lockedRoutes.length % routeColors.length], stops });
    extras.forEach((ex) => { if (ex.marker && mapObj) mapObj.removeLayer(ex.marker); });
    extras.length = 0;
    routeMarkers.forEach((m) => { if (m.marker && mapObj) mapObj.removeLayer(m.marker); });
    routeMarkers.length = 0;
    origin = null;
    originIdValue = '';
    name = 'New route';
    hasCoord = false;
    drawLocked();
    redrawLines();
    refreshChrome();
    if (titleEl) titleEl.textContent = 'New route';
    showAppStatus(label.trim() + ' kept. Set the next army’s start.', 'ok');
  }
  const newRouteBtn = $('#places-fs-new-route', mapOverlay);
  if (newRouteBtn) newRouteBtn.onclick = lockCurrentRoute;

  async function addById(placeId, fallbackName) {
    if (origin && String(placeId) === originId()) return;
    if (extras.some((ex) => String(ex.id) === String(placeId))) return;
    if (extras.length >= MAX_EXTRAS) {
      if (hitsEl) hitsEl.innerHTML = `<p class="theme-note">Twelve added places is the limit. Remove one first.</p>`;
      return;
    }
    if (hitsEl) hitsEl.innerHTML = `<p class="theme-note">Adding ${escapeHtml(fallbackName || placeId)}…</p>`;
    try {
      const data = await theoFetchJson(THEO_API + '/places/' + encodeURIComponent(placeId) + '.json');
      const p = data.place || {};
      const coord = placeCoords(p);
      const label = placeDisplayName(p) || fallbackName || placeId;
      if (!coord) {
        if (hitsEl) hitsEl.innerHTML = `<p class="theme-note">${escapeHtml(label)} has no coordinates.</p>`;
        return;
      }
      if (!origin) {
        origin = coord;
        originIdValue = String(p.id || placeId);
        name = label;
        hasCoord = true;
        addMarker(window.L, coord, label, true);
        if (titleEl) titleEl.textContent = name;
        redrawLines();
        refreshChrome();
        fitAll();
        if (hitsEl) hitsEl.innerHTML = '';
        if (qEl) qEl.value = '';
        showAppStatus('Start set: ' + label + '. Add the next stop.', 'ok');
        return;
      }
      const marker = addMarker(window.L, coord, label, false);
      extras.push({ id: p.id || placeId, name: label, coord, marker });
      redrawLines();
      refreshChrome();
      fitAll();
      if (hitsEl) hitsEl.innerHTML = '';
      if (qEl) qEl.value = '';
    } catch (err) {
      if (hitsEl) hitsEl.innerHTML = `<p class="theme-note">Could not load that place.</p>`;
    }
  }

  async function runAddSearch() {
    const q = (qEl && qEl.value) || '';
    if (String(q).trim().length < 2) {
      if (hitsEl) hitsEl.innerHTML = `<p class="theme-note">Type at least two letters.</p>`;
      return;
    }
    if (hitsEl) hitsEl.innerHTML = `<p class="theme-note">Searching…</p>`;
    try {
      const all = await loadTheoPlacesIndex();
      const hits = searchTheoPlaces(all, q);
      if (!hits.length) {
        hitsEl.innerHTML = `<p class="theme-note">No place name matched.</p>`;
        return;
      }
      hitsEl.innerHTML = hits.map((p) => {
        const label = p.kjvName || p.name || p.id;
        return `<button type="button" class="place-hit" data-id="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name || '')}">
          <strong>${escapeHtml(label)}</strong>
          <span>${escapeHtml(p.featureType || '')}</span>
        </button>`;
      }).join('');
      hitsEl.querySelectorAll('.place-hit').forEach((btn) => {
        btn.onclick = () => addById(btn.dataset.id, btn.dataset.name);
      });
    } catch (err) {
      hitsEl.innerHTML = `<p class="theme-note">Search needs internet the first time (places index).</p>`;
    }
  }

  const goBtn = $('#places-fs-go', mapOverlay);
  if (goBtn) goBtn.onclick = runAddSearch;
  if (qEl) {
    qEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runAddSearch();
      }
    });
  }
  refreshChrome();

  ensureLeaflet().then((L) => {
    const el = $('#places-fs-map', mapOverlay);
    if (!el || !L) return;
    const start = origin ? [origin.lat, origin.lon] : [31.5, 35.1];
    const zoom = origin ? 11 : 8;
    mapObj = L.map(el, { zoomControl: true, attributionControl: true }).setView(start, zoom);
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri'
    }).addTo(mapObj);
    if (origin) addMarker(L, origin, name, true);
    const size = () => mapObj && mapObj.invalidateSize();
    setTimeout(size, 50);
    setTimeout(size, 250);
    window.addEventListener('resize', size);
  }).catch(() => {
    const el = $('#places-fs-map', mapOverlay);
    if (el) {
      el.innerHTML = `<iframe class="places-map places-map-fallback" title="Map of ${escapeHtml(name)}" src="${osmEmbedSrc(origin.lat, origin.lon)}"></iframe>`;
    }
    if (addBtn) addBtn.disabled = true;
  });
}

// ---------- Password gate (client-side only) ----------
const APP_PASSWORD = 'KJV-Study-Private';

function checkPassword() {
  // Password gate removed — always allow entry
  return Promise.resolve(true);
  if (localStorage.getItem('kjv-unlocked') === 'yes') return true;

  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'overlay center';
    overlay.innerHTML = `
      <div class="modal" style="max-width:380px;text-align:center">
        <h2 style="margin-bottom:1rem">KJV Study</h2>
        <p style="margin-bottom:1.2rem;color:var(--text-dim);font-size:0.95em">
          Private study app. Enter password to continue.
        </p>
        <input type="password" id="pw-input" placeholder="Password"
          style="width:100%;padding:0.85rem;font-size:1.15rem;border-radius:8px;
                 border:1px solid var(--border);background:var(--bg);color:var(--text);
                 margin-bottom:1rem;text-align:center">
        <button type="button" id="pw-go"
          style="width:100%;min-height:52px;font-size:1.1rem;font-weight:600;
                 background:var(--accent);color:#111;border:none;border-radius:8px">
          Open
        </button>
        <p id="pw-err" style="color:var(--danger);margin-top:0.8rem;display:none">
          Incorrect password
        </p>
      </div>
    `;
    document.body.appendChild(overlay);

    const input = overlay.querySelector('#pw-input');
    const go = overlay.querySelector('#pw-go');
    const err = overlay.querySelector('#pw-err');

    function tryUnlock() {
      if (input.value === APP_PASSWORD) {
        localStorage.setItem('kjv-unlocked', 'yes');
        overlay.remove();
        resolve(true);
      } else {
        err.style.display = 'block';
        input.value = '';
        input.focus();
      }
    }

    go.onclick = tryUnlock;
    input.onkeydown = (e) => { if (e.key === 'Enter') tryUnlock(); };
    setTimeout(() => input.focus(), 200);
  });
}

// ---------- State ----------
let books = [];
let currentBookId = null;
let currentChapter = 1;
let currentChapterStructure = null; // resolved structure {elements: [...]} or null
let selectedStructureLabels = new Set(); // labels selected for search scope
let settings = { fontSize: 1.35, lineHeight: 1.75, highContrast: false };
let navStack = []; // origin stack for Search + Cross-ref back navigation
let reopenResearchTheme = false; // after a Theme verse hop, Back reopens Theme
let reopenResearchPlaces = false; // Tools → Places opens the chapter place list
let resumeGeneralNote = null; // draft to restore when returning from Chapter study / Research
let activeMapSession = null;

function mapSessionLabel() {
  if (!activeMapSession || typeof activeMapSession.summary !== 'function') return '';
  return activeMapSession.summary();
}

function openBlankMap() {
  recordPlace('Blank map', 'map', {});
  openPlaceMapScreen({ id: '', kjvName: 'New route', name: 'New route', blank: true });
}

function restoreActiveMap() {
  if (!activeMapSession || typeof activeMapSession.restore !== 'function') {
    openBlankMap();
    return;
  }
  activeMapSession.restore();
}

function closeActiveMap() {
  if (activeMapSession && typeof activeMapSession.close === 'function') activeMapSession.close();
}

/** Last Search overlay session (query + which list you were in). Memory + sessionStorage only. */
let focusedSearchSession = null;
let gnResultsSession = null;
let csSearchSession = null;
let csOpenedFromSearch = false;
let searchSession = {
  query: '',
  viewMode: 'books',
  selectedBookId: null,
  selectedSubjectId: null
};
let lastDictTerm = '';
try {
  const rawD = sessionStorage.getItem('kjv-last-dict');
  if (rawD) lastDictTerm = String(JSON.parse(rawD) || '');
} catch (_) {}
/** Ordered study trail workbench. Session only. Named saves go to IndexedDB. */
let studyTrail = { nodes: [], undo: [] };
/** Short history for the Back button under Anchor (last 2 places). */

/**
 * General place recorder.
 * Records any screen the user lands on (verse, overlay, map, research, etc.).
 * Both Study Trail and Back use this.
 * node: { id, label, type, data }  data is serializable restore info
 */
function makePlaceId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function recordPlace(label, type, data) {
  if (!label) return;
  const node = {
    id: makePlaceId(),
    label: String(label),
    type: type || 'verse',
    data: data || {},
    source: type || 'open'
  };
  // Avoid immediate duplicate
  const top = studyTrail.nodes[0];
  if (top && top.label === node.label && top.type === node.type) return;

  if (studyTrail.nodes.length >= 50) {
    openStudyTrail();
    return;
  }
  studyTrail.undo.push({ type: 'push' });
  studyTrail.nodes.unshift(node);
  persistTrail();
  updateTrailChip();
  updateLeftPills();

}

async function restorePlace(node) {
  if (!node) return;
  const t = node.type;
  const d = node.data || {};
  try {
    if (t === 'verse' && d.key) {
      await jumpToRef(d.key);
    } else if (t === 'research') {
      await openResearch();
    } else if (t === 'map' || t === 'places') {
      restoreActiveMap();
    } else if (t === 'search') {
      openSearch();
    } else if (t === 'dict' || t === 'dictionary') {
      openDictionary();
    } else if (t === 'chapter-study' || t === 'summary') {
      openChapterStudy();
    } else if (t === 'context') {
      openContext();
    } else if (t === 'crossrefs' && d.key) {
      await openCrossRefs(d.key);
    } else if (t === 'notes') {
      openNotesList();
    } else if (t === 'colors') {
      openColorIndex();
    } else if (t === 'review') {
      openReviewByColor();
    } else if (t === 'analyze' && d.key) {
      openAnalyze(d.key);
    } else if (t === 'trail') {
      openStudyTrail();
    } else if (d.key) {
      await jumpToRef(d.key);
    } else {
      showAppStatus('Cannot restore that place.', 'ok');
    }
  } catch (e) {
    showAppStatus('Could not restore place.', 'fail');
  }
}
try {
  const rawS = sessionStorage.getItem('kjv-search-session');
  if (rawS) Object.assign(searchSession, JSON.parse(rawS));
  const rawT = sessionStorage.getItem('kjv-study-trail');
  if (rawT) {
    const parsed = JSON.parse(rawT);
    if (parsed && Array.isArray(parsed.nodes)) studyTrail.nodes = parsed.nodes;
    if (parsed && Array.isArray(parsed.undo)) studyTrail.undo = parsed.undo;
  }
} catch (_) {}
/** In-memory verse-number suggestions. Not saved until Keep. */
let verseSuggestPreview = null; // { key, items: [{start,end,colorId,reason,keep}] }
/** One reading Anchor. Search / Books / hops do not move it. localStorage only. */
let readingAnchor = null; // { bookId, chapter, verse, verseKey, scrollTop, label }
let previousAnchor = null;
let anchorUndoTimer = null;
const ANCHOR_STORE_KEY = 'kjv-reading-anchor';
try {
  const rawA = localStorage.getItem(ANCHOR_STORE_KEY);
  if (rawA) {
    const parsed = JSON.parse(rawA);
    if (parsed && parsed.bookId && parsed.chapter) readingAnchor = parsed;
  }
} catch (_) {}

// ---------- DOM helpers ----------
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

function showOverlay(html, { center = false } = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'overlay' + (center ? ' center' : '');
  overlay.innerHTML = html;
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeOverlay(overlay);
  });
  document.body.appendChild(overlay);
  return overlay;
}

function closeOverlay(overlay) {
  if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
}

function showAppStatus(message, kind) {
  if (chapterStudyTakesStatus(message, kind)) return;
  if (kind === 'done') kind = 'ok';
  else if (kind === 'error') kind = 'fail';
  let el = document.getElementById('app-status-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'app-status-toast';
    el.className = 'app-status-toast';
    document.body.appendChild(el);
  }
  el.classList.remove('ok', 'fail');
  if (kind === 'ok' || kind === 'fail') el.classList.add(kind);
  el.textContent = String(message || '');
  el.hidden = false;
  clearTimeout(showAppStatus._timer);
  showAppStatus._timer = setTimeout(() => { el.hidden = true; }, 3400);
}

let openVerseToolKeys = new Set();

function missingBundledBooks() {
  return bible.missingTestamentBooks(books, 'OT').concat(bible.missingTestamentBooks(books, 'NT'));
}

function applySettings() {
  gloss.setUserGlossary(settings && settings.glossary);
  subj.setUserSubjects(settings && settings.subjects);
  document.documentElement.style.setProperty('--font-size', settings.fontSize + 'rem');
  document.documentElement.style.setProperty('--line-height', settings.lineHeight);
  document.body.classList.toggle('high-contrast', !!settings.highContrast);
}

// ---------- Boot ----------
async function init() {
  const mark = (m) => { const el = document.getElementById('boot-msg'); if (el) el.textContent = m; };
  mark('init start');
  // Password gate first
  await checkPassword();
  mark('after password');
  await initNameVariants();
  mark('after names');

  mark('before SW');
  // Register service worker without blocking boot. The install pre-caches
  // large lexicon files and can hang the register promise on a slow link.
  if ('serviceWorker' in navigator) {
    try {
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        if (document.querySelector('.overlay')) return;
        refreshing = true;
        location.reload();
      });
      const swReg = navigator.serviceWorker.register('./sw.js?v=' + APP_VERSION, {
        updateViaCache: 'none'
      });
      const swTimeout = new Promise((_, reject) => setTimeout(() => reject(new Error('SW register timeout')), 8000));
      Promise.race([swReg, swTimeout]).then((reg) => {
        if (!reg) return;
        if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              nw.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
        try { reg.update(); } catch (_) {}
      }).catch((e) => {
        console.warn('SW registration failed (normal on file://)', e);
      });
    } catch (e) {
      console.warn('SW registration failed (normal on file://)', e);
    }
  }
  mark('after SW');

  settings = await storage.getSettings();
  applySettings();
  try { await storage.collapseDuplicateSummaryNotes(); } catch (_) {}

  books = await bible.loadSampleIfEmpty();
  mark('after books ' + (books && books.length));
  const last = await storage.getLastPosition();
  if (last && books.find(b => b.id === last.bookId)) {
    currentBookId = last.bookId;
    currentChapter = last.chapter || 1;
  } else if (books.length) {
    currentBookId = books[0].id;
    currentChapter = 1;
  }

  mark('render shell');
  renderShell();
  setupVerseNavDelegation();
  if (currentBookId) {
    await renderChapter(currentBookId, currentChapter);
  } else {
    showEmptyState();
  }
}

// ---------- Shared shell actions (v7.0.41) ----------
// One place for every action the toolbar, the Study sidebar and the Menu offer.
// Each button names an action; a fix here reaches every place that offers it.
let sidebarSection = null; // { key: 'bookId.chapter', label } last section letter tapped in the sidebar

const SHELL_ACTIONS = {
  'chapter-study': () => { if (minimizedChapterStudyOverlay) restoreChapterStudy(); else openChapterStudy(); },
  'listen': () => openChapterStudyNarrator(),
  'notes': () => { if (minimizedSummary) reopenMinimizedSummary(); else openChapterStudy(undefined, 'summary'); },
  'verse-notes': () => openNotesList(),
  'summary-notes': () => openSummaryNotesList(),
  'book-summary': () => openBookSummary(),
  'context': () => openContext(),
  'research': () => openResearch(),
  'crossrefs': () => {
    const key = studyVerseKey();
    if (key) openCrossRefs(key);
    else openSearch();
  },
  'anchor': () => {
    if (readingAnchor && readingAnchor.bookId) goAnchor();
    else showAppStatus('No Anchor yet. Go to a verse and tap Set Anchor here.', 'info');
  },
  'set-anchor': () => {
    const seat = currentSeatForAnchor();
    if (!seat) { showAppStatus('Open a chapter first.', 'fail'); return; }
    setAnchorHere();
    showAppStatus('Anchor set to ' + seat.label + '.', 'ok');
  },
  'edit-structure': () => {
    const book = books.find((b) => b.id === currentBookId);
    if (book && currentChapter) openChapterStructure(book, currentChapter);
    else showAppStatus('Open a chapter first.', 'fail');
  },
  'places': () => restoreActiveMap(),
  'new-route': () => openBlankMap(),
  'measures': () => openBiblicalMeasures(),
  'dict': () => {
    let q = '';
    if (pendingSelection && pendingSelection.text) {
      q = pendingSelection.text.trim();
    } else {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) q = sel.toString().trim();
    }
    if (q) q = q.split(/\s+/)[0].replace(/[^a-zA-Z'-]/g, '');
    openDictionary(q || lastDictTerm || '');
  },
  'colors': () => openColorIndex(),
  'word-list': () => openWordList(),
  'subjects': () => openSubjectList(),
  'review': () => openReviewByColor(),
  'trail': () => {
    if (studyTrail.nodes.length) openStudyTrail();
    else showAppStatus('No study trail yet. Places you open are added to it as you study.', 'info');
  },
  'chains': () => openSavedChainsList(),
  'search': () => openSearch(),
  'focused': async () => {
    if (!(await requireAnchorLeaveOk())) return;
    if (focusedSearchSession && focusedSearchSession.overlay && focusedSearchSession.overlay.parentNode) focusedSearchSession.restore();
    else openFocusedSearch();
  },
  'cs-search': () => {
    if (csSearchSession && csSearchSession.overlay && csSearchSession.overlay.parentNode) {
      csSearchSession.overlay.style.display = '';
      csSearchSession.overlay.classList.remove('is-minimized');
    } else openChapterStudySearch();
  },
  'general-notes': () => openGeneralNotesList(),
  'back': () => goNavBack(),
  'books': () => openBookNav(),
  'switch-chapter': () => openSwitchChapterFromShell(),
  'prev': () => changeChapter(-1),
  'next': () => changeChapter(1),
  'font-down': () => changeFont(-0.1),
  'font-up': () => changeFont(0.1),
  'clear-markers': () => clearSidebarMarkers(),
  'print-copy': () => openPrintCopyMenu(),
  'export': () => doExportData(),
  'show-controls': () => showChrome(),
  'help': () => openHelp(),
  'menu': () => openMenu()
};

function runShellAction(name) {
  const fn = SHELL_ACTIONS[name];
  if (!fn) return;
  try {
    const r = fn();
    if (r && typeof r.catch === 'function') r.catch(() => showAppStatus('Could not open that.', 'fail'));
  } catch (_) {
    showAppStatus('Could not open that.', 'fail');
  }
}

// The sidebar slides over the text only on narrow screens (see styles.css, max-width 520px).
function sidebarIsOverlay() {
  return !!(window.matchMedia && window.matchMedia('(max-width: 520px)').matches);
}
function closeSidebarOnPhone() {
  if (!sidebarIsOverlay()) return;
  const sb = document.getElementById('study-sidebar');
  if (sb) sb.classList.remove('open');
}

// The verse being studied: the newest open Tools verse in this chapter, else the verse nearest the top.
function studyVerseKey() {
  const open = Array.from(openVerseToolKeys || []);
  for (let i = open.length - 1; i >= 0; i--) {
    const p = bible.parseKey(open[i]);
    if (p && p.bookId === currentBookId && Number(p.chapter) === Number(currentChapter)) return open[i];
  }
  const near = getNearestVerseKey();
  if (near) return near;
  return currentBookId && currentChapter ? `${currentBookId}.${currentChapter}.1` : null;
}

function waitForChapterStudyOverlay(tries) {
  return new Promise((resolve) => {
    let n = 0;
    const tick = () => {
      const ov = chapterStudyOverlayEl();
      if (ov && chapterStudy) return resolve(ov);
      if (++n > (tries || 40)) return resolve(null);
      setTimeout(tick, 50);
    };
    tick();
  });
}
async function openChapterStudyForShell() {
  if (minimizedChapterStudyOverlay) restoreChapterStudy();
  else if (!chapterStudyOverlayEl()) await openChapterStudy();
  return waitForChapterStudyOverlay();
}
async function openChapterStudyNarrator() {
  const ov = await openChapterStudyForShell();
  const sel = ov && ov.querySelector('#cs-mode-select');
  if (!sel) return;
  if (sel.value !== 'narrator') {
    sel.value = 'narrator';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
}
async function openSwitchChapterFromShell() {
  const ov = await openChapterStudyForShell();
  if (ov) openSwitchChapter(ov);
}

function paintSidebarSection() {
  const here = currentBookId + '.' + currentChapter;
  const on = sidebarSection && sidebarSection.key === here ? sidebarSection.label : '';
  document.querySelectorAll('#sb-structure-btns [data-struct-label]').forEach((b) => {
    b.classList.toggle('sb-struct-on', !!on && b.getAttribute('data-struct-label') === on);
  });
}

function updateChapterStructChip() {
  const chip = document.getElementById('btn-chapter-structure');
  if (!chip) return;
  const n = currentChapterStructure && currentChapterStructure.elements ? currentChapterStructure.elements.length : 0;
  chip.textContent = n ? ('Structure · ' + n + ' section' + (n === 1 ? '' : 's')) : 'Add structure';
  chip.title = n ? 'Open the literary structure for this chapter' : 'This chapter has no literary structure yet. Tap to add one.';
}

function renderShell() {
  installTypingScrollGuard();
  const app = $('#app');
  app.innerHTML = `
    <div id="chrome" class="chrome">
      <header class="chrome-header">
        <button type="button" id="btn-sidebar-toggle" title="Study sidebar" aria-label="Study sidebar">☰</button>
        <button type="button" id="btn-nav" title="Books" aria-label="Books">Books</button>
        <div class="title" id="header-title">KJV Study</div>
        <button type="button" id="btn-search" title="Search" aria-label="Search">Search</button>
        <button type="button" id="btn-menu" title="Menu" aria-label="Menu">Menu</button>
      </header>
      <div class="toolbar" id="toolbar">
        <button type="button" id="btn-font-down" aria-label="Smaller text">A−</button>
        <button type="button" id="btn-font-up" aria-label="Larger text">A+</button>
        <button type="button" id="btn-colors" title="Color Index">Colors</button>
        <button type="button" id="btn-review" title="Review by color">Review</button>
        <button type="button" id="btn-help" title="Help">Help</button>
        <button type="button" id="btn-summary" title="Chapter study">Chapter study</button>
        <button type="button" id="btn-dict" title="Dictionary">Dict</button>
        <button type="button" id="btn-research" title="Commentary / Research">Research</button>
        <button type="button" id="btn-context" title="Book / Chapter Context">Context</button>
        <span class="spacer"></span>
        <button type="button" id="btn-prev-ch" aria-label="Previous chapter">◀</button>
        <button type="button" id="btn-next-ch" aria-label="Next chapter">▶</button>
      </div>
      <div class="version-bar">v${APP_VERSION}</div>
    </div>
    <aside id="study-sidebar" class="study-sidebar">
      <div class="sb-title">Study</div>
      <details open>
        <summary>Chapter Tools</summary>
        <button type="button" data-sb="chapter-study">Chapter study</button>
        <button type="button" data-sb="listen" title="Open Chapter study with the Narrator on">Listen (Narrator)</button>
        <button type="button" data-sb="notes" title="Chapter study, Key verse and summary">Chapter summary</button>
        <button type="button" data-sb="verse-notes">Verse notes</button>
        <button type="button" data-sb="summary-notes">Summary notes</button>
        <button type="button" data-sb="book-summary">Book summary</button>
        <button type="button" data-sb="context">Context</button>
        <button type="button" data-sb="research">Research</button>
        <button type="button" data-sb="crossrefs" title="Cross-references for the verse you are on">Cross-references</button>
        <button type="button" data-sb="anchor">Anchor</button>
        <button type="button" data-sb="set-anchor" title="Set the Anchor to the verse you are on">Set Anchor here</button>
        <div id="sb-structure-wrap">
          <div class="sb-struct-label">Structure</div>
          <div id="sb-structure-btns" class="sb-struct-btns"></div>
          <button type="button" data-sb="edit-structure" id="sb-edit-structure">Add structure</button>
        </div>
      </details>
      <details>
        <summary>Geography</summary>
        <button type="button" data-sb="places">Places / Map</button>
        <button type="button" data-sb="new-route">New route map</button>
        <button type="button" data-sb="measures">Biblical measures</button>
      </details>
      <details>
        <summary>Word Study</summary>
        <button type="button" data-sb="dict">Dictionary</button>
        <button type="button" data-sb="word-list">KJV word list</button>
        <button type="button" data-sb="subjects">Study subjects</button>
      </details>
      <details>
        <summary>Marks</summary>
        <button type="button" data-sb="colors">Colors</button>
        <button type="button" data-sb="review">Review by color</button>
      </details>
      <details>
        <summary>Path</summary>
        <button type="button" data-sb="trail">Study trail</button>
        <button type="button" data-sb="chains">Chains</button>
        <button type="button" data-sb="search">Search</button>
        <button type="button" data-sb="focused">Focused Search</button>
        <button type="button" data-sb="cs-search">Chapter study search</button>
        <button type="button" data-sb="general-notes">General notes</button>
      </details>
      <details>
        <summary>Navigation</summary>
        <button type="button" data-sb="back" id="sb-back" hidden>← Back</button>
        <button type="button" data-sb="books">Books</button>
        <button type="button" data-sb="switch-chapter" title="Chapter study, Switch Chapter">Switch chapter</button>
        <button type="button" data-sb="prev">◀ Previous</button>
        <button type="button" data-sb="next">▶ Next</button>
      </details>
      <details>
        <summary>Display</summary>
        <button type="button" data-sb="font-down">A− Smaller</button>
        <button type="button" data-sb="font-up">A+ Larger</button>
      </details>
      <button type="button" data-sb="clear-markers" class="sb-standalone" title="Clear minimized markers, then optionally clear the trail">Clear markers</button>
      <button type="button" data-sb="print-copy" class="sb-standalone">Print or copy</button>
      <button type="button" data-sb="export" class="sb-standalone" title="Save a backup file of your notes, colors and studies">Export study data</button>
      <button type="button" data-sb="show-controls" class="sb-standalone">Show controls</button>
      <button type="button" data-sb="help" class="sb-standalone">Help</button>
      <button type="button" data-sb="menu" class="sb-standalone">Menu</button>
    </aside>
    <div id="left-pills" class="left-pills" hidden>
      <button type="button" id="chrome-reveal" class="pill-btn chrome-reveal" aria-label="Show controls">☰ Controls</button>
      <button type="button" id="nav-back" class="pill-btn nav-back" aria-label="Back to previous verse" hidden>← Back</button>
      <button type="button" id="anchor-chip" class="pill-btn anchor-chip" hidden title="Return to Anchor">Anchor</button>
      <button type="button" id="last-search-chip" class="pill-btn" hidden title="Return to last search">Search</button>
      <button type="button" id="focused-search-chip" class="pill-btn" hidden title="Restore Focused Search">Focused</button>
      <button type="button" id="last-dict-chip" class="pill-btn" hidden title="Return to last dictionary">Dict</button>
      <button type="button" id="last-trail-chip" class="pill-btn" hidden title="Open study trail">Trail</button>
    </div>
    <!-- floating chips removed; minimize return lives in sidebar -->
    <div id="chain-read-bar" class="chain-read-bar" hidden>
      <button type="button" id="chain-bar-list">List</button>
      <span id="chain-bar-label">Chain</span>
      <button type="button" id="chain-bar-next">Next</button>
      <button type="button" id="chain-bar-x" aria-label="Close chain">×</button>
    </div>
    <div id="notes-return-bar" class="notes-return-bar" hidden>
      <button type="button" id="notes-return-btn">Back to notes</button>
      <button type="button" id="notes-return-x" aria-label="Dismiss back to notes">×</button>
    </div>
    <div id="chapter-bar" class="chapter-bar"></div>
    <main id="main"></main>
  `;

  // Toolbar, sidebar and Menu all run the same named actions (see SHELL_ACTIONS).
  const sbToggle = $('#btn-sidebar-toggle');
  if (sbToggle) {
    sbToggle.onclick = () => {
      const sb = document.getElementById('study-sidebar');
      if (sb) sb.classList.toggle('open');
    };
  }
  [
    ['btn-nav', 'books'], ['btn-search', 'search'], ['btn-menu', 'menu'],
    ['btn-font-down', 'font-down'], ['btn-font-up', 'font-up'],
    ['btn-colors', 'colors'], ['btn-review', 'review'], ['btn-help', 'help'],
    ['btn-summary', 'chapter-study'], ['btn-dict', 'dict'],
    ['btn-research', 'research'], ['btn-context', 'context'],
    ['btn-prev-ch', 'prev'], ['btn-next-ch', 'next']
  ].forEach(([id, act]) => {
    const btn = document.getElementById(id);
    if (btn) btn.onclick = () => runShellAction(act);
  });

  // Study sidebar actions
  const sb = document.getElementById('study-sidebar');
  if (sb) {
    sb.addEventListener('click', (e) => {
      const letter = e.target.closest('[data-struct-label]');
      if (letter) {
        // Jump to the first verse of that section only.
        // Search scope is controlled separately by the Section row inside verse Tools.
        const label = letter.getAttribute('data-struct-label');
        if (!label) return;
        sidebarSection = { key: currentBookId + '.' + currentChapter, label };
        paintSidebarSection();
        highlightFirstVerseOfSection(label);
        closeSidebarOnPhone();
        return;
      }
      const btn = e.target.closest('[data-sb]');
      if (!btn) return;
      runShellAction(btn.getAttribute('data-sb'));
      closeSidebarOnPhone();
    });
    // Phone: a tap on the reading area closes the open sidebar.
    document.addEventListener('pointerdown', (e) => {
      if (!sb.classList.contains('open') || !sidebarIsOverlay()) return;
      if (e.target.closest('#study-sidebar') || e.target.closest('#btn-sidebar-toggle')) return;
      if (e.target.closest('#main')) sb.classList.remove('open');
    }, true);
  }
  bindChromeReveal();
  $('#nav-back').onclick = () => goNavBack();
  const goA = document.getElementById('btn-go-anchor');
  const setA = document.getElementById('btn-set-anchor');
  const undoA = document.getElementById('btn-undo-anchor');
  const chipA = document.getElementById('anchor-chip');
  if (goA) goA.onclick = () => goAnchor();
  if (setA) setA.onclick = () => setAnchorHere();
  if (undoA) undoA.onclick = () => undoAnchor();
  if (chipA) chipA.onclick = () => goAnchor();
  const searchChip = document.getElementById('last-search-chip');
  const dictChip = document.getElementById('last-dict-chip');
  const trailChip = document.getElementById('last-trail-chip');
  if (searchChip) searchChip.onclick = () => { if ((searchSession.query || '').trim()) openSearch(); };
  if (dictChip) dictChip.onclick = () => { if (lastDictTerm) openDictionary(lastDictTerm); };
  if (trailChip) trailChip.onclick = () => { if (studyTrail.nodes.length) openStudyTrail(); };
  // floating chips removed; minimize return is handled by sidebar buttons
  const notesBack = document.getElementById('notes-return-btn');
  const notesBackX = document.getElementById('notes-return-x');
  if (notesBack) notesBack.onclick = () => returnToVerseNotes();
  if (notesBackX) notesBackX.onclick = () => dismissVerseNotesReturn();
  updateNotesReturnBar();
  updateAnchorUI();
  const listBtn = document.getElementById('chain-bar-list');
  const nextBtn = document.getElementById('chain-bar-next');
  const xBtn = document.getElementById('chain-bar-x');
  if (listBtn) listBtn.onclick = () => { if (chainRead.id) openSavedChainReader(chainRead.id); };
  if (nextBtn) nextBtn.onclick = () => goChainNext();
  if (xBtn) xBtn.onclick = () => dismissChainRead();

  installChromeAutoHide();
  updateNavBackButton();
  updateTrailChip();
  updateChainReadBar();
  updateSidebarActive();
  migrateExistingNoteRanges().catch(() => {});
}

let chromeHidden = false;
let lastScrollTop = 0;
let chromeHidePaused = false;
let chromeHidePauseTimer = null;

function pauseChromeHide(ms) {
  chromeHidePaused = true;
  if (chromeHidePauseTimer) clearTimeout(chromeHidePauseTimer);
  chromeHidePauseTimer = setTimeout(() => {
    chromeHidePaused = false;
    chromeHidePauseTimer = null;
  }, ms);
}

function showChrome() {
  const chrome = document.getElementById('chrome');
  const left = document.getElementById('left-pills');
  if (!chrome) return;
  chrome.classList.remove('chrome-hidden');
  document.body.classList.remove('chrome-is-hidden');
  if (left) left.hidden = true;
  chromeHidden = false;
  updateSidebarActive();
  updateAnchorUI();
}

/** First tap at chapter end was eaten by scroll-stop, or a padding shift re-hid Controls. */
function bindChromeReveal() {
  const reveal = document.getElementById('chrome-reveal');
  if (!reveal || reveal._revealBound) return;
  reveal._revealBound = true;
  const open = (e) => {
    if (e && e.cancelable) e.preventDefault();
    pauseChromeHide(800);
    showChrome();
  };
  reveal.addEventListener('pointerdown', open);
  reveal.addEventListener('click', open);
}

function hideChrome() {
  // Never hide while an overlay panel is open
  if (document.querySelector('.overlay')) return;
  const chrome = document.getElementById('chrome');
  const left = document.getElementById('left-pills');
  if (!chrome) return;
  chrome.classList.add('chrome-hidden');
  document.body.classList.add('chrome-is-hidden');
  if (left) left.hidden = true; // pills retired — sidebar is the surface
  chromeHidden = true;
  updateSidebarActive();
  updateAnchorUI();
}


async function goNavBack() {
  if (!navStack.length) return;
  const prev = navStack.pop();
  const reopenTheme = !!prev.reopenTheme;
  const reopenXrefKey = prev.reopenXref && prev.verseKey ? prev.verseKey : null;
  updateNavBackButton();
  await renderChapter(prev.bookId, prev.chapter, {
    scrollToKey: prev.verseKey || null,
    preserveScroll: prev.scrollTop
  });
  if (reopenXrefKey) {
    await openCrossRefs(reopenXrefKey);
    return;
  }
  if (reopenTheme) {
    reopenResearchTheme = true;
    openResearch();
  }
}

function updateNavBackButton() {
  const btn = document.getElementById('nav-back') || { hidden: true, textContent: '' };
  if (navStack.length) {
    btn.hidden = false;
    const top = navStack[navStack.length - 1];
    const label = top.label || (top.bookId + ' ' + top.chapter);
    btn.textContent = '← Back' + (label ? ' · ' + label : '');
  } else {
    btn.hidden = true;
  }
  const sbBack = document.getElementById('sb-back');
  if (sbBack) {
    sbBack.hidden = !navStack.length;
    sbBack.textContent = btn.hidden ? '← Back' : btn.textContent;
  }
}

function persistAnchor() {
  try {
    if (readingAnchor) localStorage.setItem(ANCHOR_STORE_KEY, JSON.stringify(readingAnchor));
    else localStorage.removeItem(ANCHOR_STORE_KEY);
  } catch (_) {}
}

function formatAnchorShort(a) {
  if (!a) return 'Not set';
  if (a.label) return a.label;
  const book = books.find((b) => b.id === a.bookId);
  const name = book ? book.name : a.bookId;
  return name + ' ' + a.chapter + ':' + (a.verse || 1);
}

function currentSeatForAnchor() {
  const key = getNearestVerseKey();
  let bookId = currentBookId;
  let chapter = currentChapter;
  let verse = 1;
  if (key) {
    const parsed = bible.parseKey(key);
    bookId = parsed.bookId || bookId;
    chapter = parsed.chapter || chapter;
    verse = parsed.verse || 1;
  }
  if (!bookId) return null;
  const book = books.find((b) => b.id === bookId);
  const name = book ? book.name : bookId;
  const main = document.getElementById('main');
  return {
    bookId,
    chapter,
    verse,
    verseKey: bible.verseKey(bookId, chapter, verse),
    scrollTop: main ? main.scrollTop : 0,
    label: name + ' ' + chapter + ':' + verse
  };
}

function updateAnchorUI() {
  const bar = document.getElementById('anchor-bar');
  const labelEl = document.getElementById('anchor-label');
  const goBtn = document.getElementById('btn-go-anchor');
  const chip = document.getElementById('anchor-chip');
  const undoBtn = document.getElementById('btn-undo-anchor');
  const text = formatAnchorShort(readingAnchor);
  if (bar) bar.classList.toggle('is-unset', !readingAnchor);
  if (labelEl) labelEl.textContent = readingAnchor ? text : 'Set a seat for this session';
  if (goBtn) {
    goBtn.disabled = !readingAnchor;
    goBtn.hidden = !readingAnchor;
    goBtn.setAttribute('aria-label', readingAnchor ? ('Go to Anchor ' + text) : 'Anchor not set');
  }
  if (chip) {
    chip.hidden = !chromeHidden || !readingAnchor;
    chip.textContent = readingAnchor ? ('Anchor · ' + text) : 'Anchor';
    chip.disabled = !readingAnchor;
  }
  if (undoBtn) undoBtn.hidden = !previousAnchor;
  updateLeftPills();
}

async function clearSidebarMarkers() {
  // 1. Close a minimized Chapter study (saves notes/summary first via leaveChapterStudy)
  if (minimizedChapterStudyOverlay) {
    try { await leaveChapterStudy(minimizedChapterStudyOverlay); } catch (_) {}
  }
  // 2. Drop a minimized summary reference (note was already saved when minimized)
  if (minimizedSummary) {
    minimizedSummary = null;
    updateSummaryChip();
  }
  updateSidebarActive();
  showAppStatus('Sidebar markers cleared.', 'ok');

  // 3. Second confirm for the trail — existing clear-trail logic with undo
  if (studyTrail && studyTrail.nodes && studyTrail.nodes.length) {
    if (confirm('Also clear the study trail?')) {
      studyTrail.undo.push({ type: 'clear', nodes: studyTrail.nodes.slice() });
      studyTrail.nodes = [];
      persistTrail();
      updateTrailChip();
      updateSidebarActive();
      showAppStatus('Study trail cleared. Undo is available in the trail panel.', 'ok');
    }
  }
}

function updateSidebarActive() {
  const sb = document.getElementById('study-sidebar');
  if (!sb) return;
  const setActive = (action, on) => {
    const btn = sb.querySelector('[data-sb="' + action + '"]');
    if (btn) btn.classList.toggle('sb-active', !!on);
  };
  setActive('trail', studyTrail && studyTrail.nodes && studyTrail.nodes.length > 0);
  setActive('anchor', !!readingAnchor);
  setActive('search', !!(searchSession && (searchSession.query || '').trim()));
  setActive('focused', !!(focusedSearchSession && focusedSearchSession.hasResults));
  setActive('general-notes', !!(gnResultsSession && gnResultsSession.overlay));
  setActive('dict', !!lastDictTerm);
  setActive('books', true); // always available
  // Minimized Chapter study returns via the sidebar button
  setActive('chapter-study', !!minimizedChapterStudyOverlay);
  // Minimized summary returns via Chapter notes button
  setActive('notes', !!minimizedSummary);
  // Show controls is always useful when chrome is hidden
  const showBtn = sb.querySelector('[data-sb="show-controls"]');
  if (showBtn) showBtn.classList.toggle('sb-active', chromeHidden);
}

function updateLeftPills() {
  // The floating pills are retired (styles.css hides .left-pills for good); the Study sidebar
  // carries Back, Search, Dict and Trail. Nothing to update.
  return;
  // eslint-disable-next-line no-unreachable
  const left = document.getElementById('left-pills');
  if (!left) return;
  left.hidden = !chromeHidden;

  const searchBtn = document.getElementById('last-search-chip');
  const dictBtn = document.getElementById('last-dict-chip');
  const trailBtn = document.getElementById('last-trail-chip');

  const q = (searchSession.query || '').trim();
  if (searchBtn) {
    searchBtn.hidden = !q || q.length < 2;
    searchBtn.textContent = q ? ('Search · ' + (q.length > 18 ? q.slice(0, 16) + '…' : q)) : 'Search';
  }

  if (dictBtn) {
    dictBtn.hidden = !lastDictTerm;
    dictBtn.textContent = lastDictTerm ? ('Dict · ' + lastDictTerm) : 'Dict';
  }

  if (trailBtn) {
    const n = studyTrail.nodes.length;
    trailBtn.hidden = !n;
    trailBtn.textContent = n ? ('Trail · ' + n) : 'Trail';
  }
}

async function goAnchor() {
  if (!readingAnchor || !readingAnchor.bookId) return;
  if (!books.find((b) => b.id === readingAnchor.bookId)) {
    showAppStatus('Anchor book is not loaded on this device.', 'fail');
    return;
  }
  const key = readingAnchor.verseKey || bible.verseKey(readingAnchor.bookId, readingAnchor.chapter, readingAnchor.verse || 1);
  await renderChapter(readingAnchor.bookId, readingAnchor.chapter, {
    scrollToKey: key,
    preserveScroll: readingAnchor.scrollTop
  });
  setTimeout(() => {
    const t = document.getElementById('v-' + key.replace(/\./g, '-'));
    if (t) {
      t.scrollIntoView({ behavior: 'smooth', block: 'center' });
      t.style.outline = '2px solid var(--accent)';
      setTimeout(() => { t.style.outline = ''; }, 2500);
    }
  }, 80);
}

function commitAnchor(seat) {
  if (!seat) return;
  previousAnchor = readingAnchor ? { ...readingAnchor } : null;
  readingAnchor = seat;
  persistAnchor();
  if (anchorUndoTimer) clearTimeout(anchorUndoTimer);
  anchorUndoTimer = setTimeout(() => {
    previousAnchor = null;
    updateAnchorUI();
  }, 8000);
  updateAnchorUI();
}

function setAnchorHere() {
  commitAnchor(currentSeatForAnchor());
  refreshAnchorButtonColor();
}

/** Tools path: this verse, not the verse nearest the top of the screen. */
let anchorColorTimer = null;
let anchorColorKey = null;

function clearAnchorButtonColors() {
  document.querySelectorAll('.verse-actions button[data-act="anchor"]').forEach((btn) => {
    btn.classList.remove('anchor-yellow', 'anchor-red', 'anchor-green');
  });
  if (anchorColorTimer) {
    clearTimeout(anchorColorTimer);
    anchorColorTimer = null;
  }
  anchorColorKey = null;
}

function applyAnchorButtonColor(key, state) {
  clearAnchorButtonColors();
  if (!key) return;
  const btn = document.querySelector('.verse-actions button[data-act="anchor"][data-key="' + key + '"]');
  if (!btn) return;
  btn.classList.add('anchor-' + state);
  anchorColorKey = key;
  if (state === 'red') {
    anchorColorTimer = setTimeout(() => {
      if (anchorColorKey === key && openVerseToolKeys.has(key)) {
        const isAnchor = readingAnchor && readingAnchor.verseKey === key;
        applyAnchorButtonColor(key, isAnchor ? 'green' : 'yellow');
      } else {
        clearAnchorButtonColors();
      }
    }, 2500);
  }
}

function refreshAnchorButtonColor() {
  document.querySelectorAll('.verse-actions button[data-act="anchor"]').forEach((btn) => {
    btn.classList.remove('anchor-yellow', 'anchor-red', 'anchor-green');
  });
  if (anchorColorTimer) {
    clearTimeout(anchorColorTimer);
    anchorColorTimer = null;
  }
  const openKeys = Array.from(openVerseToolKeys);
  if (!openKeys.length) {
    anchorColorKey = null;
    return;
  }
  const latest = openKeys[openKeys.length - 1];
  const anchorKey = readingAnchor && readingAnchor.verseKey;
  if (anchorKey && openVerseToolKeys.has(anchorKey)) {
    const anchorBtn = document.querySelector('.verse-actions button[data-act="anchor"][data-key="' + anchorKey + '"]');
    if (anchorBtn) anchorBtn.classList.add('anchor-green');
  }
  if (latest && latest !== anchorKey) {
    const latestBtn = document.querySelector('.verse-actions button[data-act="anchor"][data-key="' + latest + '"]');
    if (latestBtn) latestBtn.classList.add('anchor-yellow');
    anchorColorKey = latest;
  } else {
    anchorColorKey = anchorKey || latest;
  }
}

function setAnchorFromVerse(key) {
  const parsed = bible.parseKey(key);
  if (!parsed || !parsed.bookId) return;
  const book = books.find((b) => b.id === parsed.bookId);
  const name = book ? book.name : parsed.bookId;
  const main = document.getElementById('main');
  commitAnchor({
    bookId: parsed.bookId,
    chapter: parsed.chapter,
    verse: parsed.verse,
    verseKey: key,
    scrollTop: main ? main.scrollTop : 0,
    label: name + ' ' + parsed.chapter + ':' + parsed.verse
  });
  showAppStatus('Anchor set to ' + name + ' ' + parsed.chapter + ':' + parsed.verse, 'ok');
  refreshAnchorButtonColor();
}

/** Yellow Tools panel that is not the current Anchor. One reminder per key until Tools change. */
let dismissedPendingAnchorKey = null;
let anchorLeaveBannerOpen = false;
let skipAnchorLeaveCheck = false;

function getPendingYellowAnchorKey() {
  const openKeys = Array.from(openVerseToolKeys);
  if (!openKeys.length) return null;
  const key = openKeys[openKeys.length - 1];
  if (!key) return null;
  if (readingAnchor && readingAnchor.verseKey === key) return null;
  if (key === dismissedPendingAnchorKey) return null;
  return key;
}

function clearDismissedPendingIfStale() {
  if (!dismissedPendingAnchorKey) return;
  if (!openVerseToolKeys.has(dismissedPendingAnchorKey)) dismissedPendingAnchorKey = null;
}

function formatVerseKeyShort(key) {
  const parsed = bible.parseKey(key);
  if (!parsed || !parsed.bookId) return key || '';
  const book = books.find((b) => b.id === parsed.bookId);
  const name = book ? book.name : parsed.bookId;
  return name + ' ' + parsed.chapter + ':' + parsed.verse;
}

function showAnchorLeaveBanner(key) {
  return new Promise((resolve) => {
    const old = document.getElementById('anchor-leave-banner');
    if (old) old.remove();
    const label = formatVerseKeyShort(key);
    const banner = document.createElement('div');
    banner.id = 'anchor-leave-banner';
    banner.className = 'anchor-leave-banner';
    banner.setAttribute('role', 'alertdialog');
    banner.setAttribute('aria-label', 'Set Anchor reminder');
    banner.innerHTML =
      '<div class="anchor-leave-msg">Set Anchor on ' + escapeHtml(label) + '?</div>' +
      '<div class="anchor-leave-actions">' +
        '<button type="button" data-choice="set" class="alb-set">Set Anchor</button>' +
        '<button type="button" data-choice="continue" class="alb-continue">Continue</button>' +
        '<button type="button" data-choice="cancel" class="alb-cancel">Choose different</button>' +
      '</div>';
    document.body.appendChild(banner);
    const setBtn = banner.querySelector('[data-choice="set"]');
    if (setBtn) setBtn.focus();
    const finish = (choice) => {
      banner.remove();
      anchorLeaveBannerOpen = false;
      resolve(choice);
    };
    banner.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-choice]');
      if (!btn) return;
      finish(btn.getAttribute('data-choice'));
    });
  });
}

/** true = proceed with navigation; false = stay (Choose different). */
async function requireAnchorLeaveOk() {
  clearDismissedPendingIfStale();
  if (skipAnchorLeaveCheck) return true;
  if (anchorLeaveBannerOpen) return false;
  const key = getPendingYellowAnchorKey();
  if (!key) return true;
  anchorLeaveBannerOpen = true;
  const choice = await showAnchorLeaveBanner(key);
  if (choice === 'set') {
    setAnchorFromVerse(key);
    dismissedPendingAnchorKey = null;
    return true;
  }
  if (choice === 'continue') {
    dismissedPendingAnchorKey = key;
    return true;
  }
  return false;
}

function undoAnchor() {
  if (!previousAnchor) return;
  readingAnchor = previousAnchor;
  previousAnchor = null;
  if (anchorUndoTimer) clearTimeout(anchorUndoTimer);
  persistAnchor();
  updateAnchorUI();
  refreshAnchorButtonColor();
}

function persistSearchSession() {
  try { sessionStorage.setItem('kjv-search-session', JSON.stringify(searchSession)); } catch (_) {}
  updateLeftPills();
}

function persistTrail() {
  try {
    sessionStorage.setItem('kjv-study-trail', JSON.stringify({
      nodes: studyTrail.nodes,
      undo: studyTrail.undo.slice(-24)
    }));
  } catch (_) {}
}

let chainRead = { id: null, index: 0, title: '' };
try {
  const rawC = sessionStorage.getItem('kjv-chain-read');
  if (rawC) {
    const p = JSON.parse(rawC);
    if (p && p.id) chainRead = { id: p.id, index: p.index || 0, title: p.title || '', count: p.count || 0, active: !!p.active };
  }
} catch (_) {}


function persistChainRead() {
  try { sessionStorage.setItem('kjv-chain-read', JSON.stringify(chainRead)); } catch (_) {}
}

function setOpenChain(chain, index) {
  if (!chain || !chain.id) return;
  const nodes = Array.isArray(chain.nodes) ? chain.nodes : [];
  let idx = (typeof index === 'number') ? index : (chainRead.id === chain.id ? (chainRead.index || 0) : 0);
  if (idx < 0 || (nodes.length && idx >= nodes.length)) idx = 0;
  chainRead = {
    id: chain.id,
    index: idx,
    title: chain.title || 'Untitled chain',
    count: nodes.length,
    active: true
  };
  persistChainRead();
  updateChainReadBar();
}

function makeHop(key, source) {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    key,
    label: formatKeyLabel(key),
    source: source || 'add',
    note: ''
  };
}

async function touchChainUsed(chain) {
  if (!chain || !chain.id) return chain;
  return storage.saveChain(chain);
}

async function addKeyToSavedChain(chain, key, source) {
  if (!chain) return { chain: null, added: false, duplicate: false };
  if (!Array.isArray(chain.nodes)) chain.nodes = [];
  if (chain.nodes.some((n) => n && n.key === key)) {
    return { chain, added: false, duplicate: true };
  }
  chain.nodes.push(makeHop(key, source || 'add'));
  const saved = await storage.saveChain(chain);
  return { chain: saved, added: true, duplicate: false };
}

function chainMatchesFilter(chain, q) {
  if (!q) return true;
  const hay = [
    chain.title || '',
    chain.note || '',
    ...((chain.nodes || []).map((n) => (n.label || '') + ' ' + (n.key || '')))
  ].join(' ').toLowerCase();
  return hay.includes(q);
}


function updateChainReadBar() {
  const bar = document.getElementById('chain-read-bar');
  if (!bar) return;
  if (!chainRead.id || !chainRead.active) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  const n = chainRead.count || 0;
  const hop = (chainRead.index || 0) + 1;
  const label = document.getElementById('chain-bar-label');
  if (label) label.textContent = (chainRead.title || 'Chain') + ' · hop ' + hop + ' of ' + n;
  const nextBtn = document.getElementById('chain-bar-next');
  if (nextBtn) nextBtn.disabled = n > 0 && hop >= n;
}

function dismissChainRead() {
  chainRead.active = false;
  persistChainRead();
  updateChainReadBar();
}

async function goChainNext() {
  if (!chainRead.id) return;
  const chain = await storage.getChain(chainRead.id);
  if (!chain || !Array.isArray(chain.nodes) || !chain.nodes.length) return;
  const next = Math.min(chain.nodes.length - 1, (chainRead.index || 0) + 1);
  chainRead.index = next;
  chainRead.active = true;
  chainRead.count = chain.nodes.length;
  chainRead.title = chain.title || chainRead.title;
  persistChainRead();
  updateChainReadBar();
  await jumpToRef(chain.nodes[next].key);
}

function formatKeyLabel(key) {
  if (!key) return '';
  try {
    const p = bible.parseKey(key);
    const book = books.find((b) => b.id === p.bookId);
    return (book ? book.name : p.bookId) + ' ' + p.chapter + ':' + p.verse;
  } catch (_) {
    return key;
  }
}

function updateTrailChip() {
  const btn = document.getElementById('btn-trail');
  if (!btn) return;
  const n = studyTrail.nodes.length;
  btn.textContent = n ? ('Trail · ' + n) : 'Trail';
}

function trailPush(key, source) {
  if (!key) return;
  recordPlace(formatKeyLabel(key), 'verse', { key: key });
}

function trailRemove(id) {
  const idx = studyTrail.nodes.findIndex((n) => n.id === id);
  if (idx < 0) return;
  const node = studyTrail.nodes[idx];
  studyTrail.undo.push({ type: 'remove', index: idx, node });
  studyTrail.nodes.splice(idx, 1);
  persistTrail();
  updateTrailChip();
  updateLeftPills();
}

function trailReplace(id, newKey) {
  const idx = studyTrail.nodes.findIndex((n) => n.id === id);
  if (idx < 0 || !newKey) return;
  const prev = studyTrail.nodes[idx];
  studyTrail.undo.push({ type: 'replace', index: idx, node: prev });
  studyTrail.nodes[idx] = {
    id: prev.id,
    key: newKey,
    label: formatKeyLabel(newKey),
    source: 'edit'
  };
  persistTrail();
  updateTrailChip();
  updateLeftPills();
}

function trailUndo() {
  const act = studyTrail.undo.pop();
  if (!act) return false;
  if (act.type === 'push') {
    studyTrail.nodes.pop();
  } else if (act.type === 'remove' && act.node) {
    const i = Math.min(act.index, studyTrail.nodes.length);
    studyTrail.nodes.splice(i, 0, act.node);
  } else if (act.type === 'replace' && act.node != null && act.index != null) {
    studyTrail.nodes[act.index] = act.node;
  } else if (act.type === 'clear' && Array.isArray(act.nodes)) {
    studyTrail.nodes = act.nodes.slice();
  }
  persistTrail();
  updateTrailChip();
  updateLeftPills();
  return true;
}


function updateTrailIntro(overlay) {
  const intro = overlay && overlay.querySelector('#trail-intro');
  if (!intro) return;
  if (studyTrail.nodes.length >= 50) {
    intro.textContent = 'Study trail is full (50). Delete some entries or save a chain before adding more.';
    intro.style.color = '#c0392b';
    intro.style.fontWeight = '600';
  } else {
    intro.innerHTML = 'Today&rsquo;s workbench. Save a named copy to keep your explanation and share it. Opening a saved chain to read does not replace this list.';
    intro.style.color = 'var(--text-dim)';
    intro.style.fontWeight = '';
  }
}

function openStudyTrail() {
  if (studyTrail.nodes.length < 50) {
    recordPlace('Study trail', 'trail', {});
  }
  // Close any existing trail overlay so we do not stack
  document.querySelectorAll('.trail-panel').forEach(panel => {
    const ov = panel.closest('.overlay');
    if (ov) closeOverlay(ov);
  });

  const overlay = showOverlay(`
    <div class="panel trail-panel">
      <div class="search-header-top">
        <h2 class="search-title" style="margin:0">Study trail</h2>
        <button type="button" class="close search-close" aria-label="Close">×</button>
      </div>
      <p id="trail-intro" style="color:var(--text-dim);font-size:0.92em;margin:0.4rem 0 0.8rem">
        Today&rsquo;s workbench. Save a named copy to keep your explanation and share it. Opening a saved chain to read does not replace this list.
      </p>
      <div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin:0 0 0.9rem">
        <button type="button" id="trail-add-here">Add current verse</button>
        <button type="button" id="trail-save">Save as chain…</button>
        <button type="button" id="trail-saved">Saved chains</button>
        <button type="button" id="trail-undo">Undo last edit</button>
        <button type="button" id="trail-range">Delete range…</button>
        <button type="button" id="trail-clear">Clear trail</button>
      </div>
      <div id="trail-list"></div>
    </div>
  `);
  $('.search-close', overlay).onclick = () => closeOverlay(overlay);

  function renderList() {
    const el = $('#trail-list', overlay);
    if (!studyTrail.nodes.length) {
      el.innerHTML = '<p style="color:var(--text-dim)">Empty. Open a search hit or add the verse you are reading.</p>';
      return;
    }
    el.innerHTML = studyTrail.nodes.map((n, i) => `
      <div class="trail-row" data-id="${escapeHtml(n.id)}">
        <button type="button" class="trail-open" data-id="${escapeHtml(n.id)}">
          <span class="trail-idx">${i + 1}</span>
          <span class="trail-label">${escapeHtml(n.label || n.type || 'place')}</span>
          <span class="trail-src">${escapeHtml(n.type || n.source || '')}</span>
        </button>
        <button type="button" class="trail-del" data-id="${escapeHtml(n.id)}" title="Remove">✕</button>
      </div>
    `).join('');
    $$('.trail-open', overlay).forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.id;
        const node = studyTrail.nodes.find(x => x.id === id);
        closeOverlay(overlay);
        if (node) await restorePlace(node);
      };
    });
    $$('.trail-del', overlay).forEach((btn) => {
      btn.onclick = () => {
        trailRemove(btn.dataset.id);
        renderList();
      };
    });
    $$('.trail-edit', overlay).forEach((btn) => {
      btn.onclick = () => {
        const raw = prompt('Replace with verse (John 3:16 or jhn.3.16)');
        if (!raw) return;
        const parsed = parseUserRef(raw.trim());
        if (!parsed) {
          alert('Could not parse that reference.');
          return;
        }
        trailReplace(btn.dataset.id, parsed.key);
        renderList();
      };
    });
    updateTrailIntro(overlay);
  }
  renderList();

  $('#trail-add-here', overlay).onclick = () => {
    const key = getNearestVerseKey();
    if (!key) {
      alert('No verse in view.');
      return;
    }
    trailPush(key, 'pin');
    renderList();
  };
  $('#trail-undo', overlay).onclick = () => {
    if (!trailUndo()) alert('Nothing to undo.');
    renderList();
  };
  $('#trail-clear', overlay).onclick = () => {
    if (!studyTrail.nodes.length) return;
    if (!confirm('Clear the whole trail? Original search results stay as they were.')) return;
    studyTrail.undo.push({ type: 'clear', nodes: studyTrail.nodes.slice() });
    studyTrail.nodes = [];
    persistTrail();
    updateTrailChip();
    renderList();
  };
  $('#trail-range', overlay).onclick = () => {
    if (!studyTrail.nodes.length) return;
    const raw = prompt('Delete range (example: 3-7 or 5). Numbers are 1 = newest at top.');
    if (!raw) return;
    const m = raw.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) { alert('Use a number or range like 3-7'); return; }
    let start = parseInt(m[1], 10) - 1;
    let end = m[2] ? parseInt(m[2], 10) - 1 : start;
    if (start > end) [start, end] = [end, start];
    start = Math.max(0, start);
    end = Math.min(studyTrail.nodes.length - 1, end);
    if (start > end) return;
    studyTrail.undo.push({ type: 'range', nodes: studyTrail.nodes.slice(start, end + 1), index: start });
    studyTrail.nodes.splice(start, end - start + 1);
    persistTrail();
    updateTrailChip();
    renderList();
  };
  $('#trail-save', overlay).onclick = () => {
    closeOverlay(overlay);
    openSaveChainDialog();
  };
  $('#trail-saved', overlay).onclick = () => {
    closeOverlay(overlay);
    openSavedChainsList();
  };

  updateTrailIntro(overlay);
}

function snapshotTrailNodes() {
  return studyTrail.nodes.map((n) => ({
    id: n.id,
    key: n.key,
    label: n.label || formatKeyLabel(n.key),
    source: n.source || '',
    note: n.note || ''
  }));
}

function formatChainLetter(chain) {
  const title = (chain && chain.title) ? chain.title : 'Untitled chain';
  const lines = [title, ''];
  if (chain && chain.note && String(chain.note).trim()) {
    lines.push(String(chain.note).trim(), '');
  }
  const nodes = (chain && Array.isArray(chain.nodes)) ? chain.nodes : [];
  nodes.forEach((n, i) => {
    lines.push((i + 1) + '. ' + (n.label || formatKeyLabel(n.key) || n.key));
    if (n.note && String(n.note).trim()) lines.push(String(n.note).trim());
  });
  return lines.join('\n').trim() + '\n';
}

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (_) {
    return false;
  }
}


function blobToPrintUrl(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

async function printImageUrls(ids) {
  const urls = [];
  const list = Array.isArray(ids) ? ids.filter(Boolean) : [];
  for (const id of list) {
    try {
      const rec = await storage.getNoteImage(id);
      if (rec && rec.blob) urls.push(await blobToPrintUrl(rec.blob));
      else if (rec && rec.dataUrl) urls.push(rec.dataUrl);
    } catch (_) {}
  }
  return urls;
}

function studyPagePlain(page) {
  const lines = [page.title || '', page.kind || ''];
  (page.blocks || []).forEach((b) => {
    if (b.heading) lines.push('', b.heading);
    if (b.body) lines.push(b.body);
    if (b.images && b.images.length) lines.push('(Image is on the printed page.)');
  });
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

function studyPageHtml(page) {
  const blocks = (page.blocks || []).map((b) => {
    const head = b.verse
      ? `<p><strong>${escapeHtml(b.heading)}</strong> ${escapeHtml(b.body || '')}</p>`
      : `${b.heading ? `<h2>${escapeHtml(b.heading)}</h2>` : ''}${b.body ? `<p>${escapeHtml(b.body)}</p>` : ''}`;
    const imgs = (b.images || []).map((src) => `<img src="${src}" alt="">`).join('');
    return head + imgs;
  }).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(page.title || '')}</title>
<style>
  body { font-family: Georgia, "Times New Roman", serif; color: #111; margin: 0.7in; }
  h1 { font-size: 18pt; font-weight: 700; margin: 0 0 0.12in; }
  .kind { font-size: 11pt; font-weight: 400; margin: 0 0 0.28in; }
  h2 { font-size: 13pt; font-weight: 700; margin: 0.26in 0 0.06in; }
  p { font-size: 13pt; font-weight: 400; line-height: 1.45; margin: 0 0 0.12in; white-space: pre-wrap; }
  img { display: block; max-width: 100%; margin: 0.12in 0 0.2in; }
</style></head><body>
<h1>${escapeHtml(page.title || '')}</h1>
<p class="kind">${escapeHtml(page.kind || '')}</p>
${blocks}
</body></html>`;
}

function printStudyPage(page) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.position = 'fixed';
  frame.style.right = '0';
  frame.style.bottom = '0';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument || frame.contentWindow.document;
  doc.open();
  doc.write(studyPageHtml(page));
  doc.close();
  const win = frame.contentWindow;
  const done = () => {
    try { win.focus(); win.print(); } catch (_) {}
    setTimeout(() => { try { frame.remove(); } catch (_) {} }, 1200);
  };
  const imgs = Array.from(doc.images || []);
  if (!imgs.length) {
    setTimeout(done, 200);
    return;
  }
  let left = imgs.length;
  const tick = () => { left -= 1; if (left <= 0) done(); };
  imgs.forEach((img) => {
    if (img.complete) tick();
    else { img.onload = tick; img.onerror = tick; }
  });
  setTimeout(done, 1500);
}

async function copyStudyPage(page) {
  const ok = await copyText(studyPagePlain(page));
  const extra = (page.blocks || []).some((b) => b.images && b.images.length) ? ' Image stays on the print page.' : '';
  showAppStatus(ok ? ('Copied.' + extra) : 'Could not copy.', ok ? 'ok' : 'fail');
}

function summaryBlocksFromAnswers(ref, questions, answers, legacyText) {
  const blocks = [];
  if (String(legacyText || '').trim()) blocks.push({ heading: 'Earlier single note', body: legacyText });
  questions.forEach((q, i) => {
    blocks.push({ heading: (ref ? ref + ' — ' : '') + q, body: answers[i] || '' });
  });
  return blocks;
}

function openChapterBook() {
  const book = books.find((b) => b.id === currentBookId);
  if (!book || !currentChapter) return null;
  return book;
}

async function pageChapterText() {
  const book = openChapterBook();
  if (!book) return null;
  const ch = (book.chapters || []).find((c) => Number(c.number) === Number(currentChapter));
  if (!ch) return null;
  const title = book.name + ' ' + currentChapter;
  return {
    title,
    kind: 'Chapter text',
    blocks: (ch.verses || []).map((v) => ({ heading: String(v.number), body: v.text || '', verse: true }))
  };
}

async function pageChapterNotes() {
  const book = openChapterBook();
  if (!book) return null;
  const title = book.name + ' ' + currentChapter;
  const notes = await storage.getAllNotes();
  const shared = await storage.getAllSharedNotes();
  const ch = (book.chapters || []).find((c) => Number(c.number) === Number(currentChapter));
  const verses = ch && ch.verses ? ch.verses : [];
  const blocks = [];
  const used = new Set();
  for (const v of verses) {
    const key = bible.verseKey(book.id, currentChapter, v.number);
    const priv = (notes || []).find((n) => n && n.key === key);
    if (priv && (String(priv.text || '').trim() || (priv.imageIds || []).length)) {
      const rangeLabel = priv.range ? fullRangeLabel(book.id, currentChapter, priv.range) : (title + ':' + v.number);
      blocks.push({
        heading: '',
        body: noteCopyWithRange(rangeLabel, priv.text || ''),
        images: await printImageUrls(priv.imageIds)
      });
    }
    const sh = (shared || []).find((n) => n && Array.isArray(n.verseKeys) && n.verseKeys.includes(key));
    if (sh && sh.id && !used.has(sh.id)) {
      used.add(sh.id);
      const refs = sh.verseKeys.map((k) => {
        const p = bible.parseKey(k);
        const meta = bible.CANONICAL_BOOKS.find((b) => b.id === p.bookId);
        return (meta ? meta.name : p.bookId) + ' ' + p.chapter + ':' + p.verse;
      });
      const sharedRange = sh.range ? fullRangeLabel(book.id, currentChapter, sh.range) : ('Shared note — ' + refs.join(', '));
      blocks.push({
        heading: '',
        body: noteCopyWithRange(sharedRange, sh.text || ''),
        images: await printImageUrls(sh.imageIds)
      });
    }
  }
  if (!blocks.length) blocks.push({ heading: '', body: 'No notes in this chapter.' });
  return { title, kind: 'Chapter notes', blocks };
}

async function pageChapterSummary(live) {
  const book = openChapterBook();
  const title = live && live.title ? live.title : (book ? (book.name + ' ' + currentChapter) : '');
  if (!title) return null;
  let answers = live && live.answers;
  let legacy = live && live.legacyText;
  if (!answers) {
    let list = [];
    try { list = await storage.getAllSummaryNotes(); } catch (_) { list = []; }
    const found = list.find((n) => n && n.kind !== 'book' && String(n.title || '').trim().toLowerCase() === title.toLowerCase());
    answers = found && Array.isArray(found.answers) ? found.answers : [];
    legacy = found && !Array.isArray(found.answers) ? found.text : (found && found.legacyText);
    if (!found) answers = [];
  }
  return {
    title,
    kind: 'Chapter summary',
    blocks: summaryBlocksFromAnswers(title, SUMMARY_CHAPTER_QS, answers, legacy)
  };
}

async function pageBookChapterSummaries(bookName) {
  const name = bookName || (openChapterBook() && openChapterBook().name) || '';
  if (!name) return null;
  const book = books.find((b) => b.name === name) || openChapterBook();
  let list = [];
  try { list = await storage.getAllSummaryNotes(); } catch (_) { list = []; }
  const by = chapterNotesForBook(list, name);
  let numbers = book ? chapterNumbersForBook(book) : [];
  if (!numbers.length) numbers = Array.from(by.keys()).sort((a, b) => a - b);
  const blocks = [];
  numbers.forEach((n) => {
    const ref = name + ' ' + n;
    const note = by.get(n);
    blocks.push({ heading: ref, body: note ? '' : 'Not written.' });
    if (note && Array.isArray(note.answers)) {
      SUMMARY_CHAPTER_QS.forEach((q, i) => {
        blocks.push({ heading: ref + ' — ' + q, body: note.answers[i] || '' });
      });
    } else if (note && String(note.text || '').trim()) {
      blocks.push({ heading: ref + ' — Earlier single note', body: note.text });
    }
  });
  if (!blocks.length) blocks.push({ heading: '', body: 'No chapter summaries for this book.' });
  return { title: name, kind: 'Chapter summaries', blocks };
}

async function pageBookSummary(live) {
  const book = openChapterBook();
  const name = (live && live.title) || (book && book.name) || '';
  if (!name) return null;
  let answers = live && live.answers;
  let key = live && live.keyChapter;
  if (!answers) {
    let list = [];
    try { list = await storage.getAllSummaryNotes(); } catch (_) { list = []; }
    const found = list.find((n) => n && n.kind === 'book' && summaryBookMatch(n.title) && summaryBookMatch(n.title).meta.name === name);
    answers = found ? bookAnswersFromNote(found) : ['', '', '', '', ''];
    key = found && found.keyChapter;
  }
  const blocks = [];
  if (key) blocks.push({ heading: 'Key chapter', body: name + ' ' + key });
  SUMMARY_BOOK_QS.forEach((q, i) => {
    blocks.push({ heading: name + ' — ' + q, body: (answers && answers[i]) || '' });
  });
  return { title: name, kind: 'Book summary', blocks };
}

async function pageGeneralNote(live) {
  const title = (live && live.title) || 'Untitled note';
  const images = await printImageUrls(live && live.imageIds);
  return {
    title,
    kind: 'General note',
    blocks: [{ heading: '', body: (live && live.text) || '', images }]
  };
}

function printCopyRow(printId, copyId) {
  return `<button type="button" id="${printId}" style="width:100%;margin-top:0.45rem;min-height:52px">Print</button>
      <button type="button" id="${copyId}" style="width:100%;margin-top:0.45rem;min-height:52px">Copy</button>`;
}

async function runPrint(pagePromise) {
  const page = await pagePromise;
  if (!page) { showAppStatus('Open a chapter first.', 'fail'); return; }
  printStudyPage(page);
}

async function runCopy(pagePromise) {
  const page = await pagePromise;
  if (!page) { showAppStatus('Open a chapter first.', 'fail'); return; }
  await copyStudyPage(page);
}

function openPrintCopyMenu() {
  const book = openChapterBook();
  const label = book ? (book.name + ' ' + currentChapter) : 'No chapter open';
  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">Print or copy</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      <p style="color:var(--text-dim);margin-top:0">Title, size, and bold are already set. This chapter: ${escapeHtml(label)}.</p>
      <button type="button" id="pc-text-print" style="width:100%;margin-top:0.45rem;min-height:52px">Print this chapter’s text</button>
      <button type="button" id="pc-text-copy" style="width:100%;margin-bottom:0.7rem;min-height:48px">Copy this chapter’s text</button>
      <button type="button" id="pc-notes-print" style="width:100%;min-height:52px">Print this chapter’s notes</button>
      <button type="button" id="pc-notes-copy" style="width:100%;margin-bottom:0.7rem;min-height:48px">Copy this chapter’s notes</button>
      <button type="button" id="pc-ch-print" style="width:100%;min-height:52px">Print this chapter’s summary</button>
      <button type="button" id="pc-ch-copy" style="width:100%;margin-bottom:0.7rem;min-height:48px">Copy this chapter’s summary</button>
      <button type="button" id="pc-set-print" style="width:100%;min-height:52px">Print this book’s chapter summaries</button>
      <button type="button" id="pc-set-copy" style="width:100%;margin-bottom:0.7rem;min-height:48px">Copy this book’s chapter summaries</button>
      <button type="button" id="pc-book-print" style="width:100%;min-height:52px">Print this book’s summary</button>
      <button type="button" id="pc-book-copy" style="width:100%;min-height:48px">Copy this book’s summary</button>
    </div>
  `);
  $('.close', overlay).onclick = () => closeOverlay(overlay);
  $('#pc-text-print', overlay).onclick = () => runPrint(pageChapterText());
  $('#pc-text-copy', overlay).onclick = () => runCopy(pageChapterText());
  $('#pc-notes-print', overlay).onclick = () => runPrint(pageChapterNotes());
  $('#pc-notes-copy', overlay).onclick = () => runCopy(pageChapterNotes());
  $('#pc-ch-print', overlay).onclick = () => runPrint(pageChapterSummary());
  $('#pc-ch-copy', overlay).onclick = () => runCopy(pageChapterSummary());
  $('#pc-set-print', overlay).onclick = () => runPrint(pageBookChapterSummaries());
  $('#pc-set-copy', overlay).onclick = () => runCopy(pageBookChapterSummaries());
  $('#pc-book-print', overlay).onclick = () => runPrint(pageBookSummary());
  $('#pc-book-copy', overlay).onclick = () => runCopy(pageBookSummary());
}


function openSaveChainDialog(existing) {
  const isUpdate = !!(existing && existing.id);
  const seedTitle = existing ? (existing.title || '') : '';
  const seedNote = existing ? (existing.note || '') : '';
  const overlay = showOverlay(`
    <div class="panel trail-panel">
      <div class="search-header-top">
        <h2 class="search-title" style="margin:0">${isUpdate ? 'Save chain' : 'Save as chain'}</h2>
        <button type="button" class="close search-close" aria-label="Close">×</button>
      </div>
      <p style="color:var(--text-dim);font-size:0.92em;margin:0.4rem 0 0.7rem">
        Snapshot of the current trail. Your explanation stays with the package. Later trail edits do not change this copy until you save again.
      </p>
      <label style="display:block;margin:0.4rem 0 0.25rem">Title</label>
      <input id="chain-title" class="search-box" value="${escapeHtml(seedTitle)}" placeholder="Name this chain">
      <label style="display:block;margin:0.7rem 0 0.25rem">Your explanation</label>
      <textarea id="chain-note" class="note-input" placeholder="What this chain shows you" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">${escapeHtml(seedNote)}</textarea>
      ${noteImagesMarkup()}
      <div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-top:0.9rem">
        <button type="button" id="chain-save-go">${isUpdate ? 'Save' : 'Save chain'}</button>
        ${isUpdate ? '<button type="button" id="chain-save-as">Save as new</button>' : ''}
      </div>
    </div>
  `);
  $('.search-close', overlay).onclick = () => closeOverlay(overlay);
  const chainImgs = mountNoteImages(overlay, existing && existing.imageIds);
  const go = async (asNew) => {
    const title = ($('#chain-title', overlay).value || '').trim() || 'Untitled chain';
    const note = ($('#chain-note', overlay).value || '').trim();
    const nodes = snapshotTrailNodes();
    if (!nodes.length) {
      showAppStatus('The trail is empty. Add a verse first.', 'fail');
      return;
    }
    const rec = {
      id: (!asNew && isUpdate) ? existing.id : undefined,
      title,
      note,
      nodes,
      imageIds: chainImgs.getIds(),
      createdAt: (!asNew && existing && existing.createdAt) ? existing.createdAt : undefined
    };
    try {
      await storage.saveChain(rec);
      closeOverlay(overlay);
      showAppStatus('Saved: ' + title, 'ok');
      if (currentBookId) await renderChapter(currentBookId, currentChapter, { preserveScroll: true });
    } catch (err) {
      showAppStatus('Could not save the chain.', 'fail');
    }
  };
  $('#chain-save-go', overlay).onclick = () => go(false);
  const asBtn = $('#chain-save-as', overlay);
  if (asBtn) asBtn.onclick = () => go(true);
}

async function openSavedChainsList() {
  let list = [];
  try { list = await storage.getAllChains(); } catch (_) { list = []; }
  list.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  const overlay = showOverlay(`
    <div class="panel trail-panel">
      <div class="search-header-top">
        <h2 class="search-title" style="margin:0">Saved chains</h2>
        <button type="button" class="close search-close" aria-label="Close">×</button>
      </div>
      <input id="chain-filter" class="search-box" type="search" placeholder="Filter chains" autocomplete="off" style="margin:0.5rem 0 0.4rem">
      <p style="color:var(--text-dim);font-size:0.92em;margin:0.2rem 0 0.7rem">
        Tap a title to read. Edit or Work on this from the row.
      </p>
      <div id="saved-chain-list"></div>
    </div>
  `);
  $('.search-close', overlay).onclick = () => closeOverlay(overlay);
  const el = $('#saved-chain-list', overlay);
  const filterBox = $('#chain-filter', overlay);

  function renderList() {
    // After the list is drawn (whichever way this returns), mark what the filter matched
    Promise.resolve().then(() => markFilterHits(el, filterBox && filterBox.value));
    const q = ((filterBox && filterBox.value) || '').trim().toLowerCase();
    const shown = list.filter((c) => chainMatchesFilter(c, q));
    if (!list.length) {
      el.innerHTML = '<p style="color:var(--text-dim)">None yet. Open a verse and tap Chains → Start a chain with this verse.</p>';
      return;
    }
    if (!shown.length) {
      el.innerHTML = '<p style="color:var(--text-dim)">No chain matches</p><button type="button" id="chain-filter-clear">Clear</button>';
      const clr = $('#chain-filter-clear', overlay);
      if (clr) clr.onclick = () => { filterBox.value = ''; renderList(); };
      return;
    }
    el.innerHTML = shown.map((c) => `
      <div class="saved-chain-row">
        <button type="button" class="xref-item saved-chain-open" data-id="${escapeHtml(c.id)}">
          <strong>${escapeHtml(c.title || 'Untitled chain')}</strong>
          <div class="trail-src">${(c.nodes || []).length} verse${(c.nodes || []).length === 1 ? '' : 's'}</div>
        </button>
        <div class="saved-chain-actions">
          <button type="button" class="saved-chain-edit" data-id="${escapeHtml(c.id)}">Edit</button>
          <button type="button" class="saved-chain-work" data-id="${escapeHtml(c.id)}">Work on this</button>
        </div>
      </div>
    `).join('');
    $$('.saved-chain-open', overlay).forEach((btn) => {
      btn.onclick = () => {
        closeOverlay(overlay);
        openSavedChainReader(btn.dataset.id);
      };
    });
    $$('.saved-chain-edit', overlay).forEach((btn) => {
      btn.onclick = () => {
        closeOverlay(overlay);
        openChainWorkshop(btn.dataset.id);
      };
    });
    $$('.saved-chain-work', overlay).forEach((btn) => {
      btn.onclick = () => workOnSavedChain(btn.dataset.id, overlay);
    });
  }
  if (filterBox) filterBox.oninput = () => renderList();
  renderList();
}

async function workOnSavedChain(id, overlay) {
  const chain = await storage.getChain(id);
  if (!chain) {
    alert('That chain is no longer saved.');
    return;
  }
  try { await touchChainUsed(chain); } catch (_) {}
  setOpenChain(chain);
  if (overlay) closeOverlay(overlay);
  openSavedChainReader(chain.id);
}

async function openSavedChainReader(id) {
  const chain = await storage.getChain(id);
  if (!chain) {
    alert('That chain is no longer saved.');
    chainRead = { id: null, index: 0, title: '' };
    persistChainRead();
    updateChainReadBar();
    return;
  }
  const nodes = Array.isArray(chain.nodes) ? chain.nodes : [];
  if (chainRead.id === id) {
    if (chainRead.index < 0 || chainRead.index >= nodes.length) chainRead.index = 0;
    chainRead.title = chain.title || 'Untitled chain';
    chainRead.count = nodes.length;
    persistChainRead();
    updateChainReadBar();
  } else {
    chainRead = { id: chain.id, index: 0, title: chain.title || 'Untitled chain', count: nodes.length };
    persistChainRead();
  }

  const overlay = showOverlay(`
    <div class="panel search-panel chain-reader">
      <div class="search-header">
        <div class="search-header-top">
          <h2 class="search-title">${escapeHtml(chain.title || 'Untitled chain')}</h2>
          <button type="button" class="close search-close" aria-label="Close">×</button>
        </div>
        <div class="chain-nav-row">
          <button type="button" id="chain-prev">Previous</button>
          <span class="chain-pos">${nodes.length ? ((chainRead.index || 0) + 1) + ' of ' + nodes.length : '0'}</span>
          <button type="button" id="chain-next">Next</button>
        </div>
      </div>
      <div class="search-body" id="chain-read-list"></div>
      <div class="chain-reader-foot">
        <button type="button" id="chain-copy">Copy for message</button>
        <button type="button" id="chain-edit">Edit</button>
        <button type="button" id="chain-compare">Compare hops</button>
        <button type="button" id="chain-del">Delete</button>
      </div>
    </div>
  `);
  $('.search-close', overlay).onclick = () => closeOverlay(overlay);
  const list = $('#chain-read-list', overlay);
  const expl = chain.note
    ? `<details class="chain-expl-box"><summary>Explanation</summary><p class="chain-expl">${escapeHtml(chain.note)}</p></details>`
    : '';
  const imgStrip = (Array.isArray(chain.imageIds) && chain.imageIds.length)
    ? `<div class="note-thumbs note-thumbs-readonly" id="chain-read-thumbs">${chain.imageIds.map((id) =>
        `<button type="button" class="note-thumb-open" data-id="${escapeHtml(id)}"><img alt="" data-src-id="${escapeHtml(id)}"></button>`
      ).join('')}</div>`
    : '';

  async function openHop(i) {
    if (i < 0 || i >= nodes.length) return;
    chainRead.id = chain.id;
    chainRead.index = i;
    chainRead.title = chain.title || 'Untitled chain';
    chainRead.count = nodes.length;
    chainRead.active = true;
    persistChainRead();
    updateChainReadBar();
    closeOverlay(overlay);
    await jumpToRef(nodes[i].key);
  }

  if (!nodes.length) {
    list.innerHTML = expl + imgStrip + '<p style="color:var(--text-dim)">This chain has no verses.</p>';
  } else {
    list.innerHTML = expl + imgStrip + nodes.map((n, i) => `
      <button type="button" class="xref-item chain-hop${i === chainRead.index ? ' is-current' : ''}" data-i="${i}">
        <span class="trail-idx">${i + 1}</span>
        ${escapeHtml(n.label || n.key)}
        ${n.note ? '<div class="trail-src">' + escapeHtml(n.note) + '</div>' : ''}
      </button>
    `).join('');
    $$('.chain-hop', overlay).forEach((btn) => {
      btn.onclick = () => openHop(+btn.dataset.i);
    });
  }

  const thumbsBox = $('#chain-read-thumbs', overlay);
  if (thumbsBox) {
    thumbsBox.querySelectorAll('img[data-src-id]').forEach(async (img) => {
      const url = await noteImageObjectUrl(img.getAttribute('data-src-id'));
      if (url) img.src = url;
    });
    thumbsBox.querySelectorAll('.note-thumb-open').forEach((btn) => {
      btn.onclick = async () => {
        const url = await noteImageObjectUrl(btn.dataset.id);
        openNoteImageViewer(url, chain.title || 'Saved image');
      };
    });
  }
  $('#chain-prev', overlay).onclick = () => openHop(Math.max(0, (chainRead.index || 0) - 1));
  $('#chain-next', overlay).onclick = () => openHop(Math.min(nodes.length - 1, (chainRead.index || 0) + 1));
  $('#chain-copy', overlay).onclick = async () => {
    const ok = await copyText(formatChainLetter(chain));
    showAppStatus(ok ? 'Copied. Paste into Gmail or Messages.' : 'Could not copy.', ok ? 'ok' : 'fail');
  };
  $('#chain-edit', overlay).onclick = () => {
    closeOverlay(overlay);
    openChainWorkshop(chain.id);
  };
  const cmpBtn = $('#chain-compare', overlay);
  if (cmpBtn) {
    cmpBtn.onclick = () => {
      if (nodes.length < 2) {
        showAppStatus('Need two hops to compare.', 'fail');
        return;
      }
      const opts = nodes.map((n, i) => {
        const parsed = bible.parseKey(n.key);
        const meta = bible.CANONICAL_BOOKS.find((b) => b.id === parsed.bookId);
        const label = (meta ? meta.name : parsed.bookId) + ' ' + parsed.chapter + ':' + parsed.verse;
        return `<option value="${i}">${i + 1}. ${escapeHtml(label)}</option>`;
      }).join('');
      const box = document.createElement('div');
      box.className = 'chain-compare';
      box.innerHTML = `<div class="chain-compare-picks">
          <select id="cmp-a">${opts}</select>
          <select id="cmp-b">${opts}</select>
        </div>
        <div id="cmp-out"></div>`;
      list.prepend(box);
      const aSel = $('#cmp-a', box);
      const bSel = $('#cmp-b', box);
      if (nodes.length > 1) bSel.value = '1';
      function paintCompare() {
        const ia = +aSel.value;
        const ib = +bSel.value;
        const a = nodes[ia];
        const b = nodes[ib];
        const pa = bible.parseKey(a.key);
        const pb = bible.parseKey(b.key);
        const ta = bible.getVerseText(books, pa.bookId, pa.chapter, pa.verse) || '(book not loaded)';
        const tb = bible.getVerseText(books, pb.bookId, pb.chapter, pb.verse) || '(book not loaded)';
        $('#cmp-out', box).innerHTML = `<div class="chain-compare-cols">
          <div><strong>${escapeHtml(aSel.options[aSel.selectedIndex].text)}</strong><p>${escapeHtml(ta)}</p></div>
          <div><strong>${escapeHtml(bSel.options[bSel.selectedIndex].text)}</strong><p>${escapeHtml(tb)}</p></div>
        </div>`;
      }
      aSel.onchange = paintCompare;
      bSel.onchange = paintCompare;
      paintCompare();
    };
  }
  $('#chain-del', overlay).onclick = async () => {
    if (!confirm('Delete this saved chain? The verses themselves stay in the Bible.')) return;
    try { await storage.deleteNoteImages(chain.imageIds || []); } catch (_) {}
    await storage.deleteChain(chain.id);
    if (chainRead.id === chain.id) {
      chainRead = { id: null, index: 0, title: '' };
      persistChainRead();
      updateChainReadBar();
    }
    closeOverlay(overlay);
    if (currentBookId) await renderChapter(currentBookId, currentChapter, { preserveScroll: true });
  };
}

async function openChainWorkshop(id) {
  const chain = await storage.getChain(id);
  if (!chain) {
    alert('That chain is no longer saved.');
    return;
  }
  if (!Array.isArray(chain.nodes)) chain.nodes = [];
  const overlay = showOverlay(`
    <div class="panel trail-panel">
      <div class="search-header-top">
        <h2 class="search-title" style="margin:0">Edit chain</h2>
        <button type="button" class="close search-close" aria-label="Close">×</button>
      </div>
      <label style="display:block;margin:0.4rem 0 0.25rem">Title</label>
      <input id="chain-title" class="search-box" value="${escapeHtml(chain.title || '')}" placeholder="Name this chain">
      <label style="display:block;margin:0.7rem 0 0.25rem">Your explanation</label>
      <textarea id="chain-note" class="note-input" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">${escapeHtml(chain.note || '')}</textarea>
      ${noteImagesMarkup()}
      <p style="margin:0.8rem 0 0.35rem;font-weight:700">Hops</p>
      <div id="ws-hops"></div>
      <div class="ws-add-row">
        <button type="button" id="ws-add-current">Add current verse</button>
      </div>
      <label style="display:block;margin:0.7rem 0 0.25rem">Add a reference</label>
      <div class="ws-add-row">
        <input id="ws-ref" class="search-box" placeholder="John 3:16 or jhn.3.16" autocomplete="off">
        <button type="button" id="ws-add-ref">Add</button>
      </div>
      <p id="ws-msg" style="color:var(--text-dim);font-size:0.9em;min-height:1.2em"></p>
      <div style="margin-top:0.6rem"><button type="button" id="chain-save-meta">Save</button></div>
    </div>
  `);
  $('.search-close', overlay).onclick = () => closeOverlay(overlay);
  const wsImgs = mountNoteImages(overlay, chain.imageIds);
  const hopsEl = $('#ws-hops', overlay);
  const msg = $('#ws-msg', overlay);
  function setMsg(s) { if (msg) msg.textContent = s || ''; }

  function drawHops() {
    if (!chain.nodes.length) {
      hopsEl.innerHTML = '<p style="color:var(--text-dim)">No verses in this chain.</p>';
      return;
    }
    hopsEl.innerHTML = chain.nodes.map((n, i) => `
      <div class="ws-hop-row">
        <span class="trail-idx">${i + 1}</span>
        <span class="ws-hop-label">${escapeHtml(n.label || n.key)}</span>
        <button type="button" class="ws-hop-remove" data-i="${i}">Remove</button>
      </div>
    `).join('');
    $$('.ws-hop-remove', overlay).forEach((btn) => {
      btn.onclick = () => {
        const i = +btn.dataset.i;
        chain.nodes.splice(i, 1);
        setMsg('');
        drawHops();
      };
    });
  }
  drawHops();

  $('#ws-add-current', overlay).onclick = () => {
    const key = getNearestVerseKey();
    if (!key) { setMsg('No verse is in view.'); return; }
    if (chain.nodes.some((n) => n.key === key)) { setMsg('Already in the chain.'); return; }
    chain.nodes.push(makeHop(key, 'workshop'));
    setMsg('');
    drawHops();
  };
  $('#ws-add-ref', overlay).onclick = () => {
    const raw = ($('#ws-ref', overlay).value || '').trim();
    if (!raw) return;
    const parsed = parseUserRef(raw);
    if (!parsed || !parsed.key) { setMsg('Could not read that reference.'); return; }
    if (chain.nodes.some((n) => n.key === parsed.key)) { setMsg('Already in the chain.'); return; }
    chain.nodes.push(makeHop(parsed.key, 'workshop'));
    $('#ws-ref', overlay).value = '';
    setMsg('');
    drawHops();
  };
  $('#chain-save-meta', overlay).onclick = async () => {
    chain.title = ($('#chain-title', overlay).value || '').trim() || 'Untitled chain';
    chain.note = ($('#chain-note', overlay).value || '').trim();
    chain.imageIds = wsImgs.getIds();
    await storage.saveChain(chain);
    setOpenChain(chain);
    closeOverlay(overlay);
    openSavedChainReader(chain.id);
  };
}

function openStartChainFromVerse(key) {
  const label = formatKeyLabel(key);
  const overlay = showOverlay(`
    <div class="panel trail-panel">
      <div class="search-header-top">
        <h2 class="search-title" style="margin:0">New chain</h2>
        <button type="button" class="close search-close" aria-label="Close">×</button>
      </div>
      <p style="color:var(--text-dim);font-size:0.92em;margin:0.4rem 0 0.7rem">
        This chain begins at <strong>${escapeHtml(label)}</strong>. Name it and add what it shows you. You can add more verses later.
      </p>
      <label style="display:block;margin:0.4rem 0 0.25rem">Title</label>
      <input id="chain-title" class="search-box" value="" placeholder="Name this chain">
      <label style="display:block;margin:0.7rem 0 0.25rem">Your explanation</label>
      <textarea id="chain-note" class="note-input" placeholder="What this chain shows you" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>
      ${noteImagesMarkup()}
      <div style="margin-top:0.9rem"><button type="button" id="chain-start-go">Save chain</button></div>
    </div>
  `);
  $('.search-close', overlay).onclick = () => closeOverlay(overlay);
  const startImgs = mountNoteImages(overlay, []);
  $('#chain-start-go', overlay).onclick = async () => {
    const title = ($('#chain-title', overlay).value || '').trim() || 'Untitled chain';
    const note = ($('#chain-note', overlay).value || '').trim();
    const node = makeHop(key, 'start');
    try {
      const saved = await storage.saveChain({ title, note, nodes: [node], imageIds: startImgs.getIds() });
      setOpenChain(saved, 0);
      closeOverlay(overlay);
      if (currentBookId) await renderChapter(currentBookId, currentChapter, { preserveScroll: true });
      openSavedChainReader(saved.id);
    } catch (err) {
      alert('Could not save the chain.');
    }
  };
}

async function pickChainThenAdd(key, parentOverlay) {
  let all = [];
  try { all = await storage.getAllChains(); } catch (_) { all = []; }
  all.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  const pick = showOverlay(`
    <div class="panel trail-panel">
      <div class="search-header-top">
        <h2 class="search-title" style="margin:0">Add to which chain?</h2>
        <button type="button" class="close search-close" aria-label="Close">×</button>
      </div>
      <div id="pick-list"></div>
      <div style="margin-top:0.7rem">
        <button type="button" id="pick-start-new" class="btn-import-testament">Start a new chain with this verse</button>
      </div>
    </div>
  `);
  $('.search-close', pick).onclick = () => closeOverlay(pick);
  if (!all.length) {
    $('#pick-list', pick).innerHTML = '<p style="color:var(--text-dim)">No saved chain yet.</p>';
  } else {
    $('#pick-list', pick).innerHTML = all.map((c) => `
      <button type="button" class="xref-item pick-chain" data-id="${escapeHtml(c.id)}">${escapeHtml(c.title || 'Untitled chain')}</button>
    `).join('');
    $$('.pick-chain', pick).forEach((btn) => {
      btn.onclick = async () => {
        const chain = await storage.getChain(btn.dataset.id);
        if (!chain) return;
        const result = await addKeyToSavedChain(chain, key, 'add');
        setOpenChain(result.chain);
        closeOverlay(pick);
        if (parentOverlay) closeOverlay(parentOverlay);
        if (currentBookId) await renderChapter(currentBookId, currentChapter, { preserveScroll: true });
      };
    });
  }
  $('#pick-start-new', pick).onclick = () => {
    closeOverlay(pick);
    if (parentOverlay) closeOverlay(parentOverlay);
    openStartChainFromVerse(key);
  };
}

async function addThisVerseToOpenChain(key, parentOverlay) {
  if (!chainRead.id) {
    await pickChainThenAdd(key, parentOverlay);
    return;
  }
  const chain = await storage.getChain(chainRead.id);
  if (!chain) {
    chainRead = { id: null, index: 0, title: '' };
    persistChainRead();
    updateChainReadBar();
    await pickChainThenAdd(key, parentOverlay);
    return;
  }
  const result = await addKeyToSavedChain(chain, key, 'add');
  setOpenChain(result.chain);
  if (parentOverlay) closeOverlay(parentOverlay);
  if (currentBookId) await renderChapter(currentBookId, currentChapter, { preserveScroll: true });
}

async function openVerseChains(key) {
  let mine = [];
  let all = [];
  try {
    all = await storage.getAllChains();
    mine = all.filter((c) => Array.isArray(c.nodes) && c.nodes.some((n) => n && n.key === key));
  } catch (_) {}
  const overlay = showOverlay(`
    <div class="panel trail-panel">
      <div class="search-header-top">
        <h2 class="search-title" style="margin:0">Chains · ${escapeHtml(formatKeyLabel(key))}</h2>
        <button type="button" class="close search-close" aria-label="Close">×</button>
      </div>
      <p style="color:var(--text-dim);font-size:0.92em;margin:0.4rem 0 0.6rem">
        Chains that contain this verse. Add uses the open chain.
      </p>
      <div id="verse-chain-list"></div>
      <div style="display:flex;flex-direction:column;gap:0.45rem;margin-top:0.8rem">
        <button type="button" id="vc-add-open" class="btn-import-testament">Add this verse</button>
        <button type="button" id="vc-add-other">Add to a different chain…</button>
        <button type="button" id="vc-start">Start a chain with this verse</button>
      </div>
    </div>
  `);
  $('.search-close', overlay).onclick = () => closeOverlay(overlay);
  const el = $('#verse-chain-list', overlay);
  if (!mine.length) {
    el.innerHTML = '<p style="color:var(--text-dim)">Not in a saved chain yet.</p>';
  } else {
    el.innerHTML = mine.map((c) => `
      <button type="button" class="xref-item vc-open" data-id="${escapeHtml(c.id)}">
        <strong>${escapeHtml(c.title || 'Untitled chain')}</strong>
        <div class="trail-src">${(c.nodes || []).length} verses</div>
      </button>
    `).join('');
    $$('.vc-open', overlay).forEach((btn) => {
      btn.onclick = () => {
        closeOverlay(overlay);
        openSavedChainReader(btn.dataset.id);
      };
    });
  }
  $('#vc-add-open', overlay).onclick = () => addThisVerseToOpenChain(key, overlay);
  $('#vc-add-other', overlay).onclick = () => pickChainThenAdd(key, overlay);
  $('#vc-start', overlay).onclick = () => {
    closeOverlay(overlay);
    openStartChainFromVerse(key);
  };
}

/** Nearest verse currently near the top of the main scroll viewport (for Search origin). */
function getNearestVerseKey() {
  const main = document.getElementById('main');
  if (!main) return null;
  const verses = main.querySelectorAll('.verse[data-key]');
  if (!verses.length) return null;
  const mainTop = main.getBoundingClientRect().top;
  let best = null;
  let bestDist = Infinity;
  for (const el of verses) {
    const dist = Math.abs(el.getBoundingClientRect().top - mainTop - 8);
    if (dist < bestDist) {
      bestDist = dist;
      best = el.dataset.key;
    }
  }
  return best;
}

function installChromeAutoHide() {
  const main = document.getElementById('main');
  if (!main) return;
  if (main._chromeBound) return;
  main._chromeBound = true;
  lastScrollTop = main.scrollTop || 0;

  // Reading scroll hides controls. Chapter arrows do not — they pause hide.
  main.addEventListener('scroll', () => {
    const st = main.scrollTop;
    const delta = Math.abs(st - lastScrollTop);
    lastScrollTop = st;
    if (chromeHidePaused) return;
    if (delta < 4) return; // ignore tiny jitter
    if (!chromeHidden) hideChrome();
  }, { passive: true });
  // No click-to-show on verse background — Controls button only.
}


async function changeFont(delta) {
  settings.fontSize = Math.max(0.95, Math.min(2.4, +(settings.fontSize + delta).toFixed(2)));
  applySettings();
  await storage.saveSettings(settings);
}

// Previous / Next move through the Bible in canonical order. At the first or last chapter of a
// book they cross into the neighbouring book and say so on the message line (v7.0.42).
async function changeChapter(dir) {
  const book = books.find(b => b.id === currentBookId);
  if (!book) {
    alert('No book loaded.');
    return;
  }
  const lastOf = (bk) => Math.max(0, ...(bk.chapters || []).map((c) => Number(c.number) || 0)) || (bk.chapters || []).length;
  let targetBook = book;
  let ch = currentChapter + dir;
  let crossNote = '';
  if (ch < 1 || ch > lastOf(book)) {
    const canon = bible.CANONICAL_BOOKS;
    const at = canon.findIndex((b) => b.id === currentBookId);
    const nb = at >= 0 ? canon[at + dir] : null;
    if (!nb) {
      showAppStatus(dir < 0
        ? book.name + ' ' + currentChapter + ' is the first chapter of the Bible.'
        : book.name + ' ' + currentChapter + ' is the last chapter of the Bible.', 'info');
      return;
    }
    const loaded = books.find((b) => b.id === nb.id);
    if (!loaded || !(loaded.chapters || []).length) {
      showAppStatus(nb.name + ' is not loaded on this device. Load it from Books.', 'info');
      return;
    }
    targetBook = loaded;
    ch = dir < 0 ? lastOf(loaded) : 1;
    crossNote = 'Now in ' + loaded.name + ' ' + ch + ' (' + (dir < 0 ? 'previous' : 'next') + ' book).';
  }
  if (!(await requireAnchorLeaveOk())) return;
  skipAnchorLeaveCheck = true;
  // Chapter arrows live in Controls. Keep the panel open so Set Anchor
  // can be used on the new chapter without reopening Controls.
  pauseChromeHide(600);
  currentChapter = ch;
  await renderChapter(targetBook.id, currentChapter);
  await storage.saveLastPosition({ bookId: targetBook.id, chapter: currentChapter });
  updateChapterButtons();
  showChrome();
  pauseChromeHide(600);
  if (crossNote) showAppStatus(crossNote, 'info');
}

function updateChapterButtons() {
  const book = books.find(b => b.id === currentBookId);
  const prev = document.getElementById('btn-prev-ch');
  const next = document.getElementById('btn-next-ch');
  if (!prev || !next) return;
  if (!book) {
    prev.disabled = true;
    next.disabled = true;
    return;
  }
  // Arrows stay on at a book's edge: they cross into the neighbouring book (or say why they cannot).
  prev.disabled = false;
  next.disabled = false;
}

// ---------- Chapter rendering ----------


// ---------- Highlight range helpers (v3.1) ----------
function normalizeRanges(raw, textLen) {
  if (!raw) return [];
  if (raw._legacyColors) {
    return raw._legacyColors.map(c => ({ color: c, start: 0, end: textLen }));
  }
  if (Array.isArray(raw) && raw.length && typeof raw[0] === "string") {
    return raw.map(c => ({ color: c, start: 0, end: textLen }));
  }
  const ranges = Array.isArray(raw) ? raw : [];
  return ranges
    .filter(r => r && r.color != null)
    .map(r => ({
      color: r.color,
      start: Math.max(0, Math.min(textLen, +r.start || 0)),
      end: Math.max(0, Math.min(textLen, +r.end || textLen))
    }))
    .filter(r => r.end > r.start);
}

/**
 * Build verse HTML with solid highlight fills + optional Tap-a-word Strong's wrappers.
 * When enableTap is true, every alphabetic word is wrapped in .tap-word so it can be
 * tapped for Strong's. Outlines appear ONLY on user-marked words (.marked):
 *   - marked, no highlight → soft fixed accent (CSS --tap-outline-default)
 *   - marked + highlight → brighter version of that highlight color (never disappears)
 * Marks are per occurrence (character start offset). Text offsets stay intact for selection.
 * @param {Set<number>|number[]} markedStarts – start offsets of user-marked words in this verse
 */
function buildColoredHtml(text, ranges, enableTap = false, markedStarts = null, previewItems = null) {
  if (!ranges.length && !enableTap) return escapeHtml(text);
  const marked = markedStarts instanceof Set
    ? markedStarts
    : new Set(Array.isArray(markedStarts) ? markedStarts : []);
  const len = text.length;
  // Last range wins on any overlapping pixels (apply logic punches holes first)
  const cover = Array.from({ length: len }, () => null);
  for (const r of ranges) {
    for (let i = r.start; i < r.end; i++) {
      if (i >= 0 && i < len) cover[i] = r.color;
    }
  }
  let html = "";
  let i = 0;
  while (i < len) {
    const col = cover[i];
    let j = i + 1;
    while (j < len && cover[j] === col) j++;
    const rawSlice = text.slice(i, j);
    if (enableTap) {
      // Split run into words (letter + optional apostrophes) and non-word runs
      const wordRe = /[A-Za-z][A-Za-z']*/g;
      let last = 0;
      let m;
      while ((m = wordRe.exec(rawSlice)) !== null) {
        if (m.index > last) {
          html += escapeHtml(rawSlice.slice(last, m.index));
        }
        const word = m[0];
        const esc = escapeHtml(word);
        const absStart = i + m.index;
        const isMarked = marked.has(absStart);
        const markCls = isMarked ? ' marked' : '';
        let preview = null;
        let dropped = null;
        if (previewItems && previewItems.length) {
          preview = previewItems.find(it => it.keep && absStart >= it.start && absStart < it.end) || null;
          if (!preview) dropped = previewItems.find(it => !it.keep && absStart >= it.start && absStart < it.end) || null;
        }
        const selected = !!(preview && colorSession && colorSession.mode === "suggest" && colorSession.selectedStart === preview.start);
        const previewMeta = preview ? analyze.getColorMeta(preview.colorId) : null;
        const previewCls = preview
          ? ` tap-suggest tap-suggest-${preview.colorId}${selected ? " tap-suggest-on" : ""}`
          : (dropped ? " tap-suggest-off" : "");
        const previewTitle = preview
          ? ` title="${escapeHtml(preview.reason)}"`
          : (dropped ? ' title="Dropped. Tap to bring it back."' : "");
        const suggestVar = previewMeta && previewMeta.hex ? `;--suggest-bg:${previewMeta.hex}` : "";
        if (col) {
          const meta = analyze.getColorMeta(col);
          const bg = (meta && meta.hex) ? meta.hex : "#666666";
          const fg = (meta && meta.text) ? meta.text : analyze.contrastTextColor(bg);
          // Outline color only needed when marked; brighter version of highlight
          const outlineStyle = isMarked
            ? `;--tap-outline:${analyze.outlineColorForHighlight(bg)}`
            : '';
          html += `<span class="hl tap-word${markCls}${previewCls}" data-color="${col}" data-word="${esc}" data-start="${absStart}"${previewTitle} style="background-color:${bg};color:${fg};-webkit-text-fill-color:${fg}${outlineStyle}${suggestVar}">${esc}</span>`;
        } else {
          html += `<span class="tap-word${markCls}${previewCls}" data-word="${esc}" data-start="${absStart}"${previewTitle}${suggestVar ? ` style="${suggestVar.slice(1)}"` : ""}>${esc}</span>`;
        }
        last = m.index + word.length;
      }
      if (last < rawSlice.length) html += escapeHtml(rawSlice.slice(last));
    } else {
      const slice = escapeHtml(rawSlice);
      if (col) {
        const meta = analyze.getColorMeta(col);
        // True solid background fill + mandatory pure black/white text for max contrast
        const bg = (meta && meta.hex) ? meta.hex : "#666666";
        const fg = (meta && meta.text) ? meta.text : analyze.contrastTextColor(bg);
        html += `<span class="hl" data-color="${col}" style="background-color:${bg};color:${fg};-webkit-text-fill-color:${fg}">${slice}</span>`;
      } else {
        html += slice;
      }
    }
    i = j;
  }
  return html;
}

function uniqueColors(ranges) {
  const seen = [];
  for (const r of ranges) {
    if (!seen.includes(r.color)) seen.push(r.color);
  }
  return seen;
}


let pendingSelection = null; // { key, start, end, text } — never cleared by a failed capture
let colorSession = null; // { key, sense } — tray stays open across groups. Step 1 only.


/**
 * Locate `selected` inside `plain`, preferring the occurrence nearest to approxStart.
 * range.toString() is the source of truth for what the user highlighted.
 */
function locateSelected(plain, selected, approxStart) {
  if (!selected || !plain) return null;
  const len = selected.length;
  if (len === 0) return null;
  if (approxStart >= 0 && plain.slice(approxStart, approxStart + len) === selected) {
    return { start: approxStart, end: approxStart + len };
  }
  let best = -1;
  let bestDist = Infinity;
  let from = 0;
  while (from <= plain.length - len) {
    const idx = plain.indexOf(selected, from);
    if (idx < 0) break;
    const dist = Math.abs(idx - approxStart);
    if (dist < bestDist) {
      bestDist = dist;
      best = idx;
      if (dist === 0) break;
    }
    from = idx + 1;
  }
  if (best < 0) return null;
  return { start: best, end: best + len };
}

/** Strip a leading verse number that iOS often includes in the selection string. */
function stripLeadingVerseNum(selected) {
  if (!selected) return selected;
  // "1 In", "12 In", "1In", "1\nIn", " 1  In"
  return selected.replace(/^\s*\d+\s*/, '');
}


/**
 * Map the live DOM selection to start/end offsets inside .verse-text.
 *
 * Method: clamp the selection range to .verse-text, then measure character
 * offsets from the text nodes only. No string search. This is the reliable
 * path for first-word / first-two-words / full-verse on iOS.
 */
function getSelectionOffsets(textEl) {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount || !textEl) return null;

  let range;
  try {
    range = sel.getRangeAt(0);
  } catch (_) {
    return null;
  }

  const verseEl = textEl.closest('.verse');
  const ancestor = range.commonAncestorContainer;
  const insideText = textEl === ancestor || textEl.contains(ancestor);
  const insideVerse = verseEl && (verseEl === ancestor || verseEl.contains(ancestor));
  if (!insideText && !insideVerse) return null;

  const plain = textEl.textContent || '';
  if (!plain) return null;

  // Range that covers the entire verse text
  const textRange = document.createRange();
  try {
    textRange.selectNodeContents(textEl);
  } catch (_) {
    return null;
  }

  // Clamp selection to textEl boundaries (drops verse-num and anything outside)
  const clamped = range.cloneRange();
  try {
    if (clamped.compareBoundaryPoints(Range.START_TO_START, textRange) < 0) {
      clamped.setStart(textRange.startContainer, textRange.startOffset);
    }
    if (clamped.compareBoundaryPoints(Range.END_TO_END, textRange) > 0) {
      clamped.setEnd(textRange.endContainer, textRange.endOffset);
    }
  } catch (_) {
    return null;
  }

  // If clamp left an empty range, nothing usable inside verse text
  if (clamped.collapsed) return null;

  let selected = '';
  try {
    selected = clamped.toString();
  } catch (_) {
    return null;
  }
  if (!selected) return null;

  // Character offset from start of textEl to start of clamped range
  let start = 0;
  try {
    const pre = document.createRange();
    pre.selectNodeContents(textEl);
    pre.setEnd(clamped.startContainer, clamped.startOffset);
    start = pre.toString().length;
  } catch (_) {
    // Fallback: walk text nodes
    try {
      if (clamped.startContainer.nodeType === Node.TEXT_NODE && textEl.contains(clamped.startContainer)) {
        const walker = document.createTreeWalker(textEl, NodeFilter.SHOW_TEXT);
        let acc = 0;
        while (walker.nextNode()) {
          const n = walker.currentNode;
          if (n === clamped.startContainer) {
            acc += Math.min(n.nodeValue.length, clamped.startOffset);
            break;
          }
          acc += n.nodeValue.length;
        }
        start = acc;
      }
    } catch (__) {
      start = 0;
    }
  }

  start = Math.max(0, Math.min(plain.length, start));
  let end = start + selected.length;
  end = Math.max(start, Math.min(plain.length, end));

  // If measurement drifted (iOS quirks), re-sync by locating selected text near start
  const slice = plain.slice(start, end);
  if (slice !== selected) {
    const located = locateSelected(plain, selected, start);
    if (located) {
      start = located.start;
      end = located.end;
    } else {
      // Strip verse-num leftovers from selected string and try again
      const trimmed = stripLeadingVerseNum(selected).trim();
      if (trimmed && trimmed !== selected) {
        const loc2 = locateSelected(plain, trimmed, start);
        if (loc2) {
          start = loc2.start;
          end = loc2.end;
          selected = trimmed;
        }
      }
    }
  }

  if (end <= start) return null;

  return {
    start,
    end,
    text: plain.slice(start, end),
    plainLen: plain.length
  };
}

function captureSelectionFromVerse(key) {
  const verseEl = document.getElementById('v-' + key.replace(/\./g, '-'));
  if (!verseEl) return null;
  const textEl = verseEl.querySelector('.verse-text');
  if (!textEl) return null;
  const result = getSelectionOffsets(textEl);
  if (!result) return null; // do not wipe pendingSelection on failure
  pendingSelection = { key, start: result.start, end: result.end, text: result.text };
  return pendingSelection;
}

function installSelectionWatchers(main) {
  // Save selection whenever it is non-empty. Never clear on collapse —
  // collapse happens the instant the user taps Color on mobile.
  const save = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    let node = sel.anchorNode;
    while (node && node !== main) {
      if (node.classList && node.classList.contains("verse") && node.dataset.key) {
        captureSelectionFromVerse(node.dataset.key);
        return;
      }
      node = node.parentNode;
    }
  };
  const saveAndLabel = () => { save(); refreshColorTrayLabel(); };
  main.addEventListener("mouseup", saveAndLabel);
  main.addEventListener("touchend", saveAndLabel, { passive: true });
  document.addEventListener("selectionchange", () => {
    clearTimeout(installSelectionWatchers._t);
    installSelectionWatchers._t = setTimeout(saveAndLabel, 30);
  });
}



function structDraftKey(userKey) {
  return 'kjv-struct-draft:' + userKey;
}
function loadStructDraft(userKey) {
  try { return localStorage.getItem(structDraftKey(userKey)) || ''; } catch (_) { return ''; }
}
function saveStructDraft(userKey, text) {
  try {
    const key = structDraftKey(userKey);
    if (text && String(text).trim()) localStorage.setItem(key, text);
    else localStorage.removeItem(key);
  } catch (_) {}
}
function clearStructDraft(userKey) {
  try { localStorage.removeItem(structDraftKey(userKey)); } catch (_) {}
}
// v7.0.44: an outline typed in the Structure box but never saved lives only as a draft.
// The chapter study, the letter bar and the narrator read SAVED structures only, so a draft
// looked like "no literary structure". This saves the draft for real.
async function saveStructDraftAsStructure(userKey, rawText) {
  let text = String(rawText == null ? loadStructDraft(userKey) : rawText).trim();
  if (!text) return false;
  text = normalizeOutlineLabels(text);
  const parsed = parseStructureFromOutline(text);
  if (!parsed || !Array.isArray(parsed.elements) || !parsed.elements.length) {
    showAppStatus('That outline has no lines the app can read. Each line needs a letter, then verses, then a note, like: A  1-4  note', 'fail');
    return false;
  }
  await storage.saveLiteraryStructure(userKey, text, parsed);
  clearStructDraft(userKey);
  showAppStatus('Structure saved.', 'ok');
  refreshOpenChapterStudyBar();
  return true;
}
function wireStructDraftAutosave(textarea, userKey, overlay) {
  if (!textarea) return;
  let timer = null;
  const persist = () => saveStructDraft(userKey, textarea.value || '');
  const debounced = () => {
    clearTimeout(timer);
    timer = setTimeout(persist, 350);
  };
  textarea.addEventListener('input', debounced);
  textarea.addEventListener('blur', persist);
  const onVis = () => { if (document.visibilityState === 'hidden') persist(); };
  const onUnload = () => persist();
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('beforeunload', onUnload);
  // clean up when overlay closes
  const origClose = overlay.querySelector('.search-close');
  if (origClose) {
    const prev = origClose.onclick;
    origClose.onclick = (e) => {
      persist();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('beforeunload', onUnload);
      if (prev) prev(e);
    };
  }
  // also persist on any overlay removal via MutationObserver or just leave listeners (they are cheap)
}

async function openChapterStructure(book, chapterNum) {
  if (!book) return;
  const bookName = book.name;
  const chapter = chapterNum;
  const userKey = book.id + '.' + chapter;
  const userRec = await getStructureRec(userKey).catch(() => null);
  const staticData = getLiteraryStructure(bookName, chapter);

  let displayText = '';
  let isUser = false;
  if (userRec && userRec.outlineText) {
    displayText = userRec.outlineText;
    isUser = true;
  } else if (staticData && Array.isArray(staticData.outline) && staticData.outline.length) {
    displayText = staticData.outline.map(item =>
      (item.label || '') + '  ' + (item.range || '') + (item.note ? '  —  ' + item.note : '')
    ).join('\n');
  }

  const draft = loadStructDraft(userKey);
  const hasDraft = !!(draft && draft.trim());
  const hasOutline = !!displayText;

  let body = '';
  if (hasOutline) {
    body = '<pre style="white-space:pre-wrap;font-family:inherit;margin:0 0 0.8rem;line-height:1.4">' + escapeHtml(displayText) + '</pre>' +
      '<div style="display:flex;gap:0.4rem;flex-wrap:wrap">' +
        '<button type="button" id="struct-edit" style="flex:1;min-height:48px">Edit</button>' +
        (isUser ? '<button type="button" id="struct-delete" class="quiet" style="flex:1;min-height:48px">Delete</button>' : '') +
        '<button type="button" id="struct-copy" style="flex:1;min-height:48px">Copy outline</button>' +
      '</div>';
  } else {
    body = '<p class="theme-note">No structure note for this chapter yet.</p>' +
      (hasDraft ? '<p class="theme-note" style="margin:0 0 0.4rem;color:var(--warn,#f2c94c)"><b>This outline is not saved yet.</b> Tap Save outline below so Chapter study and the letter buttons can use it.</p>' : '') +
      '<textarea id="struct-input" style="width:100%;min-height:160px;margin:0.5rem 0;font-family:inherit;font-size:1rem;padding:0.4rem" placeholder="Paste or type an outline here…\n\nA  1:1-4  note\nB  1:5-8  note\nX  1:9-12  center\nB′ 1:13-16 note\nA′ 1:17-18 note">' + escapeHtml(hasDraft ? draft : '') + '</textarea>' +
      '<div style="display:flex;gap:0.4rem;flex-wrap:wrap">' +
        '<button type="button" id="struct-save" style="flex:1;min-height:48px">Save outline</button>' +
        '<button type="button" id="struct-prompt" class="quiet" style="flex:1;min-height:48px">Copy AI prompt</button>' +
      '</div>';
  }

  const overlay = showOverlay(
    '<div class="panel" style="max-width:540px">' +
      '<div class="search-header"><div class="search-header-top"><h2 class="search-title">Structure — ' + escapeHtml(bookName) + ' ' + chapter + '</h2>' +
      '<button type="button" class="close search-close" aria-label="Close">×</button></div></div>' +
      '<div class="search-body" style="padding:0.6rem 0.8rem">' + body + '</div></div>'
  );
  $('.search-close', overlay).onclick = () => closeOverlay(overlay);

  const copyOutline = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      showAppStatus('Copied.', 'ok');
    } catch (_) {
      showAppStatus('Could not copy.', 'fail');
    }
  };

  if (hasOutline) {
    const copyBtn = $('#struct-copy', overlay);
    if (copyBtn) copyBtn.onclick = () => copyOutline(bookName + ' ' + chapter + ' — Structure\n' + displayText);
    const editBtn = $('#struct-edit', overlay);
    if (editBtn) {
      editBtn.onclick = () => {
        closeOverlay(overlay);
        openChapterStructureEditor(book, chapterNum, hasDraft ? draft : displayText);
      };
    }
    const delBtn = $('#struct-delete', overlay);
    if (delBtn) {
      delBtn.onclick = async () => {
        if (!confirm('Delete this structure outline?')) return;
        await storage.deleteLiteraryStructure(userKey);
        clearStructDraft(userKey);
        showAppStatus('Structure deleted.', 'ok');
        closeOverlay(overlay);
        refreshOpenChapterStudyBar();
      };
    }
  } else {
    const saveBtn = $('#struct-save', overlay);
    const input = $('#struct-input', overlay);
    if (saveBtn && input) {
      wireStructDraftAutosave(input, userKey, overlay);
      saveBtn.onclick = async () => {
        const text = (input.value || '').trim();
        if (!text) {
          showAppStatus('Nothing to save.', 'fail');
          return;
        }
        if (await saveStructDraftAsStructure(userKey, text)) closeOverlay(overlay);
      };
    }
    const promptBtn = $('#struct-prompt', overlay);
    if (promptBtn) {
      promptBtn.onclick = async () => {
        const ch = book.chapters.find(c => c.number === chapterNum);
        let chapterText = '';
        if (ch && ch.verses) {
          chapterText = ch.verses.map(v => v.number + ' ' + (v.text || '')).join('\n');
        }
        const prompt = 'You are a careful biblical literary analyst. Study the following KJV chapter for literary structure (concentric / chiastic / other clear patterns).\n\n' +
          'Output ONLY a clean outline in this format, one item per line, no extra commentary:\n' +
          'A  verses  short note\n' +
          'B  verses  short note\n' +
          'X  verses  center note\n' +
          'B′ verses  short note\n' +
          'A′ verses  short note\n\n' +
          'If the structure is not concentric, use whatever labels best fit (A, B, C… or sections). Keep notes short.\n' +
          'Label rules: mark a matching section with a single prime ′ (B pairs with B′). Every primed label must have an unprimed partner. Use a double prime ″ only for a third matching section (B, B′, B″). Never use quote marks (\' or ") in labels.\n\n' +
          'Chapter: ' + bookName + ' ' + chapter + '\n\n' +
          chapterText;
        await copyOutline(prompt);
        showAppStatus('AI prompt copied. Paste it into any AI, then paste the result back here and Save.', 'ok');
      };
    }
  }
}

// ---------- Half-verse ranges (v7.0.40) ----------
// One reader for every range in the app: "6", "6a", "6b", "1:6b", "2-6a", "6b-11", "22:1-4".
// A letter after a verse number is a part of that verse (a = first part, b = second part).
const STRUCT_PARSE_VERSION = 3;
const OUTLINE_LINE_RE = /^([A-Za-z][A-Za-z0-9′″'’‘\x22“”ʹʺ˝´`]*(?:\s*\/\s*[A-Za-z][A-Za-z0-9′″'’‘\x22“”ʹʺ˝´`]*)*)\s+(\d+(?:\s*:\s*\d+)?[a-d]?(?:\s*[-–—]\s*\d+(?:\s*:\s*\d+)?[a-d]?)?)(?=\s|$|—)\s*(.*)$/;
const OUTLINE_LINE_RE_OLD = /^([A-Za-z][A-Za-z0-9′″'’‘\x22“”ʹʺ˝´`]*)\s+([\d:–\-]+)\s*(.*)$/;

function normalizeRangeText(raw) {
  return String(raw || '').replace(/\s+/g, '').replace(/[–—]/g, '-').toLowerCase();
}
function parseVersePoint(part) {
  // "22:6b" -> { v: 6, part: 'b' }, "6" -> { v: 6, part: '' }
  const s = String(part || '').trim();
  const afterColon = s.includes(':') ? s.split(':').pop() : s;
  const m = afterColon.match(/(\d+)\s*([a-d])?/i);
  return m ? { v: Number(m[1]), part: (m[2] || '').toLowerCase() } : { v: 0, part: '' };
}
function parseVerseSpan(range) {
  const parts = normalizeRangeText(range).split('-');
  const start = parseVersePoint(parts[0]);
  if (!start.v) return null;
  const last = parseVersePoint(parts[parts.length - 1]);
  return { start, end: last.v ? last : start };
}
function rangePartIndex(part) {
  return part ? (part.charCodeAt(0) - 96) : 0; // a=1, b=2 …
}
// Position on a line where every verse has room for parts: verse 6 = 60…69, 6a = 61, 6b = 62.
function verseOrd(point, isEnd) {
  if (!point || !point.v) return 0;
  return point.v * 10 + (point.part ? rangePartIndex(point.part) : (isEnd ? 9 : 0));
}
function spanOrds(range) {
  const sp = parseVerseSpan(range);
  if (!sp) return null;
  const a = verseOrd(sp.start, false);
  let b = verseOrd(sp.end, true);
  if (b < a) b = 9999; // runs into the next chapter
  return { a, b };
}
// Which part of verse n a range covers: '' whole verse, 'a' first part, 'b' second part,
// '?' a part the narrator cannot split (c, d …), so it reads the whole verse.
function verseSliceFor(range, n) {
  const sp = parseVerseSpan(range);
  if (!sp) return '';
  const from = sp.start.v === n ? sp.start.part : '';
  const to = sp.end.v === n ? sp.end.part : '';
  if (/[c-d]/.test(from + to)) return '?';
  if (from && to && from === to) return from;
  if (!from && to === 'a') return 'a';
  if (from === 'b' && !to) return 'b';
  return '';
}
// Split KJV verse text into two parts at the main mid-verse ; or : (the one nearest the middle).
// Returns [first, second] or null when there is no clear break.
function splitVerseHalves(text) {
  const t = String(text || '').replace(/[¶]/g, '').trim();
  const body = t.replace(/[;:,.]\s*$/, '');
  const mid = body.length / 2;
  let best = -1;
  let bestD = Infinity;
  const re = /[;:]/g;
  let m;
  while ((m = re.exec(body))) {
    const i = m.index;
    if (body.slice(0, i).trim().length < 8 || body.slice(i + 1).trim().length < 8) continue;
    const d = Math.abs(i - mid);
    if (d < bestD) { bestD = d; best = i; }
  }
  if (best < 0) return null;
  return [body.slice(0, best).trim(), body.slice(best + 1).trim()];
}
function labelParts(label) {
  return String(label || '').split('/').map((p) => p.trim()).filter(Boolean);
}
// Prime marks in labels (v7.0.43). AI answers and typing produce look-alikes: ' ’ ‘ ´ ` ʹ for ′,
// and " “ ” ʺ ˝ '' ’’ ′′ for ″. All are turned into the true ′ and ″.
function fixPrimeChars(label) {
  return String(label || '')
    .replace(/(?:′′|''|’’|‘‘|[\x22“”ʺ˝])/g, '″')
    .replace(/['’‘´`ʹ]/g, '′');
}
function primeNorm(label) {
  return fixPrimeChars(label);
}
function labelBase(part) {
  return String(part || '').replace(/[′″]+$/, '');
}
// Clean the labels at the start of each outline line. Notes are left alone.
// A ″ label with no ′ partner (B and B″ but no B′) is a mistake for ′ and becomes B′.
// A real third section (B, B′, B″) keeps its ″.
function normalizeOutlineLabels(text) {
  const lines = String(text || '').split(/\n/);
  const found = lines.map((line) => {
    const lead = line.match(/^\s*/)[0];
    const m = line.slice(lead.length).match(OUTLINE_LINE_RE) || line.slice(lead.length).match(OUTLINE_LINE_RE_OLD);
    if (!m) return null;
    return { lead, raw: m[1], fixed: labelParts(fixPrimeChars(m[1].replace(/\s*\/\s*/g, '/'))) };
  });
  const singles = new Set();
  found.forEach((f) => f && f.fixed.forEach((p) => { if (/[^′]′$/.test(p)) singles.add(labelBase(p)); }));
  return lines.map((line, i) => {
    const f = found[i];
    if (!f) return line;
    const parts = f.fixed.map((p) => (/[^″]″$/.test(p) && !singles.has(labelBase(p))) ? labelBase(p) + '′' : p);
    return f.lead + parts.join('/') + line.slice(f.lead.length + f.raw.length);
  }).join('\n');
}
// Find an element by its label, or by one part of a combined label (D′ finds "D′/G′").
function findElByLabel(structure, label) {
  const els = (structure && structure.elements) || [];
  const exact = els.find((e) => e.label === label);
  if (exact) return exact;
  const want = primeNorm(label);
  return els.find((e) => labelParts(e.label).some((p) => primeNorm(p) === want)) || null;
}

function parseStructureFromOutline(text) {
  const lines = normalizeOutlineLabels(text).split(/\n/).map(l => l.trim()).filter(Boolean);
  const elements = [];
  for (const line of lines) {
    let m = line.match(OUTLINE_LINE_RE);
    let label;
    let range;
    if (m) {
      label = m[1].replace(/\s*\/\s*/g, '/');
      range = normalizeRangeText(m[2]);
    } else {
      m = line.match(OUTLINE_LINE_RE_OLD);
      if (!m) continue;
      label = m[1];
      range = m[2].replace(/–/g, '-');
    }
    elements.push({
      label,
      range,
      note: (m[3] || '').replace(/^—\s*/, '').trim(),
      answers: ['', '', '', '', '']
    });
  }
  const groups = [];
  // Auto-detect pairs: A/A′, B/B′ … A combined label such as D′/G′ pairs with both D and G.
  const labels = elements.map(e => e.label);
  const seen = new Set();
  for (let i = 0; i < labels.length; i++) {
    for (const lab of labelParts(labels[i])) {
      const base = primeNorm(lab);
      if (/′$/.test(base)) continue;
      for (let j = i + 1; j < labels.length; j++) {
        const hit = labelParts(labels[j]).find((p) => primeNorm(p) === base + '′');
        if (!hit) continue;
        const k = base + '|' + primeNorm(hit);
        if (!seen.has(k)) {
          seen.add(k);
          groups.push({ labels: [lab, hit], answers: ['', '', ''] });
        }
        break;
      }
    }
  }
  return elements.length ? { type: groups.length ? 'concentric' : 'sequential', center: labels.find(l => l === 'X' || l === 'H') || '', elements, groups, v: STRUCT_PARSE_VERSION } : null;
}

// Structures saved by earlier versions were read without verse parts (2–6a became 2–6,
// 6b–11 became 6, D′/G′ was dropped). Re-read them once from their outline text and keep
// every answer already typed (matched by label).
function upgradeStructure(oldS, outlineText) {
  const fresh = parseStructureFromOutline(outlineText);
  if (!fresh) return null;
  const oldEls = (oldS && Array.isArray(oldS.elements)) ? oldS.elements.slice() : [];
  fresh.elements.forEach((el) => {
    const i = oldEls.findIndex((o) => o && o.label === el.label);
    if (i >= 0) {
      if (Array.isArray(oldEls[i].answers)) el.answers = oldEls[i].answers.slice();
      oldEls.splice(i, 1);
    }
  });
  const oldGroups = (oldS && Array.isArray(oldS.groups)) ? oldS.groups : [];
  fresh.groups.forEach((g) => {
    const key = g.labels.join('/');
    const o = oldGroups.find((x) => x && Array.isArray(x.labels) && x.labels.join('/') === key);
    if (o && Array.isArray(o.answers)) g.answers = o.answers.slice();
  });
  Object.keys(oldS || {}).forEach((k) => {
    if (!(k in fresh)) fresh[k] = oldS[k];
  });
  fresh.v = STRUCT_PARSE_VERSION;
  return fresh;
}
async function getStructureRec(key) {
  const rec = await storage.getLiteraryStructureUser(key);
  if (!rec || !rec.structure || !String(rec.outlineText || '').trim()) return rec;
  if (Number(rec.structure.v || 0) >= STRUCT_PARSE_VERSION) return rec;
  const cleanText = normalizeOutlineLabels(rec.outlineText);
  const up = upgradeStructure(rec.structure, cleanText);
  if (!up) return rec;
  try { await storage.saveLiteraryStructure(key, cleanText, up); } catch (_) {}
  return Object.assign({}, rec, { structure: up, outlineText: cleanText });
}

function verseNumFromRangePart(part) {
  // "22:1" -> 1, "1" -> 1, "22:10" -> 10, "6b" -> 6
  const s = String(part || '').trim();
  const afterColon = s.includes(':') ? s.split(':').pop() : s;
  const m = afterColon.match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}
function parseRangeStart(range) {
  const parts = String(range || '').split(/[-–]/);
  return verseNumFromRangePart(parts[0]);
}
function parseRangeEnd(range) {
  const parts = String(range || '').split(/[-–]/);
  const last = parts[parts.length - 1];
  const n = verseNumFromRangePart(last);
  return n || parseRangeStart(range);
}
// The most specific section holding a verse wins: a lettered section (B 2–6a) beats a
// heading that spans it (I 1–17). For a split verse the first part's section is shown.
function sectionForVerse(structure, verseNum) {
  if (!structure || !Array.isArray(structure.elements)) return null;
  const n = Number(verseNum);
  let best = null;
  let bestW = Infinity;
  for (const el of structure.elements) {
    const start = parseRangeStart(el.range);
    const end = parseRangeEnd(el.range);
    if (!(n >= start && n <= end)) continue;
    const o = spanOrds(el.range);
    const w = o ? (o.b - o.a) : (end - start) * 10;
    if (w < bestW) { best = el; bestW = w; }
  }
  return best;
}

async function resolveChapterStructure(bookId, chapterNum) {
  const book = books.find(b => b.id === bookId);
  if (!book) return null;
  const userKey = bookId + '.' + chapterNum;
  const userRec = await getStructureRec(userKey).catch(() => null);
  let structure = userRec && userRec.structure;
  if (!structure || !Array.isArray(structure.elements) || !structure.elements.length) {
    if (userRec && userRec.outlineText && String(userRec.outlineText).trim()) {
      structure = parseStructureFromOutline(userRec.outlineText);
    }
  }
  if (!structure || !Array.isArray(structure.elements) || !structure.elements.length) {
    const staticData = getLiteraryStructure(book.name, chapterNum);
    if (staticData && Array.isArray(staticData.outline) && staticData.outline.length) {
      const outlineText = staticData.outline.map(item =>
        (item.label || '') + '  ' + (item.range || '') + (item.note ? '  —  ' + item.note : '')
      ).join('\n');
      structure = parseStructureFromOutline(outlineText);
    }
  }
  return (structure && Array.isArray(structure.elements) && structure.elements.length) ? structure : null;
}

function firstVerseOfSection(el) {
  if (!el || !el.range) return 0;
  return parseRangeStart(el.range);
}

function verseInSelectedSections(verseNum) {
  if (!currentChapterStructure || !selectedStructureLabels.size) return true; // All
  const n = Number(verseNum);
  for (const el of currentChapterStructure.elements) {
    if (!selectedStructureLabels.has(el.label)) continue;
    const start = parseRangeStart(el.range);
    const end = parseRangeEnd(el.range);
    if (n >= start && n <= end) return true;
  }
  return false;
}

function clearStructJumpHits() {
  document.querySelectorAll('.verse.struct-jump-hit').forEach(el => el.classList.remove('struct-jump-hit'));
}

function highlightFirstVerseOfSection(label) {
  if (!currentChapterStructure) return;
  const el = currentChapterStructure.elements.find(e => e.label === label);
  if (!el) return;
  const num = firstVerseOfSection(el);
  if (!num) return;
  clearStructJumpHits();
  const verseEl = verseElByNum(num);
  if (verseEl) {
    verseEl.classList.add('struct-jump-hit');
    verseEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function updateStructureSidebar() {
  const wrap = document.getElementById('sb-structure-wrap');
  const box = document.getElementById('sb-structure-btns');
  const editBtn = document.getElementById('sb-edit-structure');
  updateChapterStructChip();
  if (!wrap || !box) return;
  wrap.hidden = !currentBookId;
  const has = !!(currentChapterStructure && currentChapterStructure.elements.length);
  if (editBtn) editBtn.textContent = has ? 'Edit structure' : 'Add structure';
  box.hidden = !has;
  if (!has) {
    box.innerHTML = '';
    refreshVerseStructureScopes();
    return;
  }
  box.innerHTML = currentChapterStructure.elements.map(el => {
    return '<button type="button" class="sb-struct-btn" data-struct-label="' + escapeHtml(el.label) + '" title="Go to ' + escapeHtml(el.range || el.label) + '">' + escapeHtml(el.label) + '</button>';
  }).join('');
  paintSidebarSection();
  // Also refresh any open verse-tools scope rows
  refreshVerseStructureScopes();
}

function refreshVerseStructureScopes() {
  document.querySelectorAll('.struct-scope-row').forEach(row => {
    if (!currentChapterStructure) {
      row.hidden = true;
      return;
    }
    row.hidden = false;
    const btns = row.querySelectorAll('[data-scope-label]');
    btns.forEach(btn => {
      const lab = btn.getAttribute('data-scope-label');
      btn.classList.toggle('scope-on', selectedStructureLabels.has(lab));
    });
    const allBtn = row.querySelector('[data-scope-all]');
    if (allBtn) allBtn.classList.toggle('scope-on', selectedStructureLabels.size === 0);
  });
}
function lastSectionKey(bookId, chapter) {
  return 'kjv-last-section-' + bookId + '.' + chapter;
}
function rememberLastSection(bookId, chapter, id) {
  try { localStorage.setItem(lastSectionKey(bookId, chapter), id); } catch (_) {}
}
function clearLastSection(bookId, chapter) {
  try { localStorage.removeItem(lastSectionKey(bookId, chapter)); } catch (_) {}
}
function recallLastSection(bookId, chapter) {
  try { return localStorage.getItem(lastSectionKey(bookId, chapter)) || ''; } catch (_) { return ''; }
}
function scrollToStructSection(overlay, id) {
  if (!overlay || !id) return;
  const body = overlay.querySelector('#cs-body');
  if (body) body.querySelectorAll('.struct-el.cs-sect-active').forEach(n => n.classList.remove('cs-sect-active'));
  const el = body ? body.querySelector('[data-sect="' + id + '"]') : null;
  if (!el) return;
  el.classList.add('cs-sect-active');
  el.style.outline = '2px solid #f4c430';
  setTimeout(() => { el.style.outline = ''; }, 1600);
  const scroller = overlay.querySelector('.cs-scroll');
  if (scroller) {
    const top = el.offsetTop - 8;
    scroller.scrollTop = Math.max(0, top);
  } else {
    el.scrollIntoView({ block: 'start', behavior: 'auto' });
  }
  const first = el.querySelector('textarea');
  if (first) {
    setTimeout(() => {
      first.focus({ preventScroll: true });
      if (scroller) {
        const q = el.querySelector('.sn-q-label') || el.querySelector('h3');
        const target = q || first;
        const tTop = target.offsetTop - scroller.offsetTop;
        scroller.scrollTop = Math.max(0, tTop - 12);
      }
    }, 60);
  }
}
const INDIVIDUAL_PROMPTS = [
  'Main point or event in this section',
  'What stands out or is repeated',
  'How this connects to what came before or after',
  'What is still open or unresolved',
  'What this shows about God, people, or the larger story'
];
const COMBINED_PROMPTS = [
  'How do these sections correspond or share a commonality?',
  'What becomes clearer only when they are read together?',
  'What do they contribute to the center or clarifying element?'
];

function openChapterStructureEditor(book, chapterNum, initialText) {
  const bookName = book.name;
  const userKey = book.id + '.' + chapterNum;
  const overlay = showOverlay(
    '<div class="panel" style="max-width:540px">' +
      '<div class="search-header"><div class="search-header-top"><h2 class="search-title">Edit Structure — ' + escapeHtml(bookName) + ' ' + chapterNum + '</h2>' +
      '<button type="button" class="close search-close" aria-label="Close">×</button></div></div>' +
      '<div class="search-body" style="padding:0.6rem 0.8rem">' +
        '<textarea id="struct-edit-input" style="width:100%;min-height:200px;margin:0.5rem 0;font-family:inherit;font-size:1rem;padding:0.4rem">' + escapeHtml(initialText) + '</textarea>' +
        '<div style="display:flex;gap:0.4rem">' +
          '<button type="button" id="struct-edit-save" style="flex:1;min-height:48px">Save</button>' +
          '<button type="button" id="struct-edit-cancel" class="quiet" style="flex:1;min-height:48px">Cancel</button>' +
        '</div>' +
      '</div></div>'
  );
  $('.search-close', overlay).onclick = () => closeOverlay(overlay);
  $('#struct-edit-cancel', overlay).onclick = () => closeOverlay(overlay);
  const editInput = $('#struct-edit-input', overlay);
  wireStructDraftAutosave(editInput, userKey, overlay);
  $('#struct-edit-save', overlay).onclick = async () => {
    let text = (editInput.value || '').trim();
    if (!text) {
      showAppStatus('Nothing to save.', 'fail');
      return;
    }
    text = normalizeOutlineLabels(text);
        await storage.saveLiteraryStructure(userKey, text, parseStructureFromOutline(text));
    clearStructDraft(userKey);
    showAppStatus('Structure saved.', 'ok');
    closeOverlay(overlay);
    refreshOpenChapterStudyBar();
  };
}

async function renderChapter(bookId, chapterNum, opts = {}) {
  const book = books.find(b => b.id === bookId);
  if (!book) return;
  const ch = book.chapters.find(c => c.number === chapterNum);
  if (!ch) return;

  const leavingChapter = !!(currentBookId && (currentBookId !== bookId || Number(currentChapter) !== Number(chapterNum)));
  if (leavingChapter && !skipAnchorLeaveCheck) {
    if (!(await requireAnchorLeaveOk())) return;
  }
  skipAnchorLeaveCheck = false;

  if (currentBookId !== bookId || Number(currentChapter) !== Number(chapterNum)) {
    selectedStructureLabels.clear();
    // A search carried from a result (or typed here) stays until Clear
    const carried = hl.getActiveSearch();
    chapterSearchState = { term: carried ? carried.query : '', matches: [], lastMatch: 0 };
    chapterSearchScrollTop = null;
  }
  currentBookId = bookId;
  currentChapter = chapterNum;
  const isSample = bible.isSampleBook(book);
  $('#header-title').textContent = isSample
    ? `${book.name} ${chapterNum} (KJV sample)`
    : `${book.name} ${chapterNum}`;
  const chapterBar = document.getElementById('chapter-bar');
  if (chapterBar) {
    const barTitle = isSample ? `${book.name} ${chapterNum} (KJV sample)` : `${book.name} ${chapterNum}`;
    chapterBar.innerHTML = '<span class="chapter-bar-title">' + escapeHtml(barTitle) + '</span>' +
      '<button type="button" id="btn-chapter-structure" class="chapter-struct-chip">Structure</button>';
  }

  const main = $('#main');
  const missingBooks = missingBundledBooks();
  const hideLoadBanner = (() => {
    try { return localStorage.getItem('kjv-dismiss-load-banner') === 'yes'; } catch (_) { return false; }
  })();
  const kjvFlags = precision.checkBundledKjv(books);
  const kjvHere = kjvFlags.filter((f) => f.bookId === bookId);
  const kjvBanner = kjvHere.length
    ? `<div class="kjv-flag-banner">This book’s wording does not match bundled KJV (${escapeHtml(kjvHere.map((f) => f.label).join(', '))}). Color rules still run on the text that is loaded.</div>`
    : '';
  const loadBanner = (!hideLoadBanner && missingBooks.length)
    ? `<div id="load-kjv-banner" class="load-kjv-banner">
        <p>Full public-domain KJV is bundled with this app. ${missingBooks.length} book${missingBooks.length === 1 ? '' : 's'} not loaded yet.</p>
        <div class="load-kjv-actions">
          <button type="button" id="btn-load-missing-kjv">Load missing books</button>
          <button type="button" id="btn-dismiss-load-kjv" class="quiet">Not now</button>
        </div>
      </div>`
    : '';
  main.innerHTML = `
    ${kjvBanner}
    ${loadBanner}
    <div id="xref-load-bar" class="xref-load-bar">
      <div id="xref-load-status" class="xref-load-status">Checking…</div>
      <button type="button" id="btn-load-book-xrefs">Load Cross-References for ${book.name}</button>
      <button type="button" id="btn-load-remaining-xrefs" hidden>Load remaining books</button>
    </div>`;

  const keys = ch.verses.map(v => bible.verseKey(bookId, chapterNum, v.number));
  const highlightMap = {};
  const noteMap = {};
  const xrefMap = {};
  const wordMarkMap = {};
  const chainCountMap = {};
  const [maps, sharedNotes, savedChains, pack, allNotes] = await Promise.all([
    storage.getChapterVerseMaps(keys),
    storage.getAllSharedNotes().catch(() => []),
    storage.getAllChains().catch(() => []),
    storage.getTskPack().catch(() => null),
    storage.getAllNotes().catch(() => [])
  ]);
  Object.assign(highlightMap, maps.highlightMap || {});
  Object.assign(noteMap, maps.noteMap || {});
  Object.assign(wordMarkMap, maps.wordMarkMap || {});
  for (const k of keys) {
    const hasPersonalXref = !!(maps.xrefPersonal && maps.xrefPersonal[k]);
    const hasTsk = !!(STARTER_TSK[k] && STARTER_TSK[k].length) ||
      !!(pack && pack.verses && pack.verses[k] && pack.verses[k].length);
    xrefMap[k] = hasPersonalXref || hasTsk;
  }
  const chapterKeySet = new Set(keys);
  for (const n of (sharedNotes || [])) {
    if (!n) continue;
    const sharedText = String(n.text || n.body || n.note || '').trim();
    const sharedImgs = Array.isArray(n.imageIds) && n.imageIds.length;
    if (!sharedText && !sharedImgs) continue;
    for (const k of (n.verseKeys || n.keys || [])) {
      if (chapterKeySet.has(k)) noteMap[k] = true;
    }
  }
  for (const c of (savedChains || [])) {
    const seen = new Set();
    for (const n of (c.nodes || [])) {
      if (!n || !n.key || seen.has(n.key)) continue;
      seen.add(n.key);
      chainCountMap[n.key] = (chainCountMap[n.key] || 0) + 1;
    }
  }
  const enableTap = true;
  currentChapterStructure = await resolveChapterStructure(bookId, chapterNum).catch(() => null);
  updateStructureSidebar();

  const bracketByVerse = new Map();
  const addBracket = (rangeStr) => {
    const span = parseNoteRange(rangeStr, chapterNum);
    if (!span) return;
    for (let v = span.start; v <= span.end; v++) {
      if (!bracketByVerse.has(v)) bracketByVerse.set(v, { start: span.start, end: span.end });
    }
  };
  for (const n of (allNotes || [])) {
    if (n && n.range) {
      const p = bible.parseKey(n.key);
      if (p.bookId === bookId && p.chapter === chapterNum) addBracket(n.range);
    }
  }
  for (const n of (sharedNotes || [])) {
    if (n && n.range) addBracket(n.range);
  }

  const verseOptionsHtml = ch.verses.map(v => '<option value="' + v.number + '">' + v.number + '</option>').join('');
  for (const v of ch.verses) {
    const key = bible.verseKey(bookId, chapterNum, v.number);
    const raw = highlightMap[key];
    const ranges = normalizeRanges(raw, v.text.length);
    // Persist migration if legacy
    if (raw && raw._legacyColors) {
      await storage.setHighlights(key, ranges);
    }

    const colors = uniqueColors(ranges);
    const verseEl = document.createElement('div');
    verseEl.className = 'verse';
    verseEl.dataset.key = key;
    verseEl.id = `v-${key.replace(/\./g, '-')}`;

    const br = bracketByVerse.get(v.number);

    const chips = colors.map(c => {
      const meta = analyze.getColorMeta(c);
      const hex = meta ? meta.hex : '#666';
      const subject = meta ? (meta.meaning || meta.label) : c;
      const title = meta ? `${meta.label} — ${meta.meaning}` : c;
      return `<button type="button" class="color-chip-row" data-act="chip" data-key="${key}" data-color="${escapeHtml(c)}" title="${escapeHtml(title)}"><span class="color-chip" style="background:${hex}"></span><span class="color-chip-label">${escapeHtml(subject)}</span></button>`;
    }).join('');

    const previewItems = (verseSuggestPreview && verseSuggestPreview.key === key)
      ? verseSuggestPreview.items
      : null;
    const coloredText = buildColoredHtml(v.text, ranges, enableTap, wordMarkMap[key] || [], previewItems);
    const noteCls = noteMap[key] ? ' has-content' : '';
    const xrefCls = xrefMap[key] ? ' has-content' : '';
    const chainCls = chainCountMap[key] ? ' has-content' : '';
    const toolsOpen = openVerseToolKeys.has(key);
    const dots = [
      colors.length ? `<button type="button" class="verse-dot color" data-act="color" data-key="${key}" title="Color">Color</button>` : '',
      noteMap[key] ? `<button type="button" class="verse-dot note" data-act="note" data-key="${key}" title="Note">Note</button>` : '',
      xrefMap[key] ? `<button type="button" class="verse-dot xref" data-act="xref" data-key="${key}" title="Cross-refs">X-ref</button>` : '',
      chainCountMap[key] ? `<button type="button" class="verse-dot chain" data-act="chains" data-key="${key}" title="Chains">Chain</button>` : ''
    ].join('');

    const sect = sectionForVerse(currentChapterStructure, v.number);
    const sectLabel = sect ? `<button type="button" class="sect-jump" data-act="sect-jump" data-key="${key}" data-sect-label="${escapeHtml(sect.label)}" title="Open Chapter study at this section">${escapeHtml(sect.label)} ${escapeHtml(sect.range)}</button>` : '';
    verseEl.innerHTML = `
      <span class="verse-num" data-act-verse="${key}" title="Word-level color suggestions">${v.number}</span>
      <span class="verse-text">${coloredText}</span>
      ${sectLabel}
      <div class="color-chips">${chips}</div>
      <div class="verse-status-row">
        <span class="verse-dots">${dots}</span>
        <button type="button" class="verse-tools-toggle" data-act="tools" data-key="${key}">${toolsOpen ? 'Hide tools' : 'Tools'}</button>
      </div>
      ${(verseNotesReturn && verseNotesReturn.focusKey === key) ? `<button type="button" class="notes-back-verse" data-act="notes-back" data-key="${key}">Back to notes · ${escapeHtml(verseNotesReturn.label || 'verse notes')}</button>` : ''}
      <div class="verse-actions${toolsOpen ? '' : ' is-collapsed'}">
        ${currentChapterStructure ? '<div class="struct-scope-row">' +
          '<span class="scope-label">Section:</span>' +
          currentChapterStructure.elements.map(el => {
            const on = selectedStructureLabels.has(el.label) ? ' scope-on' : '';
            return '<button type="button" data-scope-label="' + escapeHtml(el.label) + '" class="' + on.trim() + '" title="' + escapeHtml(el.range || '') + '">' + escapeHtml(el.label) + '</button>';
          }).join('') +
          '<button type="button" data-scope-all class="scope-all' + (selectedStructureLabels.size === 0 ? ' scope-on' : '') + '">All</button>' +
          '</div>' : ''}
        <div class="verse-nav-row">
          <input type="text" class="chapter-search" placeholder="Search in this chapter" aria-label="Search in this chapter">
          <span class="search-scope-label"></span>
          <button type="button" class="search-clear" title="Clear search">Clear</button>
          <button type="button" class="search-go" title="Search">Search</button>
          <select class="nav-verse-select" aria-label="Select verse">${verseOptionsHtml}</select>
        </div>
        <button type="button" data-act="analyze" data-key="${key}">Analyze</button>
        <button type="button" data-act="anchor" data-key="${key}">Set Anchor</button>
        <button type="button" data-act="color" data-key="${key}">Color</button>
        <button type="button" data-act="note" data-key="${key}" class="${noteCls.trim()}">Note</button>
        <button type="button" data-act="xref" data-key="${key}" class="${xrefCls.trim()}">Cross-refs</button>
        <button type="button" data-act="chains" data-key="${key}" class="${chainCls.trim()}">Chains${chainCountMap[key] ? ' ' + chainCountMap[key] : ''}</button>
        <button type="button" data-act="tkn" data-key="${key}">Then-Now</button>
        <button type="button" data-act="places" data-key="${key}">Places</button>
        <button type="button" data-act="show-map" data-key="${key}">Open map</button>
        <button type="button" data-act="chapter-notes" data-key="${key}">Chapter notes</button>
        <button type="button" data-act="chapter-summary" data-key="${key}">Chapter study</button>
      </div>
    `;
    const rangeInfo = bracketByVerse.get(v.number);
    if (rangeInfo && v.number === rangeInfo.start) {
      const group = document.createElement('div');
      group.className = 'note-range-group';
      group.title = 'Note range ' + formatNoteRange(chapterNum, rangeInfo);
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'note-brace-svg');
      svg.setAttribute('viewBox', '0 0 20 100');
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M16 2 C10 2 10 10 10 18 L10 42 C10 48 4 50 4 50 C4 50 10 52 10 58 L10 82 C10 90 10 98 16 98');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', '#ffffff');
      path.setAttribute('stroke-width', '2.2');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('vector-effect', 'non-scaling-stroke');
      svg.appendChild(path);
      group.appendChild(svg);
      const inner = document.createElement('div');
      inner.className = 'note-range-verses';
      group.appendChild(inner);
      group._inner = inner;
      group._end = rangeInfo.end;
      main.appendChild(group);
      main._openRange = group;
    }
    if (main._openRange && v.number <= main._openRange._end) {
      main._openRange._inner.appendChild(verseEl);
      if (v.number === main._openRange._end) main._openRange = null;
    } else {
      main.appendChild(verseEl);
    }
  }

  mountSuggestBar(main);
  mountColorTray(main);


  // Structure button — shows literary outline for this chapter if present
  const structBtn = document.getElementById('btn-chapter-structure');
  if (structBtn) {
    structBtn.onclick = () => openChapterStructure(book, chapterNum);
  }

  // Wire "Load Cross-References for this book" — clear permanent states only
  const loadBtn = document.getElementById('btn-load-book-xrefs');
  const loadStatus = document.getElementById('xref-load-status');
  if (loadBtn && loadStatus) {
    const remainBtn = document.getElementById('btn-load-remaining-xrefs');
    const bar = document.getElementById('xref-load-bar');
    const setLoadedUI = (count) => {
      loadStatus.innerHTML = `<span class="xref-ok">✓ Cross-references loaded for ${escapeHtml(book.name)}</span>` +
        (count ? ` · ${count} verses` : '');
      loadBtn.hidden = true;
      if (bar) bar.classList.add('is-loaded');
      if (remainBtn) remainBtn.hidden = true;
    };
    const setNotLoadedUI = () => {
      loadStatus.textContent = 'Not loaded yet. Tap once to load cross-references for this book. They stay on this device.';
      loadBtn.hidden = false;
      loadBtn.disabled = false;
      loadBtn.textContent = 'Load Cross-References for ' + book.name;
      if (bar) bar.classList.remove('is-loaded');
    };

    (async () => {
      const packNow = await storage.getTskPack();
      const loadedBooks = (packNow && Array.isArray(packNow.loadedBooks)) ? packNow.loadedBooks : [];
      const isLoaded = loadedBooks.includes(bookId);
      let count = 0;
      const prefix = bookId + '.';
      if (packNow && packNow.verses) {
        for (const k of Object.keys(packNow.verses)) {
          if (k.startsWith(prefix)) count++;
        }
      }
      if (isLoaded) setLoadedUI(count);
      else setNotLoadedUI();
    })();

    loadBtn.onclick = async () => {
      loadBtn.disabled = true;
      loadStatus.textContent = 'Loading… please wait. Do not leave this page.';
      try {
        const count = await loadCrossRefsForBook(bookId, book.name);
        setLoadedUI(count);
        setTimeout(() => {
          renderChapter(bookId, chapterNum, { preserveScroll: main.scrollTop });
        }, 700);
      } catch (err) {
        loadStatus.innerHTML = `<span class="xref-fail">Not completed.</span> ${escapeHtml(String(err.message || err))}`;
        loadBtn.disabled = false;
        loadBtn.hidden = false;
        loadBtn.textContent = 'Try again – Load Cross-References for ' + book.name;
      }
    };
    if (remainBtn) {
      remainBtn.onclick = async () => {
        remainBtn.disabled = true;
        loadStatus.textContent = 'Loading remaining books…';
        try {
          const n = await loadCrossRefsForLoadedBooks();
          showAppStatus('Cross-references ready for ' + n + ' book(s).', 'ok');
          renderChapter(bookId, chapterNum, { preserveScroll: main.scrollTop });
        } catch (err) {
          loadStatus.innerHTML = `<span class="xref-fail">Not completed.</span> ${escapeHtml(String(err.message || err))}`;
          remainBtn.disabled = false;
        }
      };
    }
  }

  const loadMissingBtn = document.getElementById('btn-load-missing-kjv');
  const dismissLoadBtn = document.getElementById('btn-dismiss-load-kjv');
  if (loadMissingBtn) {
    loadMissingBtn.onclick = () => openBookNav({ importTestament: 'both' });
  }
  if (dismissLoadBtn) {
    dismissLoadBtn.onclick = () => {
      try { localStorage.setItem('kjv-dismiss-load-banner', 'yes'); } catch (_) {}
      const banner = document.getElementById('load-kjv-banner');
      if (banner) banner.remove();
    };
  }

  // Event delegation
  // CRITICAL (iOS): selection collapses on button press. Snapshot on
  // touchstart/mousedown in capture phase BEFORE the collapse.
  const earlyCapture = (e) => {
    const btn = e.target.closest && e.target.closest('button[data-act="color"]');
    if (!btn) return;
    const key = btn.dataset.key;
    if (!key) return;
    captureSelectionFromVerse(key);
  };
  main.addEventListener('touchstart', earlyCapture, { capture: true, passive: true });
  main.addEventListener('mousedown', earlyCapture, { capture: true });

  main.onclick = async (e) => {
    const numEl = e.target.closest && e.target.closest('.verse-num[data-act-verse]');
    if (numEl) {
      e.preventDefault();
      e.stopPropagation();
      await openVerseSuggestions(numEl.getAttribute('data-act-verse'));
      return;
    }

    // Tap-a-word: English sense first when the English is the trap; Strong's second
    const wordEl = e.target.closest && e.target.closest('.tap-word');
    if (wordEl && wordEl.dataset.word) {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return; // user is selecting text for highlight
      e.preventDefault();
      e.stopPropagation();
      const verseEl = wordEl.closest('.verse');
      const start = wordEl.dataset.start != null ? +wordEl.dataset.start : null;
      openWordStudy(wordEl.dataset.word, verseEl ? verseEl.dataset.key : null, start);
      return;
    }

    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const key = btn.dataset.key;

    // Prefer already-captured selection. Only capture live if still selected —
    // do not clear pending when selection has already collapsed (mobile).
    if (!(pendingSelection && pendingSelection.key === key)) {
      captureSelectionFromVerse(key);
    }

    if (act === 'notes-back') {
      returnToVerseNotes();
      return;
    }
    if (act === 'tools') {
      const row = btn.closest('.verse');
      const box = row && row.querySelector('.verse-actions');
      const open = !openVerseToolKeys.has(key);
      // If we are about to leave a yellow button, flash red briefly
      if (open && anchorColorKey && anchorColorKey !== key && openVerseToolKeys.has(anchorColorKey)) {
        applyAnchorButtonColor(anchorColorKey, 'red');
      }
      if (open) openVerseToolKeys.add(key);
      else {
        openVerseToolKeys.delete(key);
        if (dismissedPendingAnchorKey === key) dismissedPendingAnchorKey = null;
      }
      if (box) box.classList.toggle('is-collapsed', !open);
      btn.textContent = open ? 'Hide tools' : 'Tools';
      if (open) {
        refreshAnchorButtonColor();
      } else if (anchorColorKey === key) {
        clearAnchorButtonColors();
      }
    }
    else if (act === 'chip') openColorSpanInfo(key, btn.dataset.color);
    else if (act === 'analyze') openAnalyze(key);
    else if (act === 'anchor') setAnchorFromVerse(key);
    else if (act === 'color') openColorSession(key);
    else if (act === 'note') openNote(key);
    else if (act === 'xref') openCrossRefs(key);
    else if (act === 'chains') openVerseChains(key);
    else if (act === 'tkn') openThenKindNow(key);
    else if (act === 'places') { reopenResearchPlaces = true; openResearch(); }
    else if (act === 'show-map') restoreActiveMap();
    else if (act === 'chapter-notes') openChapterNotesFromVerse(key);
    else if (act === 'sect-jump') {
      // HARD GUARD: yellow section/range box must open Chapter study on Literary structure.
      // Do not remove the 'structure' argument or the force below. This has broken repeatedly.
      const lab = btn.dataset.sectLabel;
      openChapterStudyFromVerse(key, 'structure').then(() => {
        setTimeout(() => {
          const panel = document.querySelector('.overlay .cs-panel');
          const overlay = panel ? panel.closest('.overlay') : null;
          if (!overlay || !lab || !chapterStudy) return;
          const target = Array.from(overlay.querySelectorAll('[data-sect]')).find(el => {
            const h = el.querySelector('h3');
            return h && h.textContent.indexOf(lab) === 0;
          });
          if (target) {
            const id = target.dataset.sect;
            rememberLastSection(currentBookId, currentChapter, id);
            updateSectionBar(overlay);
            scrollToStructSection(overlay, id);
          }
        }, 120);
      });
    }
    else if (act === 'chapter-summary') openChapterStudyFromVerse(key);
  };

  installSelectionWatchers(main);
  // Re-enable chrome auto-hide on the (possibly new) main content
  const m = document.getElementById('main');
  if (m) m._chromeBound = false;
  installChromeAutoHide();

  if (opts.scrollToKey) {
    const el = document.getElementById('v-' + String(opts.scrollToKey).replace(/\./g, '-'));
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'instant' in window ? 'instant' : 'auto' });
    } else {
      main.scrollTop = 0;
    }
  } else if (typeof opts.preserveScroll === 'number') {
    main.scrollTop = opts.preserveScroll;
  } else {
    main.scrollTop = 0;
  }
  // Restore chapter search after re-render so highlighting a match does not clear the box or jump to the top
  const carriedNow = hl.getActiveSearch();
  if (carriedNow && chapterSearchState && chapterSearchState.term !== carriedNow.query) {
    chapterSearchState = { term: carriedNow.query, matches: [], lastMatch: 0 };
  }
  if (chapterSearchState && chapterSearchState.term) {
    const term = chapterSearchState.term;
    document.querySelectorAll('.chapter-search').forEach((inp) => { inp.value = term; });
    applyChapterSearch(term, { skipJump: true, quiet: true });
  }
  await storage.saveLastPosition({ bookId, chapter: chapterNum });
  updateChapterButtons();
  updateNavBackButton();
  updateSearchScopeUI();
  applyOutOfScopeDimming();
  refreshAnchorButtonColor();
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function showEmptyState() {
  const chapterBar = document.getElementById('chapter-bar');
  if (chapterBar) chapterBar.textContent = '';
  const structWrap = document.getElementById('sb-structure-wrap');
  if (structWrap) structWrap.hidden = true;
  $('#main').innerHTML = `
    <div class="empty-state">
      <p><strong>No books loaded yet.</strong></p>
      <p>Open the book list and tap <strong>Import missing Old Testament</strong> or <strong>Import missing New Testament</strong>.<br>
      That loads the bundled public-domain KJV for books not already on this device.</p>
      <p style="margin-top:1.5rem">This app never sends data anywhere.<br>All study data stays on this device only.</p>
    </div>
  `;
}

// ---------- Navigation ----------

async function openBookNav(opts = {}) {
  if (!(await requireAnchorLeaveOk())) return;
  const loaded = new Map(books.map(b => [b.id, b]));
  const lastPos = await storage.getLastPosition().catch(() => null);
  const lastBookId = lastPos && lastPos.bookId;

  function rowHtml(meta) {
    const b = loaded.get(meta.id);
    const lastMark = meta.id === lastBookId ? ' · Last read' : '';
    if (b) {
      const sample = bible.isSampleBook(b);
      const state = sample ? 'Sample' : 'On device';
      return `<li class="book-row loaded" data-book="${meta.id}" data-name="${escapeHtml((b.name || meta.name).toLowerCase())}" data-id="${meta.id}" data-state="${sample ? 'missing' : 'loaded'}">
        <div class="book-row-main">
          <strong>${escapeHtml(b.name || meta.name)}</strong>
          <span class="book-meta">${b.chapters.length} ch · ${state}${lastMark}</span>
        </div>
      </li>`;
    }
    return `<li class="book-row not-loaded" data-book="${meta.id}" data-name="${escapeHtml(meta.name.toLowerCase())}" data-id="${meta.id}" data-state="missing">
      <div class="book-row-main">
        <strong style="color:var(--text-dim)">${escapeHtml(meta.name)}</strong>
        <span class="book-meta">Missing</span>
      </div>
      <button type="button" class="btn-import-book" data-book="${meta.id}" data-name="${escapeHtml(meta.name)}">Import</button>
    </li>`;
  }

  const ot = bible.CANONICAL_BOOKS.filter(b => b.testament === 'OT').map(rowHtml).join('');
  const nt = bible.CANONICAL_BOOKS.filter(b => b.testament === 'NT').map(rowHtml).join('');

  const overlay = showOverlay(`
    <div class="panel">
      <button class="close" type="button" aria-label="Close">×</button>
      <h2>Books</h2>
      <input type="search" id="book-search" placeholder="Search books (e.g. gen, matthew, 1 cor)…"
        style="width:100%;padding:0.7rem 0.85rem;font-size:1.05rem;border-radius:8px;border:1px solid var(--border);
               background:var(--bg);color:var(--text);margin-bottom:0.5rem;min-height:48px;box-sizing:border-box"
        autocomplete="off" enterkeyhint="search">
      <div class="book-filter-chips" id="book-filter-chips">
        <button type="button" class="book-filter is-on" data-filter="all">All</button>
        <button type="button" class="book-filter" data-filter="loaded">On device</button>
        <button type="button" class="book-filter" data-filter="missing">Missing</button>
      </div>
      <p id="book-search-hint" style="font-size:0.88em;color:var(--text-dim);margin-bottom:0.75rem;line-height:1.45">
        Canonical order. Tap a loaded book to open chapters. Use <strong>Import missing Old Testament</strong> or <strong>Import missing New Testament</strong> to load the rest from the bundled KJV. Single-book Import still accepts a file.
      </p>
      <div id="book-list">
        <div class="testament-import-bar">
          <p id="testament-import-status" class="testament-import-status">Tap once to load every missing book in that testament from the bundled KJV on this site. Already loaded books stay as they are.</p>
          <button type="button" class="btn-import-testament" id="btn-import-ot">Import missing Old Testament</button>
          <button type="button" class="btn-import-testament" id="btn-import-nt">Import missing New Testament</button>
          <button type="button" class="btn-import-testament-retry" id="btn-import-retry" hidden>Try again</button>
        </div>
        <h3 class="testament-heading" data-test="OT">Old Testament</h3>
        <ul class="nav-list" data-test="OT">${ot}</ul>
        <h3 class="testament-heading" data-test="NT">New Testament</h3>
        <ul class="nav-list" data-test="NT">${nt}</ul>
      </div>
      <div id="chapter-area" class="hidden">
        <h2 id="ch-title" style="margin-top:0.5rem"></h2>
        <div class="chapter-grid" id="ch-grid"></div>
        <button type="button" id="back-to-books" style="margin-top:1rem;width:100%">← Back to books</button>
      </div>
      <input type="file" id="nav-file-input" accept=".json,application/json" hidden>
    </div>
  `);

  $('.close', overlay).onclick = () => closeOverlay(overlay);
  $('#back-to-books', overlay).onclick = () => {
    $('#book-list', overlay).classList.remove('hidden');
    $('#chapter-area', overlay).classList.add('hidden');
    // restore search visibility
    const s = $('#book-search', overlay);
    if (s) s.style.display = '';
    const h = $('#book-search-hint', overlay);
    if (h) h.style.display = '';
  };

  // --- Smart book search ---
  const searchInput = $('#book-search', overlay);
  const hintEl = $('#book-search-hint', overlay);

  function normalize(s) {
    return (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  // Common abbreviations / aliases for smarter matching
  const ALIASES = {
    gen: 'genesis', ge: 'genesis', gn: 'genesis',
    ex: 'exodus', exo: 'exodus',
    lev: 'leviticus', le: 'leviticus',
    num: 'numbers', nu: 'numbers',
    deu: 'deuteronomy', deut: 'deuteronomy', dt: 'deuteronomy',
    jos: 'joshua', josh: 'joshua',
    jdg: 'judges', judg: 'judges', ju: 'judges',
    rut: 'ruth', ru: 'ruth',
    '1sa': '1samuel', '1sam': '1samuel', '1s': '1samuel',
    '2sa': '2samuel', '2sam': '2samuel', '2s': '2samuel',
    '1ki': '1kings', '1k': '1kings', '1kg': '1kings',
    '2ki': '2kings', '2k': '2kings', '2kg': '2kings',
    '1ch': '1chronicles', '1chr': '1chronicles',
    '2ch': '2chronicles', '2chr': '2chronicles',
    ezr: 'ezra', ez: 'ezra',
    neh: 'nehemiah', ne: 'nehemiah',
    est: 'esther', es: 'esther',
    job: 'job',
    psa: 'psalms', ps: 'psalms', psalm: 'psalms',
    pro: 'proverbs', pr: 'proverbs', prov: 'proverbs',
    ecc: 'ecclesiastes', ec: 'ecclesiastes', eocl: 'ecclesiastes',
    sng: 'songofsolomon', song: 'songofsolomon', sos: 'songofsolomon', cant: 'songofsolomon',
    isa: 'isaiah', is: 'isaiah',
    jer: 'jeremiah', je: 'jeremiah',
    lam: 'lamentations', la: 'lamentations',
    eze: 'ezekiel', ezk: 'ezekiel', ezek: 'ezekiel',
    dan: 'daniel', da: 'daniel',
    hos: 'hosea', ho: 'hosea',
    joe: 'joel', jol: 'joel',
    amo: 'amos', am: 'amos',
    oba: 'obadiah', ob: 'obadiah',
    jon: 'jonah',
    mic: 'micah',
    nah: 'nahum', na: 'nahum',
    hab: 'habakkuk',
    zep: 'zephaniah', zepn: 'zephaniah',
    hag: 'haggai',
    zec: 'zechariah', zech: 'zechariah',
    mal: 'malachi',
    mat: 'matthew', mt: 'matthew', matt: 'matthew',
    mrk: 'mark', mk: 'mark',
    luk: 'luke', lk: 'luke',
    jhn: 'john', jn: 'john', joh: 'john',
    act: 'acts', ac: 'acts',
    rom: 'romans', ro: 'romans',
    '1co': '1corinthians', '1cor': '1corinthians', '1c': '1corinthians',
    '2co': '2corinthians', '2cor': '2corinthians', '2c': '2corinthians',
    gal: 'galatians', ga: 'galatians',
    eph: 'ephesians',
    php: 'philippians', phil: 'philippians',
    col: 'colossians',
    '1th': '1thessalonians', '1thess': '1thessalonians', '1thes': '1thessalonians',
    '2th': '2thessalonians', '2thess': '2thessalonians', '2thes': '2thessalonians',
    '1ti': '1timothy', '1tim': '1timothy',
    '2ti': '2timothy', '2tim': '2timothy',
    tit: 'titus',
    phm: 'philemon', phlm: 'philemon',
    heb: 'hebrews',
    jas: 'james', jam: 'james',
    '1pe': '1peter', '1pet': '1peter', '1p': '1peter',
    '2pe': '2peter', '2pet': '2peter', '2p': '2peter',
    '1jn': '1john', '1j': '1john', '1jo': '1john',
    '2jn': '2john', '2j': '2john', '2jo': '2john',
    '3jn': '3john', '3j': '3john', '3jo': '3john',
    jud: 'jude',
    rev: 'revelation', re: 'revelation', revn: 'revelation'
  };

  function bookMatches(q, name, id) {
    if (!q) return true;
    const nq = normalize(q);
    const nname = normalize(name);
    const nid = normalize(id);
    if (nname.includes(nq) || nid.includes(nq) || nname.startsWith(nq) || nid.startsWith(nq)) return true;
    // alias expansion
    const expanded = ALIASES[nq] || ALIASES[q.toLowerCase().trim()];
    if (expanded && (nname.includes(expanded) || nname === expanded || nid === nq)) return true;
    // also try stripping leading numbers for "1 corinthians" style
    const stripped = nq.replace(/^[123]/, '');
    if (stripped.length >= 2 && (nname.includes(stripped) || nid.includes(stripped))) return true;
    return false;
  }

  let bookFilterMode = 'all';

  function applyBookFilter() {
    const q = (searchInput.value || '').trim();
    const rows = $$('#book-list li.book-row', overlay);
    let visibleOT = 0, visibleNT = 0;
    rows.forEach(li => {
      const name = li.dataset.name || '';
      const id = li.dataset.id || li.dataset.book || '';
      const state = li.dataset.state || (li.classList.contains('loaded') ? 'loaded' : 'missing');
      const stateOk = bookFilterMode === 'all' || state === bookFilterMode;
      const match = stateOk && bookMatches(q, name, id);
      li.style.display = match ? '' : 'none';
      if (match) {
        const ul = li.closest('ul.nav-list');
        if (ul && ul.dataset.test === 'OT') visibleOT++;
        if (ul && ul.dataset.test === 'NT') visibleNT++;
      }
    });
    // Hide empty testament headings
    $$('.testament-heading', overlay).forEach(h => {
      const t = h.dataset.test;
      if (t === 'OT') h.style.display = visibleOT ? '' : 'none';
      if (t === 'NT') h.style.display = visibleNT ? '' : 'none';
    });
    if (hintEl) {
      if (q) {
        const total = visibleOT + visibleNT;
        hintEl.textContent = total === 0
          ? 'No books match “' + q + '”.'
          : total + ' book' + (total === 1 ? '' : 's') + ' match.';
      } else {
        hintEl.innerHTML = 'Canonical order. Tap a loaded book to open chapters. Use <strong>Import missing Old Testament</strong> or <strong>Import missing New Testament</strong> to load the rest from the bundled KJV. Single-book Import still accepts a file.';
      }
    }
  }

  $$('#book-filter-chips .book-filter', overlay).forEach((chip) => {
    chip.onclick = () => {
      bookFilterMode = chip.dataset.filter || 'all';
      $$('#book-filter-chips .book-filter', overlay).forEach((c) => {
        c.classList.toggle('is-on', c === chip);
      });
      applyBookFilter();
    };
  });
  searchInput.addEventListener('input', applyBookFilter);
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      searchInput.value = '';
      applyBookFilter();
      searchInput.blur();
    }
  });
  // Auto-focus search on open for quick typing (desktop + many mobile keyboards)
  setTimeout(() => { try { searchInput.focus(); } catch (_) {} }, 80);

  function showChapters(book) {
    $('#book-list', overlay).classList.add('hidden');
    $('#chapter-area', overlay).classList.remove('hidden');
    if (searchInput) searchInput.style.display = 'none';
    if (hintEl) hintEl.style.display = 'none';
    $('#ch-title', overlay).textContent = book.name + ' – Chapters';
    const grid = $('#ch-grid', overlay);
    const chapters = (book.chapters || []).slice().sort((a, b) => (Number(a.number) || 0) - (Number(b.number) || 0));
    grid.innerHTML = chapters.map(c =>
      `<button type="button" data-ch="${c.number}">${c.number}</button>`
    ).join('');
    $$('button[data-ch]', grid).forEach(btn => {
      btn.onclick = async () => {
        closeOverlay(overlay);
        await renderChapter(book.id, +btn.dataset.ch);
      };
    });
  }

  $$('#book-list li.loaded[data-book]', overlay).forEach(li => {
    li.onclick = (e) => {
      if (e.target.closest('button')) return;
      const book = loaded.get(li.dataset.book);
      if (book) showChapters(book);
    };
  });

  const fileInput = $('#nav-file-input', overlay);
  const statusEl = $('#testament-import-status', overlay);
  let pendingTestament = null;
  let pendingSingle = null;

  function setImportStatus(kind, text) {
    if (!statusEl) return;
    statusEl.classList.remove('ok', 'fail');
    if (kind === 'ok') statusEl.classList.add('ok');
    if (kind === 'fail') statusEl.classList.add('fail');
    statusEl.textContent = text;
  }

  function countLoaded(testament) {
    return books.filter((b) => bible.bookTestament(b.id) === testament).length;
  }

  const retryBtn = $('#btn-import-retry', overlay);
  let lastFailedTestament = null;

  function refreshLoadedCounts() {
    const otNeed = bible.expectedTestamentCount('OT');
    const ntNeed = bible.expectedTestamentCount('NT');
    const otMissing = bible.missingTestamentBooks(books, 'OT').length;
    const ntMissing = bible.missingTestamentBooks(books, 'NT').length;
    const otN = otNeed - otMissing;
    const ntN = ntNeed - ntMissing;
    if (otMissing === 0 && ntMissing === 0) {
      setImportStatus('ok', '✓ Old and New Testament books are loaded on this device.');
    } else {
      setImportStatus('', 'On this device: OT ' + otN + ' of ' + otNeed + ', NT ' + ntN + ' of ' + ntNeed + '. Tap a button to load the missing books.');
    }
  }
  refreshLoadedCounts();

  fileInput.onchange = async () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const testament = pendingTestament;
    const single = pendingSingle;
    pendingTestament = null;
    pendingSingle = null;
    try {
      setImportStatus('', 'Loading “' + file.name + '”…');
      const json = JSON.parse(await file.text());
      if (testament) {
        const imported = await bible.importTestamentJSON(json, testament);
        books = await storage.getAllBooks();
        const need = bible.expectedTestamentCount(testament);
        const have = countLoaded(testament);
        const label = testament === 'OT' ? 'Old Testament' : 'New Testament';
        setImportStatus('ok', '✓ ' + label + ' loaded: ' + imported.length + ' book(s) from file. Now ' + have + ' of ' + need + ' on this device.');
        closeOverlay(overlay);
        openBookNav();
        return;
      }
      const imported = await bible.importBookJSON(json);
      books = await storage.getAllBooks();
      const expectId = single && single.id;
      const expectName = single && single.name;
      const match = imported.find(b => b.id === expectId) ||
        imported.find(b => (b.name || '').toLowerCase() === (expectName || '').toLowerCase()) ||
        imported[0];
      if (!match) {
        setImportStatus('fail', 'Not completed. This file did not contain ' + (expectName || 'that book') + '. Try again.');
        return;
      }
      closeOverlay(overlay);
      openBookNav();
    } catch (err) {
      console.error(err);
      setImportStatus('fail', 'Not completed. ' + (err.message || err) + ' Try again.');
    }
  };

  async function startTestamentImport(testament, { reopen = true } = {}) {
    pendingTestament = null;
    pendingSingle = null;
    lastFailedTestament = testament;
    const label = testament === 'OT' ? 'Old Testament' : 'New Testament';
    const missing = bible.missingTestamentBooks(books, testament);
    if (!missing.length) {
      setImportStatus('ok', '✓ ' + label + ' already loaded. Nothing more to import.');
      if (retryBtn) retryBtn.hidden = true;
      return true;
    }
    if (otBtn) otBtn.disabled = true;
    if (ntBtn) ntBtn.disabled = true;
    setImportStatus('', 'Loading ' + missing.length + ' missing ' + label + ' book(s) from bundled KJV…');
    if (retryBtn) retryBtn.hidden = true;
    try {
      const result = await bible.loadBundledTestament(testament, books);
      books = await storage.getAllBooks();
      const still = bible.missingTestamentBooks(books, testament).length;
      const need = bible.expectedTestamentCount(testament);
      setImportStatus('ok', '✓ ' + label + ': added ' + result.imported.length + ' book(s). Now ' + (need - still) + ' of ' + need + ' on this device.');
      lastFailedTestament = null;
      if (reopen) {
        closeOverlay(overlay);
        openBookNav();
      }
      return true;
    } catch (err) {
      console.error(err);
      setImportStatus('fail', 'Not completed. ' + (err.message || err));
      if (retryBtn) retryBtn.hidden = false;
      return false;
    } finally {
      if (otBtn) otBtn.disabled = false;
      if (ntBtn) ntBtn.disabled = false;
    }
  }

  const otBtn = $('#btn-import-ot', overlay);
  const ntBtn = $('#btn-import-nt', overlay);
  if (otBtn) otBtn.onclick = () => startTestamentImport('OT');
  if (ntBtn) ntBtn.onclick = () => startTestamentImport('NT');
  if (retryBtn) retryBtn.onclick = () => {
    if (lastFailedTestament) startTestamentImport(lastFailedTestament);
  };

  if (opts.importTestament === 'both') {
    (async () => {
      const otOk = await startTestamentImport('OT', { reopen: false });
      const ntOk = await startTestamentImport('NT', { reopen: false });
      books = await storage.getAllBooks();
      if (otOk && ntOk) {
        showAppStatus('Bundled KJV books are on this device.', 'ok');
        closeOverlay(overlay);
        if (currentBookId) renderChapter(currentBookId, currentChapter);
        else openBookNav();
      }
    })();
  } else if (opts.importTestament === 'OT' || opts.importTestament === 'NT') {
    startTestamentImport(opts.importTestament);
  }

  $$('#book-list .btn-import-book', overlay).forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      pendingTestament = null;
      pendingSingle = { id: btn.dataset.book, name: btn.dataset.name };
      fileInput.click();
    };
  });
}


function openColorIndex() {
  recordPlace('Colors', 'colors', {});
  const items = analyze.allColors().map(c => `
    <li data-color="${c.id}">
      <span class="swatch" style="background:${c.hex}"></span>
      <div class="meaning">
        ${c.meaning}
      </div>
      <button type="button" data-show="${c.id}" style="min-width:auto;padding:0.4rem 0.7rem">Show all</button>
    </li>
  `).join('');

  const overlay = showOverlay(`
    <div class="panel">
      <button class="close" type="button">×</button>
      <h2>Color Index</h2>
      <ul class="color-list">${items}</ul>
    </div>
  `);
  $('.close', overlay).onclick = () => closeOverlay(overlay);

  $$('button[data-show]', overlay).forEach(btn => {
    btn.onclick = () => {
      closeOverlay(overlay);
      openReviewByColor(btn.dataset.show);
    };
  });
}

// ---------- Review by color (hierarchical book → verse + Back to books) ----------
async function openReviewByColor(preselectColor = null) {
  recordPlace('Review by color', 'review', {});
  const allHighlights = await storage.getAllHighlights();
  const colorFilter = preselectColor;

  const colorOptions = analyze.allColors().map(c =>
    `<option value="${c.id}" ${c.id === colorFilter ? 'selected' : ''}>${c.meaning}</option>`
  ).join('');

  // Reuse the same panel structure / styles as hierarchical Search for consistency
  const overlay = showOverlay(`
    <div class="panel search-panel">
      <div class="search-header">
        <div class="search-header-top">
          <h2 class="search-title">Review by Color</h2>
          <button type="button" class="close search-close" aria-label="Close">×</button>
        </div>
        <label style="display:block;margin:0 0 0.4rem;font-size:0.95em;color:var(--text-dim)">
          Color
          <select id="review-color" style="width:100%;padding:0.6rem;font-size:1.05rem;margin-top:0.25rem;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:8px">
            <option value="">— choose a color —</option>
            ${colorOptions}
          </select>
        </label>
      </div>
      <div id="review-results" class="search-body"></div>
    </div>
  `);
  $('.search-close', overlay).onclick = () => closeOverlay(overlay);

  const resultsEl = $('#review-results', overlay);
  let lastMatches = [];   // flat list of matching highlight rows for the chosen color
  let viewMode = 'books'; // 'books' | 'verses'
  let selectedBookId = null;

  // Canonical order index (same approach as Search)
  const canonIndex = new Map(bible.CANONICAL_BOOKS.map((b, i) => [b.id, i]));

  function groupByBook(matches) {
    const map = new Map();
    for (const h of matches) {
      const { bookId, chapter, verse } = bible.parseKey(h.key);
      if (!map.has(bookId)) {
        const book = books.find(b => b.id === bookId);
        map.set(bookId, {
          bookId,
          bookName: book ? book.name : bookId,
          items: []
        });
      }
      map.get(bookId).items.push({
        key: h.key,
        bookId,
        chapter,
        verse,
        text: bible.getVerseText(books, bookId, chapter, verse) || ''
      });
    }
    // Sort groups by canonical order; verses inside a book by chapter then verse
    const groups = Array.from(map.values()).sort((a, b) => {
      const ia = canonIndex.has(a.bookId) ? canonIndex.get(a.bookId) : 999;
      const ib = canonIndex.has(b.bookId) ? canonIndex.get(b.bookId) : 999;
      return ia - ib;
    });
    for (const g of groups) {
      g.items.sort((a, b) => (Number(a.chapter) - Number(b.chapter)) || (Number(a.verse) - Number(b.verse)));
    }
    return groups;
  }

  function bindVerseClicks(container) {
    $$('.search-result', container).forEach(row => {
      row.onclick = async () => {
        // Push current reading location so the main chrome ← Back can return here
        // (identical pattern to hierarchical Search and Cross-refs).
        if (currentBookId) {
          const main = document.getElementById('main');
          const book = books.find(b => b.id === currentBookId);
          const label = book ? `${book.name} ${currentChapter}` : `${currentBookId} ${currentChapter}`;
          navStack.push({
            bookId: currentBookId,
            chapter: currentChapter,
            verseKey: getNearestVerseKey() || null,
            scrollTop: main ? main.scrollTop : 0,
            label
          });
          updateNavBackButton();
        }
        closeOverlay(overlay);
        await jumpToRef(row.dataset.key);
      };
    });
  }


  function renderBookList() {
    viewMode = 'books';
    selectedBookId = null;
    const groups = groupByBook(lastMatches);
    if (!groups.length) {
      const color = $('#review-color', overlay).value;
      resultsEl.innerHTML = color
        ? '<p style="color:var(--text-dim);padding:0.5rem 0">No verses marked with this color yet.</p>'
        : '<p style="color:var(--text-dim);padding:0.5rem 0">Select a color to see matching verses.</p>';
      return;
    }
    resultsEl.innerHTML = groups.map(g => `
      <div class="search-book-row" data-book-id="${escapeHtml(g.bookId)}" role="button" tabindex="0">
        <span class="book-name">${escapeHtml(g.bookName)}</span>
        <span class="match-count">${g.items.length}</span>
      </div>
    `).join('');
    $$('.search-book-row', resultsEl).forEach(row => {
      const go = () => {
        selectedBookId = row.dataset.bookId;
        renderVerseList();
      };
      row.onclick = go;
      row.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
  }

  function renderVerseList() {
    viewMode = 'verses';
    const groups = groupByBook(lastMatches);
    const group = groups.find(g => g.bookId === selectedBookId);
    if (!group) {
      renderBookList();
      return;
    }
    const color = $('#review-color', overlay).value;
    const verseHtml = group.items.map(r => {
      const row = lastMatches.find((h) => h.key === r.key);
      const spans = ((row && row.ranges) || []).filter((x) => x.color === color);
      const quotes = spans.map((s) => '“' + precision.quoteSpan(r.text, s.start, s.end) + '”').filter(Boolean);
      return `
      <div class="search-result review-span-row">
        <div class="search-result" data-key="${r.key}">
          <span class="ref">${escapeHtml(r.bookName || group.bookName)} ${r.chapter}:${r.verse}</span>
          ${escapeHtml(quotes.join(' · ') || (r.text || '').slice(0, 140))}
        </div>
        <button type="button" class="review-unpaint" data-key="${r.key}">Unpaint</button>
      </div>`;
    }).join('');
    resultsEl.innerHTML = `
      <div class="search-back-row">
        <button type="button" class="search-back-btn" id="review-back">← Back to books</button>
      </div>
      <p style="font-size:0.9em;color:var(--text-dim);margin:0 0 0.5rem">${escapeHtml(group.bookName)} · ${group.items.length} verse${group.items.length === 1 ? '' : 's'}</p>
      ${verseHtml}
    `;
    $('#review-back', resultsEl).onclick = () => renderBookList();
    bindVerseClicks(resultsEl);
    $$('.review-unpaint', resultsEl).forEach((btn) => {
      btn.onclick = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const key = btn.dataset.key;
        const colorNow = $('#review-color', overlay).value;
        const parsed = bible.parseKey(key);
        const text = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || '';
        const all = normalizeRanges(await storage.getHighlights(key), text.length);
        await storage.setHighlights(key, all.filter((r) => r.color !== colorNow));
        lastMatches = lastMatches.filter((h) => h.key !== key);
        showAppStatus('Removed ' + colorNow + ' from that verse.', 'ok');
        renderVerseList();
      };
    });
  }

  function refresh() {
    const color = $('#review-color', overlay).value;
    if (!color) {
      lastMatches = [];
      renderBookList();
      return;
    }
    lastMatches = allHighlights.filter(h => {
      const ranges = h.ranges || [];
      return ranges.some(r => r.color === color);
    });
    // Any color change returns to the book-list view
    renderBookList();
  }

  $('#review-color', overlay).onchange = refresh;
  if (colorFilter) refresh();
}

// ---------- Analyze ----------
async function openAnalyze(key) {
  recordPlace('Analyze', 'analyze', { key: key });
  const { bookId, chapter, verse } = bible.parseKey(key);
  const text = bible.getVerseText(books, bookId, chapter, verse);
  if (!text) return;

  const suggestions = await analyze.analyzeVerse(text, { bookId, chapter, verse });
  const ranges = normalizeRanges(await storage.getHighlights(key), text.length);
  const currentColors = uniqueColors(ranges);

  let body = '';
  if (!suggestions.length) {
    body = '<p style="color:var(--text-dim)">No strong rule-based suggestions for this verse. You can still apply any color manually.</p>';
  } else {
    body = suggestions.map(s => {
      const meta = analyze.getColorMeta(s.colorId);
      const already = currentColors.includes(s.colorId);
      return `
        <div class="suggestion" data-color="${s.colorId}">
          <div style="display:flex;align-items:center;gap:0.6rem">
            <span class="swatch" style="background:${meta.hex};width:28px;height:28px"></span>
            <strong>${meta.label}</strong> – ${meta.meaning}
            ${already ? '<span style="color:var(--success);font-size:0.9em">(already applied)</span>' : ''}
          </div>
          <div class="reason">Reason: ${s.reasons.join('; ') || 'pattern match'}</div>
          <div class="actions">
            <button type="button" data-act="accept" data-color="${s.colorId}">Accept (frame if speech, else verse)</button>
            <button type="button" data-act="reject" data-color="${s.colorId}">Reject</button>
          </div>
        </div>
      `;
    }).join('');
  }

  const overlay = showOverlay(`
    <div class="panel">
      <button class="close" type="button">×</button>
      <h2>Analyze – ${bookId.toUpperCase()} ${chapter}:${verse}</h2>
      <p style="margin-bottom:1rem;font-size:0.95em;color:var(--text-dim)">${escapeHtml(text)}</p>
      ${body}
      <button type="button" id="open-manual" style="width:100%;margin-top:0.8rem">Open color picker (supports segments)</button>
    </div>
  `);
  $('.close', overlay).onclick = () => closeOverlay(overlay);
  $('#open-manual', overlay).onclick = () => {
    closeOverlay(overlay);
    openColorPicker(key);
  };

  overlay.querySelectorAll('button[data-act]').forEach(btn => {
    btn.onclick = async () => {
      const colorId = btn.dataset.color;
      const act = btn.dataset.act;
      const sug = suggestions.find(s => s.colorId === colorId);
      const reasons = sug ? sug.reasons : [];

      if (act === 'accept') {
        const planned = precision.planColorApply(text, colorId, bookId, null);
        if (planned.needSense) {
          const token = planned.needSense;
          const choices = precision.senseChoices(token.key);
          const box = document.createElement('div');
          box.className = 'sense-lock';
          box.innerHTML = `<p class="sense-lock-copy">${escapeHtml(planned.note)} “${escapeHtml(token.text)}”</p>` +
            choices.map((c) => `<button type="button" data-sense="${c.id}" data-color="${c.colorId || ''}">${escapeHtml(c.label)}</button>`).join('');
          const host = overlay.querySelector('.panel') || overlay;
          const oldBox = host.querySelector('.sense-lock');
          if (oldBox) oldBox.remove();
          host.appendChild(box);
          box.querySelectorAll('button[data-sense]').forEach((b) => {
            b.onclick = async () => {
              const senseColor = b.dataset.color;
              if (!senseColor) {
                showAppStatus('Left unpainted — sense is not a color subject.', 'ok');
                closeOverlay(overlay);
                return;
              }
              const choice = choices.find((c) => c.id === b.dataset.sense);
              const span = precision.identifySpan(text, token, b.dataset.sense) || token;
              const reason = (choice && choice.reason) || 'Sense kept';
              const forced = precision.planColorApply(text, senseColor, bookId, {
                start: span.start,
                end: span.end
              }, { senseResolved: true, reason });
              const next = precision.mergeRanges(ranges, forced.ranges, text.length);
              await storage.setHighlights(key, next);
              await analyze.recordFeedback(senseColor, reasons, 'accept');
              closeOverlay(overlay);
              showAppStatus(reason + ' marked on that word.', 'ok');
              await renderChapter(currentBookId, currentChapter);
              setTimeout(() => {
                const t = document.getElementById('v-' + key.replace(/\./g, '-'));
                if (t) t.scrollIntoView({ block: 'center' });
              }, 80);
            };
          });
          return;
        }
        const newRanges = precision.mergeRanges(ranges, planned.ranges, text.length);
        await storage.setHighlights(key, newRanges);
        await analyze.recordFeedback(colorId, reasons, 'accept');
        if (planned.note) showAppStatus(planned.note, 'ok');
      } else if (act === 'reject') {
        await analyze.recordFeedback(colorId, reasons, 'reject');
      }
      closeOverlay(overlay);
      await renderChapter(currentBookId, currentChapter);
      setTimeout(() => {
        const t = document.getElementById('v-' + key.replace(/\./g, '-'));
        if (t) t.scrollIntoView({ block: 'center' });
      }, 80);
    };
  });
}

// ---------- Color session tray (step 1: selections stay open) ----------
function lockSelectionForKey(key) {
  captureSelectionFromVerse(key);
  if (!(pendingSelection && pendingSelection.key === key && pendingSelection.end > pendingSelection.start)) {
    return null;
  }
  const parsed = bible.parseKey(key);
  const plain = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || "";
  let sel = {
    key,
    start: pendingSelection.start,
    end: pendingSelection.end,
    text: pendingSelection.text
  };
  if (sel.text && plain) {
    const selText = stripLeadingVerseNum(String(sel.text)).trim();
    if (selText && selText.length < plain.length) {
      let located = locateSelected(plain, selText, sel.start || 0);
      if (!located && plain.startsWith(selText)) located = { start: 0, end: selText.length };
      if (!located) located = locateSelected(plain, selText, 0);
      if (located && (located.end - located.start) < plain.length) {
        sel = { key, start: located.start, end: located.end, text: plain.slice(located.start, located.end) };
      }
    }
  }
  if (!(sel.end > sel.start)) return null;
  return sel;
}

function refreshColorTrayLabel() {
  const el = document.getElementById("color-tray-sel");
  if (!el || !colorSession) return;
  if (colorSession.sense) {
    el.textContent = colorSession.sense.note + " \u201c" + colorSession.sense.token.text + "\u201d";
    return;
  }
  if (colorSession.mode === "suggest" && verseSuggestPreview) {
    const parsed = bible.parseKey(colorSession.key);
    const plain = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || "";
    const item = verseSuggestPreview.items.find((it) => it.keep && it.start === colorSession.selectedStart);
    if (item) {
      const words = plain.slice(item.start, item.end);
      const meaning = item.lookup ? " = " + item.lookup.meaning + "." : (item.subject ? " = " + item.subject.meaning + "." : "");
      el.textContent = "Not saved. This group: \u201c" + words.slice(0, 70) + "\u201d" + meaning + " Tap a color, or tap it again to drop.";
      return;
    }
    el.textContent = "Not saved. Tap a faint group, then a color. Or select words the app missed.";
    return;
  }
  const sel = (pendingSelection && pendingSelection.key === colorSession.key && pendingSelection.end > pendingSelection.start)
    ? pendingSelection : null;
  el.textContent = sel
    ? "Selected: \u201c" + sel.text.slice(0, 80) + (sel.text.length > 80 ? "\u2026" : "") + "\u201d"
    : "Select words, then tap a color.";
}

function openColorSession(key) {
  if (verseSuggestPreview && verseSuggestPreview.key === key) {
    colorSession = {
      key,
      sense: null,
      mode: "suggest",
      selectedStart: colorSession && colorSession.key === key ? colorSession.selectedStart : null
    };
    mountColorTray(document.getElementById("main"));
    return;
  }
  if (verseSuggestPreview) verseSuggestPreview = null;
  colorSession = { key, sense: null, mode: "paint", selectedStart: null };
  captureSelectionFromVerse(key);
  mountColorTray(document.getElementById("main"));
}

function closeColorSession() {
  colorSession = null;
  document.body.classList.remove("color-tray-open");
  const old = document.getElementById("color-tray");
  if (old) old.remove();
}

function punchPreview(items, add) {
  const next = [];
  for (const it of items) {
    if (it.end <= add.start || it.start >= add.end) next.push(it);
    else {
      if (it.start < add.start) next.push({ ...it, end: add.start });
      if (it.end > add.end) next.push({ ...it, start: add.end });
    }
  }
  next.push(add);
  return next;
}

async function applyPreviewColor(colorId, useSel, opts) {
  if (!colorSession || !verseSuggestPreview) return;
  const key = colorSession.key;
  const parsed = bible.parseKey(key);
  const plain = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || "";
  const planned = precision.planColorApply(plain, colorId, parsed.bookId, useSel, opts);
  if (planned.needSense) {
    colorSession.sense = {
      note: planned.note,
      token: planned.needSense,
      choices: precision.senseChoices(planned.needSense.key)
    };
    mountColorTray(document.getElementById("main"));
    return;
  }
  let items = verseSuggestPreview.items.slice();
  for (const r of planned.ranges) {
    items = punchPreview(items, {
      start: r.start,
      end: r.end,
      colorId: r.color || colorId,
      reason: planned.note || "Added from the selection. Not saved.",
      keep: true
    });
  }
  verseSuggestPreview.items = items;
  colorSession.sense = null;
  colorSession.selectedStart = planned.ranges.length ? planned.ranges[0].start : null;
  pendingSelection = null;
  try { window.getSelection().removeAllRanges(); } catch (_) {}
  if (planned.note) showAppStatus(planned.note + " Not saved.", "ok");
  const main = document.getElementById("main");
  const scrollTop = main ? main.scrollTop : 0;
  pauseChromeHide(600);
  await renderChapter(currentBookId, currentChapter, { preserveScroll: scrollTop });
  pauseChromeHide(600);
}

async function onSuggestColorTap(colorId) {
  if (!colorSession || !verseSuggestPreview) return;
  const sel = lockSelectionForKey(colorSession.key);
  const selected = verseSuggestPreview.items.find((it) => it.keep && it.start === colorSession.selectedStart);
  if (sel && (!selected || sel.start !== selected.start || sel.end !== selected.end)) {
    await applyPreviewColor(colorId, { start: sel.start, end: sel.end });
    return;
  }
  if (selected) {
    await applyPreviewColor(colorId, { start: selected.start, end: selected.end });
    return;
  }
  showAppStatus("Tap a faint group, or select words the app missed.", "ok");
}

async function keepSuggestPreview() {
  if (!verseSuggestPreview) return;
  const key = verseSuggestPreview.key;
  const parsed = bible.parseKey(key);
  const text = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || "";
  const existing = normalizeRanges(await storage.getHighlights(key), text.length);
  const incoming = verseSuggestPreview.items
    .filter((it) => it.keep)
    .map((it) => ({ color: it.colorId, start: it.start, end: it.end }));
  await storage.setHighlights(key, precision.mergeRanges(existing, incoming, text.length));
  verseSuggestPreview = null;
  closeColorSession();
  showAppStatus("Saved.", "ok");
  const main = document.getElementById("main");
  const scrollTop = main ? main.scrollTop : 0;
  pauseChromeHide(600);
  await renderChapter(currentBookId, currentChapter, { preserveScroll: scrollTop });
  pauseChromeHide(600);
}

async function clearSuggestPreview() {
  verseSuggestPreview = null;
  closeColorSession();
  const main = document.getElementById("main");
  const scrollTop = main ? main.scrollTop : 0;
  pauseChromeHide(600);
  await renderChapter(currentBookId, currentChapter, { preserveScroll: scrollTop });
  pauseChromeHide(600);
}

async function paintSessionSelection(colorId, useSel, opts) {
  if (!colorSession) return;
  if (colorSession.mode === "suggest") return applyPreviewColor(colorId, useSel, opts);
  const key = colorSession.key;
  const parsed = bible.parseKey(key);
  const plain = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || "";
  let ranges = normalizeRanges(await storage.getHighlights(key), plain.length);
  const planned = precision.planColorApply(plain, colorId, parsed.bookId, useSel, opts);
  if (planned.needSense) {
    colorSession.sense = {
      note: planned.note,
      token: planned.needSense,
      choices: precision.senseChoices(planned.needSense.key)
    };
    mountColorTray(document.getElementById("main"));
    return;
  }
  ranges = precision.mergeRanges(
    planned.mode === "whole-verse" ? [] : ranges,
    planned.ranges,
    plain.length
  );
  if (planned.mode === "whole-verse") ranges = planned.ranges;
  await storage.setHighlights(key, ranges);
  pendingSelection = null;
  colorSession.sense = null;
  try { window.getSelection().removeAllRanges(); } catch (_) {}
  if (planned.note) showAppStatus(planned.note, "ok");
  const main = document.getElementById("main");
  const scrollTop = main ? main.scrollTop : 0;
  pauseChromeHide(600);
  await renderChapter(currentBookId, currentChapter, { preserveScroll: scrollTop });
  pauseChromeHide(600);
}

function mountColorTray(main) {
  const old = document.getElementById("color-tray");
  if (old) old.remove();
  document.body.classList.remove("color-tray-open");
  if (!colorSession || !colorSession.key) return;
  const parsed = bible.parseKey(colorSession.key);
  if (parsed.bookId !== currentBookId || parsed.chapter !== currentChapter) {
    colorSession = null;
    verseSuggestPreview = null;
    return;
  }
  const tray = document.createElement("div");
  tray.id = "color-tray";
  tray.className = "color-tray";
  tray.setAttribute("role", "region");
  tray.setAttribute("aria-label", "Color session");
  const book = books.find((b) => b.id === parsed.bookId);
  const ref = (book ? book.name : parsed.bookId) + " " + parsed.chapter + ":" + parsed.verse;
  if (colorSession.sense) {
    const s = colorSession.sense;
    tray.innerHTML = `
      <div class="color-tray-top">
        <p id="color-tray-sel" class="color-tray-sel"></p>
        <button type="button" id="color-tray-done">Done</button>
      </div>
      <p class="color-tray-ref">${escapeHtml(ref)}</p>
      <div class="color-tray-sense">
        ${s.choices.map((c) => `<button type="button" data-sense="${escapeHtml(c.id)}" data-color="${escapeHtml(c.colorId || "")}">${escapeHtml(c.label)}</button>`).join("")}
        <button type="button" id="color-tray-sense-back">Back to colors</button>
      </div>`;
  } else {
    const chips = analyze.allColors().map((c) => `
      <button type="button" class="color-tray-chip" data-color="${c.id}" title="${escapeHtml(c.label + ' — ' + c.meaning)}">
        <span class="swatch" style="background:${c.hex}"></span>
        <span class="color-tray-meaning">${escapeHtml(c.meaning)}</span>
      </button>`).join("");
    const suggest = colorSession.mode === "suggest";
    // Words requiring look up: show each meaning right here (tooltips are invisible on a phone)
    const lookups = suggest && verseSuggestPreview ? verseSuggestPreview.items.filter((it) => it.lookup) : [];
    const lookupHtml = lookups.length ? `
      <div class="color-tray-lookup">
        <p class="ctl-head">Words requiring look up in this verse</p>
        ${lookups.map((it) => `<div class="ctl-row${it.keep ? "" : " ctl-dropped"}">
          <button type="button" class="ctl-word" data-q="${attrEsc(it.lookup.term)}">${escapeHtml(it.lookup.term)}</button>
          <span class="ctl-meaning">${it.lookup.sometimes ? "often: " : ""}${escapeHtml(it.lookup.meaning)}</span>
        </div>`).join("")}
      </div>` : "";
    // Study subjects: each word with its meaning, and the passages this verse sits in
    const subjects = suggest && verseSuggestPreview ? verseSuggestPreview.items.filter((it) => it.subject) : [];
    const subjectHtml = suggest ? subjectTrayHtml(subjects, parsed) : "";
    tray.innerHTML = `
      <div class="color-tray-top">
        <p id="color-tray-sel" class="color-tray-sel"></p>
        ${suggest ? "" : '<button type="button" id="color-tray-done">Done</button>'}
      </div>
      <p class="color-tray-ref">${escapeHtml(ref)}${suggest ? " \u00b7 not saved" : " \u00b7 same tray for the next group"}</p>
      ${subjectHtml}
      ${lookupHtml}
      <div class="color-tray-chips">${chips}</div>
      <div class="color-tray-extra">
        ${suggest
          ? `<button type="button" id="color-tray-keep" ${verseSuggestPreview && verseSuggestPreview.items.some((it) => it.keep) ? "" : "disabled"}>Keep</button><button type="button" id="color-tray-clear">Clear</button>`
          : '<button type="button" id="color-tray-clear-sel">Clear selected</button><button type="button" id="color-tray-clear-all">Clear verse</button>'}
      </div>`;
  }
  document.body.appendChild(tray);
  document.body.classList.add("color-tray-open");
  refreshColorTrayLabel();
  tray.querySelectorAll(".ctl-word:not([data-subject])").forEach((btn) => {
    btn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); openWordList({ query: btn.dataset.q || "" }); };
  });
  bindSubjectTrayButtons(tray);

  const done = document.getElementById("color-tray-done");
  if (done) done.onclick = () => {
    if (colorSession && colorSession.mode === "suggest") clearSuggestPreview();
    else closeColorSession();
  };
  const senseBack = document.getElementById("color-tray-sense-back");
  if (senseBack) senseBack.onclick = () => {
    colorSession.sense = null;
    mountColorTray(document.getElementById("main"));
  };

  tray.querySelectorAll(".color-tray-chip").forEach((btn) => {
    btn.onclick = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (colorSession && colorSession.mode === "suggest") {
        await onSuggestColorTap(btn.dataset.color);
        return;
      }
      const sel = lockSelectionForKey(colorSession.key);
      if (!sel) {
        showAppStatus("Select words, then tap a color.", "ok");
        refreshColorTrayLabel();
        return;
      }
      await paintSessionSelection(btn.dataset.color, { start: sel.start, end: sel.end });
    };
  });

  tray.querySelectorAll("button[data-sense]").forEach((btn) => {
    btn.onclick = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const token = colorSession && colorSession.sense ? colorSession.sense.token : null;
      if (!token) return;
      const senseColor = btn.dataset.color;
      if (!senseColor) {
        colorSession.sense = null;
        pendingSelection = null;
        showAppStatus("Left unpainted \u2014 sense is not a color subject.", "ok");
        mountColorTray(document.getElementById("main"));
        return;
      }
      const choice = (colorSession.sense.choices || []).find((c) => c.id === btn.dataset.sense);
      const parsed = bible.parseKey(colorSession.key);
      const plain = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || "";
      const span = precision.identifySpan(plain, token, btn.dataset.sense) || token;
      const reason = (choice && choice.reason) || "Sense kept";
      colorSession.sense = null;
      await paintSessionSelection(senseColor, { start: span.start, end: span.end }, {
        senseResolved: true,
        reason
      });
    };
  });

  const clearSel = document.getElementById("color-tray-clear-sel");
  if (clearSel) {
    clearSel.onclick = async () => {
      const sel = lockSelectionForKey(colorSession.key);
      if (!sel) {
        showAppStatus("Select the painted words to clear.", "ok");
        return;
      }
      const key = colorSession.key;
      const parsedNow = bible.parseKey(key);
      const plain = bible.getVerseText(books, parsedNow.bookId, parsedNow.chapter, parsedNow.verse) || "";
      const ranges = normalizeRanges(await storage.getHighlights(key), plain.length);
      const punched = [];
      for (const r of ranges) {
        if (r.end <= sel.start || r.start >= sel.end) punched.push(r);
        else {
          if (r.start < sel.start) punched.push({ color: r.color, start: r.start, end: sel.start });
          if (r.end > sel.end) punched.push({ color: r.color, start: sel.end, end: r.end });
        }
      }
      await storage.setHighlights(key, punched);
      pendingSelection = null;
      try { window.getSelection().removeAllRanges(); } catch (_) {}
      showAppStatus("Cleared color on the selected words.", "ok");
      const scrollTop = main ? main.scrollTop : 0;
      pauseChromeHide(600);
      await renderChapter(currentBookId, currentChapter, { preserveScroll: scrollTop });
      pauseChromeHide(600);
    };
  }

  const clearAll = document.getElementById("color-tray-clear-all");
  if (clearAll) {
    clearAll.onclick = async () => {
      await storage.setHighlights(colorSession.key, []);
      pendingSelection = null;
      showAppStatus("Cleared colors on this verse.", "ok");
      const scrollTop = main ? main.scrollTop : 0;
      pauseChromeHide(600);
      await renderChapter(currentBookId, currentChapter, { preserveScroll: scrollTop });
      pauseChromeHide(600);
    };
  }

  const keepBtn = document.getElementById("color-tray-keep");
  if (keepBtn) keepBtn.onclick = () => keepSuggestPreview();
  const clearPreviewBtn = document.getElementById("color-tray-clear");
  if (clearPreviewBtn) clearPreviewBtn.onclick = () => clearSuggestPreview();

  if (colorSession.mode === "suggest" && main) {
    main.querySelectorAll(".tap-suggest, .tap-suggest-off").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!verseSuggestPreview || !colorSession) return;
        const start = +el.dataset.start;
        const item = verseSuggestPreview.items.find((it) => start >= it.start && start < it.end);
        if (!item) return;
        if (item.keep && colorSession.selectedStart === item.start) {
          item.keep = false;
          colorSession.selectedStart = null;
        } else {
          item.keep = true;
          colorSession.selectedStart = item.start;
        }
        const scrollTop = main.scrollTop;
        pauseChromeHide(600);
        renderChapter(currentBookId, currentChapter, { preserveScroll: scrollTop });
        pauseChromeHide(600);
      }, true);
    });
  }
}

// ---------- Color picker (manual multi-select) ----------


async function openColorSpanInfo(key, colorId) {
  const parsed = bible.parseKey(key);
  const text = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || '';
  const ranges = normalizeRanges(await storage.getHighlights(key), text.length)
    .filter((r) => !colorId || r.color === colorId);
  const meta = analyze.getColorMeta(colorId);
  const rows = ranges.map((r, i) => {
    const quoted = precision.quoteSpan(text, r.start, r.end);
    const why = r.reason || (meta ? (meta.meaning + ' on these words') : 'saved range');
    return `<div class="span-info-row">
      <p><strong>${escapeHtml(quoted || '(empty)')}</strong></p>
      <p class="span-info-why">${escapeHtml(why)} · ${r.start}–${r.end}</p>
      <button type="button" data-unpaint="${i}">Unpaint this span</button>
    </div>`;
  }).join('') || '<p style="color:var(--text-dim)">No saved span for this color on this verse.</p>';
  const overlay = showOverlay(`
    <div class="panel">
      <button class="close" type="button">×</button>
      <h2>${escapeHtml(meta ? meta.label + ' · ' + meta.meaning : 'Color')}</h2>
      ${rows}
      <button type="button" id="span-shrink-frames" style="width:100%;margin-top:0.7rem">Shrink speech colors to frames</button>
    </div>
  `);
  $('.close', overlay).onclick = () => closeOverlay(overlay);
  $$('[data-unpaint]', overlay).forEach((btn) => {
    btn.onclick = async () => {
      const idx = +btn.dataset.unpaint;
      const all = normalizeRanges(await storage.getHighlights(key), text.length);
      const target = ranges[idx];
      const next = all.filter((r) => !(r.color === target.color && r.start === target.start && r.end === target.end));
      await storage.setHighlights(key, next);
      closeOverlay(overlay);
      showAppStatus('Span removed.', 'ok');
      await renderChapter(currentBookId, currentChapter, { scrollToKey: key });
    };
  });
  const shrink = $('#span-shrink-frames', overlay);
  if (shrink) {
    shrink.onclick = async () => {
      const all = normalizeRanges(await storage.getHighlights(key), text.length);
      const next = [];
      for (const r of all) {
        if (r.color !== 'blue' && r.color !== 'red') { next.push(r); continue; }
        if ((r.end - r.start) < text.length) { next.push(r); continue; }
        const planned = precision.planColorApply(text, r.color, parsed.bookId, null);
        if (planned.mode === 'speech-frame') next.push(...planned.ranges);
        else next.push(r);
      }
      await storage.setHighlights(key, next);
      closeOverlay(overlay);
      showAppStatus('Speech colors clipped to frames.', 'ok');
      await renderChapter(currentBookId, currentChapter, { scrollToKey: key });
    };
  }
}

async function openColorPicker(key) {
  const { bookId, chapter, verse } = bible.parseKey(key);
  const plain = bible.getVerseText(books, bookId, chapter, verse) || "";
  let ranges = normalizeRanges(await storage.getHighlights(key), plain.length);

  // Snapshot selection NOW (may already be in pending from touchstart earlyCapture).
  // One more live try if still nothing.
  if (!(pendingSelection && pendingSelection.key === key && pendingSelection.end > pendingSelection.start)) {
    captureSelectionFromVerse(key);
  }

  // LOCK a copy so Apply cannot lose it if pendingSelection is cleared later.
  let lockedSel = null;
  if (pendingSelection && pendingSelection.key === key && pendingSelection.end > pendingSelection.start) {
    lockedSel = {
      key: pendingSelection.key,
      start: pendingSelection.start,
      end: pendingSelection.end,
      text: pendingSelection.text
    };
  }

  // Re-map by text content so offsets stay correct for partial selections
  // (first word, first two words, etc.)
  if (lockedSel && lockedSel.text && plain) {
    const selText = stripLeadingVerseNum(String(lockedSel.text)).trim();
    if (selText && selText.length < plain.length) {
      let located = locateSelected(plain, selText, lockedSel.start || 0);
      if (!located && plain.startsWith(selText)) {
        located = { start: 0, end: selText.length };
      }
      if (!located) {
        located = locateSelected(plain, selText, 0);
      }
      if (located && (located.end - located.start) < plain.length) {
        lockedSel = {
          key,
          start: located.start,
          end: located.end,
          text: plain.slice(located.start, located.end)
        };
      }
    }
  }

  const sel = lockedSel;

  const modeHtml = sel
    ? `<p style="font-size:0.95em;color:var(--success);margin-bottom:0.8rem;line-height:1.45">
         Selected: “${escapeHtml(sel.text.slice(0, 60))}${sel.text.length > 60 ? "…" : ""}”<br>
         Color will apply <strong>only to this selection</strong>.
       </p>`
    : `<p style="font-size:0.95em;color:var(--text-dim);margin-bottom:0.8rem;line-height:1.45">
         No text selected — color will apply to the <strong>whole verse</strong>.<br>
         To color only some words: select them first, then open Color.
       </p>`;

  const items = analyze.allColors().map(c => `
    <label style="display:flex;align-items:center;gap:0.7rem;padding:0.75rem 0.3rem;border-bottom:1px solid var(--border);cursor:pointer;min-height:52px">
      <input type="radio" name="pick-color" value="${c.id}" style="width:22px;height:22px;flex-shrink:0">
      <span class="swatch" style="background:${c.hex};flex-shrink:0"></span>
      <span><strong>${c.label}</strong> – ${c.meaning}</span>
    </label>
  `).join("");

  const hasRanges = ranges.length > 0;
  const clearSection = `
    <div style="margin:0.8rem 0 1rem;padding-top:0.6rem;border-top:1px solid var(--border)">
      ${sel ? `<button type="button" id="clear-selection" style="width:100%;margin-bottom:0.5rem;color:var(--danger)">
        Clear color from selected text only
      </button>` : ""}
      ${hasRanges ? `<button type="button" id="clear-all-colors" style="width:100%;color:var(--danger)">
        Clear ALL colors on this verse
      </button>` : ""}
    </div>`;

  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">Apply Color</h2>
        <button type="button" class="close" aria-label="Close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      ${modeHtml}
      ${clearSection}
      <div id="color-checks">${items}</div>
      <button type="button" id="apply-color" style="width:100%;margin-top:1rem;min-height:52px;background:var(--accent);color:#111;font-weight:600;font-size:1.1rem">Apply Color</button>
      <button type="button" id="cancel-color" style="width:100%;margin-top:0.5rem;min-height:48px">Cancel</button>
    </div>
  `);

  const close = () => { pendingSelection = null; closeOverlay(overlay); };
  $(".close", overlay).onclick = close;
  $("#cancel-color", overlay).onclick = close;

  const clearSelBtn = $("#clear-selection", overlay);
  if (clearSelBtn) {
    clearSelBtn.onclick = async () => {
      if (!sel) return;
      // Remove any range that overlaps the selection
      const next = ranges.filter(r => r.end <= sel.start || r.start >= sel.end);
      // Also punch a hole in ranges that partially overlap
      const punched = [];
      for (const r of ranges) {
        if (r.end <= sel.start || r.start >= sel.end) {
          punched.push(r);
        } else {
          if (r.start < sel.start) punched.push({ color: r.color, start: r.start, end: sel.start });
          if (r.end > sel.end) punched.push({ color: r.color, start: sel.end, end: r.end });
        }
      }
      await storage.setHighlights(key, punched);
      pendingSelection = null;
      closeOverlay(overlay);
      await renderChapter(currentBookId, currentChapter);
      setTimeout(() => {
        const t = document.getElementById("v-" + key.replace(/\./g, "-"));
        if (t) t.scrollIntoView({ block: "center" });
      }, 80);
    };
  }

  const clearAllBtn = $("#clear-all-colors", overlay);
  if (clearAllBtn) {
    clearAllBtn.onclick = async () => {
      await storage.setHighlights(key, []);
      pendingSelection = null;
      closeOverlay(overlay);
      await renderChapter(currentBookId, currentChapter);
      setTimeout(() => {
        const t = document.getElementById("v-" + key.replace(/\./g, "-"));
        if (t) t.scrollIntoView({ block: "center" });
      }, 80);
    };
  }

  $("#apply-color", overlay).onclick = async () => {
    const chosen = overlay.querySelector('input[name="pick-color"]:checked');
    if (!chosen) {
      alert("Select a color first.");
      return;
    }
    const colorId = chosen.value;

    // Use the selection locked when the picker opened — do not re-read live
    // selection (already collapsed on iOS) and do not expand short text to whole verse.
    let useSel = lockedSel;

    if (useSel && useSel.text && plain) {
      const selText = stripLeadingVerseNum(String(useSel.text)).trim();
      if (selText && selText.length < plain.length) {
        let located = locateSelected(plain, selText, useSel.start || 0);
        if (!located && plain.startsWith(selText)) {
          located = { start: 0, end: selText.length };
        }
        if (!located) {
          located = locateSelected(plain, selText, 0);
        }
        if (located && (located.end - located.start) < plain.length) {
          useSel = {
            key,
            start: located.start,
            end: located.end,
            text: plain.slice(located.start, located.end)
          };
        }
      }
    }

    const planned = precision.planColorApply(plain, colorId, bookId, useSel);
    if (planned.needSense) {
      const token = planned.needSense;
      const choices = precision.senseChoices(token.key);
      const box = document.createElement('div');
      box.className = 'sense-lock';
      box.innerHTML = `<p class="sense-lock-copy">${escapeHtml(planned.note)} “${escapeHtml(token.text)}”</p>` +
        choices.map((c) => `<button type="button" data-sense="${c.id}" data-color="${c.colorId || ''}">${escapeHtml(c.label)}</button>`).join('');
      const host = overlay.querySelector('.panel') || overlay;
      host.appendChild(box);
      box.querySelectorAll('button[data-sense]').forEach((b) => {
        b.onclick = async () => {
          const senseColor = b.dataset.color;
          if (!senseColor) {
            showAppStatus('Left unpainted — sense is not a color subject.', 'ok');
            pendingSelection = null;
            closeOverlay(overlay);
            return;
          }
          const choice = choices.find((c) => c.id === b.dataset.sense);
          const span = precision.identifySpan(plain, token, b.dataset.sense) || token;
          const reason = (choice && choice.reason) || 'Sense kept';
          const forced = precision.planColorApply(plain, senseColor, bookId, {
            start: span.start,
            end: span.end
          }, { senseResolved: true, reason });
          const next = precision.mergeRanges(ranges, forced.ranges, plain.length);
          await storage.setHighlights(key, next);
          pendingSelection = null;
          closeOverlay(overlay);
          showAppStatus(reason + ' marked on that word.', 'ok');
          await renderChapter(currentBookId, currentChapter, { scrollToKey: key });
        };
      });
      return;
    }
    ranges = precision.mergeRanges(
      planned.mode === 'whole-verse' ? [] : ranges,
      planned.ranges,
      plain.length
    );
    if (planned.mode === 'whole-verse') {
      ranges = planned.ranges;
    }
    await storage.setHighlights(key, ranges);
    pendingSelection = null;
    closeOverlay(overlay);
    if (planned.note) showAppStatus(planned.note, 'ok');
    await renderChapter(currentBookId, currentChapter, { scrollToKey: key });
  };
}



// ---------- Notes ----------

const NOTE_IMAGE_URLS = new Map();

function revokeNoteImageUrl(id) {
  const u = NOTE_IMAGE_URLS.get(id);
  if (u) {
    try { URL.revokeObjectURL(u); } catch (_) {}
    NOTE_IMAGE_URLS.delete(id);
  }
}

async function noteImageObjectUrl(id) {
  if (!id) return '';
  if (NOTE_IMAGE_URLS.has(id)) return NOTE_IMAGE_URLS.get(id);
  const rec = await storage.getNoteImage(id);
  if (!rec || !rec.blob) return '';
  const url = URL.createObjectURL(rec.blob);
  NOTE_IMAGE_URLS.set(id, url);
  return url;
}

function openNoteImageViewer(url, name) {
  if (!url) return;
  const layer = document.createElement('div');
  layer.className = 'img-viewer';
  layer.innerHTML = `
    <button type="button" class="img-viewer-close" aria-label="Close">×</button>
    <img alt="${escapeHtml(name || 'Saved image')}" src="${url}">
  `;
  document.body.appendChild(layer);
  const close = () => { if (layer.parentNode) layer.parentNode.removeChild(layer); };
  layer.onclick = (e) => { if (e.target === layer) close(); };
  layer.querySelector('.img-viewer-close').onclick = close;
}

function noteImagesMarkup() {
  return `
    <div class="note-images-block">
      <strong class="note-images-label">Images</strong>
      <p class="note-images-hint">Saved at original size. Tap a thumbnail for full screen.</p>
      <div class="note-thumbs" data-role="thumbs"></div>
      <label class="note-add-image">
        Add image
        <input type="file" accept="image/*" hidden>
      </label>
    </div>
  `;
}

function mountNoteImages(root, imageIds) {
  const ids = Array.isArray(imageIds) ? imageIds.slice() : [];
  const block = root.querySelector('.note-images-block');
  if (!block) return { getIds: () => ids.slice() };
  const thumbs = block.querySelector('[data-role="thumbs"]');
  const fileInput = block.querySelector('input[type="file"]');

  async function paint() {
    if (!ids.length) {
      thumbs.innerHTML = '<p class="note-images-empty">No images yet.</p>';
      return;
    }
    thumbs.innerHTML = ids.map((id) => `
      <div class="note-thumb" data-id="${escapeHtml(id)}">
        <button type="button" class="note-thumb-open" data-id="${escapeHtml(id)}" aria-label="Open image">
          <img alt="" data-src-id="${escapeHtml(id)}">
        </button>
        <button type="button" class="note-thumb-del" data-id="${escapeHtml(id)}" aria-label="Remove image">×</button>
      </div>
    `).join('');
    for (const img of thumbs.querySelectorAll('img[data-src-id]')) {
      const url = await noteImageObjectUrl(img.getAttribute('data-src-id'));
      if (url) img.src = url;
    }
    thumbs.querySelectorAll('.note-thumb-open').forEach((btn) => {
      btn.onclick = async () => {
        const url = await noteImageObjectUrl(btn.dataset.id);
        openNoteImageViewer(url, 'Saved image');
      };
    });
    thumbs.querySelectorAll('.note-thumb-del').forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.id;
        const i = ids.indexOf(id);
        if (i >= 0) ids.splice(i, 1);
        try { await storage.deleteNoteImage(id); } catch (_) {}
        revokeNoteImageUrl(id);
        await paint();
      };
    });
  }

  if (fileInput) {
    fileInput.onchange = async () => {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      if (!String(file.type || '').startsWith('image/')) {
        alert('Please choose an image.');
        return;
      }
      try {
        const rec = await storage.saveNoteImage(file);
        ids.push(rec.id);
        await paint();
      } catch (_) {
        alert('Could not save that image.');
      }
    };
  }
  paint();
  return { getIds: () => ids.slice() };
}


function extractLeadingRange(text, chapter) {
  const head = String(text || '').trim().slice(0, 160);
  if (!head) return null;
  const mk = (a, ap, b, bp) => ({ start: a, end: b, startPart: (ap || '').toLowerCase(), endPart: (bp || (b === a ? ap : '') || '').toLowerCase() });

  // Book or chapter:verse at the start (optional book name); verses may end in a or b
  let m = head.match(/^(?:[1-3]?\s*[A-Za-z][A-Za-z\s]*\s+)?(\d+)\s*:\s*(\d+)([ab])?(?:\s*[-–]\s*(\d+)([ab])?)?(?![A-Za-z])/);
  if (m) {
    const ch = +m[1];
    const a = +m[2];
    const b = m[4] ? +m[4] : a;
    if (ch === chapter && a >= 1 && b >= a && b - a < 80) return mk(a, m[3], b, m[4] ? m[5] : m[3]);
  }

  // v1-2 / v.1 / verses 1-3 / vv.1-2
  m = head.match(/^(?:v(?:v|erses?)?\.?\s*)(\d+)([ab])?(?:\s*[-–]\s*(\d+)([ab])?)?(?![A-Za-z])/i);
  if (m) {
    const a = +m[1];
    const b = m[3] ? +m[3] : a;
    if (a >= 1 && b >= a && b - a < 80) return mk(a, m[2], b, m[3] ? m[4] : m[2]);
  }

  // bare 1-2, 1, 6b-11 or 25a at the very start
  m = head.match(/^(\d+)([ab])?(?:\s*[-–]\s*(\d+)([ab])?)?(?:\s|$|[,.:;])/);
  if (m) {
    const a = +m[1];
    const b = m[3] ? +m[3] : a;
    if (a >= 1 && b >= a && b - a < 50) return mk(a, m[2], b, m[3] ? m[4] : m[2]);
  }
  return null;
}

async function migrateExistingNoteRanges() {
  const FLAG = 'kjv-note-range-migrated-v1';
  try {
    if (localStorage.getItem(FLAG) === 'yes') return;
  } catch (_) { return; }

  let filled = 0;
  let blank = 0;
  let skipped = 0;

  const notes = await storage.getAllNotes().catch(() => []);
  for (const n of (notes || [])) {
    if (!n || !n.key) continue;
    if (n.range) continue;
    const p = bible.parseKey(n.key);
    if (!p || !p.chapter) { blank++; continue; }
    const span = extractLeadingRange(n.text || '', p.chapter);
    if (!span) { blank++; continue; }
    const conflict = await findRangeConflict(p.bookId, p.chapter, span, { privateKey: n.key });
    if (conflict) { skipped++; continue; }
    const rangeNorm = formatNoteRange(p.chapter, span);
    await storage.setNote(n.key, n.text || '', n.imageIds || [], rangeNorm);
    filled++;
  }

  const shared = await storage.getAllSharedNotes().catch(() => []);
  for (const n of (shared || [])) {
    if (!n || n.range) continue;
    const firstKey = (n.verseKeys || n.keys || [])[0];
    if (!firstKey) { blank++; continue; }
    const p = bible.parseKey(firstKey);
    if (!p || !p.chapter) { blank++; continue; }
    const span = extractLeadingRange(n.text || n.body || n.note || '', p.chapter);
    if (!span) { blank++; continue; }
    const conflict = await findRangeConflict(p.bookId, p.chapter, span, { sharedId: n.id });
    if (conflict) { skipped++; continue; }
    n.range = formatNoteRange(p.chapter, span);
    await storage.saveSharedNote(n);
    filled++;
  }

  try { localStorage.setItem(FLAG, 'yes'); } catch (_) {}
  if (filled || blank || skipped) {
    const parts = [];
    parts.push('Ranges filled from ' + filled + ' note' + (filled === 1 ? '' : 's'));
    parts.push(blank + ' left blank');
    if (skipped) parts.push(skipped + ' skipped (overlap)');
    showAppStatus(parts.join('; ') + '.', 'ok');
  }
  if (filled && currentBookId && currentChapter) {
    try { await renderChapter(currentBookId, currentChapter, { preserveScroll: true }); } catch (_) {}
  }
}

// Accepts 17:1, 17:1-2, 1-2, and half verses: 25a, 1:25b, 2-6a, 6b-11, 1:6b-1:11.
function parseNoteRange(raw, chapter) {
  const t = String(raw || '').trim().replace(/[–—]/g, '-').toLowerCase();
  if (!t) return null;
  const P = '(?:(\\d+)\\s*:\\s*)?(\\d+)\\s*([a-d])?';
  let m = t.match(new RegExp('^' + P + '\\s*-\\s*' + P + '$'));
  if (m) {
    const ch = m[1] ? +m[1] : chapter;
    const ch2 = m[4] ? +m[4] : ch;
    if (ch !== chapter || ch2 !== chapter) return null;
    const a = +m[2], b = +m[5];
    const sp = m[3] || '', ep = m[6] || '';
    if (a < 1 || b < a) return null;
    if (a === b && sp && ep && ep < sp) return null;
    return { start: a, end: b, startPart: sp, endPart: ep };
  }
  m = t.match(new RegExp('^' + P + '$'));
  if (m) {
    const ch = m[1] ? +m[1] : chapter;
    if (ch !== chapter) return null;
    const v = +m[2];
    if (v < 1) return null;
    const part = m[3] || '';
    return { start: v, end: v, startPart: part, endPart: part };
  }
  return null;
}

function formatNoteRange(chapter, span) {
  if (!span) return '';
  const sp = span.startPart || '';
  const ep = span.endPart || '';
  if (span.start === span.end && sp === ep) return chapter + ':' + span.start + sp;
  return chapter + ':' + span.start + sp + '-' + span.end + ep;
}

// Positions with room for parts, so 25a and 25b do not overlap but 25 overlaps both.
function noteSpanOrds(span) {
  return {
    a: verseOrd({ v: span.start, part: span.startPart || '' }, false),
    b: verseOrd({ v: span.end, part: span.endPart || '' }, true)
  };
}

async function findRangeConflict(bookId, chapter, span, exclude) {
  const notes = await storage.getAllNotes().catch(() => []);
  const shared = await storage.getAllSharedNotes().catch(() => []);
  const mine = noteSpanOrds(span);
  const check = (rangeStr, label, isSelf) => {
    if (isSelf || !rangeStr) return null;
    const other = parseNoteRange(rangeStr, chapter);
    if (!other) return null;
    const o = noteSpanOrds(other);
    if (mine.a <= o.b && o.a <= mine.b) return { label };
    return null;
  };
  for (const n of notes) {
    if (!n || !n.key || !n.range) continue;
    const p = bible.parseKey(n.key);
    if (p.bookId !== bookId || p.chapter !== chapter) continue;
    const isSelf = exclude && exclude.privateKey && n.key === exclude.privateKey;
    const hit = check(n.range, (n.range), isSelf);
    if (hit) return hit;
  }
  for (const n of shared) {
    if (!n || !n.range) continue;
    const isSelf = exclude && exclude.sharedId && n.id === exclude.sharedId;
    const hit = check(n.range, n.range, isSelf);
    if (hit) return hit;
  }
  return null;
}

async function openNote(key, place) {
  const { bookId, chapter, verse } = bible.parseKey(key);
  const refLabel = `${bookId.toUpperCase()} ${chapter}:${verse}`;

  // Prefer shared note that includes this verse; else private per-verse note
  let shared = await storage.findSharedNoteForVerse(key);
  let privateRec = await storage.getNoteRecord(key);
  let privateText = privateRec ? (privateRec.text || '') : '';
  let mode = shared ? 'shared' : 'private';
  let text = shared ? (shared.text || '') : privateText;
  let workingImageIds = shared
    ? (Array.isArray(shared.imageIds) ? shared.imageIds.slice() : [])
    : (privateRec && Array.isArray(privateRec.imageIds) ? privateRec.imageIds.slice() : []);
  const initialRange = shared ? (shared.range || '') : (privateRec && privateRec.range ? privateRec.range : '');

  function linkedListHtml(note) {
    if (!note || !note.verseKeys || !note.verseKeys.length) return '<p style="color:var(--text-dim);font-size:0.9em">No other verses linked.</p>';
    return '<ul style="list-style:none;margin:0.4rem 0 0;padding:0">' +
      note.verseKeys.map(k => {
        const p = bible.parseKey(k);
        const label = `${p.bookId.toUpperCase()} ${p.chapter}:${p.verse}`;
        const isCurrent = k === key;
        return `<li style="display:flex;align-items:center;justify-content:space-between;padding:0.45rem 0;border-bottom:1px solid var(--border);min-height:44px">
          <span>${label}${isCurrent ? ' (this verse)' : ''}</span>
          ${isCurrent ? '' : `<button type="button" data-unlink="${k}" style="min-height:40px;min-width:auto;padding:0.3rem 0.6rem;color:var(--danger);font-size:0.9rem">Unlink</button>`}
        </li>`;
      }).join('') + '</ul>';
  }

  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">Note – ${refLabel}</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      <p id="note-mode" style="font-size:0.9em;color:var(--text-dim);margin-bottom:0.6rem">
        ${mode === 'shared'
          ? 'Shared note — edits apply to all linked verses.'
          : 'Private note for this verse only. Link more verses to share one note.'}
      </p>
      ${activeMapSession ? '<button type="button" id="note-show-map" style="width:100%;margin:0 0 0.4rem;min-height:44px">Show map</button>' : ''}
      <button type="button" id="note-chapter-summary" class="hop-gold" style="width:100%;margin:0 0 0.7rem;min-height:52px;background:#f4c430;color:#111;font-weight:800">Chapter summary</button>
      <label style="display:block;margin:0 0 0.25rem;font-size:0.9em;color:var(--text-dim)">Range (optional — blank while researching)</label>
      <input type="text" id="note-range" class="search-box" placeholder="17:1 or 17:1-2" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="${escapeHtml(initialRange)}" style="width:100%;margin-bottom:0.6rem">
      <textarea class="note-input" id="note-text" placeholder="Your notes stay on this device only…" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">${escapeHtml(text)}</textarea>
      ${noteImagesMarkup()}

      <div style="margin-top:0.9rem;padding-top:0.7rem;border-top:1px solid var(--border)">
        <strong style="font-size:0.95em">Linked verses</strong>
        <div id="linked-list">${linkedListHtml(shared)}</div>
        <label style="display:block;margin-top:0.7rem;font-size:0.9em;color:var(--text-dim)">
          Add verse references (e.g. gen.1.3 or Genesis 1:3 — one per line)
        </label>
        <textarea id="link-refs" rows="3" placeholder="gen.1.3&#10;Genesis 1:5"
          style="width:100%;margin-top:0.35rem;padding:0.6rem;font-size:1rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text)"></textarea>
        <button type="button" id="add-links" style="width:100%;margin-top:0.5rem;min-height:48px">Add links</button>
      </div>

      <button type="button" id="save-note" style="width:100%;margin-top:1rem;min-height:52px;background:var(--accent);color:#111;font-weight:600">Save Note</button>
      <button type="button" id="note-print-chapter" style="width:100%;margin-top:0.45rem;min-height:52px">Print this chapter’s notes</button>
      <button type="button" id="note-copy-chapter" style="width:100%;margin-top:0.45rem;min-height:52px">Copy this chapter’s notes</button>
      ${shared ? `<button type="button" id="unlink-this" style="width:100%;margin-top:0.45rem;min-height:48px;color:var(--danger)">Unlink this verse from shared note</button>
      <button type="button" id="delete-shared" style="width:100%;margin-top:0.45rem;min-height:48px;color:var(--danger)">Delete shared note entirely</button>` : ''}
      <button type="button" id="cancel-note" style="width:100%;margin-top:0.45rem;min-height:48px">Cancel</button>
    </div>
  `);

  const noteImgs = mountNoteImages(overlay, workingImageIds);
  const noteBox = $('#note-text', overlay);
  if (noteBox) {
    noteBox.addEventListener('keydown', (e) => e.stopPropagation());
    noteBox.addEventListener('keyup', (e) => e.stopPropagation());
    noteBox.addEventListener('input', (e) => {
      e.stopPropagation();
      growSummaryBox(noteBox);
    });
    growSummaryBox(noteBox);
    attachChapterStudyKeyboardFix(noteBox);
  }
  const close = () => closeOverlay(overlay);
  const chapterTitle = chapterTitleFromKey(key);
  const noteMapBtn = $('#note-show-map', overlay);
  if (noteMapBtn) noteMapBtn.onclick = () => restoreActiveMap();
  const summaryBtn = $('#note-chapter-summary', overlay);
  if (summaryBtn) {
    const hopHere = summaryHop && chapterTitle && String(summaryHop.title || '').toLowerCase() === chapterTitle.toLowerCase() && summaryHop.summaryPlace;
    summaryBtn.textContent = hopHere
      ? ('Back to chapter summary · ' + chapterTitle)
      : ('Chapter summary · ' + (chapterTitle || 'this chapter'));
    summaryBtn.onclick = () => openSummaryFromVerseNote();
  }
  async function saveOpenNote() {
    const body = $('#note-text', overlay).value || '';
    const imgs = noteImgs.getIds();
    const rangeRaw = ($('#note-range', overlay).value || '').trim();
    let rangeNorm = '';
    let span = null;
    if (rangeRaw) {
      span = parseNoteRange(rangeRaw, chapter);
      if (!span) {
        alert('Could not read that range. Use 17:1 or 17:1-2 (or just 1-2). For part of a verse add a or b: 17:1a, 17:1b-3.');
        return false;
      }
      const conflict = await findRangeConflict(bookId, chapter, span, { privateKey: shared ? null : key, sharedId: shared ? shared.id : null });
      if (conflict) {
        alert('Overlaps note on ' + conflict.label + '. Change the Range, clear it, or adjust the other note first. Your text is still here.');
        return false;
      }
      rangeNorm = formatNoteRange(chapter, span);
    }
    if (shared) {
      shared.text = body;
      shared.imageIds = imgs;
      shared.range = rangeNorm;
      if (!shared.verseKeys.includes(key)) shared.verseKeys.push(key);
      await storage.saveSharedNote(shared);
      await storage.setNote(key, '', []);
    } else {
      await storage.setNote(key, body, imgs, rangeNorm);
    }
    await paintVerseNoteState(key);
    return true;
  }
  async function openSummaryFromVerseNote() {
    if (!chapterTitle) {
      showAppStatus('This verse has no chapter.', 'fail');
      return;
    }
    const versePlace = captureVerseNotePlace(overlay, key);
    let ok = false;
    try { ok = await saveOpenNote(); }
    catch (_) { alert('Could not save the note.'); return; }
    if (!ok) return;
    const same = summaryHop && String(summaryHop.title || '').toLowerCase() === chapterTitle.toLowerCase();
    summaryHop = {
      title: chapterTitle,
      from: 'verse',
      versePlace,
      notesPlace: same ? summaryHop.notesPlace : null,
      summaryPlace: same ? summaryHop.summaryPlace : null,
      summaryId: same ? summaryHop.summaryId : null
    };
    closeOverlay(overlay);
    await openChapterSummaryAt(chapterTitle, summaryHop.summaryPlace);
  }
  $('#note-print-chapter', overlay).onclick = () => runPrint(pageChapterNotes());
  $('#note-copy-chapter', overlay).onclick = () => runCopy(pageChapterNotes());
  $('.close', overlay).onclick = close;
  $('#cancel-note', overlay).onclick = close;

  async function refreshLinkedUI() {
    shared = shared ? await storage.getSharedNote(shared.id) : await storage.findSharedNoteForVerse(key);
    const list = $('#linked-list', overlay);
    if (list) list.innerHTML = linkedListHtml(shared);
    // re-bind unlink buttons
    $$('[data-unlink]', overlay).forEach(btn => {
      btn.onclick = async () => {
        const k = btn.dataset.unlink;
        if (!shared) return;
        shared.verseKeys = shared.verseKeys.filter(x => x !== k);
        if (shared.verseKeys.length === 0) {
          await storage.deleteSharedNote(shared.id);
          shared = null;
        } else {
          await storage.saveSharedNote(shared);
        }
        await refreshLinkedUI();
      };
    });
  }

  $$('[data-unlink]', overlay).forEach(btn => {
    btn.onclick = async () => {
      const k = btn.dataset.unlink;
      if (!shared) return;
      shared.verseKeys = shared.verseKeys.filter(x => x !== k);
      if (shared.verseKeys.length === 0) {
        await storage.deleteSharedNote(shared.id);
        shared = null;
      } else {
        await storage.saveSharedNote(shared);
      }
      await refreshLinkedUI();
    };
  });

  $('#add-links', overlay).onclick = async () => {
    const raw = ($('#link-refs', overlay).value || '').trim();
    if (!raw) return;
    const lines = raw.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
    const keys = [];
    for (const line of lines) {
      const parsed = parseUserRef(line);
      if (parsed && parsed.key) keys.push(parsed.key);
      else {
        // try book.chapter.verse already
        const m = line.match(/^([a-z0-9]+)\.(\d+)\.(\d+)$/i);
        if (m) keys.push(`${m[1].toLowerCase()}.${m[2]}.${m[3]}`);
      }
    }
    if (!keys.length) {
      alert('Could not parse any references. Try gen.1.3 or Genesis 1:3');
      return;
    }
    // Ensure current verse is included
    if (!keys.includes(key)) keys.unshift(key);

    const body = ($('#note-text', overlay).value || '').trim();

    const imgs = noteImgs.getIds();
    if (!shared) {
      // Promote private note to shared
      shared = await storage.saveSharedNote({
        id: null,
        text: body || privateText || '',
        verseKeys: [...new Set(keys)],
        imageIds: imgs
      });
      // Clear private note for this verse to avoid dual storage confusion
      await storage.setNote(key, '', []);
    } else {
      shared.verseKeys = [...new Set([...(shared.verseKeys || []), ...keys])];
      if (body) shared.text = body;
      shared.imageIds = imgs;
      await storage.saveSharedNote(shared);
    }
    $('#link-refs', overlay).value = '';
    $('#note-mode', overlay).textContent = 'Shared note — edits apply to all linked verses.';
    await refreshLinkedUI();
  };

  $('#save-note', overlay).onclick = async () => {
    let ok = false;
    try { ok = await saveOpenNote(); }
    catch (_) { alert('Could not save the note.'); return; }
    if (!ok) return;
    closeOverlay(overlay);
    if (currentBookId) await renderChapter(currentBookId, currentChapter, { scrollToKey: key });
  };

  const unlinkThis = $('#unlink-this', overlay);
  if (unlinkThis) {
    unlinkThis.onclick = async () => {
      if (!shared) return;
      // Keep a private copy of the text on this verse
      const body = $('#note-text', overlay).value || shared.text || '';
      const imgs = noteImgs.getIds();
      shared.verseKeys = shared.verseKeys.filter(k => k !== key);
      if (shared.verseKeys.length === 0) {
        await storage.deleteSharedNote(shared.id);
      } else {
        await storage.saveSharedNote(shared);
      }
      await storage.setNote(key, body, imgs);
      closeOverlay(overlay);
      if (currentBookId) await renderChapter(currentBookId, currentChapter, { scrollToKey: key });
    };
  }

  const delShared = $('#delete-shared', overlay);
  if (delShared) {
    delShared.onclick = async () => {
      if (!shared) return;
      if (!confirm('Delete this shared note for all linked verses?')) return;
      await storage.deleteSharedNote(shared.id);
      closeOverlay(overlay);
      if (currentBookId) await renderChapter(currentBookId, currentChapter, { scrollToKey: key });
    };
  }

  function landVerseNote() {
    if (place && place.key === key) restoreVerseNotePlace(overlay, place);
    else {
      const box = $('#note-text', overlay);
      if (box) box.focus();
    }
  }
  setTimeout(landVerseNote, 60);
  if (place && place.key === key) {
    setTimeout(landVerseNote, 180);
    setTimeout(landVerseNote, 320);
  }
}


// ---------- Cross-references ----------
/* Pre-loaded high-value phrase-level TSK (always available, zero import).
   Full pack (~29k verses) remains optional via Menu → Load More Cross-References.
*/
const STARTER_TSK = {"1co.13.1":[{"a":"I speak","r":["1 Cor 13:2-3","1 Cor 12:8,16,29-30","1 Cor 14:6","2 Cor 12:4","2 Pet 2:18"]},{"a":"have not","r":["1 Cor 8:1","Matt 25:45","Rom 14:15","Gal 5:6,22","1 Tim 1:5","1 Pet 4:8"]},{"a":"as","r":["1 Cor 14:7-8"]}],"1co.13.10":[{"a":"But when that which is perfect is come, then that which is in part shall be done away.","r":["1 Cor 13:12","Isa 24:23","Isa 60:19-20","2 Cor 5:7-8","Rev 21:22-23","Rev 22:4-5"]}],"1co.13.11":[{"a":"I spake","r":["1 Cor 3:1-2","1 Cor 14:20","Eccl 11:10","Gal 4:1"]}],"1co.13.12":[{"a":"we see","r":["2 Cor 3:18","2 Cor 5:7","Phil 3:12","Jas 1:23"]},{"a":"darkly","r":["Judg 14:12-19","Ezek 17:2"]},{"a":"face","r":["Exod 33:11","Num 12:8","Matt 5:8","Matt 18:10","Rom 8:18","1 John 3:2","Rev 22:4"]},{"a":"now","r":["1 Cor 13:9-10","John 10:15"]}],"1co.13.13":[{"a":"abideth","r":["1 Cor 3:14","1 Pet 1:21","1 John 2:14,24","1 John 3:9"]},{"a":"faith","r":["Luke 8:13-15","Luke 22:32","Gal 5:6","Heb 10:35,39","Heb 11:1-7","1 John 5:1-5"]},{"a":"hope","r":["Ps 42:11","Ps 43:5","Ps 146:5","Lam 3:21-26","Rom 5:4-5","Rom 8:24-25","Rom 15:13","Col 1:5,27","1 Thess 5:8","Heb 6:11,19","1 Pet 1:21","1 John 3:3"]},{"a":"charity","r":["1 Cor 13:1-8","1 Cor 8:1,3","2 Cor 5:10,15","Gal 5:6","1 John 2:10","1 John 4:7-18"]},{"a":"the greatest","r":["1 Cor 13:8","1 Cor 14:1","1 Cor 16:14","Mark 12:29-31","Luke 10:27","Gal 5:13-22","Phil 1:9","Col 3:14","1 Tim 1:5","2 Tim 1:7","1 John 4:7-9","2 John 1:4-6"]}],"1co.13.2":[{"a":"I have the","r":["1 Cor 12:8-10,28","1 Cor 14:1,6-9","Num 24:15-24","Matt 7:22-23"]},{"a":"understand","r":["1 Cor 4:1","Matt 13:11","Rom 11:25","Rom 16:25","Eph 3:4","Eph 6:19","Col 1:26","1 Tim 3:16"]},{"a":"and though I have all","r":["1 Cor 12:9","Matt 17:20","Matt 21:21","Mark 11:22-23","Luke 17:5-6"]},{"a":"and have","r":["1 Cor 13:1,3","1 Cor 16:22","Gal 5:16,22","1 John 4:8,20-21"]},{"a":"I am","r":["1 Cor 13:3","1 Cor 7:19","1 Cor 8:4","Matt 21:19","2 Cor 12:11","Gal 6:3"]}],"1co.13.3":[{"a":"though I bestow","r":["Matt 6:1-4","Matt 23:5","Luke 18:22,28","Luke 19:8","Luke 21:3-4","John 12:43","Gal 5:26","Phil 1:15-18"]},{"a":"though I give","r":["Dan 3:16-28","Matt 7:22-23","John 13:37","John 15:13","Acts 21:13","Phil 1:20-21","Phil 2:3"]},{"a":"profiteth","r":["Isa 57:12","Jer 7:8","John 6:63","1 Tim 4:8","Heb 13:9","Jas 2:14-17"]}],"1co.13.4":[{"a":"suffereth","r":["Prov 10:12","2 Cor 6:6","Gal 5:22","Eph 4:2","Col 1:11","Col 3:12","2 Tim 2:25","2 Tim 3:10","2 Tim 4:2","Jas 3:17","1 Pet 4:8"]},{"a":"is kind","r":["Neh 9:17","Prov 19:22","Prov 31:20,26","Luke 6:35-36","Eph 4:32","Col 3:12","1 Pet 3:8","2 Pet 1:7","1 John 3:16-18","1 John 4:11"]},{"a":"envieth","r":["1 Cor 3:3","Gen 30:1","Gen 37:11","Matt 27:18","Rom 1:29","Rom 13:13","2 Cor 12:20","Gal 5:21,26","Phil 1:15","1 Tim 6:4","Titus 3:3","Jas 3:14-16","Jas 4:5","1 Pet 2:1"]},{"a":"vaunteth not itself","r":["1 Sam 25:21-22,33-34","1 Kgs 20:10-11","Ps 10:5","Prov 13:10","Prov 17:14","Prov 25:8-10","Eccl 7:8-9","Eccl 10:4","Dan 3:19-22"]},{"a":"is not","r":["1 Cor 4:6,18","1 Cor 5:2","1 Cor 8:1","Col 2:18","Phil 2:1-5"]}],"1co.13.5":[{"a":"behave","r":["1 Cor 7:36","1 Cor 11:13-16,18,21-22","1 Cor 14:33-40","Isa 3:5","Phil 4:8","2 Thess 3:7"]},{"a":"seeketh","r":["1 Cor 10:24,33","1 Cor 12:25","Rom 14:12-15","Rom 15:1-2","Gal 5:13","Gal 6:1-2","Phil 2:3-5,21","2 Tim 2:10","1 John 3:16-17"]},{"a":"is not","r":["Num 12:3","Num 16:15","Num 20:10-12","Ps 106:32-33","Prov 14:17","Matt 5:22","Mark 3:5","Jas 1:19"]},{"a":"thinketh","r":["2 Sam 10:3","Job 21:27","Jer 11:19","Jer 18:18-20","Jer 40:13-16","Matt 9:4","Luke 7:39"]}],"1co.13.6":[{"a":"Rejoiceth not","r":["1 Sam 23:19-21","2 Sam 4:10-12","Ps 10:3","Ps 119:136","Prov 14:9","Jer 9:1","Jer 13:17","Jer 20:10","Hos 4:8","Hos 7:3","Mic 7:8","Luke 19:41-42","Luke 22:5","Rom 1:32","Phil 3:18"]},{"a":"rejoiceth","r":["Exod 18:9","Josh 22:22-33","Rom 12:9","2 Cor 7:9-16","Phil 1:4,18","Phil 2:17-18","1 Thess 3:6-10","2 John 1:4","3 John 1:3"]}],"1co.13.7":[{"a":"Beareth","r":["1 Cor 13:4","Num 11:12-14","Deut 1:9","Prov 10:12","Song 8:6-7","Rom 15:1","Gal 6:2","Heb 13:13","1 Pet 2:24","1 Pet 4:8"]},{"a":"believeth","r":["Ps 119:66"]},{"a":"hopeth","r":["Luke 7:37-39,44-46","Luke 19:4-10","Rom 8:24"]},{"a":"endureth","r":["1 Cor 9:18-22","Gen 29:20","Job 13:15","Matt 10:22","2 Cor 11:8-12","2 Thess 1:4","2 Tim 2:3-10,24","2 Tim 3:11","2 Tim 4:5","Jas 1:12"]}],"1co.13.8":[{"a":"never","r":["1 Cor 13:10,13","Luke 22:32","Gal 5:6"]},{"a":"tongues","r":["1 Cor 13:1","1 Cor 12:10,28-30","1 Cor 14:39","Acts 2:4","Acts 19:6"]},{"a":"vanish","r":["Jer 49:7","Heb 8:13"]}],"1co.13.9":[{"a":"For we know in part, and we prophesy in part.","r":["1 Cor 13:12","1 Cor 2:9","1 Cor 8:2","Job 11:7-8","Job 26:14","Ps 40:5","Ps 139:6","Prov 30:4","Matt 11:27","Rom 11:34","Eph 3:8,18-19","Col 2:2-3","1 Pet 1:10-12","1 John 3:2"]}],"1jn.1.1":[{"a":"That which","r":["1 John 2:13","Prov 8:22-31","Isa 41:4","Mic 5:2","John 1:1-18","John 8:58","Rev 1:8,11,17-18","Rev 2:8"]},{"a":"which we have heard","r":["1 John 4:14","Luke 1:2","John 1:14","Acts 1:3","Acts 4:20","2 Pet 1:16-18"]},{"a":"and our","r":["Luke 24:39","John 20:27"]},{"a":"the Word","r":["1 John 5:7","John 1:14","John 5:26","Rev 19:13"]}],"1jn.1.10":[{"a":"we say","r":["1 John 1:8","Ps 130:3"]},{"a":"we make","r":["1 John 5:10","Job 24:25"]},{"a":"his word","r":["1 John 1:8","1 John 2:4","1 John 4:4","Col 3:16","2 John 1:2"]}],"1jn.1.2":[{"a":"the life","r":["1 John 5:11,20","John 1:4","John 11:25-26","John 14:6"]},{"a":"was manifested","r":["1 John 3:5,8","Rom 16:25-26","1 Tim 3:16","2 Tim 1:10","Titus 1:2"]},{"a":"and bear","r":["John 15:27","John 21:14","Acts 1:22","Acts 2:32","Acts 3:15","Acts 5:32","Acts 10:41","1 Pet 5:1"]},{"a":"shew","r":["1 John 5:20"]},{"a":"that eternal","r":["John 17:3"]},{"a":"which was","r":["Prov 8:22-30","John 1:1-2,18","John 3:13","John 7:29","John 8:38","John 16:28","John 17:5","Rom 8:3","Gal 4:4"]}],"1jn.1.3":[{"a":"which","r":["1 John 1:1","Acts 4:20"]},{"a":"declare","r":["1 John 1:5","Ps 2:7","Ps 22:22","Isa 66:19","John 17:25","Acts 13:32,41","Acts 20:27","1 Cor 15:1","Heb 2:12"]},{"a":"ye also","r":["Acts 2:42","Rom 15:27","Eph 3:6","Phil 1:7","Phil 2:1","1 Tim 6:2","Heb 3:1","1 Pet 5:1"]},{"a":"our fellowship","r":["1 John 1:7","1 John 2:23-24","John 14:20-23","John 17:3,11,21","1 Cor 1:9,30","2 Cor 13:14","Phil 2:1","Phil 3:10","Heb 3:14"]},{"a":"with his","r":["1 John 5:10-11","Col 1:13","1 Thess 1:10"]}],"1jn.1.4":[{"a":"that","r":["Isa 61:10","Hab 3:17-18","John 15:11","John 16:24","2 Cor 1:24","Eph 3:19","Phil 1:25-26","2 John 1:12"]}],"1jn.1.5":[{"a":"the message","r":["1 John 3:11","1 Cor 11:23"]},{"a":"that God","r":["Ps 27:1","Ps 36:9","Ps 84:11","Isa 60:19","John 1:4,9","John 8:12","John 9:5","John 12:35-36","1 Tim 6:16","Jas 1:17","Rev 21:23","Rev 22:5"]}],"1jn.1.6":[{"a":"If","r":["1 John 1:8,10","1 John 2:4","1 John 4:20","Matt 7:22","Jas 2:14,16,18","Rev 3:17-18"]},{"a":"fellowship","r":["1 John 1:3","Ps 5:4-6","Ps 94:20","2 Cor 6:14-16"]},{"a":"walk","r":["1 John 2:9-11","Ps 82:5","Prov 2:13","Prov 4:18-19","John 3:19-20","John 11:10","John 12:35,46"]},{"a":"we lie","r":["1 John 1:10","1 John 4:20","John 8:44-45","1 Tim 4:2"]},{"a":"do not","r":["John 3:21"]}],"1jn.1.7":[{"a":"If we","r":["1 John 2:9-10","Ps 56:13","Ps 89:15","Ps 97:11","Isa 2:5","John 12:35","Rom 13:12","Eph 5:8","2 John 1:4","3 John 1:4"]},{"a":"as","r":["1 John 1:5","Ps 104:2","1 Tim 6:16","Jas 1:17"]},{"a":"we have","r":["1 John 1:3","Amos 3:3"]},{"a":"and the","r":["1 John 2:1-2","1 John 5:6,8","Zech 13:1","John 1:29","1 Cor 6:11","Eph 1:7","Heb 9:14","1 Pet 1:19","Rev 1:5","Rev 7:14"]}],"1jn.1.8":[{"a":"say","r":["1 John 1:6,10","1 John 3:5-6","1 Kgs 8:46","2 Chr 6:36","Job 9:2","Job 14:4","Job 15:14","Job 25:4","Ps 143:2","Prov 20:9","Eccl 7:20","Isa 53:6","Isa 64:6","Jer 2:22-23","Rom 3:23","Jas 3:2"]},{"a":"we deceive","r":["1 Cor 3:18","Gal 6:3","2 Tim 3:13","Jas 1:22,26","2 Pet 2:13"]},{"a":"the truth","r":["1 John 2:4","1 Tim 6:5","2 John 1:2","3 John 1:3"]}],"1jn.1.9":[{"a":"we confess","r":["Lev 26:40-42","1 Kgs 8:47","2 Chr 6:37-38","Neh 1:6","Neh 9:2-37","Job 33:27-28","Ps 32:5","Ps 51:2-5","Prov 28:13","Dan 9:4-20","Matt 3:6","Mark 1:5","Acts 19:18"]},{"a":"he is","r":["Deut 7:9","Lam 3:23","1 Cor 1:9","1 Tim 1:15","Heb 10:23","Heb 11:11"]},{"a":"just","r":["Isa 45:21","Zech 9:9","Rom 3:26","Heb 6:10","Rev 15:3"]},{"a":"and to","r":["1 John 1:7","Ps 19:12","Ps 51:2","Jer 33:8","Ezek 36:25","Ezek 37:23","1 Cor 6:11","Eph 5:26","Titus 2:14"]}],"1jn.4.1":[{"a":"believe not","r":["Deut 13:1-5","Prov 14:15","Jer 5:31","Jer 29:8-9","Matt 7:15-16","Matt 24:4-5","Rom 16:18","2 Pet 2:1"]},{"a":"try","r":["Luke 12:57","Acts 17:11","Rom 16:19","1 Cor 14:29","1 Thess 5:21","Rev 2:2"]},{"a":"many","r":["1 John 2:18","Matt 24:5,23-26","Mark 13:21","Luke 21:8","Acts 20:29","1 Tim 4:1","2 Tim 3:13","2 Pet 2:1","2 John 1:7"]}],"1jn.4.10":[{"a":"Herein","r":["1 John 4:8-9","1 John 3:1"]},{"a":"not","r":["1 John 4:19","Deut 7:7-8","John 15:16","Rom 5:8-10","Rom 8:29-30","2 Cor 5:19-21","Eph 2:4-5","Titus 3:3-5"]},{"a":"and sent","r":["1 John 2:2","Dan 9:24","Rom 3:25-26","1 Pet 2:24","1 Pet 3:18"]}],"1jn.4.11":[{"a":"Beloved, if God so loved us, we ought also to love one another.","r":["1 John 3:16-17,23","Matt 18:32-33","Luke 10:37","John 13:34","John 15:12-13","2 Cor 8:8-9","Eph 4:31-32","Eph 5:1-2","Col 3:13"]}],"1jn.4.12":[{"a":"seen","r":["1 John 4:20","Gen 32:30","Exod 33:20","Num 12:8","John 1:18","1 Tim 1:17","1 Tim 6:16","Heb 11:27"]},{"a":"love one","r":["1 John 4:6","1 John 3:24"]},{"a":"and his","r":["1 John 4:17-18","1 John 2:5","1 Cor 13:13"]}],"1jn.4.13":[{"a":"Hereby know we that we dwell in him, and he in us, because he hath given us of his Spirit.","r":["1 John 4:15-16","1 John 3:24","John 14:20-26","Rom 8:9-17","1 Cor 2:12","1 Cor 3:16-17","1 Cor 6:19","Gal 5:22-25","Eph 2:20-22"]}],"1jn.4.14":[{"a":"we have","r":["1 John 1:1-3","1 John 5:9","John 1:14","John 3:11,32","John 5:39","John 15:26-27","Acts 18:5","1 Pet 5:12"]},{"a":"the Father","r":["1 John 4:10","John 3:34","John 5:36-37","John 10:36"]},{"a":"the Saviour","r":["1 John 2:1-2","John 1:29","John 3:16-17","John 4:42","John 12:47"]}],"1jn.4.15":[{"a":"confess","r":["1 John 4:2","1 John 5:1,5","Matt 10:32","Luke 12:8","Rom 10:9","Phil 2:11","2 John 1:7"]},{"a":"God dwelleth","r":["1 John 4:12","1 John 3:24"]}],"1jn.4.16":[{"a":"we","r":["1 John 4:9-10","1 John 3:1,16","Ps 18:1-3","Ps 31:19","Ps 36:7-9","Isa 64:4","1 Cor 2:9"]},{"a":"God is love","r":["1 John 4:8,12-13"]},{"a":"and he","r":["1 John 4:12","1 John 3:24"]}],"1jn.4.17":[{"a":"made","r":["1 John 4:12","1 John 2:5","Jas 2:22"]},{"a":"we may","r":["1 John 2:28","1 John 3:19-21","Jas 2:13"]},{"a":"the day","r":["Matt 10:15","Matt 11:22,24","Matt 12:36","2 Pet 2:9","2 Pet 3:7"]},{"a":"as","r":["1 John 3:3","Matt 10:25","John 15:20","Rom 8:29","Heb 12:2-3","1 Pet 3:16-18","1 Pet 4:1-3,13-14"]}],"1jn.4.18":[{"a":"is no","r":["Luke 1:74-75","Rom 8:15","2 Tim 1:7","Heb 12:28"]},{"a":"fear hath","r":["Job 15:21","Ps 73:19","Ps 88:15-16","Ps 119:120","Jas 2:19"]},{"a":"He that","r":["1 John 4:12"]}],"1jn.4.19":[{"a":"We love him, because he first loved us.","r":["1 John 4:10","Luke 7:47","John 3:16","John 15:16","2 Cor 5:14-15","Gal 5:22","Eph 2:3-5","Titus 3:3-5"]}],"1jn.4.2":[{"a":"Every","r":["1 John 5:1","John 16:13-15","1 Cor 12:3"]},{"a":"come","r":["1 John 4:3","John 1:14","1 Tim 3:16"]}],"1jn.4.20":[{"a":"a man","r":["1 John 2:4","1 John 3:17"]},{"a":"not","r":["1 John 4:12"]}],"1jn.4.21":[{"a":"And this commandment have we from him, That he who loveth God love his brother also.","r":["1 John 4:11","1 John 3:11,14,18,23","Lev 19:18","Matt 22:37-39","Mark 12:29-33","Luke 10:37","John 13:34-35","John 15:12","Rom 12:9-10","Rom 13:9-10","Gal 5:6,14","1 Thess 4:9","1 Pet 3:8","1 Pet 4:8"]}],"1jn.4.3":[{"a":"and this","r":["1 John 2:18,22","2 Thess 2:7-8","2 John 1:7"]}],"1jn.4.4":[{"a":"are","r":["1 John 4:6,16","1 John 3:9-10","1 John 5:19"]},{"a":"and have","r":["1 John 2:13","1 John 5:4","Rom 8:37","Eph 6:10,13","Rev 12:11"]},{"a":"greater","r":["1 John 4:13,16","1 John 3:24","John 10:28-30","John 14:17-23","John 17:23","Rom 8:10-11","1 Cor 6:13","2 Cor 6:16","Eph 3:17"]},{"a":"than","r":["1 John 5:19","John 12:31","John 14:30","John 16:11","1 Cor 2:12","2 Cor 4:4","Eph 2:2","Eph 6:12"]}],"1jn.4.5":[{"a":"are","r":["Ps 17:4","Luke 16:8","John 3:31","John 7:6-7","John 8:23","John 15:19-20","John 17:14,16","Rev 12:9"]},{"a":"and","r":["Isa 30:10-11","Jer 5:31","Jer 29:8","Mic 2:11","John 15:19","John 17:14","2 Tim 4:3","2 Pet 2:2-3"]}],"1jn.4.6":[{"a":"We are","r":["1 John 4:4","Mic 3:8","Rom 1:1","1 Cor 2:12-14","2 Pet 3:2","Jude 1:17"]},{"a":"he that knoweth","r":["1 John 4:8","Luke 10:22","John 8:19,45-50","John 10:27","John 13:20","John 18:37","John 20:21","1 Cor 14:37","2 Cor 10:7","2 Thess 1:8"]},{"a":"Hereby","r":["1 John 4:1","Isa 8:20"]},{"a":"the spirit of truth","r":["John 14:17","John 15:26"]},{"a":"and","r":["Isa 29:10","Hos 4:12","Mic 2:11","Rom 11:8","2 Thess 2:9-11"]}],"1jn.4.7":[{"a":"let","r":["1 John 4:20-21","1 John 2:10","1 John 3:10-23","1 John 5:1"]},{"a":"love is","r":["1 John 4:8","Deut 30:6","Gal 5:22","1 Thess 4:9-10","2 Tim 1:7","1 Pet 1:22"]},{"a":"every","r":["1 John 4:12","1 John 2:29","1 John 3:14","1 John 5:1"]},{"a":"and knoweth","r":["John 17:3","2 Cor 4:6","Gal 4:9"]}],"1jn.4.8":[{"a":"knoweth","r":["1 John 2:4,9","1 John 3:6","John 8:54-55"]},{"a":"God is","r":["1 John 1:5","Exod 34:6-7","Ps 86:5,15","2 Cor 13:11","Eph 2:4","Heb 12:29"]}],"1jn.4.9":[{"a":"was","r":["1 John 3:16","John 3:16","Rom 5:8-10","Rom 8:32"]},{"a":"God sent","r":["1 John 4:10","Luke 4:18","John 5:23","John 6:29","John 8:29,42"]},{"a":"only","r":["Ps 2:7","Mark 12:6","John 1:14-18","John 3:18","Heb 1:5"]},{"a":"we","r":["1 John 5:11","John 6:51,57","John 10:10,28-30","John 11:25-26","John 14:6","Col 3:3-4"]}],"1jn.5.1":[{"a":"believeth","r":["1 John 2:22-23","1 John 4:2,14-15","Matt 16:16","John 1:12-13","John 6:69","Acts 8:37","Rom 10:9-10"]},{"a":"is born","r":["1 John 5:4","1 John 2:29","1 John 3:9","1 John 4:7"]},{"a":"and every","r":["1 John 2:10","1 John 3:14,17","1 John 4:20","John 15:23","Jas 1:18","1 Pet 1:3,22-23"]}],"1jn.5.10":[{"a":"that believeth on","r":["1 John 5:1","John 3:16"]},{"a":"hath the","r":["Ps 25:14","Prov 3:32","Rom 8:16","Gal 4:6","Col 3:3","2 Pet 1:19","Rev 2:17,28"]},{"a":"hath made","r":["1 John 1:10","Num 23:19","Job 24:25","Isa 53:1","Jer 15:18","John 3:33","John 5:38","Heb 3:12"]}],"1jn.5.11":[{"a":"this","r":["1 John 5:7,10","John 1:19,32-34","John 8:13-14","John 19:35","3 John 1:12","Rev 1:2"]},{"a":"God","r":["1 John 5:13","1 John 2:25","Matt 25:46","John 3:15-16,36","John 4:4,36","John 6:40,47,68","John 10:28","John 12:50","John 17:2-3","Rom 5:21","Rom 6:23","1 Tim 1:16","Titus 1:2","Jude 1:21"]},{"a":"this","r":["1 John 5:12,20","1 John 1:1-3","1 John 4:9","John 1:4","John 5:21,26","John 11:25-26","John 14:6","Col 3:3-4","Rev 22:1"]}],"1jn.5.12":[{"a":"that hath the","r":["1 John 2:23-24","John 1:12","John 3:36","John 5:24","1 Cor 1:30","Gal 2:20","Heb 3:14","2 John 1:9"]},{"a":"and he","r":["Mark 16:16","John 3:36"]}],"1jn.5.13":[{"a":"have I","r":["1 John 1:4","1 John 2:1,13-14,21,26","John 20:31","John 21:24","1 Pet 5:12"]},{"a":"believe","r":["1 John 3:23","John 1:12","John 2:23","John 3:18","Acts 3:16","Acts 4:12","1 Tim 1:15-16"]},{"a":"ye may know","r":["1 John 5:10","1 John 1:1-2","Rom 8:15-17","2 Cor 5:1","Gal 4:6","2 Pet 1:10-11"]}],"1jn.5.14":[{"a":"this","r":["1 John 3:21","Eph 3:12","Heb 3:6,14","Heb 10:35"]},{"a":"if","r":["1 John 3:22","Jer 29:12-13","Jer 33:3","Matt 7:7-11","Matt 21:22","John 14:13","John 15:7","John 16:24","Jas 1:5-6","Jas 4:3","Jas 5:16"]},{"a":"he","r":["Job 34:28","Ps 31:22","Ps 34:17","Ps 69:33","Prov 15:29","John 9:31","John 11:42"]}],"1jn.5.15":[{"a":"if","r":["Prov 15:29","Jer 15:12-13"]},{"a":"we know","r":["Mark 11:24","Luke 11:9-10"]}],"1jn.5.16":[{"a":"he shall ask","r":["Gen 20:7,17","Exod 32:10-14,31-32","Exod 34:9","Num 12:13","Num 14:11-21","Deut 9:18-20","2 Chr 30:18-20","Job 42:7-9","Ps 106:23","Ezek 22:30","Amos 7:1-3","Jas 5:14-15"]},{"a":"There","r":["Num 15:30","Num 16:26-32","1 Sam 2:25","Jer 15:1-2","Matt 12:31-32","Mark 3:28-30","Luke 12:10","2 Tim 4:14","Heb 6:4-6","Heb 10:26-31","2 Pet 2:20-22"]},{"a":"I do not","r":["Jer 7:16","Jer 11:14","Jer 14:11","Jer 18:18-21","John 17:9"]}],"1jn.5.17":[{"a":"all","r":["1 John 3:4","Deut 5:32","Deut 12:32"]},{"a":"and","r":["1 John 5:16","Isa 1:18","Ezek 18:26-32","Rom 5:20-21","Jas 1:15","Jas 4:7-10"]}],"1jn.5.18":[{"a":"whosoever","r":["1 John 5:1,4","1 John 2:29","1 John 3:9","1 John 4:6","John 1:13","John 3:2-5","Jas 1:18","1 Pet 1:23"]},{"a":"keepeth","r":["1 John 5:21","1 John 3:3","Ps 17:4","Ps 18:23","Ps 39:1","Ps 119:101","Prov 4:23","John 15:4,7,9","Acts 11:23","Jas 1:27","Jude 1:21,24","Rev 2:13","Rev 3:8-10"]},{"a":"wicked","r":["1 John 2:13-14","1 John 3:12"]}],"1jn.5.19":[{"a":"we know","r":["1 John 5:10,13,20","1 John 3:14,24","1 John 4:4-6","Rom 8:16","2 Cor 1:12","2 Cor 5:1","2 Tim 1:12"]},{"a":"and the","r":["1 John 4:4-5","John 15:18-19","Rom 1:28-32","Rom 3:9-18","Gal 1:4","Titus 3:3","Jas 4:4"]},{"a":"in wickedness","r":["1 John 5:18","John 12:31","John 14:30","John 16:11","2 Cor 4:4","Eph 2:2","Rev 12:9","Rev 13:7-8","Rev 20:3,7-8"]}],"1jn.5.2":[{"a":"By this we know that we love the children of God, when we love God, and keep his commandments.","r":["1 John 3:22-24","1 John 4:21","John 13:34-35","John 15:17"]}],"1jn.5.20":[{"a":"we know","r":["1 John 5:1","1 John 4:2,14"]},{"a":"and hath","r":["Matt 13:11","Luke 21:15","Luke 24:45","John 17:3,14,25","1 Cor 1:30","2 Cor 4:6","Eph 1:17-19","Eph 3:18","Col 2:2-3"]},{"a":"him that","r":["John 14:6","John 17:3","Rev 3:7,14","Rev 6:10","Rev 15:3","Rev 19:11"]},{"a":"and we","r":["1 John 2:6,24","1 John 4:16","John 10:30","John 14:20,23","John 15:4","John 17:20-23","2 Cor 5:17","Phil 3:9"]},{"a":"This is","r":["1 John 5:11-13","1 John 1:1-3","Isa 9:6","Isa 44:6","Isa 45:14-15,21-25","Isa 54:5","Jer 10:10","Jer 23:6","John 1:1-3","John 14:9","John 20:28","Acts 20:28","Rom 9:5","1 Tim 3:16","Titus 2:13","Heb 1:8"]}],"1jn.5.21":[{"a":"Little","r":["1 John 2:1"]},{"a":"keep","r":["Exod 20:3-4","1 Cor 10:7,14","2 Cor 6:16-17","Rev 9:20","Rev 13:14-15","Rev 14:11"]},{"a":"Amen","r":["Matt 6:13"]}],"1jn.5.3":[{"a":"this","r":["Exod 20:6","Deut 5:10","Deut 7:9","Deut 10:12-13","Dan 9:4","Matt 12:47-50","John 14:15","John 14:21-24","John 15:10,14","2 John 1:6"]},{"a":"and","r":["Ps 19:7-11","Ps 119:45,47-48,103-104,127-128,140","Prov 3:17","Mic 6:8","Matt 11:28-30","Rom 7:12,22","Heb 8:10"]}],"1jn.5.4":[{"a":"whatsoever","r":["1 John 5:1","1 John 3:9"]},{"a":"overcometh","r":["1 John 5:5","1 John 2:13-17","1 John 4:4","John 16:33","Rom 8:35-37","1 Cor 15:57","Rev 2:7,11,17,26","Rev 3:5,12,21","Rev 12:11","Rev 15:2"]}],"1jn.5.5":[{"a":"but","r":["1 John 5:1","1 John 4:15"]}],"1jn.5.6":[{"a":"is he","r":["John 19:34-35"]},{"a":"by water and","r":["Isa 45:3-4","Ezek 36:25","John 1:31-33","John 3:5","John 4:10,14","John 7:38-39","Acts 8:36","Eph 5:25-27","Titus 3:5","1 Pet 3:21"]},{"a":"blood","r":["1 John 1:7","1 John 4:10","Lev 17:11","Zech 9:11","Matt 26:28","Mark 14:24","Luke 22:20","John 6:55","Rom 3:25","Eph 1:7","Col 1:4","Heb 9:7,14","Heb 10:29","Heb 12:24","Heb 13:20","1 Pet 1:2","Rev 1:5","Rev 5:9","Rev 7:14"]},{"a":"the Spirit that","r":["1 John 5:7-8","John 14:17","John 15:26","1 Tim 3:16"]},{"a":"is truth","r":["John 14:6","John 16:13"]}],"1jn.5.7":[{"a":"bear","r":["1 John 5:10-11","John 8:13-14"]},{"a":"The Father","r":["Ps 33:6","Isa 48:16-17","Isa 61:1","Matt 3:16-17","Matt 17:5","Matt 28:19","John 5:26","John 8:18,54","John 10:37-38","John 12:28","1 Cor 12:4-6","2 Cor 13:14","Rev 1:4-5"]},{"a":"the Word","r":["1 John 1:1","John 1:1,32-34","Heb 4:12-13","Rev 19:13"]},{"a":"the Holy","r":["1 John 5:6","Matt 3:16","John 1:33","Acts 2:33","Acts 5:32","Heb 2:3-4"]},{"a":"and these","r":["Deut 6:4","Matt 28:19","John 10:30"]}],"1jn.5.8":[{"a":"the spirit","r":["1 John 5:6","Matt 26:26-28","Matt 28:19","John 15:26","Rom 8:16","Heb 6:4"]},{"a":"the water","r":["Acts 2:2-4","2 Cor 1:22"]},{"a":"the blood","r":["Heb 13:12","1 Pet 3:21"]},{"a":"and these","r":["Mark 14:56","Acts 15:15"]}],"1jn.5.9":[{"a":"we","r":["1 John 5:10","John 3:32-33","John 5:31-36,39","John 8:17-19","John 10:38","Acts 5:32","Acts 17:31","Heb 2:4","Heb 6:18"]},{"a":"for","r":["Matt 3:16-17","Matt 17:5"]}],"eph.2.1":[{"a":"you","r":["Eph 2:5-6","Eph 1:19-20","John 5:25","John 10:10","John 11:25-26","John 14:6","Rom 8:2","1 Cor 15:45","Col 2:13","Col 3:1-4"]},{"a":"dead","r":["Eph 2:5","Eph 4:18","Eph 5:14","Matt 8:22","Luke 15:24,32","John 5:21","2 Cor 5:14","1 Tim 5:6","1 John 3:14","Rev 3:1"]}],"eph.2.10":[{"a":"we are","r":["Deut 32:6","Ps 100:3","Ps 138:8","Isa 19:25","Isa 29:23","Isa 43:21","Isa 44:21","Isa 60:21","Isa 61:3","Jer 31:33","Jer 32:39-40","John 3:3-6,21","1 Cor 3:9","2 Cor 5:5,17","Phil 1:6","Phil 2:13","Heb 13:21"]},{"a":"created","r":["Eph 4:24","Ps 51:10","2 Cor 5:17","Gal 6:15","Col 3:10"]},{"a":"good","r":["Matt 5:16","Acts 9:36","2 Cor 9:8","Col 1:10","2 Thess 2:17","1 Tim 2:10","1 Tim 5:10,25","1 Tim 6:18","2 Tim 2:21","2 Tim 3:17","Titus 2:7,14","Titus 3:1,8,14","Heb 10:24","Heb 13:21","1 Pet 2:12"]},{"a":"which","r":["Eph 1:4","Rom 8:29"]},{"a":"walk","r":["Eph 2:2","Eph 4:1","Deut 5:33","Ps 81:13","Ps 119:3","Isa 2:3-5","Acts 9:31","Rom 8:1","1 John 1:7","1 John 2:6"]}],"eph.2.11":[{"a":"remember","r":["Eph 5:8","Deut 5:15","Deut 8:2","Deut 9:7","Deut 15:15","Deut 16:12","Isa 51:1-2","Ezek 16:61-63","Ezek 20:43","Ezek 36:31","1 Cor 6:11","1 Cor 12:2","Gal 4:8-9"]},{"a":"Gentiles","r":["Rom 2:29","Gal 2:15","Gal 6:12","Col 1:21","Col 2:13"]},{"a":"Uncircumcision","r":["1 Sam 17:26,36","Jer 9:25-26","Phil 3:3","Col 3:11"]},{"a":"made","r":["Col 2:11"]}],"eph.2.12":[{"a":"without","r":["John 10:16","John 15:5","Col 1:21"]},{"a":"aliens","r":["Eph 4:18","Ezra 4:3","Isa 61:5","Ezek 13:9","Heb 11:34"]},{"a":"the covenants","r":["Gen 15:18","Gen 17:7-9","Exod 24:3-11","Num 18:19","Ps 89:3-18","Jer 31:31-34","Jer 33:20-26","Ezek 37:26","Luke 1:72","Acts 3:25","Rom 9:4-5,8","Gal 3:16-17"]},{"a":"having","r":["Jer 14:8","Jer 17:13","John 4:22","Acts 28:20","Col 1:5,27","1 Thess 4:13","2 Thess 2:16","1 Tim 1:1","Heb 6:18","1 Pet 1:3,21","1 Pet 3:15","1 John 3:3"]},{"a":"without","r":["2 Chr 15:3","Isa 44:6","Isa 45:20","Hos 3:4","Acts 14:15-16","Rom 1:28-32","1 Cor 8:4-6","1 Cor 10:19-20","Gal 4:8","1 Thess 4:5"]}],"eph.2.13":[{"a":"in","r":["Rom 8:1","1 Cor 1:30","2 Cor 5:17","Gal 3:28"]},{"a":"were","r":["Eph 2:12,17,19-22","Eph 3:5-8","Ps 22:7","Ps 73:27","Isa 11:10","Isa 24:15-16","Isa 43:6","Isa 49:12","Isa 57:19","Isa 60:4,9","Isa 66:19","Jer 16:19","Acts 2:39","Acts 15:14","Acts 22:21","Acts 26:18","Rom 15:8-12"]},{"a":"are","r":["Eph 2:16","Eph 1:7","Rom 3:23-30","Rom 5:9-10","1 Cor 6:11","2 Cor 5:20-21","Col 1:13-14,21-22","Heb 9:18","1 Pet 1:18-19","1 Pet 3:18","Rev 5:9"]}],"eph.2.14":[{"a":"our","r":["Isa 9:6-7","Ezek 34:24-25","Mic 5:5","Zech 6:13","Luke 1:79","Luke 2:14","John 16:33","Acts 10:36","Rom 5:1","Col 1:20","Heb 7:2","Heb 13:20"]},{"a":"both","r":["Eph 2:15","Eph 3:15","Eph 4:16","Isa 19:24-25","Ezek 37:19-20","John 10:16","John 11:52","1 Cor 12:12","Gal 3:28","Col 3:11"]},{"a":"the middle","r":["Esth 3:8","Acts 10:28","Col 2:10-14,20"]}],"eph.2.15":[{"a":"in his","r":["Col 1:22","Heb 10:19-22"]},{"a":"the law","r":["Gal 3:10","Col 2:14,20","Heb 7:16","Heb 8:13","Heb 9:9-10,23","Heb 10:1-10"]},{"a":"one","r":["Eph 4:16","2 Cor 5:17","Gal 6:15","Col 3:10"]}],"eph.2.16":[{"a":"reconcile","r":["Rom 5:10","2 Cor 5:18-21","Col 1:21-22"]},{"a":"having","r":["Eph 2:15","Rom 6:6","Rom 8:3,7","Gal 2:20","Col 2:14","1 Pet 4:1-2"]}],"eph.2.17":[{"a":"and preached","r":["Ps 85:10","Isa 27:5","Isa 52:7","Isa 57:19-21","Zech 9:10","Matt 10:13","Luke 2:14","Luke 15:5-6","Acts 2:39","Acts 10:36","Rom 5:1","2 Cor 5:20"]},{"a":"that","r":["Eph 2:13-14","Deut 4:7","Ps 75:1","Ps 76:1-2","Ps 147:19-20","Ps 148:14","Luke 10:9-11"]}],"eph.2.18":[{"a":"through","r":["Eph 3:12","John 10:7,9","John 14:6","Rom 5:2","Heb 4:15-16","Heb 7:19","Heb 10:19-20","1 Pet 1:21","1 Pet 3:18","1 John 2:1-2"]},{"a":"by","r":["Eph 4:4","Eph 6:18","Zech 12:10","Rom 8:15,26-27","1 Cor 12:13","Jude 1:20"]},{"a":"the","r":["Eph 3:14","Matt 28:19","John 4:21-23","1 Cor 8:6","Gal 4:6","Jas 3:9","1 Pet 1:17"]}],"eph.2.19":[{"a":"but","r":["Eph 3:6","Gal 3:26-28","Gal 4:26-31","Phil 3:20","Heb 12:22-24","Rev 21:12-26"]},{"a":"household","r":["Eph 3:15","Matt 10:25","Gal 6:10","1 John 3:1"]}],"eph.2.2":[{"a":"in time","r":["Eph 2:3","Eph 4:22","Job 31:7","Acts 19:35","1 Cor 6:11","Col 1:21","Col 3:7","1 Pet 4:3","1 John 5:19"]},{"a":"walked according","r":["Ps 17:14","Jer 23:10","Luke 16:8","John 7:7","John 8:23","John 15:19","Rom 12:2","1 Cor 5:10","Gal 1:4","2 Tim 4:10","Jas 1:7","Jas 4:4","1 John 2:15-17","1 John 5:4"]},{"a":"the prince","r":["Eph 6:12","John 8:44","John 12:31","John 14:30","John 16:11","1 John 5:19","Rev 12:9","Rev 13:8,14","Rev 20:2"]},{"a":"of the air","r":["Job 1:7,16,19","Rev 16:17"]},{"a":"the spirit","r":["Matt 12:43-45","Luke 11:21-26","Luke 22:2-3,31","John 13:2,27","Acts 5:3","2 Cor 4:4","1 John 3:8","1 John 4:4"]},{"a":"the children","r":["Eph 2:3","Eph 5:6","Isa 30:1","Isa 57:4","Hos 10:9","Matt 11:19","Matt 13:38","Col 3:6","1 Pet 1:14","2 Pet 2:14","1 John 3:10"]}],"eph.2.20":[{"a":"built","r":["Eph 4:12","1 Pet 2:4-5"]},{"a":"the foundation","r":["Eph 4:11-13","Isa 28:16","Matt 16:18","1 Cor 3:9-11","1 Cor 12:28","Gal 2:9","Rev 21:14"]},{"a":"Jesus","r":["Ps 118:22","Isa 28:16","Matt 21:42","Mark 12:10-11","Luke 20:17-18","Acts 4:11-12","1 Pet 2:7-8"]}],"eph.2.21":[{"a":"all","r":["Eph 4:13-16","Ezek 40:1-42","1 Cor 3:9","Heb 3:3-4"]},{"a":"fitly","r":["Exod 26:1-37","1 Kgs 6:7"]},{"a":"an","r":["Ps 93:5","Ezek 42:12","1 Cor 3:17","2 Cor 6:16"]}],"eph.2.22":[{"a":"an","r":["John 14:17-23","John 17:21-23","Rom 8:9-11","1 Cor 3:16","1 Cor 6:19","1 Pet 2:4-5","1 John 3:24","1 John 4:13,16"]}],"eph.2.3":[{"a":"we","r":["Isa 53:6","Isa 64:6-7","Dan 9:5-9","Rom 3:9-19","1 Cor 6:9-11","Gal 2:15-16","Gal 3:22","Titus 3:3","1 Pet 4:3","1 John 1:8-10"]},{"a":"in times","r":["Eph 4:17-19","Acts 14:16","Acts 17:30-31","Rom 11:30","1 Pet 2:10","1 John 2:8"]},{"a":"in the","r":["Eph 4:22","Mark 4:19","John 8:44","Rom 1:24","Rom 6:12","Rom 13:14","Gal 5:16-24","1 Tim 6:9","Jas 4:1-3","1 Pet 1:14","1 Pet 2:11","1 Pet 4:2","2 Pet 2:18","1 John 2:16","Jude 1:16-18"]},{"a":"fulfilling","r":["Rom 8:7-8","2 Cor 7:1","Gal 5:19-21"]},{"a":"desires","r":["John 1:13"]},{"a":"by","r":["Gen 5:3","Gen 6:5","Gen 8:21","Job 14:4","Job 15:14-16","Job 25:4","Ps 51:5","Mark 7:21-22","John 3:1-6","Rom 5:12-19","Rom 7:18","Gal 2:15-16"]},{"a":"children","r":["Eph 2:2","Rom 9:22"]},{"a":"even","r":["Rom 3:9,22-23","1 Cor 4:7"]}],"eph.2.4":[{"a":"who","r":["Eph 2:7","Eph 1:7","Eph 3:8","Exod 33:19","Exod 34:6-7","Neh 9:17","Ps 51:1","Ps 86:5,15","Ps 103:8-11","Ps 145:8","Isa 55:6-8","Dan 9:9","Jonah 4:2","Mic 7:18-20","Luke 1:78","Rom 2:4","Rom 5:20-21","Rom 9:23","Rom 10:12","1 Tim 1:14","1 Pet 1:3"]},{"a":"his","r":["Deut 7:7-8","Deut 9:5-6","Jer 31:3","Ezek 16:6-8","John 3:14-17","Rom 5:8","Rom 9:15-16","2 Thess 2:13","2 Tim 1:9","Titus 3:4-7","1 John 4:10-19"]}],"eph.2.5":[{"a":"dead","r":["Eph 2:1","Rom 5:6,8,10"]},{"a":"quickened","r":["Eph 2:1","Eph 5:14","John 5:21","John 6:63","Rom 8:2"]},{"a":"grace ye","r":["Eph 2:8","Acts 15:11","Rom 3:24","Rom 4:16","Rom 11:5-6","Rom 16:20","2 Cor 13:14","Titus 2:11","Titus 3:5","Rev 22:21"]}],"eph.2.6":[{"a":"hath","r":["Eph 1:19-20","Rom 6:4-5","Col 1:18","Col 2:12-13","Col 3:1-3"]},{"a":"sit","r":["Matt 26:29","Luke 12:37","Luke 22:29-30","John 12:26","John 14:3","John 17:21-26","Rev 3:20-21"]},{"a":"in","r":["Eph 1:3"]}],"eph.2.7":[{"a":"in the","r":["Eph 3:5,21","Ps 41:13","Ps 106:48","Isa 60:15","1 Tim 1:17"]},{"a":"shew","r":["Eph 2:4","2 Thess 1:12","1 Tim 1:16","1 Pet 1:12","Rev 5:9-14"]},{"a":"in his","r":["Titus 3:4"]}],"eph.2.8":[{"a":"by","r":["Eph 2:5","Rom 3:24","2 Thess 1:9"]},{"a":"through","r":["Mark 16:16","Luke 7:50","John 3:14-18,36","John 5:24","John 6:27-29,35,40","Acts 13:39","Acts 15:7-9","Acts 16:31","Rom 3:22-26","Rom 4:5,16","Rom 10:9-10","Gal 3:14,22","1 John 5:10-12"]},{"a":"that","r":["Eph 2:10","Eph 1:19","Matt 16:17","John 1:12-13","John 6:37,44,65","Acts 14:27","Acts 16:14","Rom 10:14,17","Phil 1:29","Col 2:12","Jas 1:16-18"]}],"eph.2.9":[{"a":"Not of works, lest any man should boast.","r":["Rom 3:20,27-28","Rom 4:2","Rom 9:11,16","Rom 11:6","1 Cor 1:29-31","2 Tim 1:9","Titus 3:3-5"]}],"gen.1.1":[{"a":"beginning","r":["Prov 8:22-24","Prov 16:4","Mark 13:19","John 1:1-3","Heb 1:10","1 John 1:1"]},{"a":"God","r":["Exod 20:11","Exod 31:18","1 Chr 16:26","Neh 9:6","Job 26:13","Job 38:4","Ps 8:3","Ps 33:6,9","Ps 89:11-12","Ps 96:5","Ps 102:25","Ps 104:24,30","Ps 115:15","Ps 121:2","Ps 124:8","Ps 134:3","Ps 136:5","Ps 146:6","Ps 148:4-5","Prov 3:19","Prov 8:22-30","Eccl 12:1","Isa 37:16","Isa 40:26","Isa 40:28","Isa 42:5","Isa 44:24","Isa 45:18","Isa 51:13,16","Isa 65:17","Jer 10:12","Jer 32:17","Jer 51:15","Zech 12:1","Matt 11:25","Acts 4:24","Acts 14:15","Acts 17:24","Rom 1:19-20","Rom 11:36","1 Cor 8:6","Eph 3:9","Col 1:16-17","Heb 1:2","Heb 3:4","Heb 11:3","2 Pet 3:5","Rev 3:14","Rev 4:11","Rev 10:6","Rev 14:7","Rev 21:6","Rev 22:13"]}],"gen.1.10":[{"a":"God saw","r":["Gen 1:4","Deut 32:4","Ps 104:31"]}],"gen.1.11":[{"a":"Let the","r":["Gen 2:5","Job 28:5","Ps 104:14-17","Ps 147:8","Matt 6:30","Heb 6:7"]},{"a":"fruit","r":["Gen 1:29","Gen 2:9,16","Ps 1:3","Jer 17:8","Matt 3:10","Matt 7:16-20","Mark 4:28","Luke 6:43-44","Jas 3:12"]}],"gen.1.12":[{"a":"earth","r":["Isa 61:11","Mark 4:28"]},{"a":"herb","r":["Isa 55:10-11","Matt 13:24-26","Luke 6:44","2 Cor 9:10","Gal 6:7"]}],"gen.1.14":[{"a":"Let there","r":["Deut 4:19","Job 25:3,5","Job 38:12-14","Ps 8:3-4","Ps 19:1-6","Ps 74:16-17","Ps 104:19-20","Ps 119:91","Ps 136:7-9","Ps 148:3,6","Isa 40:26","Jer 31:35","Jer 33:20,25"]},{"a":"lights","r":["Gen 8:22","Gen 9:13","Job 3:9","Job 38:31-32","Ps 81:3","Ezek 32:7-8","Ezek 46:1,6","Joel 2:10,30-31","Joel 3:15","Amos 5:8","Amos 8:9","Matt 2:2","Matt 16:2-3","Matt 24:29","Mark 13:24","Luke 21:25-26","Luke 23:45","Acts 2:19-20","Rev 6:12","Rev 8:12","Rev 9:2"]}],"gen.1.16":[{"a":"to rule","r":["Deut 4:19","Josh 10:12-14","Job 31:26","Job 38:7","Ps 8:3","Ps 19:6","Ps 74:16","Ps 136:7-9","Ps 148:3,5","Isa 13:10","Isa 24:23","Isa 45:7","Hab 3:11","Matt 24:29","Matt 27:45","1 Cor 15:41","Rev 16:8-9","Rev 21:23"]}],"gen.1.17":[{"a":"And God set them in the firmament of the heaven to give light upon the earth,","r":["Gen 9:13","Job 38:12","Ps 8:1,3","Acts 13:47"]}],"gen.1.18":[{"a":"And to rule over the day and over the night, and to divide the light from the darkness: and God saw that it was good.","r":["Ps 19:6","Jer 31:35"]}],"gen.1.2":[{"a":"without","r":["Job 26:7","Isa 45:18","Jer 4:23","Nah 2:10"]},{"a":"Spirit","r":["Job 26:14","Ps 33:6","Ps 104:30","Isa 40:12-14"]}],"gen.1.20":[{"a":"Let the waters","r":["Gen 1:22","Gen 2:19","Gen 8:17","Ps 104:24-25","Ps 148:10","Acts 17:25"]},{"a":"moving","r":["1 Kgs 4:33"]},{"a":"life","r":["Gen 1:30","Eccl 2:21"]},{"a":"open firmament","r":["Gen 1:7,14"]}],"gen.1.21":[{"a":"great","r":["Gen 6:20","Gen 7:14","Gen 8:19","Job 7:12","Job 26:5","Ps 104:24-26","Ezek 32:2","Jonah 1:17","Jonah 2:10","Matt 12:40"]},{"a":"brought","r":["Gen 8:17","Gen 9:7","Exod 1:7","Exod 8:3"]},{"a":"God saw","r":["Gen 1:18,25,31"]}],"gen.1.22":[{"a":"And God blessed them, saying, Be fruitful, and multiply, and fill the waters in the seas, and let fowl multiply in the earth.","r":["Gen 1:28","Gen 8:17","Gen 9:1","Gen 30:27,30","Gen 35:11","Lev 26:9","Job 40:15","Job 42:12","Ps 107:31,38","Ps 128:3","Ps 144:13-14","Prov 10:22"]}],"gen.1.24":[{"a":"Let","r":["Gen 6:20","Gen 7:14","Gen 8:19","Job 38:39-40","Job 39:1,5,9,19","Job 40:15","Ps 50:9-10","Ps 104:18,23","Ps 148:10"]}],"gen.1.25":[{"a":"And God made the beast of the earth after his kind, and cattle after their kind, and every thing that creepeth upon the earth after his kind: and God saw that it was good.","r":["Gen 2:19-20","Job 12:8-10","Job 26:13"]}],"gen.1.26":[{"a":"Let us","r":["Gen 3:22","Gen 11:7","Job 35:10","Ps 100:3","Ps 149:2","Isa 64:8","John 5:17","John 14:23","1 John 5:7"]},{"a":"in our","r":["Gen 5:1","Gen 9:6","Eccl 7:29","Acts 17:26,28-29","1 Cor 11:7","2 Cor 3:18","2 Cor 4:4","Eph 4:24","Col 1:15","Col 3:10","Jas 3:9"]},{"a":"have dominion","r":["Gen 9:2-4","Job 5:23","Ps 8:4-8","Ps 104:20-24","Jer 27:6","Heb 2:6-9","Jas 3:7,9"]}],"gen.1.27":[{"a":"in the image","r":["Ps 139:14","Isa 43:7","Rom 8:29","Eph 2:10","Eph 4:24","Col 1:15","Col 1:26"]},{"a":"male","r":["Gen 2:21-25","Gen 5:2","Mal 2:15","Matt 19:4","Mark 10:6","1 Cor 11:8-9"]}],"gen.1.28":[{"a":"And God blessed them, and God said unto them, Be fruitful, and multiply","r":["Gen 1:22","Gen 8:17","Gen 9:1,7","Gen 17:16,20","Gen 22:17-18","Gen 24:60","Gen 26:4,24","Gen 49:25","Lev 26:9","Ps 127:1-5","Ps 128:3-4"]},{"a":"replenish the earth","r":["Isa 45:18","Exod 1:7"]},{"a":"subdue it","r":["Heb 2:5-9","1 Cor 15:27-28","Dan 7:13-14"]},{"a":"have dominion over","r":["Ps 8:6-8","Rev 5:10"]}],"gen.1.29":[{"a":"I have","r":["Ps 24:1","Ps 115:16","Hos 2:8","Acts 17:24-25,28","1 Tim 6:17"]},{"a":"to you","r":["Gen 2:16","Gen 9:3","Job 36:31","Ps 104:14-15,27-28","Ps 111:5","Ps 136:25","Ps 145:15-16","Ps 146:7","Ps 147:9","Isa 33:16","Matt 6:11,25-26","Acts 14:17"]}],"gen.1.3":[{"a":"God","r":["Ps 33:6,9","Ps 148:5","Matt 8:3","John 11:43"]},{"a":"Let","r":["Job 36:30","Job 38:19","Ps 97:11","Ps 104:2","Ps 118:27","Isa 45:7","Isa 60:19","John 1:5,9","John 3:19","2 Cor 4:6","Eph 5:8,14","1 Tim 6:16","1 John 1:5","1 John 2:8"]}],"gen.1.30":[{"a":"And to every beast of the earth, and to every fowl of the air, and to every thing that creepeth upon the earth, wherein there is","r":["Gen 9:3","Job 38:39-41","Job 39:4,8,30","Job 40:15,20","Ps 104:14","Ps 145:15-16","Ps 147:9"]}],"gen.1.31":[{"a":"very good","r":["Job 38:7","Ps 19:1-2","Ps 104:24,31","Lam 3:38","1 Tim 4:4"]},{"a":"and the","r":["Gen 1:5,8,13,19,23","Gen 2:2","Exod 20:11"]}],"gen.1.4":[{"a":"that","r":["Gen 1:10,12,18,25,31","Eccl 2:13","Eccl 11:7"]}],"gen.1.5":[{"a":"Day, and","r":["Gen 8:22","Ps 19:2","Ps 74:16","Ps 104:20","Isa 45:7","Jer 33:20","1 Cor 3:13","Eph 5:13","1 Thess 5:5"]},{"a":"And the evening and the morning were","r":["Gen 1:8,13,19,23,31"]}],"gen.1.6":[{"a":"Let there","r":["Gen 1:14,20","Gen 7:11-12","Job 26:7-8,13","Job 37:11,18","Job 38:22-26","Ps 19:1","Ps 33:6,9","Ps 104:2","Ps 136:5-6","Ps 148:4","Ps 150:1","Eccl 11:3","Jer 10:10,12-13","Jer 51:15","Zech 12:1"]}],"gen.1.7":[{"a":"divided","r":["Prov 8:28-29"]},{"a":"above","r":["Job 26:8","Ps 104:10","Ps 148:4","Eccl 11:3"]},{"a":"and it","r":["Gen 1:9,11,15,24","Matt 8:27"]}],"gen.1.8":[{"a":"God","r":["Gen 1:5,10","Gen 5:2"]},{"a":"evening","r":["Gen 1:5,13,19,23,31"]}],"gen.1.9":[{"a":"And God said, Let the waters under the heaven be gathered together unto one place, and let the dry land appear: and it was so.","r":["Job 26:7,10","Job 38:8-11","Ps 24:1-2","Ps 33:7","Ps 95:5","Ps 104:3,5-9","Ps 136:5-6","Prov 8:28-29","Eccl 1:7","Jer 5:22","Jonah 1:9","2 Pet 3:5","Rev 10:6"]}],"gen.2.1":[{"a":"Thus","r":["Gen 2:4","Gen 1:1,10","Exod 20:11","Exod 31:17","2 Kgs 19:15","2 Chr 2:12","Neh 9:6","Job 12:9","Ps 89:11-13","Ps 104:2","Ps 136:5-8","Ps 146:6","Isa 42:5","Isa 45:18","Isa 48:13","Isa 55:9","Isa 65:17","Jer 10:12,16","Zech 12:1","Acts 4:24","Heb 4:3"]},{"a":"host","r":["Deut 4:19","Deut 17:3","2 Kgs 21:3-5","Ps 33:6,9","Isa 34:4","Isa 40:26-28","Isa 45:12","Jer 8:2","Luke 2:13","Acts 7:42"]}],"gen.2.10":[{"a":"a river","r":["Ps 46:4","Rev 22:1"]}],"gen.2.11":[{"a":"Havilah","r":["Gen 10:7,29","Gen 25:18","1 Sam 15:7"]}],"gen.2.12":[{"a":"And the gold of that land is good: there is bdellium and the","r":["Num 11:7"]},{"a":"onyx","r":["Exod 28:20","Exod 39:13","Job 28:16","Ezek 28:13"]}],"gen.2.13":[{"a":"Ethiopia","r":["Gen 10:6","Isa 11:11"]}],"gen.2.14":[{"a":"Hiddekel","r":["Dan 10:4"]},{"a":"toward the east of","r":["Gen 10:11,22","Gen 25:18"]},{"a":"Euphrates","r":["Gen 15:18","Deut 1:7","Deut 11:24","Rev 9:14"]}],"gen.2.15":[{"a":"the man","r":["Gen 2:2","Job 31:33"]},{"a":"put","r":["Gen 2:8","Ps 128:2","Eph 4:28"]}],"gen.2.16":[{"a":"God","r":["1 Sam 15:22"]},{"a":"thou mayest freely eat","r":["Gen 2:9","Gen 3:1-2","1 Tim 4:4","1 Tim 6:17"]}],"gen.2.17":[{"a":"of the tree","r":["Gen 2:9","Gen 3:1-3,11,17,19"]},{"a":"surely","r":["Gen 3:3-4,19","Gen 20:7","Num 26:65","Deut 27:26","1 Sam 14:39,44","1 Sam 20:31","1 Sam 22:16","1 Kgs 2:37,42","Jer 26:8","Ezek 3:18-20","Ezek 18:4,13,32","Ezek 33:8,14","Rom 1:32","Rom 5:12-21","Rom 6:16,23","Rom 7:10-13","Rom 8:2","1 Cor 15:22,56","Gal 3:10","Eph 2:1-6","Eph 5:14","Col 2:13","1 Tim 5:6","Jas 1:15","1 John 5:16","Rev 2:11","Rev 20:6,14","Rev 21:8"]}],"gen.2.18":[{"a":"good","r":["Gen 1:31","Gen 3:12","Ruth 3:1","Prov 18:22","Eccl 4:9-12","1 Cor 7:36"]},{"a":"I will","r":["Gen 3:12","1 Cor 11:7-12","1 Tim 2:11-13","1 Pet 3:7"]}],"gen.2.19":[{"a":"And out","r":["Gen 1:20-25"]},{"a":"brought","r":["Gen 2:22-23","Gen 1:26,28","Gen 6:20","Gen 9:2","Ps 8:4-8"]}],"gen.2.2":[{"a":"And on","r":["Gen 1:31","Exod 20:11","Exod 23:12","Exod 31:17","Deut 5:14","Isa 58:13","John 5:17","Heb 4:4"]}],"gen.2.21":[{"a":"And the LORD God caused a deep sleep to fall upon Adam, and he slept: and he took one of his ribs, and closed up the flesh instead thereof;","r":["Gen 15:12","1 Sam 26:12","Job 4:13","Job 33:15","Prov 19:15","Dan 8:18"]}],"gen.2.22":[{"a":"made","r":["Ps 127:1","1 Tim 2:13"]},{"a":"brought","r":["Gen 2:19","Prov 18:22","Prov 19:14","Heb 13:4"]}],"gen.2.23":[{"a":"bone","r":["Gen 29:14","Judg 9:2","2 Sam 5:1","2 Sam 19:13","Eph 5:30"]},{"a":"Woman","r":["1 Cor 11:8-9"]},{"a":"taken","r":["1 Cor 11:8"]}],"gen.2.24":[{"a":"leave","r":["Gen 24:58-59","Gen 31:14-15","Ps 45:10"]},{"a":"cleave","r":["Lev 22:12-13","Deut 4:4","Deut 10:20","Josh 23:8","Ps 45:10","Prov 12:4","Prov 31:10","Acts 11:23"]},{"a":"and they shall be one flesh","r":["Mal 2:14-16","Matt 19:3-9","Mark 10:6-12","Rom 7:2","1 Cor 6:16-17","1 Cor 7:2-4,10","1 Cor 7:11","Eph 5:28-31","1 Tim 5:14","1 Pet 3:1-7"]}],"gen.2.25":[{"a":"naked","r":["Gen 3:7,10-11"]},{"a":"ashamed","r":["Exod 32:25","Ps 25:3","Ps 31:17","Isa 44:9","Isa 47:3","Isa 54:4","Jer 6:15","Jer 17:13","Ezek 16:61","Joel 2:26","Mark 8:38","Luke 9:26","Rom 10:11"]}],"gen.2.3":[{"a":"blessed","r":["Exod 16:22-30","Exod 20:8-11","Exod 23:12","Exod 31:13-17","Exod 34:21","Exod 35:2-3","Lev 23:3","Lev 25:2-3","Deut 5:12-14","Neh 9:14","Neh 13:15-22","Prov 10:22","Isa 56:2-7","Isa 58:13-14","Jer 17:21-27","Ezek 20:12","Mark 2:27","Luke 23:56","Heb 4:4-10"]}],"gen.2.4":[{"a":"the generations","r":["Gen 1:4","Gen 5:1","Gen 10:1","Gen 11:10","Gen 25:12,19","Gen 36:1,9","Exod 6:16","Job 38:28","Ps 90:1-2"]},{"a":"Lord","r":["Exod 15:3","1 Kgs 18:39","2 Chr 20:6","Ps 18:31","Ps 86:10","Isa 44:6","Rev 1:4,8","Rev 11:17","Rev 16:5"]}],"gen.2.5":[{"a":"plant","r":["Gen 1:12","Ps 104:14"]},{"a":"had not","r":["Job 5:10","Job 38:26-28","Ps 65:9-11","Ps 135:7","Jer 14:22","Matt 5:45","Heb 6:7"]},{"a":"to till","r":["Gen 3:23","Gen 4:2,12"]}],"gen.2.7":[{"a":"formed man","r":["Ps 100:3","Ps 139:14-15","Isa 64:8"]},{"a":"dust","r":["Gen 3:19,23","Job 4:19","Job 33:6","Ps 103:14","Eccl 3:7,20","Eccl 12:7","Isa 64:8","Rom 9:20","1 Cor 15:47","2 Cor 4:7","2 Cor 5:1"]},{"a":"and breathed","r":["Job 27:3","Job 33:4","John 20:22","Acts 17:25"]},{"a":"nostrils","r":["Gen 7:22","Eccl 3:21","Isa 2:22"]},{"a":"a living","r":["Num 16:22","Num 27:16","Prov 20:27","Zech 12:1","1 Cor 15:45","Heb 12:9"]}],"gen.2.8":[{"a":"a garden","r":["Gen 13:10","Ezek 28:13","Ezek 31:8-9","Joel 2:3"]},{"a":"eastward","r":["Gen 3:24","Gen 4:16","2 Kgs 19:12","Ezek 27:23","Ezek 31:16,18"]}],"gen.2.9":[{"a":"every","r":["Ezek 31:8-9,16,18"]},{"a":"tree of life","r":["Gen 3:22","Prov 3:18","Prov 11:30","Ezek 47:12","John 6:48","Rev 2:7","Rev 22:2,14"]},{"a":"tree of knowledge","r":["Prov 3:5,7","Gen 2:17","Gen 3:3,22","Deut 6:25","Isa 44:25","Isa 47:10","1 Cor 8:1"]}],"gen.3.1":[{"a":"Now","r":["Gen 3:13-15","Isa 27:1","Matt 10:16","2 Cor 11:3,14","Rev 12:9","Rev 20:2"]},{"a":"he said","r":["Num 22:28-29","Eccl 4:10"]},{"a":"hath","r":["Matt 4:3,6,9"]}],"gen.3.10":[{"a":"and I was","r":["Gen 2:25","Exod 3:6","Job 23:15","Ps 119:120","Isa 33:14","Isa 57:11","1 John 3:20"]},{"a":"because","r":["Gen 3:7","Gen 2:25","Exod 32:25","Isa 47:3","Rev 3:17-18","Rev 16:15"]}],"gen.3.11":[{"a":"And he said, Who told thee that thou wast naked? Hast thou eaten of the tree, whereof I commanded thee that thou shouldest not eat?","r":["Gen 4:10","Ps 50:21","Rom 3:20"]}],"gen.3.12":[{"a":"And the man said, The woman whom thou gavest to be with me, she gave me of the tree, and I did eat.","r":["Gen 2:18,20,22","Exod 32:21-24","1 Sam 15:20-24","Job 31:33","Prov 19:3","Prov 28:13","Luke 10:29","Rom 10:3","Jas 1:13-15"]}],"gen.3.13":[{"a":"What","r":["Gen 4:10-12","Gen 44:15","1 Sam 13:11","2 Sam 3:24","2 Sam 12:9-12","John 18:35"]},{"a":"The serpent","r":["Gen 3:4-6","2 Cor 11:3","1 Tim 2:14"]}],"gen.3.14":[{"a":"thou art","r":["Gen 3:1","Gen 9:6","Exod 21:28-32","Lev 20:25"]},{"a":"dust","r":["Ps 72:9","Isa 29:4","Isa 65:25","Mic 7:17"]}],"gen.3.15":[{"a":"enmity","r":["Num 21:6-7","Amos 9:3","Mark 16:18","Luke 10:19","Acts 28:3-6","Rom 3:13"]},{"a":"thy seed","r":["Matt 3:7","Matt 12:34","Matt 13:38","Matt 23:33","John 8:44","Acts 13:10","1 John 3:8,10"]},{"a":"her seed","r":["Ps 132:11","Isa 7:14","Jer 31:22","Mic 5:3","Matt 1:23,25","Luke 1:31-35,76","Gal 4:4"]},{"a":"it shall","r":["Rom 16:20","Eph 4:8","Col 2:15","Heb 2:14-15","1 John 3:8","1 John 5:5","Rev 12:7-8,17","Rev 20:1-3,10"]},{"a":"thou","r":["Gen 49:17","Isa 53:3-4,12","Dan 9:26","Matt 4:1-10","Luke 22:39-44,53","John 12:31-33","John 14:30-31","Heb 2:18","Heb 5:7","Rev 2:10","Rev 12:9-13","Rev 13:7","Rev 15:1-6","Rev 20:7-8"]}],"gen.3.16":[{"a":"in sorrow","r":["Gen 35:16-18","1 Sam 4:19-21","Ps 48:6","Isa 13:8","Isa 21:3","Isa 26:17-18","Isa 53:11","Jer 4:31","Jer 6:24","Jer 13:21","Jer 22:23","Jer 49:24","Mic 4:9-10","John 16:21","1 Thess 5:3","1 Tim 2:15"]},{"a":"thy desire","r":["Gen 4:7"]},{"a":"rule","r":["Num 30:7-8,13","Esth 1:20","1 Cor 7:4","1 Cor 11:3","1 Cor 14:34","Eph 5:22-24","Col 3:18","1 Tim 2:11-12","Titus 2:5","1 Pet 3:1-6"]}],"gen.3.17":[{"a":"Because","r":["1 Sam 15:23-24","Matt 22:12","Matt 25:26-27,45","Luke 19:22","Rom 3:19"]},{"a":"and hast","r":["Gen 3:6,11","Gen 2:16-17","Jer 7:23-24"]},{"a":"cursed","r":["Gen 5:29","Ps 127:2","Eccl 1:2-3,13-14","Eccl 2:11,17","Isa 24:5-6","Rom 8:20-22"]},{"a":"in sorrow","r":["Job 5:6-7","Job 14:1","Job 21:17","Ps 90:7-9","Eccl 2:22-23","Eccl 5:17","John 16:33"]}],"gen.3.18":[{"a":"Thorns","r":["Josh 23:13","Job 5:5","Job 31:40","Prov 22:5","Prov 24:31","Isa 5:6","Isa 7:23","Isa 32:13","Jer 4:3","Jer 12:13","Matt 13:7","Heb 6:8"]},{"a":"herb","r":["Job 1:21","Ps 90:3","Ps 104:2,14-15","Rom 14:2"]}],"gen.3.19":[{"a":"In","r":["Eccl 1:3,13","Eph 4:28","1 Thess 2:9","2 Thess 3:10"]},{"a":"till","r":["Job 1:21","Ps 90:3","Ps 104:29","Eccl 5:15"]},{"a":"for dust","r":["Gen 2:7","Gen 18:27"]},{"a":"and","r":["Gen 23:4","Job 17:13-16","Job 19:26","Job 21:26","Job 34:15","Ps 22:15,29","Ps 104:29","Prov 21:16","Eccl 3:20","Eccl 12:7","Dan 12:2","Rom 5:12-21","1 Cor 15:21-22"]}],"gen.3.2":[{"a":"serpent","r":["Ps 58:4"]}],"gen.3.20":[{"a":"Adam","r":["Gen 2:20,23","Gen 5:29","Gen 16:11","Gen 29:32-35","Gen 35:18","Exod 2:10","1 Sam 1:20","Matt 1:21,23"]},{"a":"of","r":["Acts 17:26"]}],"gen.3.21":[{"a":"make","r":["Gen 3:7","Isa 61:10","Rom 3:22","2 Cor 5:2-3,21"]}],"gen.3.22":[{"a":"as one","r":["Gen 3:5","Gen 1:26","Gen 11:6-7","Isa 19:12-13","Isa 47:12-13","Jer 22:23"]},{"a":"tree","r":["Gen 2:9","Prov 3:18","Rev 2:7","Rev 22:2"]},{"a":"eat","r":["Ps 22:26","John 6:48-58"]}],"gen.3.23":[{"a":"till","r":["Gen 3:19","Gen 2:5","Gen 4:2,12","Gen 9:20","Eccl 5:9"]}],"gen.3.24":[{"a":"east","r":["Gen 2:8"]},{"a":"Cherubims","r":["Exod 25:2,20,22","1 Sam 4:4","1 Kgs 6:25-35","Ps 80:1","Ps 99:1","Ps 104:4","Ezek 10:2-22","Heb 1:7"]},{"a":"a flaming","r":["Num 22:23","Josh 5:13","1 Chr 21:16-17","Heb 1:7"]},{"a":"to keep","r":["John 14:6","Heb 10:18-22"]}],"gen.3.3":[{"a":"But","r":["Gen 2:16-17"]},{"a":"touch","r":["Gen 20:6","Exod 19:12-13","1 Chr 16:22","Job 1:11","Job 2:5","Job 19:21","1 Cor 7:1","2 Cor 6:17","Col 2:21"]}],"gen.3.4":[{"a":"serpent","r":["John 8:44"]},{"a":"Ye","r":["Gen 3:13","Deut 29:19","2 Kgs 1:4,6,16","2 Kgs 8:10","Ps 10:11","2 Cor 2:11","2 Cor 11:3","1 Tim 2:14"]}],"gen.3.5":[{"a":"God","r":["Exod 20:7","1 Kgs 22:6","Jer 14:13-14","Jer 28:2-3","Ezek 13:2-6,22","2 Cor 11:3","2 Cor 11:13-15"]},{"a":"your","r":["Gen 3:7,10","Matt 6:23","Acts 26:18"]},{"a":"as gods","r":["Exod 5:2","2 Chr 32:15","Ps 12:4","Ezek 28:2,9","Ezek 29:3","Dan 4:30","Dan 6:7","Acts 12:22-23","2 Cor 4:4","2 Thess 2:4","Rev 13:4,14"]},{"a":"knowing","r":["Gen 3:22","Gen 2:17"]}],"gen.3.6":[{"a":"saw","r":["Josh 7:21","Judg 16:1-2"]},{"a":"pleasant","r":["Ezek 24:16,21,25"]},{"a":"to the eyes","r":["1 John 2:16","Gen 6:2","Gen 39:7","Josh 7:21","2 Sam 11:2","Job 31:1","Matt 5:28"]},{"a":"and did","r":["1 Tim 2:14"]},{"a":"and he did eat","r":["Gen 3:12,17","Hos 6:7","Rom 5:12-19"]}],"gen.3.7":[{"a":"And the","r":["Gen 3:5","Deut 28:34","2 Kgs 6:20","Luke 16:23"]},{"a":"knew","r":["Gen 3:10-11","Gen 2:25"]},{"a":"and they","r":["Job 9:29-31","Isa 28:20","Isa 59:6"]}],"gen.3.8":[{"a":"And they","r":["Gen 3:10","Deut 4:33","Deut 5:25"]},{"a":"cool of the day","r":["Job 34:21-22","Job 38:1"]},{"a":"hid","r":["Job 22:14","Job 31:33","Job 34:22","Ps 139:1-12","Prov 15:3","Jer 23:24","Amos 9:2-3","Jonah 1:3,9-10","Rom 2:15","Heb 4:13"]}],"gen.3.9":[{"a":"And the LORD God called unto Adam, and said unto him, Where art thou?","r":["Gen 4:9","Gen 11:5","Gen 16:8","Gen 18:20-21","Josh 7:17-19","Rev 20:12-13"]}],"heb.11.1":[{"a":"faith","r":["Heb 11:13","Heb 10:22,39","Acts 20:21","1 Cor 13:13","Gal 5:6","Titus 1:1","1 Pet 1:7","2 Pet 1:1"]},{"a":"is the","r":["Ps 27:13","Ps 42:11"]},{"a":"substance","r":["Heb 2:3","Heb 3:14","2 Cor 9:4","2 Cor 11:17"]},{"a":"hoped","r":["Heb 6:12,18-19"]},{"a":"the evidence","r":["Heb 11:7,27","Rom 8:24-25","2 Cor 4:18","2 Cor 5:17","1 Pet 1:8"]}],"heb.11.10":[{"a":"he looked","r":["Heb 12:22,28","Heb 13:14","John 14:2","Phil 3:20","Rev 21:2,10-27"]},{"a":"whose","r":["Heb 3:4","Isa 14:32","2 Cor 5:1"]}],"heb.11.11":[{"a":"Sara","r":["Gen 17:17-19","Gen 18:11-14","Gen 21:1-2","Luke 1:36","1 Pet 3:5-6"]},{"a":"because","r":["Heb 10:23","Rom 4:20-21"]}],"heb.11.12":[{"a":"and him","r":["Rom 4:19"]},{"a":"as the stars","r":["Gen 15:5","Gen 22:17","Gen 26:4","Exod 32:13","Deut 1:10","Deut 28:62","1 Chr 27:23","Neh 9:23","Rom 4:17"]},{"a":"as the sand","r":["Gen 22:17","Gen 32:12","Josh 11:4","Judg 7:12","1 Sam 12:5","2 Sam 17:11","1 Kgs 4:20","Isa 10:22","Isa 48:19","Jer 33:22","Hos 1:10","Hab 1:9","Rom 4:18","Rom 9:27","Rev 20:8"]}],"heb.11.13":[{"a":"all died","r":["Gen 25:8","Gen 27:2-4","Gen 48:21","Gen 49:18,28,33","Gen 50:24"]},{"a":"but","r":["Heb 11:27","Gen 49:10","Num 24:17","Job 19:25","John 8:56","John 12:41","1 Pet 1:10-12"]},{"a":"and were","r":["Rom 4:21","Rom 8:24","1 John 3:19"]},{"a":"confessed","r":["Gen 23:4","Gen 47:9","1 Chr 29:14-15","Ps 39:12","Ps 119:19","1 Pet 1:17","1 Pet 2:11"]}],"heb.11.14":[{"a":"they seek","r":["Heb 11:16","Heb 13:14","Rom 8:23-25","2 Cor 4:18","2 Cor 5:1-7","Phil 1:23"]}],"heb.11.15":[{"a":"mindful","r":["Gen 11:31","Gen 12:10","Gen 24:6-8","Gen 31:18","Gen 32:9-11"]}],"heb.11.16":[{"a":"they desire","r":["Heb 11:14","Heb 12:22"]},{"a":"God is","r":["Heb 2:11"]},{"a":"to be","r":["Gen 17:7-8","Exod 3:6,15","Isa 41:8-10","Jer 31:1","Matt 22:31-32","Mark 12:26","Luke 20:37","Acts 7:32"]},{"a":"for","r":["Heb 11:10","Heb 13:14","Matt 25:34","Luke 12:32","Phil 3:20"]}],"heb.11.17":[{"a":"faith","r":["Gen 22:1-12","Jas 2:21-24"]},{"a":"when","r":["Deut 8:2","2 Chr 32:31","Job 1:11-12","Job 2:3-6","Prov 17:3","Dan 11:35","Zech 13:9","Mal 3:2-3","Jas 1:2-4","Jas 5:11","1 Pet 1:6-7","1 Pet 4:12","Rev 3:10"]},{"a":"received","r":["Heb 7:6"]},{"a":"offered","r":["2 Cor 8:12"]},{"a":"only","r":["Gen 22:2,16","John 3:16"]}],"heb.11.18":[{"a":"That","r":["Gen 17:19","Gen 21:12","Rom 9:7"]}],"heb.11.19":[{"a":"God","r":["Gen 22:5","Matt 9:28","Rom 4:17-21","Eph 3:20"]},{"a":"from the","r":["Heb 11:11-12","Heb 9:24","Gen 22:4,13","Rom 5:14"]}],"heb.11.20":[{"a":"By faith Isaac blessed Jacob and Esau concerning things to come.","r":["Gen 27:27-40","Gen 28:2-3"]}],"heb.11.21":[{"a":"faith","r":["Gen 48:5-22"]},{"a":"and worshipped","r":["Gen 47:31"]}],"heb.11.22":[{"a":"faith","r":["Gen 50:24-25","Exod 13:19","Josh 24:32","Acts 7:16"]}],"heb.11.23":[{"a":"faith","r":["Exod 2:2-10","Acts 7:20"]},{"a":"and they","r":["Heb 13:6","Ps 56:4","Ps 118:6","Isa 8:12-13","Isa 41:10,14","Isa 51:7,12","Dan 3:16-18","Dan 6:10","Matt 10:28","Luke 12:4-5"]},{"a":"the king's","r":["Exod 1:16,22"]}],"heb.11.24":[{"a":"when","r":["Exod 2:10","Acts 7:21-24"]}],"heb.11.25":[{"a":"Choosing","r":["Heb 10:32","Job 36:21","Ps 84:10","Matt 5:10-12","Matt 13:21","Acts 7:24-25","Acts 20:23-24","Rom 5:3","Rom 8:17-18,35-39","2 Cor 5:17","Col 1:24","2 Thess 1:3-6","2 Tim 1:8","2 Tim 2:3-10","2 Tim 3:11-12","Jas 1:20","1 Pet 1:6-7","1 Pet 4:12-16"]},{"a":"the people","r":["Heb 4:9","Ps 47:9","1 Pet 2:10"]},{"a":"the pleasures","r":["Job 20:5","Job 21:11-13","Ps 73:18-20","Isa 21:4","Isa 47:8-9","Luke 12:19-20","Luke 16:25","Jas 5:5","Rev 18:7"]}],"heb.11.26":[{"a":"the reproach","r":["Heb 10:33","Heb 13:13","Ps 69:7,20","Ps 89:50-51","Isa 51:7","Acts 5:41","2 Cor 12:10","2 Cor 12:10","1 Pet 1:11","1 Pet 4:14"]},{"a":"greater","r":["Ps 37:16","Jer 9:23-24","2 Cor 6:10","Eph 1:18","Eph 3:8","Rev 2:9","Rev 3:18"]},{"a":"for he had","r":["Heb 11:6","Heb 2:2","Heb 10:35","Ruth 2:12","Prov 11:18","Prov 23:18","Matt 5:12","Matt 6:1","Matt 10:41","Luke 14:14"]}],"heb.11.27":[{"a":"he forsook","r":["Exod 10:28-29","Exod 11:8","Exod 12:11,37-42","Exod 13:17-21"]},{"a":"not fearing","r":["Exod 2:14-15","Exod 4:19","Exod 14:10-13"]},{"a":"endured","r":["Heb 6:15","Heb 10:32","Heb 12:3","Matt 10:22","Matt 24:13","Mark 4:17","Mark 13:13","1 Cor 13:7","Jas 5:11"]},{"a":"seeing","r":["Heb 11:1,13","Heb 12:2","Ps 16:8","Acts 2:25","2 Cor 4:18","1 Tim 1:17","1 Tim 6:16","1 Pet 1:8"]}],"heb.11.28":[{"a":"he kept","r":["Exod 12:3-14,21-30"]},{"a":"the sprinkling","r":["Heb 9:19","Heb 12:24","Exod 12:7,13,23","1 Pet 1:2"]}],"heb.11.29":[{"a":"By faith they passed through the Red sea as by dry land: which the Egyptians assaying to do were drowned.","r":["Exod 14:13-31","Exod 15:1-21","Josh 2:10","Neh 9:11","Ps 66:6","Ps 78:13","Ps 106:9-11","Ps 114:1-5","Ps 136:13-15","Isa 11:15-16","Isa 51:9-10","Isa 63:11-16","Hab 3:8-10"]}],"heb.11.3":[{"a":"faith","r":["Heb 1:2","Gen 1:1-31","Gen 2:1","Ps 33:6","Isa 40:26","Jer 10:11,16","John 1:3","Acts 14:15","Acts 17:24","Rom 1:19-21","Rom 4:17","2 Pet 3:5","Rev 4:11"]}],"heb.11.30":[{"a":"By faith the walls of Jericho fell down, after they were compassed about seven days.","r":["Josh 6:3-20","2 Cor 10:4-5"]}],"heb.11.31":[{"a":"the harlot","r":["Josh 2:1-22","Josh 6:22-25","Matt 1:1,5","Jas 2:25"]},{"a":"believed not","r":["Heb 3:18","1 Pet 2:8","1 Pet 3:20"]},{"a":"she had","r":["Josh 1:1","Josh 2:4-24"]}],"heb.11.32":[{"a":"what shall","r":["Rom 3:5","Rom 4:1","Rom 6:1","Rom 7:7"]},{"a":"the time","r":["John 21:25"]},{"a":"Gedeon","r":["Judg 6:1-8"]},{"a":"Gideon","r":["1 Sam 12:11"]},{"a":"Barak","r":["Judg 4:1-5"]},{"a":"Samson","r":["Judg 13:1-16"]},{"a":"Jephthae","r":["Judg 11:1-12"]},{"a":"David","r":["1 Sam 16:1,13","1 Sam 17:1-18","Acts 2:29-31","Acts 13:22-36"]},{"a":"Samuel","r":["1 Sam 1:20","1 Sam 2:11,18","1 Sam 3:1-12","1 Sam 28:3-25","Ps 99:6","Jer 15:1","Acts 3:24","Acts 13:20"]},{"a":"the prophets","r":["Matt 5:12","Luke 13:28","Luke 16:31","Acts 10:43","Jas 5:10","1 Pet 1:10-12","2 Pet 1:21","2 Pet 3:2"]}],"heb.11.33":[{"a":"through","r":["Josh 6:1-13","2 Sam 5:4-25","2 Sam 8:1-14","Ps 18:32-34","Ps 44:2-6","Ps 144:1-2,10"]},{"a":"wrought","r":["Heb 11:4-8,17"]},{"a":"obtained","r":["Heb 6:12-15","Heb 10:36","2 Sam 7:11-17","Gal 3:16"]},{"a":"stopped","r":["Judg 14:5-6","1 Sam 17:33-36","Ps 91:13","Dan 6:20-23","2 Tim 4:17","1 Pet 5:8"]}],"heb.11.34":[{"a":"Quenched","r":["Ps 66:12","Isa 43:2","Dan 3:19-28","1 Pet 4:12"]},{"a":"escaped","r":["1 Sam 20:1","2 Sam 21:16-17","1 Kgs 19:3","2 Kgs 6:16-18,32","Job 5:20","Ps 144:10","Jer 26:24"]},{"a":"out of","r":["Judg 7:19-25","Judg 8:4-10","Judg 15:14-20","Judg 16:19-30","2 Kgs 20:7-11","Job 42:10","Ps 6:8","2 Cor 12:9-10"]},{"a":"turned","r":["1 Sam 14:13-15","1 Sam 17:51-52","2 Sam 8:1-18","2 Chr 14:11-14","2 Chr 16:1-9","2 Chr 20:6-25","2 Chr 32:20-22"]}],"heb.11.35":[{"a":"Women","r":["1 Kgs 17:22-24","2 Kgs 4:27-37","Luke 7:12-16","John 11:40-45","Acts 9:41"]},{"a":"tortured","r":["Acts 22:24-25,29"]},{"a":"not accepting","r":["Acts 4:19"]},{"a":"that they","r":["Matt 22:30","Mark 12:25","Luke 14:14","Luke 20:36","John 5:29","Acts 23:6","Acts 24:15","1 Cor 15:54","Phil 3:11"]}],"heb.11.36":[{"a":"mockings","r":["Judg 16:25","2 Kgs 2:23","2 Chr 30:10","2 Chr 36:16","Jer 20:7","Matt 20:19","Mark 10:34","Luke 18:32","Luke 23:11,36"]},{"a":"and scourgings","r":["1 Kgs 22:24","Jer 20:2","Jer 37:15","Matt 21:35","Matt 23:34","Matt 27:26","Acts 5:40","Acts 16:22-23","2 Cor 11:24-25"]},{"a":"bonds","r":["Heb 10:34","Gen 39:20","1 Kgs 22:27","2 Chr 16:10","Ps 105:17-18","Jer 20:2","Jer 29:26","Jer 32:2-3,8","Jer 36:6","Jer 37:15-21","Jer 38:6-13,28","Jer 39:15","Lam 3:52-55","Acts 4:3","Acts 5:18","Acts 8:3","Acts 12:4-19","Acts 16:24-40","Acts 21:33","Acts 24:27","2 Cor 11:23","Eph 3:1","Eph 4:1","2 Tim 1:16","2 Tim 2:9","Rev 2:10"]}],"heb.11.37":[{"a":"stoned","r":["1 Kgs 21:10,13-15","2 Chr 24:21","Matt 21:35","Matt 23:37","Luke 13:34","John 10:31-33","Acts 7:58-59","Acts 14:19","2 Cor 11:25"]},{"a":"were slain","r":["1 Sam 22:17-19","1 Kgs 18:4,13","1 Kgs 19:1,10,14","Jer 2:30","Jer 26:23","Lam 4:13-14","Matt 23:35-37","Luke 11:51-54","Acts 7:52","Acts 12:2-3"]},{"a":"in sheepskins","r":["2 Kgs 1:8","Matt 3:4","Rev 11:3"]},{"a":"being destitute","r":["Heb 12:1-3","Zech 13:9","Matt 8:20","1 Cor 4:9-13","2 Cor 11:23-27","2 Cor 12:10","Jas 5:10-11"]}],"heb.11.38":[{"a":"whom","r":["1 Kgs 14:12-13","2 Kgs 23:25-29","Isa 57:1"]},{"a":"wandered","r":["1 Sam 22:1","1 Sam 23:15,19,23","1 Sam 24:1-3","1 Sam 26:1","1 Kgs 17:3","1 Kgs 18:4,13","1 Kgs 19:9","Ps 142:1","Ps 142:2-7"]}],"heb.11.39":[{"a":"And these all, having obtained a good report through faith, received not the promise:","r":["Heb 11:2,13","Luke 10:23-24","1 Pet 1:12"]}],"heb.11.4":[{"a":"faith","r":["Gen 4:3-5,15,25","1 John 3:11-12"]},{"a":"a more","r":["Heb 9:22","Prov 15:8","Prov 21:27","Titus 1:16","Jude 1:11"]},{"a":"he obtained","r":["Lev 9:24","1 Kgs 18:38","Matt 23:35","Luke 11:51"]},{"a":"and by","r":["Heb 12:1,24","Gen 4:10","Matt 23:35"]}],"heb.11.40":[{"a":"better","r":["Heb 7:19,22","Heb 8:6","Heb 9:23","Heb 12:24"]},{"a":"they without","r":["Heb 9:8-15","Heb 10:11-14","Rom 3:25-26"]},{"a":"made","r":["Heb 5:9","Heb 12:23","Rev 6:11"]}],"heb.11.5":[{"a":"Enoch","r":["Gen 5:22-24","Luke 3:37","Jude 1:14"]},{"a":"translated","r":["2 Kgs 2:11","Ps 89:48","John 8:51-52"]},{"a":"and was","r":["2 Kgs 2:16-17","Jer 36:26","Rev 11:9-12"]},{"a":"this testimony","r":["Heb 11:3-4"]},{"a":"that he","r":["Heb 11:6","Gen 5:22","Rom 8:8-9","1 Thess 2:4","1 John 3:22"]}],"heb.11.6":[{"a":"without","r":["Heb 3:12,18-19","Heb 4:2,6","Num 14:11","Num 20:12","Ps 78:22,32","Ps 106:21-22,24","Isa 7:9","Mark 16:17","John 3:18-19","John 8:24","Gal 5:6","Rev 21:8"]},{"a":"he that","r":["Heb 7:25","Job 21:14","Ps 73:28","Isa 55:3","Jer 2:31","John 14:6"]},{"a":"must","r":["Rom 10:14"]},{"a":"a rewarder","r":["Heb 11:26","Gen 15:1","Ruth 2:12","Ps 58:11","Prov 11:18","Matt 5:12","Matt 6:1-2,5,16","Matt 10:41-42","Luke 6:35"]},{"a":"diligently","r":["1 Chr 28:9","Ps 105:3-4","Ps 119:10","Prov 8:17","Song 3:1-4","Jer 29:13-14","Matt 6:33","Luke 12:31","2 Pet 1:5,10","2 Pet 3:14"]}],"heb.11.7":[{"a":"Noah","r":["Gen 6:13,22","Gen 7:1,5","Matt 24:38","Luke 17:26"]},{"a":"Noe","r":["2 Pet 2:5"]},{"a":"warned","r":["Gen 6:13","Gen 19:14","Exod 9:18-21","Prov 22:3","Prov 27:12","Ezek 3:17-19","Matt 3:7","Matt 24:15,25","2 Pet 3:6"]},{"a":"moved with fear","r":["Heb 5:7"]},{"a":"prepared","r":["Gen 6:18","Gen 7:1,23","Gen 8:16","Ezek 14:14,20","1 Pet 3:20"]},{"a":"he condemned","r":["Matt 12:41-42","Luke 11:31-32"]},{"a":"righteousness","r":["Rom 1:17","Rom 3:22","Rom 4:11,13","Rom 9:30","Rom 10:6","Gal 5:5","Phil 3:9","2 Pet 1:1"]}],"heb.11.8":[{"a":"Abraham","r":["Gen 11:31","Gen 12:1-4","Josh 24:3","Neh 9:7-8","Isa 41:2","Isa 51:2","Acts 7:2-4"]},{"a":"which","r":["Gen 12:7","Gen 13:15-17","Gen 15:7-8","Gen 17:8","Gen 26:3","Deut 9:5","Ps 105:9-11","Ezek 36:24"]},{"a":"obeyed","r":["Heb 11:33","Heb 5:9","Gen 22:18","Gen 15:5","Matt 7:24-25","Rom 1:5","Rom 6:17","Rom 10:16","2 Cor 10:5","Jas 2:14-16","1 Pet 1:22","1 Pet 3:1","1 Pet 4:17"]}],"heb.11.9":[{"a":"he sojourned","r":["Gen 17:8","Gen 23:4","Gen 26:3","Gen 35:27","Acts 7:5-6"]},{"a":"dwelling","r":["Gen 12:8","Gen 13:3,18","Gen 18:1-2,6,9","Gen 25:27"]},{"a":"the heirs","r":["Heb 6:17","Gen 26:3-4","Gen 28:4,13-14","Gen 48:3-4"]}],"isa.53.1":[{"a":"Who","r":["John 1:7,12","John 12:38","Rom 10:16-17"]},{"a":"the","r":["Isa 51:9","Isa 52:10","Isa 62:8","Rom 1:16","1 Cor 1:18,24","Eph 1:18-19"]},{"a":"revealed","r":["Isa 40:5","Matt 11:25","Matt 16:17","Rom 1:17-18"]}],"isa.53.10":[{"a":"pleased","r":["Isa 42:1","Matt 3:17","Matt 17:5"]},{"a":"he hath","r":["Ps 69:26","Zech 13:7","Rom 8:32","Gal 3:13","1 John 4:9-10"]},{"a":"when thou shalt make his soul","r":["Dan 9:24","Rom 8:8","2 Cor 5:21","Eph 5:2","Heb 7:27","Heb 9:14,25-26","Heb 10:6-12","Heb 13:10-12","1 Pet 2:24"]},{"a":"he shall see","r":["Ps 22:30","Ps 45:16-17","Ps 110:3","John 12:24","Heb 2:13"]},{"a":"he shall prolong","r":["Isa 9:7","Ps 16:9-11","Ps 21:4","Ps 72:17","Ps 89:29,36","Ezek 37:25","Dan 7:13-14","Luke 1:33","Acts 2:24-28","Rom 6:9","Rev 1:18"]},{"a":"the pleasure","r":["Isa 55:11-13","Isa 62:3-5","Ps 72:7","Ps 85:10-12","Ps 147:11","Ps 149:4","Jer 32:41","Ezek 33:11","Mic 7:18","Zeph 3:17","Luke 15:5-7,23-24","John 6:37-40","Eph 1:5,9","2 Thess 1:11"]}],"isa.53.11":[{"a":"see","r":["Luke 22:44","John 12:24,27-32","John 16:21","Gal 4:19","Heb 12:2","Rev 5:9-10","Rev 7:9-17"]},{"a":"by his","r":["John 17:3","2 Cor 4:6","Phil 3:8-10","2 Pet 1:2-3","2 Pet 3:18"]},{"a":"my righteousness","r":["Isa 42:1","Isa 49:3","1 John 2:1","2 John 1:1,3"]},{"a":"justify","r":["Isa 45:25","Rom 3:22-24","Rom 4:24-25","Rom 5:1,9,18-19","1 Cor 6:11","Titus 3:6-7"]},{"a":"bear","r":["Isa 53:4-6,8,12","Matt 20:28","Heb 9:28","1 Pet 2:24","1 Pet 3:18"]}],"isa.53.12":[{"a":"will I","r":["Isa 49:24-25","Isa 52:15","Gen 3:15","Ps 2:8","Dan 2:45","Matt 12:28-29","Acts 26:18","Phil 2:8-11","Col 1:13-14","Col 2:15","Heb 2:14-15"]},{"a":"poured","r":["Ps 22:14","Phil 2:17","Heb 12:2"]},{"a":"and he was","r":["Mark 15:28","Luke 22:37","Luke 23:25,32-33"]},{"a":"he bare","r":["Isa 53:11","1 Tim 2:5-6","Titus 2:14","Heb 9:26,28"]},{"a":"made","r":["Luke 23:34","Rom 8:34","Heb 7:25","Heb 9:24","1 John 2:1,12"]}],"isa.53.2":[{"a":"he shall grow","r":["Isa 11:1","Jer 23:5","Ezek 17:22-24","Zech 6:12","Mark 6:3","Luke 2:7,39-40,51-52","Luke 9:58","Rom 8:3","Phil 2:6-7"]},{"a":"he hath no","r":["Isa 52:14","Mark 9:12","John 1:10-14","John 9:28-29","John 18:40","John 19:5,14-15","1 Pet 2:14"]}],"isa.53.3":[{"a":"despised","r":["Isa 49:7","Isa 50:6","Ps 22:6-8","Ps 69:10-12,19-20","Mic 5:1","Zech 11:8,12-13","Matt 26:67","Matt 27:39-44,63","Mark 9:12","Mark 15:19","Luke 8:53","Luke 9:22","Luke 16:14","Luke 23:18-25","John 8:48","Heb 12:2-3"]},{"a":"a man","r":["Isa 53:4,10","Ps 69:29","Matt 26:37-38","Mark 14:34","Luke 19:41","John 11:35","Heb 2:15-18","Heb 4:15","Heb 5:7"]},{"a":"we esteemed","r":["Deut 32:15","Zech 11:13","Matt 27:9-10","John 1:10-11","Acts 3:13-15"]}],"isa.53.4":[{"a":"he hath","r":["Isa 53:5-6,11-12","Matt 8:17","Gal 3:13","Heb 9:28","1 Pet 2:24","1 Pet 3:18","1 John 2:2"]},{"a":"yet","r":["Matt 26:37","John 19:7"]}],"isa.53.5":[{"a":"But he was","r":["Isa 53:6-8,11-12","Dan 9:24","Zech 13:7","Matt 20:28","Rom 3:24-26","Rom 4:25","Rom 5:6-10,15-21","1 Cor 15:3","2 Cor 5:21","Eph 5:2","Heb 9:12-15","Heb 10:10,14","1 Pet 3:18"]},{"a":"bruised","r":["Isa 53:10","Gen 3:15"]},{"a":"the chastisement","r":["1 Pet 2:24"]}],"isa.53.6":[{"a":"All we","r":["Ps 119:176","Matt 18:12-14","Luke 15:3-7","Rom 3:10-19","1 Pet 2:25"]},{"a":"his own","r":["Isa 55:7","Isa 56:11","Ezek 3:18","Rom 4:25","Jas 5:20","1 Pet 3:18"]},{"a":"laid on him the iniquity of us all","r":["Ps 69:4"]}],"isa.53.7":[{"a":"yet","r":["Matt 26:63","Matt 27:12-14","Mark 14:61","Mark 15:5","Luke 23:9","John 19:9","1 Pet 2:23"]},{"a":"he is","r":["Acts 8:32-33"]}],"isa.53.8":[{"a":"from prison and from judgment; and","r":["Ps 22:12-21","Ps 69:12","Matt 26:65-66","John 19:7"]},{"a":"who","r":["Matt 1:1","Acts 8:33","Rom 1:4"]},{"a":"cut off","r":["Dan 9:26","John 11:49-52"]},{"a":"was he stricken","r":["1 Pet 3:18"]}],"isa.53.9":[{"a":"made","r":["Matt 27:57-60","Mark 15:43-46","Luke 23:50-53","John 19:38-42","1 Cor 15:4"]},{"a":"deceit","r":["2 Cor 5:21","Heb 4:15","Heb 7:26","1 Pet 2:22","1 John 3:5"]}],"jhn.1.1":[{"a":"the beginning","r":["John 1:2","Gen 1:1","Prov 8:22-31","Eph 3:9","Col 1:17","Heb 1:10","Heb 7:3","Heb 13:8","Rev 1:2,8,11","Rev 2:8","Rev 21:6","Rev 22:13"]},{"a":"the Word","r":["John 1:14","1 John 1:1-2","1 John 5:7","Rev 19:13"]},{"a":"with","r":["John 1:18","John 16:28","John 17:5","Prov 8:22-30","1 John 1:2"]},{"a":"the Word was","r":["John 10:30-33","John 20:28","Ps 45:6","Isa 7:14","Isa 9:6","Isa 40:9-11","Matt 1:23","Rom 9:5","Phil 2:6","1 Tim 3:16","Titus 2:13","Heb 1:8-13","2 Pet 1:1","1 John 5:7,20"]}],"jhn.1.10":[{"a":"was in","r":["John 1:18","John 5:17","Gen 11:6-9","Gen 16:13","Gen 17:1","Gen 18:33","Exod 3:4-6","Acts 14:17","Acts 17:24-27","Heb 1:3"]},{"a":"and the world was","r":["Jer 10:11-12","Heb 1:2","Heb 11:3"]},{"a":"knew","r":["John 1:5","John 17:25","Matt 11:27","1 Cor 1:21","1 Cor 2:8","1 John 3:1"]}],"jhn.1.11":[{"a":"came","r":["Matt 15:24","Acts 3:25-26","Acts 13:26","Acts 13:26,46","Rom 9:1,5","Rom 15:8","Gal 4:4"]},{"a":"and","r":["John 3:32","Isa 53:2-3","Luke 19:14","Luke 20:13-15","Acts 7:51-52"]}],"jhn.1.12":[{"a":"received","r":["Matt 10:40","Matt 18:5","Col 2:6"]},{"a":"to them","r":["Isa 56:5","Jer 3:19","Hos 1:10","Rom 8:14","2 Cor 6:17-18","Gal 3:26","Gal 4:6","2 Pet 1:4","1 John 3:1"]},{"a":"even","r":["John 2:23","John 3:18","John 20:31","Matt 12:21","Acts 3:16","1 John 3:23","1 John 5:12"]}],"jhn.1.13":[{"a":"were","r":["John 3:3,5","Jas 1:18","1 Pet 1:3,23","1 Pet 2:2","1 John 3:9","1 John 4:7","1 John 5:1,4,18"]},{"a":"not","r":["John 8:33-41","Matt 3:9","Rom 9:7-9"]},{"a":"nor of the will of the","r":["Gen 25:22,28","Gen 27:4,33","Rom 9:10-16"]},{"a":"nor of the will of man","r":["Ps 110:3","Rom 9:1-5","Rom 10:1-3","1 Cor 3:6","Phil 2:13","Jas 1:18"]},{"a":"of God","r":["John 3:6-8","Titus 3:5","1 John 2:28-29"]}],"jhn.1.14":[{"a":"the Word","r":["John 1:1","Isa 7:14","Matt 1:16,20-23","Luke 1:31-35","Luke 2:7,11","Rom 1:3-4","Rom 9:5","1 Cor 15:47","Gal 4:4","Phil 2:6-8","1 Tim 3:16","Heb 2:11,14-17","Heb 10:5","1 John 4:2-3","2 John 1:7"]},{"a":"we","r":["John 2:11","John 11:40","John 12:40-41","John 14:9","Isa 40:5","Isa 53:2","Isa 60:1-2","Matt 17:1-5","2 Cor 4:4-6","Heb 1:3","1 Pet 2:4-7","2 Pet 1:17","1 John 1:1-2"]},{"a":"the only","r":["John 1:18","John 3:16,18","Ps 2:7","Acts 13:33","Heb 1:5","Heb 5:5","1 John 4:9"]},{"a":"full","r":["John 1:16-17","Ps 45:2","2 Cor 12:9","Eph 3:8,18-19","Col 1:19","Col 2:3,9","1 Tim 1:14-16"]}],"jhn.1.15":[{"a":"bare","r":["John 1:7-8,29-34","John 3:26-36","John 5:33-36","Matt 3:11,13-17","Mark 1:7","Luke 3:16"]},{"a":"he was","r":["John 1:1-2,30","John 8:58","John 17:5","Prov 8:22","Isa 9:6","Mic 5:2","Phil 2:6-7","Col 1:17","Heb 13:8","Rev 1:11,17-18","Rev 2:8"]}],"jhn.1.16":[{"a":"of his","r":["John 3:34","John 15:1-5","Matt 3:11,14","Luke 21:15","Acts 3:12-16","Rom 8:9","1 Cor 1:4-5","Eph 4:7-12","Col 1:19","Col 2:3,9-10","1 Pet 1:11"]},{"a":"and grace","r":["Zech 4:7","Matt 13:12","Rom 5:2,17,20","Eph 1:6-8","Eph 2:5-10","Eph 4:7","1 Pet 1:2"]}],"jhn.1.17":[{"a":"the law","r":["John 5:45","John 9:29","Exod 20:1-17","Deut 4:44","Deut 5:1","Deut 33:4","Acts 7:38","Acts 28:23","Rom 3:19-20","Rom 5:20-21","2 Cor 3:7-10","Gal 3:10-13,17","Heb 3:5-6","Heb 8:8-12"]},{"a":"grace","r":["John 8:32","John 14:6","Gen 3:15","Gen 22:18","Ps 85:10","Ps 89:1-2","Ps 98:3","Mic 7:20","Luke 1:54-55,68-79","Acts 13:34-39","Rom 3:21-26","Rom 5:21","Rom 6:14","Rom 15:8-12","2 Cor 1:20","Heb 9:22","Heb 10:4-10","Heb 11:39-40","Rev 5:8-10","Rev 7:9-17"]}],"jhn.1.18":[{"a":"seen","r":["John 6:46","Exod 33:20","Deut 4:12","Matt 11:27","Luke 10:22","Col 1:15","1 Tim 1:17","1 Tim 6:16","1 John 4:12,20"]},{"a":"the only","r":["John 1:14","John 3:16-18","1 John 4:9"]},{"a":"in the","r":["John 13:23","Prov 8:30","Isa 40:11","Lam 2:12","Luke 16:22-23"]},{"a":"he hath","r":["John 12:41","John 14:9","John 17:6,26","Gen 16:13","Gen 18:33","Gen 32:28-30","Gen 48:15-16","Exod 3:4-6","Exod 23:21","Exod 33:18-23","Exod 34:5-7","Num 12:8","Josh 5:13-15","Josh 6:1-2","Judg 6:12-26","Judg 13:20-23","Isa 6:1-3","Ezek 1:26-28","Hos 12:3-5","Matt 11:27","Luke 10:22","1 John 5:20"]}],"jhn.1.19":[{"a":"when","r":["John 5:33-36","Deut 17:9-11","Deut 24:8","Matt 21:23-32","Luke 3:15-18"]},{"a":"Who","r":["John 10:24","Acts 13:25","Acts 19:4"]}],"jhn.1.20":[{"a":"And he confessed, and denied not; but confessed, I am not the Christ.","r":["John 3:28-36","Matt 3:11-12","Mark 1:7-8","Luke 3:15-17"]}],"jhn.1.21":[{"a":"Art thou Elias","r":["Mal 4:5","Matt 11:14","Matt 17:10-12","Luke 1:17"]},{"a":"Art thou that","r":["John 1:25","John 7:40","Deut 18:15-18","Matt 11:9-11","Matt 16:14"]}],"jhn.1.22":[{"a":"that","r":["2 Sam 24:13"]}],"jhn.1.23":[{"a":"I am","r":["John 3:28","Matt 3:3","Mark 1:3","Luke 1:16-17,76-79","Luke 3:4-6"]},{"a":"as said","r":["Isa 40:3-5"]}],"jhn.1.24":[{"a":"were of","r":["John 3:1-2","John 7:47-49","Matt 23:13-15,26","Luke 7:30","Luke 11:39-44,53","Luke 16:14","Acts 23:8","Acts 26:5","Phil 3:5-6"]}],"jhn.1.25":[{"a":"Why","r":["Matt 21:23","Acts 4:5-7","Acts 5:28"]},{"a":"that Christ","r":["John 1:20-22","Dan 9:24-26"]}],"jhn.1.26":[{"a":"I","r":["Matt 3:11","Mark 1:8","Luke 3:16","Acts 1:5","Acts 11:16"]},{"a":"whom","r":["John 1:10-11","John 8:19","John 16:3","John 17:3,25","Mal 3:1-2","1 John 3:1"]}],"jhn.1.27":[{"a":"who","r":["John 1:15,30","Acts 19:4"]},{"a":"whose","r":["Matt 3:11","Mark 1:7","Luke 3:16"]}],"jhn.1.28":[{"a":"Bethabara","r":["John 10:40","Judg 7:24"]},{"a":"Bethbarah","r":["John 12:5"]},{"a":"where","r":["John 3:23"]}],"jhn.1.29":[{"a":"Behold","r":["John 1:36","Gen 22:7-8","Exod 12:3-13","Num 28:3-10","Isa 53:7","Acts 8:32","1 Pet 1:19","Rev 5:6,8,12-13","Rev 6:1,16","Rev 7:9-10,14,17","Rev 12:11","Rev 13:8","Rev 14:1,4,10","Rev 15:3","Rev 17:14","Rev 19:7,9","Rev 21:9,14,22-23,27","Rev 22:1-3"]},{"a":"which","r":["Isa 53:11","Hos 14:2","Matt 20:28","Acts 13:39","1 Cor 15:3","2 Cor 5:21","Gal 1:4","Gal 3:13","1 Tim 2:6","Titus 2:14","Heb 1:3","Heb 2:17","Heb 9:28","1 Pet 2:24","1 Pet 3:18","1 John 2:2","1 John 3:5","1 John 4:10","Rev 1:5"]},{"a":"taketh","r":["Exod 28:38","Lev 10:17","Lev 16:21-22","Num 18:1,23"]}],"jhn.1.3":[{"a":"All things were made by him; and without him was not any thing made that was made.","r":["John 1:10","John 5:17-19","Gen 1:1,26","Ps 33:6","Ps 102:25","Isa 45:12,18","Eph 3:9","Col 1:16-17","Heb 1:2-3,10-12","Heb 3:3-4","Rev 4:11"]}],"jhn.1.30":[{"a":"This is he of whom I said, After me cometh a man which is preferred before me: for he was before me.","r":["John 1:15,27","Luke 3:16"]}],"jhn.1.31":[{"a":"I knew","r":["John 1:33","Luke 1:80","Luke 2:39-42"]},{"a":"but","r":["John 1:7","Isa 40:3-5","Mal 3:1","Mal 4:2-5","Luke 1:17,76-79"]},{"a":"therefore","r":["Matt 3:6","Mark 1:3-5","Luke 3:3-4","Acts 19:4"]}],"jhn.1.32":[{"a":"I saw","r":["John 5:32","Matt 3:16","Mark 1:10","Luke 3:22"]}],"jhn.1.33":[{"a":"I knew","r":["John 1:31","Matt 3:13-15"]},{"a":"the same","r":["John 3:5,34","Matt 3:11,14","Mark 1:7-8","Luke 3:16","Acts 1:5","Acts 2:4","Acts 10:44-47","Acts 11:15-16","Acts 19:2-6","1 Cor 12:13","Titus 3:5-6"]}],"jhn.1.34":[{"a":"this","r":["John 1:18,49","John 3:16-18,35-36","John 5:23-27","John 6:69","John 10:30,36","John 11:27","John 19:7","John 20:28,31","Ps 2:7","Ps 89:26-27","Matt 3:17","Matt 4:3,6","Matt 8:29","Matt 11:27","Matt 16:16","Matt 17:5","Matt 26:63","Matt 27:40,43,54","Mark 1:1,11","Luke 1:35","Luke 3:22","Rom 1:4","2 Cor 1:19","Heb 1:1-2,5-6","Heb 7:3","1 John 2:23","1 John 3:8","1 John 4:9,14-15","1 John 5:9-13,20","2 John 1:9","Rev 2:18"]}],"jhn.1.35":[{"a":"and two","r":["John 3:25-26","Mal 3:16"]}],"jhn.1.36":[{"a":"Behold","r":["John 1:29","Isa 45:22","Isa 65:1-2","Heb 12:2","1 Pet 1:19-20"]}],"jhn.1.37":[{"a":"and they","r":["John 1:43","John 4:39-42","Prov 15:23","Zech 8:21","Rom 10:17","Eph 4:29","Rev 22:17"]}],"jhn.1.38":[{"a":"turned","r":["Luke 14:25","Luke 15:20","Luke 19:5","Luke 22:61"]},{"a":"What","r":["John 18:4,7","John 20:15-16","Luke 7:24-27","Luke 18:40-41","Acts 10:21,29"]},{"a":"Rabbi","r":["John 1:49","John 3:2,26","John 6:25","Matt 23:7-8"]},{"a":"where","r":["John 12:21","Ruth 1:16","1 Kgs 10:8","Ps 27:4","Prov 3:18","Prov 8:34","Prov 13:20","Song 1:7-8","Luke 8:38","Luke 10:39"]}],"jhn.1.39":[{"a":"Come","r":["John 1:46","John 6:37","John 14:22-23","Prov 8:17","Matt 11:28-30"]},{"a":"abode","r":["John 4:40","Acts 28:30-31","Rev 3:20"]},{"a":"about","r":["Luke 24:29"]}],"jhn.1.4":[{"a":"him","r":["John 5:21,26","John 11:25","John 14:6","1 Cor 15:45","Col 3:4","1 John 1:2","1 John 5:11","Rev 22:1"]},{"a":"the life","r":["John 1:8-9","John 8:12","John 9:5","John 12:35,46","Ps 84:11","Isa 35:4-5","Isa 42:6-7,16","Ps 49:6","Ps 60:1-3","Mal 4:2","Matt 4:16","Luke 1:78-79","Luke 2:32","Acts 26:23","Eph 5:14","1 John 1:5-7","Rev 22:16"]}],"jhn.1.40":[{"a":"Andrew","r":["John 6:8","Matt 4:18","Matt 10:2","Acts 1:13"]}],"jhn.1.41":[{"a":"first","r":["John 1:36-37,45","John 4:28-29","2 Kgs 7:9","Isa 2:3-5","Luke 2:17,38","Acts 13:32-33","1 John 1:3"]},{"a":"the Messias","r":["John 4:25","Dan 9:25-26"]},{"a":"Christ","r":["Ps 2:2","Ps 45:7","Ps 89:20","Isa 11:2","Isa 61:1","Luke 4:18-21","Acts 4:27","Acts 10:38","Heb 1:8-9"]}],"jhn.1.42":[{"a":"Thou art","r":["John 1:47-48","John 2:24-25","John 6:70-71","John 13:18"]},{"a":"the son","r":["John 21:15-17"]},{"a":"Jonas","r":["Matt 16:17"]},{"a":"Barjona","r":["1 Cor 1:12","1 Cor 3:22","1 Cor 9:5","1 Cor 15:5","Gal 2:9"]},{"a":"A stone","r":["John 21:2","Matt 10:2","Matt 16:18","Mark 3:16","Luke 5:8","Luke 6:14"]}],"jhn.1.43":[{"a":"and findeth","r":["Isa 65:1","Matt 4:18-21","Matt 9:9","Luke 19:10","Phil 3:12","1 John 4:19"]}],"jhn.1.44":[{"a":"Philip","r":["John 12:21","John 14:8-9","Matt 10:3","Mark 3:18","Luke 6:14","Acts 1:13"]},{"a":"Bethsaida","r":["Matt 11:21","Mark 6:45","Mark 8:22","Luke 9:10","Luke 10:13"]}],"jhn.1.45":[{"a":"Nathanael","r":["John 21:2"]},{"a":"of whom","r":["John 5:45-46","Gen 3:15","Gen 22:18","Gen 49:10","Deut 18:18-22","Luke 24:27,44"]},{"a":"and the","r":["Isa 4:2","Isa 7:14","Isa 9:6","Isa 53:2","Mic 5:2","Zech 6:12","Zech 9:9","Luke 24:27"]},{"a":"Jesus","r":["John 18:5,7","John 19:19","Matt 2:23","Matt 21:11","Mark 14:67","Luke 2:4","Acts 2:22","Acts 3:6","Acts 10:38","Acts 22:8","Acts 26:9"]},{"a":"the son","r":["Matt 13:55","Mark 6:3","Luke 4:22"]}],"jhn.1.46":[{"a":"Can","r":["John 7:41-42,52","Luke 4:28-29"]},{"a":"Come","r":["John 4:29","Luke 12:57","1 Thess 5:21"]}],"jhn.1.47":[{"a":"Behold","r":["John 8:31,39","Rom 2:28-29","Rom 9:6","Phil 3:3"]},{"a":"in","r":["Ps 32:2","Ps 73:1","1 Pet 2:1,22","Rev 14:5"]}],"jhn.1.48":[{"a":"when","r":["John 2:25","Gen 32:24-30","Ps 139:1-2","Isa 65:24","Matt 6:6","1 Cor 4:5","1 Cor 14:25","Rev 2:18-19"]}],"jhn.1.49":[{"a":"thou","r":["John 1:18,34","John 20:28-29","Matt 14:33"]},{"a":"the King","r":["John 12:13-15","John 18:37","John 19:19-22","Ps 2:6","Ps 110:1","Isa 9:7","Jer 23:5-6","Ezek 37:21-25","Dan 9:25","Hos 3:5","Mic 5:2","Zeph 3:15","Zech 6:12-13","Zech 9:9","Matt 2:2","Matt 21:5","Matt 27:11,42","Luke 19:38"]}],"jhn.1.5":[{"a":"And the light shineth in darkness; and the darkness comprehended it not.","r":["John 1:10","John 3:19-20","John 12:36-40","Job 24:13-17","Prov 1:22,29-30","Rom 1:28","1 Cor 2:14"]}],"jhn.1.50":[{"a":"Because","r":["John 20:29","Luke 1:45","Luke 7:9"]},{"a":"thou shalt","r":["John 11:40","Matt 13:12","Matt 25:29"]}],"jhn.1.51":[{"a":"Verily","r":["John 3:3,5","John 5:19,24-25","John 6:26,32,47,53","John 8:34,51,58","John 10:1,7","John 12:24","John 13:16","John 13:20-21,38","John 14:12","John 16:20,23","John 21:18"]},{"a":"Hereafter","r":["Ezek 1:1","Matt 3:16","Mark 1:10","Luke 3:21","Acts 7:56","Acts 10:11","Rev 4:1","Rev 19:11"]},{"a":"and the","r":["Gen 28:12","Dan 7:9-10","Matt 4:11","Luke 2:9,13","Luke 22:43","Luke 24:4","Acts 1:10-11","2 Thess 1:7","1 Tim 3:16","Heb 1:14","Jude 1:14"]},{"a":"the Son","r":["John 3:13-14","John 5:27","John 12:23-24","Dan 7:13-14","Zech 13:7","Matt 9:6","Matt 16:13-16","Matt 16:27-28","Matt 25:31","Matt 26:24","Mark 14:62","Luke 22:69"]}],"jhn.1.6":[{"a":"A. M. 3999. B.C. 5. a man","r":["John 1:33","John 3:28","Isa 40:3-5","Mal 3:1","Mal 4:5-6","Matt 3:1-11","Matt 11:10","Matt 21:25","Mark 1:1-8","Luke 1:15-17,76","Luke 3:2-20","Acts 13:24"]},{"a":"John","r":["Luke 1:13,61-63"]}],"jhn.1.7":[{"a":"a witness","r":["John 1:19,26-27,32-34,36","John 3:26-36","John 5:33-35","Acts 19:4"]},{"a":"that","r":["John 1:9","John 3:26","Eph 3:9","1 Tim 2:4","Titus 2:11","2 Pet 3:9"]}],"jhn.1.8":[{"a":"that light","r":["John 1:20","John 3:28","Acts 19:4"]}],"jhn.1.9":[{"a":"the true","r":["John 1:4","John 6:32","John 14:6","John 15:1","Isa 49:6","Matt 6:23","1 John 1:8","1 John 2:8","1 John 5:20"]},{"a":"every","r":["John 1:7","John 7:12","John 12:46","Isa 8:20","1 Thess 5:4-7"]}],"jhn.14.1":[{"a":"not","r":["John 14:27-28","John 11:33","John 12:27","John 16:3,6,22-23","Job 21:4-6","Job 23:15-16","Ps 42:5-6,8-11","Ps 43:5","Ps 77:2-3,10","Isa 43:1-2","Jer 8:18","Lam 3:17-23","2 Cor 2:7","2 Cor 4:8-10","2 Cor 12:9-10","1 Thess 3:3-4","2 Thess 2:2","Heb 12:12-13"]},{"a":"ye","r":["John 5:23","John 6:40","John 11:25-27","John 12:44","John 13:19","Isa 12:2-3","Isa 26:3","Acts 3:15-16","Eph 1:12-13,15","Eph 3:14-17","1 Pet 1:21","1 John 2:23-24","1 John 5:10-12"]}],"jhn.14.10":[{"a":"Believest","r":["John 14:20","John 1:1-3","John 10:30,38","John 11:26","John 17:21-23","1 John 5:7"]},{"a":"words","r":["John 3:32-34","John 5:19","John 6:38-40","John 7:16,28-29","John 8:28,38,40","John 12:49","John 17:8"]},{"a":"dwelleth","r":["Ps 68:16-18","2 Cor 5:19","Col 1:19","Col 2:9"]},{"a":"he","r":["John 5:17","Acts 10:38"]}],"jhn.14.11":[{"a":"or","r":["John 5:36","John 10:25,32,38","John 12:38-40","Matt 11:4-5","Luke 7:21-23","Acts 2:22","Heb 2:4"]}],"jhn.14.12":[{"a":"the","r":["Matt 21:21","Mark 11:13","Mark 16:17","Luke 10:17-19","Acts 3:6-8","Acts 4:9-12,16,33","Acts 8:7","Acts 9:34,40","Acts 16:18","1 Cor 12:10-11"]},{"a":"greater","r":["Acts 2:4-11,41","Acts 4:4","Acts 5:15","Acts 6:7","Acts 10:46","Acts 19:12","Rom 15:19"]},{"a":"because","r":["John 14:28","John 7:39","John 16:7","Acts 2:33"]}],"jhn.14.13":[{"a":"whatsoever","r":["John 15:7,16","John 16:23,26","Matt 7:7","Matt 21:22","Mark 11:24","Luke 11:9","Eph 3:20","Jas 1:5","Jas 5:16","1 John 3:22","1 John 5:14"]},{"a":"in my","r":["John 14:6","Eph 2:18","Eph 3:12,14,21","Col 3:17","Heb 4:15","Heb 7:25","Heb 13:15","1 Pet 2:5"]},{"a":"will","r":["John 14:14","John 4:10,14","John 5:19","John 7:37","John 10:30","John 16:7","2 Cor 12:8-10","Phil 4:13"]},{"a":"that","r":["John 12:44","John 13:31","John 17:4-5","Phil 2:9-11"]}],"jhn.14.15":[{"a":"If ye love me, keep my commandments.","r":["John 14:21-24","John 8:42","John 15:10-14","John 21:15-17","Matt 10:37","Matt 25:34-40","1 Cor 16:22","2 Cor 5:14-15","2 Cor 8:8-9","Gal 5:6","Eph 3:16-18","Eph 6:24","Phil 1:20-23","Phil 3:7-11","1 Pet 1:8","1 John 2:3-5","1 John 4:19-20","1 John 5:2-3"]}],"jhn.14.16":[{"a":"I will","r":["John 14:14","John 16:26-27","John 17:9-11,15,20","Rom 8:34","Heb 7:25","1 John 2:1"]},{"a":"another","r":["John 14:18,26","John 15:26","John 16:7-15","Acts 9:31","Acts 13:52","Rom 5:5","Rom 8:15-16,26-27","Rom 14:17","Rom 15:13","Gal 5:22","Phil 2:1"]},{"a":"abide","r":["John 4:14","John 16:22","Matt 28:20","Eph 1:13-14","Col 3:3-4","2 Thess 2:16"]}],"jhn.14.17":[{"a":"the Spirit","r":["John 15:26","John 16:13","1 John 2:27","1 John 4:6"]},{"a":"whom","r":["Prov 14:10","1 Cor 2:14","Rev 2:17"]},{"a":"but","r":["John 14:16,23","Isa 57:15","Isa 59:21","Ezek 36:27","Rom 8:9,11,13-14","1 Cor 3:16","1 Cor 6:19","2 Cor 6:16","Eph 2:22","Eph 3:17","2 Tim 1:14","1 John 2:27","1 John 3:24","1 John 4:12-13"]},{"a":"shall","r":["Matt 10:20","Rom 8:10","1 Cor 14:15","2 Cor 13:5","Gal 4:6","Col 1:27","1 John 4:4"]}],"jhn.14.18":[{"a":"will not","r":["John 14:16,27","John 16:33","Ps 23:4","Isa 43:1","Isa 51:12","Isa 66:11-13","2 Cor 1:2-6","2 Thess 2:16","Heb 2:18"]},{"a":"comfortless","r":["Lam 5:3","Hos 14:3"]},{"a":"will come","r":["John 14:3,28","Ps 101:2","Hos 6:3","Matt 18:20","Matt 28:20"]}],"jhn.14.19":[{"a":"a little","r":["John 7:33","John 8:21","John 12:35","John 13:33","John 16:16,22"]},{"a":"because","r":["John 14:6","John 6:56-58","John 11:25","Rom 5:10","Rom 8:34","1 Cor 15:20,45","2 Cor 4:10-12","Col 3:3-4","Heb 7:25","1 John 1:1-3"]}],"jhn.14.2":[{"a":"my","r":["2 Cor 5:1","Heb 11:10,14-16","Heb 13:14","Rev 3:12,21","Rev 21:10-27"]},{"a":"if","r":["John 12:25-26","John 16:4","Luke 14:26-33","Acts 9:16","1 Thess 3:3-4","1 Thess 5:9","2 Thess 1:4-10","Titus 1:2","Rev 1:5"]},{"a":"I go","r":["John 13:33,36","John 17:24","Heb 6:20","Heb 9:8,23-26","Heb 11:16","Rev 21:2"]}],"jhn.14.20":[{"a":"ye shall","r":["John 14:10","John 10:38","John 17:7,11,21-23,26","2 Cor 5:19","Col 1:19","Col 2:9"]},{"a":"ye in","r":["John 6:56","John 15:5-7","Rom 8:1","Rom 16:7","1 Cor 1:30","2 Cor 5:17","2 Cor 12:2","2 Cor 13:5","Gal 2:20","Eph 2:10","Col 1:27","1 John 4:12"]}],"jhn.14.21":[{"a":"that hath","r":["John 14:15,23-24","John 15:14","Gen 26:3-5","Deut 10:12-13","Deut 11:13","Deut 30:6-8","Ps 119:4-6","Jer 31:31,33-34","Ezek 36:25-27","Luke 11:28","2 Cor 5:14-15","Jas 2:23-24","1 John 2:5","1 John 3:18-24","1 John 5:3","2 John 1:6","Rev 22:14"]},{"a":"that loveth","r":["John 14:23","John 15:9-10","John 16:27","John 17:23","Ps 35:27","Isa 62:2-5","Zeph 3:17","2 Thess 2:16","1 John 3:1"]},{"a":"and will","r":["John 14:18,22-23","John 16:14","Acts 18:9-11","Acts 22:18","2 Cor 3:18","2 Cor 4:6","2 Cor 12:8","2 Tim 4:17-18,22","1 John 1:1-3","Rev 2:17","Rev 3:20"]}],"jhn.14.22":[{"a":"Judas","r":["Matt 10:3"]},{"a":"Lebbaeus, Thaddaeus","r":["Mark 3:18"]},{"a":"Thaddaeus","r":["Luke 6:16","Acts 1:13","Jude 1:1"]},{"a":"how","r":["John 3:4,9","John 4:11","John 6:52,60","John 16:17-18"]}],"jhn.14.23":[{"a":"If","r":["John 14:15,21"]},{"a":"make","r":["John 14:17","John 5:17-19","John 6:56","John 10:30","Gen 1:26","Gen 11:7","Ps 90:1","Ps 91:1","Isa 57:15","Rom 8:9-11","1 John 2:24","1 John 4:4,15-16","Rev 3:20-21","Rev 7:15-17","Rev 21:22","Rev 22:3"]}],"jhn.14.24":[{"a":"that","r":["John 14:15,21-23","Matt 19:21","Matt 25:41-46","2 Cor 8:8-9","1 John 3:16-20"]},{"a":"and","r":["John 14:10","John 3:34","John 5:19,38","John 7:16,28","John 8:26,28,38,42","John 12:44-50"]}],"jhn.14.25":[{"a":"have","r":["John 14:29","John 13:19","John 15:11","John 16:1-4,12","John 17:6-8"]}],"jhn.14.26":[{"a":"Holy Ghost","r":["John 7:39","John 20:22","Ps 51:11","Isa 63:10","Matt 1:18,20","Matt 3:11","Matt 28:19","Mark 12:36","Mark 13:11","Luke 1:15,35,41,67","Luke 2:25","Luke 3:22","Luke 11:13","Acts 1:2,8","Acts 2:4","Acts 5:3","Acts 7:51,55","Acts 13:2,4","Acts 15:8,28","Acts 16:6","Acts 20:28","Acts 28:25","Rom 5:5","Rom 14:17","Rom 15:13,16","1 Cor 2:13","1 Cor 6:19","1 Cor 12:3","2 Cor 6:6","2 Cor 13:14","Eph 1:13","Eph 4:30","1 Thess 1:5-6","1 Thess 4:8","2 Tim 1:14","Titus 3:5","Heb 2:4","Heb 3:7","Heb 9:8","Heb 10:15","1 Pet 1:12","2 Pet 1:21","1 John 5:7","Jude 1:20"]},{"a":"whom","r":["John 14:16","John 15:26","John 16:7","Luke 24:49","Acts 1:4"]},{"a":"he","r":["John 6:45","John 16:13-14","Ps 25:8-9,12-14","Isa 54:13","Jer 31:33-34","1 Cor 2:10-13","Eph 1:17","1 John 2:20,27","Rev 2:11"]},{"a":"bring","r":["John 2:22","John 12:16","Acts 11:16","Acts 20:35"]}],"jhn.14.27":[{"a":"Peace I leave","r":["John 16:33","John 20:19,21,26","Num 6:26","Ps 29:11","Ps 72:2,7","Ps 85:10","Isa 9:6","Isa 32:15-17","Isa 54:7-10,13","Isa 55:12","Isa 57:19","Zech 6:13","Luke 1:79","Luke 2:14","Luke 10:5","Acts 10:36","Rom 1:7","Rom 5:1,10","Rom 8:6","Rom 15:13","1 Cor 1:3","2 Cor 5:18-21","Gal 1:3","Gal 5:22","Gal 6:16","Eph 2:14-17","Phil 4:7","Col 1:2,20","Col 3:15","2 Thess 1:2","2 Thess 3:16","Heb 7:2","Heb 13:20","Rev 1:4"]},{"a":"not","r":["Job 34:29","Ps 28:3","Lam 3:17","Dan 4:1","Dan 6:25"]},{"a":"afraid","r":["Ps 11:1","Ps 27:1","Ps 56:3,11","Ps 91:5","Ps 112:7","Prov 3:25","Isa 12:2","Isa 41:10,14","Jer 1:8","Ezek 2:6","Matt 10:26","Luke 12:4","Acts 18:9","2 Tim 1:7","Rev 2:10","Rev 21:8"]}],"jhn.14.28":[{"a":"heard","r":["John 14:3,18","John 16:16-22"]},{"a":"If","r":["John 16:7","Ps 47:5-7","Ps 68:9,18","Luke 24:51-53","1 Pet 1:8"]},{"a":"I go","r":["John 14:12","John 16:16","John 20:17"]},{"a":"Father","r":["John 5:18","John 10:30,38","John 13:16","John 20:21","Isa 42:1","Isa 49:5-7","Isa 53:11","Matt 12:18","1 Cor 11:3","1 Cor 15:24-28","Phil 2:6-11","Heb 1:2-3","Heb 2:9-15","Heb 3:1-4","Rev 1:11,17","Rev 1:18"]}],"jhn.14.29":[{"a":"And now I have told you before it come to pass, that, when it is come to pass, ye might believe.","r":["John 13:19","John 16:4-31","Matt 24:24-25"]}],"jhn.14.3":[{"a":"I will","r":["John 14:18-23,28","John 12:26","John 17:24","Matt 25:32-34","Acts 1:11","Acts 7:59-60","Rom 8:17","2 Cor 5:6-8","Phil 1:23","1 Thess 4:16-17","2 Thess 1:12","2 Thess 2:1","2 Tim 2:12","Heb 9:28","1 John 3:2-3","Rev 3:21","Rev 21:22-23","Rev 22:3-5"]}],"jhn.14.30":[{"a":"I","r":["John 16:12","Luke 24:44-49","Acts 1:3"]},{"a":"the","r":["John 12:31","John 16:11","Luke 22:53","2 Cor 4:4","Eph 2:2","Eph 6:12","Col 1:13","1 John 4:4","1 John 5:19","Rev 12:9","Rev 20:2-3,7-8"]},{"a":"and","r":["Luke 1:35","2 Cor 5:21","Heb 4:15","Heb 7:26","1 Pet 1:19","1 Pet 2:22","1 John 3:5-8"]}],"jhn.14.31":[{"a":"that the","r":["John 4:34","John 10:18","John 12:27","John 15:9","John 18:11","Ps 40:8","Matt 26:39","Phil 2:8","Heb 5:7-8","Heb 10:5-9","Heb 12:2-3"]},{"a":"Arise","r":["John 18:1-4","Matt 26:46","Luke 12:50"]}],"jhn.14.4":[{"a":"whither","r":["John 14:2,28","John 13:3","John 16:28","Luke 24:26"]},{"a":"and the","r":["John 3:16-17,36","John 6:40,68-69","John 10:9","John 12:26"]}],"jhn.14.5":[{"a":"Thomas","r":["John 20:25-28"]},{"a":"we know not","r":["John 15:12","Mark 8:17-18","Mark 9:19","Luke 24:25","Heb 5:11-12"]}],"jhn.14.6":[{"a":"I am","r":["John 10:9","Isa 35:8-9","Matt 11:27","Acts 4:12","Rom 5:2","Eph 2:18","Heb 7:25","Heb 9:8","Heb 10:19-22","1 Pet 1:21"]},{"a":"the truth","r":["John 1:14,17","John 8:32","John 15:1","John 18:37","Rom 15:8-9","2 Cor 1:19-20","Col 2:9,17","1 John 1:8","1 John 5:6,20","Rev 1:5","Rev 3:7,14","Rev 19:11"]},{"a":"the life","r":["John 14:19","John 1:4","John 5:21,25-29","John 6:33,51,57,68","John 8:51","John 10:28","John 11:25-26","John 17:2-3","Acts 3:15","Rom 5:21","1 Cor 15:45","Col 3:4","1 John 1:1-2","1 John 5:11-12","Rev 22:1,17"]},{"a":"no","r":["John 10:7,9","Acts 4:12","Rom 15:16","1 Pet 2:4","1 Pet 3:18","1 John 2:23","2 John 1:9","Rev 5:8-9","Rev 7:9-17","Rev 13:7-8","Rev 20:15"]}],"jhn.14.7":[{"a":"ye","r":["John 14:9-10,20","John 1:18","John 8:19","John 15:24","John 16:3","John 17:3,21,23","Matt 11:27","Luke 10:22","2 Cor 4:6","Col 1:15-17","Col 2:2-3","Heb 1:3"]},{"a":"from","r":["John 14:16-20","John 16:13-16","John 17:6,8,26"]}],"jhn.14.8":[{"a":"Philip","r":["John 1:43-46","John 6:5-7","John 12:21-22"]},{"a":"shew","r":["John 16:25","Exod 33:18-23","Exod 34:5-7","Job 33:26","Ps 17:15","Ps 63:2","Matt 5:8","Rev 22:3-5"]}],"jhn.14.9":[{"a":"Have","r":["Mark 9:19"]},{"a":"he","r":["John 14:7,20","John 12:45","Col 1:15","Phil 2:6","Heb 1:3"]},{"a":"how","r":["Gen 26:9","Ps 11:1","Jer 2:23","Luke 12:56","1 Cor 15:12"]}],"jhn.15.1":[{"a":"true","r":["John 1:9,17","John 6:32,55","1 John 2:8"]},{"a":"vine","r":["Gen 49:10-11","Ps 80:8-19","Isa 4:2","Isa 5:1-7","Jer 2:21","Jer 12:10","Ezek 15:2-6","Hos 10:1","Zech 3:8","Matt 21:33","Luke 13:6"]},{"a":"husbandman","r":["Song 7:12","Song 8:11-12","Isa 27:2-3","Isa 60:21","Isa 61:3","Matt 20:1","Mark 12:1","1 Cor 3:9"]}],"jhn.15.10":[{"a":"ye keep","r":["John 14:15,21","1 Cor 7:19","1 Thess 4:1","2 Pet 2:21","1 John 2:5","1 John 3:21-24","1 John 5:3","Rev 22:14"]},{"a":"even","r":["John 4:34","John 8:29","John 12:49","John 14:31","John 17:4","Isa 42:1-4","Matt 3:15-17","Heb 7:26","Heb 10:5-10","1 John 2:1-2"]}],"jhn.15.11":[{"a":"my","r":["Isa 53:11","Isa 62:4","Jer 32:41","Jer 33:9","Zeph 3:17","Luke 15:5,9,23,32","1 John 1:4"]},{"a":"your","r":["John 16:24,33","John 17:13","Rom 15:13","2 Cor 1:24","Eph 5:18","Phil 1:25","1 Thess 5:16","1 Pet 1:8","2 John 1:12"]}],"jhn.15.12":[{"a":"This is my commandment, That ye love one another, as I have loved you.","r":["John 13:34","Rom 12:10","Eph 5:2","1 Thess 3:12","1 Thess 4:9","2 Thess 1:3","1 Pet 1:22","1 Pet 3:8","1 Pet 4:8","1 John 2:7-10","1 John 3:11-18,23","1 John 4:21"]}],"jhn.15.13":[{"a":"Greater love hath no man than this, that a man lay down his life for his friends.","r":["John 10:11,15","Rom 5:6-8","Eph 5:2","1 John 4:7-11"]}],"jhn.15.14":[{"a":"my","r":["John 14:15,28","2 Chr 20:7","Song 5:1","Isa 41:8","Matt 12:50","Luke 12:4","Jas 2:23"]},{"a":"if","r":["John 2:5","John 13:17","John 14:21","1 John 5:3"]}],"jhn.15.15":[{"a":"I call","r":["John 15:20","John 12:26","John 13:16","John 20:17","Gal 4:6","Phlm 1:16","Jas 1:1","2 Pet 1:1","Jude 1:1","Rev 1:1"]},{"a":"friends","r":["Jas 2:23"]},{"a":"all","r":["John 4:19","John 17:6-8,26","Gen 18:17-19","2 Kgs 6:8-12","Ps 25:14","Amos 3:7","Matt 13:11","Luke 10:23","Acts 20:27","Rom 16:25-26","1 Cor 2:9-12","Eph 1:9","Eph 3:5","Col 1:26","1 Pet 1:11"]}],"jhn.15.16":[{"a":"have not","r":["John 15:19","John 6:70","John 13:18","Luke 6:13","Acts 1:24","Acts 9:15","Acts 10:41","Acts 22:14","Rom 9:11-16,21","1 John 4:10,19"]},{"a":"ordained","r":["John 20:21-23","John 21:15-17","Isa 49:1-3","Jer 1:5-7","Matt 28:18-19","Mark 16:15-16","Luke 24:47-49","Acts 1:8","Rom 1:5","Rom 15:15-16","1 Cor 9:16-18","Gal 1:15","Eph 2:10","Col 1:23","1 Tim 2:7","2 Tim 1:11","2 Tim 2:2","Titus 1:5"]},{"a":"bring","r":["John 15:8","Prov 11:30","Isa 27:6","Isa 55:10-13","Mic 5:7","Rom 1:13","Rom 15:16-19","1 Cor 3:6-7","Col 1:6","Jas 3:18"]},{"a":"that your","r":["Gen 18:18","Ps 71:18","Ps 78:4-6","Ps 145:4","Zech 1:4-6","Acts 20:25-28","Rom 15:4","1 Cor 10:11","2 Tim 3:15-17","Heb 11:4","1 Pet 1:14-21","1 Pet 3:2,15"]},{"a":"that whatsoever","r":["John 15:7","John 14:13-14","John 16:23-24","Matt 21:22"]}],"jhn.15.17":[{"a":"These things I command you, that ye love one another.","r":["John 15:12","1 Pet 2:17","1 John 3:14-17"]}],"jhn.15.18":[{"a":"If the world hate you, ye know that it hated me before it hated you.","r":["John 15:23-25","John 3:20","John 7:7","1 Kgs 22:8","Isa 49:7","Isa 53:3","Zech 11:8","Matt 5:11","Matt 10:22","Matt 24:9","Mark 13:13","Luke 6:22","Heb 12:2","Jas 4:4","1 John 3:1,3,13"]}],"jhn.15.19":[{"a":"were of the world","r":["Luke 6:32","1 John 4:4-5"]},{"a":"because","r":["John 15:16","John 17:14-16","Eph 1:4-11","Eph 2:2-5","Titus 3:3-7","1 Pet 2:9-12","1 Pet 4:3","1 John 3:12","1 John 5:19-20","Rev 12:9,17","Rev 20:7-9"]}],"jhn.15.2":[{"a":"branch","r":["John 17:12","Matt 3:10","Matt 15:13","Matt 21:19","Luke 8:13","Luke 13:7-9","1 Cor 13:1","Heb 6:7-8","1 John 2:19"]},{"a":"and","r":["Job 17:9","Ps 51:7-13","Prov 4:18","Isa 27:9","Isa 29:19","Hos 6:3","Mal 3:3","Matt 3:12","Matt 13:12,33","Rom 5:3-5","Rom 8:28","2 Cor 4:17-18","Phil 1:9-11","1 Thess 5:23-24","Titus 2:14","Heb 6:7","Heb 12:10-11,15","Rev 3:19"]},{"a":"may","r":["John 15:8,16","Gal 5:22-23","Phil 1:11","Col 1:5-10"]}],"jhn.15.20":[{"a":"word","r":["John 5:16","John 7:32","John 8:59","John 10:31","John 11:57","John 13:16","Matt 10:24","Luke 2:34","Luke 6:40","Acts 4:27-30","Acts 7:52-60","1 Thess 2:15"]},{"a":"if they have kept","r":["1 Sam 8:7","Isa 53:1-3","Ezek 3:7"]}],"jhn.15.21":[{"a":"all","r":["John 16:3","Ps 69:7","Isa 66:5","Matt 5:11","Matt 10:18,22,39","Matt 24:9","Luke 6:22","Acts 9:16","1 Pet 4:13"]},{"a":"because","r":["John 8:19,54","Acts 17:23","Acts 28:25-27","Rom 1:28","1 Cor 2:8","1 Cor 15:34","2 Cor 4:3-6","2 Thess 1:8","1 John 2:3-4"]}],"jhn.15.22":[{"a":"they","r":["John 3:18-21","John 9:41","John 12:48","John 19:11","Ezek 2:5","Ezek 33:31-33","Luke 12:46","Acts 17:30","2 Cor 2:14-16","Heb 6:4-8","Jas 4:17"]},{"a":"cloke","r":["Rom 1:20","Rom 2:1","1 Pet 2:16"]}],"jhn.15.23":[{"a":"He that hateth me hateth my Father also.","r":["John 8:40-42","1 John 2:23","2 John 1:9"]}],"jhn.15.24":[{"a":"If","r":["John 3:2","John 5:36","John 7:31","John 9:32","John 10:32,37","John 11:47-50","John 12:10,37-40","Matt 9:33","Matt 11:5","Matt 11:20-24","Mark 2:12","Luke 10:12-16","Luke 19:37-40","Luke 24:19","Acts 2:22","Acts 10:38","Heb 2:3-4"]},{"a":"but","r":["John 6:36","John 12:45","John 14:9","Matt 21:32"]},{"a":"hated","r":["Exod 20:5","Deut 5:9","Ps 81:15","Prov 8:36","Rom 1:30","Rom 8:7-8","2 Tim 3:4","Jas 4:4"]}],"jhn.15.25":[{"a":"the","r":["John 10:34","John 19:36","Luke 24:44","Rom 3:19"]},{"a":"They","r":["Ps 7:4","Ps 35:19","Ps 69:4","Ps 109:3"]},{"a":"without","r":["Matt 10:8","Rom 3:24","2 Cor 11:7","Gal 2:21","2 Thess 3:8","Rev 21:6","Rev 22:17"]}],"jhn.15.26":[{"a":"when","r":["John 14:16-17,26","John 16:7,13-14","Luke 24:49","Acts 2:33"]},{"a":"which","r":["John 8:42","Rev 22:1"]},{"a":"he","r":["John 16:14-15","Acts 2:32-33","Acts 5:32","Acts 15:8","1 Cor 1:6","Heb 2:4","1 John 5:6-10"]}],"jhn.15.27":[{"a":"ye also","r":["John 21:24","Luke 24:48","Acts 1:8,21-22","Acts 3:15","Acts 4:20,33","Acts 10:39-42","Acts 13:31","Acts 18:5","Acts 23:11","1 Pet 5:1,12","2 Pet 1:16-18","Rev 1:2,9"]},{"a":"have","r":["Mark 1:1","Luke 1:2-3","1 John 1:1-2"]}],"jhn.15.3":[{"a":"Now ye are clean through the word which I have spoken unto you.","r":["John 13:10","John 17:17","Eph 5:26","1 Pet 1:22"]}],"jhn.15.4":[{"a":"Abide","r":["John 6:68-69","John 8:31","Song 8:5","Luke 8:15","Acts 11:23","Acts 14:22","Gal 2:20","Col 1:23","Col 2:6","1 Thess 3:5","Heb 10:39","1 John 2:6,24-28","2 John 1:9","Jude 1:20-21"]},{"a":"I","r":["John 6:56","John 14:20","John 17:23","Rom 8:9-10","2 Cor 13:5","Eph 3:17","Col 1:27"]},{"a":"As","r":["Isa 27:10-11","Ezek 15:2-5","Hos 14:8","2 Cor 12:8-10","Gal 2:20","Phil 1:11"]}],"jhn.15.5":[{"a":"vine","r":["Rom 12:5","1 Cor 10:16","1 Cor 12:12,27","1 Pet 2:4"]},{"a":"same","r":["John 12:24","Prov 11:30","Hos 4:8","Luke 13:6-9","Rom 6:22","Rom 7:4","2 Cor 9:10","Gal 5:22","Eph 5:9","Phil 1:11","Phil 4:13,17","Col 1:6,10","Jas 1:17","2 Pet 1:2-18","2 Pet 3:18"]},{"a":"without","r":["Acts 4:12"]},{"a":"can","r":["John 5:19","John 9:33","2 Cor 13:8","Phil 4:13"]}],"jhn.15.6":[{"a":"he","r":["Job 15:30","Ps 80:15","Isa 14:19","Isa 27:10","Ezek 15:3-7","Ezek 17:9","Ezek 19:12-14","Matt 3:10","Matt 7:19","Matt 13:41","Matt 27:5","Heb 6:7-8","Heb 10:27","2 Pet 2:20","1 John 2:19","Jude 1:12-13","Rev 20:15","Rev 21:8"]}],"jhn.15.7":[{"a":"my","r":["John 8:37","Deut 6:6","Job 23:12","Ps 119:11","Prov 4:4","Jer 15:16","Col 3:16","1 John 2:14,27","2 John 1:1-2"]},{"a":"ye shall","r":["John 15:16","John 14:13","John 16:23","Job 22:26","Ps 37:4","Prov 10:24","Isa 58:8","Gal 4:2","Gal 5:16","1 John 3:22","1 John 5:14"]}],"jhn.15.8":[{"a":"is","r":["Ps 92:12-15","Isa 60:21","Isa 61:3","Hag 1:8","Matt 5:16","1 Cor 6:20","1 Cor 10:31","2 Cor 9:10-15","Phil 1:11","Titus 2:5,10","1 Pet 2:12","1 Pet 4:11"]},{"a":"so","r":["John 8:31","John 13:35","Matt 5:44","Luke 6:35"]}],"jhn.15.9":[{"a":"the Father","r":["John 15:13","John 17:23,26","Eph 3:18","Rev 1:5"]},{"a":"continue","r":["John 15:11","1 John 2:28","Jude 1:20"]}],"jhn.16.1":[{"a":"These things have I spoken unto you, that ye should not be offended.","r":["John 16:4","John 15:11","Matt 11:6","Matt 13:21,57","Matt 24:10","Matt 26:31-33","Rom 14:21","Phil 1:10","1 Pet 2:8"]}],"jhn.16.10":[{"a":"righteousness","r":["Isa 42:21","Isa 45:24-25","Jer 23:5-6","Dan 9:24","Acts 2:32","Rom 1:17","Rom 3:21-26","Rom 5:17-21","Rom 8:33-34","Rom 10:3-4","1 Cor 1:30","1 Cor 15:14-20","2 Cor 5:21","Gal 5:5","Phil 3:7-9","1 Tim 3:16","Heb 10:5-13"]},{"a":"because","r":["John 3:14","John 5:32"]}],"jhn.16.11":[{"a":"judgment","r":["John 5:22-27","Matt 12:18,36","Acts 10:42","Acts 17:30-31","Acts 24:25","Acts 26:18","Rom 2:2-4,16","Rom 14:10-12","1 Cor 4:5","1 Cor 6:3-4","2 Cor 5:10-11","Heb 6:2","Heb 9:27","2 Pet 2:4-9","2 Pet 3:7","Rev 1:7","Rev 20:11-15"]},{"a":"the","r":["John 12:31","John 14:30","Gen 3:15","Ps 68:18","Isa 49:24-26","Luke 10:18","Rom 16:20","2 Cor 4:4","Eph 2:2","Col 2:15","Heb 2:14","1 John 3:8","Rev 12:7-10","Rev 20:2-3,10"]}],"jhn.16.12":[{"a":"yet","r":["John 14:30","John 15:15","Acts 1:3"]},{"a":"ye","r":["Mark 4:33","1 Cor 3:1-2","Heb 5:11-14"]}],"jhn.16.13":[{"a":"Spirit","r":["John 14:17","John 15:26","1 John 4:6"]},{"a":"will guide","r":["John 14:26","1 Cor 2:10-13","Eph 4:7-15","1 John 2:20,27"]},{"a":"for","r":["John 3:32","John 7:16-18","John 8:38","John 12:49"]},{"a":"he will shew","r":["Joel 2:28","Acts 2:17-18","Acts 11:28","Acts 20:23","Acts 21:9-11","Acts 27:24","2 Thess 2:3,12","1 Tim 4:1-3","2 Tim 3:1-5","2 Pet 2:1-22","Rev 1:1,19","Rev 6:1-17","Rev 22:1-21"]}],"jhn.16.14":[{"a":"glorify","r":["John 16:9-10","Acts 2:32-36","Acts 4:10-12","1 Cor 12:3","1 Pet 1:10-12","1 Pet 2:7","1 John 4:1-3,13-14","1 John 5:6"]},{"a":"for","r":["John 15:26","Zech 12:10","1 Cor 2:8-10","2 Cor 3:14-18","2 Cor 4:6","Gal 5:5","1 John 3:23-24","1 John 4:13-14","1 John 5:20","Rev 19:10"]}],"jhn.16.15":[{"a":"All things that the Father hath are mine: therefore said I, that he shall take of mine, and shall shew it unto you.","r":["John 3:35","John 10:29-30","John 13:3","John 17:2,10","Matt 11:27","Matt 28:18","Luke 10:22","Col 1:19","Col 2:3,9"]}],"jhn.16.16":[{"a":"a little while","r":["John 20:19-29","John 21:1-23","Acts 1:3","Acts 10:40-41","1 Cor 15:5-9"]},{"a":"because","r":["John 16:28","John 13:3","John 17:5,13","Mark 16:19","Heb 12:2"]}],"jhn.16.17":[{"a":"said","r":["John 16:1,5,19","John 12:16","John 14:5,22","Mark 9:10,32","Luke 9:45","Luke 18:34"]}],"jhn.16.18":[{"a":"we","r":["Matt 16:9-11","Luke 24:25","Heb 5:12"]}],"jhn.16.19":[{"a":"Jesus","r":["John 16:30","John 2:24-25","John 21:17","Ps 139:1-4","Matt 6:8","Matt 9:4","Mark 9:33-34","Heb 4:13","Rev 2:23"]},{"a":"A little","r":["John 16:16","John 7:33","John 13:33","John 14:19"]}],"jhn.16.2":[{"a":"shall","r":["John 9:22,34","John 12:42","Luke 6:22","1 Cor 4:13"]},{"a":"the time","r":["Isa 65:5","Matt 10:28","Matt 24:9","Acts 5:33","Acts 6:13-14","Acts 7:56-60","Acts 8:1-3","Acts 9:1-2","Acts 22:3-4,19-23","Acts 26:9-11","Rom 10:2-3","Gal 1:13-14","Phil 3:6"]}],"jhn.16.20":[{"a":"That","r":["John 16:6,33","John 19:25-27","Mark 14:72","Mark 16:10","Luke 22:45,62","Luke 23:47-49","Luke 24:17,21"]},{"a":"but the","r":["Job 20:5","Matt 21:38","Matt 27:39-44,62-66","Mark 15:29-32","Rev 11:10","Rev 18:7"]},{"a":"your","r":["Ps 30:5,11","Ps 40:1-3","Ps 97:11","Ps 126:5-6","Isa 12:1","Isa 25:8-9","Isa 61:3","Isa 66:5","Jer 31:9-14,25","Matt 5:4","Luke 6:21","Acts 2:46-47","Acts 5:41","Rom 5:2-3,11","2 Cor 6:10","Gal 5:22","1 Thess 1:6","2 Thess 2:16-17","Jas 1:2","1 Pet 1:6-8","Jude 1:24","Rev 7:14-17"]}],"jhn.16.21":[{"a":"woman","r":["Gen 3:16","Isa 26:16-18","Jer 30:6-7","Hos 13:13-14","Mic 4:10","Rev 12:2-5"]},{"a":"for","r":["Gen 21:6-7","Gen 30:23-24","1 Sam 1:26-27","Ps 113:9","Luke 1:57-58","Gal 4:27"]}],"jhn.16.22":[{"a":"ye now","r":["John 16:6,20"]},{"a":"But","r":["John 14:1,27","John 20:19-20","John 21:7","Isa 25:9","Isa 65:13-14","Isa 66:9-14","Matt 28:8","Luke 24:41,51-53","Acts 2:46","Acts 13:52","1 Pet 1:8"]},{"a":"and your","r":["John 4:14","Job 34:29","Ps 146:2","Isa 12:2-4","Isa 51:11-12","Isa 54:7-8","Isa 65:18-19","Hab 3:17-18","Luke 10:42","Luke 16:25","Luke 19:26","Acts 5:41","Acts 16:25","Acts 20:23-24","Rom 8:35-39","1 Thess 3:7-9","2 Thess 2:16","Heb 6:18","Heb 10:34","1 Pet 1:8","1 Pet 4:13-14"]}],"jhn.16.23":[{"a":"ask","r":["John 16:19","John 13:36-37","John 14:5,22","John 15:15","John 21:20-21"]},{"a":"Whatsoever","r":["John 14:13-14","John 15:7,16","Isa 65:24","Matt 7:7","Matt 21:22","Eph 2:18","Eph 3:14-20","1 Tim 2:5-6","Heb 4:14-16","Heb 7:25-26","Heb 10:19-23","1 John 2:1","1 John 5:14-16"]}],"jhn.16.24":[{"a":"in","r":["Gen 32:9","1 Kgs 18:36","2 Kgs 19:15","Matt 6:9","Eph 1:16-17","1 Thess 3:11-13","2 Thess 1:2","2 Thess 2:16-17"]},{"a":"ask","r":["Matt 7:7-8","Jas 4:2-3"]},{"a":"that","r":["John 16:23","John 15:11","1 John 1:3-4","2 John 1:12"]}],"jhn.16.25":[{"a":"proverbs","r":["John 16:12,16-17","Ps 49:4","Ps 78:2","Prov 1:6","Matt 13:10-11,34-35","Mark 4:13"]},{"a":"but","r":["John 16:28-29","Acts 2:33-36","2 Cor 3:12-18","2 Cor 4:2"]}],"jhn.16.26":[{"a":"that","r":["John 14:16","John 17:9,19,24","Rom 8:34"]}],"jhn.16.27":[{"a":"the Father","r":["John 14:21,23","John 17:23,26","Zeph 3:17","Heb 12:6","Jude 1:20-21","Rev 3:9,19"]},{"a":"because","r":["John 8:42","John 21:15-17","Matt 10:37","1 Cor 16:22","2 Cor 5:14","Eph 6:24","1 Pet 1:8","1 John 4:19"]},{"a":"and have","r":["John 16:30","John 3:13","John 7:29","John 17:7-8,25","Rom 8:3","1 Cor 15:47","Gal 4:4","1 Tim 1:15"]}],"jhn.16.28":[{"a":"came","r":["John 8:14","John 13:1,3"]},{"a":"I leave","r":["John 16:5,16","John 14:28","John 17:5,11,13","Luke 9:51","Luke 24:51","Acts 1:9-11"]}],"jhn.16.3":[{"a":"because","r":["John 8:19,55","John 15:21,23","John 17:3,25","Luke 10:22","1 Cor 2:8","2 Cor 4:3-6","2 Thess 1:8","2 Thess 2:10-12","1 Tim 1:13","1 John 3:1","1 John 4:8","1 John 5:20"]}],"jhn.16.30":[{"a":"are","r":["John 16:17","John 5:20","John 21:17","Heb 4:13"]},{"a":"by","r":["John 17:8"]}],"jhn.16.31":[{"a":"Do","r":["John 13:38","Luke 9:44-45"]}],"jhn.16.32":[{"a":"the hour","r":["John 4:21,23","John 5:25,28","John 12:23"]},{"a":"that","r":["Zech 13:7","Matt 26:31,56","Mark 14:27,50","Acts 8:1","2 Tim 4:16-17"]},{"a":"every","r":["John 20:10"]},{"a":"yet","r":["John 8:16,29","John 14:10-11","Isa 50:6-9"]}],"jhn.16.33":[{"a":"in me","r":["John 14:27","Ps 85:8-11","Isa 9:6-7","Mic 5:5","Luke 2:14","Luke 19:38","Rom 5:1-2","Eph 2:14-17","Phil 4:7","Col 1:20","2 Thess 3:16","Heb 7:2","Heb 13:20-21"]},{"a":"In the","r":["John 15:19-21","Acts 14:22","Rom 8:36","2 Cor 7:4","1 Thess 3:4","2 Tim 3:12","Heb 11:25","1 Pet 5:9","Rev 7:14"]},{"a":"but","r":["John 14:1","Acts 9:31","Acts 23:11","Acts 27:22,25","2 Cor 1:3","2 Cor 13:11","1 Thess 3:7"]},{"a":"I","r":["John 16:11","John 12:31","1 Sam 17:51-52","Ps 68:18","Rom 8:37","Gal 1:4","Gal 6:14","1 John 4:4","1 John 5:4"]}],"jhn.16.4":[{"a":"that when","r":["John 13:19","John 14:29","Isa 41:22-23","Matt 10:7","Matt 24:25","Mark 13:23","Luke 21:12-13","Acts 9:16","Acts 20:23-24","2 Pet 1:14"]},{"a":"because","r":["John 17:12-13","Matt 9:15","Mark 2:19"]}],"jhn.16.5":[{"a":"I","r":["John 16:10,16,28","John 6:62","John 7:33","John 13:3","John 14:28","John 17:4,13","Eph 4:7-11","Heb 1:3","Heb 12:2"]},{"a":"Whither","r":["John 13:36","John 14:4-6"]}],"jhn.16.6":[{"a":"But because I have said these things unto you, sorrow hath filled your heart.","r":["John 16:20-22","John 14:1,27-28","John 20:11-15","Luke 22:45","Luke 24:17"]}],"jhn.16.7":[{"a":"I tell","r":["John 8:45-46","Luke 4:25","Luke 9:27","Acts 10:34"]},{"a":"It","r":["John 11:50-52","John 14:3,28","Rom 8:28","2 Cor 4:17"]},{"a":"the Comforter","r":["John 7:39","John 14:16-17,26","John 15:26"]},{"a":"but","r":["Ps 68:18","Luke 24:49","Acts 1:4-5","Acts 2:33","Eph 4:8-13"]}],"jhn.16.8":[{"a":"he will","r":["Zech 12:10","Acts 2:37","Acts 16:29-30"]},{"a":"reprove","r":["John 8:9,46","1 Cor 14:24","Jude 1:15"]}],"jhn.16.9":[{"a":"Of sin, because they believe not on me;","r":["John 3:18-21","John 5:40-44","John 8:23-24,42-47","John 12:47-48","John 15:22-25","Mark 16:16","Acts 2:22-38","Acts 3:14-19","Acts 7:51-54","Acts 26:9-10","Rom 3:19-20","Rom 7:9","1 Thess 2:15-16","1 Tim 1:13","Heb 3:12","Heb 10:28-29"]}],"jhn.17.1":[{"a":"and lifted","r":["John 11:41","Ps 121:1-2","Ps 123:1","Isa 38:14","Luke 18:13"]},{"a":"the hour","r":["John 7:30","John 8:20","John 12:23,27-28","John 13:1","John 16:32","Mark 14:41","Luke 22:53"]},{"a":"glorify","r":["John 17:4-5","John 7:39","John 11:4","John 13:31-32","Acts 3:13","Phil 2:9-11","1 Pet 1:21"]}],"jhn.17.10":[{"a":"all","r":["John 10:30","John 16:14-15","1 Cor 3:21-23","Col 1:15-19","Col 2:9"]},{"a":"and I","r":["John 5:23","John 11:4","John 12:23","Acts 19:17","Gal 1:24","Phil 1:20","Phil 2:9-11","2 Thess 1:10,12","1 Pet 2:9","Rev 5:8-14"]}],"jhn.17.11":[{"a":"I am","r":["John 17:13","John 13:1,3","John 16:28","Acts 1:9-11","Acts 3:21","Heb 1:3","Heb 9:24"]},{"a":"but","r":["John 17:14-18","John 15:18-21","John 16:33","Matt 10:16","Jas 4:4","1 John 3:12","1 John 5:19"]},{"a":"Holy","r":["John 17:25","Matt 5:48","1 Pet 1:15-17","Rev 4:8","Rev 15:4"]},{"a":"keep","r":["John 17:12,15","John 10:29-30","Ps 17:8-9","Isa 27:3","1 Pet 1:5","Jude 1:1,24"]},{"a":"thine","r":["Ps 79:9","Prov 18:10","Isa 64:2","Jer 14:7,21","Ezek 20:9,22,44","Matt 6:9","Rom 9:17"]},{"a":"that","r":["John 17:21-22","John 10:30","John 14:20","Rom 15:5-6","1 Cor 1:10","1 Cor 12:12-13","Eph 4:4"]}],"jhn.17.12":[{"a":"I kept","r":["John 6:37,39-40","John 10:27-28","Heb 2:13"]},{"a":"and","r":["John 13:18","John 18:9","Luke 4:26-27","1 John 2:19"]},{"a":"the son","r":["John 6:70-71","John 13:18","2 Thess 2:3"]},{"a":"that","r":["Ps 109:6-19","Acts 1:16-20,25"]}],"jhn.17.13":[{"a":"come","r":["John 17:1","John 13:3","Heb 12:2"]},{"a":"that","r":["John 3:29","John 15:11","John 16:22-24,33","Neh 8:10","Ps 43:4","Ps 126:5","Acts 13:52","Rom 14:17","Gal 5:22","1 John 1:4","2 John 1:12"]}],"jhn.17.14":[{"a":"the world","r":["John 7:7","John 15:18-21","Gen 3:15","Prov 29:27","Zech 11:8","Matt 10:24-25","1 Pet 4:4-5","1 John 3:12"]},{"a":"they","r":["John 17:16","John 8:23","1 John 4:5-6","1 John 5:19-20"]}],"jhn.17.15":[{"a":"take","r":["Ps 30:9","Eccl 9:10","Isa 38:18-19","Isa 57:1","Luke 8:38-39","Phil 1:20-26"]},{"a":"keep","r":["Gen 48:16","1 Chr 4:10","Ps 121:7","Matt 6:13","Luke 11:4","Gal 1:4","2 Thess 3:3","2 Tim 4:8","1 John 5:18"]}],"jhn.17.17":[{"a":"Sanctify","r":["John 17:19","John 8:32","John 15:3","Ps 19:7-9","Ps 119:9,11,104","Luke 8:11,15","Acts 15:9","2 Cor 3:18","Eph 5:26","2 Thess 2:13","Jas 1:21","1 Pet 1:22-23"]},{"a":"word","r":["John 8:40","2 Sam 7:28","Ps 12:6","Ps 19:7","Ps 119:144,151-152","Eph 4:21","2 Tim 2:25-26"]}],"jhn.17.18":[{"a":"As thou hast sent me into the world, even so have I also sent them into the world.","r":["John 20:21","Isa 61:1-3","Matt 23:34","2 Cor 5:20","Eph 3:7"]}],"jhn.17.19":[{"a":"for","r":["Isa 62:1","2 Cor 4:15","2 Cor 8:9","1 Thess 4:7","2 Tim 2:10"]},{"a":"I sanctify","r":["John 10:36","Jer 1:5","1 Cor 1:2","Heb 2:11","Heb 9:13,18,26","Heb 10:5-10,29"]},{"a":"that","r":["John 17:17","Titus 2:14"]}],"jhn.17.2":[{"a":"As","r":["John 3:35","John 5:21-29","Ps 2:6-12","Ps 110:1","Dan 7:14","Matt 11:27","Matt 28:18","1 Cor 15:25","Eph 1:20","Phil 2:10","Heb 1:2","Heb 2:8-9","1 Pet 3:22"]},{"a":"give","r":["John 17:24","John 4:14","John 6:27,54-57","John 10:28","John 11:25-26","Rom 6:23","Col 3:3-4","1 Tim 1:16","1 John 1:2","1 John 2:25","1 John 5:20","Jude 1:21"]},{"a":"many","r":["John 6:37,39","John 10:29"]}],"jhn.17.20":[{"a":"pray","r":["John 17:6-11","Eph 4:11"]},{"a":"for them","r":["Acts 2:41","Acts 4:4","Rom 15:18-19","Rom 16:26","2 Tim 1:2"]}],"jhn.17.21":[{"a":"they all","r":["John 17:11,22-23","John 10:16","Jer 32:39","Ezek 37:16-19,22-25","Zeph 3:9","Zech 14:9","Acts 2:46","Acts 4:32","Rom 12:5","1 Cor 1:10","1 Cor 12:12,25-27","Gal 3:28","Eph 4:3-6","Phil 1:27","Phil 2:1-5","Col 3:11-14","1 Pet 3:8-9"]},{"a":"as","r":["John 5:23","John 10:30,38","John 14:9-11","Phil 2:6","1 John 5:7"]},{"a":"that the","r":["John 13:35"]}],"jhn.17.22":[{"a":"the glory","r":["John 1:16","John 15:18-19","John 20:21-23","Mark 6:7","Mark 16:17-20","Luke 22:30","Acts 5:41","Rom 15:15-20","2 Cor 3:18","2 Cor 5:20","2 Cor 6:1","Eph 2:20","Phil 1:29","Col 1:24","2 Thess 1:5-10","Rev 21:14"]},{"a":"that","r":["John 14:20","1 John 1:3","1 John 3:24"]}],"jhn.17.23":[{"a":"I","r":["John 6:56","John 14:10,23","Rom 8:10-11","1 Cor 1:30","2 Cor 5:21","Gal 3:28","1 John 1:3","1 John 4:12-16"]},{"a":"made","r":["Eph 4:12-16","Phil 3:15","Col 1:28","Col 2:2,9-10","Col 3:14","1 Pet 5:10"]},{"a":"the","r":["John 13:35"]},{"a":"and hast","r":["John 17:24","Eph 1:6-14","1 John 3:1","1 John 4:19"]}],"jhn.17.24":[{"a":"I will","r":["John 12:26","John 14:3","Matt 25:21,23","Matt 26:29","Luke 12:37","Luke 22:28-30","Luke 23:43","2 Cor 5:8","Phil 1:23","1 Thess 4:17","Rev 3:21","Rev 7:14-17"]},{"a":"may","r":["Gen 45:13","1 Cor 13:12","2 Cor 3:18","2 Cor 4:6","1 John 3:2","Rev 21:22"]},{"a":"for","r":["John 17:5","Prov 8:21-31"]}],"jhn.17.25":[{"a":"righteous","r":["John 17:11","Isa 45:21","Rom 3:26"]},{"a":"the world","r":["John 8:19,55","John 15:21","John 16:3","Matt 11:27","Luke 10:22","Acts 17:23","Acts 26:18","Rom 1:28","Rom 3:11","1 Cor 1:21","1 Cor 15:34","2 Cor 4:4","Gal 4:8-9","2 Thess 1:8","Heb 8:11","1 John 5:19-20","Rev 13:8"]},{"a":"but","r":["John 1:18","John 5:19-20","John 7:29","John 10:15"]},{"a":"these","r":["John 17:8","John 6:19","John 16:27,30","Matt 16:16"]}],"jhn.17.26":[{"a":"I have","r":["John 17:6","John 8:50","John 15:15","Ps 22:22","Heb 2:12"]},{"a":"that","r":["John 14:23","John 15:9","Eph 1:6,22-23","Eph 2:4-5","Eph 5:30,32","2 Thess 2:16"]},{"a":"and I","r":["John 17:23","John 6:56","John 14:20","John 15:4","Rom 8:10","1 Cor 1:30","1 Cor 12:12","Gal 2:20","Eph 3:17","Col 1:27","Col 2:10","Col 3:11","1 John 3:24","1 John 4:13-14"]}],"jhn.17.3":[{"a":"this","r":["John 17:25","John 8:19,54-55","1 Chr 28:9","Ps 9:10","Isa 53:11","Jer 9:23-24","Jer 31:33-34","Hos 6:3","1 Cor 15:34","2 Cor 4:6","2 Thess 1:8","Heb 8:11-12","1 John 4:6","1 John 5:11,20"]},{"a":"the only","r":["John 14:9-10","2 Chr 15:3","Jer 10:10","1 Cor 8:4","1 Thess 1:9","1 Tim 6:15-16","1 John 5:20"]},{"a":"and Jesus","r":["John 3:17,34","John 5:36-37","John 6:27-29,57","John 7:29","John 10:36","John 11:42","John 12:49-50","John 14:26","Isa 48:16","Isa 61:1","Mark 9:37","Luke 9:48","1 John 4:14-15","1 John 5:11-12"]}],"jhn.17.4":[{"a":"glorified","r":["John 12:28","John 13:31-32","John 14:13"]},{"a":"finished","r":["John 4:34","John 5:36","John 9:3","John 14:31","John 15:10","John 19:30","Acts 20:24","2 Tim 4:7"]}],"jhn.17.5":[{"a":"glorify","r":["John 17:24","John 1:18","John 3:13","John 10:30","John 14:9","Prov 8:22-31","Phil 2:6","Col 1:15-17","Heb 1:3,10","1 John 1:2","Rev 5:9-14"]},{"a":"before","r":["John 1:1-3","Matt 25:34","1 Pet 1:20","Rev 13:8"]}],"jhn.17.6":[{"a":"have manifested","r":["John 17:26","John 1:18","John 12:28","Exod 3:13-15","Exod 9:16","Exod 34:5-7","Ps 22:22","Ps 71:17-19","Matt 11:25-27","Luke 10:21-22","2 Cor 4:6","Heb 2:12","1 John 5:20"]},{"a":"the men","r":["John 17:2,9,11,14,16,24","John 6:37","John 10:27-29","John 15:19","John 18:9","Acts 13:48"]},{"a":"thine","r":["John 17:9-10","Rom 8:28-30","Rom 11:2","Eph 1:4-11","2 Thess 2:13-14","1 Pet 1:1"]},{"a":"they","r":["John 8:31-32","John 14:21-24","John 15:3,7","Ps 119:11","Prov 2:1-5,10","Prov 3:1-4","Prov 23:23","Col 3:16","2 Tim 1:13","Heb 3:6","Rev 2:13","Rev 3:8"]}],"jhn.17.7":[{"a":"they","r":["John 7:16-17","John 14:7-10,20","John 16:27-30"]},{"a":"are","r":["John 17:10","John 8:28","John 10:29-30","John 12:49-50","John 16:15"]}],"jhn.17.8":[{"a":"I have","r":["John 17:14","John 6:68","John 14:10","Prov 1:23","Matt 13:11","Eph 3:2-8","Eph 4:11-12"]},{"a":"received","r":["John 3:33","Prov 1:3","Prov 2:1","Prov 4:10","Prov 8:10","1 Cor 11:23","1 Cor 15:1","1 Thess 2:13","1 Thess 4:1"]},{"a":"and have","r":["John 17:6-7,25","John 16:27,30","1 John 4:14"]}],"jhn.17.9":[{"a":"pray for","r":["John 14:16","John 16:26-27","Luke 22:32","Luke 8:34","Heb 7:25","Heb 9:24","1 John 2:1-2","1 John 5:19","Rev 12:9","Rev 13:8","Rev 20:15"]}],"jhn.3.1":[{"a":"There was a man of the Pharisees, named Nicodemus, a ruler of the Jews:","r":["John 3:10","John 7:47-49"]}],"jhn.3.10":[{"a":"Art","r":["Isa 9:16","Isa 29:10-12","Isa 56:10","Jer 8:8-9","Matt 11:25","Matt 15:14","Matt 22:29"]},{"a":"and knowest","r":["Deut 10:16","Deut 30:6","1 Chr 29:19","Ps 51:6,10","Ps 73:1","Isa 11:6-9","Isa 66:7-9","Jer 31:33","Jer 32:39-40","Ezek 11:19","Ezek 18:31-32","Ezek 36:25-27","Ezek 37:23-24","Rom 2:28","Phil 3:3","Col 2:11"]}],"jhn.3.11":[{"a":"verily","r":["John 3:3,5"]},{"a":"We speak","r":["John 3:13,32-34","John 1:18","John 7:16","John 8:14,28-29,38","John 12:49","John 14:24","Isa 55:4","Matt 11:27","Luke 10:22","1 John 1:1-3","1 John 5:6-12","Rev 1:5","Rev 3:14"]},{"a":"ye","r":["John 3:32","John 1:11","John 5:31-40,43","John 12:37-38","Isa 50:2","Isa 53:1","Isa 65:2","Matt 23:37","Acts 22:18","Acts 28:23-27","2 Cor 4:4"]}],"jhn.3.12":[{"a":"earthly","r":["John 3:3,5,8","1 Cor 3:1-2","Heb 5:11","1 Pet 2:1-3"]},{"a":"heavenly","r":["John 3:13-17,31-36","John 1:1-14","1 Cor 2:7-9","1 Tim 3:16","1 John 4:10"]}],"jhn.3.13":[{"a":"no man","r":["John 1:18","John 6:46","Deut 30:12","Prov 30:4","Acts 2:34","Rom 10:6","Eph 4:9"]},{"a":"but","r":["John 6:33,38,51,62","John 8:42","John 13:3","John 16:28-30","John 17:5","1 Cor 15:47"]},{"a":"even","r":["John 1:18","Matt 28:20","Mark 16:19-20","Acts 20:28","Eph 1:23","Eph 4:10"]}],"jhn.3.14":[{"a":"as","r":["Num 21:7-9","2 Kgs 18:4"]},{"a":"even","r":["John 8:28","John 12:32-34","Ps 22:16","Matt 26:54","Luke 18:31-33","Luke 24:20,26-27,44-46","Acts 2:23","Acts 4:27-28"]}],"jhn.3.15":[{"a":"whosoever","r":["John 3:16,36","John 1:12","John 6:40,47","John 11:25-26","John 12:44-46","John 20:31","Isa 45:22","Mark 16:16","Acts 8:37","Acts 16:30-31","Rom 5:1-2","Rom 10:9-14","Gal 2:16,20","Heb 7:25","Heb 10:39","1 John 5:1,11-13"]},{"a":"not","r":["John 5:24","John 10:28-30","Matt 18:11","Luke 19:10","Acts 13:41","1 Cor 1:18","2 Cor 4:3"]},{"a":"eternal","r":["John 17:2-3","Rom 5:21","Rom 6:22-23","1 John 2:25","1 John 5:13,20"]}],"jhn.3.16":[{"a":"God","r":["Luke 2:14","Rom 5:8","2 Cor 5:19-21","Titus 3:4","1 John 4:9-10,19"]},{"a":"gave","r":["John 1:14,18","Gen 22:12","Mark 12:6","Rom 5:10","Rom 8:32"]},{"a":"that whosoever","r":["John 3:15","Matt 9:13","1 Tim 1:15-16"]}],"jhn.3.17":[{"a":"God","r":["John 5:45","John 8:15-16","John 12:47-48","Luke 9:56"]},{"a":"but","r":["John 1:29","John 6:40","Isa 45:21-23","Isa 49:6-7","Isa 53:10-12","Zech 9:9","Matt 1:23","Matt 18:11","Matt 1:23","Matt 18:11","Luke 2:10-11","Luke 19:10","1 Tim 2:5-6","1 John 2:2","1 John 4:14"]}],"jhn.3.18":[{"a":"is not","r":["John 3:36","John 5:24","John 6:40,47","John 20:31","Rom 5:1","Rom 8:1,34","1 John 5:12"]},{"a":"he that believeth not","r":["Mark 16:16","Heb 2:3","Heb 12:25","1 John 5:10"]}],"jhn.3.19":[{"a":"this","r":["John 1:4,9-11","John 8:12","John 9:39-41","John 15:22-25","Matt 11:20-24","Luke 10:11-16","Luke 12:47","Rom 1:32","2 Cor 2:15-16","2 Thess 2:12","Heb 3:12-13"]},{"a":"because","r":["John 5:44","John 7:17","John 8:44-45","John 10:26-27","John 12:43","Isa 30:9-12","Luke 16:14","Acts 24:21-26","Rom 2:8","1 Pet 2:8","2 Pet 3:3"]}],"jhn.3.2":[{"a":"came","r":["John 7:50-51","John 12:42-43","John 19:38-39","Judg 6:27","Isa 51:7","Phil 1:14"]},{"a":"Rabbi","r":["John 3:26","John 1:38","John 20:16"]},{"a":"we know","r":["Matt 22:16","Mark 12:14"]},{"a":"for","r":["John 5:36","John 7:31","John 9:16,30-33","John 11:47-48","John 12:37","John 15:24","Acts 2:22","Acts 4:16-17","Acts 10:38"]}],"jhn.3.20":[{"a":"every","r":["John 7:7","1 Kgs 22:8","Job 24:13-17","Ps 50:17","Prov 1:29","Prov 4:18","Prov 5:12","Prov 15:12","Amos 5:10-11","Luke 11:45","Jas 1:23-25"]},{"a":"reproved","r":["Eph 5:12-13"]}],"jhn.3.21":[{"a":"he that","r":["John 1:47","John 5:39","Ps 1:1-3","Ps 119:80,105","Ps 139:23-24","Isa 8:20","Acts 17:11-12","1 John 1:6"]},{"a":"that his","r":["John 15:4-5","Isa 26:12","Hos 14:8","1 Cor 15:10","2 Cor 1:12","Gal 5:22-23","Gal 6:8","Eph 5:9","Phil 1:11","Phil 2:13","Col 1:29","Heb 13:21","1 Pet 1:22","2 Pet 1:5-10","1 John 2:27-29","1 John 4:12-13,15-16","Rev 3:1-2,15"]},{"a":"they are","r":["3 John 1:11"]}],"jhn.3.22":[{"a":"these","r":["John 2:13","John 4:3","John 7:3"]},{"a":"and baptized","r":["John 3:26","John 4:1-2"]}],"jhn.3.23":[{"a":"near","r":["Gen 33:18"]},{"a":"Shalem","r":["1 Sam 9:4"]},{"a":"much","r":["Jer 51:13","Ezek 19:10","Ezek 43:2","Rev 1:15","Rev 14:2","Rev 19:6"]},{"a":"and they","r":["Matt 3:5-6","Mark 1:4-5","Luke 3:7"]}],"jhn.3.24":[{"a":"For John was not yet cast into prison.","r":["Matt 4:12","Matt 14:3","Mark 6:17","Luke 3:19-20","Luke 9:7-9"]}],"jhn.3.25":[{"a":"about","r":["John 2:6","Matt 3:11","Mark 7:2-5,8","Heb 6:2","Heb 9:10,13-14,23","1 Pet 3:21"]}],"jhn.3.26":[{"a":"he that","r":["Num 11:26-29","Eccl 4:4","1 Cor 3:3-5","Gal 5:20-21","Gal 6:12-13","Jas 3:14-18","Jas 4:5-6"]},{"a":"to whom","r":["John 1:7,15,26-36"]},{"a":"and all","r":["John 1:7,9","John 11:48","John 12:19","Ps 65:2","Isa 45:23","Acts 19:26-27"]}],"jhn.3.27":[{"a":"A man","r":["Num 16:9-11","Num 17:5","1 Chr 28:4-5","Jer 1:5","Jer 17:16","Amos 7:15","Matt 25:15","Mark 13:34","Rom 1:5","Rom 12:6","1 Cor 1:1","1 Cor 2:12-14","1 Cor 3:5","1 Cor 4:7","1 Cor 12:11","1 Cor 15:10","Gal 1:1","Eph 1:1","Eph 3:7-8","1 Tim 2:7","Jas 1:17","1 Pet 4:10-11"]},{"a":"receive","r":["Heb 5:4-5"]},{"a":"from","r":["Matt 21:25","Mark 11:30-31"]}],"jhn.3.28":[{"a":"I said","r":["John 1:20,25,27"]},{"a":"but","r":["John 1:23","Mal 3:1","Mal 4:4-5","Matt 3:3,11-12","Mark 1:2-3","Luke 1:16-17,76","Luke 3:4-6"]}],"jhn.3.29":[{"a":"hath","r":["Ps 45:9-17","Song 3:11","Song 4:8-12","Isa 54:5","Isa 62:4-5","Jer 2:2","Ezek 16:8","Hos 2:19","Matt 22:2","2 Cor 11:2","Eph 5:25-27","Rev 19:7-9","Rev 21:9"]},{"a":"the friend","r":["Judg 14:10-11","Ps 45:14","Song 5:1","Matt 9:15"]},{"a":"this","r":["Isa 66:11","Luke 2:10-14","Luke 15:6"]}],"jhn.3.3":[{"a":"Verily","r":["John 1:51","Matt 5:18","2 Cor 1:19-20","Rev 3:14"]},{"a":"Except","r":["John 3:5-6","John 1:13","Gal 6:15","Eph 2:1","Titus 3:5","Jas 1:18","1 Pet 1:3,23-25","1 John 2:29","1 John 3:9","1 John 5:1,18"]},{"a":"again","r":["Jas 1:17","Jas 3:17"]},{"a":"he cannot","r":["John 3:5","John 1:5","John 12:40","Deut 29:4","Jer 5:21","Matt 13:11-16","Matt 16:17","2 Cor 4:4"]}],"jhn.3.30":[{"a":"must increase","r":["Ps 72:17-19","Isa 9:7","Isa 53:2-3,12","Dan 2:34-35,44-45","Matt 13:31-33","Rev 11:15"]},{"a":"but","r":["Acts 13:36-37","1 Cor 3:5","2 Cor 3:7-11","Col 1:18","Heb 3:2-6"]}],"jhn.3.31":[{"a":"that cometh","r":["John 3:13","John 6:33","John 8:23","Eph 1:20-21","Eph 4:8-10"]},{"a":"is above","r":["John 1:15,27,30","John 5:21-25","Matt 28:18","Acts 10:36","Rom 9:5","Eph 1:21","Phil 2:9-11","1 Pet 3:22","Rev 19:16"]},{"a":"he that is","r":["John 3:12","1 Cor 15:47-48","Heb 9:1,9-10"]},{"a":"he that cometh","r":["John 6:33,51","John 16:27-28"]}],"jhn.3.32":[{"a":"what","r":["John 3:11","John 5:20","John 8:26","John 15:15"]},{"a":"and no","r":["John 3:26,33","John 1:11","Isa 50:2","Isa 53:1","Rom 10:16-21","Rom 11:2-6"]}],"jhn.3.33":[{"a":"hath set","r":["Rom 3:3-4","Rom 4:18-21","2 Cor 1:18","Titus 1:1-2","Heb 6:17","1 John 5:9-10"]}],"jhn.3.34":[{"a":"he","r":["John 7:16","John 8:26-28,40,47"]},{"a":"for God","r":["John 3:17","John 1:16","John 5:26","John 7:37-39","John 15:26","John 16:7","Num 11:25","2 Kgs 2:9","Ps 45:7","Isa 11:2-5","Isa 59:21","Isa 62:1-3","Rom 8:2","Eph 3:8","Eph 4:7-13","Col 1:19","Col 2:9","Rev 21:6","Rev 22:1,16-17"]}],"jhn.3.35":[{"a":"Father","r":["John 5:20,22","John 15:9","John 17:23,26","Prov 8:30","Isa 42:1","Matt 3:17","Matt 17:5"]},{"a":"and","r":["John 13:3","John 17:2","Gen 41:44,55","Ps 2:8","Isa 9:6-7","Matt 11:27","Matt 28:18","Luke 10:22","1 Cor 15:27","Eph 1:22","Phil 2:9-11","Heb 1:2","Heb 2:8-9","1 Pet 3:22"]}],"jhn.3.36":[{"a":"that believeth on","r":["John 3:15-16","John 1:12","John 5:24","John 6:47-54","John 10:28","Hab 2:4","Rom 1:17","Rom 8:1","1 John 3:14-15","1 John 5:10-13"]},{"a":"see","r":["John 3:3","John 8:51","Num 32:11","Job 33:28","Ps 36:9","Ps 49:19","Ps 106:4-5","Luke 2:30","Luke 3:6","Rom 8:24-25","Rev 21:8"]},{"a":"but","r":["Ps 2:12","Rom 1:18","Rom 4:15","Rom 5:9","Gal 3:10","Eph 5:6","1 Thess 1:10","1 Thess 5:9","Heb 2:3","Heb 10:29","Rev 6:16-17"]}],"jhn.3.4":[{"a":"How","r":["John 3:3","John 4:11-12","John 6:53,60","1 Cor 1:18","1 Cor 2:14"]}],"jhn.3.5":[{"a":"born","r":["John 3:3","Isa 44:3-4","Ezek 36:25-27","Matt 3:11","Mark 16:16","Acts 2:38","Eph 5:26","Titus 3:4-7","1 Pet 1:2","1 Pet 3:21","1 John 5:6-8"]},{"a":"and of","r":["John 1:13","Rom 8:2","1 Cor 2:12","1 Cor 6:11","1 John 2:29","1 John 5:1,6-8"]},{"a":"cannot","r":["Matt 5:20","Matt 18:3","Matt 28:19","Luke 13:3,5,24","Acts 2:38","Acts 3:19","Rom 14:17","2 Cor 5:17-18","Gal 6:15","Eph 2:4-10","2 Thess 2:13-14"]}],"jhn.3.6":[{"a":"born of the flesh","r":["Gen 5:3","Gen 6:5,12","Job 14:4","Job 15:14-16","Job 25:4","Ps 51:10","Rom 7:5,18,25","Rom 8:1,4-9,13","1 Cor 15:47-49","2 Cor 5:17","Gal 5:16-21,24","Eph 2:3","Col 2:11"]},{"a":"that","r":["Ezek 11:19-20","Ezek 36:26-27","Rom 8:5,9","1 Cor 6:17","Gal 5:17","1 John 3:9"]}],"jhn.3.7":[{"a":"Marvel","r":["John 3:12","John 5:28","John 6:61-63"]},{"a":"Ye","r":["John 3:3","Job 15:14","Matt 13:33-35","Rom 3:9-19","Rom 9:22-25","Rom 12:1-2","Eph 4:22-24","Col 1:12","Heb 12:14","1 Pet 1:14-16,22","Rev 21:27"]}],"jhn.3.8":[{"a":"wind","r":["Job 37:10-13,16-17,21-23","Ps 107:25,29","Eccl 11:4-5","Ezek 37:9","Acts 2:2","Acts 4:31","1 Cor 2:11","1 Cor 12:11"]},{"a":"so","r":["John 1:13","Isa 55:9-13","Mark 4:26-29","Luke 6:43-44","1 Cor 2:11","1 John 2:29","1 John 3:8-9"]}],"jhn.3.9":[{"a":"How","r":["John 3:4","John 6:52,60","Prov 4:18","Isa 42:16","Mark 8:24-25","Luke 1:34"]}],"mat.5.1":[{"a":"seeing","r":["Matt 4:25","Matt 13:2","Mark 4:1"]},{"a":"he went","r":["Matt 15:29","Mark 3:13,20","John 6:2-3"]},{"a":"his","r":["Matt 4:18-22","Matt 10:2-4","Luke 6:13-16"]}],"mat.5.10":[{"a":"are","r":["Matt 10:23","Ps 37:12","Mark 10:30","Luke 6:22","Luke 21:12","John 15:20","Acts 5:40","Acts 8:1","Rom 8:35-39","1 Cor 4:9-13","2 Cor 4:8-12,17","Phil 1:28","2 Tim 2:12","2 Tim 3:11","Jas 1:2-5","1 Pet 3:13-14","1 Pet 4:12-16","1 John 3:12","Rev 2:10"]},{"a":"for","r":["Matt 5:3","2 Thess 1:4-7","Jas 1:12"]}],"mat.5.11":[{"a":"when","r":["Matt 10:25","Matt 27:39","Ps 35:11","Isa 66:5","Luke 7:33-34","John 9:28","1 Pet 2:23"]},{"a":"falsely","r":["1 Pet 4:14"]},{"a":"for","r":["Matt 10:18,22,39","Matt 19:29","Matt 24:9","Ps 44:22","Mark 4:17","Mark 8:35","Mark 13:9,13","Luke 6:22","Luke 9:24","Luke 21:12,17","John 15:21","Acts 9:16","Rom 8:36","1 Cor 4:10","2 Cor 4:11","Rev 2:3"]}],"mat.5.12":[{"a":"Rejoice","r":["Luke 6:23","Acts 5:41","Acts 16:25","Rom 5:3","2 Cor 4:17","Phil 2:17","Col 1:24","Jas 1:2","1 Pet 4:13"]},{"a":"for great","r":["Matt 6:1-2,4-5,16","Matt 10:41-42","Matt 16:27","Gen 15:1","Ruth 2:12","Ps 19:11","Ps 58:11","Prov 11:18","Isa 3:10","Luke 6:23,35","1 Cor 3:8","Col 3:24","Heb 11:6,26"]},{"a":"for so","r":["Matt 21:34-38","Matt 23:31-37","1 Kgs 18:4,13","1 Kgs 19:2,10-14","1 Kgs 21:20","1 Kgs 22:8,26-27","2 Kgs 1:9","2 Chr 16:10","2 Chr 24:20-22","2 Chr 36:16","Neh 9:26","Jer 2:30","Jer 26:8,21-23","Luke 6:23","Luke 11:47-51","Luke 13:34","Acts 7:51","1 Thess 2:15"]}],"mat.5.13":[{"a":"the salt","r":["Lev 2:13","Col 4:6"]},{"a":"if","r":["Mark 9:49-50","Luke 14:34-35","Heb 6:4-6","2 Pet 2:20-21"]}],"mat.5.14":[{"a":"the light","r":["Prov 4:18","John 5:35","John 12:36","Rom 2:19-20","2 Cor 6:14","Eph 5:8-14","Phil 2:15","1 Thess 5:5","Rev 1:20","Rev 2:1"]},{"a":"a city","r":["Gen 11:4-8","Rev 21:14-27"]}],"mat.5.15":[{"a":"do","r":["Mark 4:21","Luke 8:16","Luke 11:33"]},{"a":"it giveth","r":["Exod 25:37","Num 8:2"]}],"mat.5.16":[{"a":"your light","r":["Prov 4:18","Isa 58:8","Isa 60:1-3","Rom 13:11-14","Eph 5:8","Phil 2:15-16","1 Thess 2:12","1 Thess 5:6-8","1 Pet 2:9","1 John 1:5-7"]},{"a":"that","r":["Matt 6:1-5,16","Matt 23:5","Acts 9:36","Eph 2:10","1 Tim 2:10","1 Tim 5:10,25","1 Tim 6:18","Titus 2:7,14","Titus 3:4,7-8,14","Heb 10:24","1 Pet 2:12","1 Pet 3:1,16"]},{"a":"and","r":["Isa 61:3","John 15:8","1 Cor 14:25","2 Cor 9:13","Gal 1:24","2 Thess 1:10-12","1 Pet 2:12","1 Pet 4:11,14"]},{"a":"your Father","r":["Matt 5:45","Matt 6:9","Matt 23:9","Luke 11:2"]}],"mat.5.17":[{"a":"to destroy the law","r":["Luke 16:17","John 8:5","Acts 6:13","Acts 18:13","Acts 21:28","Rom 3:31","Rom 10:4","Gal 3:17-24"]},{"a":"but","r":["Matt 3:15","Ps 40:6-8","Isa 42:21","Rom 8:4","Gal 4:4-5","Col 2:16-17","Heb 10:3-12"]}],"mat.5.18":[{"a":"verily","r":["Matt 5:26","Matt 6:2,16","Matt 8:10","Matt 10:15,23,42","Matt 11:11","Matt 13:17","Matt 16:28","Matt 17:20","Matt 18:3,18","Matt 19:23,28","Matt 21:21,31","Matt 23:36","Matt 24:2,34,47","Matt 25:12,40,45","Matt 26:13-14","Mark 3:28","Mark 6:11","Mark 8:12","Mark 9:1,41","Mark 10:15,29","Mark 11:23","Mark 12:43","Mark 13:30","Mark 14:9","Mark 14:18,25,30","Luke 4:24","Luke 11:51","Luke 12:37","Luke 13:35","Luke 18:17,29","Luke 21:32","Luke 23:43","John 1:51","John 3:3,5,11","John 5:19,24-25","John 6:26,32,47,53","John 8:34,51,58","John 10:1,7","John 12:24","John 13:16,20-21,38","John 14:12","John 16:20,23","John 21:18"]},{"a":"Till","r":["Matt 24:35","Ps 102:26","Isa 51:6","Luke 16:17","Luke 21:33","Heb 1:11-12","2 Pet 3:10-13","Rev 20:11"]},{"a":"pass","r":["Ps 119:89-90,152","Isa 40:8","1 Pet 1:25"]}],"mat.5.19":[{"a":"shall break","r":["Deut 27:26","Ps 119:6,128","Gal 3:10-13","Jas 2:10-11"]},{"a":"these","r":["Matt 23:23","Deut 12:32","Luke 11:42"]},{"a":"shall teach","r":["Matt 15:3-6","Matt 23:16-22","Mal 2:8-9","Rom 3:8","Rom 6:1,15","1 Tim 6:3-4","Rev 2:14-15,20"]},{"a":"the least","r":["Matt 11:11","1 Sam 2:30"]},{"a":"do","r":["Matt 28:20","Acts 1:1","Rom 13:8-10","Gal 5:14-24","Phil 3:17-18","Phil 4:8-9","1 Thess 2:10-12","1 Thess 4:1-7","1 Tim 4:11-12","1 Tim 6:11","Titus 2:8-10","Titus 3:8"]},{"a":"great","r":["Matt 19:28","Matt 20:26","Dan 12:3","Luke 1:15","Luke 9:48","Luke 22:24-26","1 Pet 5:4"]}],"mat.5.2":[{"a":"And he opened his mouth, and taught them, saying,","r":["Matt 13:35","Job 3:1","Ps 78:1-2","Prov 8:6","Prov 31:8-9","Luke 6:20-26","Acts 8:35","Acts 10:34","Acts 18:14","Eph 6:19"]}],"mat.5.20":[{"a":"exceed","r":["Matt 23:2-5,23-28","Luke 11:39-40,44","Luke 12:1","Luke 16:14-15","Luke 18:10-14","Luke 20:46-47","Rom 9:30-32","Rom 10:2-3","2 Cor 5:17","Phil 3:9"]},{"a":"ye","r":["Matt 3:10","Matt 7:21","Matt 18:5","Mark 10:15,25","Luke 18:17,24-25","John 3:3-5","Heb 12:14","Rev 21:27"]}],"mat.5.21":[{"a":"it","r":["Matt 5:27,33,43","2 Sam 20:18","Job 8:8-10"]},{"a":"Thou","r":["Gen 9:5-6","Exod 20:13","Deut 5:17"]},{"a":"and","r":["Exod 21:12-14","Num 35:12,16-21,30-34","Deut 21:7-9","1 Kgs 2:5-6,31-32"]}],"mat.5.22":[{"a":"I say","r":["Matt 5:28,34,44","Matt 3:17","Matt 17:5","Deut 18:18-19","Acts 3:20-23","Acts 7:37","Heb 5:9","Heb 12:25"]},{"a":"That","r":["Gen 4:5-6","Gen 37:4,8","1 Sam 17:27-28","1 Sam 18:8-9","1 Sam 20:30-33","1 Sam 22:12-23","1 Kgs 21:4","2 Chr 16:10","Esth 3:5-6","Ps 37:8","Dan 2:12-13","Dan 3:13,19","Eph 4:26-27"]},{"a":"his brother","r":["Matt 5:23-24","Matt 18:21,35","Deut 15:11","Neh 5:8","Obad 1:10,12","Rom 12:10","1 Cor 6:6","1 Thess 4:6","1 John 2:9","1 John 3:10,14-15","1 John 4:20-21","1 John 5:16"]},{"a":"without","r":["Ps 7:4","Ps 25:3","Ps 35:19","Ps 69:4","Ps 109:3","Lam 3:52","John 15:25"]},{"a":"Whosoever","r":["Matt 11:18-19","Matt 12:24","1 Sam 20:30","2 Sam 16:7","John 7:20","John 8:48","Acts 17:18","1 Cor 6:10","Eph 4:31-32","Titus 3:2","1 Pet 2:23","1 Pet 3:9","Jude 1:9"]},{"a":"Raca","r":["2 Sam 6:20","Jas 2:20"]},{"a":"the council","r":["Matt 10:17","Matt 26:59","Mark 14:55","Mark 15:1","John 11:47","Acts 5:27"]},{"a":"fool","r":["Ps 14:1","Ps 49:10","Ps 92:6","Prov 14:16","Prov 18:6","Jer 17:11"]},{"a":"hell","r":["Matt 5:29-30","Matt 10:28","Matt 18:8-9","Matt 25:41","Mark 9:47","Luke 12:5","Luke 16:23-24","Rev 20:14"]}],"mat.5.23":[{"a":"thou","r":["Matt 8:4","Matt 23:19","Deut 16:16-17","1 Sam 15:22","Isa 1:10-17","Hos 6:6","Amos 5:21-24"]},{"a":"rememberest","r":["Gen 41:9","Gen 42:21-22","Gen 50:15-17","Lev 6:2-6","1 Kgs 2:44","Lam 3:20","Ezek 16:63","Luke 19:8"]}],"mat.5.24":[{"a":"there","r":["Matt 18:15-17","Job 42:8","Prov 25:9","Mark 9:50","Rom 12:17-18","1 Cor 6:7-8","1 Tim 2:8","Jas 3:13-18","Jas 5:16","1 Pet 3:7-8"]},{"a":"and then","r":["Matt 23:23","1 Cor 11:28"]}],"mat.5.25":[{"a":"with","r":["Gen 32:3-8,13-22","Gen 33:3-11","1 Sam 25:17-35","Prov 6:1-5","Prov 25:8","Luke 12:58-59","Luke 14:31-32"]},{"a":"whiles","r":["Job 22:21","Ps 32:6","Isa 55:6-7","Luke 13:24-25","2 Cor 6:2","Heb 3:7,13","Heb 12:17"]},{"a":"and the","r":["1 Kgs 22:26-27"]}],"mat.5.26":[{"a":"Thou","r":["Matt 18:34","Matt 25:41,46","Luke 12:59","Luke 16:26","2 Thess 1:9","Jas 2:13"]}],"mat.5.27":[{"a":"Thou","r":["Exod 20:14","Lev 20:10","Deut 5:18","Deut 22:22-24","Prov 6:32"]}],"mat.5.28":[{"a":"I say","r":["Matt 5:22,39","Matt 7:28-29"]},{"a":"That","r":["Gen 34:2","Gen 39:7-23","Exod 20:17","2 Sam 11:2","Job 31:1,9","Prov 6:25","Jas 1:14-15","2 Pet 2:14","1 John 2:16"]},{"a":"hath","r":["Ps 119:96","Rom 7:7-8,14"]}],"mat.5.29":[{"a":"if","r":["Matt 18:8-9","Mark 9:43-48"]},{"a":"pluck","r":["Matt 19:12","Rom 6:6","Rom 8:13","1 Cor 9:27","Gal 5:24","Col 3:5","1 Pet 4:1-3"]},{"a":"for","r":["Matt 16:26","Prov 5:8-14","Mark 8:36","Luke 9:24-25"]}],"mat.5.3":[{"a":"Blessed","r":["Matt 5:4-11","Matt 11:6","Matt 13:16","Matt 24:46","Ps 1:1","Ps 2:12","Ps 32:1-2","Ps 41:1","Ps 84:12","Ps 112:1","Ps 119:1-2","Ps 128:1","Ps 146:5","Prov 8:32","Isa 30:18","Luke 6:20-26","Luke 11:28","John 20:29","Rom 4:6-9","Jas 1:12","Rev 19:9","Rev 22:14"]},{"a":"the poor","r":["Matt 11:25","Matt 18:1-3","Lev 26:41-42","Deut 8:2","2 Chr 7:14","2 Chr 33:12,19,23","2 Chr 34:27","Job 42:6","Ps 34:18","Ps 51:17","Prov 16:19","Prov 29:23","Isa 57:15","Isa 61:1","Isa 66:2","Jer 31:18-20","Dan 5:21-22","Mic 6:8","Luke 4:18","Luke 6:20","Luke 18:14","Jas 1:10","Jas 4:9-10"]},{"a":"for","r":["Matt 3:2","Matt 8:11","Mark 10:14","Jas 2:5"]}],"mat.5.30":[{"a":"offend","r":["Matt 11:6","Matt 13:21","Matt 16:23","Matt 18:6-7","Matt 26:31","Luke 17:2","Rom 9:33","Rom 14:20-21","1 Cor 8:13","Gal 5:11","1 Pet 2:8"]},{"a":"cast","r":["Matt 22:13","Matt 25:20","Luke 12:5"]}],"mat.5.31":[{"a":"whosoever","r":["Matt 19:3,7","Deut 24:1-4","Jer 3:1","Mark 10:2-9"]}],"mat.5.32":[{"a":"I say","r":["Matt 5:28","Luke 9:30,35"]},{"a":"whosoever","r":["Matt 19:8-9","Mal 2:14-16","Mark 10:5-12","Luke 16:18","Rom 7:3","1 Cor 7:4,10-11"]}],"mat.5.33":[{"a":"it hath","r":["Matt 23:16"]},{"a":"Thou","r":["Exod 20:7","Lev 19:12","Num 30:2-16","Deut 5:11","Deut 23:23","Ps 50:14","Ps 76:11","Eccl 5:4-6","Nah 1:15"]}],"mat.5.34":[{"a":"Swear","r":["Deut 23:21-23","Eccl 9:2","Jas 5:12"]},{"a":"heaven","r":["Matt 23:16-22","Isa 57:15","Isa 66:1"]}],"mat.5.35":[{"a":"the earth","r":["Ps 99:5"]},{"a":"the city","r":["2 Chr 6:6","Ps 48:2","Ps 87:2","Mal 1:14","Rev 21:2,10"]}],"mat.5.36":[{"a":"shalt","r":["Matt 23:16-21"]},{"a":"because","r":["Matt 6:27","Luke 12:25"]}],"mat.5.37":[{"a":"let","r":["2 Cor 1:17-20","Col 4:6","Jas 5:12"]},{"a":"cometh","r":["Matt 13:19","Matt 15:19","John 8:44","Eph 4:25","Col 3:9","Jas 5:12"]}],"mat.5.38":[{"a":"An eye","r":["Exod 21:22-27","Lev 24:19-20","Deut 19:19"]}],"mat.5.39":[{"a":"That","r":["Lev 19:18","1 Sam 24:10-15","1 Sam 25:31-34","1 Sam 26:8-10","Job 31:29-31","Prov 20:22","Prov 24:29","Luke 6:29","Rom 12:17-19","1 Cor 6:7","1 Thess 5:15","Heb 12:4","Jas 5:6","1 Pet 3:9"]},{"a":"whosoever","r":["1 Kgs 22:24","Job 16:10","Isa 50:6","Lam 3:30","Mic 5:1","Luke 6:29","Luke 22:64","1 Pet 2:20-23"]}],"mat.5.4":[{"a":"Blessed are they that mourn: for they shall be comforted.","r":["Ps 6:1-9","Ps 13:1-5","Ps 30:7-11","Ps 32:3-7","Ps 40:1-3","Ps 69:29-30","Ps 116:3-7","Ps 126:5-6","Isa 12:1","Isa 25:8","Isa 30:19","Isa 35:10","Isa 38:14-19","Isa 51:11-12","Isa 57:18","Isa 61:2-3","Isa 66:10","Jer 31:9-12,16-17","Ezek 7:16","Ezek 9:4","Zech 12:10-14","Zech 13:1","Luke 6:21,25","Luke 7:38,50","Luke 16:25","John 16:20-22","2 Cor 1:4-7","2 Cor 7:9-10","Jas 1:12","Rev 7:14-17","Rev 21:4"]}],"mat.5.40":[{"a":"And if any man will sue thee at the law, and take away thy coat, let him have thy cloke also.","r":["Luke 6:29","1 Cor 6:7"]}],"mat.5.41":[{"a":"compel","r":["Matt 27:32","Mark 15:21","Luke 23:26"]}],"mat.5.42":[{"a":"Give to him that asketh thee, and from him that would borrow of thee turn not thou away.","r":["Matt 25:35-40","Deut 15:7-14","Job 31:16-20","Ps 37:21,25-26","Ps 112:5-9","Prov 3:27-28","Prov 11:24-25","Prov 19:17","Eccl 11:1-2,6","Isa 58:6-12","Dan 4:27","Luke 6:30-36","Luke 11:41","Luke 14:12-14","Rom 12:20","2 Cor 9:6-15","1 Tim 6:17-19","Heb 6:10","Heb 13:16","Jas 1:27","Jas 2:15-16","1 John 3:16-18"]}],"mat.5.43":[{"a":"Thou","r":["Matt 19:19","Matt 22:39-40","Lev 19:18","Mark 12:31-34","Luke 10:27-29","Rom 13:8-10","Gal 5:13-14","Jas 2:8"]},{"a":"and hate","r":["Exod 17:14-16","Deut 23:6","Deut 25:17","Ps 41:10","Ps 139:21-22"]}],"mat.5.44":[{"a":"But I say unto you, Love your enemies, bless them that curse you, do good to them that hate you, and pray for them which despitefully use you, and persecute you;","r":["Exod 23:4-5","2 Kgs 6:22","2 Chr 28:9-15","Ps 7:4","Ps 35:13-14","Prov 25:21-22","Luke 6:27-28,34-35","Luke 23:34","Acts 7:60","Rom 12:14,20-21","1 Cor 4:12-13","1 Cor 13:4-8","1 Pet 2:23","1 Pet 3:9"]}],"mat.5.45":[{"a":"ye","r":["Matt 5:9","Luke 6:35","John 13:35","Eph 5:1","1 John 3:9"]},{"a":"for","r":["Job 25:3","Ps 145:9","Acts 14:17"]}],"mat.5.46":[{"a":"if","r":["Matt 6:1","Luke 6:32-35","1 Pet 2:20-23"]},{"a":"publicans","r":["Matt 9:10-11","Matt 11:19","Matt 18:17","Matt 21:31-32","Luke 15:1","Luke 18:13","Luke 19:2,7"]}],"mat.5.47":[{"a":"salute","r":["Matt 10:12","Luke 6:32","Luke 10:4-5"]},{"a":"what","r":["Matt 5:20","1 Pet 2:20"]}],"mat.5.48":[{"a":"ye","r":["Gen 17:1","Lev 11:44","Lev 19:2","Lev 20:26","Deut 18:13","Job 1:1-3","Ps 37:37","Luke 6:36,40","2 Cor 7:1","2 Cor 13:9,11","Phil 3:12-15","Col 1:28","Col 4:12","Jas 1:4","1 Pet 1:15-16"]},{"a":"even","r":["Matt 5:16,45","Eph 3:1","Eph 5:1-2","1 John 3:3"]}],"mat.5.5":[{"a":"the meek","r":["Matt 11:29","Matt 21:5","Num 12:3","Ps 22:26","Ps 25:9","Ps 69:32","Ps 147:6","Ps 149:4","Isa 11:4","Isa 29:19","Isa 61:1","Zeph 2:3","Gal 5:23","Eph 4:2","Col 3:12","1 Tim 6:11","2 Tim 2:25","Titus 3:2","Jas 1:21","Jas 3:13","1 Pet 3:4,15"]},{"a":"they","r":["Ps 25:13","Ps 37:9,11,22,29,34","Isa 60:21","Rom 4:13"]}],"mat.5.6":[{"a":"are","r":["Ps 42:1-2","Ps 63:1-2","Ps 84:2","Ps 107:9","Amos 8:11-13","Luke 1:53","Luke 6:21,25","John 6:27"]},{"a":"for","r":["Ps 4:6-7","Ps 17:15","Ps 63:5","Ps 65:4","Ps 145:19","Song 5:1","Isa 25:6","Isa 41:17","Isa 44:3","Isa 49:9-10","Isa 55:1-3","Isa 65:13","Isa 66:11","John 4:14","John 6:48-58","John 7:37","Rev 7:16"]}],"mat.5.7":[{"a":"are","r":["Matt 6:14-15","Matt 18:33-35","2 Sam 22:26","Job 31:16-22","Ps 18:25","Ps 37:26","Ps 41:1-4","Ps 112:4,9","Prov 11:17","Prov 14:21","Prov 19:17","Isa 57:1","Isa 58:6-12","Dan 4:27","Mic 6:8","Mark 11:25","Luke 6:35","Eph 4:32","Eph 5:1","Col 3:12","Jas 3:17"]},{"a":"for","r":["Hos 1:6","Hos 2:1,23","Rom 11:30","1 Cor 7:25","2 Cor 4:1","1 Tim 1:13,16","2 Tim 1:16-18","Heb 4:16","Heb 6:10","Jas 2:13","1 Pet 2:10"]}],"mat.5.8":[{"a":"are","r":["Matt 23:25-28","1 Chr 29:17-19","Ps 15:2","Ps 18:26","Ps 24:4","Ps 51:6,10","Ps 73:1","Prov 22:11","Ezek 36:25-27","Acts 15:9","2 Cor 7:1","Titus 1:15","Heb 9:14","Heb 10:22","Jas 3:17","Jas 4:8","1 Pet 1:22"]},{"a":"for","r":["Gen 32:30","Job 19:26-27","1 Cor 13:12","Heb 12:14","1 John 3:2-3"]}],"mat.5.9":[{"a":"are","r":["1 Chr 12:17","Ps 34:12","Ps 120:6","Ps 122:6-8","Acts 7:26","Rom 12:18","Rom 14:1-7","Rom 14:17-19","1 Cor 6:6","2 Cor 5:20","2 Cor 13:11","Gal 5:22","Eph 4:1","Phil 2:1-3","Phil 4:2","Col 3:13","2 Tim 2:22-24","Heb 12:14","Jas 1:19-20","Jas 3:16-18"]},{"a":"for","r":["Matt 5:45,48","Ps 82:6-7","Luke 6:35","Luke 20:36","Eph 5:1-2","Phil 2:15-16","1 Pet 1:14-16"]}],"mat.6.1":[{"a":"heed","r":["Matt 16:6","Mark 8:15","Luke 11:35","Luke 12:1,15","Heb 2:1"]},{"a":"alms","r":["Deut 24:13","Ps 112:9","Dan 4:27","2 Cor 9:9-10"]},{"a":"to be","r":["Matt 6:5,16","Matt 5:16","Matt 23:5,14,28-30","2 Kgs 10:16,31","Ezek 33:31","Zech 7:5","Zech 13:4","Luke 16:15","John 5:44","John 12:43","Gal 6:12"]},{"a":"otherwise","r":["Matt 6:4,6","Matt 5:46","Matt 10:41-42","Matt 16:27","Matt 25:40","1 Cor 9:17-18","Heb 6:10","Heb 11:26","2 John 1:8"]},{"a":"of your","r":["Matt 6:9","Matt 5:48"]}],"mat.6.10":[{"a":"Thy kingdom","r":["Matt 3:2","Matt 4:17","Matt 16:28","Ps 2:6","Isa 2:2","Jer 23:5","Dan 2:44","Dan 7:13,27","Zech 9:9","Mark 11:10","Luke 19:11,38","Col 1:13","Rev 11:15","Rev 12:10","Rev 19:6","Rev 20:4"]},{"a":"Thy will","r":["Matt 7:21","Matt 12:50","Matt 26:42","Ps 40:8","Mark 3:35","John 4:34","John 6:40","John 7:17","Acts 13:22","Acts 21:14","Acts 22:14","Rom 12:2","Eph 6:6","Col 1:9","1 Thess 4:3","1 Thess 5:18","Heb 10:7,36","Heb 13:21","1 Pet 2:15","1 Pet 4:2"]},{"a":"as","r":["Neh 9:6","Ps 103:19-21","Dan 4:35","Heb 1:14"]}],"mat.6.11":[{"a":"Give us this day our daily bread.","r":["Matt 4:4","Exod 16:16-35","Job 23:12","Ps 33:18-19","Ps 34:10","Prov 30:8","Isa 33:16","Luke 11:3","John 6:31-59","2 Thess 3:12","1 Tim 6:8"]}],"mat.6.12":[{"a":"forgive","r":["Exod 34:7","1 Kgs 8:30,34,39,50","Ps 32:1","Ps 130:4","Isa 1:18","Dan 9:19","Acts 13:38","Eph 1:7","1 John 1:7-9"]},{"a":"debts","r":["Matt 18:21-27,34","Luke 7:40-48","Luke 11:4"]},{"a":"as","r":["Matt 6:14-15","Matt 18:21-22,28-35","Neh 5:12-13","Mark 11:25-26","Luke 6:37","Luke 17:3-5","Eph 4:32","Col 3:13"]}],"mat.6.13":[{"a":"lead","r":["Matt 26:41","Gen 22:1","Deut 8:2,16","Prov 30:8","Luke 22:31-46","1 Cor 10:13","2 Cor 12:7-9","Heb 11:36","1 Pet 5:8","2 Pet 2:9","Rev 2:10","Rev 3:10"]},{"a":"deliver","r":["1 Chr 4:10","Ps 121:7-8","Jer 15:21","John 17:15","Gal 1:4","1 Thess 1:10","2 Tim 4:17-18","Heb 2:14-15","1 John 3:8","1 John 5:18-19","Rev 7:14-17","Rev 21:4"]},{"a":"thine","r":["Matt 6:10","Exod 15:18","1 Chr 29:11","Ps 10:16","Ps 47:2,7","Ps 145:10-13","Dan 4:25,34-35","Dan 7:18","1 Tim 1:17","1 Tim 6:15-17","Rev 5:13","Rev 19:1"]},{"a":"Amen","r":["Matt 28:20","Num 5:22","Deut 27:15-26","1 Kgs 1:36","1 Chr 16:36","Ps 41:13","Ps 72:19","Ps 89:52","Ps 106:48","Jer 28:6","1 Cor 14:16","2 Cor 1:20","Rev 1:18","Rev 3:14","Rev 19:4"]}],"mat.6.14":[{"a":"For if ye forgive men their trespasses, your heavenly Father will also forgive you:","r":["Matt 6:12","Matt 7:2","Matt 18:21-35","Prov 21:13","Mark 11:25-26","Eph 4:32","Col 3:13","Jas 2:13","1 John 3:10"]}],"mat.6.16":[{"a":"when","r":["Matt 9:14-15","2 Sam 12:16,21","Neh 1:4","Esth 4:16","Ps 35:13","Ps 69:10","Ps 109:24","Dan 9:3","Luke 2:37","Acts 10:30","Acts 13:2-3","Acts 14:23","1 Cor 7:5","2 Cor 6:5","2 Cor 11:27"]},{"a":"be","r":["Matt 6:2,5","1 Kgs 21:27","Isa 58:3-5","Zech 7:3-5","Mal 3:14","Mark 2:18","Luke 18:12"]}],"mat.6.17":[{"a":"anoint","r":["Ruth 3:3","2 Sam 14:2","Eccl 9:8","Dan 10:2-3"]}],"mat.6.18":[{"a":"appear","r":["2 Cor 5:9","2 Cor 10:18","Col 3:22-24","1 Pet 2:13"]},{"a":"shall","r":["Matt 6:4,6","Rom 2:6","1 Pet 1:7"]}],"mat.6.19":[{"a":"Lay not up for yourselves treasures upon earth, where moth and rust doth corrupt, and where thieves break through and steal:","r":["Job 31:24","Ps 39:6","Ps 62:10","Prov 11:4","Prov 16:16","Prov 23:5","Eccl 2:26","Eccl 5:10-14","Zeph 1:18","Luke 12:21","Luke 18:24","1 Tim 6:8-10,17","Heb 13:5","Jas 5:1-3","1 John 2:15-16"]}],"mat.6.2":[{"a":"when","r":["Job 31:16-20","Ps 37:21","Ps 112:9","Prov 19:17","Eccl 11:2","Isa 58:7,10-12","Luke 11:41","Luke 12:33","John 13:29","Acts 9:36","Acts 10:2,4,31","Acts 11:29","Acts 24:17","Rom 12:8","2 Cor 9:6-15","Gal 2:10","Eph 4:28","1 Tim 6:18","Phlm 1:7","Heb 13:16","Jas 2:15-16","1 Pet 4:11","1 John 3:17-19"]},{"a":"do not sound a trumpet","r":["Prov 20:6","Hos 8:1"]},{"a":"as","r":["Matt 6:5","Matt 7:5","Matt 15:7","Matt 16:3","Matt 22:18","Matt 23:13-29","Matt 24:51","Isa 9:17","Isa 10:6","Mark 7:6","Luke 6:42","Luke 12:56","Luke 13:15"]},{"a":"in the synagogues","r":["Matt 6:5","Matt 23:6","Mark 12:39","Luke 11:43","Luke 20:46"]},{"a":"glory","r":["1 Sam 15:30","John 5:41,44","John 7:18","1 Thess 2:6"]},{"a":"verily","r":["Matt 6:5,16","Matt 5:18"]}],"mat.6.20":[{"a":"But lay up for yourselves treasures in heaven, where neither moth nor rust doth corrupt, and where thieves do not break through nor steal:","r":["Matt 19:21","Isa 33:6","Luke 12:33","Luke 18:22","1 Tim 6:17","Heb 10:34","Heb 11:26","Jas 2:5","1 Pet 1:4","1 Pet 5:4","Rev 2:9"]}],"mat.6.21":[{"a":"where","r":["Isa 33:6","Luke 12:34","2 Cor 4:18"]},{"a":"there","r":["Matt 12:34","Prov 4:23","Jer 4:14","Jer 22:17","Acts 8:21","Rom 7:5-7","Phlm 1:3,19","Col 3:1-3","Heb 3:12"]}],"mat.6.22":[{"a":"light of","r":["Luke 11:34-36"]},{"a":"single","r":["Acts 2:46","2 Cor 11:3","Eph 6:5","Col 3:22"]}],"mat.6.23":[{"a":"thine","r":["Matt 20:15","Isa 44:18-20","Mark 7:22","Eph 4:18","Eph 5:8","1 John 2:11"]},{"a":"If","r":["Matt 23:16-28","Prov 26:12","Isa 5:20-21","Isa 8:20","Jer 4:22","Jer 8:8-9","Luke 8:10","John 9:39-41","Rom 1:22","Rom 2:17-23","1 Cor 1:18-20","1 Cor 2:14","1 Cor 3:18-19","Rev 3:17-18"]}],"mat.6.24":[{"a":"serve","r":["Matt 4:10","Josh 24:15,19-20","1 Sam 7:3","1 Kgs 18:21","2 Kgs 17:33-34,41","Ezek 20:39","Zeph 1:5","Luke 16:13","Rom 6:16-22","Gal 1:10","2 Tim 4:10","Jas 4:4","1 John 2:15-16"]},{"a":"mammon","r":["Luke 16:9,11,13","1 Tim 6:9-10,17"]}],"mat.6.25":[{"a":"I say","r":["Matt 5:22-28","Luke 12:4-5,8-9,22"]},{"a":"Take","r":["Matt 6:31,34","Matt 10:19","Matt 13:22","Ps 55:22","Mark 4:19","Mark 13:11","Luke 8:14","Luke 10:40-41","Luke 12:22-23,25-26,29","1 Cor 7:32","Phil 4:6","2 Tim 2:4","Heb 13:5-6","1 Pet 5:7"]},{"a":"Is not","r":["Luke 12:23","Rom 8:32"]}],"mat.6.26":[{"a":"the fowls","r":["Matt 10:29-31","Gen 1:29-31","Job 35:11","Job 38:41","Ps 104:11-12,27-28","Ps 145:15-16","Ps 147:9","Luke 12:6-7,24-31"]},{"a":"your","r":["Matt 6:32","Matt 7:9","Luke 12:32"]}],"mat.6.27":[{"a":"by","r":["Matt 5:36","Ps 39:6","Eccl 3:14","Luke 12:25-26","1 Cor 12:18"]}],"mat.6.28":[{"a":"why","r":["Matt 6:25,31","Matt 10:10","Luke 3:11","Luke 22:35-36"]},{"a":"the lilies","r":["Luke 12:27"]}],"mat.6.29":[{"a":"even","r":["1 Kgs 10:5-7","2 Chr 9:4-6,20-22","1 Tim 2:9-10","1 Pet 3:2-5"]}],"mat.6.3":[{"a":"let","r":["Matt 8:4","Matt 9:30","Matt 12:19","Mark 1:44","John 7:4"]}],"mat.6.30":[{"a":"clothe","r":["Ps 90:5-6","Ps 92:7","Isa 40:6-8","Luke 12:28","Jas 1:10-11","1 Pet 1:24"]},{"a":"O ye","r":["Matt 8:26","Matt 14:31","Matt 16:8","Matt 17:17","Mark 4:40","Mark 9:19","Luke 9:41","John 20:27","Heb 3:12"]}],"mat.6.31":[{"a":"What shall we eat","r":["Matt 4:4","Matt 15:33","Lev 25:20-22","2 Chr 25:9","Ps 37:3","Ps 55:22","Ps 78:18-31","Luke 12:29","1 Pet 5:7"]}],"mat.6.32":[{"a":"after","r":["Matt 5:46-47","Matt 20:25-26","Ps 17:14","Luke 12:30","Eph 4:17","1 Thess 4:5"]},{"a":"for your","r":["Matt 6:8","Ps 103:13","Luke 11:11-13","Luke 12:30"]}],"mat.6.33":[{"a":"seek","r":["1 Kgs 3:11-13","1 Kgs 17:13","2 Chr 1:7-12","2 Chr 31:20-21","Prov 2:1-9","Prov 3:9-10","Hag 1:2-11","Hag 2:16-19","Luke 12:31","John 6:27"]},{"a":"the kingdom","r":["Matt 3:2","Matt 4:17","Matt 13:44-46","Acts 20:25","Acts 28:31","Rom 14:17","Col 1:13-14","2 Thess 1:5","2 Pet 1:11"]},{"a":"his","r":["Matt 5:6","Isa 45:24","Jer 23:6","Luke 1:6","Rom 1:17","Rom 3:21-22","Rom 10:3","1 Cor 1:30","2 Cor 5:21","Phil 3:9","2 Pet 1:1"]},{"a":"and all","r":["Matt 19:29","Lev 25:20-21","Ps 34:9-10","Ps 37:3,18-19,25","Ps 84:11-12","Mark 10:30","Luke 18:29-30","Rom 8:31","1 Cor 3:22","1 Tim 4:8"]}],"mat.6.34":[{"a":"no","r":["Matt 6:11,25","Exod 16:18-20","Lam 3:23"]},{"a":"for","r":["Deut 33:25","1 Kgs 17:4-6,14-16","2 Kgs 7:1-2","Luke 11:3","Heb 13:5-6"]},{"a":"Sufficient","r":["John 14:27","John 16:33","Acts 14:22","1 Thess 3:3-4"]}],"mat.6.4":[{"a":"seeth","r":["Matt 6:6,18","Ps 17:3","Ps 44:21","Ps 139:1-3,12","Jer 17:10","Jer 23:24","Heb 4:13","Rev 2:23"]},{"a":"reward","r":["Matt 10:42","Matt 25:34-40","1 Sam 2:30","Luke 8:17","Luke 14:14","1 Cor 4:5","Jude 1:24"]}],"mat.6.5":[{"a":"when","r":["Matt 7:7-8","Matt 9:38","Matt 21:22","Ps 5:2","Ps 55:17","Prov 15:8","Isa 55:6-7","Jer 29:12","Dan 6:10","Dan 9:4-19","Luke 18:1","John 16:24","Eph 6:18","Col 4:2-3","1 Thess 5:17","Jas 5:15-16"]},{"a":"thou shalt not","r":["Matt 6:2","Matt 23:14","Job 27:8-10","Isa 1:15","Luke 18:10-11","Luke 20:47"]},{"a":"for","r":["Matt 23:6","Mark 12:38","Luke 11:43"]},{"a":"Verily","r":["Matt 6:2","Prov 16:5","Luke 14:12-14","Jas 4:6"]}],"mat.6.6":[{"a":"enter","r":["Matt 14:23","Matt 26:36-39","Gen 32:24-29","2 Kgs 4:33","Isa 26:20","John 1:48","Acts 9:40","Acts 10:9,30"]},{"a":"pray","r":["Ps 34:15","Isa 65:24","John 20:17","Rom 8:5","Eph 3:14"]}],"mat.6.7":[{"a":"use","r":["1 Kgs 18:26-29","Eccl 5:2-3,7","Acts 19:34"]},{"a":"repetitions","r":["Matt 26:39,42,44","1 Kgs 8:26-54","Dan 9:18-19"]},{"a":"the heathen","r":["Matt 6:32","Matt 18:17"]}],"mat.6.8":[{"a":"your","r":["Matt 6:32","Ps 38:9","Ps 69:17-19","Luke 12:30","John 16:23-27","Phil 4:6"]}],"mat.6.9":[{"a":"this","r":["Luke 11:1-2"]},{"a":"Our","r":["Matt 6:1,6,14","Matt 5:16,48","Matt 7:11","Matt 10:29","Matt 26:29,42","Isa 63:16","Isa 64:8","Luke 15:18,21","John 20:17","Rom 1:7","Rom 8:15","Gal 1:1","Gal 4:6","1 Pet 1:17"]},{"a":"which","r":["Matt 23:9","2 Chr 20:6","Ps 115:3","Isa 57:15","Isa 66:1"]},{"a":"Hallowed","r":["Lev 10:3","2 Sam 7:26","1 Kgs 8:43","1 Chr 17:24","Neh 9:5","Ps 72:18","Ps 111:9","Isa 6:3","Isa 37:20","Ezek 36:23","Ezek 38:23","Hab 2:14","Zech 14:9","Mal 1:11","Luke 2:14","Luke 11:2","1 Tim 6:16","Rev 4:11","Rev 5:12"]}],"mat.7.1":[{"a":"Judge not, that ye be not judged.","r":["Isa 66:5","Ezek 16:52-56","Luke 6:37","Rom 2:1-2","Rom 14:3-4,10-13","1 Cor 4:3-5","Jas 3:1","Jas 4:11-12"]}],"mat.7.11":[{"a":"being","r":["Gen 6:5","Gen 8:21","Job 15:16","Jer 17:9","Rom 3:9,19","Gal 3:22","Eph 2:1-3","Titus 3:3"]},{"a":"how","r":["Exod 34:6-7","2 Sam 7:19","Ps 86:5,15","Ps 103:11-13","Isa 49:15","Isa 55:8-9","Hos 11:8-9","Mic 7:18","Mal 1:6","Luke 11:11-13","John 3:16","Rom 5:8-10","Rom 8:32","Eph 2:4-5","1 John 3:1","1 John 4:10"]},{"a":"good","r":["Ps 84:11","Ps 85:12","Jer 33:14","Hos 14:2","Luke 2:10-11","Luke 11:13","2 Cor 9:8-15","Titus 3:4-7"]}],"mat.7.12":[{"a":"all","r":["Luke 6:31"]},{"a":"for","r":["Matt 22:39-40","Lev 19:18","Isa 1:17-18","Jer 7:5-6","Ezek 18:7-8,21","Amos 5:14-15","Mic 6:8","Zech 7:7-10","Zech 8:16-17","Mal 3:5","Mark 12:29-34","Rom 13:8-10","Gal 5:13-14","1 Tim 1:5","Jas 2:10-13"]}],"mat.7.13":[{"a":"at","r":["Matt 3:2,8","Matt 18:2-3","Matt 23:13","Prov 9:6","Isa 55:7","Ezek 18:27-32","Luke 9:33","Luke 13:24","Luke 13:25","Luke 14:33","John 10:9","John 14:6","Acts 2:38-40","Acts 3:19","2 Cor 6:17","Gal 5:24"]},{"a":"for","r":["Gen 6:5,12","Ps 14:2-3","Isa 1:9","Rom 3:9-19","2 Cor 4:4","Eph 2:2-3","1 John 5:19","Rev 12:9","Rev 13:8","Rev 20:3"]},{"a":"that","r":["Matt 25:41,46","Prov 7:27","Prov 16:25","Rom 9:22","Phil 3:19","2 Thess 1:8-9","1 Pet 4:17-18","Rev 20:15"]}],"mat.7.14":[{"a":"narrow","r":["Matt 16:24-25","Prov 4:26-27","Prov 8:20","Isa 30:21","Isa 35:8","Isa 57:14","Jer 6:16","Mark 8:34","John 15:18-20","John 16:2,33","Acts 14:22","1 Thess 3:2-5"]},{"a":"and few","r":["Matt 20:16","Matt 22:14","Matt 25:1-12","Luke 12:32","Luke 13:23-30","Rom 9:27-29,32","Rom 11:5-6","Rom 12:2","Eph 2:2-3","1 Pet 3:20-21"]}],"mat.7.15":[{"a":"Beware","r":["Matt 10:17","Matt 16:6,11","Mark 12:38","Luke 12:15","Acts 13:40","Phil 3:2","Col 2:8","2 Pet 3:17"]},{"a":"false","r":["Matt 24:4-5,11,24-25","Deut 13:1-3","Isa 9:15-16","Jer 14:14-16","Jer 23:13-16","Jer 28:15-17","Jer 29:21,32","Ezek 13:16,22","Mic 3:5-7,11","Mark 13:22-23","2 Pet 2:1-3","1 John 4:1","Rev 19:20"]},{"a":"which","r":["Zech 13:4","Mark 12:38-40","Rom 16:17-18","2 Cor 11:13-15","Gal 2:4","Eph 4:14","Eph 5:6","Col 2:8","1 Tim 4:1-3","2 Tim 3:5-9,13","2 Tim 4:3","2 Pet 2:1-3,18-19","Jude 1:4","Rev 13:11-17"]},{"a":"are","r":["Isa 56:10-11","Ezek 22:25","Mic 3:5","Zeph 3:3-4","Acts 20:29-31","Rev 17:6"]}],"mat.7.16":[{"a":"shall","r":["Matt 7:20","Matt 12:33","2 Pet 2:10-18","Jude 1:10-19"]},{"a":"Do","r":["Luke 6:43-45","Jas 3:12"]}],"mat.7.17":[{"a":"every","r":["Ps 1:3","Ps 92:13-14","Isa 5:3-5","Isa 61:3","Jer 11:19","Jer 17:8","Luke 13:6-9","Gal 5:22-24","Eph 5:9","Phil 1:11","Col 1:10","Jas 3:17-18"]},{"a":"but","r":["Matt 12:33-35","Jude 1:12"]}],"mat.7.18":[{"a":"cannot","r":["Gal 5:17","1 John 3:9-10"]}],"mat.7.19":[{"a":"bringeth","r":["Matt 3:10","Matt 21:19-20","Isa 5:5-7","Isa 27:11","Ezek 15:2-7","Luke 3:9","Luke 13:6-9","John 15:2-6","Heb 6:8","Jude 1:12"]}],"mat.7.2":[{"a":"For with what judgment ye judge, ye shall be judged: and with what measure ye mete, it shall be measured to you again.","r":["Judg 1:7","Ps 18:25-26","Ps 137:7-8","Jer 51:24","Obad 1:15","Mark 4:24","Luke 6:38","2 Cor 9:6","2 Thess 1:6-7","Jas 2:13","Rev 18:6"]}],"mat.7.20":[{"a":"Wherefore by their fruits ye shall know them.","r":["Matt 7:16","Acts 5:38"]}],"mat.7.21":[{"a":"saith","r":["Matt 25:11-12","Hos 8:2-3","Luke 6:46","Luke 13:25","Acts 19:13-20","Rom 2:13","Titus 1:16","Jas 1:22","Jas 2:20-26"]},{"a":"shall","r":["Matt 18:3","Matt 19:24","Matt 21:31","Matt 25:11-12,21","Isa 48:1-2","Mark 9:47","Mark 10:23-24","Luke 18:25","John 3:5","Acts 14:22","Heb 4:6"]},{"a":"that","r":["Matt 12:50","Matt 21:29-31","Mark 3:35","Luke 11:28","John 6:40","John 7:17","Rom 12:2","Eph 6:6","Col 4:12","1 Thess 4:3","1 Thess 5:18","Heb 13:21","1 Pet 2:15","1 Pet 4:2","1 John 3:21-24","Rev 22:14"]},{"a":"my","r":["Matt 10:32-33","Matt 16:17","Matt 18:10,19,35","Matt 26:39,42","John 5:17","John 10:29-30","John 14:7","John 15:23","Rev 2:27","Rev 3:5"]}],"mat.7.22":[{"a":"to me","r":["Matt 7:21","Matt 24:36","Isa 2:11,17","Mal 3:17-18","Luke 10:12","1 Thess 5:4","2 Thess 1:10","2 Tim 1:12,18","2 Tim 4:8"]},{"a":"have we","r":["Matt 10:5-8","Num 24:4","Num 31:8","1 Kgs 22:11-20","Jer 23:13-32","Luke 13:26","John 11:51","Acts 19:13-15","1 Cor 13:1-2","Heb 6:4-6"]}],"mat.7.23":[{"a":"I never","r":["Matt 25:12","John 10:14,27-30","2 Tim 2:19"]},{"a":"depart","r":["Matt 25:41","Ps 5:5","Ps 6:8","Luke 13:25,27","Rev 22:15"]}],"mat.7.24":[{"a":"whosoever","r":["Matt 7:7-8,13-14","Matt 5:3-12","Matt 5:28-32","Matt 6:14-15,19-21","Matt 12:50","Luke 6:47-49","Luke 11:28","John 13:17","John 14:15,22-24","John 15:10,14","Rom 2:6-9","Gal 5:6-7","Gal 6:7-8","Jas 1:21-27","Jas 2:17-26","1 John 2:3","1 John 3:22-24","1 John 5:3-5","Rev 22:14-15"]},{"a":"a wise","r":["Job 28:28","Ps 111:10","Ps 119:99,130","Prov 10:8","Prov 14:8","Jas 3:13-18"]},{"a":"which","r":["1 Cor 3:10-11"]}],"mat.7.25":[{"a":"the rain","r":["Ezek 13:11-16","Mal 3:3","Acts 14:22","1 Cor 3:13-15","Jas 1:12","1 Pet 1:7"]},{"a":"for","r":["Matt 16:18","Ps 92:13-15","Ps 125:1-2","Eph 3:17","Col 2:7","1 Pet 1:5","1 John 2:19"]}],"mat.7.26":[{"a":"doeth","r":["1 Sam 2:30","Prov 14:1","Jer 8:9","Luke 6:49","Jas 2:20"]}],"mat.7.27":[{"a":"And the rain descended, and the floods came, and the winds blew, and beat upon that house; and it fell: and great was the fall of it.","r":["Matt 12:43-45","Matt 13:19-22","Ezek 13:10-16","1 Cor 3:13","Heb 10:26-31","2 Pet 2:20-22"]}],"mat.7.28":[{"a":"the people","r":["Matt 13:54","Ps 45:2","Mark 1:22","Mark 6:2","Luke 4:22,32","Luke 19:48","John 7:15,46"]}],"mat.7.29":[{"a":"having","r":["Matt 5:20,28,32,44","Matt 21:23-27","Matt 28:18","Deut 18:18-19","Eccl 8:4","Isa 50:4","Jer 23:28-29","Mic 3:8","Luke 21:15","Acts 3:22-23","Acts 6:10","Heb 4:12-13"]},{"a":"and not","r":["Matt 15:1-9","Matt 23:2-6,15-24","Mark 7:5-13","Luke 20:8,46-47"]}],"mat.7.3":[{"a":"why","r":["Luke 6:41-42","Luke 18:11"]},{"a":"but","r":["2 Sam 12:5-6","2 Chr 28:9-10","Ps 50:16-21","John 8:7-9","Gal 6:1"]}],"mat.7.5":[{"a":"Thou hypocrite","r":["Matt 22:18","Matt 23:14-28","Luke 12:56","Luke 13:15"]},{"a":"first","r":["Ps 51:9-13","Luke 4:23","Luke 6:42","Acts 19:15"]}],"mat.7.6":[{"a":"that","r":["Matt 10:14-15","Matt 15:26","Prov 9:7-8","Prov 23:9","Prov 26:11","Acts 13:45-47","Phil 3:2","Heb 6:6","Heb 10:29","2 Pet 2:22"]},{"a":"cast","r":["Prov 11:22"]},{"a":"turn","r":["Matt 22:5-6","Matt 24:10","2 Cor 11:26","2 Tim 4:14-15"]}],"mat.7.7":[{"a":"and it","r":["Matt 7:11","Matt 21:22","1 Kgs 3:5","Ps 10:17","Ps 50:15","Ps 86:5","Ps 145:18-19","Isa 55:6-7","Jer 29:12-13","Jer 33:3","Mark 11:24","Luke 11:9-10,13","Luke 18:1","John 4:10","John 14:13-14","John 15:7,16","John 16:23-24","Jas 1:5-6","Jas 5:15","1 John 3:22","1 John 5:14-15","Rev 3:17-18"]},{"a":"seek","r":["Matt 6:33","Ps 10:4","Ps 27:8","Ps 69:32","Ps 70:4","Ps 105:3-4","Ps 119:12","Prov 8:17","Song 3:2","Amos 5:4","Rom 2:7","Rom 3:11","Heb 11:6"]},{"a":"knock","r":["Luke 13:25"]}],"mat.7.8":[{"a":"For every one that asketh receiveth; and he that seeketh findeth; and to him that knocketh it shall be opened.","r":["Matt 15:22-28","2 Chr 33:1-2,19","Ps 81:10,16","John 2:2","John 3:8-10","Luke 23:42-43","Acts 9:11"]}],"mat.7.9":[{"a":"Or what man is there of you, whom if his son ask bread, will he give him a stone?","r":["Luke 11:11-13"]}],"psa.1.1":[{"a":"Blessed","r":["Ps 2:12","Ps 32:1-2","Ps 34:8","Ps 84:12","Ps 106:3","Ps 112:1","Ps 115:12-15","Ps 119:1-2","Ps 144:15","Ps 146:5","Deut 28:2-68","Deut 33:29","Jer 17:7","Matt 16:17","Luke 11:28","John 13:17","John 20:29","Rev 22:14"]},{"a":"walketh","r":["Ps 81:12","Gen 5:24","Lev 26:27-28","1 Kgs 16:31","Job 31:5","Prov 1:15","Prov 4:14-15","Prov 13:20","Ezek 20:18","1 Pet 4:3"]},{"a":"counsel","r":["Ps 64:2","Gen 49:6","2 Chr 22:3","Job 10:3","Job 21:16","Luke 23:51"]},{"a":"standeth","r":["Ps 26:12","Rom 5:2","Eph 6:13"]},{"a":"way","r":["Ps 1:6","Ps 36:4","Ps 146:9","Prov 2:12","Prov 4:19","Prov 13:15","Matt 7:13-14"]},{"a":"sitteth","r":["Ps 26:4-5","Ps 119:115","Jer 15:17"]},{"a":"scornful","r":["Prov 1:22","Prov 3:34","Prov 9:12","Prov 19:29"]}],"psa.1.2":[{"a":"But his","r":["Ps 40:8","Ps 112:1","Ps 119:11,35,47-48,72,92","Job 23:12","Jer 15:16","Rom 7:22","1 John 5:3"]},{"a":"meditate","r":["Ps 104:34","Ps 119:11,15,97-99","Josh 1:8","1 Tim 4:15"]},{"a":"day","r":["Ps 88:1","Luke 2:37","Luke 18:7","1 Thess 2:9","2 Tim 1:3"]}],"psa.1.3":[{"a":"tree","r":["Job 14:9","Isa 44:4","Jer 17:8","Ezek 17:8","Ezek 19:10","Ezek 47:12","Rev 22:2"]},{"a":"bringeth","r":["Ps 92:14","Matt 21:34,41"]},{"a":"shall not","r":["Isa 27:11","Matt 13:6","Matt 21:19","John 15:6","Jude 1:12"]},{"a":"whatsoever","r":["Ps 128:2","Ps 129:8","Gen 39:3,23","Josh 1:7-8","1 Chr 22:11","2 Chr 31:21","2 Chr 32:23","Isa 3:10"]}],"psa.1.4":[{"a":"like","r":["Ps 35:5","Job 21:18","Isa 17:13","Isa 29:5","Hos 13:3","Matt 3:12"]}],"psa.1.5":[{"a":"shall","r":["Ps 5:5","Ps 24:3","Luke 21:36","Jude 1:15"]},{"a":"sinners","r":["Ps 26:9","Mal 3:18","Matt 13:49","Matt 25:32,41,46"]}],"psa.1.6":[{"a":"knoweth","r":["Ps 37:18-24","Ps 139:1-2","Ps 142:3","Job 23:10","Nah 1:7","John 10:14,27","2 Tim 2:19"]},{"a":"way of the ungodly","r":["Ps 112:10","Ps 146:9","Prov 14:12","Prov 15:9","Matt 7:13","2 Pet 2:12"]}],"psa.119.1":[{"a":"Blessed","r":["Ps 1:1-3","Ps 32:1-2","Ps 112:1","Ps 128:1","Matt 5:3-12","Luke 11:28","John 13:17","Jas 1:25","Rev 22:14"]},{"a":"undefiled","r":["2 Kgs 20:3","2 Chr 31:20-21","Job 1:1,8","John 1:47","Acts 24:16","2 Cor 1:12","Titus 2:11-12"]},{"a":"walk","r":["Ezek 11:20","Hos 14:9","Luke 1:6","1 Thess 4:1-2"]}],"psa.119.10":[{"a":"my whole","r":["Ps 119:2,34,58,69","Ps 78:37","1 Sam 7:3","2 Chr 15:15","Jer 3:10","Hos 10:2","Zeph 1:5-6","Matt 6:24","Col 3:22","1 John 2:15"]},{"a":"O let me","r":["Ps 119:21,118,133,176","Ps 23:3","Ps 125:5","Ps 143:8-10","Prov 2:13","Prov 21:16","Isa 35:8","Ezek 34:6","2 Pet 2:15-22"]}],"psa.119.100":[{"a":"understand","r":["1 Kgs 12:6-15","Job 12:12","Job 15:9-10","Job 32:4,10"]},{"a":"because","r":["Ps 111:10","Job 28:28","Jer 8:8-9","Matt 7:24","Jas 3:13"]}],"psa.119.101":[{"a":"refrained","r":["Ps 119:59-60,104,126","Ps 18:23","Prov 1:15","Isa 53:6","Isa 55:7","Jer 2:36","Titus 2:11-12","1 Pet 2:1-2","1 Pet 3:10-11"]}],"psa.119.102":[{"a":"departed","r":["Ps 18:21","Prov 5:7","Jer 32:40"]},{"a":"for thou","r":["Eph 4:20-24","1 Thess 2:13","1 John 2:19,27"]}],"psa.119.103":[{"a":"sweet","r":["Ps 19:10","Ps 63:5","Job 23:12","Prov 3:17","Prov 8:11","Prov 24:13-14","Song 1:2-4","Song 5:1"]}],"psa.119.104":[{"a":"Through","r":["Ps 119:98,100"]},{"a":"therefore","r":["Ps 119:128","Ps 36:4","Ps 97:10","Ps 101:3","Prov 8:13","Amos 5:15","Rom 12:9"]},{"a":"false way","r":["Ps 119:29-30","Prov 14:12","Matt 7:13"]}],"psa.119.105":[{"a":"word","r":["Ps 19:8","Ps 43:3","Prov 6:23","Eph 5:13","2 Pet 1:19"]},{"a":"lamp","r":["Ps 18:28","Job 29:3"]}],"psa.119.106":[{"a":"sworn","r":["Ps 56:12","Ps 66:13-14","2 Chr 15:13-14","Neh 10:29","Eccl 5:4-5","Matt 5:33","2 Cor 8:5"]},{"a":"that I will","r":["Ps 119:115","2 Kgs 23:3"]}],"psa.119.107":[{"a":"afflicted","r":["Ps 6:1","Ps 22:14-18","Ps 34:19"]},{"a":"quicken","r":["Ps 119:25,88","Ps 143:11"]}],"psa.119.108":[{"a":"Accept","r":["Num 29:39","Hos 14:2","Heb 13:15"]},{"a":"teach","r":["Ps 119:12,26,130,169"]}],"psa.119.109":[{"a":"My soul","r":["Judg 12:3","1 Sam 19:5","1 Sam 20:3","Job 13:14","Rom 8:36","1 Cor 15:31","2 Cor 11:23"]},{"a":"yet do I not","r":["Ps 119:83,117,152"]}],"psa.119.11":[{"a":"Thy word","r":["Ps 119:97","Ps 1:2","Ps 37:31","Ps 40:8","Job 22:22","Prov 2:1,10-11","Isa 51:7","Jer 15:16","Luke 2:19,51","Col 3:16"]},{"a":"that I","r":["Ps 19:13"]}],"psa.119.110":[{"a":"wicked","r":["Ps 119:85","Ps 10:8-18","Ps 124:6-7","Ps 140:5","Ps 141:9","Prov 1:11-12","Jer 18:22"]},{"a":"yet I erred","r":["Ps 119:10,21,51,87,95","Dan 6:10","Luke 20:19-26"]}],"psa.119.111":[{"a":"Thy testimonies","r":["Ps 119:14,127,162","Ps 16:5","Deut 33:4","Isa 54:17","Acts 26:18","Col 1:12","Heb 9:15","1 Pet 1:4"]},{"a":"for they","r":["Ps 119:74,92,174","Ps 19:8","Jer 15:16","1 Pet 1:8"]}],"psa.119.112":[{"a":"inclined","r":["Ps 119:36","Ps 141:4","Josh 24:23","1 Kgs 8:58","2 Chr 19:3","Phil 2:13"]},{"a":"the end","r":["Ps 119:33,44","1 Pet 1:13","Rev 2:10"]}],"psa.119.113":[{"a":"hate","r":["Ps 94:11","Isa 55:7","Jer 4:14","Mark 7:21","2 Cor 10:5"]},{"a":"thy law","r":["Ps 119:97,103"]}],"psa.119.114":[{"a":"my hiding","r":["Ps 32:7","Ps 91:1-2","Isa 32:2"]},{"a":"my shield","r":["Ps 3:3","Ps 84:11"]},{"a":"I hope","r":["Ps 119:81","Ps 130:5-6"]}],"psa.119.115":[{"a":"Depart","r":["Ps 6:8","Ps 26:5,9","Ps 139:19","Matt 7:23","Matt 25:41","1 Cor 15:33"]},{"a":"for I will","r":["Ps 119:106","Josh 24:15"]}],"psa.119.116":[{"a":"Uphold","r":["Ps 37:17,24","Ps 41:12","Ps 63:8","Ps 94:18","Isa 41:10","Isa 42:1"]},{"a":"and let me","r":["Ps 25:2","Isa 45:17","Rom 5:5","Rom 9:32","Rom 10:11","1 Pet 2:6"]}],"psa.119.117":[{"a":"Hold","r":["Ps 17:5","Ps 71:6","Ps 73:23","Ps 139:10","Isa 41:13","John 10:28-29","Rom 14:4","1 Pet 1:5","Jude 1:24"]},{"a":"and I will","r":["Ps 119:6,48,111-112"]}],"psa.119.118":[{"a":"trodden","r":["Isa 25:10","Isa 63:3","Mal 4:3","Luke 21:24","Rev 14:20"]},{"a":"err","r":["Ps 119:10,21","Ps 95:10"]},{"a":"their deceit","r":["Ps 119:29","Ps 78:36-37,57","Isa 44:20","Eph 4:22","Eph 5:6","2 Thess 2:9-11","2 Tim 3:13","1 John 2:21","Rev 18:23"]}],"psa.119.119":[{"a":"puttest away","r":["1 Sam 15:23","Jer 6:30","Ezek 22:18-22","Mal 3:2-3","Matt 3:12","Matt 7:23","Matt 13:40-42,49-50"]},{"a":"therefore","r":["Ps 119:111,126-128"]}],"psa.119.12":[{"a":"Blessed","r":["1 Tim 1:11","1 Tim 6:15"]},{"a":"teach","r":["Ps 119:26-27,33,64,66,68,71-72,108,124-125,135","Ps 86:11","Ps 143:10","Luke 24:45","John 14:26","1 John 2:27"]}],"psa.119.120":[{"a":"My flesh","r":["Ps 119:53","Lev 10:1-3","1 Sam 6:20","2 Sam 6:8-9","1 Chr 24:16-17,30","2 Chr 34:21,27","Isa 66:2","Dan 10:8-11","Hab 3:16","Phil 2:12","Heb 12:21,28-29","Rev 1:17-18"]}],"psa.119.121":[{"a":"I have","r":["Ps 7:3-5","Ps 18:20-24","Ps 75:2","1 Sam 24:11-15","1 Sam 25:28","2 Sam 8:15","Acts 21:16","Acts 25:10-11","2 Cor 1:12"]},{"a":"leave me","r":["Ps 37:33","Ps 57:3-4","2 Pet 2:9"]}],"psa.119.122":[{"a":"surety","r":["Gen 43:9","Prov 22:26-27","Isa 38:14","Phlm 1:18-19","Heb 7:22"]},{"a":"let not","r":["Ps 119:21","Ps 36:11"]}],"psa.119.123":[{"a":"Mine eyes fail for thy salvation, and for the word of thy righteousness.","r":["Ps 119:81-82","Ps 69:3","Ps 130:6","Ps 143:7","Lam 4:17"]}],"psa.119.124":[{"a":"Deal","r":["Ps 119:41,76-77,132","Ps 51:1","Ps 69:13,16","Ps 79:8","Ps 103:10","Ps 130:3-4,7","Dan 9:18","Luke 18:13","2 Tim 1:16-18"]},{"a":"teach","r":["Ps 119:12,26","Ps 143:10-12","Neh 9:20"]}],"psa.119.125":[{"a":"I am thy","r":["Ps 119:94","Ps 86:16","Ps 116:16","Rom 6:22"]},{"a":"give","r":["Ps 119:34,66","2 Chr 1:7-10","2 Cor 3:5-6","2 Tim 2:7","Jas 1:5","Jas 3:13-17"]},{"a":"that I","r":["Ps 119:11,18-19,29","Prov 9:10","Prov 14:8"]}],"psa.119.126":[{"a":"time","r":["Ps 9:19","Ps 102:13","Gen 22:10-11,14","Deut 32:36","Isa 42:14"]},{"a":"they","r":["Jer 8:8","Hab 1:4","Mal 2:8","Matt 15:6","Rom 3:31","Rom 4:14"]}],"psa.119.127":[{"a":"I love","r":["Ps 119:72","Ps 19:10","Prov 3:13-18","Prov 8:11","Prov 16:16","Matt 13:45-46","Eph 3:8"]}],"psa.119.128":[{"a":"I esteem","r":["Ps 119:6","Ps 19:7-8","Deut 4:8","Job 33:27","Prov 30:5","Rom 7:12,14,16,22"]},{"a":"and I","r":["Ps 119:104,118"]}],"psa.119.129":[{"a":"testimonies","r":["Ps 119:18","Ps 139:6","Isa 9:6","Isa 25:1","Rev 19:10"]},{"a":"doth","r":["Ps 119:2,31,146","Ps 25:10"]}],"psa.119.13":[{"a":"I declared","r":["Ps 119:46,172","Ps 34:11","Ps 37:30","Ps 40:9-10","Ps 71:15-18","Ps 118:17","Matt 10:27","Matt 12:34","Acts 4:20"]}],"psa.119.130":[{"a":"entrance","r":["Ps 119:105","Prov 6:23","Isa 8:20","Luke 1:77-79","Acts 26:18","2 Cor 4:4,6","Eph 5:13-14","2 Pet 1:19"]},{"a":"it giveth","r":["Ps 19:7","Prov 1:4,22-23","Prov 9:4-6","Rom 16:18-19","2 Tim 3:15-17"]}],"psa.119.131":[{"a":"opened","r":["Ps 119:20","Ps 42:1","Isa 26:8-9","1 Pet 2:2"]},{"a":"I longed","r":["Ps 119:40,162,174","Heb 12:14"]}],"psa.119.132":[{"a":"Look","r":["Ps 119:124","Ps 25:18","Exod 4:31","1 Sam 1:11","2 Sam 16:12","Isa 63:7-9"]},{"a":"as thou usest to do unto those","r":["Ps 106:4","2 Thess 1:6-7"]}],"psa.119.133":[{"a":"Order","r":["Ps 119:116","Ps 17:5","Ps 32:8","Ps 121:3","1 Sam 2:9"]},{"a":"let not","r":["Ps 19:13","Rom 6:12-14","Rom 7:23-24"]}],"psa.119.134":[{"a":"Deliver me from the oppression of man: so will I keep thy precepts.","r":["Ps 119:122","Ps 56:1-2,13","Ps 105:43-45","Ezek 11:17-20","Ezek 36:24-27","Luke 1:74-75","Acts 9:31"]}],"psa.119.135":[{"a":"Make","r":["Ps 4:6","Ps 80:1,3,7,19","Num 6:25-26","Job 33:26","Rev 22:4-5"]},{"a":"and teach","r":["Ps 119:12,26","Job 34:32","Job 35:11","Job 36:22","Luke 24:45"]}],"psa.119.136":[{"a":"Rivers of waters run down mine eyes, because they keep not thy law.","r":["Ps 119:53,158","1 Sam 15:11","Jer 9:1,18","Jer 13:17","Jer 14:17","Ezek 9:4","Luke 19:41","Rom 9:2-3"]}],"psa.119.137":[{"a":"TZADDI. Righteous art thou, O LORD, and upright are thy judgments.","r":["Ps 99:4","Ps 103:6","Ps 145:17","Deut 32:4","Ezra 9:15","Neh 9:33","Jer 12:1","Dan 9:7,14","Rom 2:5","Rom 3:5-6","Rom 9:14","Rev 15:3-4","Rev 16:7","Rev 19:2"]}],"psa.119.138":[{"a":"testimonies","r":["Ps 119:86,144","Ps 19:7-9","Deut 4:8,45"]}],"psa.119.139":[{"a":"zeal","r":["Ps 69:9","1 Kgs 19:10,14","John 2:17"]},{"a":"because","r":["Ps 53:4","Matt 9:13","Matt 12:3-5","Matt 15:4-6","Matt 21:13,16,42","Matt 22:29","Acts 13:27","Acts 28:23-27"]}],"psa.119.14":[{"a":"rejoiced","r":["Ps 119:47,72,77,111,127,162","Ps 19:9-10","Ps 112:1","Job 23:12","Jer 15:16","Matt 13:44","Acts 2:41-47"]}],"psa.119.140":[{"a":"pure","r":["Ps 119:128","Ps 12:6","Ps 18:30","Ps 19:8","Prov 30:5","Rom 7:12,16,22","1 Pet 2:2","2 Pet 1:21"]}],"psa.119.141":[{"a":"small","r":["Ps 22:6","Ps 40:17","Prov 15:16","Prov 16:8","Prov 19:1","Isa 53:3","Luke 6:20","Luke 9:58","2 Cor 8:9","Jas 2:5"]},{"a":"yet do","r":["Ps 119:109,176","Prov 3:1"]}],"psa.119.142":[{"a":"an everlasting","r":["Ps 119:144","Ps 36:6","Isa 51:6,8","Dan 9:24","2 Thess 1:6-10"]},{"a":"and thy","r":["Ps 119:151","Ps 19:9","John 17:17","Eph 4:21"]}],"psa.119.143":[{"a":"Trouble","r":["Ps 119:107","Ps 18:4-5","Ps 88:3-18","Ps 116:3","Ps 130:1","Mark 14:33-34"]},{"a":"yet thy","r":["Ps 119:16,47,77","Job 23:12","John 4:34"]}],"psa.119.144":[{"a":"righteousness","r":["Ps 119:138,152","Matt 5:18","1 Pet 1:23-25"]},{"a":"give me","r":["Ps 119:34,66,73,169","2 Cor 4:6","1 John 5:20-21"]},{"a":"understanding","r":["Prov 10:21","Isa 6:9-10","Isa 27:11","Jer 4:22","Dan 12:10","Hos 4:6","Matt 13:19","John 17:3"]}],"psa.119.145":[{"a":"cried","r":["Ps 119:10","Ps 61:1-2","Ps 62:8","Ps 86:4","Ps 102:1","Ps 142:1-2","1 Sam 1:10,15","Jer 29:13"]},{"a":"I will","r":["Ps 119:44,106,115"]}],"psa.119.146":[{"a":"and I shall keep","r":["Ps 119:134","Judg 10:15-16","Matt 1:21","Titus 2:14","Titus 3:4-8"]}],"psa.119.147":[{"a":"I prevented","r":["Ps 5:3","Ps 21:3","Ps 42:8","Ps 88:13","Ps 130:6","Isa 26:9","Mark 1:35"]},{"a":"hoped","r":["Ps 119:74,81","Ps 56:4","Ps 130:5","Heb 6:17-19"]}],"psa.119.148":[{"a":"eyes","r":["Ps 119:62","Ps 63:1,6","Ps 139:17-18","Lam 2:19","Luke 6:12"]}],"psa.119.149":[{"a":"Hear","r":["Ps 5:2-3","Ps 55:2","Ps 64:1"]},{"a":"according unto","r":["Ps 51:1","Ps 69:16","Ps 109:21","Isa 63:7"]},{"a":"quicken me","r":["Ps 119:25,40,154,156"]}],"psa.119.15":[{"a":"meditate","r":["Ps 119:23,48,78,97,131,148","Ps 1:2","Jas 1:25"]},{"a":"have respect","r":["Ps 119:6,117"]}],"psa.119.150":[{"a":"draw nigh","r":["Ps 22:11-13,16","Ps 27:2","1 Sam 23:16","2 Sam 17:16","Matt 26:46-47"]},{"a":"for from","r":["Ps 50:17","Job 21:14","Prov 1:7,22","Prov 28:9","Eph 2:13-14"]}],"psa.119.151":[{"a":"near","r":["Ps 46:1","Ps 75:1","Ps 139:2","Ps 145:18","Deut 4:7","Matt 1:23"]},{"a":"all","r":["Ps 119:138,142"]}],"psa.119.152":[{"a":"thy testimonies","r":["Ps 119:144,160","Ps 89:34-37","Ps 111:7-8","Eccl 3:14","Luke 21:33"]}],"psa.119.153":[{"a":"Consider","r":["Ps 119:159","Ps 9:13","Ps 13:3-4","Ps 25:19","Exod 3:7-8","Neh 9:32","Lam 2:20","Lam 5:1"]},{"a":"for I","r":["Ps 119:16,98,109,141,176"]}],"psa.119.154":[{"a":"Plead","r":["Ps 35:1","Ps 43:1","1 Sam 24:15","Job 5:8","Prov 22:23","Jer 11:20","Jer 50:34","Jer 51:36","Mic 7:9","1 John 2:1"]},{"a":"quicken","r":["Ps 119:25,40"]}],"psa.119.155":[{"a":"Salvation","r":["Ps 18:27","Job 5:4","Isa 46:12","Isa 57:19","Eph 2:17-18"]},{"a":"for they","r":["Ps 10:4","Job 21:14-15","Prov 1:7","Luke 16:24","Rom 3:11"]}],"psa.119.156":[{"a":"are thy","r":["Ps 51:1","Ps 86:5,13,15","1 Chr 21:13","Isa 55:7","Isa 63:7"]}],"psa.119.157":[{"a":"Many","r":["Ps 3:1-2","Ps 22:12,16","Ps 25:19","Ps 56:2","Ps 118:10-12","Matt 24:9","Matt 26:47","Acts 4:27"]},{"a":"yet do I","r":["Ps 119:51,110","Ps 44:17","Job 17:9","Job 23:11","Isa 42:4","Acts 20:23-24","1 Cor 15:58"]}],"psa.119.158":[{"a":"I beheld the transgressors, and was grieved; because they kept not thy word.","r":["Ps 119:53,136","Ezek 9:4","Mark 3:5"]}],"psa.119.159":[{"a":"Consider","r":["Ps 119:97,153","2 Kgs 20:3","Neh 5:19","Neh 13:22"]}],"psa.119.16":[{"a":"delight","r":["Ps 119:14,24,35,47,70,77,92","Ps 40:8","Rom 7:22","Heb 10:16-17"]},{"a":"not forget","r":["Ps 119:11,83,93,109,141,176","Prov 3:1","Jas 1:23-24"]}],"psa.119.160":[{"a":"Thy word is true from the beginning","r":["Ps 119:86,138","Prov 30:5","2 Tim 3:16"]},{"a":"and every one","r":["Ps 119:75,142,144,152","Eccl 3:14","Matt 5:18"]}],"psa.119.161":[{"a":"Princes","r":["Ps 119:23,157","1 Sam 21:15","1 Sam 24:9-15","1 Sam 26:18","John 15:25"]},{"a":"my heart","r":["Ps 4:4","Gen 39:9","Gen 42:18","2 Kgs 22:19","Neh 5:15","Job 31:23","Isa 66:2","Jer 36:23-25"]}],"psa.119.162":[{"a":"rejoice","r":["Ps 119:72,111","Jer 15:16"]},{"a":"as one","r":["1 Sam 30:16","Prov 16:19","Isa 9:3"]}],"psa.119.163":[{"a":"hate","r":["Ps 119:29,113,128","Ps 101:7","Prov 6:16-19","Prov 30:8","Amos 5:15","Rom 12:9","Eph 4:25","Rev 22:15"]}],"psa.119.164":[{"a":"Seven times","r":["Ps 119:62","Ps 55:17"]},{"a":"because","r":["Ps 48:11","Ps 97:8","Rev 19:2"]}],"psa.119.165":[{"a":"Great","r":["Prov 3:1-2,17","Isa 32:17","Isa 57:21","John 14:27","Gal 5:22-23","Gal 6:15-16","Phil 4:7"]},{"a":"nothing shall offend them","r":["Isa 8:13-15","Isa 28:13","Isa 57:14","Matt 13:21","Matt 24:24","1 Pet 2:6-8"]}],"psa.119.166":[{"a":"Lord","r":["Ps 119:81,174","Ps 130:5-7","Gen 49:18"]},{"a":"and done","r":["Ps 4:5","Ps 24:3-5","Ps 50:23","John 7:17","1 John 2:3-4"]}],"psa.119.167":[{"a":"soul","r":["Ps 119:6-8,97,111,159","John 14:21-24","John 15:9-10","Heb 10:16"]},{"a":"and I love","r":["Ps 40:8","Rom 7:22"]}],"psa.119.168":[{"a":"for all my","r":["Ps 44:20-21","Ps 98:8","Ps 139:3","Job 34:21","Prov 5:21","Jer 23:24","Heb 4:13","Rev 2:23"]}],"psa.119.169":[{"a":"Let my cry","r":["Ps 119:145","Ps 18:6","2 Chr 30:27"]},{"a":"give me","r":["Ps 119:144","1 Chr 22:12","2 Chr 1:10","Prov 2:3-5","Dan 2:21","Jas 1:5"]}],"psa.119.17":[{"a":"Deal","r":["Ps 119:65,124,132","Ps 13:6","Ps 116:7","John 1:16","2 Cor 9:7-11","Phil 4:19"]},{"a":"I may live","r":["Rom 8:2-4","Eph 2:4-5,10","Titus 2:11-12","1 John 2:29","1 John 5:3-4"]}],"psa.119.170":[{"a":"deliver me","r":["Ps 119:41","Ps 89:20-25","Gen 32:9-12","2 Sam 7:25"]}],"psa.119.171":[{"a":"My lips, etc.","r":["Ps 119:7","Ps 50:23","Ps 71:17,23-24"]}],"psa.119.172":[{"a":"tongue","r":["Ps 119:13,46","Ps 37:30","Ps 40:9-10","Ps 78:4","Deut 6:7","Matt 12:34-35","Eph 4:29","Col 4:6"]},{"a":"for all thy","r":["Ps 119:86,138,142","Rom 7:12,14"]}],"psa.119.173":[{"a":"Let","r":["Ps 119:94,117","Isa 41:10-14","Mark 9:24","2 Cor 12:9","Eph 6:10-20","Phil 4:13"]},{"a":"for","r":["Ps 119:30,35,40,111","Deut 30:19","Josh 24:15,22","1 Kgs 3:11-12","Prov 1:29","Luke 10:42"]}],"psa.119.174":[{"a":"longed","r":["Ps 119:81,166","Gen 49:18","2 Sam 23:5","Prov 13:12","Song 5:8","Rom 7:22-25","Rom 8:23-25","Phil 1:23"]},{"a":"and thy law","r":["Ps 119:16,24,47,77,111,162,167","Ps 1:2"]}],"psa.119.175":[{"a":"Let my","r":["Ps 9:13-14","Ps 30:9","Ps 51:14-15","Ps 118:18-19","Isa 38:19"]},{"a":"and let thy","r":["Ps 119:75","Isa 26:8-9","Rom 8:28","1 Cor 11:31-32","2 Cor 4:17"]}],"psa.119.176":[{"a":"gone astray","r":["Isa 53:6","Ezek 34:6,16","Matt 10:6","Matt 15:24","Matt 18:12-13","Luke 15:4-7","John 10:16","1 Pet 2:25"]},{"a":"seek","r":["Song 1:4","Jer 31:18","Luke 19:10","Gal 4:9","Phil 2:13","Jas 1:17"]},{"a":"for I do","r":["Ps 119:61,93","Hos 4:6"]}],"psa.119.18":[{"a":"Open","r":["Isa 29:10-12,18","Isa 32:3","Isa 35:5","Matt 13:13","Matt 16:17","John 9:39","Acts 26:18","2 Cor 3:14-18","2 Cor 4:4-6","Eph 1:17-18","Rev 3:18"]},{"a":"wondrous","r":["Ps 119:96","Hos 8:12","2 Cor 3:13","Heb 8:5","Heb 10:1"]}],"psa.119.19":[{"a":"a stranger","r":["Ps 39:12","Gen 47:9","1 Chr 29:15","2 Cor 5:6","Heb 11:13-16","1 Pet 2:11"]},{"a":"hide","r":["Ps 119:10","Job 39:17","Isa 63:17","Luke 9:45","Luke 24:45"]}],"psa.119.2":[{"a":"keep","r":["Ps 119:22,146","Ps 25:10","Ps 105:45","Deut 6:17","1 Kgs 2:3","Prov 23:26","Ezek 36:27","John 14:23","1 John 3:20"]},{"a":"seek","r":["Ps 119:10","Deut 4:29","2 Chr 31:21","Jer 29:13"]}],"psa.119.20":[{"a":"soul","r":["Ps 119:40,131,174","Ps 42:1","Ps 63:1","Ps 84:2","Prov 13:12","Song 5:8","Rev 3:15-16"]},{"a":"at all times","r":["Ps 106:3","Job 23:11-12","Job 27:10","Prov 17:17"]}],"psa.119.21":[{"a":"rebuked","r":["Ps 119:78","Ps 138:6","Exod 10:3","Exod 18:11","Job 40:11-12","Isa 2:11-12","Isa 10:12","Ezek 28:2-10","Dan 4:37","Dan 5:22-24","Mal 4:1","Luke 14:11","Luke 18:14","Jas 4:6","1 Pet 5:5"]},{"a":"cursed","r":["Ps 119:10,110,118","Deut 27:15-26","Deut 28:15","Deut 30:19","Neh 9:16,29","Isa 42:24","Isa 43:28","Jer 44:9-11,16,28-29","Gal 3:13"]}],"psa.119.22":[{"a":"Remove","r":["Ps 119:39,42","Ps 39:8","Ps 42:10","Ps 68:9-11,19-20","Ps 123:3-4","1 Sam 25:10,39","2 Sam 16:7-8","Job 16:20","Job 19:2-3","Heb 13:13"]},{"a":"for I have","r":["Ps 37:3,6","1 Pet 2:20","1 Pet 3:16-17","1 Pet 4:14-16"]}],"psa.119.23":[{"a":"Princes","r":["Ps 2:1-2","1 Sam 20:31","1 Sam 22:7-13","Luke 22:66","Luke 23:1-2,10-11"]}],"psa.119.24":[{"a":"testimonies","r":["Ps 119:16,77,92,143,162","Job 27:10","Jer 6:10"]},{"a":"my counsellors","r":["Ps 119:97-100,104-105","Ps 19:11","Deut 17:18-20","Josh 1:8","Prov 6:20-23","Isa 8:20","Col 3:16","2 Tim 3:15-17"]}],"psa.119.25":[{"a":"soul","r":["Ps 22:15","Ps 44:25","Isa 65:25","Matt 16:23","Rom 7:22-24","Phil 3:19","Col 3:2"]},{"a":"quicken","r":["Ps 119:37,40,88,93,107,149,156,159","Ps 71:20","Ps 80:18","Ps 143:11","Rom 8:2-3"]},{"a":"according","r":["Deut 30:6","2 Sam 7:27-29"]}],"psa.119.26":[{"a":"declared","r":["Ps 119:106","Ps 32:5","Ps 38:18","Ps 51:1-19","Prov 28:13"]},{"a":"teach","r":["Ps 119:12","Ps 25:4,8-9","Ps 27:11","Ps 86:11","Ps 143:8-10","1 Kgs 8:36"]}],"psa.119.27":[{"a":"so shall I talk","r":["Ps 71:17","Ps 78:4","Ps 105:2","Ps 111:4","Ps 145:5-6","Exod 13:14-15","Josh 4:6-7","Acts 2:11","Rev 15:3"]}],"psa.119.28":[{"a":"soul","r":["Ps 22:14","Ps 107:26","Josh 2:11,24"]},{"a":"strengthen","r":["Ps 27:14","Ps 29:11","Deut 33:25","Isa 40:29,31","Zech 10:12","Eph 3:16","Phil 4:13"]}],"psa.119.29":[{"a":"Remove","r":["Ps 119:37,104,128,163","Ps 141:3-4","Prov 30:8","Isa 44:20","Jer 16:19","Jonah 2:8","Eph 4:22-25","1 John 1:8","1 John 2:4","Rev 22:15"]},{"a":"grant me","r":["Ps 119:5","Jer 31:33-34","Heb 8:10-11"]}],"psa.119.3":[{"a":"They also do no iniquity: they walk in his ways.","r":["1 John 3:9","1 John 5:18"]}],"psa.119.30":[{"a":"chosen","r":["Ps 119:29,111,173","Josh 24:15","Prov 1:29","Luke 10:42","John 3:19-21","John 8:45","1 Pet 2:2","2 John 1:4"]},{"a":"thy judgments","r":["Ps 119:24,52","Deut 11:18-20"]}],"psa.119.31":[{"a":"stuck","r":["Ps 119:48,115","Deut 4:4","Deut 10:20","Prov 23:23","John 8:31","Acts 11:23"]},{"a":"put me","r":["Ps 119:6,80","Ps 25:2,20","Isa 45:17","Isa 49:23","Jer 17:18","Rom 5:5","1 John 2:28"]}],"psa.119.32":[{"a":"run","r":["Song 1:4","Isa 40:31","1 Cor 9:24-26","Heb 12:1"]},{"a":"enlarge","r":["Ps 119:45","Ps 18:36","1 Kgs 4:29","Job 36:15-16","Isa 60:5","Isa 61:1","Luke 1:74-75","John 8:32,36","2 Cor 3:17","2 Cor 6:11","1 Pet 2:16"]}],"psa.119.33":[{"a":"Teach","r":["Ps 119:12,26-27","Isa 54:13","John 6:45"]},{"a":"I shall keep","r":["Ps 119:8,112","Matt 10:22","Matt 24:13","1 Cor 1:7-8","Phil 1:6","1 John 2:19-20,27","Rev 2:26"]}],"psa.119.34":[{"a":"Give me","r":["Ps 119:73","Ps 111:10","Job 28:28","Prov 2:5-6","John 7:17","Jas 1:5","Jas 3:13-18"]},{"a":"I shall","r":["Deut 4:6","Matt 5:19","Matt 7:24","Jas 1:25","Jas 2:8-12","Jas 4:11"]},{"a":"observe","r":["Ps 119:10,58,69"]}],"psa.119.35":[{"a":"Make me","r":["Ps 119:27,36,173","Ezek 36:26-27","Phil 2:13","Heb 13:21"]},{"a":"the path","r":["Ps 23:3","Prov 3:17","Prov 4:11,18","Prov 8:20","Isa 2:3","Isa 48:17"]},{"a":"therein","r":["Ps 119:16","Isa 58:13-14","Rom 7:22","1 John 5:3"]}],"psa.119.36":[{"a":"Incline","r":["Ps 51:10","Ps 141:4","1 Kgs 8:58","Jer 32:39","Ezek 11:19-20"]},{"a":"and not to","r":["Ps 10:3","Exod 18:21","Ezek 33:31","Hab 2:9","Mark 7:21-22","Luke 12:15","Luke 16:14","Eph 5:3","Col 3:5","1 Tim 6:9-10,17","Heb 13:5","2 Pet 2:3,14"]}],"psa.119.37":[{"a":"Turn","r":["Num 15:39","Josh 7:21","2 Sam 11:2","Job 31:1","Prov 4:25","Prov 23:5","Isa 33:15","Matt 5:28","1 John 2:16"]},{"a":"quicken","r":["Ps 119:25,40"]}],"psa.119.38":[{"a":"Stablish","r":["Ps 119:49","2 Sam 7:25-29","2 Cor 1:20"]},{"a":"who is devoted","r":["Ps 103:11,13,17","Ps 145:19","Ps 147:11","Jer 32:39-41"]}],"psa.119.39":[{"a":"Turn","r":["Ps 119:22,31","Ps 39:8","Ps 57:3","2 Sam 12:14","1 Tim 3:7","1 Tim 5:14","Titus 2:8"]},{"a":"for thy","r":["Ps 119:20,43,75,123,131","Ps 19:9","Deut 4:8","Isa 26:8","Rom 2:2","Rev 19:2"]}],"psa.119.4":[{"a":"Thou hast commanded us to keep thy precepts diligently.","r":["Deut 4:1,9","Deut 5:29-33","Deut 6:17","Deut 11:13,22","Deut 12:32","Deut 28:1-14","Deut 30:16","Josh 1:7","Jer 7:23","Matt 28:20","John 14:15,21","Phil 4:8-9","1 John 5:3"]}],"psa.119.40":[{"a":"I have","r":["Ps 119:5,20","Matt 26:41","Rom 7:24","2 Cor 7:1","Gal 5:17","Phil 3:13-14"]},{"a":"quicken","r":["Ps 119:25,37,88,107,149,156,159","Mark 9:24","John 5:21","John 10:10","1 Cor 15:45","Eph 2:5","3 John 1:2"]}],"psa.119.41":[{"a":"VAU. Let thy mercies come also unto me, O LORD, even thy salvation, according to thy word.","r":["Ps 119:58,76-77,132","Ps 69:16","Ps 106:4-5","Luke 2:28-32"]}],"psa.119.42":[{"a":"So shall","r":["Ps 3:2","Ps 42:10","Ps 71:10-11","Ps 109:25","Matt 27:40-43,63"]},{"a":"have wherewith, etc","r":["2 Sam 16:7-8","2 Sam 19:18-20"]},{"a":"for I trust","r":["Ps 119:49,74,81","Ps 56:4,10-11","Ps 89:19-37","2 Sam 7:12-16","1 Chr 28:3-6","Acts 27:25"]}],"psa.119.43":[{"a":"take not","r":["Ps 119:13","Ps 50:16","Ps 51:14-15","Ps 71:17-18","Isa 59:21","Eph 1:13","Jas 1:18"]},{"a":"for I have","r":["Ps 119:52,120,175","Ps 7:6-9","Ps 9:4,16","Ps 43:1","1 Pet 2:23"]}],"psa.119.44":[{"a":"keep","r":["Ps 119:33-34","Rev 7:15","Rev 22:11"]}],"psa.119.45":[{"a":"And I will","r":["Ps 119:133","Luke 4:18","John 8:30-36","Jas 1:25","Jas 2:12","2 Pet 2:19"]},{"a":"for I seek","r":["Ps 119:19,71,94,148,162","Prov 2:4-5","Prov 18:1","Eccl 1:13","John 5:39","Eph 5:17"]}],"psa.119.46":[{"a":"speak","r":["Ps 138:1","Dan 3:16-18","Dan 4:1-3,25-27","Matt 10:18-19","Acts 26:1-2,24-29"]},{"a":"will not","r":["Mark 8:38","Rom 1:16","Phil 1:20","2 Tim 1:8,16","1 Pet 4:14-16","1 John 2:28"]}],"psa.119.47":[{"a":"I will delight","r":["Ps 119:16,24","Ps 112:1","John 4:34","Phil 2:5","1 Pet 2:21"]},{"a":"which","r":["Ps 119:48,97,127,140,167,174","Ps 19:7-10","Job 23:11-12","Rom 7:12,16,22"]}],"psa.119.48":[{"a":"hands","r":["Ps 10:12","Ezek 44:12","Mic 5:9"]},{"a":"unto thy","r":["Matt 7:21","John 13:17","John 15:14","Jas 1:22-25"]},{"a":"and I will","r":["Ps 119:15","Ps 1:2"]}],"psa.119.49":[{"a":"Remember","r":["Ps 105:2,42","Ps 106:4,45","Gen 8:1","Gen 32:9","Job 7:7","Isa 62:6"]},{"a":"upon which","r":["Ps 119:43,74,81,147","Ps 71:14","2 Sam 5:2","2 Sam 7:25","Rom 15:13","1 Pet 1:13,21"]}],"psa.119.5":[{"a":"O that my ways were directed to keep thy statutes!","r":["Ps 119:32,36,44-45,131,159,173","Ps 51:10","Jer 31:33","Rom 7:22-24","2 Thess 3:5","Heb 13:21"]}],"psa.119.50":[{"a":"This","r":["Ps 27:13","Ps 28:7","Ps 42:8,11","Ps 94:19","Jer 15:16","Rom 5:3-5","Rom 15:4","Heb 6:17-19","Heb 12:11-12"]},{"a":"for thy","r":["Ps 119:25","Ezek 37:10","John 6:63","Jas 1:18","1 Pet 1:3","1 Pet 2:2"]}],"psa.119.51":[{"a":"proud","r":["Ps 119:21,69","Ps 123:3-4","Jer 20:7","Luke 16:14-15","Luke 23:35"]},{"a":"yet have","r":["Ps 119:31,157","Ps 44:18","Job 23:11","Isa 38:3","Isa 42:4","Acts 20:23-24","Heb 12:1-3"]}],"psa.119.52":[{"a":"remembered","r":["Ps 77:5,11-12","Ps 105:5","Ps 143:5","Exod 14:29-30","Num 16:3-35","Deut 1:35-36","Deut 4:3-4","2 Pet 2:4-9"]}],"psa.119.53":[{"a":"horror","r":["Ps 119:136,158","Ezra 9:3,14","Ezra 10:6","Jer 13:17","Dan 4:19","Hab 3:16","Luke 19:41-42","Rom 9:1-3","2 Cor 12:21","Phil 3:18"]}],"psa.119.54":[{"a":"Thy statutes have been my songs in the house of my pilgrimage.","r":["Ps 89:1","Ps 10:1","Gen 47:9","Heb 11:13-16"]}],"psa.119.55":[{"a":"night","r":["Ps 42:8","Ps 63:6","Ps 77:6","Ps 139:18","Gen 32:24-28","Job 35:9-10","Isa 26:9","Luke 6:12","Acts 16:25"]},{"a":"kept","r":["Ps 119:17,34","John 14:21","John 15:10"]}],"psa.119.56":[{"a":"because","r":["Ps 119:165","Ps 18:18-22","1 John 3:19-24"]}],"psa.119.57":[{"a":"my portion","r":["Ps 16:5","Ps 73:26","Ps 142:5","Jer 10:16","Lam 3:24"]},{"a":"I have","r":["Ps 119:106,115","Ps 66:14","Deut 26:17-18","Josh 24:15,18,21,24-27","Neh 10:29-39"]}],"psa.119.58":[{"a":"I intreated","r":["Ps 119:10","Ps 4:6","Ps 51:1-3","Ps 86:1-3","Hos 7:14","Heb 10:22"]},{"a":"favour","r":["Ps 27:8","Job 11:19"]},{"a":"be merciful","r":["Ps 119:41,65,76,170","Ps 56:4,10","Ps 138:2","Matt 24:35"]}],"psa.119.59":[{"a":"thought","r":["Lam 3:40","Ezek 18:28,30","Hag 1:5,7","Luke 15:17-20","2 Cor 13:5"]},{"a":"turned","r":["Deut 4:30-31","Jer 8:4-6","Jer 31:18-19","Ezek 33:14-16,19","Joel 2:13","2 Cor 12:21"]}],"psa.119.6":[{"a":"shall I","r":["Ps 119:31,80","Job 22:26","Dan 12:2-3","1 John 2:28","1 John 3:20-21"]},{"a":"I have","r":["Ps 119:128","John 15:14","Jas 2:10"]}],"psa.119.60":[{"a":"made","r":["Ps 95:7-8","Ezek 10:6-8","Prov 27:1","Eccl 9:10","Gal 1:16"]}],"psa.119.61":[{"a":"The bands","r":["Ps 119:95","Ps 3:1","1 Sam 30:3-5","Job 1:17","Hos 6:9"]},{"a":"but I","r":["Ps 119:176","1 Sam 24:9-11","1 Sam 26:9-11","Prov 24:29","Rom 12:17-21"]}],"psa.119.62":[{"a":"midnight","r":["Ps 119:147,164","Ps 42:8","Mark 1:35","Acts 16:25"]},{"a":"thy","r":["Ps 119:7,75,106,137","Ps 19:9","Deut 4:8","Rom 7:12"]}],"psa.119.63":[{"a":"a companion","r":["Ps 119:79,115","Ps 16:3","Ps 101:6","Ps 142:7","Prov 13:20","Mal 3:16-18","2 Cor 6:14-17","1 John 1:3","1 John 3:14"]}],"psa.119.64":[{"a":"earth","r":["Ps 33:5","Ps 104:13","Ps 145:9"]},{"a":"teach","r":["Ps 119:12,26","Ps 27:11","Isa 2:3","Isa 48:17-18","Matt 11:29"]}],"psa.119.65":[{"a":"dealt well","r":["Ps 119:17","Ps 13:6","Ps 16:5-6","Ps 18:35","Ps 23:5-6","Ps 30:11","Ps 116:7","1 Chr 29:14"]}],"psa.119.66":[{"a":"Teach me","r":["Ps 119:34","Ps 72:1-2","1 Kgs 3:9,28","Prov 2:1-9","Prov 8:20","Isa 11:2-4","Judg 3:15","Matt 13:11","Phil 1:9","Jas 3:13-18"]},{"a":"I Have","r":["Ps 119:128,160,172","Neh 9:13-14"]}],"psa.119.67":[{"a":"Before","r":["Ps 119:176","Ps 73:5-28","Deut 32:15","2 Sam 10:19","2 Sam 11:2-27","2 Chr 33:9-13","Prov 1:32","Jer 22:21"]},{"a":"but now","r":["Ps 119:71,75","Jer 31:18-19","Hos 2:6-7","Hos 5:15","Hos 6:1","Heb 12:10-11","Rev 3:10"]}],"psa.119.68":[{"a":"good","r":["Ps 86:5","Ps 106:1","Ps 107:1","Ps 145:7-9","Exod 33:18-19","Exod 34:6-7","Isa 63:7","Matt 5:45","Matt 19:17","Mark 10:18","Luke 18:19"]},{"a":"teach","r":["Ps 119:12,26","Ps 25:8-9"]}],"psa.119.69":[{"a":"proud","r":["Ps 35:11","Ps 109:2-3","Job 13:4","Jer 43:2-3","Matt 5:11-12","Matt 26:59-68","Acts 24:5,13"]},{"a":"I will","r":["Ps 119:51,157"]},{"a":"with my whole","r":["Ps 119:34,58","Matt 6:24","Jas 1:8"]}],"psa.119.7":[{"a":"I will","r":["Ps 119:171","Ps 9:1","Ps 86:12-13","1 Chr 29:13-17"]},{"a":"when","r":["Ps 119:12,18-19,27,33-34,64,73,124","Ps 25:4-5,8-10","Ps 143:10","Isa 48:17","John 6:45"]}],"psa.119.70":[{"a":"heart is as fat","r":["Ps 17:10","Ps 73:7","Isa 6:10","Acts 28:27"]},{"a":"but I","r":["Ps 119:16,35","Ps 40:8","Rom 7:22"]}],"psa.119.71":[{"a":"good","r":["Ps 119:67","Ps 94:12-13","Isa 27:9","1 Cor 11:32","Heb 12:10-11"]}],"psa.119.72":[{"a":"better","r":["Ps 119:14,111,127,162","Ps 19:10","Prov 3:14-15","Prov 8:10-11,19","Prov 16:16","Matt 13:44-46"]}],"psa.119.73":[{"a":"Thy hands","r":["Ps 100:3","Ps 111:10","Ps 138:8","Ps 139:14-16","Job 10:8-11"]},{"a":"give me","r":["Ps 119:34,125,144,169","1 Chr 22:12","2 Chr 2:12","Job 32:8","2 Tim 2:7","1 John 5:20"]},{"a":"that I may","r":["Ps 111:10","Jas 3:18"]}],"psa.119.74":[{"a":"fear thee","r":["Ps 119:79","Ps 34:2-6","Ps 66:16","Mal 3:16"]},{"a":"I have","r":["Ps 119:42,147","Ps 108:7","Gen 32:11-12","Luke 21:33"]}],"psa.119.75":[{"a":"I know","r":["Ps 119:7,62,128,160","Deut 32:4","Job 34:23","Jer 12:1"]},{"a":"right","r":["Gen 18:25","Rom 3:4-5"]},{"a":"thou in","r":["Ps 25:10","Ps 89:30-33","Heb 12:10-11","Rev 3:19"]}],"psa.119.76":[{"a":"merciful","r":["Ps 86:5","Ps 106:4-5","2 Cor 1:3-5"]}],"psa.119.77":[{"a":"thy tender","r":["Ps 119:41","Ps 51:1-3","Lam 3:22-23","Dan 9:18"]},{"a":"for thy","r":["Ps 119:24,47,174","Ps 1:2","Heb 8:10-12"]}],"psa.119.78":[{"a":"the proud","r":["Ps 119:21,51,85","Ps 35:26"]},{"a":"without","r":["Ps 119:86","Ps 7:3-5","Ps 25:3","Ps 35:7","Ps 69:4","Ps 109:3","1 Sam 24:10-12,17","1 Sam 26:18","John 15:25","1 Pet 2:20"]},{"a":"but I will","r":["Ps 119:23","Ps 1:2"]}],"psa.119.79":[{"a":"Let those","r":["Ps 119:63,74","Ps 7:7","Ps 142:7"]}],"psa.119.8":[{"a":"I will","r":["Ps 119:16,106,115","Josh 24:15"]},{"a":"O forsake","r":["Ps 119:116-117,176","Ps 38:21-22","Ps 51:11","Phil 4:13"]}],"psa.119.80":[{"a":"sound","r":["Ps 25:21","Ps 32:2","Deut 26:16","2 Chr 12:14","2 Chr 15:17","2 Chr 25:2","2 Chr 31:20-21","Prov 4:23","Ezek 11:9","John 1:47","2 Cor 1:12"]},{"a":"that I be","r":["Ps 119:6","Ps 25:2-3","1 John 2:28"]}],"psa.119.81":[{"a":"fainteth","r":["Ps 119:20,40","Ps 42:1-2","Ps 73:26","Ps 84:2","Song 5:8","Rev 3:15-16"]},{"a":"but I","r":["Ps 119:42,74,77,114"]}],"psa.119.82":[{"a":"eyes","r":["Ps 119:123","Ps 69:3","Deut 28:32","Prov 13:12","Isa 38:11"]},{"a":"When wilt","r":["Ps 86:17","Ps 90:13-15"]}],"psa.119.83":[{"a":"like a bottle in the smoke","r":["Ps 22:15","Ps 102:3-4","Job 30:30"]},{"a":"yet do I","r":["Ps 119:16,61,176"]}],"psa.119.84":[{"a":"How","r":["Ps 39:4-5","Ps 89:47-48","Ps 90:12","Job 7:6-8"]},{"a":"when","r":["Ps 7:6","Rev 6:10-11"]}],"psa.119.85":[{"a":"The proud","r":["Ps 119:78","Ps 7:15","Ps 35:7","Ps 36:11","Prov 16:27","Jer 18:20"]},{"a":"which","r":["Ps 58:1-2"]}],"psa.119.86":[{"a":"All thy","r":["Ps 119:128,138,142,151","Ps 19:9","Rom 7:12"]},{"a":"they","r":["Ps 119:78","Ps 7:1-5","Ps 35:7,19","Ps 38:19","Ps 59:3-4","Jer 18:20"]},{"a":"help","r":["Ps 70:5","Ps 142:4-6","Ps 143:9"]}],"psa.119.87":[{"a":"almost","r":["1 Sam 20:3","1 Sam 23:26-27","2 Sam 17:16","Matt 10:28"]},{"a":"but I forsook","r":["Ps 119:51,61","1 Sam 24:6-7","1 Sam 26:9,24"]}],"psa.119.88":[{"a":"Quicken","r":["Ps 119:25,40,159"]},{"a":"so shall I","r":["Ps 119:2,146","Ps 25:10","Ps 78:5","Ps 132:12"]}],"psa.119.89":[{"a":"For ever","r":["Ps 119:152,160","Ps 89:2","Matt 5:18","Matt 24:34-35","1 Pet 1:25","2 Pet 3:13"]}],"psa.119.9":[{"a":"shall","r":["Ps 25:7","Ps 34:11","Job 1:5","Job 13:26","Prov 1:4,10","Prov 4:1,10-17","Prov 5:7-23","Prov 6:20-35","Prov 7:7","Eccl 11:9-10","Eccl 12:1","Luke 15:13","2 Tim 2:22","Titus 2:4-6"]},{"a":"by taking","r":["Ps 119:11,97-105","Ps 1:1-3","Ps 19:7-11","Ps 78:4-8","Deut 6:6-9","Deut 17:18","Josh 1:7","John 15:3","2 Tim 3:15-17","Jas 1:21-25"]}],"psa.119.90":[{"a":"faithfulness","r":["Deut 7:9","Mic 7:20"]},{"a":"unto all generations","r":["Ps 89:1-2","Ps 100:5","Ps 89:11","Ps 93:1","Ps 104:5","Job 38:4-7","2 Pet 3:5-7"]}],"psa.119.91":[{"a":"They continue this","r":["Ps 148:5-6","Gen 8:22","Isa 48:13","Jer 33:25"]},{"a":"all are","r":["Deut 4:19","Josh 10:12-13","Judg 5:20","Matt 5:45","Matt 8:9"]}],"psa.119.92":[{"a":"thy law","r":["Ps 119:24,77,143","Rom 15:4"]},{"a":"I should","r":["Ps 27:13","Ps 94:18-19","Prov 6:22-23"]}],"psa.119.93":[{"a":"will never","r":["Ps 119:16,50","John 6:63","1 Pet 1:23"]}],"psa.119.94":[{"a":"I am thine","r":["Ps 86:2","Josh 10:4-6","Isa 41:8-10","Isa 44:2,5","Isa 64:8-10","Zeph 3:17","Acts 27:23-24"]},{"a":"for I have","r":["Ps 119:27,40,173"]}],"psa.119.95":[{"a":"wicked","r":["Ps 119:61,69,85-87","Ps 10:8-10","Ps 27:2","Ps 37:32","Ps 38:12","1 Sam 23:20-23","2 Sam 17:1-4","Matt 26:3-5","Acts 12:11","Acts 23:21","Acts 25:3"]},{"a":"but I","r":["Ps 119:24,31,111,125,129,167"]}],"psa.119.96":[{"a":"I have seen","r":["Ps 39:5-6","1 Sam 9:2","1 Sam 17:8,49-51","1 Sam 31:4-5","2 Sam 14:25","2 Sam 16:23","2 Sam 17:23","2 Sam 18:14,17","Eccl 1:2-3","Eccl 2:11","Eccl 7:20","Eccl 12:8","Matt 5:18","Matt 24:35"]},{"a":"but thy","r":["Ps 19:7-8","Matt 5:28","Matt 22:37-40","Mark 12:29-34","Rom 7:7-12,14","Heb 4:12-13"]}],"psa.119.97":[{"a":"O how","r":["Ps 119:48,113,127,159,165,167","Ps 1:2","Deut 6:6-9","Deut 17:19","Josh 1:8","Prov 2:10","Prov 18:1"]}],"psa.119.98":[{"a":"through","r":["Ps 119:104","Deut 4:6,8","1 Sam 18:5,14,30","Prov 2:6","Col 3:16"]},{"a":"they are ever","r":["Ps 119:11,30,105","Jas 1:25"]}],"psa.119.99":[{"a":"than all","r":["Deut 4:6-8","2 Sam 15:24-26","1 Chr 15:11-13","2 Chr 29:15-36","2 Chr 30:22","Jer 2:8","Jer 8:8-9","Matt 11:25","Matt 13:11","Matt 15:6-9,14","Matt 23:24-36","Heb 5:12"]},{"a":"for thy","r":["Ps 119:24","2 Tim 3:15-17"]}],"psa.23.1":[{"a":"my shepherd","r":["Ps 79:13","Ps 80:1","Ps 95:6-7","Isa 40:11","Jer 23:3-4","Ezek 34:11-12,23-24","Mic 5:2,4","John 10:11,14,27-30","Heb 13:20","1 Pet 2:25","1 Pet 5:4","Rev 7:17"]},{"a":"I shall not want","r":["Ps 34:9-10","Ps 84:11","Matt 6:33","Luke 12:30-32","Rom 8:32","Phil 4:19","Heb 13:5-6"]}],"psa.23.2":[{"a":"green pastures","r":["Isa 30:23","Ezek 34:13-14"]},{"a":"leadeth me","r":["Ps 46:4","Isa 49:9-10","Rev 7:17","Rev 21:6","Rev 22:1,17"]},{"a":"still waters","r":["Job 34:29","Isa 8:6"]}],"psa.23.3":[{"a":"restoreth my soul","r":["Ps 19:7","Ps 51:10,12","Ps 85:4-7","Ps 119:176","Job 33:30","Jer 32:37-42","Hos 14:4-9","Mic 7:8-9,18-19","Luke 22:31-32","Rev 3:19"]},{"a":"leadeth","r":["Ps 5:8","Ps 143:8-10","Prov 8:20","Isa 42:16","Jer 31:8"]},{"a":"for his name's sake.","r":["Ps 34:3","Ps 79:9","Ezek 20:14","Eph 1:6"]}],"psa.23.4":[{"a":"through","r":["Ps 44:19","Job 3:5","Job 10:21-22","Job 24:17","Jer 2:6","Luke 1:79"]},{"a":"I will","r":["Ps 3:6","Ps 27:1-4","Ps 46:1-3","Ps 118:6","Ps 138:7","Isa 41:10","1 Cor 15:55-57"]},{"a":"for thou","r":["Ps 14:5","Ps 46:11","Isa 8:9-10","Isa 43:1-2","Zech 8:23","Matt 1:23","Matt 28:20","Acts 18:9-10","2 Tim 4:22"]},{"a":"thy rod","r":["Ps 110:2","Mic 7:14","Zech 11:10,14"]}],"psa.23.5":[{"a":"preparest","r":["Ps 22:26,29","Ps 31:19-20","Ps 104:15","Job 36:16","Isa 25:6","John 6:53-56","John 10:9-10","John 16:22"]},{"a":"thou anointest","r":["Ps 45:7","Ps 92:10","Amos 6:6","Matt 6:17","2 Cor 1:21","1 John 2:20,27"]},{"a":"my cup","r":["Ps 16:5","Ps 116:13","1 Cor 10:16","Eph 3:20"]}],"psa.23.6":[{"a":"goodness","r":["Ps 30:11-12","Ps 36:7-10","Ps 103:17","2 Cor 1:10","2 Tim 4:18"]},{"a":"and I","r":["Ps 16:11","Ps 17:15","Ps 73:24-26","2 Cor 5:1","Phil 1:23"]},{"a":"for ever","r":["Ps 21:4"]}],"psa.51.1":[{"a":"when","r":["2 Sam 12:1-13"]},{"a":"after","r":["2 Sam 11:2-27"]},{"a":"O God","r":["Ps 25:6-7","Ps 109:21","Ps 119:124","Exod 34:6-7","Num 14:18-19","Dan 9:9,18","Mic 7:18","Mic 7:19","Rom 5:20-21","Eph 1:6-8","Eph 2:4-7"]},{"a":"multitude","r":["Ps 5:7","Ps 69:13,16","Ps 106:7,45","Isa 63:7,15","Lam 3:32"]},{"a":"tender","r":["Ps 40:11","Ps 77:9","Ps 145:9"]},{"a":"blot","r":["Ps 51:9","Neh 4:5","Isa 43:25","Isa 44:22","Jer 18:23","Acts 3:19","Col 2:14"]}],"psa.51.10":[{"a":"Create","r":["2 Cor 5:17","Eph 2:10"]},{"a":"clean","r":["Ps 73:1","Prov 20:9","Jer 13:27","Jer 32:39","Ezek 11:19","Ezek 18:31","Ezek 36:25-27,37","Matt 5:8","Acts 15:9","1 Pet 1:22"]},{"a":"renew","r":["Rom 12:2","Eph 4:22-24","Col 3:10","Titus 3:5"]},{"a":"right","r":["Ps 78:8,37","Josh 14:14","1 Kgs 15:3-5","Acts 11:23","1 Cor 15:58","Jas 1:8"]}],"psa.51.11":[{"a":"Cast","r":["Ps 43:2","Ps 71:9,18","Gen 4:14","2 Kgs 13:23","2 Kgs 17:18-23","2 Kgs 23:27","2 Thess 1:9"]},{"a":"take","r":["Gen 6:3","Judg 13:25","Judg 15:14","Judg 16:20","1 Sam 10:10","1 Sam 16:14","2 Sam 7:15","Isa 63:10-11"]},{"a":"holy","r":["Luke 11:13","John 14:26","Rom 1:4","Rom 8:9","Eph 4:30"]}],"psa.51.12":[{"a":"Restore","r":["Ps 85:6-8","Job 29:2-3","Isa 57:17-18","Jer 31:9-14"]},{"a":"joy","r":["Ps 13:5","Ps 21:1","Ps 35:9","Isa 49:13","Isa 61:10","Luke 1:47","Rom 5:2-11"]},{"a":"uphold","r":["Ps 17:5","Ps 19:13","Ps 119:116-117,133","Isa 41:10","Jer 10:23","Rom 14:4","1 Pet 1:5","Jude 1:24"]},{"a":"free","r":["Rom 8:15","2 Cor 3:17","Gal 4:6-7"]}],"psa.51.13":[{"a":"Then","r":["Ps 32:5,8-10","Zech 3:1-8","Luke 22:32","John 21:15-17","Acts 2:38-41","Acts 9:19-22","2 Cor 5:8-20"]},{"a":"ways","r":["Ps 25:4,8","Isa 2:3","Acts 13:10"]},{"a":"converted","r":["Ps 19:7","Isa 6:10","Jer 31:18","Matt 18:3","Acts 3:19","Acts 15:3","Acts 26:18-20","Jas 5:19-20"]}],"psa.51.14":[{"a":"Deliver","r":["Ps 26:9","Ps 55:23","Gen 9:6","Gen 42:22","2 Sam 3:28","2 Sam 11:15-17","2 Sam 12:9","2 Sam 21:1"]},{"a":"bloodguiltiness","r":["Ezek 33:8","Hos 4:2","Acts 18:6","Acts 20:26"]},{"a":"thou God","r":["Ps 38:22","Ps 68:20","Ps 88:1","Isa 12:2","Isa 45:17","Hab 3:18"]},{"a":"tongue","r":["Ps 35:28","Ps 71:15-24","Ps 86:12-13"]},{"a":"righteousness","r":["Ezra 9:13","Neh 9:33","Dan 9:7,16","Rom 10:3"]}],"psa.51.15":[{"a":"O Lord","r":["Gen 44:16","1 Sam 2:9","Ezek 16:63","Matt 22:12","Rom 3:19"]},{"a":"open","r":["Exod 4:11","Ezek 3:27","Ezek 29:21","Mark 7:34"]},{"a":"mouth","r":["Ps 63:3-5","Ps 119:13","Heb 13:15"]}],"psa.51.16":[{"a":"desirest","r":["Ps 51:6","Exod 21:14","Num 15:27,30-31","Num 35:31","Deut 22:22","Hos 6:6"]},{"a":"delightest","r":["Ps 40:6","Ps 50:8","Prov 15:8","Prov 21:27","Isa 1:11-15","Jer 7:22-23,27","Amos 5:21-23","Heb 10:5-6"]}],"psa.51.17":[{"a":"sacrifices","r":["Ps 107:22","Mark 12:33","Rom 12:1","Phil 4:18","Heb 13:16","1 Pet 2:5"]},{"a":"a broken spirit","r":["Ps 34:18","Ps 147:3","2 Kgs 22:19","Isa 57:15","Isa 61:1-3","Isa 66:2","Ezek 9:3-4,6","Matt 5:3","Luke 18:11-14"]},{"a":"thou","r":["Ps 22:24","Ps 102:17","2 Chr 33:12-13","Amos 5:21","Luke 7:39-50","Luke 15:2-7,10,21-32"]}],"psa.51.18":[{"a":"Do","r":["Ps 25:22","Ps 102:16","Ps 122:6-9","Ps 137:5-6","Isa 62:1,6-7","Jer 51:50","2 Cor 11:28-29"]},{"a":"thy","r":["Luke 12:32","Eph 1:5,9","Phil 2:13","2 Thess 1:11"]},{"a":"build","r":["Neh 2:17","Isa 58:12","Dan 9:25","Mic 7:11","Zech 2:5"]}],"psa.51.19":[{"a":"pleased","r":["Ps 66:13-15","Ps 118:27","Eph 5:2"]},{"a":"sacrifices","r":["Ps 4:5","Mal 3:3","Rom 12:1"]}],"psa.51.2":[{"a":"Wash","r":["Ps 51:7","Ezek 36:25","Zech 13:1","1 Cor 6:11","Heb 9:13-14","Heb 10:21-22","1 John 1:7-9","Rev 1:5","Rev 7:14"]},{"a":"cleanse","r":["Ps 51:7","Ps 19:12"]}],"psa.51.3":[{"a":"For I","r":["Ps 32:5","Ps 38:18","Lev 26:40-41","Neh 9:2","Job 33:27","Prov 28:13","Luke 15:18-21"]},{"a":"my sin","r":["Ps 40:12","Isa 59:12","Jer 3:25"]}],"psa.51.4":[{"a":"Against","r":["Gen 9:6","Gen 20:6","Gen 39:9","Lev 5:19","Lev 6:2-7","2 Sam 12:9-10,13-14","Jas 2:9,11"]},{"a":"evil","r":["Gen 38:7","2 Kgs 17:17","2 Kgs 21:6","Luke 15:21"]},{"a":"that thou","r":["Ps 50:4,6","Luke 7:29","Rom 3:4"]},{"a":"when","r":["Acts 17:31","Rom 2:5","Rev 15:3-4","Rev 16:5","Rev 19:11"]}],"psa.51.5":[{"a":"shapen","r":["Ps 58:3","Gen 5:3","Gen 8:21","Job 14:4","Job 15:14-16","John 3:6","Rom 5:12","Eph 2:3"]}],"psa.51.6":[{"a":"Behold","r":["Ps 26:2","Ps 125:4","Gen 20:5-6","2 Kgs 20:3","1 Chr 29:17","2 Chr 31:20-21","Prov 2:21","Jer 5:3","John 4:23-24","2 Cor 1:12","Jas 4:8"]},{"a":"inward","r":["Ps 5:9","1 Sam 16:7","Job 38:36","Luke 11:39","Rom 7:22"]},{"a":"in the hidden","r":["Job 32:8","Jer 31:33","Jer 32:40","1 Pet 3:4"]}],"psa.51.7":[{"a":"Purge","r":["Lev 14:4-7,49-52","Num 19:18-20","Heb 9:19"]},{"a":"and","r":["Heb 9:13-14","1 John 1:7","Rev 1:5"]},{"a":"whiter","r":["Isa 1:18","Eph 5:26-27","Rev 7:13-14"]}],"psa.51.8":[{"a":"Make","r":["Ps 13:5","Ps 30:11","Ps 119:81-82","Ps 126:5-6","Matt 5:4"]},{"a":"bones","r":["Ps 6:2-3","Ps 38:3","Job 5:17-18","Isa 57:15-18","Hos 6:1-2","Luke 4:18","Acts 2:37-41","Acts 16:29-34"]}],"psa.51.9":[{"a":"Hide","r":["Isa 38:17","Jer 16:17","Mic 7:18-19"]},{"a":"blot","r":["Ps 51:1","Col 2:14"]}],"rev.21.1":[{"a":"a new","r":["Rev 21:5","Isa 65:17-19","Isa 66:22","2 Pet 3:13"]},{"a":"for","r":["Rev 20:11"]},{"a":"and there","r":["Rev 13:1","Isa 27:1","Isa 57:20","Dan 7:3"]}],"rev.21.10":[{"a":"he carried","r":["Rev 1:10","Rev 4:2","Rev 17:3","1 Kgs 18:12","2 Kgs 2:16","Ezek 3:14","Ezek 8:3","Ezek 11:1,24","Ezek 40:1-3","Acts 8:39","2 Cor 12:2-4"]},{"a":"that","r":["Rev 21:2","Ezek 40:1-49","Ezek 48:15-22"]}],"rev.21.11":[{"a":"the glory","r":["Rev 21:22-23","Rev 22:5","Isa 4:5","Isa 60:1-2,19-20","Ezek 48:35"]},{"a":"her","r":["Rev 21:19","Ezek 1:26","Ezek 28:13-14,16"]},{"a":"clear","r":["Rev 21:18","Rev 4:6","Rev 22:1","Job 28:17","Ezek 1:22"]}],"rev.21.12":[{"a":"a wall","r":["Rev 21:17-20","Ezra 9:9","Neh 12:27","Ps 51:18","Ps 122:7"]},{"a":"twelve gates","r":["Rev 21:21,25","Isa 54:12","Isa 60:18","Ezek 48:31-34"]},{"a":"twelve angels","r":["Matt 18:10","Luke 15:10","Luke 16:22","Heb 1:14"]},{"a":"and names","r":["Rev 7:4-8","Num 2:2-32","Acts 26:7"]}],"rev.21.13":[{"a":"On the east three gates; on the north three gates; on the south three gates; and on the west three gates.","r":["Ezek 48:31-34"]}],"rev.21.14":[{"a":"foundations","r":["Rev 21:19-21","Isa 54:11","Heb 11:10"]},{"a":"and in","r":["Rev 18:20","Matt 10:2-4","Matt 16:18","1 Cor 3:10-11","Gal 2:9","Eph 2:20","Eph 3:5","Eph 4:11","Jude 1:17"]}],"rev.21.15":[{"a":"a golden","r":["Rev 11:1-2","Exod 40:3-5","Ezek 41:1-5","Zech 2:1"]}],"rev.21.16":[{"a":"four square","r":["Ezek 48:17-18,20,35"]},{"a":"twelve","r":["Ezek 48:8-19"]}],"rev.21.17":[{"a":"an","r":["Rev 7:4","Rev 14:3"]}],"rev.21.18":[{"a":"was of","r":["Rev 21:11,19"]},{"a":"like","r":["Rev 21:11,21"]}],"rev.21.19":[{"a":"the foundations","r":["Job 28:16-19","Prov 3:15","Isa 54:11-12"]},{"a":"sapphire","r":["Exod 28:17-21","Exod 29:10-14"]}],"rev.21.2":[{"a":"I","r":["Rev 1:1,4,9"]},{"a":"the holy","r":["Rev 3:12","Ps 48:1-3","Ps 87:3","Isa 1:21","Isa 52:1","Jer 31:23","Heb 11:10","Heb 12:22","Heb 13:14"]},{"a":"coming","r":["Rev 21:10","Gal 4:25-26"]},{"a":"as","r":["Rev 19:7-8","Ps 45:9-14","Isa 54:5","Isa 61:10","Isa 62:4","John 3:29","2 Cor 11:2","Eph 5:25-27,30-32"]}],"rev.21.20":[{"a":"The fifth, sardonyx; the sixth, sardius; the seventh, chrysolite; the eighth, beryl; the ninth, a topaz; the tenth, a chrysoprasus; the eleventh, a jacinth; the twelfth, an amethyst.","r":["Rev 21:20"]}],"rev.21.21":[{"a":"the twelve","r":["Rev 21:12","Rev 17:4","Matt 13:45-46"]},{"a":"pure","r":["Rev 21:18","Rev 17:4","Rev 18:16","Rev 22:2","1 Kgs 6:20","Isa 60:17-18"]},{"a":"as it","r":["Rev 21:11,18"]}],"rev.21.22":[{"a":"I saw","r":["Rev 21:4-5","1 Kgs 8:27","2 Chr 2:6","2 Chr 6:18","Isa 66:1","John 4:23"]},{"a":"the Lord","r":["Rev 1:8","Rev 4:8","Rev 11:17","Rev 15:3","Rev 16:7,14","Rev 19:15"]},{"a":"the Lamb","r":["John 2:19-21","John 10:30","Col 1:19","Col 2:9","Heb 9:1-12"]}],"rev.21.23":[{"a":"the city","r":["Rev 21:11","Rev 22:5","Isa 24:23","Isa 60:19-20"]},{"a":"for","r":["Rev 21:11","Rev 18:1","Isa 2:10,19,21","Hab 3:3","Matt 16:27","Mark 8:38","John 17:24","Acts 22:11"]},{"a":"the Lamb","r":["Luke 2:32","John 1:4,9,14,18","John 5:23"]}],"rev.21.24":[{"a":"the nations","r":["Rev 22:2","Deut 32:43","Ps 22:27","Isa 2:2","Isa 52:15","Isa 55:5,10","Isa 66:12,18","Jer 4:2","Zech 2:11","Zech 8:22-23","Rom 15:10-12,16,26"]},{"a":"walk","r":["Isa 2:5"]},{"a":"the kings","r":["Ps 72:10-11","Isa 60:3-10,13","Isa 66:11-12"]}],"rev.21.25":[{"a":"the gates","r":["Isa 60:11"]},{"a":"for","r":["Rev 22:5","Isa 60:20","Zech 14:7"]}],"rev.21.26":[{"a":"the glory","r":["Rev 21:24"]}],"rev.21.27":[{"a":"there","r":["Lev 13:46","Num 5:3","Num 12:15","Ps 101:8","Isa 35:8","Isa 52:1","Isa 60:21","Joel 3:17","Matt 13:41","1 Cor 6:9-10","Gal 5:19-21","Eph 5:5","Heb 12:14"]},{"a":"worketh","r":["Rev 17:4-5"]},{"a":"or maketh","r":["Rev 21:8","Rev 22:14-15"]},{"a":"they","r":["Rev 3:5","Rev 13:8","Rev 20:12,15","Phil 4:3"]}],"rev.21.3":[{"a":"a great","r":["Rev 10:4,8","Rev 12:10"]},{"a":"Behold","r":["Rev 7:15","Lev 26:11-12","1 Kgs 8:27","2 Chr 6:18","Isa 12:6","Ezek 37:27","Ezek 43:7","John 1:14","John 14:23","2 Cor 6:16"]},{"a":"they shall","r":["Rev 21:7","Gen 17:7-8","Jer 31:33","Jer 32:38","Zech 13:9","2 Cor 6:18","Heb 8:10","Heb 11:16"]},{"a":"God himself","r":["Zech 8:8"]}],"rev.21.4":[{"a":"God shall","r":["Rev 7:17","Isa 25:8"]},{"a":"no","r":["Rev 20:14","Rev 22:3","Isa 25:8","Hos 13:14","1 Cor 15:26,54-58","Heb 2:14-15"]},{"a":"neither sorrow","r":["Isa 30:19","Isa 35:10","Isa 60:20","Isa 61:3","Isa 65:18-19","Jer 31:13"]},{"a":"the former","r":["Rev 21:1","Ps 144:4","Matt 24:35","1 Cor 7:31","2 Cor 6:17","2 Pet 3:10","1 John 2:17"]}],"rev.21.5":[{"a":"that sat","r":["Rev 4:2,9","Rev 5:1","Rev 20:11"]},{"a":"Behold","r":["Isa 42:9","Isa 43:19","2 Cor 5:17"]},{"a":"Write","r":["Rev 1:11,19"]},{"a":"these","r":["Rev 19:9"]}],"rev.21.6":[{"a":"It is","r":["Rev 16:17"]},{"a":"I am","r":["Rev 1:8,11,17","Rev 22:13"]},{"a":"I will","r":["Rev 7:17","Rev 22:17","Isa 12:3","Isa 55:1-3","John 4:10,14","John 7:37-38"]},{"a":"the fountain","r":["Ps 36:9","Jer 2:13","Joel 3:18"]},{"a":"freely","r":["Hos 14:4","Rom 3:24","Rom 8:32","1 Cor 2:12","1 Cor 3:5,12,21","1 John 5:4-5"]}],"rev.21.7":[{"a":"overcometh","r":["Rev 2:11,17,25"]},{"a":"inherit","r":["1 Sam 2:8","Prov 3:35","Isa 65:9","Matt 19:29","Matt 25:34","Mark 10:17","1 Cor 3:21-23","1 Pet 1:3-4","1 Pet 3:9"]},{"a":"and I","r":["Rev 21:3","Zech 8:8","Rom 8:15-17","Heb 8:10","1 John 3:1-3"]}],"rev.21.8":[{"a":"the fearful","r":["Deut 20:8","Judg 7:3","Isa 51:12","Isa 57:11","Matt 8:26","Matt 10:28","Luke 12:4-9","John 12:42-43","1 Pet 3:14-15","1 John 5:4-5,10"]},{"a":"and the","r":["Rev 22:15","Mal 3:5","1 Cor 6:9-10","Gal 5:19-21","Eph 5:5-6","1 Tim 1:9-10","Heb 12:24","Heb 13:4","1 John 3:15"]},{"a":"and idolaters","r":["1 Cor 10:20-21"]},{"a":"and all","r":["Rev 2:2","Prov 19:5,9","Isa 9:15","John 8:44","2 Thess 2:9","1 Tim 4:2","1 John 2:22"]},{"a":"the lake","r":["Rev 19:20","Rev 20:14-15"]},{"a":"which is","r":["Rev 20:14"]}],"rev.21.9":[{"a":"which","r":["Rev 15:1-7","Rev 16:1-17"]},{"a":"the Lamb's","r":["Rev 21:2","Rev 19:7"]}],"rev.22.1":[{"a":"A pure","r":["Ps 36:8","Ps 46:4","Isa 41:18","Isa 48:18","Isa 66:12","Ezek 47:1-9","Zech 14:8","John 7:38-39"]},{"a":"water","r":["Rev 7:17","Rev 21:6","Ps 36:9","Jer 2:13","Jer 17:13","John 4:10-11,14"]},{"a":"clear","r":["Rev 21:11"]},{"a":"proceeding","r":["Rev 3:21","Rev 4:5","Rev 5:6,13","Rev 7:10-11,17","John 14:16-18","John 15:26","John 16:7-15","Acts 1:4-5","Acts 2:33"]}],"rev.22.10":[{"a":"he saith","r":["Rev 22:12-13,16,20"]},{"a":"Seal","r":["Rev 5:1","Rev 10:4","Isa 8:16","Dan 8:26","Dan 12:4,9","Matt 10:27"]},{"a":"for","r":["Rev 1:3","Isa 13:6","Ezek 12:23","Rom 13:12","2 Thess 2:3","1 Pet 4:7"]}],"rev.22.11":[{"a":"that is unjust","r":["Rev 16:8-11,21","Ps 81:12","Prov 1:24-33","Prov 14:32","Eccl 11:3","Ezek 3:27","Dan 12:10","Matt 15:14","Matt 21:19","Matt 25:10","John 8:21","2 Tim 3:13"]},{"a":"and he that","r":["Rev 22:3","Rev 7:13-15","Job 17:9","Prov 4:18","Matt 5:6","Eph 5:27","Col 1:22","Jude 1:24"]}],"rev.22.12":[{"a":"I come","r":["Rev 22:7","Zeph 1:14"]},{"a":"and my","r":["Rev 11:18","Isa 3:10-11","Isa 40:10","Isa 62:11","1 Cor 3:8,14","1 Cor 9:17-18"]},{"a":"to give","r":["Rev 20:12","Matt 16:27","Rom 2:6-11","Rom 14:12"]}],"rev.22.13":[{"a":"I am Alpha and Omega, the beginning and the end, the first and the last.","r":["Rev 1:8,11","Rev 21:6","Isa 41:4","Isa 44:6","Isa 48:12"]}],"rev.22.14":[{"a":"Blessed","r":["Rev 22:7","Ps 106:3-5","Ps 112:1","Ps 119:1-6","Isa 56:1-2","Dan 12:12","Matt 7:21-27","Luke 12:37-38","John 14:15,21-23","John 15:10-14","1 Cor 7:19","Gal 5:6","1 John 3:3,23-24","1 John 5:3"]},{"a":"may have","r":["John 4:12","1 Cor 8:9","1 Cor 9:5"]},{"a":"to the","r":["Rev 22:2","Rev 2:7"]},{"a":"and may","r":["Rev 21:27","John 10:7,9","John 14:6"]}],"rev.22.15":[{"a":"without","r":["Rev 9:20-21","Rev 21:8,27","1 Cor 6:9-10","Gal 5:19-21","Eph 5:3-6","Col 3:6"]},{"a":"dogs","r":["Phil 3:2"]},{"a":"sorcerers","r":["Rev 9:21","Rev 18:23","Isa 47:9,12","Isa 57:3","Mal 3:5","Acts 8:11","Acts 13:6-11"]},{"a":"whoremongers","r":["Rev 17:1-6"]},{"a":"whosoever","r":["Rev 21:8,27","1 Kgs 22:8,21-23","Isa 9:15-16","Jer 5:31","John 3:18-21","John 8:46","2 Thess 2:10-12"]}],"rev.22.16":[{"a":"I Jesus","r":["Rev 22:6","Rev 1:1"]},{"a":"to testify","r":["Rev 22:20"]},{"a":"in the churches","r":["Rev 22:1,11","Rev 2:7,11,17,29","Rev 3:6,13,22"]},{"a":"I am","r":["Rev 5:5","Isa 11:1","Zech 6:12","Matt 22:42,45","Rom 1:3-4","Rom 9:5"]},{"a":"the bright","r":["Rev 2:28","Num 24:17","Matt 2:2,7-10","Luke 1:78","2 Pet 1:19"]}],"rev.22.17":[{"a":"the Spirit","r":["Rev 22:16","Isa 55:1-3","John 16:7-15"]},{"a":"the bride","r":["Rev 21:2,9"]},{"a":"Come","r":["Isa 2:5"]},{"a":"let him that heareth","r":["Ps 34:8","Isa 2:3,5","Isa 48:16-18","Jer 50:5","Mic 4:2","Zech 8:21-23","John 1:39-46","John 4:29","1 Thess 1:5-8"]},{"a":"let him that is athirst","r":["Rev 21:6","Isa 55:1","John 7:37"]},{"a":"let him take","r":["Isa 12:3","John 4:10,14"]},{"a":"freely","r":["Rom 3:24","1 Cor 2:12"]}],"rev.22.18":[{"a":"testify","r":["Rev 22:16","Rev 3:14","Eph 4:17","1 Thess 4:6"]},{"a":"heareth","r":["Rev 1:3"]},{"a":"If","r":["Deut 4:2","Deut 12:32","Prov 30:6","Matt 15:6-9,13"]},{"a":"God","r":["Rev 14:10-11","Rev 15:1","Rev 16:1","Rev 19:20","Rev 20:10,15","Lev 26:18,24-25,28,37"]}],"rev.22.19":[{"a":"take","r":["Rev 2:18","Luke 11:52"]},{"a":"God","r":["Rev 3:5","Rev 13:8","Exod 32:33","Ps 69:28"]},{"a":"out of the book of life","r":["Rev 22:2","Rev 2:7","Rev 20:15"]},{"a":"and out","r":["Rev 21:2,22-27"]},{"a":"and from","r":["Rev 22:12","Rev 1:3","Rev 2:7,11,17,26","Rev 3:4-5,12,21","Rev 7:9-17","Rev 14:13"]}],"rev.22.2":[{"a":"the midst","r":["Rev 22:1","Rev 21:21","Ezek 47:1,12"]},{"a":"the tree of life","r":["Rev 22:14","Rev 2:7","Gen 2:9","Gen 3:22-24","Prov 3:18"]},{"a":"healing","r":["Rev 21:24","Ps 147:3","Isa 6:10","Isa 57:18-19","Jer 17:14","Ezek 47:8-11","Hos 14:4","Mal 4:2","Luke 4:18","1 Pet 2:24"]}],"rev.22.20":[{"a":"which","r":["Rev 22:18"]},{"a":"Surely","r":["Rev 22:7,10,12"]},{"a":"Amen","r":["Rev 1:18","Song 8:14","Isa 25:9","John 21:25","2 Tim 4:8","Heb 9:28","2 Pet 3:12-14"]}],"rev.22.21":[{"a":"The grace of our Lord Jesus Christ be with you all. Amen.","r":["Rev 1:4","Rom 1:7","Rom 16:20,24","2 Cor 13:14","Eph 6:23-24","2 Thess 3:18"]}],"rev.22.3":[{"a":"there","r":["Rev 21:4","Deut 27:26","Zech 14:11","Matt 25:41","Gen 3:10-13","Ezek 37:27"]},{"a":"but","r":["Rev 7:15-17","Rev 21:22-23","Ps 16:11","Ps 17:15","Isa 12:6","Ezek 48:35","Matt 25:21","John 14:3","John 17:24"]},{"a":"his","r":["Rev 7:15","John 12:26"]}],"rev.22.4":[{"a":"they","r":["Ezek 33:18-20,23","Job 33:26","Ps 4:6","Isa 33:17","Isa 35:2","Isa 40:5","Matt 5:8","John 12:26","John 17:24","1 Cor 13:12","Heb 12:14","1 John 3:2-3"]},{"a":"and his","r":["Rev 3:12","Rev 14:1"]}],"rev.22.5":[{"a":"no night","r":["Rev 18:23","Rev 21:22-25","Ps 36:9","Ps 84:11","Prov 4:18-19","Isa 60:19-20"]},{"a":"and they","r":["Rev 3:21","Rev 11:15","Dan 7:18,27","Matt 25:34,46","Rom 5:17","2 Tim 2:12","1 Pet 1:3-4"]}],"rev.22.6":[{"a":"These","r":["Rev 19:9","Rev 21:5"]},{"a":"the holy","r":["Rev 18:20","Luke 1:70","Luke 16:16","Acts 3:18","Rom 1:2","1 Pet 1:11-12","2 Pet 1:21","2 Pet 3:2"]},{"a":"sent","r":["Rev 1:1","Dan 3:28","Dan 6:22","Matt 13:41","Acts 12:11","2 Thess 1:7"]},{"a":"which","r":["Rev 22:7","Gen 41:32","1 Cor 7:29","2 Pet 3:8-9"]}],"rev.22.7":[{"a":"I come","r":["Rev 22:10,12,20","Rev 3:11"]},{"a":"blessed","r":["Rev 22:9","Rev 1:3"]}],"rev.22.8":[{"a":"I fell","r":["Rev 19:10,19"]}],"rev.22.9":[{"a":"See","r":["Rev 19:10","Deut 4:19","Col 2:18-19","1 John 5:20"]},{"a":"worship God","r":["Rev 4:10","Rev 9:20","Rev 14:7","Rev 15:4","Exod 34:14","2 Kgs 17:36","Ps 45:11","Matt 4:9","Luke 4:7","John 4:22-23"]}],"rom.3.1":[{"a":"advantage","r":["Rom 2:25-29","Gen 25:32","Eccl 6:8,11","Isa 1:11-15","Mal 3:14","1 Cor 15:32","Heb 13:9"]}],"rom.3.10":[{"a":"As it is","r":["Rom 3:4","Rom 11:8","Rom 15:3-4","Isa 8:20","1 Pet 1:16"]},{"a":"There","r":["Ps 14:1-3","Ps 53:1-3"]},{"a":"none","r":["Rom 3:23","Job 14:4","Job 15:14,16","Job 25:4","Jer 17:9","Matt 15:19","Mark 7:21-22","Mark 10:18","1 Cor 6:9-10","Gal 5:19-21","Eph 2:1-3","Eph 5:3-6","Col 3:5-9","1 Tim 1:9-10","2 Tim 3:2-5","Titus 3:3","1 John 1:8-10","Rev 21:8","Rev 22:15"]}],"rom.3.11":[{"a":"none that understandeth","r":["Rom 1:22,28","Ps 14:2-4","Ps 53:2,4","Ps 94:8","Prov 1:7,22,29-30","Isa 27:11","Jer 4:22","Hos 4:6","Matt 13:13-14,19","Titus 3:3","1 John 5:20"]},{"a":"seeketh","r":["Rom 8:7","Job 21:15-16","Isa 9:13","Isa 31:1","Isa 55:6","Isa 65:1","Hos 7:10"]}],"rom.3.12":[{"a":"They are","r":["Exod 32:8","Ps 14:3","Eccl 7:29","Isa 53:6","Isa 59:8","Jer 2:13","Eph 2:3","1 Pet 2:25"]},{"a":"become","r":["Gen 1:31","Gen 6:6-7","Matt 25:30","Phlm 1:11"]},{"a":"there is none","r":["Ps 53:1","Eccl 7:20","Isa 64:6","Eph 2:8-10","Phil 2:12-13","Titus 2:13-14","Jas 1:16-17"]}],"rom.3.13":[{"a":"throat","r":["Ps 5:9","Jer 5:16","Matt 23:27-28"]},{"a":"with their","r":["Rom 3:4","Ps 5:9","Ps 12:3-4","Ps 36:3","Ps 52:2","Ps 57:4","Isa 59:3","Jer 9:3-5","Ezek 13:7","Matt 12:34-35","Jas 3:5-8"]},{"a":"the poison","r":["Deut 32:33","Job 20:14-16","Ps 140:3"]}],"rom.3.14":[{"a":"Whose mouth is full of cursing and bitterness:","r":["Ps 10:7","Ps 59:12","Ps 109:17-18","Jas 3:10"]}],"rom.3.15":[{"a":"Their feet are swift to shed blood:","r":["Prov 1:16","Prov 6:18","Isa 59:7-8"]}],"rom.3.17":[{"a":"And the way of peace have they not known:","r":["Rom 5:1","Isa 57:21","Isa 59:8","Matt 7:14","Luke 1:79"]}],"rom.3.18":[{"a":"There is no fear of God before their eyes.","r":["Gen 20:11","Ps 36:1","Prov 8:13","Prov 16:6","Prov 23:17","Luke 23:40","Rev 19:5"]}],"rom.3.19":[{"a":"what things","r":["Rom 3:2","Rom 2:12-18","John 10:34-35","John 15:25","1 Cor 9:20-21","Gal 3:23","Gal 4:5,21","Gal 5:18"]},{"a":"that","r":["Rom 3:4","Rom 1:20","Rom 2:1","1 Sam 2:9","Job 5:16","Job 9:2-3","Ps 107:42","Ezek 16:63","Matt 22:12-13","John 8:9","1 Cor 1:29"]},{"a":"and all the","r":["Rom 3:9,23","Rom 2:1-2","Gal 3:10,22"]}],"rom.3.2":[{"a":"Much","r":["Rom 3:3","Rom 11:1-2,15-23,28-29"]},{"a":"because","r":["Rom 2:18","Rom 9:4","Deut 4:7-8","Neh 9:13-14","Ps 78:4-7","Ps 147:19-20","Isa 8:20","Ezek 20:11-12","Luke 16:29-31","John 5:39","2 Tim 3:15-17","2 Pet 1:19-21","Rev 19:10"]},{"a":"committed","r":["1 Cor 9:17","2 Cor 5:19","Gal 2:7","1 Tim 6:20"]},{"a":"the oracles","r":["Rom 1:2","Ps 119:140","Dan 10:21","Acts 7:38","2 Tim 3:15-16","Heb 5:12","1 Pet 4:11","2 Pet 1:20-21","Rev 22:6"]}],"rom.3.20":[{"a":"Therefore","r":["Rom 3:28","Rom 2:13","Rom 4:13","Rom 9:32","Acts 13:39","Gal 2:16,19","Gal 3:10-13","Gal 5:4","Eph 2:8-9","Titus 3:5-7","Jas 2:9-10"]},{"a":"no flesh","r":["Job 25:4","Ps 130:3","Ps 143:2","Jas 2:20-26"]},{"a":"in his sight","r":["Job 15:15","Job 25:5"]},{"a":"for by the","r":["Rom 7:7-9","Gal 2:19"]}],"rom.3.21":[{"a":"righteousness","r":["Rom 1:17","Rom 5:19,21","Rom 10:3-4","Gen 15:6","Isa 45:24-25","Isa 46:13","Isa 51:8","Isa 54:17","Isa 61:10","Jer 23:5-6","Jer 33:16","Dan 9:24","Acts 15:11","1 Cor 1:30","2 Cor 5:21","Gal 5:5","Phil 3:9","Heb 11:4-40","2 Pet 1:1"]},{"a":"being","r":["Deut 18:15-19","Luke 24:44","John 1:45","John 3:14-15","John 5:46-47","Acts 26:22","Heb 10:1-14"]},{"a":"and the","r":["Rom 1:2","Rom 16:26","Acts 3:21-25","Acts 10:43","Acts 28:23","Gal 3:8","1 Pet 1:10"]}],"rom.3.22":[{"a":"which is","r":["Rom 4:3-13,20-22","Rom 5:1-11","Rom 8:1","Phil 3:9"]},{"a":"unto all","r":["Rom 4:6,11,22","Gal 2:16","Gal 3:6","Jas 2:23"]},{"a":"and upon","r":["Isa 61:10","Matt 22:11-12","Luke 15:22","Gal 3:7-9"]},{"a":"for there","r":["Rom 2:1","Rom 10:12","Acts 15:9","1 Cor 4:7","Gal 3:28","Col 3:11"]}],"rom.3.23":[{"a":"all have","r":["Rom 3:9,19","Rom 1:28-32","Rom 2:1-16","Rom 11:32","Eccl 7:20","Gal 3:22","1 John 1:8-10"]},{"a":"come","r":["Heb 4:1"]},{"a":"of","r":["Rom 5:2","1 Thess 2:12","2 Thess 2:14","1 Pet 4:13","1 Pet 5:1,10"]}],"rom.3.24":[{"a":"justified","r":["Rom 4:16","Rom 5:16-19","1 Cor 6:11","Eph 2:7-10","Titus 3:5-7"]},{"a":"through","r":["Rom 5:9","Isa 53:11","Matt 20:28","Eph 1:6-7","Col 1:14","1 Tim 2:6","Titus 2:14","Heb 9:2-14","1 Pet 1:18-19","Rev 5:9","Rev 7:14"]}],"rom.3.25":[{"a":"set forth","r":["Acts 2:23","Acts 3:18","Acts 4:28","Acts 15:18","1 Pet 1:18-20","Rev 13:8"]},{"a":"to be","r":["Exod 25:17-22","Lev 16:15","Heb 9:5","1 John 2:2","1 John 4:10"]},{"a":"through","r":["Rom 5:1,9,11","Isa 53:11","John 6:47,53-58","Col 1:20-23","Heb 10:19-20"]},{"a":"to declare","r":["Rom 3:26","Ps 22:31","Ps 40:10","Ps 50:6","Ps 97:6","Ps 119:142","1 John 1:10"]},{"a":"remission","r":["Rom 3:23-24","Rom 4:1-8","Acts 13:38-39","Acts 17:30","1 Tim 1:15","Heb 9:15-22,25-26","Heb 10:4","Heb 11:7,14,17,39-40","Rev 5:9","Rev 13:8","Rev 20:15"]}],"rom.3.26":[{"a":"that he","r":["Deut 32:4","Ps 85:10-11","Isa 42:21","Isa 45:21","Zeph 3:5,15","Zech 9:9","Acts 13:38-39","Rev 15:3"]},{"a":"and","r":["Rom 3:30","Rom 4:5","Rom 8:33","Gal 3:8-14"]}],"rom.3.27":[{"a":"Where","r":["Rom 3:19","Rom 2:17,23","Rom 4:2","Ezek 16:62-63","Ezek 36:31-32","Zeph 3:11","Luke 18:9-14","1 Cor 1:29-31","1 Cor 4:7","Eph 2:8-10"]},{"a":"of works","r":["Rom 9:11,32","Rom 10:5","Rom 11:6","Gal 2:16"]},{"a":"but by","r":["Rom 7:21,23,25","Rom 8:2","Mark 16:16","John 3:36","Gal 3:22","1 John 5:11-12"]}],"rom.3.28":[{"a":"Therefore we conclude that a man is justified by faith without the deeds of the law.","r":["Rom 3:20-22,26","Rom 4:5","Rom 5:1","Rom 8:3","John 3:14-18","John 5:24","John 6:40","Acts 13:38-39","1 Cor 6:11","Gal 2:16","Gal 3:8,11-14,24","Phil 3:9","Titus 3:7"]}],"rom.3.29":[{"a":"Is he the God of the Jews only? is he not also of the Gentiles? Yes, of the Gentiles also:","r":["Rom 1:16","Rom 9:24-26","Rom 11:12-13","Rom 15:9-13,16","Gen 17:7-8,18","Ps 22:7","Ps 67:2","Ps 72:17","Isa 19:23-25","Isa 54:5","Jer 16:19","Jer 31:33","Hos 1:10","Zech 2:11","Zech 8:20-23","Mal 1:11","Matt 22:32","Matt 28:19","Mark 16:15-16","Luke 24:46-47","Acts 9:15","Acts 22:21","Acts 26:17","Gal 3:14,25-29","Eph 3:6","Col 3:11"]}],"rom.3.3":[{"a":"if some","r":["Rom 9:6","Rom 10:16","Rom 11:1-7","Heb 4:2"]},{"a":"shall","r":["Rom 11:29","Num 23:19","1 Sam 15:29","Isa 54:9-10","Isa 55:11","Isa 65:15-16","Jer 33:24-26","Matt 24:35","2 Tim 2:13","Heb 6:13-18"]},{"a":"faith","r":["Ps 84:7","John 1:16","2 Cor 3:18","2 Thess 1:3","Titus 1:1-2"]}],"rom.3.30":[{"a":"Seeing it is one God, which shall justify the circumcision by faith, and uncircumcision through faith.","r":["Rom 3:28","Rom 4:11-12","Rom 10:12-13","Gal 2:14-16","Gal 3:8,20,28","Gal 5:6","Gal 6:15","Phil 3:3","Col 2:10-11"]}],"rom.3.31":[{"a":"do we","r":["Rom 4:14","Ps 119:126","Jer 8:8-9","Matt 5:17","Matt 15:6","Gal 2:21","Gal 3:17-19"]},{"a":"yea","r":["Rom 7:7-14,22,25","Rom 8:4","Rom 10:4","Rom 13:8-10","Ps 40:8","Isa 42:21","Jer 31:33-34","Matt 3:15","Matt 5:20","1 Cor 9:21","Gal 2:19","Gal 5:18-23","Heb 10:15-16","Jas 2:8-12"]}],"rom.3.4":[{"a":"God forbid","r":["Rom 3:6,31","Rom 6:2,15","Rom 7:7,13","Rom 9:14","Rom 11:1,11","Luke 20:16","1 Cor 6:15","Gal 2:17","Gal 2:21","Gal 6:14"]},{"a":"let God","r":["Deut 32:4","Job 40:8","Ps 100:5","Ps 119:160","Ps 138:2","Mic 7:20","John 3:33","2 Cor 1:18","Titus 1:2","Heb 6:18","1 John 5:10,20","Rev 3:7"]},{"a":"but every","r":["Ps 62:9","Ps 116:11"]},{"a":"That thou","r":["Job 36:3","Ps 51:4","Matt 11:19"]}],"rom.3.5":[{"a":"But if","r":["Rom 3:7,25-26","Rom 8:20-21"]},{"a":"what shall","r":["Rom 4:1","Rom 6:1","Rom 7:7","Rom 9:13-14"]},{"a":"Is God","r":["Rom 2:5","Rom 3:19","Rom 9:18-20","Rom 12:19","Deut 32:39-43","Ps 58:10-11","Ps 94:1-2","Nah 1:2,6-8","2 Thess 1:6-9","Rev 15:3","Rev 16:5-7","Rev 18:20"]},{"a":"I speak","r":["Rom 6:19","1 Cor 9:8","Gal 3:15"]}],"rom.3.6":[{"a":"for then","r":["Gen 18:25","Job 8:3","Job 34:17-19","Ps 9:8","Ps 11:5-7","Ps 50:6","Ps 96:13","Ps 98:9","Acts 17:31"]}],"rom.3.7":[{"a":"if the truth","r":["Gen 37:8-9,20","Gen 44:1-14","Gen 50:18-20","Exod 3:19","Exod 14:5,30","1 Kgs 13:17-18,26-32","2 Kgs 8:10-15","Matt 26:34,69-75"]},{"a":"why yet","r":["Rom 9:19-20","Isa 10:6-7","Acts 2:23","Acts 13:27-29"]}],"rom.3.8":[{"a":"we be","r":["Matt 5:11","1 Pet 3:16-17"]},{"a":"Let us","r":["Rom 5:20","Rom 6:1,15","Rom 7:7","Jude 1:4"]}],"rom.3.9":[{"a":"what then","r":["Rom 3:5","Rom 6:15","Rom 11:7","1 Cor 10:19","1 Cor 14:15","Phil 1:18"]},{"a":"are we","r":["Rom 3:22-23","Isa 65:5","Luke 7:39","Luke 18:9-14","1 Cor 4:7"]},{"a":"proved","r":["Rom 1:28-32","Rom 2:1-16"]},{"a":"that they","r":["Gal 3:10,22"]}],"rom.5.1":[{"a":"being","r":["Rom 5:9,18","Rom 1:17","Rom 3:22,26-28,30","Rom 4:5,24-25","Rom 9:30","Rom 10:10","Hab 2:4","John 3:16-18","John 5:24","Acts 13:38-39","Gal 2:16","Gal 3:11-14,25","Gal 5:4-6","Phil 3:9","Jas 2:23-26"]},{"a":"we have","r":["Rom 5:10","Rom 1:7","Rom 10:15","Rom 14:17","Rom 15:13,33","Job 21:21","Ps 85:8-10","Ps 122:6","Isa 27:5","Isa 32:17","Isa 54:13","Isa 55:12","Isa 57:19-21","Zech 6:13","Luke 2:14","Luke 10:5-6","Luke 19:38,42","John 14:27","John 16:33","Acts 10:36","2 Cor 5:18-20","Eph 2:14-17","Col 1:20","Col 3:15","1 Thess 5:23","2 Thess 3:16","Heb 13:20","Jas 2:23"]},{"a":"through","r":["Rom 6:23","John 20:31","Eph 2:7"]}],"rom.5.10":[{"a":"when","r":["Rom 8:7","2 Cor 5:18-19,21","Col 1:20-21"]},{"a":"reconciled","r":["Rom 5:11","Rom 8:32","Lev 6:30","2 Chr 29:24","Ezek 45:20","Dan 9:24","Eph 2:16","Heb 2:17"]},{"a":"we shall","r":["John 5:26","John 6:40,57","John 10:28-29","John 11:25-26","John 14:19","2 Cor 4:10-11","Col 3:3-4","Heb 7:25","Rev 1:18"]}],"rom.5.11":[{"a":"but we","r":["Rom 2:17","Rom 3:29-30","1 Sam 2:1","Ps 32:11","Ps 33:1","Ps 43:4","Ps 104:34","Ps 149:2","Isa 61:10","Hab 3:17-18","Luke 1:46","Gal 4:9","Gal 5:22","Phil 3:1,3","Phil 4:4","1 Pet 1:8"]},{"a":"by whom","r":["John 1:12","John 6:50-58","1 Cor 10:16","Col 2:6"]},{"a":"atonement","r":["Rom 5:10","2 Cor 5:18-19"]}],"rom.5.12":[{"a":"as by","r":["Rom 5:19","Gen 3:6"]},{"a":"and death","r":["Rom 6:23","Gen 2:17","Gen 3:19,22-24","Ezek 18:4","1 Cor 15:21","Jas 1:15","Rev 20:14-15"]},{"a":"all","r":["Rom 3:23","Jas 3:2","1 John 1:8-10"]}],"rom.5.13":[{"a":"until","r":["Gen 4:7-11","Gen 6:5-6,11","Gen 8:21","Gen 13:13","Gen 18:20","Gen 19:4,32,36","Gen 38:7,10"]},{"a":"but sin","r":["Rom 4:15","1 Cor 15:56","1 John 3:4,14"]}],"rom.5.14":[{"a":"death","r":["Rom 5:17,21","Gen 4:8","Gen 5:5-31","Gen 7:22","Gen 19:25","Exod 1:6","Heb 9:27"]},{"a":"even","r":["Rom 8:20,22","Exod 1:22","Exod 12:29-30","Jonah 4:11"]}],"rom.5.15":[{"a":"But not","r":["Rom 5:16-17,20","Isa 55:8-9","John 3:16","John 4:10"]},{"a":"many","r":["Rom 5:12,18","Dan 12:2","Matt 20:28","Matt 26:28"]},{"a":"much","r":["Eph 2:8"]},{"a":"and the gift","r":["Rom 6:23","2 Cor 9:15","Heb 2:9","1 John 4:9-10","1 John 5:11"]},{"a":"hath","r":["Rom 5:20","Isa 53:11","Isa 55:7","1 John 2:2","Rev 7:9-10,14-17"]}],"rom.5.16":[{"a":"for the","r":["Gen 3:6-19","Gal 3:10","Jas 2:10"]},{"a":"but the free","r":["Isa 1:18","Isa 43:25","Isa 44:22","Luke 7:47-50","Acts 13:38-39","1 Cor 6:9-11","1 Tim 1:13-16"]}],"rom.5.17":[{"a":"For if","r":["Rom 5:12","Gen 3:6,19","1 Cor 15:21-22,49"]},{"a":"abundance","r":["Rom 5:20","John 10:10","1 Tim 1:14"]},{"a":"gift","r":["Rom 6:23","Isa 61:10","Phil 3:9"]},{"a":"shall reign","r":["Rom 8:39","Matt 25:34","1 Cor 4:8","2 Tim 2:12","Jas 2:5","1 Pet 2:9","Rev 1:6","Rev 3:21","Rev 5:9-10","Rev 20:4,6","Rev 22:5"]}],"rom.5.18":[{"a":"upon","r":["Rom 5:12,15,19","Rom 3:19-20"]},{"a":"the righteousness","r":["Rom 3:21-22","2 Pet 1:1"]},{"a":"all men","r":["John 1:7","John 3:26","John 12:32","Acts 13:39","1 Cor 15:22","1 Tim 2:4-6","Heb 2:9","1 John 2:20"]}],"rom.5.19":[{"a":"so by","r":["Isa 53:10-12","Dan 9:24","2 Cor 5:21","Eph 1:6","Rev 7:9-17"]}],"rom.5.2":[{"a":"By whom","r":["John 10:7,9","John 14:6","Acts 14:27","Eph 2:18","Eph 3:12","Heb 10:19-20","1 Pet 3:18"]},{"a":"wherein","r":["Rom 5:9-10","Rom 8:1,30-39","Rom 14:4","John 5:24","1 Cor 15:1","Eph 6:13","1 Pet 1:4"]},{"a":"and rejoice","r":["Rom 5:5","Rom 8:24","Rom 12:12","Rom 15:13","Job 19:25-27","Ps 16:9-11","Ps 17:15","Prov 14:32","2 Thess 2:16","Heb 3:6","Heb 6:18","1 Pet 1:3-9","1 John 3:1-3"]},{"a":"the glory","r":["Rom 2:7","Rom 3:23","Rom 8:17-18","Exod 33:18-20","Ps 73:24","Matt 25:21","John 5:24","2 Cor 3:18","2 Cor 4:17","Rev 3:21","Rev 21:3,11,23","Rev 22:4-5"]}],"rom.5.20":[{"a":"the law","r":["Rom 3:19-20","Rom 4:15","Rom 6:14","Rom 7:5-13","John 15:22","2 Cor 3:7-9","Gal 3:19-25"]},{"a":"But","r":["Rom 6:1","2 Chr 33:9-13","Ps 25:11","Isa 1:18","Isa 43:24-25","Jer 3:8-14","Ezek 16:52,60-63","Ezek 36:25-32","Mic 7:18-19","Matt 9:13","Luke 7:47","Luke 23:39-43","John 10:10","1 Cor 6:9-11","Eph 1:6-8","Eph 2:1-5","1 Tim 1:13-16","Titus 3:3-7"]}],"rom.5.21":[{"a":"That","r":["Rom 5:14","Rom 6:12,14,16"]},{"a":"grace","r":["John 1:16-17","Titus 2:11","Heb 4:16","1 Pet 5:10"]},{"a":"through","r":["Rom 5:17","Rom 4:13","Rom 8:10","2 Pet 1:1"]},{"a":"unto","r":["Rom 6:23","John 10:28","1 John 2:25","1 John 5:11-13"]}],"rom.5.3":[{"a":"but we","r":["Rom 8:35-37","Matt 5:10-12","Luke 6:22-23","Acts 5:41","2 Cor 11:23-30","2 Cor 12:9-10","Eph 3:13","Phil 1:29","Phil 2:17-18","Jas 1:2-3,12","1 Pet 3:14","1 Pet 4:16-17"]},{"a":"knowing","r":["2 Cor 4:17","Heb 12:10-11"]}],"rom.5.4":[{"a":"patience","r":["Rom 15:4","2 Cor 1:4-6","2 Cor 4:8-12","2 Cor 6:9-10","Jas 1:12","1 Pet 1:6-7","1 Pet 5:10"]},{"a":"and experience","r":["Josh 10:24-25","1 Sam 17:34-37","Ps 27:2-3","Ps 42:4-5","Ps 71:14,18-24","2 Cor 4:8-10","2 Tim 4:16-18"]}],"rom.5.5":[{"a":"hope","r":["Job 27:8","Ps 22:4-5","Isa 28:15-18","Isa 45:16-17","Isa 49:23","Jer 17:5-8","Phil 1:20","2 Thess 2:16","2 Tim 1:12","Heb 6:18-19"]},{"a":"because","r":["Rom 8:14-17,28","Matt 22:36-37","1 Cor 8:3","Heb 8:10-12","1 John 4:19"]},{"a":"shed","r":["Isa 44:3-5","Ezek 36:25","2 Cor 1:22","2 Cor 3:18","2 Cor 4:6","Gal 4:6","Gal 5:22","Eph 1:13","Eph 3:16-19","Eph 4:30","Titus 3:5"]}],"rom.5.6":[{"a":"For","r":["Ezek 16:4-8","Eph 2:1-5","Col 2:13","Titus 3:3-5"]},{"a":"without","r":["Lam 1:6","Dan 11:15"]},{"a":"in due time","r":["Gal 4:4","Heb 9:26","1 Pet 1:20"]},{"a":"Christ","r":["Rom 5:8","Rom 4:25","1 Thess 5:9"]},{"a":"ungodly","r":["Rom 4:5","Rom 11:26","Ps 1:1","1 Tim 1:9","Titus 2:12","2 Pet 2:5-6","2 Pet 3:7","Jude 1:4,15,18"]}],"rom.5.7":[{"a":"scarcely","r":["John 15:13","1 John 3:16"]},{"a":"a good","r":["2 Sam 18:27","Ps 112:5","Acts 11:24"]},{"a":"some","r":["Rom 16:4","2 Sam 18:3","2 Sam 23:14-17"]}],"rom.5.8":[{"a":"commendeth","r":["Rom 5:20","Rom 3:5","John 15:13","Eph 1:6-8","Eph 2:7","1 Tim 1:16"]},{"a":"in that","r":["Isa 53:6","1 Pet 3:18","1 John 3:16","1 John 4:9-10"]}],"rom.5.9":[{"a":"being","r":["Rom 5:1","Rom 3:24-26","Eph 2:13","Heb 9:14,22","1 John 1:7"]},{"a":"we shall","r":["Rom 5:10","Rom 1:18","Rom 8:1,30","John 5:24","1 Thess 1:10"]}],"rom.8.1":[{"a":"no","r":["Rom 4:7-8","Rom 5:1","Rom 7:17,20","Isa 54:17","John 3:18-19","John 5:24","Gal 3:13"]},{"a":"in","r":["Rom 16:7","John 14:20","John 15:4","1 Cor 1:30","1 Cor 15:22","2 Cor 5:17","2 Cor 12:2","Gal 3:28","Phil 3:9"]},{"a":"who","r":["Rom 8:4,14","Gal 5:16,25","Titus 2:11-14"]}],"rom.8.10":[{"a":"if Christ","r":["John 6:56","John 14:20,23","John 15:5","John 17:23","2 Cor 13:5","Eph 3:17","Col 1:27"]},{"a":"the body","r":["Rom 8:11","Rom 5:12","2 Cor 4:11","2 Cor 5:1-4","1 Thess 4:16","Heb 9:27","2 Pet 1:13-14","Rev 14:13"]},{"a":"but","r":["John 4:14","John 6:54","John 11:25-26","John 14:19","1 Cor 15:45","2 Cor 5:6-8","Phil 1:23","Col 3:3-4","Heb 12:23","Rev 7:14-17"]},{"a":"life","r":["Rom 5:21","2 Cor 5:21","Phil 3:9"]}],"rom.8.11":[{"a":"him","r":["Rom 8:9","Rom 4:24-25","Acts 2:24,32-33","Eph 1:19-20","Heb 13:20","1 Pet 1:21"]},{"a":"he that raised","r":["Rom 8:2","Rom 6:4-5","Isa 26:19","Ezek 37:14","John 5:28-29","1 Cor 6:14","1 Cor 15:16,20-22","1 Cor 15:51-57","2 Cor 4:14","Eph 2:5","Phil 3:21","1 Thess 4:14-17","1 Pet 3:18","Rev 1:18","Rev 11:11","Rev 20:11-13"]},{"a":"mortal","r":["Rom 6:12","1 Cor 15:53","2 Cor 4:11","2 Cor 5:4"]},{"a":"dwelleth","r":["Rom 8:9","John 7:38-39","John 14:17"]}],"rom.8.12":[{"a":"we are","r":["Rom 6:2-15","Ps 116:16","1 Cor 6:19-20","1 Pet 4:2-3"]}],"rom.8.13":[{"a":"ye live","r":["Rom 8:1,4-6","Rom 6:21,23","Rom 7:5","Gal 5:19-21","Gal 6:8","Eph 5:3-5","Col 3:5-6","Jas 1:14-15"]},{"a":"but if","r":["Rom 8:2","1 Cor 9:27","Gal 5:24","Eph 4:22","Col 3:5-8","Titus 2:12","1 Pet 2:11"]},{"a":"through","r":["Rom 8:1","Eph 4:30","Eph 5:18","1 Pet 1:22"]}],"rom.8.14":[{"a":"led","r":["Rom 8:5,9","Ps 143:10","Prov 8:20","Isa 48:16-17","Gal 4:6","Gal 5:16,18,22-25","Eph 5:9"]},{"a":"they are","r":["Rom 8:17","2 Cor 6:18","Gal 3:26","Eph 1:5","1 John 3:1","Rev 21:7"]}],"rom.8.15":[{"a":"the spirit","r":["Exod 20:19","Num 17:12","Luke 8:28,37","John 16:8","Acts 2:37","Acts 16:29","1 Cor 2:12","2 Tim 1:7","Heb 2:15","Heb 12:18-24","Jas 2:19","1 John 4:18"]},{"a":"the Spirit","r":["Rom 8:16","Isa 56:5","Jer 3:19","1 Cor 2:12","Gal 4:5-7","Eph 1:5,11-14"]},{"a":"Abba","r":["Mark 14:36","Luke 11:2","Luke 22:42","John 20:17"]}],"rom.8.16":[{"a":"Spirit","r":["Rom 8:23,26","2 Cor 1:22","2 Cor 5:5","Eph 1:13","Eph 4:30","1 John 4:13"]},{"a":"with our","r":["2 Cor 1:12","1 John 3:19-22","1 John 5:10"]}],"rom.8.17":[{"a":"if children","r":["Rom 8:3,29-30","Rom 5:9-10,17","Luke 12:32","Acts 26:18","Gal 3:29","Gal 4:7","Eph 3:6","Titus 3:7","Heb 1:14","Heb 6:17","Jas 2:5","1 Pet 1:4"]},{"a":"heirs of","r":["Matt 25:21","Luke 22:29-30","John 17:24","1 Cor 2:9","1 Cor 3:22-23","Rev 3:21","Rev 21:7"]},{"a":"if so be","r":["Matt 16:24","Luke 24:26","John 12:25-26","Acts 14:22","2 Cor 4:8-12","Phil 1:29","2 Tim 2:10-14"]}],"rom.8.18":[{"a":"I reckon","r":["Matt 5:11-12","Acts 20:24","2 Cor 4:17-18","Heb 11:25-26,35","1 Pet 1:6-7"]},{"a":"the glory","r":["Col 3:4","2 Thess 1:7-12","2 Thess 2:14","1 Pet 1:13","1 Pet 4:13","1 Pet 5:1","1 John 3:2"]}],"rom.8.19":[{"a":"the earnest","r":["Rom 8:23","Phil 1:20"]},{"a":"expectation","r":["Isa 65:17","Acts 3:21","2 Pet 3:11-13","Rev 21:1-5"]},{"a":"the manifestation","r":["Mal 3:17-18","Matt 25:31-46","1 John 3:2"]}],"rom.8.2":[{"a":"For","r":["Rom 3:27","John 8:36"]},{"a":"Spirit","r":["Rom 8:10-11","John 4:10,14","John 6:63","John 7:38-39","1 Cor 15:45","2 Cor 3:6","Rev 11:11","Rev 22:1"]},{"a":"hath","r":["Rom 6:18,22","Ps 51:12","John 8:32","2 Cor 3:17","Gal 2:19","Gal 5:1"]},{"a":"from","r":["Rom 5:21","Rom 7:21,24-25"]}],"rom.8.20":[{"a":"the creature","r":["Rom 8:22","Gen 3:17-19","Gen 5:29","Gen 6:13","Job 12:6-10","Isa 24:5-6","Jer 12:4,11","Jer 14:5-6","Hos 4:3","Joel 1:18"]}],"rom.8.21":[{"a":"Because","r":["2 Pet 3:13"]},{"a":"into the glorious","r":["Rom 8:19","Rev 22:3-5"]}],"rom.8.22":[{"a":"the, etc","r":["Rom 8:20","Mark 16:15","Col 1:23"]},{"a":"groaneth","r":["Ps 48:6","Jer 12:11","John 16:21","Rev 12:2"]}],"rom.8.23":[{"a":"which have","r":["Rom 8:15-16","Rom 5:5","2 Cor 5:5","Gal 5:22-23","Eph 1:14","Eph 5:9"]},{"a":"even we","r":["Rom 8:26","Rom 7:24","2 Cor 5:2-4","2 Cor 7:5","Phil 1:21-23","1 Pet 1:7"]},{"a":"waiting","r":["Rom 8:19,25","Luke 20:36","Phil 3:20-21","2 Tim 4:8","Titus 2:13","Heb 9:28","1 John 3:2"]},{"a":"the redemption","r":["Luke 21:28","Eph 1:14","Eph 4:30"]}],"rom.8.24":[{"a":"saved","r":["Rom 5:2","Rom 12:12","Rom 15:4,13","Ps 33:18,22","Ps 146:5","Prov 14:32","Jer 17:7","Zech 9:12","1 Cor 13:13","Gal 5:5","Col 1:5,23,27","1 Thess 5:8","2 Thess 2:16","Titus 2:11-13","Heb 6:18-19","1 Pet 1:3,21","1 John 3:3"]},{"a":"but hope","r":["2 Cor 4:18","2 Cor 5:7","Heb 11:1","1 Pet 1:10-11"]}],"rom.8.25":[{"a":"with patience","r":["Rom 8:23","Rom 2:7","Rom 12:12","Gen 49:18","Ps 27:14","Ps 37:7-9","Ps 62:1,5-6","Ps 130:5-7","Isa 25:9","Isa 26:8","Lam 3:25-26","Luke 8:15","Luke 21:19","Col 1:11","1 Thess 1:3","2 Thess 3:5","Heb 6:12,15","Heb 10:36","Heb 12:1-3","Jas 1:3-4","Jas 5:7-11","Rev 1:9","Rev 13:10","Rev 14:12"]}],"rom.8.26":[{"a":"infirmities","r":["Rom 15:1","2 Cor 12:5-10","Heb 4:15","Heb 5:2"]},{"a":"for we","r":["Matt 20:22","Luke 11:1-13","Jas 4:3"]},{"a":"but","r":["Rom 8:15","Ps 10:17","Zech 12:10","Matt 10:20","Gal 4:6","Eph 2:18","Eph 6:18","Jude 1:20-21"]},{"a":"with","r":["Rom 7:24","Ps 6:3,9","Ps 42:1-5","Ps 55:1-2","Ps 69:3","Ps 77:1-3","Ps 88:1-3","Ps 102:5,20","Ps 119:81","Ps 119:82","Ps 143:4-7","Luke 22:44","2 Cor 5:2,4","2 Cor 12:8"]}],"rom.8.27":[{"a":"And he","r":["1 Chr 28:9","1 Chr 29:17","Ps 7:9","Ps 44:21","Prov 17:3","Jer 11:20","Jer 17:10","Jer 20:12","Matt 6:8","John 21:17","Acts 1:24","Acts 15:8","1 Thess 2:4","Heb 4:13","Rev 2:23"]},{"a":"knoweth","r":["Ps 38:9","Ps 66:18-19","Jas 5:16"]},{"a":"he maketh","r":["Rom 8:34","Eph 2:18"]},{"a":"according","r":["Jer 29:12-13","John 14:13","Jas 1:5-6","1 John 3:21-22","1 John 5:14-15"]}],"rom.8.28":[{"a":"we know","r":["Rom 8:35-39","Rom 5:3-4","Gen 50:20","Deut 8:2-3,16","Ps 46:1-2","Jer 24:5-7","Zech 13:9","2 Cor 4:15-17","2 Cor 5:1","Phil 1:19-23","2 Thess 1:5-7","Heb 12:6-12","Jas 1:3-4","1 Pet 1:7-8","Rev 3:19"]},{"a":"them","r":["Rom 5:5","Exod 20:6","Deut 6:5","Neh 1:5","Ps 69:36","Mark 12:30","1 Cor 2:9","Jas 1:12","Jas 2:5","1 John 4:10,19","1 John 5:2-3"]},{"a":"the called","r":["Rom 8:30","Rom 1:6-7","Rom 9:11,23-24","Jer 51:29","Acts 13:48","Gal 1:15","Eph 1:9-10","Eph 3:11","1 Thess 5:9","2 Thess 2:13-14","2 Tim 2:19","1 Pet 5:10"]}],"rom.8.29":[{"a":"whom","r":["Rom 11:2","Exod 33:12,17","Ps 1:6","Jer 1:5","Matt 7:23","2 Tim 2:19","1 Pet 1:2","Rev 13:8"]},{"a":"he also","r":["Eph 1:5,11","1 Pet 1:20"]},{"a":"to be","r":["Rom 13:14","John 17:16,19,22-23,26","1 Cor 15:49","2 Cor 3:18","Eph 1:4","Eph 4:24","Phil 3:21","1 John 3:2"]},{"a":"that he might","r":["Ps 89:27","Matt 12:50","Matt 25:40","John 20:17","Col 1:15-18","Heb 1:5-6","Heb 2:11-15","Rev 1:5-6"]}],"rom.8.3":[{"a":"For what","r":["Rom 3:20","Rom 7:5-11","Acts 13:39","Gal 3:21","Heb 7:18-19","Heb 10:1-10,14"]},{"a":"God","r":["Rom 8:32","John 3:14-17","Gal 4:4-5","1 John 4:10-14"]},{"a":"in the","r":["Rom 9:3","Mark 15:27-28","John 9:24"]},{"a":"for sin","r":["2 Cor 5:21","Gal 3:13"]},{"a":"condemned","r":["Rom 6:6","1 Pet 2:24","1 Pet 4:1-2"]}],"rom.8.30":[{"a":"Moreover","r":["Rom 8:28","Rom 1:6","Rom 9:23-24","Isa 41:9","1 Cor 1:2,9","Eph 4:4","Heb 9:15","1 Pet 2:9","2 Pet 1:10","Rev 17:14","Rev 19:9"]},{"a":"he called","r":["Rom 3:22-26","1 Cor 6:11","Titus 3:4-7"]},{"a":"he justified","r":["Rom 8:1,17-18,33-35","Rom 5:8-10","John 5:24","John 6:39-40","John 17:22,24","2 Cor 4:17","Eph 2:6","Col 3:4","1 Thess 2:12","2 Thess 1:10-12","2 Thess 2:13-14","2 Tim 2:11","Heb 9:15","1 Pet 3:9","1 Pet 4:13-14","1 Pet 5:10"]}],"rom.8.31":[{"a":"What","r":["Rom 4:1"]},{"a":"If","r":["Gen 15:1","Num 14:9","Deut 33:29","Josh 10:42","1 Sam 14:6","1 Sam 17:45-47","Ps 27:1-3","Ps 46:1-3,7,11","Ps 56:4,11","Ps 84:11-12","Ps 118:6","Isa 50:7-9","Isa 54:17","Jer 1:19","Jer 20:11","John 10:28-30","1 John 4:4"]}],"rom.8.32":[{"a":"that","r":["Rom 5:6-10","Rom 11:21","Gen 22:12","Isa 53:10","Matt 3:17","John 3:16","2 Cor 5:21","2 Pet 2:4-5","1 John 4:10"]},{"a":"delivered","r":["Rom 4:25"]},{"a":"how","r":["Rom 8:28","Rom 6:23","Ps 84:11","1 Cor 2:12","1 Cor 3:21-23","2 Cor 4:15","Rev 21:7"]}],"rom.8.33":[{"a":"Who","r":["Rom 8:1","Job 1:9-11","Job 2:4-6","Job 22:6-30","Job 34:8-9","Job 42:7-9","Ps 35:11","Isa 54:17","Zech 3:1-4","Rev 12:10-11"]},{"a":"of God's","r":["Isa 42:1","Matt 24:24","Luke 18:7","1 Thess 1:4","Titus 1:1","1 Pet 1:2"]},{"a":"It is","r":["Rom 3:26","Isa 50:8-9","Gal 3:8","Rev 12:10-11"]}],"rom.8.34":[{"a":"Who","r":["Rom 8:1","Rom 14:13","Job 34:29","Ps 37:33","Ps 109:31","Jer 50:20"]},{"a":"It is Christ","r":["Rom 4:25","Rom 5:6-10","Rom 14:9","Job 33:24","Matt 20:28","John 14:19","Gal 3:13-14","Heb 1:3","Heb 9:10-14","Heb 10:10-14,19-22","Heb 12:2","1 Pet 3:18","Rev 1:18"]},{"a":"who is even","r":["Mark 16:19","Acts 7:56-60","Col 3:1","Heb 8:1-2","Heb 12:1","1 Pet 3:22"]},{"a":"who also","r":["Rom 8:27","Isa 53:12","John 16:23,26-27","John 17:20-24","Heb 4:14-15","Heb 7:25","Heb 9:24","1 John 2:1-2"]}],"rom.8.35":[{"a":"shall separate","r":["Rom 8:39","Ps 103:17","Jer 31:3","John 10:28","John 13:1","2 Thess 2:13-14,16","Rev 1:5"]},{"a":"shall tribulation","r":["Rom 8:17","Rom 5:3-5","Matt 5:10-12","Matt 10:28-31","Luke 21:12-18","John 16:33","Acts 14:22","Acts 20:23-24","2 Cor 4:17","2 Cor 6:4-10","2 Cor 11:23-27","2 Tim 1:12","2 Tim 4:16-18","Heb 12:3-11","Jas 1:2-4","1 Pet 1:5-7","1 Pet 4:12-14","Rev 7:14-17"]}],"rom.8.36":[{"a":"For thy","r":["Ps 44:22","Ps 141:7","John 16:2","1 Cor 15:30","2 Cor 4:11"]},{"a":"as sheep","r":["Isa 53:7","Jer 11:19","Jer 12:3","Jer 51:40","Acts 8:32"]}],"rom.8.37":[{"a":"Nay","r":["2 Chr 20:25-27","Isa 25:8","1 Cor 15:54,57","2 Cor 2:14","2 Cor 12:9,19","1 John 4:4","1 John 5:4-5","Rev 7:9-10","Rev 11:7-12","Rev 12:11","Rev 17:14","Rev 21:7"]},{"a":"him","r":["Gal 2:20","Eph 5:2,25-27","2 Thess 2:16","1 John 4:10,19","Jude 1:24","Rev 1:5"]}],"rom.8.38":[{"a":"For I","r":["Rom 4:21","2 Cor 4:13","2 Tim 1:12","Heb 11:13"]},{"a":"that","r":["Rom 14:8","John 10:28","1 Cor 3:22-23","1 Cor 15:54-58","2 Cor 5:4-8","Phil 1:20-23"]},{"a":"nor","r":["2 Cor 11:14","Eph 1:21","Eph 6:11-12","Col 1:16","Col 2:15","1 Pet 3:22","1 Pet 5:8-10"]}],"rom.8.39":[{"a":"Nor","r":["Eph 3:18-19"]},{"a":"height","r":["Exod 9:16-17","Ps 93:3-4","Isa 10:10-14,33","Isa 24:21","Dan 4:11","Dan 5:18-23","2 Thess 2:4","Rev 13:1-8"]},{"a":"depth","r":["Rom 11:33","Ps 64:6","Prov 20:5","Matt 24:24","2 Cor 2:11","2 Cor 11:3","2 Thess 2:9-12","Rev 2:24","Rev 12:9","Rev 13:14","Rev 19:20","Rev 20:3,7"]},{"a":"shall be","r":["John 10:28-30","Col 3:3-4"]},{"a":"love","r":["Rom 8:35","Rom 5:8","John 3:16","John 16:27","John 17:26","Eph 1:4","Eph 2:4-7","Titus 3:4-7","1 John 4:9-10,16,19"]}],"rom.8.4":[{"a":"That","r":["Gal 5:22-24","Eph 5:26-27","Col 1:22","Heb 12:23","1 John 3:2","Jude 1:24","Rev 14:5"]}],"rom.8.5":[{"a":"For they","r":["Rom 8:12-13","John 3:6","1 Cor 15:48","2 Cor 10:3","2 Pet 2:10"]},{"a":"mind","r":["Rom 8:6-7","Mark 8:33","1 Cor 2:14","Phil 3:18-19"]},{"a":"of the Spirit","r":["Rom 8:9,14","1 Cor 2:14","Gal 5:22-25","Eph 5:9","Col 3:1-3"]}],"rom.8.6":[{"a":"to be carnally minded","r":["Rom 8:7,13","Rom 6:21,23","Rom 7:5,11","Rom 13:14","Gal 6:8","Jas 1:14-15"]},{"a":"to be spiritually minded","r":["Rom 5:1,10","Rom 14:17","John 14:6,27","John 17:5","Gal 5:22"]}],"rom.8.7":[{"a":"the carnal mind","r":["Rom 1:28,30","Rom 5:10","Exod 20:5","2 Chr 19:2","Ps 53:1","John 7:7","John 15:23-24","Eph 4:18-19","Col 1:21","2 Tim 3:4","Jas 4:4","1 John 2:15-16"]},{"a":"for it","r":["Rom 8:4","Rom 3:31","Rom 7:7-14,22","Matt 5:19","1 Cor 9:21","Gal 5:22-23","Heb 8:10"]},{"a":"neither","r":["Jer 13:23","Matt 12:34","1 Cor 2:14","2 Pet 2:14"]}],"rom.8.8":[{"a":"they that","r":["Rom 8:9","Rom 7:5","John 3:3,5-6"]},{"a":"please","r":["Matt 3:17","John 8:29","1 Cor 7:32","Phil 4:18","Col 1:10","Col 3:20","1 Thess 4:1","Heb 11:5-6","Heb 13:16,21","1 John 3:22"]}],"rom.8.9":[{"a":"But ye","r":["Rom 8:2","Ezek 11:19","Ezek 36:26-27","John 3:6"]},{"a":"if so be","r":["Rom 8:11","Luke 11:13","1 Cor 3:16","1 Cor 6:19","2 Cor 6:16","Gal 4:6","Eph 1:13,17-18","Eph 2:22","2 Tim 1:14","1 John 3:24","1 John 4:4","Jude 1:19-21"]},{"a":"the Spirit","r":["John 3:34","Gal 4:6","Phil 1:19","1 Pet 1:11"]},{"a":"he is","r":["John 17:9-10","1 Cor 3:21-23","1 Cor 15:23","2 Cor 10:7","Gal 5:24","Rev 13:8","Rev 20:15"]}]};

async function openCrossRefs(key) {
  recordPlace('Cross-references', 'crossrefs', { key: key });
  let refs = await storage.getCrossRefs(key);
  let tskGroups = await storage.getTskForVerse(key); // full pack if installed
  if (!tskGroups || !tskGroups.length) {
    tskGroups = STARTER_TSK[key] || [];
  }
  const hasTsk = tskGroups && tskGroups.length > 0;

  function renderPersonalHtml(items) {
    if (!items.length) {
      if (hasTsk) return '<p style="color:var(--text-dim);font-size:0.9em;margin-bottom:0.6rem">No personal cross-references yet. Phrase-level TSK groups appear below.</p>';
      return '<p style="color:var(--text-dim)">No cross-references yet. Import the TSK pack (Menu) or add one below.</p>';
    }
    return items.map((r, i) => `
      <div class="xref-row" style="display:flex;gap:0.4rem;margin-bottom:0.45rem;align-items:stretch">
        <button type="button" class="xref-item" data-target="${escapeHtml(r.target)}" data-idx="${i}"
          style="flex:1;text-align:left">${escapeHtml(r.label || r.target)}</button>
        <button type="button" class="xref-del" data-idx="${i}" title="Delete"
          style="flex:0 0 auto;min-width:52px;min-height:48px;background:#8b2e2e;color:#fff;font-weight:700">✕</button>
      </div>
    `).join('');
  }

  function renderTskHtml(groups) {
    if (!groups || !groups.length) return '';
    return groups.map((g, gi) => {
      const anchor = escapeHtml(g.a || g.anchor || '');
      const list = (g.r || g.refs || []).map((refStr, ri) => {
        const safe = escapeHtml(refStr);
        return `<button type="button" class="tsk-ref" data-ref="${safe}" data-gi="${gi}" data-ri="${ri}"
          style="display:block;width:100%;text-align:left;margin:0.25rem 0;padding:0.55rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.95em">${safe}</button>`;
      }).join('');
      return `<div style="margin:0.9rem 0 0.4rem">
        <div style="font-size:0.85em;color:var(--accent);font-weight:600;margin-bottom:0.25rem">“${anchor}”</div>
        ${list}
      </div>`;
    }).join('');
  }

  const overlay = showOverlay(`
    <div class="panel">
      <button class="close" type="button">×</button>
      <h2>Cross-references</h2>
      <div id="xref-list">${renderPersonalHtml(refs)}</div>
      ${hasTsk ? `<hr style="border-color:var(--border);margin:1rem 0">
        <div style="font-size:0.9em;color:var(--text-dim);margin-bottom:0.4rem">TSK phrase anchors (tap a reference to open; long-press or use “Add” to keep it in your personal list)</div>
        <div id="tsk-list">${renderTskHtml(tskGroups)}</div>` : ''}
      <hr style="border-color:var(--border);margin:1rem 0">
      <label style="display:block;margin-bottom:0.4rem">Add new (e.g. jhn.3.16 or John 3:16)</label>
      <input type="text" id="new-xref" placeholder="book.chapter.verse or Book ch:vs"
        style="width:100%;padding:0.7rem;font-size:1.1rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text)">
      <button type="button" id="add-xref" style="width:100%;margin-top:0.6rem">Add Cross-ref</button>
      ${navStack.length ? '<button type="button" id="xref-back" style="width:100%;margin-top:0.6rem">← Back to previous</button>' : ''}
    </div>
  `);
  $('.close', overlay).onclick = async () => {
    closeOverlay(overlay);
    if (currentBookId) await renderChapter(currentBookId, currentChapter, { scrollToKey: key });
  };

  function bindList() {
    $$('.xref-item', overlay).forEach(btn => {
      btn.onclick = async () => {
        const main = document.getElementById('main');
        const book = await storage.getBook(currentBookId);
        const label = book ? `${book.name} ${currentChapter}` : `${currentBookId} ${currentChapter}`;
        navStack.push({
          bookId: currentBookId,
          chapter: currentChapter,
          verseKey: key,
          scrollTop: main ? main.scrollTop : 0,
          label: 'Cross-refs · ' + label,
          reopenXref: true
        });
        updateNavBackButton();
        trailPush(btn.dataset.target, 'xref');
        closeOverlay(overlay);
        await jumpToRef(btn.dataset.target);
      };
    });
    $$('.xref-del', overlay).forEach(btn => {
      btn.onclick = async () => {
        const idx = +btn.dataset.idx;
        if (!confirm('Delete this cross-reference?')) return;
        refs.splice(idx, 1);
        await storage.setCrossRefs(key, refs);
        $('#xref-list', overlay).innerHTML = renderPersonalHtml(refs);
        bindList();
      };
    });
    // TSK taps: open the reference (and optionally offer to keep)
    $$('.tsk-ref', overlay).forEach(btn => {
      btn.onclick = async () => {
        const refStr = btn.dataset.ref;
        const parsed = parseUserRef(refStr);
        if (!parsed) {
          // try a looser parse for ranges like "John 1:1-3"
          const m = refStr.match(/^([1-3]?\s*[A-Za-z]+)\s+(\d+)\s*:\s*(\d+)/);
          if (m) {
            const abbrev = simpleAbbrev(m[1].trim());
            if (abbrev) {
              const target = `${abbrev}.${m[2]}.${m[3]}`;
              const main = document.getElementById('main');
              navStack.push({
                bookId: currentBookId,
                chapter: currentChapter,
                verseKey: key,
                scrollTop: main ? main.scrollTop : 0,
                label: `Cross-refs · ${currentBookId} ${currentChapter}`,
                reopenXref: true
              });
              updateNavBackButton();
              trailPush(target, 'tsk');
              closeOverlay(overlay);
              await jumpToRef(target);
              return;
            }
          }
          alert('Could not open “' + refStr + '”. Try adding it manually.');
          return;
        }
        const main = document.getElementById('main');
        navStack.push({
          bookId: currentBookId,
          chapter: currentChapter,
          verseKey: key,
          scrollTop: main ? main.scrollTop : 0,
          label: `Cross-refs · ${currentBookId} ${currentChapter}`,
          reopenXref: true
        });
        updateNavBackButton();
        trailPush(parsed.key, 'tsk');
        closeOverlay(overlay);
        await jumpToRef(parsed.key);
      };
      // double-tap / long-press alternative: add to personal list
      btn.ondblclick = async (e) => {
        e.preventDefault();
        const refStr = btn.dataset.ref;
        const parsed = parseUserRef(refStr) || (() => {
          const m = refStr.match(/^([1-3]?\s*[A-Za-z]+)\s+(\d+)\s*:\s*(\d+)/);
          if (!m) return null;
          const abbrev = simpleAbbrev(m[1].trim());
          return abbrev ? { key: `${abbrev}.${m[2]}.${m[3]}`, label: refStr } : null;
        })();
        if (!parsed) return;
        if (refs.some(r => r.target === parsed.key)) return;
        refs.push({ target: parsed.key, label: parsed.label || refStr });
        await storage.setCrossRefs(key, refs);
        $('#xref-list', overlay).innerHTML = renderPersonalHtml(refs);
        bindList();
      };
    });
  }
  bindList();

  $('#add-xref', overlay).onclick = async () => {
    const raw = $('#new-xref', overlay).value.trim();
    if (!raw) return;
    const parsed = parseUserRef(raw);
    if (!parsed) {
      alert('Could not parse reference. Try format like “jhn.3.16” or “John 3:16”.');
      return;
    }
    refs.push({ target: parsed.key, label: parsed.label });
    await storage.setCrossRefs(key, refs);
    trailPush(key, 'from');
    trailPush(parsed.key, 'xref');
    $('#new-xref', overlay).value = '';
    $('#xref-list', overlay).innerHTML = renderPersonalHtml(refs);
    bindList();
  };

  const backBtn = $('#xref-back', overlay);
  if (backBtn) {
    backBtn.onclick = async () => {
      const prev = navStack.pop();
      closeOverlay(overlay);
      if (prev) await renderChapter(prev.bookId, prev.chapter);
    };
  }
}

function parseUserRef(raw) {
  // Accept "jhn.3.16" or "John 3:16" / "Gen 1:1" / "John 3"
  const text = String(raw || '').trim();
  let m = text.match(/^([a-z0-9]+)\.(\d+)\.(\d+)$/i);
  if (m) {
    return { key: `${m[1].toLowerCase()}.${m[2]}.${m[3]}`, label: text };
  }
  m = text.match(/^([1-3]?\s*[A-Za-z]+)\s+(\d+)\s*:\s*(\d+)$/);
  if (m) {
    const abbrev = simpleAbbrev(m[1].trim());
    if (abbrev) return { key: `${abbrev}.${m[2]}.${m[3]}`, label: text };
  }
  m = text.match(/^([1-3]?\s*[A-Za-z]+)\s+(\d+)$/);
  if (m) {
    const abbrev = simpleAbbrev(m[1].trim());
    if (abbrev) return { key: `${abbrev}.${m[2]}.1`, label: text, chapterOnly: true };
  }
  return null;
}

function simpleAbbrev(name) {
  const map = {
    'genesis':'gen','gen':'gen',
    'exodus':'exo','exo':'exo','exod':'exo',
    'leviticus':'lev','lev':'lev',
    'numbers':'num','num':'num',
    'deuteronomy':'deu','deut':'deu','deu':'deu',
    'joshua':'jos','josh':'jos','jos':'jos',
    'judges':'jdg','judg':'jdg','jdg':'jdg',
    'ruth':'rut','rut':'rut',
    '1 samuel':'1sa','1 sam':'1sa','1sa':'1sa',
    '2 samuel':'2sa','2 sam':'2sa','2sa':'2sa',
    '1 kings':'1ki','1 kgs':'1ki','1ki':'1ki',
    '2 kings':'2ki','2 kgs':'2ki','2ki':'2ki',
    '1 chronicles':'1ch','1 chr':'1ch','1ch':'1ch',
    '2 chronicles':'2ch','2 chr':'2ch','2ch':'2ch',
    'ezra':'ezr','ezr':'ezr',
    'nehemiah':'neh','neh':'neh',
    'esther':'est','esth':'est','est':'est',
    'job':'job',
    'psalm':'psa','psalms':'psa','ps':'psa','psa':'psa',
    'proverbs':'pro','prov':'pro','pro':'pro',
    'ecclesiastes':'ecc','eccl':'ecc','ecc':'ecc',
    'song of solomon':'sng','song':'sng','sng':'sng',
    'isaiah':'isa','isa':'isa',
    'jeremiah':'jer','jer':'jer',
    'lamentations':'lam','lam':'lam',
    'ezekiel':'eze','ezek':'eze','eze':'eze',
    'daniel':'dan','dan':'dan',
    'hosea':'hos','hos':'hos',
    'joel':'jol','jol':'jol',
    'amos':'amo','amo':'amo',
    'obadiah':'oba','obad':'oba','oba':'oba',
    'jonah':'jon','jon':'jon',
    'micah':'mic','mic':'mic',
    'nahum':'nam','nah':'nam','nam':'nam',
    'habakkuk':'hab','hab':'hab',
    'zephaniah':'zep','zeph':'zep','zep':'zep',
    'haggai':'hag','hag':'hag',
    'zechariah':'zec','zech':'zec','zec':'zec',
    'malachi':'mal','mal':'mal',
    'matthew':'mat','matt':'mat','mat':'mat',
    'mark':'mrk','mrk':'mrk',
    'luke':'luk','luk':'luk',
    'john':'jhn','jhn':'jhn','jn':'jhn',
    'acts':'act','act':'act',
    'romans':'rom','rom':'rom',
    '1 corinthians':'1co','1 cor':'1co','1co':'1co',
    '2 corinthians':'2co','2 cor':'2co','2co':'2co',
    'galatians':'gal','gal':'gal',
    'ephesians':'eph','eph':'eph',
    'philippians':'php','phil':'php','php':'php',
    'colossians':'col','col':'col',
    '1 thessalonians':'1th','1 thess':'1th','1th':'1th',
    '2 thessalonians':'2th','2 thess':'2th','2th':'2th',
    '1 timothy':'1ti','1 tim':'1ti','1ti':'1ti',
    '2 timothy':'2ti','2 tim':'2ti','2ti':'2ti',
    'titus':'tit','tit':'tit',
    'philemon':'phm','phlm':'phm','phm':'phm',
    'hebrews':'heb','heb':'heb',
    'james':'jas','jas':'jas',
    '1 peter':'1pe','1 pet':'1pe','1pe':'1pe',
    '2 peter':'2pe','2 pet':'2pe','2pe':'2pe',
    '1 john':'1jn','1 jn':'1jn','1jn':'1jn',
    '2 john':'2jn','2 jn':'2jn','2jn':'2jn',
    '3 john':'3jn','3 jn':'3jn','3jn':'3jn',
    'jude':'jud','jud':'jud',
    'revelation':'rev','rev':'rev'
  };
  return map[name.toLowerCase()] || name.toLowerCase().replace(/\s+/g, '').slice(0, 3);
}

/**
 * Open a verse. opts.highlight (a search query) is carried into the reader and
 * marked there with the same rules as the search that found it. It stays until
 * Clear in the chapter search box. Any search screen, now or later, only needs
 * to pass { highlight: query, from: 'Screen name' }.
 */
async function jumpToRef(targetKey, opts) {
  if (opts && opts.highlight) hl.setActiveSearch(opts.highlight, { from: opts.from || '' });
  const currentKey = getNearestVerseKey();
  if (currentKey && currentKey !== targetKey) {
    recordPlace(formatKeyLabel(currentKey), 'verse', { key: currentKey });
  }
  const { bookId, chapter, verse } = bible.parseKey(targetKey);
  // If the target book is not loaded, just inform the user
  if (!books.find(b => b.id === bookId)) {
    showAppStatus('Book “' + bookId + '” is not loaded yet. Import it first.', 'fail');
    // undo stack push if we cannot complete the jump
    if (navStack.length) navStack.pop();
    updateNavBackButton();
    return;
  }
  await renderChapter(bookId, chapter, { scrollToKey: targetKey });
  updateNavBackButton();
  setTimeout(() => {
    const t = document.getElementById('v-' + targetKey.replace(/\./g, '-'));
    if (t) {
      t.scrollIntoView({ behavior: 'smooth', block: 'center' });
      t.style.outline = '2px solid var(--accent)';
      setTimeout(() => { t.style.outline = ''; }, 2500);
    }
  }, 80);
}

// ---------- Search (sticky header + hierarchical book → verse) ----------
async function openSearch() {
  if (!(await requireAnchorLeaveOk())) return;
  recordPlace('Search', 'search', {});
  const cur = getNearestVerseKey();
  if (cur) trailPush(cur, 'search-open');
  const overlay = showOverlay(`
    <div class="panel search-panel">
      <div class="search-header">
        <div class="search-header-top">
          <h2 class="search-title">Search (loaded books + subjects)</h2>
          <button type="button" class="close search-close" aria-label="Close">×</button>
        </div>
        <input type="search" class="search-box" id="search-input" placeholder="Word, subject, or John 3:16" autocomplete="off" enterkeyhint="search">
      </div>
      <div id="search-results" class="search-body"></div>
    </div>
  `);
  $('.search-close', overlay).onclick = () => {
    searchSession.query = ($('#search-input', overlay).value || '').trim();
    persistSearchSession();
    updateLeftPills();
    closeOverlay(overlay);
  };

  const input = $('#search-input', overlay);
  const resultsEl = $('#search-results', overlay);
  let timer = null;
  let lastResults = [];   // flat matches from last word search
  let lastSubjects = [];  // pack topics first, then Step A aliases
  let lastRefHit = null;  // parsed John 3:16 style jump
  let topicsPack = null;
  storage.getTopicsPack().then((p) => { topicsPack = p; }).catch(() => {});
  let viewMode = 'books'; // 'books' | 'verses' | 'subject'
  let selectedBookId = null;
  let selectedSubjectId = null;

  // Canonical order index for stable sorting
  const canonIndex = new Map(bible.CANONICAL_BOOKS.map((b, i) => [b.id, i]));

  function groupByBook(results) {
    const map = new Map();
    for (const r of results) {
      if (!map.has(r.bookId)) {
        map.set(r.bookId, { bookId: r.bookId, bookName: r.bookName, matches: [] });
      }
      map.get(r.bookId).matches.push(r);
    }
    // Canon book order, then chapter and verse as numbers (10 after 9, not after 1).
    return Array.from(map.values()).sort((a, b) => {
      const ia = canonIndex.has(a.bookId) ? canonIndex.get(a.bookId) : 999;
      const ib = canonIndex.has(b.bookId) ? canonIndex.get(b.bookId) : 999;
      return ia - ib;
    }).map(g => {
      g.matches.sort((a, b) => (Number(a.chapter) - Number(b.chapter)) || (Number(a.verse) - Number(b.verse)));
      return g;
    });
  }

  function bindVerseClicks(container) {
    $$('.search-result', container).forEach(row => {
      row.onclick = async () => {
        // Push origin so the chrome ← Back can return to this chapter/verse
        // (same pattern as Cross-ref jumps in openCrossRefs).
        if (currentBookId) {
          const main = document.getElementById('main');
          const book = books.find(b => b.id === currentBookId);
          const label = book ? `${book.name} ${currentChapter}` : `${currentBookId} ${currentChapter}`;
          navStack.push({
            bookId: currentBookId,
            chapter: currentChapter,
            verseKey: getNearestVerseKey() || null,
            scrollTop: main ? main.scrollTop : 0,
            label
          });
          updateNavBackButton();
        }
        searchSession.query = input.value.trim();
        searchSession.viewMode = viewMode;
        searchSession.selectedBookId = selectedBookId;
        searchSession.selectedSubjectId = selectedSubjectId;
        persistSearchSession();
        trailPush(row.dataset.key, 'search');
        closeOverlay(overlay);
        if (viewMode === 'verses') {
          await jumpToRef(row.dataset.key, { highlight: input.value.trim(), from: 'Search' });
        } else {
          await jumpToRef(row.dataset.key);
        }
      };
    });
  }

  function subjectBlockHtml() {
    if (!lastSubjects.length) return '';
    const rows = lastSubjects.map(h => `
      <div class="search-book-row subject-heading-row" data-subject-id="${escapeHtml(h.id)}" role="button" tabindex="0">
        <span class="book-name">${escapeHtml(h.name)}</span>
        <span class="match-count">${h.refs.length}</span>
      </div>
    `).join('');
    return `<p class="subject-section-label">Subject headings</p>${rows}`;
  }

  function bindSubjectRows(container) {
    $$('.subject-heading-row', container).forEach(row => {
      const go = () => {
        selectedSubjectId = row.dataset.subjectId;
        searchSession.viewMode = 'subject';
        searchSession.selectedSubjectId = selectedSubjectId;
        persistSearchSession();
        renderSubjectRefs();
      };
      row.onclick = go;
      row.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
  }

  function refJumpHtml() {
    if (!lastRefHit) return '';
    const parsed = bible.parseKey(lastRefHit.key);
    const meta = bible.CANONICAL_BOOKS.find((b) => b.id === parsed.bookId);
    const name = meta ? meta.name : parsed.bookId;
    const label = lastRefHit.chapterOnly
      ? (name + ' ' + parsed.chapter)
      : (name + ' ' + parsed.chapter + ':' + parsed.verse);
    const loaded = books.find((b) => b.id === parsed.bookId);
    const note = loaded ? '' : ' <span class="match-count">not loaded</span>';
    return `<p class="subject-section-label">Go to reference</p>
      <div class="search-result search-ref-jump" data-key="${escapeHtml(lastRefHit.key)}" role="button" tabindex="0">
        <span class="ref">${escapeHtml(label)}</span>
        Open this verse${note}
      </div>`;
  }


  // Verified KJV alternate spellings only. No relatives, no guesses.
  // Each entry: spelling, language, meaning, isPrimary, keyVerse
  const VERIFIED_VARIANTS = {
    'jehoiachin': [
      {sp:'Jeconiah', lang:'Hebrew', meaning:'Yahweh establishes', primary:false, verse:'1Ch 3:16'},
      {sp:'Coniah', lang:'Hebrew (shortened)', meaning:'Yahweh establishes', primary:false, verse:'Jer 22:24'},
      {sp:'Jechonias', lang:'Greek', meaning:'Yahweh establishes', primary:false, verse:'Mat 1:11'}
    ],
    'jeconiah': [
      {sp:'Jehoiachin', lang:'Hebrew', meaning:'Yahweh establishes', primary:true, verse:'2Ki 24:6'},
      {sp:'Coniah', lang:'Hebrew (shortened)', meaning:'Yahweh establishes', primary:false, verse:'Jer 22:24'},
      {sp:'Jechonias', lang:'Greek', meaning:'Yahweh establishes', primary:false, verse:'Mat 1:11'}
    ],
    'coniah': [
      {sp:'Jehoiachin', lang:'Hebrew', meaning:'Yahweh establishes', primary:true, verse:'2Ki 24:6'},
      {sp:'Jeconiah', lang:'Hebrew', meaning:'Yahweh establishes', primary:false, verse:'1Ch 3:16'},
      {sp:'Jechonias', lang:'Greek', meaning:'Yahweh establishes', primary:false, verse:'Mat 1:11'}
    ],
    'jechonias': [
      {sp:'Jehoiachin', lang:'Hebrew', meaning:'Yahweh establishes', primary:true, verse:'2Ki 24:6'},
      {sp:'Jeconiah', lang:'Hebrew', meaning:'Yahweh establishes', primary:false, verse:'1Ch 3:16'},
      {sp:'Coniah', lang:'Hebrew (shortened)', meaning:'Yahweh establishes', primary:false, verse:'Jer 22:24'}
    ],
    'elijah': [
      {sp:'Elias', lang:'Greek', meaning:'My God is Yahweh', primary:false, verse:'Mat 11:14'}
    ],
    'elias': [
      {sp:'Elijah', lang:'Hebrew', meaning:'My God is Yahweh', primary:true, verse:'1Ki 17:1'}
    ],
    'isaiah': [
      {sp:'Esaias', lang:'Greek', meaning:'Yahweh is salvation', primary:false, verse:'Mat 3:3'}
    ],
    'esaias': [
      {sp:'Isaiah', lang:'Hebrew', meaning:'Yahweh is salvation', primary:true, verse:'Isa 1:1'}
    ]
  };

  function discoverVariantsHtml(q, results) {
    if (!q || q.length < 3) return '';
    const key = q.toLowerCase().trim();
    const others = VERIFIED_VARIANTS[key];
    if (!others || !others.length) return '';
    let html = '<div id="verified-box" style="margin:0.8rem 0;padding:0.6rem;border:1px solid var(--border);border-radius:8px">';
    html += '<p style="margin:0 0 0.5rem;font-weight:700;font-size:0.9em">Verified alternate spellings in the KJV:</p>';
    others.forEach((item, idx) => {
      html += `<div class="var-row" data-idx="${idx}" style="display:flex;align-items:center;justify-content:space-between;gap:0.6rem;padding:0.45rem 0;border-bottom:1px solid var(--border)">
        <div>
          <div style="font-weight:600">${escapeHtml(item.sp)}</div>
          <div style="font-size:0.78em;color:var(--text-dim)">${escapeHtml(item.lang)} — ${escapeHtml(item.meaning)} · ${escapeHtml(item.verse)}</div>
        </div>
        <button type="button" class="skip-variant" data-idx="${idx}" style="min-width:72px;min-height:36px;padding:0.35rem 0.7rem;font-size:0.85em;background:var(--accent);color:#111;border:none;border-radius:6px;font-weight:600">Skip</button>
      </div>`;
    });
    html += '<div style="margin-top:0.7rem;text-align:center"><button type="button" id="keep-remaining" style="min-width:160px;min-height:40px;padding:0.45rem 1rem;background:var(--accent);color:#111;border:none;border-radius:6px;font-weight:700">Keep remaining</button></div>';
    html += '</div>';
    return html;
  }

  function variantBlockHtml(q) {
    if (!q || q.length < 2) return '';
    const g = findGroupFor(q);
    if (!g) return '';
    const others = otherSpellings(g, q);
    if (!others.length) return '';
    const verses = (g.verses || []).map(v => `<div style="font-size:0.85em;color:var(--text-dim);margin:0.2rem 0">${escapeHtml(v)}</div>`).join('');
    const list = others.map(sp => `<span class="variant-sp" data-sp="${escapeHtml(sp)}" style="display:inline-block;margin:0.2rem 0.4rem 0.2rem 0;padding:0.25rem 0.5rem;background:var(--accent);color:#111;border-radius:6px;font-weight:600;cursor:pointer">${escapeHtml(sp)}</span>`).join('');
    return `<div class="variant-block" style="margin:0.6rem 0;padding:0.6rem;border:1px solid var(--border);border-radius:8px;background:var(--bg-alt)">
      <p style="margin:0 0 0.4rem;font-weight:700;font-size:0.9em">Also appears as:</p>
      <div>${list}</div>
      ${verses ? '<div style="margin-top:0.4rem">' + verses + '</div>' : ''}
      <button type="button" id="remove-variant" data-gid="${escapeHtml(g.id)}" data-sp="${escapeHtml(q)}" style="margin-top:0.5rem;font-size:0.8em;padding:0.3rem 0.6rem">Remove this spelling from group</button>
    </div>`;
  }

  function renderBookList() {
    viewMode = 'books';
    selectedBookId = null;
    selectedSubjectId = null;
    const groups = groupByBook(lastResults);
    const q = input.value.trim();
    const subHtml = subjectBlockHtml();
    const refHtml = refJumpHtml();
    const varHtml = variantBlockHtml(q);
    if (!groups.length && !lastSubjects.length && !lastRefHit) {
      resultsEl.innerHTML = q.length >= 2 ? '<p style="color:var(--text-dim);padding:0.5rem 0">No matches.</p>' : '';
      return;
    }
    let wordHtml = '';
    if (groups.length) {
      wordHtml = `<p class="subject-section-label">Word in loaded KJV</p>` + groups.map(g => `
      <div class="search-book-row" data-book-id="${escapeHtml(g.bookId)}" role="button" tabindex="0">
        <span class="book-name">${escapeHtml(g.bookName)}</span>
        <span class="match-count">${g.matches.length}</span>
      </div>
    `).join('');
    } else if (q.length >= 2 && lastSubjects.length) {
      wordHtml = '<p style="color:var(--text-dim);padding:0.4rem 0 0.8rem;font-size:0.92em">No word matches in loaded books.</p>';
    }
    const discHtml = discoverVariantsHtml(q, lastResults);
    resultsEl.innerHTML = refHtml + varHtml + wordHtml + subHtml + discHtml;
    bindSubjectRows(resultsEl);
    bindVerseClicks(resultsEl);
    // Variant spelling clicks: re-search that spelling
    resultsEl.querySelectorAll('.variant-sp').forEach(el => {
      el.onclick = () => {
        input.value = el.dataset.sp;
        input.dispatchEvent(new Event('input'));
      };
    });
    const remBtn = resultsEl.querySelector('#remove-variant');
    if (remBtn) {
      remBtn.onclick = () => {
        removeSpelling(remBtn.dataset.gid, remBtn.dataset.sp);
        renderBookList();
      };
    }
    // Skip removes the row from this search only
    resultsEl.querySelectorAll('.skip-variant').forEach(btn => {
      btn.onclick = () => {
        const row = btn.closest('.var-row');
        if (row) row.remove();
        // hide Keep remaining if no rows left
        if (!resultsEl.querySelector('.var-row')) {
          const box = resultsEl.querySelector('#verified-box');
          if (box) box.remove();
        }
      };
    });
    // Keep remaining saves every row still visible
    const keepBtn = resultsEl.querySelector('#keep-remaining');
    if (keepBtn) {
      keepBtn.onclick = () => {
        const rows = resultsEl.querySelectorAll('.var-row');
        if (!rows.length) return;
        const key = q.toLowerCase().trim();
        const all = VERIFIED_VARIANTS[key] || [];
        let existing = findGroupFor(q);
        // ensure the searched name is in the group
        if (!existing) {
          addSpelling({ spelling: q, verses: [], note: 'Linked from search evidence', existingGroupId: null });
          existing = findGroupFor(q);
        }
        rows.forEach(row => {
          const idx = Number(row.dataset.idx);
          const item = all[idx];
          if (!item) return;
          addSpelling({
            spelling: item.sp,
            verses: [item.verse],
            note: 'Linked from search evidence',
            existingGroupId: existing ? existing.id : null
          });
        });
        input.dispatchEvent(new Event('input'));
      };
    }
    $$('.search-book-row[data-book-id]', resultsEl).forEach(row => {
      const go = () => {
        selectedBookId = row.dataset.bookId;
        searchSession.viewMode = 'verses';
        searchSession.selectedBookId = selectedBookId;
        persistSearchSession();
        renderVerseList();
      };
      row.onclick = go;
      row.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
  }

  function renderSubjectRefs() {
    viewMode = 'subject';
    const heading = lastSubjects.find(h => h.id === selectedSubjectId) || getSubjectHeading(selectedSubjectId);
    if (!heading) {
      renderBookList();
      return;
    }
    const note = heading.note
      ? `<p class="subject-scope-note">${escapeHtml(heading.note)}</p>`
      : '';
    const verseHtml = heading.refs.map(key => {
      const info = formatSubjectRef(key);
      const loaded = books.find(b => b.id === info.bookId);
      const snippet = loaded ? (bible.getVerseText(books, info.bookId, info.chapter, info.verse) || '') : '';
      const short = snippet.length > 90 ? snippet.slice(0, 87) + '…' : snippet;
      return `
      <div class="search-result" data-key="${escapeHtml(key)}">
        <span class="ref">${escapeHtml(info.label)}</span>
        ${escapeHtml(short)}
      </div>`;
    }).join('');
    resultsEl.innerHTML = `
      <div class="search-back-row">
        <button type="button" class="search-back-btn" id="search-back">← Back to headings</button>
      </div>
      <p style="font-size:0.9em;color:var(--text-dim);margin:0 0 0.5rem">${escapeHtml(heading.name)} · ${heading.refs.length} verse${heading.refs.length === 1 ? '' : 's'}</p>
      ${note}
      ${verseHtml}
    `;
    $('#search-back', resultsEl).onclick = () => renderBookList();
    bindVerseClicks(resultsEl);
  }

  function renderVerseList() {
    viewMode = 'verses';
    const groups = groupByBook(lastResults);
    const group = groups.find(g => g.bookId === selectedBookId);
    if (!group) {
      renderBookList();
      return;
    }
    const matcher = bible.bibleMatcher(input.value.trim());
    const verseHtml = group.matches.map(r => `
      <div class="search-result" data-key="${r.key}">
        <span class="ref">${escapeHtml(r.bookName)} ${r.chapter}:${r.verse}</span>
        ${hl.snippetHtml(r.text, matcher)}
      </div>
    `).join('');
    resultsEl.innerHTML = `
      <div class="search-back-row">
        <button type="button" class="search-back-btn" id="search-back">← Back to books</button>
      </div>
      <p style="font-size:0.9em;color:var(--text-dim);margin:0 0 0.5rem">${escapeHtml(group.bookName)} · ${group.matches.length} match${group.matches.length === 1 ? '' : 'es'}</p>
      ${verseHtml}
    `;
    $('#search-back', resultsEl).onclick = () => renderBookList();
    bindVerseClicks(resultsEl);
  }

  input.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = input.value.trim();
      lastRefHit = parseUserRef(q);
      if (q.length >= 2) {
        if (!topicsPack) {
          try { topicsPack = await storage.getTopicsPack(); } catch (_) { topicsPack = null; }
        }
        const packHits = lookupPackTopics(q, topicsPack, 8);
        const aliasHits = suggestSubjectHeadings(q);
        const seen = new Set(packHits.map((h) => (h.name || '').toLowerCase()));
        lastSubjects = packHits.concat(aliasHits.filter((h) => !seen.has((h.name || '').toLowerCase())));
      } else {
        lastSubjects = [];
      }
      if (q.length >= 2 && !lastRefHit) {
        resultsEl.innerHTML = '<p class="search-scan-status">Scanning loaded KJV…</p>';
        lastResults = await bible.searchBooks(q, books, (name, n, total) => {
          resultsEl.innerHTML = '<p class="search-scan-status">Scanning ' + escapeHtml(name) + ' (' + n + ' of ' + total + ')…</p>';
        });
      } else {
        lastResults = [];
      }
      searchSession.query = q;
      searchSession.viewMode = 'books';
      searchSession.selectedBookId = null;
      searchSession.selectedSubjectId = null;
      persistSearchSession();
      renderBookList();
    }, 220);
  };

  async function restoreLastSearch() {
    const q = (searchSession.query || '').trim();
    if (q.length < 2) return;
    input.value = q;
    if (!topicsPack) {
      try { topicsPack = await storage.getTopicsPack(); } catch (_) { topicsPack = null; }
    }
    const packHits = lookupPackTopics(q, topicsPack, 8);
    const aliasHits = suggestSubjectHeadings(q);
    const seen = new Set(packHits.map((h) => (h.name || '').toLowerCase()));
    lastSubjects = packHits.concat(aliasHits.filter((h) => !seen.has((h.name || '').toLowerCase())));
    lastRefHit = parseUserRef(q);
    lastResults = lastRefHit ? [] : await bible.searchBooks(q, books);
    if (searchSession.viewMode === 'subject' && searchSession.selectedSubjectId) {
      selectedSubjectId = searchSession.selectedSubjectId;
      renderSubjectRefs();
    } else if (searchSession.viewMode === 'verses' && searchSession.selectedBookId) {
      selectedBookId = searchSession.selectedBookId;
      renderVerseList();
    } else {
      renderBookList();
    }
  }

  setTimeout(() => {
    try { input.focus(); } catch (_) {}
    restoreLastSearch().catch(() => {});
  }, 80);
}


// ---------- Verse notes list + filter ----------

function focusedAnchorRef() {
  if (readingAnchor && (readingAnchor.label || readingAnchor.bookId)) return formatAnchorShort(readingAnchor);
  const openKeys = Array.from(openVerseToolKeys);
  const key = openKeys.length ? openKeys[openKeys.length - 1] : null;
  if (!key) return '';
  const parsed = bible.parseKey(key);
  if (!parsed || !parsed.bookId) return '';
  const book = books.find((b) => b.id === parsed.bookId);
  const name = book ? book.name : parsed.bookId;
  return name + ' ' + parsed.chapter + ':' + parsed.verse;
}

// ---------- Focused Search (term + fixed anchor verse) ----------
async function openFocusedSearch() {
  if (!(await requireAnchorLeaveOk())) return;
  recordPlace('Focused Search', 'focused-search', {});
  const cur = getNearestVerseKey();
  if (cur) trailPush(cur, 'focused-search-open');

  const overlay = showOverlay(`
    <div class="panel search-panel focused-panel">
      <div class="search-header">
        <div class="search-header-top">
          <h2 class="search-title">Focused Search</h2>
          <div class="fs-header-btns">
            <button type="button" id="fs-min" class="pill-btn" title="Minimize">Minimize</button>
            <button type="button" id="fs-clear" class="pill-btn" title="Clear and start fresh">Clear</button>
            <button type="button" class="close search-close" aria-label="Close">×</button>
          </div>
        </div>
        <div class="focused-inputs">
          <input type="search" class="search-box" id="fs-term" placeholder="Any word or phrase" autocomplete="off" aria-label="Search term">
          <input type="text" class="search-box" id="fs-anchor" placeholder="Anchor verse (ref or full text)" autocomplete="off" aria-label="Anchor verse">
          <button type="button" id="fs-go" class="pill-btn">Search</button>
          <button type="button" id="fs-mode" class="pill-btn">Mode: Focused</button>
        </div>
      </div>
      <div class="focused-body">
        <div id="fs-diag" class="fs-diag" hidden></div>
        <div id="fs-variants" class="fs-variants" hidden></div>
        <div class="fs-compare" id="fs-compare" hidden>
          <div class="fs-strip">
            <span class="fs-col-label">Anchor</span>
            <span id="fs-anchor-display"></span>
          </div>
          <div class="fs-strip">
            <span class="fs-col-label">Selected</span>
            <span id="fs-selected-display"></span>
          </div>
        </div>
        <div id="fs-results" class="search-body" tabindex="0" aria-label="Search results"></div>
        <div class="fs-footer">
          <button type="button" id="fs-more" class="pill-btn" hidden>Show more</button>
          <span id="fs-progress" class="fs-progress"></span>
        </div>
      </div>
    </div>
  `);

  const termInput = $('#fs-term', overlay);
  const anchorInput = $('#fs-anchor', overlay);
  const prefill = focusedAnchorRef();
  if (prefill) anchorInput.value = prefill;
  const goBtn = $('#fs-go', overlay);
  const modeBtn = $('#fs-mode', overlay);
  const diagEl = $('#fs-diag', overlay);
  const variantsEl = $('#fs-variants', overlay);
  const compareEl = $('#fs-compare', overlay);
  const anchorDisplay = $('#fs-anchor-display', overlay);
  const selectedDisplay = $('#fs-selected-display', overlay);
  const resultsEl = $('#fs-results', overlay);
  const moreBtn = $('#fs-more', overlay);
  const progressEl = $('#fs-progress', overlay);
  const minBtn = $('#fs-min', overlay);
  const clearBtn = $('#fs-clear', overlay);
  function updateChip() {
    if (focusedSearchSession) {
      const hasTerm = !!(termInput && (termInput.value || '').trim());
      const hasHits = !!(lastResult && ((lastResult.focused && lastResult.focused.length) || (lastResult.all && lastResult.all.length)));
      focusedSearchSession.hasResults = hasTerm && hasHits;
    }
    if (typeof updateSidebarActive === 'function') updateSidebarActive();
  }

  function minimize() {
    overlay.classList.add('is-minimized');
    overlay.style.display = 'none';
    updateChip();
  }

  function restore() {
    overlay.classList.remove('is-minimized');
    overlay.style.display = '';
    updateChip();
    try { termInput.focus(); } catch (_) {}
  }

  function clearSearch() {
    termInput.value = '';
    anchorInput.value = '';
    lastResult = null;
    mode = 'focused';
    shown = 20;
    selectedIndex = -1;
    if (focusedSearchSession) focusedSearchSession.hasResults = false;
    render();
    updateChip();
    try { termInput.focus(); } catch (_) {}
  }

  function fullClose() {
    focusedSearchSession = null;
    if (typeof updateSidebarActive === 'function') updateSidebarActive();
    const chip = document.getElementById('focused-search-chip');
    if (chip) chip.hidden = true;
    closeOverlay(overlay);
  }

  if (minBtn) minBtn.onclick = minimize;
  if (clearBtn) clearBtn.onclick = clearSearch;
  $('.search-close', overlay).onclick = fullClose;

  const fs = createFocusedSearch(books, bible);
  let lastResult = null;
  let mode = 'focused'; // 'focused' | 'all'
  let shown = 20;
  let selectedIndex = -1;

  function currentList() {
    if (!lastResult) return [];
    return mode === 'all' ? lastResult.all : lastResult.focused;
  }

  function renderCompare() {
    const list = currentList();
    const anchor = lastResult && lastResult.anchor;
    if (!anchor && selectedIndex < 0) {
      compareEl.hidden = true;
      return;
    }
    compareEl.hidden = false;
    if (anchor) {
      anchorDisplay.innerHTML = `<strong>${escapeHtml(anchor.ref)}</strong> ${escapeHtml(anchor.text)}`;
    } else {
      anchorDisplay.innerHTML = 'No anchor resolved.';
    }
    if (selectedIndex >= 0 && list[selectedIndex]) {
      const v = list[selectedIndex];
      const why = (v.reasons && v.reasons.length) ? ` <span class="fs-why">${escapeHtml(v.reasons.join(' · '))}</span>` : '';
      selectedDisplay.innerHTML = `<strong>${escapeHtml(v.ref)}</strong> ${hl.markString(v.text, focusedMatcher())}${why}`;
    } else {
      selectedDisplay.innerHTML = 'Select a result.';
    }
  }

  function render() {
    if (!lastResult) {
      resultsEl.innerHTML = '<p class="theme-note">Enter a term and optional anchor, then tap Search.</p>';
      diagEl.hidden = true;
      variantsEl.hidden = true;
      compareEl.hidden = true;
      moreBtn.hidden = true;
      progressEl.textContent = '';
      return;
    }

    const list = currentList();
    const total = lastResult.totalLoaded || 0;

    // Diagnostics
    if (lastResult.diagnostics && lastResult.diagnostics.length) {
      diagEl.hidden = false;
      diagEl.innerHTML = lastResult.diagnostics.map(d => `<div>${escapeHtml(d)}</div>`).join('');
      console.info('[FocusedSearch]', lastResult.diagnostics);
    } else {
      diagEl.hidden = true;
    }

    // Variants
    if (lastResult.variants && lastResult.variants.length) {
      variantsEl.hidden = false;
      variantsEl.innerHTML = 'Alternate spellings: ' + lastResult.variants.map(sp =>
        `<button type="button" class="fs-var" data-sp="${escapeHtml(sp)}">${escapeHtml(sp)}</button>`
      ).join(' ');
      $$('.fs-var', variantsEl).forEach(btn => {
        btn.onclick = () => {
          termInput.value = btn.getAttribute('data-sp');
          doSearch();
        };
      });
    } else {
      variantsEl.hidden = true;
    }

    renderCompare();

    if (total === 0) {
      resultsEl.innerHTML = '<p class="theme-note">No books are loaded yet. Load a testament or book first.</p>';
      moreBtn.hidden = true;
      progressEl.textContent = '';
      return;
    }

    if (!list.length) {
      resultsEl.innerHTML = '<p class="theme-note">No matches.</p>';
      moreBtn.hidden = true;
      progressEl.textContent = '';
      return;
    }

    const slice = list.slice(0, shown);
    resultsEl.innerHTML = slice.map((v, i) => `
      <div class="search-result${i === selectedIndex ? ' fs-selected' : ''}" data-idx="${i}" data-key="${escapeHtml(v.key)}" role="button" tabindex="0">
        <span class="ref">${escapeHtml(v.ref)}</span>
        <span class="snippet">${hl.snippetHtml(v.text, focusedMatcher(), { before: 70, after: 160, max: 220 })}</span>
      </div>
    `).join('');

    $$('.search-result', resultsEl).forEach(row => {
      row.onclick = () => {
        selectedIndex = Number(row.getAttribute('data-idx'));
        render();
      };
      row.ondblclick = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const key = row.getAttribute('data-key');
        if (key) {
          selectedIndex = Number(row.getAttribute('data-idx'));
          trailPush(key, 'focused');
          minimize();
          await jumpToRef(key, { highlight: focusedQuery(termInput.value), from: 'Focused Search' });
        }
      };
    });

    const hasMore = shown < list.length;
    moreBtn.hidden = !hasMore;
    moreBtn.textContent = hasMore ? `Show more (${Math.min(20, list.length - shown)} )` : 'Show more';
    progressEl.textContent = `Showing ${slice.length} of ${list.length}${mode === 'focused' ? ' (focused)' : ' (all)'}`;
    modeBtn.textContent = mode === 'focused' ? 'Mode: Focused' : 'Mode: All';
  }

  function doSearch() {
    const term = termInput.value.trim();
    const anchor = anchorInput.value.trim();
    try {
      lastResult = fs.search(term, anchor);
    } catch (err) {
      console.error('[FocusedSearch]', err);
      lastResult = { anchor: null, focused: [], all: [], term, totalLoaded: 0, variants: [], diagnostics: ['Search failed: ' + (err && err.message ? err.message : String(err))] };
    }
    mode = 'focused';
    shown = 20;
    selectedIndex = lastResult && lastResult.focused && lastResult.focused.length ? 0 : -1;
    render();
    updateChip();
  }

  goBtn.onclick = doSearch;
  termInput.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); doSearch(); } };
  anchorInput.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); doSearch(); } };
  modeBtn.onclick = () => {
    mode = mode === 'focused' ? 'all' : 'focused';
    shown = 20;
    selectedIndex = currentList().length ? 0 : -1;
    render();
  };
  moreBtn.onclick = () => {
    shown += 20;
    render();
  };

  resultsEl.addEventListener('keydown', (e) => {
    const list = currentList();
    if (!list.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIndex = Math.min(list.length - 1, selectedIndex + 1);
      if (selectedIndex >= shown) shown = selectedIndex + 1;
      render();
      const el = resultsEl.querySelector('.fs-selected');
      if (el) el.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIndex = Math.max(0, selectedIndex - 1);
      render();
      const el = resultsEl.querySelector('.fs-selected');
      if (el) el.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const v = list[selectedIndex];
      if (v && v.key) {
        trailPush(v.key, 'focused');
        minimize();
        jumpToRef(v.key, { highlight: focusedQuery(termInput.value), from: 'Focused Search' });
      }
    }
  });

  // Same matcher the search used, so the list highlights exactly what matched
  function focusedMatcher() {
    return bible.bibleMatcher(focusedQuery((lastResult && lastResult.term) || termInput.value));
  }

  focusedSearchSession = { overlay, restore, clear: clearSearch, termInput, hasResults: false };
  updateChip();

  setTimeout(() => { try { termInput.focus(); } catch (_) {} }, 80);
}


function notesReadingPlain(blocks) {
  return (blocks || []).map((b) => {
    const heading = String(b && b.heading || 'Note').trim() || 'Note';
    const body = String(b && b.body || '').replace(/\s+$/g, '');
    return body ? (heading + ' ' + body) : heading;
  }).join('\n\n').trim() + '\n';
}

/**
 * Filter boxes (Verse notes, Summary notes, Chains, Find in this note): letters inside
 * words count, and the typed text is one phrase, as these filters always matched.
 */
function filterMatcher(q) {
  const t = hl.normalizeQuery(q).replace(/"/g, '');
  return hl.createMatcher(/\s/.test(t) ? '"' + t + '"' : t, { wholeWord: false, minLength: 1 });
}

/** Mark filter hits inside an already-drawn list. Any new list screen can call this. */
function markFilterHits(container, q) {
  if (!container) return 0;
  hl.unmarkElement(container);
  const m = filterMatcher(q || '');
  return m.isEmpty ? 0 : hl.markElement(container, m, { any: true });
}

/** Focused Search: several words are one phrase unless the user quoted parts. */
function focusedQuery(term) {
  const t = hl.normalizeQuery(term);
  if (!t || t.includes('"') || !/\s/.test(t)) return t;
  return '"' + t + '"';
}

function attrEsc(str) {
  return String(str == null ? '' : str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function notesReadingHtml(blocks) {
  if (!blocks || !blocks.length) return '<p style="color:var(--text-dim)">No notes to read.</p>';
  return blocks.map((b) => {
    const heading = String(b && b.heading || 'Note').trim() || 'Note';
    const body = String(b && b.body || '').replace(/\s+$/g, '');
    const focus = b && b.focusId ? ` data-focus="${attrEsc(b.focusId)}"` : '';
    const extra = b && b.extra ? b.extra : '';
    return `<article class="note-read"${focus}><h3>${escapeHtml(heading)}</h3><p>${escapeHtml(body)}</p>${extra}</article>`;
  }).join('');
}

function scrollPanelToFocus(overlay, focusId, focusKey) {
  if (!overlay) return null;
  const panel = overlay.querySelector('.panel');
  if (!panel) return null;
  let art = null;
  if (focusId) {
    const want = String(focusId);
    art = Array.from(panel.querySelectorAll('[data-focus]')).find((el) => el.getAttribute('data-focus') === want);
  }
  if (!art && focusKey) {
    const keyBtn = Array.from(panel.querySelectorAll('[data-key]')).find((el) => el.getAttribute('data-key') === String(focusKey));
    art = keyBtn && (keyBtn.closest('.note-read') || keyBtn.closest('.note-list-row'));
  }
  if (!art) return null;
  panel.querySelectorAll('.note-return-here').forEach((el) => el.classList.remove('note-return-here'));
  art.classList.add('note-return-here');
  const panelRect = panel.getBoundingClientRect();
  const artRect = art.getBoundingClientRect();
  panel.scrollTop += artRect.top - panelRect.top - 12;
  return art;
}

let verseNotesReturn = null;

function updateNotesReturnBar() {
  const bar = document.getElementById('notes-return-bar');
  if (!bar) return;
  const btn = document.getElementById('notes-return-btn');
  if (!verseNotesReturn) {
    bar.hidden = true;
    document.body.classList.remove('notes-return-open');
    return;
  }
  bar.hidden = false;
  document.body.classList.add('notes-return-open');
  if (btn) btn.textContent = 'Back to notes · ' + (verseNotesReturn.label || 'verse notes');
  try { window.scrollTo(0, 0); } catch (_) {}
  if (typeof showChrome === 'function') showChrome();
}

function dismissVerseNotesReturn() {
  verseNotesReturn = null;
  updateNotesReturnBar();
}

async function returnToVerseNotes() {
  const place = verseNotesReturn;
  if (!place) return;
  await openNotesList(place);
  showAppStatus(place.label ? ('Back at ' + place.label) : 'Back at your notes.', 'ok');
}

function summaryNoteBody(note) {
  if (!note) return '';
  const kind = note.kind === 'book' ? 'book' : 'chapter';
  const title = String(note.title || '').trim() || 'Untitled summary';
  const ref = note.ref ? String(note.ref) : summaryRefFromTitle(title, kind);
  let body = '';
  if (Array.isArray(note.answers)) {
    const answers = kind === 'book' ? bookAnswersFromNote(note) : summaryAnswersFromNote(note, kind);
    const joined = joinSummaryText(summaryQuestionLines(kind, ref), answers);
    const legacy = String(note.legacyText || '').replace(/\s+$/g, '');
    body = legacy ? (legacy + '\n\n' + joined) : joined;
  } else {
    body = String(note.text || '').replace(/\s+$/g, '');
  }
  if (kind === 'book' && note.keyChapter) {
    const key = 'Key chapter: ' + ref + ' ' + note.keyChapter;
    body = body ? (key + '\n\n' + body) : key;
  }
  return body;
}

function summaryNoteBlocks(notes) {
  return (notes || []).map((n) => ({
    heading: String(n && n.title || 'Untitled summary').trim() || 'Untitled summary',
    body: summaryNoteBody(n)
  }));
}

function formatNoteRefLabel(key) {
  const parsed = bible.parseKey(key);
  if (!parsed || !parsed.bookId) return key || '';
  const meta = bible.CANONICAL_BOOKS.find(b => b.id === parsed.bookId);
  const name = meta ? meta.name : parsed.bookId.toUpperCase();
  return `${name} ${parsed.chapter}:${parsed.verse}`;
}

function noteCanonRank(key) {
  const parsed = bible.parseKey(key) || {};
  const idx = bible.CANONICAL_BOOKS.findIndex(b => b.id === parsed.bookId);
  const book = idx < 0 ? 999 : idx;
  return book * 100000 + (Number(parsed.chapter) || 0) * 100 + (Number(parsed.verse) || 0);
}

// Digit runs compare as numbers, so "1 Samuel 10" follows "1 Samuel 2".
function naturalCompare(a, b) {
  const as = String(a || '');
  const bs = String(b || '');
  const re = /(\d+)|(\D+)/g;
  const ap = as.match(re) || [];
  const bp = bs.match(re) || [];
  const n = Math.max(ap.length, bp.length);
  for (let i = 0; i < n; i++) {
    const x = ap[i] || '';
    const y = bp[i] || '';
    if (!x) return -1;
    if (!y) return 1;
    const xn = /^\d+$/.test(x);
    const yn = /^\d+$/.test(y);
    if (xn && yn) {
      const d = Number(x) - Number(y);
      if (d) return d;
      if (x.length !== y.length) return x.length - y.length;
    } else {
      const c = x.toLowerCase().localeCompare(y.toLowerCase());
      if (c) return c;
    }
  }
  return 0;
}

function summaryBookMatch(title) {
  const lower = String(title || '').trim().toLowerCase();
  let best = null;
  for (const meta of bible.CANONICAL_BOOKS) {
    const name = String(meta.name || '').toLowerCase();
    if (!name) continue;
    if (lower === name || lower.startsWith(name + ' ')) {
      if (!best || name.length > best.nameLen) best = { meta, nameLen: name.length };
    }
  }
  return best;
}

/** Parse a free-text title for a leading book + chapter.
 *  Returns { bookId, chapter, name } or null.
 *  Handles full canonical names and common abbreviations / singular forms.
 */
function parseChapterFromTitle(title) {
  const raw = String(title || '').trim();
  if (!raw) return null;

  // 1. Full canonical name
  const m = summaryBookMatch(raw);
  if (m && m.meta) {
    const rest = raw.slice(m.nameLen).trim();
    const chm = /^(\d+)/.exec(rest);
    if (chm) {
      const ch = Number(chm[1]);
      if (ch > 0) return { bookId: m.meta.id, chapter: ch, name: m.meta.name };
    }
  }

  // 2. Common abbreviations and singular forms (longest first)
  const aliasList = [
    ['song of solomon', 'sng'], ['song of songs', 'sng'], ['song', 'sng'],
    ['1 samuel', '1sa'], ['1 sam', '1sa'], ['1sa', '1sa'],
    ['2 samuel', '2sa'], ['2 sam', '2sa'], ['2sa', '2sa'],
    ['1 kings', '1ki'], ['1 kgs', '1ki'], ['1ki', '1ki'],
    ['2 kings', '2ki'], ['2 kgs', '2ki'], ['2ki', '2ki'],
    ['1 chronicles', '1ch'], ['1 chr', '1ch'], ['1ch', '1ch'],
    ['2 chronicles', '2ch'], ['2 chr', '2ch'], ['2ch', '2ch'],
    ['1 corinthians', '1co'], ['1 cor', '1co'], ['1co', '1co'],
    ['2 corinthians', '2co'], ['2 cor', '2co'], ['2co', '2co'],
    ['1 thessalonians', '1th'], ['1 thess', '1th'], ['1th', '1th'],
    ['2 thessalonians', '2th'], ['2 thess', '2th'], ['2th', '2th'],
    ['1 timothy', '1ti'], ['1 tim', '1ti'], ['1ti', '1ti'],
    ['2 timothy', '2ti'], ['2 tim', '2ti'], ['2ti', '2ti'],
    ['1 peter', '1pe'], ['1 pet', '1pe'], ['1pe', '1pe'],
    ['2 peter', '2pe'], ['2 pet', '2pe'], ['2pe', '2pe'],
    ['1 john', '1jn'], ['1 jn', '1jn'], ['1jn', '1jn'],
    ['2 john', '2jn'], ['2 jn', '2jn'], ['2jn', '2jn'],
    ['3 john', '3jn'], ['3 jn', '3jn'], ['3jn', '3jn'],
    ['psalms', 'psa'], ['psalm', 'psa'], ['ps', 'psa'], ['psa', 'psa'],
    ['genesis', 'gen'], ['gen', 'gen'],
    ['exodus', 'exo'], ['exo', 'exo'],
    ['leviticus', 'lev'], ['lev', 'lev'],
    ['numbers', 'num'], ['num', 'num'],
    ['deuteronomy', 'deu'], ['deut', 'deu'],
    ['joshua', 'jos'], ['josh', 'jos'],
    ['judges', 'jdg'], ['judg', 'jdg'],
    ['ruth', 'rut'],
    ['ezra', 'ezr'],
    ['nehemiah', 'neh'],
    ['esther', 'est'],
    ['job', 'job'],
    ['proverbs', 'pro'], ['prov', 'pro'],
    ['ecclesiastes', 'ecc'], ['eccl', 'ecc'],
    ['isaiah', 'isa'],
    ['jeremiah', 'jer'],
    ['lamentations', 'lam'],
    ['ezekiel', 'eze'], ['ezek', 'eze'],
    ['daniel', 'dan'],
    ['hosea', 'hos'],
    ['joel', 'joe'],
    ['amos', 'amo'],
    ['obadiah', 'oba'],
    ['jonah', 'jon'],
    ['micah', 'mic'],
    ['nahum', 'nah'],
    ['habakkuk', 'hab'],
    ['zephaniah', 'zep'],
    ['haggai', 'hag'],
    ['zechariah', 'zec'], ['zech', 'zec'],
    ['malachi', 'mal'],
    ['matthew', 'mat'], ['matt', 'mat'],
    ['mark', 'mrk'],
    ['luke', 'luk'],
    ['john', 'jhn'], ['jn', 'jhn'],
    ['acts', 'act'],
    ['romans', 'rom'],
    ['galatians', 'gal'],
    ['ephesians', 'eph'],
    ['philippians', 'php'], ['phil', 'php'],
    ['colossians', 'col'],
    ['titus', 'tit'],
    ['philemon', 'phm'],
    ['hebrews', 'heb'],
    ['james', 'jas'],
    ['jude', 'jud'],
    ['revelation', 'rev'], ['rev', 'rev']
  ];
  // longest alias first
  aliasList.sort((a, b) => b[0].length - a[0].length);
  const lower = raw.toLowerCase();
  for (const [alias, bookId] of aliasList) {
    if (lower === alias || lower.startsWith(alias + ' ') || lower.startsWith(alias + ':')) {
      const rest = raw.slice(alias.length).trim();
      const chm = /^(\d+)/.exec(rest);
      if (chm) {
        const ch = Number(chm[1]);
        if (ch > 0) {
          const meta = bible.CANONICAL_BOOKS.find(b => b.id === bookId);
          if (meta) return { bookId, chapter: ch, name: meta.name };
        }
      }
    }
  }
  return null;
}

function compareSummaryNotes(a, b) {
  const ta = String(a && a.title || '').trim();
  const tb = String(b && b.title || '').trim();
  const ma = summaryBookMatch(ta);
  const mb = summaryBookMatch(tb);
  const ia = ma ? bible.CANONICAL_BOOKS.findIndex(x => x.id === ma.meta.id) : 1000;
  const ib = mb ? bible.CANONICAL_BOOKS.findIndex(x => x.id === mb.meta.id) : 1000;
  if (ia !== ib) return ia - ib;
  const resta = ma ? ta.slice(ma.nameLen).trim() : ta;
  const restb = mb ? tb.slice(mb.nameLen).trim() : tb;
  const cha = /^(\d+)/.exec(resta);
  const chb = /^(\d+)/.exec(restb);
  const bookA = (a && a.kind === 'book') || !cha;
  const bookB = (b && b.kind === 'book') || !chb;
  if (bookA !== bookB) return bookA ? 1 : -1;
  if (cha && chb && Number(cha[1]) !== Number(chb[1])) return Number(cha[1]) - Number(chb[1]);
  return naturalCompare(ta, tb);
}


/** Chapter label for a verse key, e.g. "1 Samuel 12". */
function chapterLabelFromKey(key) {
  const parsed = bible.parseKey(key) || {};
  const meta = bible.CANONICAL_BOOKS.find(b => b.id === parsed.bookId);
  const name = meta ? meta.name : (parsed.bookId || '');
  return name && parsed.chapter ? (name + ' ' + parsed.chapter) : '';
}

/** From a verse: open verse-notes list for this chapter only, with return to this verse. */
async function openChapterNotesFromVerse(key) {
  if (!key) return;
  const chapter = chapterLabelFromKey(key);
  await openNotesList({
    filter: chapter,
    chapterOnly: true,
    fromKey: key,
    fromLabel: formatNoteRefLabel(key)
  });
}

/** From a verse: open this chapter's summary, with hop back to the verse. */
async function openChapterSummaryFromVerse(key) {
  if (!key) return;
  const title = chapterLabelFromKey(key) || chapterSummaryTitle();
  if (!title) {
    showAppStatus('Open a chapter first.', 'fail');
    return;
  }
  let list = [];
  try { list = await storage.getAllSummaryNotes(); } catch (_) { list = []; }
  const found = earliestSummaryNote(list, title);
  summaryHop = {
    title,
    from: 'verse',
    versePlace: { key, label: formatNoteRefLabel(key) },
    notesPlace: null,
    summaryPlace: null,
    listReturn: null,
    summaryId: found && found.id
  };
  openSummaryNoteEditor(found || { kind: 'chapter', title, text: '' });
}

async function openNotesList(resume) {
  recordPlace('Notes', 'notes', {});
  // resume may be a prior place object, or options: { filter, chapterOnly, fromKey, fromLabel, reading, focusId, scrollTop }
  const opts = resume && typeof resume === 'object' ? resume : {};
  const fromKey = opts.fromKey || '';
  const fromLabel = opts.fromLabel || (fromKey ? formatNoteRefLabel(fromKey) : '');
  const chapterOnly = !!opts.chapterOnly;
  const initialFilter = (opts.filter != null) ? String(opts.filter) : '';

  verseNotesReturn = null;
  updateNotesReturnBar();
  let privateNotes = [];
  let sharedNotes = [];
  try { privateNotes = await storage.getAllNotes(); } catch (_) { privateNotes = []; }
  try { sharedNotes = await storage.getAllSharedNotes(); } catch (_) { sharedNotes = []; }

  const sharedKeys = new Set();
  sharedNotes.forEach(n => (n.verseKeys || []).forEach(k => sharedKeys.add(k)));

  const items = [];
  sharedNotes.forEach(n => {
    const text = (n.text || '').trim();
    const keys = (n.verseKeys || []).filter(Boolean);
    if (!text && !keys.length) return;
    keys.sort((a, b) => noteCanonRank(a) - noteCanonRank(b));
    items.push({
      kind: 'shared',
      id: n.id,
      openKey: keys[0] || '',
      keys,
      labels: keys.map(formatNoteRefLabel),
      range: String(n.range || ''),
      text
    });
  });
  privateNotes.forEach(n => {
    const text = (n.text || '').trim();
    if (!text || !n.key || sharedKeys.has(n.key)) return;
    items.push({
      kind: 'private',
      id: n.key,
      openKey: n.key,
      keys: [n.key],
      labels: [formatNoteRefLabel(n.key)],
      range: String(n.range || ''),
      text
    });
  });
  items.sort((a, b) => noteCanonRank(a.openKey) - noteCanonRank(b.openKey));

  const listTitle = chapterOnly && (initialFilter || fromKey)
    ? ('Chapter notes · ' + (initialFilter || chapterLabelFromKey(fromKey) || 'this chapter'))
    : 'Verse notes';
  const hintExtra = chapterOnly
    ? 'Showing this chapter only. Clear the filter to see all notes. Tap a row to open that verse and edit its note.'
    : 'Tap a row to open that verse and its note. Filter matches the note text and the reference.';

  const overlay = showOverlay(`
    <div class="panel trail-panel">
      <div class="search-header-top">
        <h2 class="search-title" style="margin:0">${escapeHtml(listTitle)}</h2>
        <button type="button" class="close search-close" aria-label="Close">×</button>
      </div>
      ${fromKey ? `<button type="button" id="notes-back-verse" class="hop-gold" style="width:100%;margin:0.45rem 0 0.35rem;min-height:52px;background:#f4c430;color:#111;font-weight:800">Back to verse · ${escapeHtml(fromLabel || formatNoteRefLabel(fromKey))}</button>` : ''}
      <input id="note-filter" class="search-box" type="search" placeholder="Filter notes" autocomplete="off" style="margin:0.5rem 0 0.4rem">
      <p id="notes-hint" style="color:var(--text-dim);font-size:0.92em;margin:0.2rem 0 0.55rem">
        ${hintExtra}
        Read, Copy, and Print use the notes on screen, in verse order, with a blank line between notes.
        Open a verse, then Back to notes returns to this same place.
      </p>
      <button type="button" id="notes-read" style="width:100%;min-height:52px">Read these notes</button>
      <button type="button" id="notes-print" style="width:100%;margin-top:0.45rem;min-height:52px">Print these notes</button>
      <button type="button" id="notes-copy" style="width:100%;margin-top:0.45rem;min-height:52px">Copy these notes</button>
      <button type="button" id="notes-summary" class="hop-gold" style="width:100%;margin:0.45rem 0 0.7rem;min-height:52px;background:#f4c430;color:#111;font-weight:800">Chapter summary</button>
      <div id="notes-list"></div>
    </div>
  `);
  $('.search-close', overlay).onclick = () => closeOverlay(overlay);
  const backVerseBtn = $('#notes-back-verse', overlay);
  if (backVerseBtn && fromKey) {
    backVerseBtn.onclick = async () => {
      closeOverlay(overlay);
      await jumpToRef(fromKey);
    };
  }
  const summaryBtn = $('#notes-summary', overlay);
  const el = $('#notes-list', overlay);
  const filterBox = $('#note-filter', overlay);
  if (filterBox && initialFilter) filterBox.value = initialFilter;

  function snippet(text) {
    const one = String(text || '').replace(/\s+/g, ' ').trim();
    if (one.length <= 140) return one;
    return one.slice(0, 137) + '…';
  }

  function matches(item, q) {
    if (!q) return true;
    const hay = (item.text + ' ' + item.labels.join(' ') + ' ' + item.keys.join(' ')).toLowerCase();
    return hay.includes(q);
  }

  async function leaveForVerse(key, focusId, stayReading) {
    if (!key) return;
    const panel = overlay.querySelector('.panel');
    verseNotesReturn = {
      filter: (filterBox && filterBox.value) || '',
      reading: !!stayReading,
      focusId: focusId || '',
      focusKey: key,
      label: formatNoteRefLabel(key),
      scrollTop: panel ? panel.scrollTop || 0 : 0,
      fromKey: fromKey || '',
      fromLabel: fromLabel || '',
      chapterOnly: chapterOnly
    };
    updateNotesReturnBar();
    closeOverlay(overlay);
    await jumpToRef(key);
  }

  async function openHit(item) {
    const key = item.openKey;
    if (!key) return;
    await leaveForVerse(key, item.id, reading);
    setTimeout(() => openNote(key), 120);
  }

  let reading = false;

  function renderList() {
    // After the list is drawn (whichever way this returns), mark what the filter matched
    Promise.resolve().then(() => markFilterHits(el, filterBox && filterBox.value));
    const q = ((filterBox && filterBox.value) || '').trim().toLowerCase();
    const shown = items.filter(it => matches(it, q));
    if (!items.length) {
      el.innerHTML = '<p style="color:var(--text-dim)">None yet. Open a verse and tap Note.</p>';
      return;
    }
    if (!shown.length) {
      el.innerHTML = '<p style="color:var(--text-dim)">No note matches</p><button type="button" id="note-filter-clear">Clear</button>';
      const clr = $('#note-filter-clear', overlay);
      if (clr) clr.onclick = () => { filterBox.value = ''; renderList(); };
      return;
    }
    if (reading) {
      el.innerHTML = notesReadingHtml(shown.map((it) => {
        const keys = (it.keys && it.keys.length) ? it.keys : (it.openKey ? [it.openKey] : []);
        const editKey = it.openKey || (keys[0] || '');
        const extra = (editKey
          ? `<button type="button" class="note-edit-here" data-key="${attrEsc(editKey)}" data-focus="${attrEsc(it.id)}">Edit this note</button>`
          : '') + keys.map((k) => `<button type="button" class="note-open-verse" data-key="${attrEsc(k)}" data-focus="${attrEsc(it.id)}">Open ${escapeHtml(formatNoteRefLabel(k))}</button>`).join('');
        return {
          heading: (it.labels && it.labels.length) ? it.labels.join(', ') : 'Note',
          body: String(it.text || '').replace(/\s+$/g, ''),
          focusId: it.id,
          extra
        };
      }));
      $$('.note-edit-here', overlay).forEach((btn) => {
        btn.onclick = async () => {
          const k = btn.getAttribute('data-key');
          if (!k) return;
          // Stay in notes context: after save/cancel, return to this list place
          const panel = overlay.querySelector('.panel');
          verseNotesReturn = {
            filter: (filterBox && filterBox.value) || '',
            reading: true,
            focusId: btn.getAttribute('data-focus') || '',
            focusKey: k,
            label: formatNoteRefLabel(k),
            scrollTop: panel ? panel.scrollTop || 0 : 0,
            fromKey: fromKey || '',
            fromLabel: fromLabel || '',
            chapterOnly: chapterOnly
          };
          updateNotesReturnBar();
          closeOverlay(overlay);
          await openNote(k);
        };
      });
      $$('.note-open-verse', overlay).forEach((btn) => {
        btn.onclick = () => leaveForVerse(btn.getAttribute('data-key'), btn.getAttribute('data-focus'), true);
      });
      paintSummaryButton();
      return;
    }
    el.innerHTML = shown.map((it, i) => `
      <button type="button" class="xref-item note-list-row" data-idx="${i}" data-focus="${attrEsc(it.id)}" style="width:100%;text-align:left;margin-bottom:0.45rem;min-height:52px">
        <strong>${escapeHtml(it.labels.join(', ') || 'Note')}</strong>
        <span class="note-sect" data-key="${attrEsc(it.openKey || '')}"></span>
        ${it.kind === 'shared' ? '<div class="trail-src">Shared note</div>' : ''}
        <div class="trail-src">${escapeHtml(snippet(it.text) || '(empty)')}</div>
      </button>
    `).join('');
    $$('.note-list-row', overlay).forEach(btn => {
      btn.onclick = () => openHit(shown[Number(btn.dataset.idx)]);
    });
    // Fill section labels on notes list
    overlay.querySelectorAll('.note-sect').forEach(async (span) => {
      const key = span.dataset.key;
      if (!key) return;
      const p = bible.parseKey(key);
      if (!p) return;
      const rec = await getStructureRec(p.bookId + '.' + p.chapter).catch(() => null);
      const s = rec && rec.structure;
      const el = sectionForVerse(s, p.verse);
      if (el) {
        span.innerHTML = ' <button type="button" class="note-sect-jump" data-key="' + attrEsc(key) + '" style="margin-left:0.4rem;font-size:0.85rem;padding:0.15rem 0.4rem">' + escapeHtml(el.label) + '</button>';
        const jb = span.querySelector('.note-sect-jump');
        if (jb) jb.onclick = async (e) => {
          e.stopPropagation();
          closeOverlay(overlay);
          await jumpToRef(key);
          setTimeout(() => {
            openChapterStudyFromVerse(key);
          }, 200);
        };
      }
    });
    paintSummaryButton();
  }

  function shownNotes() {
    const q = ((filterBox && filterBox.value) || '').trim().toLowerCase();
    return items.filter(it => matches(it, q));
  }

  function notesPlain(shown) {
    return notesReadingPlain(shown.map((it) => {
      const p = bible.parseKey(it.openKey || (it.keys && it.keys[0]) || '');
      const rangeLabel = it.range && p
        ? fullRangeLabel(p.bookId, p.chapter, it.range)
        : ((it.labels && it.labels.length) ? it.labels.join(', ') : 'Note');
      return {
        heading: rangeLabel,
        body: String(it.text || '').replace(/\s+$/g, '')
      };
    }));
  }

  function chapterFromKey(key) {
    const parsed = bible.parseKey(key) || {};
    const meta = bible.CANONICAL_BOOKS.find(b => b.id === parsed.bookId);
    const name = meta ? meta.name : (parsed.bookId || '');
    return name && parsed.chapter ? (name + ' ' + parsed.chapter) : '';
  }

  function chapterOnScreen(shown) {
    const chapters = [];
    (shown || []).forEach((it) => {
      (it.keys || []).forEach((k) => {
        const label = chapterFromKey(k);
        if (label && chapters.indexOf(label) < 0) chapters.push(label);
      });
    });
    if (chapters.length === 1) return chapters[0];
    const panel = overlay.querySelector('.panel');
    const arts = Array.from(overlay.querySelectorAll('.note-read, .note-list-row'));
    if (panel && arts.length) {
      const sticky = overlay.querySelector('.hop-gold');
      const edge = sticky ? sticky.getBoundingClientRect().bottom : (panel.getBoundingClientRect().top + 12);
      const visible = arts.find((el) => el.getBoundingClientRect().bottom > edge + 8) || arts[0];
      const keyBtn = visible.querySelector('[data-key]');
      if (keyBtn) {
        const fromKey = chapterFromKey(keyBtn.getAttribute('data-key'));
        if (fromKey) return fromKey;
      }
      const head = visible.querySelector('h3') || visible.querySelector('strong');
      const text = head ? String(head.textContent || '').trim() : '';
      const cut = text.replace(/:\d+.*$/, '').trim();
      if (cut) return cut;
    }
    return '';
  }

  function captureNotesPlace() {
    const panel = overlay.querySelector('.panel');
    const arts = Array.from(overlay.querySelectorAll('.note-read, .note-list-row'));
    let focusId = '';
    let focusKey = '';
    if (panel && arts.length) {
      const sticky = overlay.querySelector('.hop-gold');
      const edge = sticky ? sticky.getBoundingClientRect().bottom : (panel.getBoundingClientRect().top + 12);
      const visible = arts.find((el) => el.getBoundingClientRect().bottom > edge + 8) || arts[0];
      focusId = visible.getAttribute('data-focus') || '';
      const keyBtn = visible.querySelector('[data-key]');
      focusKey = keyBtn ? (keyBtn.getAttribute('data-key') || '') : '';
    }
    return {
      filter: (filterBox && filterBox.value) || '',
      reading: !!reading,
      focusId,
      focusKey,
      label: focusKey ? formatNoteRefLabel(focusKey) : (chapterOnScreen(shownNotes()) || 'verse notes'),
      scrollTop: panel ? panel.scrollTop || 0 : 0
    };
  }

  function paintSummaryButton() {
    if (!summaryBtn) return;
    const title = chapterOnScreen(shownNotes());
    const hopTitle = summaryHop && summaryHop.title;
    const labelTitle = title || hopTitle || '';
    if (!labelTitle) {
      summaryBtn.hidden = true;
      return;
    }
    summaryBtn.hidden = false;
    const returning = hopTitle && (!title || hopTitle.toLowerCase() === title.toLowerCase());
    summaryBtn.textContent = returning
      ? ('Back to chapter summary · ' + hopTitle)
      : ('Chapter summary · ' + labelTitle);
  }

  async function openSummaryFromNotes() {
    const title = chapterOnScreen(shownNotes()) || (summaryHop && summaryHop.title) || '';
    if (!title) {
      showAppStatus('Filter to one chapter first.', 'fail');
      return;
    }
    const notesPlace = (summaryBtn && summaryBtn._place) || captureNotesPlace();
    const same = summaryHop && String(summaryHop.title || '').toLowerCase() === title.toLowerCase();
    const listReturn = same && summaryHop.listReturn ? summaryHop.listReturn : null;
    const summaryPlace = same ? summaryHop.summaryPlace : null;
    summaryHop = {
      title,
      from: same ? (summaryHop.from || 'notes') : 'notes',
      notesPlace,
      summaryPlace,
      listReturn,
      versePlace: same ? summaryHop.versePlace : null,
      summaryId: same ? summaryHop.summaryId : null
    };
    closeOverlay(overlay);
    if (summaryHop.from === 'summary-list' && listReturn && !summaryPlace) {
      await openSummaryNotesList(listReturn);
      return;
    }
    await openChapterSummaryAt(title, summaryPlace);
  }

  function notesTitle(shown) {
    const chapters = [];
    shown.forEach((it) => {
      (it.keys || []).forEach((k) => {
        const parsed = bible.parseKey(k) || {};
        const meta = bible.CANONICAL_BOOKS.find(b => b.id === parsed.bookId);
        const name = meta ? meta.name : (parsed.bookId || '');
        const label = name && parsed.chapter ? (name + ' ' + parsed.chapter) : '';
        if (label && chapters.indexOf(label) < 0) chapters.push(label);
      });
    });
    if (chapters.length === 1) return chapters[0];
    const q = ((filterBox && filterBox.value) || '').trim();
    return q || 'Verse notes';
  }

  async function copyShown() {
    const shown = shownNotes();
    if (!shown.length) {
      showAppStatus('No notes to copy.', 'fail');
      return;
    }
    const ok = await copyText(notesPlain(shown));
    showAppStatus(ok ? ('Copied ' + shown.length + (shown.length === 1 ? ' note.' : ' notes.')) : 'Could not copy.', ok ? 'ok' : 'fail');
  }

  function printShown() {
    const shown = shownNotes();
    if (!shown.length) {
      showAppStatus('No notes to print.', 'fail');
      return;
    }
    printStudyPage({
      title: notesTitle(shown),
      kind: 'Verse notes',
      blocks: shown.map((it) => ({
        heading: (it.labels && it.labels.length) ? it.labels.join(', ') : 'Note',
        body: String(it.text || '').replace(/\s+$/g, '')
      }))
    });
  }

  const readBtn = $('#notes-read', overlay);
  const printBtn = $('#notes-print', overlay);
  const copyBtn = $('#notes-copy', overlay);
  const hint = $('#notes-hint', overlay);
  if (readBtn) readBtn.onclick = () => {
    reading = !reading;
    readBtn.textContent = reading ? 'Back to list' : 'Read these notes';
    if (hint) {
      hint.textContent = reading
        ? 'Reading the notes on screen, in verse order. A blank line separates each note. Open goes to that verse. Back to notes returns here.'
        : 'Tap a row to open that verse and its note. Filter matches the note text and the reference. Read, Copy, and Print use the notes on screen, in verse order, with a blank line between notes. Open a verse, then Back to notes returns to this same place.';
    }
    renderList();
  };
  if (printBtn) printBtn.onclick = printShown;
  if (copyBtn) copyBtn.onclick = copyShown;
  if (filterBox) filterBox.oninput = renderList;
  if (resume && resume.filter && filterBox) filterBox.value = resume.filter;
  if (resume && resume.reading) {
    reading = true;
    if (readBtn) readBtn.textContent = 'Back to list';
    if (hint) hint.textContent = 'Reading the notes on screen, in verse order. A blank line separates each note. Open goes to that verse. Back to notes returns here.';
  }
  renderList();
  function landNotes() {
    if (!resume) return;
    const panel = overlay.querySelector('.panel');
    if (panel && typeof resume.scrollTop === 'number') panel.scrollTop = resume.scrollTop;
    if (resume.focusId || resume.focusKey) {
      if (typeof resume.scrollTop === 'number') {
        const want = String(resume.focusId || '');
        let art = want ? Array.from(overlay.querySelectorAll('[data-focus]')).find((el) => el.getAttribute('data-focus') === want) : null;
        if (!art && resume.focusKey) {
          const keyBtn = Array.from(overlay.querySelectorAll('[data-key]')).find((el) => el.getAttribute('data-key') === String(resume.focusKey));
          art = keyBtn && (keyBtn.closest('.note-read') || keyBtn.closest('.note-list-row'));
        }
        overlay.querySelectorAll('.note-return-here').forEach((el) => el.classList.remove('note-return-here'));
        if (art) art.classList.add('note-return-here');
      } else {
        scrollPanelToFocus(overlay, resume.focusId, resume.focusKey);
      }
    }
  }
  if (resume && (resume.focusId || resume.focusKey || typeof resume.scrollTop === 'number')) {
    setTimeout(landNotes, 30);
    setTimeout(landNotes, 180);
    setTimeout(landNotes, 420);
  } else {
    setTimeout(() => filterBox && filterBox.focus(), 80);
  }
  if (summaryBtn) {
    summaryBtn.addEventListener('pointerdown', () => {
      summaryBtn._place = captureNotesPlace();
    }, true);
    summaryBtn.onclick = () => openSummaryFromNotes();
  }
  paintSummaryButton();
}


const SUMMARY_CHAPTER_QS = [
  'What is the key verse in this chapter?',
  'What happened before the key?',
  'What happened after the key?',
  'What is still unresolved?'
];
const SUMMARY_BOOK_QS = [
  'Which chapter is the key chapter, and why?',
  'What do the chapter summaries before it say?',
  'What do the chapter summaries after it say?',
  'What is the message of this book, stated from those summaries?',
  'Who needs to read this book, and why?'
];
const SUMMARY_BOOK_Q = SUMMARY_BOOK_QS[4];

function summaryQuestionsHtml() {
  const lines = SUMMARY_CHAPTER_QS.map((q, i) => `<li>${escapeHtml(q)}</li>`).join('');
  const bookLines = SUMMARY_BOOK_QS.map((q) => `<li>${escapeHtml(q)}</li>`).join('');
  return `<div class="summary-qs">
    <p><strong>Chapter note — these four</strong></p>
    <ol>${lines}</ol>
    <p><strong>Book summary — Menu → Book summary. These five, after the chapter summaries are read in order</strong></p>
    <ol>${bookLines}</ol>
  </div>`;
}

let minimizedSummary = null;
let summaryHop = null;

function updateSummaryChip() {
  // Floating chip removed. Highlight the sidebar Chapter notes button when a summary is minimized.
  updateSidebarActive();
}

function summaryRefFromTitle(title, kind) {
  const t = String(title || '').trim();
  if (!t) return '';
  if (kind === 'book') {
    const m = summaryBookMatch(t);
    if (m && m.meta && m.meta.name) return m.meta.name;
    return t.replace(/\s+\d+$/, '').trim() || t;
  }
  return t;
}

function summaryQuestionLines(kind, ref) {
  const qs = kind === 'book' ? SUMMARY_BOOK_QS.slice() : SUMMARY_CHAPTER_QS.slice();
  const r = String(ref || '').trim();
  return qs.map(q => (r ? (r + ' — ' + q) : q));
}

function summaryAnswersFromNote(note, kind) {
  const n = kind === 'book' ? SUMMARY_BOOK_QS.length : SUMMARY_CHAPTER_QS.length;
  const src = note && Array.isArray(note.answers) ? note.answers : [];
  const out = [];
  for (let i = 0; i < n; i++) out.push(src[i] == null ? '' : String(src[i]));
  return out;
}

/** Recover answers that were saved only in the joined summary text. */
function answersFromSummaryText(text, lines) {
  const out = lines.map(() => '');
  const src = String(text || '');
  if (!src.trim()) return out;
  const markers = lines.map((line, i) => ({ i, line: String(line || '') })).filter(m => m.line);
  if (!markers.length) return out;
  for (let m = 0; m < markers.length; m++) {
    const start = src.indexOf(markers[m].line);
    if (start < 0) continue;
    const after = start + markers[m].line.length;
    const next = m + 1 < markers.length ? src.indexOf(markers[m + 1].line, after) : -1;
    const chunk = (next >= 0 ? src.slice(after, next) : src.slice(after)).replace(/^\s+/, '').replace(/\s+$/, '');
    if (chunk) out[markers[m].i] = chunk;
  }
  return out;
}

function joinSummaryText(lines, answers) {
  const parts = [];
  for (let i = 0; i < lines.length; i++) {
    const a = String(answers[i] || '').replace(/\s+$/g, '');
    parts.push(a ? (lines[i] + '\n' + a) : lines[i]);
  }
  return parts.join('\n\n');
}

function caretLineTop(el) {
  if (!el) return 0;
  const style = getComputedStyle(el);
  const line = parseFloat(style.lineHeight) || 24;
  const pad = parseFloat(style.paddingTop) || 0;
  const value = String(el.value || '').slice(0, el.selectionStart || 0);
  const lines = value.split('\n').length;
  return el.getBoundingClientRect().top + pad + Math.max(0, lines - 1) * line;
}

/** Grow a note box without letting the browser yank the caret to the top of the panel. */
function studyScrollHost(el) {
  if (!el || !el.closest) return null;
  return el.closest('.cs-scroll') || el.closest('.panel');
}

function growSummaryBox(el) {
  if (!el) return;
  // These boxes use a stable max-height + internal scroll. Do not grow/reset them
  // or the caret and scroll position jump.
  if (el.id === 'gn-text' || (el.classList && (el.classList.contains('cs-answer') || el.classList.contains('cs-note')))) return;
  const host = studyScrollHost(el);
  const prev = host ? host.scrollTop : 0;
  const topBefore = el.getBoundingClientRect().top;
  el.style.overflowY = 'hidden';
  el.style.height = 'auto';
  let next = Math.max(120, (el.scrollHeight || 0) + 8);
  // Cap so the box stays usable; switch to internal scroll only if content is very long.
  // Chapter-study summary boxes get a higher cap so selection is not fighting an inner scroll.
  const isCsAnswer = el.classList && el.classList.contains('cs-answer');
  const maxH = isCsAnswer
    ? Math.min(window.innerHeight * 0.62, 720)
    : Math.min(window.innerHeight * 0.38, 420);
  if (next > maxH) {
    next = maxH;
    el.style.overflowY = 'auto';
  } else {
    el.style.overflowY = 'hidden';
  }
  el.style.height = next + 'px';
  el.scrollTop = 0;
  if (host) {
    const delta = el.getBoundingClientRect().top - topBefore;
    host.scrollTop = prev + delta;
  }
  // For chapter study boxes, do not fight the scroll position while the user is typing.
  // The pin happens on focus and keyboard resize only.
  if (!(host && host.classList && host.classList.contains('cs-scroll'))) {
    keepCaretComfortable(el);
  }
  const locked = host ? host.scrollTop : 0;
  requestAnimationFrame(() => {
    if (!host || document.activeElement !== el) return;
    if (!(host.classList && host.classList.contains('cs-scroll'))) {
      host.scrollTop = locked;
      keepCaretComfortable(el);
    }
  });
}

/** Keep the typing line in the visible area, below any sticky gold hop button. Never pin it to the top. */
function keepCaretComfortable(el) {
  const host = studyScrollHost(el);
  if (!host || !el) return;
  const inChapterStudy = host.classList && host.classList.contains('cs-scroll');
  const sticky = inChapterStudy ? null : host.querySelector('.hop-gold');
  const stickyH = sticky ? sticky.getBoundingClientRect().height : 0;
  const hostRect = host.getBoundingClientRect();
  // Use visualViewport so the caret stays above the on-screen keyboard
  let visibleBottom = window.innerHeight;
  if (window.visualViewport) {
    visibleBottom = window.visualViewport.offsetTop + window.visualViewport.height;
  }
  const topLimit = hostRect.top + stickyH + 16;
  const bottomLimit = Math.min(hostRect.bottom, visibleBottom) - 48;
  const line = parseFloat(getComputedStyle(el).lineHeight) || 24;
  const caret = caretLineTop(el);
  if (caret + line > bottomLimit) host.scrollTop += (caret + line) - bottomLimit;
  else if (caret < topLimit) host.scrollTop -= topLimit - caret;
}

/** Keep the caret visible above the keyboard while editing chapter-study notes/summary. */

/** While the user is dragging to select text inside a chapter-study box,
 *  stop parent scroll and settle loops so the selection gesture is not stolen. */
function pauseChapterStudySettleWhileSelecting(box) {
  // Intentionally a no-op.
  // Previous version locked the scroll host overflow and set touch-action:none
  // on pointerdown. That interrupted native text selection and copy gestures
  // inside the chapter-summary answer boxes (especially on touch devices).
  // Do not re-enable host locking while the user is interacting with these textareas.
  if (box) box._csSelectPause = true;
}

/** Scroll the host so the bottom of the focused box (and the caret) stays visible. */
function revealChapterStudyBoxBottom(box) {
  if (!box || box._csSelecting) return;
  const host = box.closest('.cs-scroll');
  if (!host) return;
  const vv = window.visualViewport;
  const visibleBottom = vv ? (vv.offsetTop + vv.height) : window.innerHeight;
  const hostRect = host.getBoundingClientRect();
  const boxRect = box.getBoundingClientRect();
  // Keep a small margin under the box so the bottom edge and caret are not cut off
  const margin = 16;
  const availBottom = Math.min(hostRect.bottom, visibleBottom) - margin;
  if (boxRect.bottom > availBottom) {
    host.scrollTop += (boxRect.bottom - availBottom);
  } else if (boxRect.top < hostRect.top + 8) {
    // Box is partly above the host; bring its top into view without hiding the bottom
    host.scrollTop -= (hostRect.top + 8 - boxRect.top);
  }
}

/** Gently correct position a few times after focus so the browser cannot hide the bottom. */
function settleChapterStudyBox(box) {
  // Disabled: repeated reveal calls caused the fast up-down jump.
  // Native textarea scrolling + one-time scrollIntoView on focus is enough.
  return;
}

function attachChapterStudyKeyboardFix(box) {
  if (!box || box._csKbFix) return;
  box._csKbFix = true;
  // Gentle one-time bring-into-view on focus only. No repeated adjustments,
  // no visualViewport fighting — that was the source of the fast up-down motion.
  box.addEventListener('focus', () => {
    setTimeout(() => {
      if (document.activeElement !== box) return;
      try {
        box.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      } catch (_) {
        box.scrollIntoView({ block: 'nearest' });
      }
    }, 50);
  });
}


// ---------- Note dash guard (v6.99.36) ----------
// Reverses unwanted device/keyboard rewrites of bare "v" + digits into dashed form
// (e.g. v15 → v1-5) inside free-text note fields. Intentional dashes are left alone.
function isNoteDashGuardField(el) {
  if (!el || el.tagName !== 'TEXTAREA') return false;
  return el.id === 'note-text' || el.id === 'chain-note' || el.id === 'sn-legacy' || el.id === 'gn-text' ||
    (el.classList && (el.classList.contains('sn-answer') || el.classList.contains('cs-note')));
}

function guardNoteVNumberDash(el, ev) {
  if (!el || el._vGuardBusy) return;
  const cur = String(el.value || '');
  const prev = el._vGuardPrev;
  el._vGuardPrev = cur;
  if (prev == null || prev === cur) return;

  if (!el._vGuardOnce) el._vGuardOnce = new Set();
  for (const c of [...el._vGuardOnce]) {
    if (prev.indexOf(c) === -1 && cur.indexOf(c) === -1) el._vGuardOnce.delete(c);
  }

  const inputType = ev && ev.inputType ? ev.inputType : '';
  const isReplacement = /replacement|composition|fromComposition/i.test(inputType);

  const re = /v(\d)-(\d+)/gi;
  const matches = [];
  const seen = new Set();
  let m;
  while ((m = re.exec(cur)) !== null) {
    const full = m[0];
    if (seen.has(full)) continue;
    seen.add(full);
    matches.push({ full: full, concat: full.charAt(0) + m[1] + m[2] });
  }
  if (!matches.length) return;

  let fixed = cur;
  const toMark = [];
  for (const item of matches) {
    if (el._vGuardOnce.has(item.concat)) continue;
    // Reverse if undashed form was present, or if this looks like a system replacement
    // that introduced the dash (covers keyboard rewriting "v15" or completing "v1-" -> "v1-6").
    if (prev.indexOf(item.concat) !== -1 || isReplacement) {
      fixed = fixed.split(item.full).join(item.concat);
      toMark.push(item.concat);
    }
  }
  if (!toMark.length || fixed === cur) return;

  el._vGuardBusy = true;
  const pos = typeof el.selectionStart === 'number' ? el.selectionStart : fixed.length;
  el.value = fixed;
  const dashesBefore = (cur.slice(0, pos).match(/v\d-\d+/gi) || []).length;
  const nextPos = Math.max(0, Math.min(fixed.length, pos - dashesBefore));
  try { el.setSelectionRange(nextPos, nextPos); } catch (_) {}
  el._vGuardPrev = fixed;
  for (const c of toMark) el._vGuardOnce.add(c);
  el._vGuardBusy = false;
}

function installTypingScrollGuard() {
  if (installTypingScrollGuard.done) return;
  installTypingScrollGuard.done = true;
  document.addEventListener('focusin', (ev) => {
    const el = ev.target;
    if (!isNoteDashGuardField(el)) return;
    el._vGuardPrev = String(el.value || '');
  }, true);
  document.addEventListener('input', (ev) => {
    const el = ev.target;
    if (!el || el.tagName !== 'TEXTAREA') return;
    if (!el.closest('#overlay-root, .overlay, body')) return;
    if (isNoteDashGuardField(el)) guardNoteVNumberDash(el, ev);
    const grow = el.classList.contains('sn-answer') || el.id === 'sn-legacy' || el.id === 'note-text' || el.id === 'chain-note';
    if (!grow) return;
    growSummaryBox(el);
  }, true);
}

function readSummaryAnswerBoxes(overlay, n) {
  const boxes = overlay.querySelectorAll('textarea.sn-answer');
  const out = [];
  for (let i = 0; i < n; i++) out.push(boxes[i] ? (boxes[i].value || '') : '');
  return out;
}

function renderSummaryAnswerBoxes(overlay, kind, ref, answers) {
  const host = $('#sn-answers', overlay);
  if (!host) return;
  const lines = summaryQuestionLines(kind, ref);
  host.innerHTML = lines.map((line, i) => `
    <p class="sn-q-label">${escapeHtml(line)}</p>
    <textarea class="note-input sn-answer" data-idx="${i}" placeholder="Answer. No length limit." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">${escapeHtml(answers[i] || '')}</textarea>
    <button type="button" class="sn-copy-answer" data-idx="${i}" style="width:100%;margin:0.1rem 0 0.5rem;min-height:40px;font-size:0.95rem">Copy this answer</button>
  `).join('');
  host.querySelectorAll('textarea.sn-answer').forEach(el => {
    el.addEventListener('keydown', (e) => e.stopPropagation());
    el.addEventListener('keyup', (e) => e.stopPropagation());
    el.addEventListener('input', (e) => {
      e.stopPropagation();
      growSummaryBox(el);
    });
    growSummaryBox(el);
  });
  host.querySelectorAll('button.sn-copy-answer').forEach((btn) => {
    btn.onclick = async () => {
      const i = Number(btn.dataset.idx);
      const box = host.querySelector('textarea.sn-answer[data-idx="' + i + '"]');
      const text = box ? String(box.value || '') : '';
      if (!text.trim()) {
        showAppStatus('Nothing to copy.', 'fail');
        return;
      }
      try {
        const ok = await copyText(text);
        showAppStatus(ok ? 'Copied this answer.' : 'Could not copy.', ok ? 'ok' : 'fail');
      } catch (_) {
        showAppStatus('Could not copy this answer.', 'fail');
      }
    };
  });
}

function refreshSummaryLabels(overlay) {
  const title = ($('#sn-title', overlay).value || '').trim();
  const kind = ($('#sn-kind', overlay).value || 'chapter') === 'book' ? 'book' : 'chapter';
  const lines = summaryQuestionLines(kind, summaryRefFromTitle(title, kind));
  overlay.querySelectorAll('.sn-q-label').forEach((el, i) => {
    if (lines[i]) el.textContent = lines[i];
  });
}

function chapterTitleFromKey(key) {
  const parsed = bible.parseKey(key) || {};
  const meta = bible.CANONICAL_BOOKS.find((b) => b.id === parsed.bookId);
  const name = meta ? meta.name : '';
  return name && parsed.chapter ? (name + ' ' + parsed.chapter) : '';
}

function captureVerseNotePlace(overlay, key) {
  const box = $('#note-text', overlay);
  const panel = overlay.querySelector('.panel');
  return {
    key,
    label: formatNoteRefLabel(key),
    start: box ? box.selectionStart || 0 : 0,
    end: box ? box.selectionEnd || 0 : 0,
    scroll: box ? box.scrollTop || 0 : 0,
    panelScroll: panel ? panel.scrollTop || 0 : 0
  };
}

function restoreVerseNotePlace(overlay, place) {
  if (!overlay || !place) return;
  const box = $('#note-text', overlay);
  const panel = overlay.querySelector('.panel');
  if (!box) return;
  try { box.focus({ preventScroll: true }); } catch (_) { box.focus(); }
  const max = box.value.length;
  const start = Math.max(0, Math.min(Number(place.start) || 0, max));
  const end = Math.max(start, Math.min(Number(place.end) || start, max));
  try { box.setSelectionRange(start, end); } catch (_) {}
  box.scrollTop = Number(place.scroll) || 0;
  if (panel) panel.scrollTop = Number(place.panelScroll) || 0;
}

function visibleSummaryBox(overlay) {
  const panel = overlay && overlay.querySelector('.panel');
  const boxes = Array.from(overlay.querySelectorAll('textarea.sn-answer'));
  if (!panel || !boxes.length) return 0;
  const sticky = overlay.querySelector('.hop-gold');
  const edge = sticky ? sticky.getBoundingClientRect().bottom : panel.getBoundingClientRect().top;
  const hit = boxes.find((el) => el.getBoundingClientRect().bottom > edge + 8);
  return hit ? boxes.indexOf(hit) : 0;
}

function captureSummaryPlace(overlay) {
  const title = $('#sn-title', overlay);
  const panel = overlay.querySelector('.panel');
  const active = document.activeElement;
  const boxes = Array.from(overlay.querySelectorAll('textarea.sn-answer'));
  const seen = visibleSummaryBox(overlay);
  const remembered = overlay._summaryCursor;
  const place = {
    field: 'answer',
    box: remembered && remembered.box >= 0 ? remembered.box : seen,
    start: remembered ? (remembered.start || 0) : 0,
    end: remembered ? (remembered.end || 0) : 0,
    scroll: remembered ? (remembered.scroll || 0) : 0,
    titleStart: title ? title.selectionStart || 0 : 0,
    titleEnd: title ? title.selectionEnd || 0 : 0,
    panelScroll: panel ? panel.scrollTop || 0 : 0
  };
  if (active === title) {
    place.field = 'title';
    return place;
  }
  const idx = boxes.indexOf(active);
  if (idx >= 0) {
    place.field = 'answer';
    place.box = idx;
    place.start = active.selectionStart || 0;
    place.end = active.selectionEnd || 0;
    place.scroll = active.scrollTop || 0;
  }
  return place;
}

function restoreSummaryPlace(overlay, place) {
  if (!overlay || !place) return;
  const title = $('#sn-title', overlay);
  const panel = overlay.querySelector('.panel');
  const boxes = Array.from(overlay.querySelectorAll('textarea.sn-answer'));
  overlay.querySelectorAll('.sn-return-here').forEach((el) => el.classList.remove('sn-return-here'));
  if (place.field === 'title' && title) {
    try { title.focus({ preventScroll: true }); } catch (_) { title.focus(); }
    const tMax = title.value.length;
    const tStart = Math.max(0, Math.min(Number(place.titleStart) || 0, tMax));
    const tEnd = Math.max(tStart, Math.min(Number(place.titleEnd) || tStart, tMax));
    try { title.setSelectionRange(tStart, tEnd); } catch (_) {}
    title.classList.add('sn-return-here');
  } else if (boxes.length) {
    const idx = Math.max(0, Math.min(Number(place.box) || 0, boxes.length - 1));
    const note = boxes[idx];
    try { note.focus({ preventScroll: true }); } catch (_) { note.focus(); }
    const max = note.value.length;
    const start = Math.max(0, Math.min(Number(place.start) || 0, max));
    const end = Math.max(start, Math.min(Number(place.end) || start, max));
    try { note.setSelectionRange(start, end); } catch (_) {}
    note.scrollTop = Number(place.scroll) || 0;
    note.classList.add('sn-return-here');
    const label = overlay.querySelectorAll('.sn-q-label')[idx];
    if (label) label.classList.add('sn-return-here');
    if (panel) {
      const sticky = overlay.querySelector('.hop-gold');
      const gap = sticky ? (sticky.getBoundingClientRect().height + 12) : 12;
      const panelRect = panel.getBoundingClientRect();
      const noteRect = note.getBoundingClientRect();
      panel.scrollTop += noteRect.top - panelRect.top - gap;
    }
    return;
  }
  if (panel) panel.scrollTop = Number(place.panelScroll) || 0;
}

function reopenMinimizedSummary() {
  if (!minimizedSummary) return;
  const note = minimizedSummary;
  minimizedSummary = null;
  updateSummaryChip();
  if (note.kind === 'book') openBookSummary(note);
  else openSummaryNoteEditor(note);
}

function chapterSummaryTitle() {
  const book = books.find((b) => b.id === currentBookId);
  if (!book || !currentChapter) return '';
  return book.name + ' ' + currentChapter;
}

function earliestSummaryNote(list, title) {
  const wanted = String(title || '').trim().toLowerCase();
  const hits = (list || []).filter((n) => n && n.kind !== 'book' && String(n.title || '').trim().toLowerCase() === wanted);
  hits.sort((a, b) => {
    const ta = Date.parse(a.createdAt || '') || 0;
    const tb = Date.parse(b.createdAt || '') || 0;
    if (ta !== tb) return ta - tb;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
  return hits[0] || null;
}

/** Prefer the note with the most non-empty answers, then most recently updated. */
function fullestSummaryNote(list, title) {
  const wanted = String(title || '').trim().toLowerCase();
  const hits = (list || []).filter((n) => n && n.kind !== 'book' && String(n.title || '').trim().toLowerCase() === wanted);
  if (!hits.length) return null;
  function score(n) {
    const ans = Array.isArray(n.answers) ? n.answers : [];
    let filled = 0;
    for (const a of ans) if (String(a || '').trim()) filled++;
    const updated = Date.parse(n.updatedAt || n.createdAt || '') || 0;
    return { filled, updated };
  }
  hits.sort((a, b) => {
    const sa = score(a), sb = score(b);
    if (sa.filled !== sb.filled) return sb.filled - sa.filled;
    if (sa.updated !== sb.updated) return sb.updated - sa.updated;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
  return hits[0];
}

async function openChapterSummaryAt(title, place) {
  const wanted = String(title || '').trim();
  if (!wanted) {
    showAppStatus('Open a chapter first.', 'fail');
    return;
  }
  let list = [];
  try { list = await storage.getAllSummaryNotes(); } catch (_) { list = []; }
  const found = earliestSummaryNote(list, wanted);
  const note = Object.assign({}, found || { kind: 'chapter', title: wanted, text: '' }, {
    title: (found && found.title) || wanted,
    _place: place || null,
    _fromNotes: true
  });
  openSummaryNoteEditor(note);
}

function verseOnScreenKey() {
  const main = document.getElementById('main');
  if (!main) return '';
  const verses = Array.from(main.querySelectorAll('.verse'));
  if (!verses.length) return '';
  const edge = main.getBoundingClientRect().top + 8;
  const hit = verses.find((el) => el.getBoundingClientRect().bottom > edge + 24) || verses[0];
  return hit.dataset.key || '';
}

function applyVerseNoteIndicator(key, on) {
  const verse = document.getElementById('v-' + String(key || '').replace(/\./g, '-'));
  if (!verse) return;
  const noteBtn = verse.querySelector('.verse-actions button[data-act="note"]');
  if (noteBtn) noteBtn.classList.toggle('has-content', !!on);
  const dots = verse.querySelector('.verse-dots');
  if (!dots) return;
  let pill = dots.querySelector('.verse-dot.note');
  if (on && !pill) {
    pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'verse-dot note';
    pill.dataset.act = 'note';
    pill.dataset.key = key;
    pill.title = 'Note';
    pill.textContent = 'Note';
    const xref = dots.querySelector('.verse-dot.xref');
    const chain = dots.querySelector('.verse-dot.chain');
    dots.insertBefore(pill, xref || chain || null);
  } else if (!on && pill) {
    pill.remove();
  }
}

async function paintVerseNoteState(key) {
  if (!key) return;
  let on = false;
  try {
    const rec = await storage.getNoteRecord(key);
    const shared = await storage.findSharedNoteForVerse(key);
    const recOn = !!(rec && (String(rec.text || '').trim() || (Array.isArray(rec.imageIds) && rec.imageIds.length)));
    const sharedOn = !!(shared && (String(shared.text || shared.body || shared.note || '').trim() || (Array.isArray(shared.imageIds) && shared.imageIds.length)));
    on = recOn || sharedOn;
  } catch (_) {}
  applyVerseNoteIndicator(key, on);
}

async function openChapterSummary() {
  recordPlace('Chapter study', 'chapter-study', {});
  const title = chapterSummaryTitle();
  if (!title) {
    showAppStatus('Open a chapter first.', 'fail');
    return;
  }
  let list = [];
  try { list = await storage.getAllSummaryNotes(); } catch (_) { list = []; }
  const found = earliestSummaryNote(list, title);
  if (found && minimizedSummary && minimizedSummary.id === found.id) {
    reopenMinimizedSummary();
    return;
  }
  const key = verseOnScreenKey();
  summaryHop = {
    title,
    from: 'reading',
    versePlace: key ? { key, label: formatNoteRefLabel(key) } : null,
    notesPlace: null,
    summaryPlace: null,
    listReturn: null,
    summaryId: found && found.id
  };
  openSummaryNoteEditor(found || { kind: 'chapter', title, text: '' });
}


function gnDraftKey(id) {
  return 'kjv-gn-draft:' + (id || 'new');
}
function loadGnDraft(id) {
  try {
    const raw = localStorage.getItem(gnDraftKey(id));
    return raw ? JSON.parse(raw) : null;
  } catch (_) { return null; }
}
function saveGnDraft(id, data) {
  try {
    const key = gnDraftKey(id);
    const title = String((data && data.title) || '').trim();
    const text = String((data && data.text) || '');
    if (title || text.trim()) localStorage.setItem(key, JSON.stringify({ title, text, ts: Date.now() }));
    else localStorage.removeItem(key);
  } catch (_) {}
}
function clearGnDraft(id) {
  try { localStorage.removeItem(gnDraftKey(id)); } catch (_) {}
}
function snDraftKey(id) {
  return 'kjv-sn-draft:' + (id || 'new');
}
function loadSnDraft(id) {
  try {
    const raw = localStorage.getItem(snDraftKey(id));
    return raw ? JSON.parse(raw) : null;
  } catch (_) { return null; }
}
function saveSnDraft(id, data) {
  try {
    const key = snDraftKey(id);
    const title = String((data && data.title) || '').trim();
    const answers = Array.isArray(data && data.answers) ? data.answers : [];
    const legacy = String((data && data.legacyText) || '');
    const has = title || legacy.trim() || answers.some(a => String(a || '').trim());
    if (has) localStorage.setItem(key, JSON.stringify({ title, answers, legacyText: legacy, ts: Date.now() }));
    else localStorage.removeItem(key);
  } catch (_) {}
}
function clearSnDraft(id) {
  try { localStorage.removeItem(snDraftKey(id)); } catch (_) {}
}
function wireDraftListeners(els, persist, overlay) {
  const list = (els || []).filter(Boolean);
  let disposed = false;
  let timer = null;
  const safePersist = () => { if (!disposed) persist(); };
  const debounced = () => {
    if (disposed) return;
    clearTimeout(timer);
    timer = setTimeout(safePersist, 350);
  };
  list.forEach(el => {
    el.addEventListener('input', debounced);
    el.addEventListener('blur', safePersist);
  });
  const onVis = () => { if (document.visibilityState === 'hidden') safePersist(); };
  const onUnload = () => safePersist();
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('beforeunload', onUnload);
  function dispose() {
    if (disposed) return;
    disposed = true;
    clearTimeout(timer);
    timer = null;
    list.forEach(el => {
      el.removeEventListener('input', debounced);
      el.removeEventListener('blur', safePersist);
    });
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('beforeunload', onUnload);
  }
  const closeBtn = overlay && overlay.querySelector('.close');
  if (closeBtn) {
    const prev = closeBtn.onclick;
    closeBtn.onclick = (e) => {
      safePersist();
      dispose();
      if (typeof prev === 'function') prev(e);
    };
  }
  return dispose;
}

function openSummaryNoteEditor(existing) {
  if (existing && existing.kind === 'book') {
    openBookSummary(existing);
    return;
  }
  const isNew = !existing || !existing.id;
  const kind = 'chapter';
  const snId = existing && existing.id ? existing.id : null;
  const snDraft = loadSnDraft(snId);
  let titleValue = existing && existing.title ? existing.title : (chapterSummaryTitle() || '');
  if (snDraft && snDraft.title) titleValue = snDraft.title;
  let legacyText = (!isNew && !Array.isArray(existing.answers))
    ? String(existing.text || '')
    : String((existing && existing.legacyText) || '');
  if (snDraft && typeof snDraft.legacyText === 'string') legacyText = snDraft.legacyText;
  const showLegacy = !!String(legacyText).trim();
  const snDraftNote = (snDraft && (snDraft.title || (Array.isArray(snDraft.answers) && snDraft.answers.some(a => String(a || '').trim())) || String(snDraft.legacyText || '').trim()))
    ? '<p class="theme-note" style="margin:0 0 0.4rem">Restored unsaved chapter summary draft.</p>'
    : '';
  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">${isNew ? 'New summary note' : 'Edit summary note'}</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      ${snDraftNote}
      <label style="display:block;font-size:0.9em;color:var(--text-dim);margin-bottom:0.3rem">Title</label>
      <input type="text" id="sn-title" class="search-box" placeholder="1 Samuel 12" value="${escapeHtml(titleValue)}" autocomplete="off" style="margin-bottom:0.35rem">
      <p style="margin:0 0 0.4rem;color:var(--text-dim);font-size:0.88em">Question lines are locked. Type only in the box under the question you are on. No length limit.</p>
      <button type="button" id="sn-verse-notes" class="hop-gold" style="width:100%;margin:0 0 0.45rem;min-height:52px;background:#f4c430;color:#111;font-weight:800">Verse notes · ${escapeHtml(titleValue || 'this chapter')}</button>
      ${existing && existing._fromNotes ? `<button type="button" id="sn-back-notes" class="hop-gold" style="width:100%;margin:0 0 0.45rem;min-height:52px;background:#f4c430;color:#111;font-weight:800">${escapeHtml((summaryHop && summaryHop.from === 'verse' && summaryHop.versePlace && summaryHop.versePlace.label) ? ('Back to ' + summaryHop.versePlace.label) : 'Back to verse notes')}</button>` : ''}
      ${showLegacy ? `<label class="sn-legacy-label" for="sn-legacy">Earlier single note — left as one box</label>
      <textarea class="note-input" id="sn-legacy">${escapeHtml(legacyText)}</textarea>` : ''}
      <div id="sn-answers"></div>
      <div id="sn-images" class="sn-images" style="margin-top:1rem">
        <p class="sn-q-label">Images</p>
        <p style="margin:0 0 0.4rem;color:var(--text-dim);font-size:0.88em">Add one image, write its description, then add another if you need it.</p>
        <div id="sn-img-list"></div>
        <label class="note-add-image" style="display:inline-block;margin-top:0.4rem">Add image<input type="file" id="sn-img-file" accept="image/*" hidden></label>
      </div>
      <button type="button" id="sn-min" style="width:100%;margin-top:1rem;min-height:52px;background:var(--accent);color:#111;font-weight:600">Minimize</button>
      <button type="button" id="sn-save" style="width:100%;margin-top:0.45rem;min-height:52px">Save</button>
      <button type="button" id="sn-print" style="width:100%;margin-top:0.45rem;min-height:52px">Print</button>
      <button type="button" id="sn-copy" style="width:100%;margin-top:0.45rem;min-height:52px">Copy</button>
      ${isNew ? '' : '<button type="button" id="sn-delete" style="width:100%;margin-top:0.45rem;min-height:48px;color:var(--danger)">Delete note</button>'}
      <button type="button" id="sn-cancel" style="width:100%;margin-top:0.45rem;min-height:48px">Cancel</button>
    </div>
  `);
  const close = () => closeOverlay(overlay);
  function leaveSummaryEditor(reopenList) {
    const back = existing && existing._readReturn;
    closeOverlay(overlay);
    if (back) openSummaryNotesList(back);
    else if (reopenList) openSummaryNotesList();
  }
  $('.close', overlay).onclick = () => leaveSummaryEditor(false);
  $('#sn-cancel', overlay).onclick = () => leaveSummaryEditor(false);
  const answerCache = {
    chapter: (snDraft && Array.isArray(snDraft.answers)) ? snDraft.answers.slice() : summaryAnswersFromNote(existing, 'chapter'),
    book: summaryAnswersFromNote(existing, 'book')
  };
  let paintedKind = kind;
  function currentKind() {
    return 'chapter';
  }
  const summaryImages = Array.isArray(existing && existing.chapterImages)
    ? existing.chapterImages.map((im) => ({ id: String(im.id || ''), explanation: String(im.explanation || '') })).filter((im) => im.id)
    : [];
  async function paintSummaryImages() {
    const listEl = $('#sn-img-list', overlay);
    if (!listEl) return;
    if (!summaryImages.length) {
      listEl.innerHTML = '<p class="theme-note">No images for this chapter yet.</p>';
      return;
    }
    listEl.innerHTML = summaryImages.map((im, i) =>
      '<article class="img-card">' +
        '<p class="img-card-n">Image ' + (i + 1) + '</p>' +
        '<button type="button" class="img-card-open" data-src-id="' + escapeHtml(im.id) + '" aria-label="Open image ' + (i + 1) + ' full size">' +
          '<img class="img-card-pic" alt="Image ' + (i + 1) + '" data-src-id="' + escapeHtml(im.id) + '">' +
          '<span class="img-card-hint">Tap for full size</span>' +
        '</button>' +
        '<label class="img-card-label">Description</label>' +
        '<textarea class="img-card-text sn-img-exp" data-i="' + i + '" rows="5" placeholder="What does this image show?"></textarea>' +
        '<button type="button" class="img-card-remove sn-img-del" data-i="' + i + '">Remove this image</button>' +
      '</article>'
    ).join('');
    listEl.querySelectorAll('.sn-img-exp').forEach((box) => {
      const i = Number(box.dataset.i);
      box.value = summaryImages[i] ? (summaryImages[i].explanation || '') : '';
    });
    for (const img of listEl.querySelectorAll('img[data-src-id]')) {
      const url = await noteImageObjectUrl(img.getAttribute('data-src-id'));
      if (url) img.src = url;
    }
    listEl.querySelectorAll('.img-card-open').forEach((btn) => {
      btn.onclick = async () => {
        const url = await noteImageObjectUrl(btn.getAttribute('data-src-id'));
        openNoteImageViewer(url, 'Image');
      };
    });
    listEl.querySelectorAll('.sn-img-exp').forEach((box) => {
      box.addEventListener('input', () => {
        const i = Number(box.dataset.i);
        if (summaryImages[i]) summaryImages[i].explanation = box.value;
      });
    });
    listEl.querySelectorAll('.sn-img-del').forEach((btn) => {
      btn.onclick = async () => {
        const i = Number(btn.dataset.i);
        const removed = summaryImages.splice(i, 1)[0];
        if (removed && removed.id) {
          try { await storage.deleteNoteImage(removed.id); } catch (_) {}
          try { revokeNoteImageUrl(removed.id); } catch (_) {}
        }
        await paintSummaryImages();
      };
    });
  }
  const imgFile = $('#sn-img-file', overlay);
  if (imgFile) {
    imgFile.onchange = async () => {
      const file = imgFile.files && imgFile.files[0];
      imgFile.value = '';
      if (!file) return;
      if (!String(file.type || '').startsWith('image/')) {
        alert('Please choose an image.');
        return;
      }
      try {
        const rec = await storage.saveNoteImage(file);
        summaryImages.push({ id: rec.id, explanation: '' });
        await paintSummaryImages();
      } catch (_) {
        alert('Could not save that image.');
      }
    };
  }
  paintSummaryImages();
  function paintAnswers() {
    const k = currentKind();
    const title = ($('#sn-title', overlay).value || '').trim();
    renderSummaryAnswerBoxes(overlay, k, summaryRefFromTitle(title, k), answerCache[k] || []);
    paintedKind = k;
  }
  $('#sn-title', overlay).oninput = () => refreshSummaryLabels(overlay);
  paintAnswers();
  function persistSnDraft() {
    const title = ($('#sn-title', overlay).value || '').trim();
    const answers = Array.from(overlay.querySelectorAll('textarea.sn-answer')).map(el => el.value || '');
    const legacyEl = $('#sn-legacy', overlay);
    saveSnDraft(snId, { title, answers, legacyText: legacyEl ? (legacyEl.value || '') : legacyText });
  }
  const disposeSnDraft = wireDraftListeners(
    [$('#sn-title', overlay), $('#sn-legacy', overlay)].concat(Array.from(overlay.querySelectorAll('textarea.sn-answer'))),
    persistSnDraft,
    overlay
  ) || (() => {});
  function sealSnDraft(clearDraft) {
    if (!clearDraft) persistSnDraft();
    disposeSnDraft();
    if (clearDraft) clearSnDraft(snId);
  }
  $('#sn-cancel', overlay).onclick = () => {
    sealSnDraft(false);
    leaveSummaryEditor(false);
  };
  function rememberSummaryCursor(el) {
    if (!el || !el.classList || !el.classList.contains('sn-answer')) return;
    const boxes = Array.from(overlay.querySelectorAll('textarea.sn-answer'));
    overlay._summaryCursor = {
      box: boxes.indexOf(el),
      start: el.selectionStart || 0,
      end: el.selectionEnd || 0,
      scroll: el.scrollTop || 0
    };
  }
  overlay.addEventListener('focusin', (ev) => rememberSummaryCursor(ev.target));
  overlay.addEventListener('keyup', (ev) => rememberSummaryCursor(ev.target));
  overlay.addEventListener('pointerup', (ev) => rememberSummaryCursor(ev.target));
  function liveChapterPage() {
    const title = ($('#sn-title', overlay).value || '').trim() || chapterSummaryTitle() || 'Chapter summary';
    const answers = readSummaryAnswerBoxes(overlay, SUMMARY_CHAPTER_QS.length);
    const legacyEl = $('#sn-legacy', overlay);
    return {
      title,
      kind: 'Chapter summary',
      blocks: summaryBlocksFromAnswers(title, SUMMARY_CHAPTER_QS, answers, legacyEl ? legacyEl.value : legacyText)
    };
  }
  $('#sn-print', overlay).onclick = () => printStudyPage(liveChapterPage());
  $('#sn-copy', overlay).onclick = () => copyStudyPage(liveChapterPage());
  async function readSummaryFields() {
    const title = ($('#sn-title', overlay).value || '').trim() || 'Untitled summary';
    const picked = currentKind();
    const ref = summaryRefFromTitle(title, picked);
    const lines = summaryQuestionLines(picked, ref);
    const answers = readSummaryAnswerBoxes(overlay, lines.length);
    const legacyEl = $('#sn-legacy', overlay);
    const keptLegacy = legacyEl ? (legacyEl.value || '') : legacyText;
    const joined = joinSummaryText(lines, answers);
    const text = String(keptLegacy || '').trim()
      ? (String(keptLegacy).replace(/\s+$/g, '') + '\n\n' + joined)
      : joined;
    const chapterImages = (summaryImages || []).map((im) => ({
      id: String(im.id || ''),
      explanation: String(im.explanation || '')
    })).filter((im) => im.id);
    return storage.saveSummaryNote({
      id: existing && existing.id,
      kind: picked,
      title,
      ref,
      answers,
      legacyText: keptLegacy,
      text,
      createdAt: existing && existing.createdAt,
      chapterImages
    });
  }
  const verseNotesBtn = $('#sn-verse-notes', overlay);
  if (verseNotesBtn) {
    verseNotesBtn.addEventListener('pointerdown', () => {
      verseNotesBtn._place = captureSummaryPlace(overlay);
    }, true);
    verseNotesBtn.onclick = async () => {
      const place = verseNotesBtn._place || captureSummaryPlace(overlay);
      let saved = null;
      try { saved = await readSummaryFields(); }
      catch (_) { alert('Could not save the summary note.'); return; }
      const title = (saved && saved.title) || ($('#sn-title', overlay).value || '').trim();
      if (!title) {
        showAppStatus('Add a chapter title first.', 'fail');
        return;
      }
      const same = summaryHop && String(summaryHop.title || '').toLowerCase() === title.toLowerCase();
      const priorNotes = same ? summaryHop.notesPlace : null;
      const versePlace = same ? summaryHop.versePlace : null;
      summaryHop = {
        title,
        from: versePlace && versePlace.key ? 'verse' : 'summary',
        summaryPlace: place,
        notesPlace: priorNotes,
        versePlace,
        listReturn: null,
        summaryId: saved && saved.id
      };
      closeOverlay(overlay);
      if (versePlace && versePlace.key) {
        const parsed = bible.parseKey(versePlace.key);
        if (parsed && parsed.bookId) {
          await renderChapter(parsed.bookId, parsed.chapter, { scrollToKey: versePlace.key });
          return;
        }
      }
      await openNotesList({
        filter: title,
        reading: true,
        focusId: priorNotes && priorNotes.focusId,
        focusKey: priorNotes && priorNotes.focusKey,
        scrollTop: priorNotes ? priorNotes.scrollTop : undefined
      });
    };
  }
  const backNotes = $('#sn-back-notes', overlay);
  if (backNotes) backNotes.onclick = async () => {
    const place = captureSummaryPlace(overlay);
    let saved = null;
    try { saved = await readSummaryFields(); }
    catch (_) { alert('Could not save the summary note.'); return; }
    const title = (saved && saved.title) || (summaryHop && summaryHop.title) || '';
    const fromVerse = summaryHop && summaryHop.from === 'verse' && summaryHop.versePlace && summaryHop.versePlace.key;
    const versePlace = fromVerse ? summaryHop.versePlace : null;
    const notesPlace = summaryHop && summaryHop.notesPlace;
    summaryHop = {
      title,
      from: fromVerse ? 'verse' : 'list',
      versePlace,
      notesPlace: notesPlace || null,
      summaryPlace: place,
      summaryId: saved && saved.id
    };
    closeOverlay(overlay);
    if (versePlace) await openNote(versePlace.key, versePlace);
    else if (notesPlace) await openNotesList(notesPlace);
    else openNotesList();
  };
  const minBtn = $('#sn-min', overlay);
  minBtn.addEventListener('pointerdown', () => {
    minBtn._place = captureSummaryPlace(overlay);
  }, true);
  minBtn.onclick = async () => {
    try {
      const place = minBtn._place || captureSummaryPlace(overlay);
      minimizedSummary = await readSummaryFields();
      if (minimizedSummary) minimizedSummary._place = place;
      updateSummaryChip();
      close();
    } catch (_) {
      alert('Could not save the summary note.');
    }
  };
  $('#sn-save', overlay).onclick = async () => {
    try {
      await readSummaryFields();
      sealSnDraft(true);
      if (minimizedSummary && existing && minimizedSummary.id === existing.id) {
        minimizedSummary = null;
        updateSummaryChip();
      }
      leaveSummaryEditor(true);
    } catch (_) {
      alert('Could not save the summary note.');
    }
  };
  const del = $('#sn-delete', overlay);
  if (del) {
    del.onclick = async () => {
      if (!confirm('Delete this summary note?')) return;
      try { await storage.deleteSummaryNote(existing.id); } catch (_) {}
      sealSnDraft(true);
      leaveSummaryEditor(true);
    };
  }
  setTimeout(() => {
    if (existing && existing._place) {
      restoreSummaryPlace(overlay, existing._place);
      setTimeout(() => restoreSummaryPlace(overlay, existing._place), 90);
      setTimeout(() => restoreSummaryPlace(overlay, existing._place), 280);
      return;
    }
    const first = overlay.querySelector('textarea.sn-answer');
    const title = $('#sn-title', overlay);
    if (title && !String(title.value || '').trim()) {
      title.focus();
      return;
    }
    if (first) first.focus();
  }, 60);
}


function bookAnswersFromNote(note) {
  const out = summaryAnswersFromNote(note, 'book');
  if (note && Array.isArray(note.answers) && note.answers.length === 1 && !note.keyChapter) {
    out[4] = String(note.answers[0] || '');
    out[0] = '';
  }
  return out;
}

function chapterNotesForBook(notes, bookName) {
  const map = new Map();
  (notes || []).forEach((n) => {
    if (!n || n.kind === 'book') return;
    const title = String(n.title || '').trim();
    const m = summaryBookMatch(title);
    if (!m || !m.meta || m.meta.name !== bookName) return;
    const rest = title.slice(m.nameLen).trim();
    const ch = /^(\d+)/.exec(rest);
    if (ch) map.set(Number(ch[1]), n);
  });
  return map;
}

function chapterNumbersForBook(book) {
  const nums = (book && book.chapters || []).map((c) => Number(c.number)).filter((n) => n > 0);
  nums.sort((a, b) => a - b);
  return nums;
}

function formatChapterSummaryBlock(note, ref) {
  if (!note) return '<p class="trail-src">Not written.</p>';
  if (Array.isArray(note.answers)) {
    return SUMMARY_CHAPTER_QS.map((q, i) => {
      const a = String(note.answers[i] || '').trim();
      return `<p class="sn-q-label">${escapeHtml(ref + ' — ' + q)}</p><p class="book-src-answer">${escapeHtml(a || '—')}</p>`;
    }).join('');
  }
  const text = String(note.text || '').trim();
  return `<p class="book-src-answer">${escapeHtml(text || '—')}</p>`;
}

async function openBookSummary(existing) {
  let book = null;
  if (existing && existing.title) {
    const m = summaryBookMatch(existing.title);
    if (m && m.meta) book = books.find((b) => b.id === m.meta.id) || { id: m.meta.id, name: m.meta.name, chapters: [] };
  }
  if (!book && currentBookId) book = books.find((b) => b.id === currentBookId) || null;
  if (!book) {
    openBookSummaryPicker();
    return;
  }
  let list = [];
  try { list = await storage.getAllSummaryNotes(); } catch (_) { list = []; }
  let found = (existing && existing.id)
    ? (list.find((n) => n && n.id === existing.id) || existing)
    : list.find((n) => n && n.kind === 'book' && summaryBookMatch(n.title) && summaryBookMatch(n.title).meta.id === book.id);
  if (found && existing && (existing._place || existing._readReturn)) found = Object.assign({}, found, { _place: existing._place, _readReturn: existing._readReturn });
  if (found && minimizedSummary && minimizedSummary.id === found.id && !(existing && existing._place)) {
    reopenMinimizedSummary();
    return;
  }
  openBookSummaryEditor(book, found || null, list);
}

function openBookSummaryPicker() {
  const loaded = (books || []).slice();
  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">Book summary</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      <p style="color:var(--text-dim)">Open a book first, or choose a loaded book.</p>
      <div id="bs-pick"></div>
    </div>
  `);
  $('.close', overlay).onclick = () => closeOverlay(overlay);
  const host = $('#bs-pick', overlay);
  if (!loaded.length) {
    host.innerHTML = '<p>No book is loaded.</p>';
    return;
  }
  host.innerHTML = loaded.map((b) => `<button type="button" class="xref-item bs-pick" data-id="${escapeHtml(b.id)}" style="width:100%;text-align:left;margin-bottom:0.45rem;min-height:52px">${escapeHtml(b.name)}</button>`).join('');
  $$('.bs-pick', overlay).forEach((btn) => {
    btn.onclick = () => {
      const chosen = loaded.find((b) => b.id === btn.dataset.id);
      closeOverlay(overlay);
      if (chosen) openBookSummary({ kind: 'book', title: chosen.name });
    };
  });
}

function openBookSummaryEditor(book, existing, allNotes) {
  const bookName = book.name;
  const isNew = !existing || !existing.id;
  const byChapter = chapterNotesForBook(allNotes, bookName);
  const numbers = chapterNumbersForBook(book);
  if (!numbers.length) {
    byChapter.forEach((_, n) => { if (!numbers.includes(n)) numbers.push(n); });
    numbers.sort((a, b) => a - b);
  }
  const answers = bookAnswersFromNote(existing);
  let keyChapter = existing && existing.keyChapter ? Number(existing.keyChapter) : 0;
  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">Book summary</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      <p class="sn-q-label" style="margin-top:0">${escapeHtml(bookName)}</p>
      <p style="margin:0 0 0.4rem;color:var(--text-dim);font-size:0.88em">Read the chapter summaries in order. Question lines are locked. Type only in the box under the question you are on. No length limit.</p>
      <p id="bs-key" class="book-key-line"></p>
      <div class="book-src" id="bs-src"></div>
      <div id="sn-answers"></div>
      <button type="button" id="sn-min" style="width:100%;margin-top:1rem;min-height:52px;background:var(--accent);color:#111;font-weight:600">Minimize</button>
      <button type="button" id="sn-save" style="width:100%;margin-top:0.45rem;min-height:52px">Save</button>
      <button type="button" id="bs-print" style="width:100%;margin-top:0.45rem;min-height:52px">Print book summary</button>
      <button type="button" id="bs-copy" style="width:100%;margin-top:0.45rem;min-height:52px">Copy book summary</button>
      <button type="button" id="bs-set-print" style="width:100%;margin-top:0.45rem;min-height:52px">Print chapter summaries</button>
      <button type="button" id="bs-set-copy" style="width:100%;margin-top:0.45rem;min-height:52px">Copy chapter summaries</button>
      ${isNew ? '' : '<button type="button" id="sn-delete" style="width:100%;margin-top:0.45rem;min-height:48px;color:var(--danger)">Delete note</button>'}
      <button type="button" id="sn-cancel" style="width:100%;margin-top:0.45rem;min-height:48px">Cancel</button>
    </div>
  `);
  const close = () => closeOverlay(overlay);
  function leaveBookEditor(reopenList) {
    const back = existing && existing._readReturn;
    closeOverlay(overlay);
    if (back) openSummaryNotesList(back);
    else if (reopenList) openSummaryNotesList();
  }
  $('.close', overlay).onclick = () => leaveBookEditor(false);
  $('#sn-cancel', overlay).onclick = () => leaveBookEditor(false);
  function paintKey() {
    const el = $('#bs-key', overlay);
    if (!el) return;
    el.textContent = keyChapter ? ('Key chapter: ' + bookName + ' ' + keyChapter) : 'Key chapter: not chosen';
  }
  function paintSource() {
    const host = $('#bs-src', overlay);
    if (!host) return;
    const openCh = new Set(Array.from(host.querySelectorAll('.book-src-body:not([hidden])')).map((el) => el.dataset.ch));
    const rows = numbers.length ? numbers : [];
    if (!rows.length) {
      host.innerHTML = '<p class="trail-src">No chapters loaded for this book.</p>';
      return;
    }
    host.innerHTML = rows.map((n) => {
      const note = byChapter.get(n) || null;
      const ref = bookName + ' ' + n;
      const state = note ? 'Summary written' : 'Not written';
      const marked = keyChapter === n ? ' key' : '';
      return `<section class="book-src-row${marked}">
        <button type="button" class="book-src-open" data-ch="${n}">${escapeHtml(ref)} — ${state}</button>
        <button type="button" class="book-src-key" data-ch="${n}">${keyChapter === n ? 'Key chapter' : 'Use as key chapter'}</button>
        <div class="book-src-body" data-ch="${n}" ${openCh.has(String(n)) ? "" : "hidden"}>${formatChapterSummaryBlock(note, ref)}</div>
      </section>`;
    }).join('');
    $$('.book-src-open', overlay).forEach((btn) => {
      btn.onclick = () => {
        const body = overlay.querySelector('.book-src-body[data-ch="' + btn.dataset.ch + '"]');
        if (body) body.hidden = !body.hidden;
      };
    });
    $$('.book-src-key', overlay).forEach((btn) => {
      btn.onclick = () => {
        keyChapter = Number(btn.dataset.ch) || 0;
        paintKey();
        paintSource();
      };
    });
  }
  paintKey();
  paintSource();
  renderSummaryAnswerBoxes(overlay, 'book', bookName, answers);
  function liveBookPage() {
    const boxed = readSummaryAnswerBoxes(overlay, SUMMARY_BOOK_QS.length);
    const blocks = [];
    if (keyChapter) blocks.push({ heading: 'Key chapter', body: bookName + ' ' + keyChapter });
    SUMMARY_BOOK_QS.forEach((q, i) => blocks.push({ heading: bookName + ' — ' + q, body: boxed[i] || '' }));
    return { title: bookName, kind: 'Book summary', blocks };
  }
  $('#bs-print', overlay).onclick = () => printStudyPage(liveBookPage());
  $('#bs-copy', overlay).onclick = () => copyStudyPage(liveBookPage());
  $('#bs-set-print', overlay).onclick = () => runPrint(pageBookChapterSummaries(bookName));
  $('#bs-set-copy', overlay).onclick = () => runCopy(pageBookChapterSummaries(bookName));
  async function readBookFields() {
    const lines = summaryQuestionLines('book', bookName);
    const boxed = readSummaryAnswerBoxes(overlay, lines.length);
    const joined = joinSummaryText(lines, boxed);
    return storage.saveSummaryNote({
      id: existing && existing.id,
      kind: 'book',
      title: bookName,
      ref: bookName,
      keyChapter: keyChapter || '',
      answers: boxed,
      text: joined,
      createdAt: existing && existing.createdAt
    });
  }
  const minBtn = $('#sn-min', overlay);
  minBtn.addEventListener('pointerdown', () => {
    minBtn._place = captureSummaryPlace(overlay);
  }, true);
  minBtn.onclick = async () => {
    try {
      const place = minBtn._place || captureSummaryPlace(overlay);
      minimizedSummary = await readBookFields();
      if (minimizedSummary) minimizedSummary._place = place;
      updateSummaryChip();
      close();
    } catch (_) {
      alert('Could not save the book summary.');
    }
  };
  $('#sn-save', overlay).onclick = async () => {
    try {
      await readBookFields();
      if (minimizedSummary && existing && minimizedSummary.id === existing.id) {
        minimizedSummary = null;
        updateSummaryChip();
      }
      leaveBookEditor(true);
    } catch (_) {
      alert('Could not save the book summary.');
    }
  };
  const del = $('#sn-delete', overlay);
  if (del) {
    del.onclick = async () => {
      if (!confirm('Delete this book summary?')) return;
      try { await storage.deleteSummaryNote(existing.id); } catch (_) {}
      leaveBookEditor(true);
    };
  }
  setTimeout(() => {
    if (existing && existing._place) {
      restoreSummaryPlace(overlay, existing._place);
      setTimeout(() => restoreSummaryPlace(overlay, existing._place), 90);
      return;
    }
    const first = overlay.querySelector('textarea.sn-answer');
    if (first) first.focus();
  }, 60);
}

async function openSummaryNotesList(resume) {
  let list = [];
  try { list = await storage.getAllSummaryNotes(); } catch (_) { list = []; }
  list.sort(compareSummaryNotes);

  const overlay = showOverlay(`
    <div class="panel trail-panel">
      <div class="search-header-top">
        <h2 class="search-title" style="margin:0">Summary notes</h2>
        <button type="button" class="close search-close" aria-label="Close">×</button>
      </div>
      ${summaryQuestionsHtml()}
      <p style="color:var(--text-dim);font-size:0.92em;margin:0.45rem 0 0.5rem">
        Chapter notes lock the four questions, each with its own answer box. Book summary is Menu → Book summary. No length limit. Saved on this device until you delete them.
      </p>
      <input id="sn-filter" class="search-box" type="search" placeholder="Filter title or note" autocomplete="off" style="margin:0.2rem 0 0.4rem">
      <p id="sn-hint" style="color:var(--text-dim);font-size:0.92em;margin:0.2rem 0 0.55rem">
        Read, Copy, and Print use the notes on screen, in order, with a blank line between notes.
        Edit this note opens that summary. Save or Cancel returns here.
      </p>
      <button type="button" id="sn-read" style="width:100%;min-height:52px">Read these notes</button>
      <button type="button" id="sn-print-shown" style="width:100%;margin-top:0.45rem;min-height:52px">Print these notes</button>
      <button type="button" id="sn-copy-shown" style="width:100%;margin-top:0.45rem;min-height:52px">Copy these notes</button>
      <button type="button" id="sn-new" style="width:100%;margin:0.45rem 0 0.7rem;min-height:52px;background:var(--accent);color:#111;font-weight:600">New summary note</button>
      <div id="sn-list"></div>
    </div>
  `);
  $('.search-close', overlay).onclick = () => closeOverlay(overlay);
  $('#sn-new', overlay).onclick = async () => {
    closeOverlay(overlay);
    const title = chapterSummaryTitle();
    if (!title) {
      openSummaryNoteEditor(null);
      return;
    }
    let list = [];
    try { list = await storage.getAllSummaryNotes(); } catch (_) { list = []; }
    const found = earliestSummaryNote(list, title);
    openSummaryNoteEditor(found || { kind: 'chapter', title, text: '' });
  };
  const el = $('#sn-list', overlay);
  const filterBox = $('#sn-filter', overlay);

  function snippet(text) {
    const one = String(text || '').replace(/\s+/g, ' ').trim();
    if (!one) return '';
    if (one.length <= 140) return one;
    return one.slice(0, 137) + '…';
  }

  function matches(note, q) {
    if (!q) return true;
    const hay = ((note.title || '') + ' ' + summaryNoteBody(note) + ' ' + (note.kind || '')).toLowerCase();
    return hay.includes(q);
  }

  function shownNotes() {
    const q = ((filterBox && filterBox.value) || '').trim().toLowerCase();
    return list.filter(n => matches(n, q));
  }

  let reading = false;

  function renderList() {
    // After the list is drawn (whichever way this returns), mark what the filter matched
    Promise.resolve().then(() => markFilterHits(el, filterBox && filterBox.value));
    const shown = shownNotes();
    if (!list.length) {
      el.innerHTML = '<p style="color:var(--text-dim)">None yet. A chapter note uses the four questions. The book note is written when those are done.</p>';
      return;
    }
    if (!shown.length) {
      el.innerHTML = '<p style="color:var(--text-dim)">No summary matches</p><button type="button" id="sn-filter-clear">Clear</button>';
      const clr = $('#sn-filter-clear', overlay);
      if (clr) clr.onclick = () => { filterBox.value = ''; renderList(); };
      return;
    }
    if (reading) {
      el.innerHTML = notesReadingHtml(shown.map((n) => ({
        heading: String(n && n.title || 'Untitled summary').trim() || 'Untitled summary',
        body: summaryNoteBody(n),
        focusId: n.id,
        extra: `<button type="button" class="sn-read-edit" data-id="${attrEsc(n.id)}">Edit this note</button>`
          + (n.kind === 'book' ? '' : `<button type="button" class="sn-read-verses" data-id="${attrEsc(n.id)}">Verse notes</button>`)
      })));
      $$('.sn-read-verses', overlay).forEach((btn) => {
        btn.onclick = () => {
          const rec = list.find((n) => n.id === btn.getAttribute('data-id'));
          if (!rec) return;
          const title = String(rec.title || '').trim();
          if (!title) return;
          summaryHop = {
            title,
            from: 'summary-list',
            summaryPlace: null,
            notesPlace: null,
            versePlace: null,
            summaryId: rec.id,
            listReturn: {
              reading: true,
              filter: (filterBox && filterBox.value) || '',
              focusId: rec.id
            }
          };
          closeOverlay(overlay);
          openNotesList({ filter: title, reading: true });
        };
      });
      $$('.sn-read-edit', overlay).forEach((btn) => {
        btn.onclick = () => {
          const rec = list.find((n) => n.id === btn.getAttribute('data-id'));
          if (!rec) return;
          const back = {
            reading: true,
            filter: (filterBox && filterBox.value) || '',
            focusId: rec.id
          };
          closeOverlay(overlay);
          const next = Object.assign({}, rec, { _readReturn: back });
          if (rec.kind === 'book') openBookSummary(next);
          else openSummaryNoteEditor(next);
        };
      });
      return;
    }
    el.innerHTML = shown.map(n => `
      <button type="button" class="xref-item sn-row" data-id="${escapeHtml(n.id)}" style="width:100%;text-align:left;margin-bottom:0.45rem;min-height:52px">
        <strong>${escapeHtml(n.title || 'Untitled summary')}</strong>
        <div class="trail-src">${n.kind === 'book' ? 'Book summary' : 'Chapter summary'}</div>
        <div class="trail-src">${escapeHtml(snippet(n.text) || '(empty)')}</div>
      </button>
    `).join('');
    $$('.sn-row', overlay).forEach(btn => {
      btn.onclick = () => {
        const rec = list.find(n => n.id === btn.dataset.id);
        closeOverlay(overlay);
        if (rec && rec.kind === 'book') openBookSummary(rec);
        else openSummaryNoteEditor(rec || { id: btn.dataset.id });
      };
    });
  }

  function summaryTitle(shown) {
    if (shown.length === 1) return String(shown[0].title || 'Summary notes').trim() || 'Summary notes';
    const q = ((filterBox && filterBox.value) || '').trim();
    return q || 'Summary notes';
  }

  async function copyShown() {
    const shown = shownNotes();
    if (!shown.length) {
      showAppStatus('No notes to copy.', 'fail');
      return;
    }
    const ok = await copyText(notesReadingPlain(summaryNoteBlocks(shown)));
    showAppStatus(ok ? ('Copied ' + shown.length + (shown.length === 1 ? ' note.' : ' notes.')) : 'Could not copy.', ok ? 'ok' : 'fail');
  }

  function printShown() {
    const shown = shownNotes();
    if (!shown.length) {
      showAppStatus('No notes to print.', 'fail');
      return;
    }
    printStudyPage({
      title: summaryTitle(shown),
      kind: 'Summary notes',
      blocks: summaryNoteBlocks(shown)
    });
  }

  const readBtn = $('#sn-read', overlay);
  const hint = $('#sn-hint', overlay);
  if (readBtn) readBtn.onclick = () => {
    reading = !reading;
    readBtn.textContent = reading ? 'Back to list' : 'Read these notes';
    if (hint) {
      hint.textContent = reading
        ? 'Reading the notes on screen, in order. A blank line separates each note. Edit this note opens that summary. Save or Cancel returns here.'
        : 'Read, Copy, and Print use the notes on screen, in order, with a blank line between notes. Edit this note opens that summary. Save or Cancel returns here.';
    }
    renderList();
  };
  const printBtn = $('#sn-print-shown', overlay);
  const copyBtn = $('#sn-copy-shown', overlay);
  if (printBtn) printBtn.onclick = printShown;
  if (copyBtn) copyBtn.onclick = copyShown;
  if (filterBox) filterBox.oninput = renderList;
  if (resume && resume.filter && filterBox) filterBox.value = resume.filter;
  if (resume && resume.reading) {
    reading = true;
    if (readBtn) readBtn.textContent = 'Back to list';
    if (hint) hint.textContent = 'Reading the notes on screen, in order. A blank line separates each note. Edit this note opens that summary. Save or Cancel returns here.';
  }
  renderList();
  if (resume && resume.focusId) {
    setTimeout(() => scrollPanelToFocus(overlay, resume.focusId), 40);
    setTimeout(() => scrollPanelToFocus(overlay, resume.focusId), 200);
  }
}

// ---------- General notes (titled, not tied to a verse) ----------
const GN_REF_ORDER = [1, 0, 2, 3]; // before, key, after, unresolved
const GN_REF_TITLES = [
  'What happened before the key?',
  'What is the key verse in this chapter?',
  'What happened after the key?',
  'What is still unresolved?'
];

const GN_CATEGORIES = {
  "Chapter overviews": "A note that summarizes the main events, people, or flow of a specific chapter (or a short stretch of chapters). It is about what happened in that chapter, not a single verse or a broad theme.",
  "Verse notes": "A note focused on one verse or a tight verse range. The content is mainly about the wording, meaning, or detail of those verses rather than the whole chapter.",
  "Number studies": "A note about the meaning, use, or scholarly understanding of specific numbers in Scripture (3, 7, 40, etc.). It discusses the number itself and how it is used.",
  "Word & name studies": "A note on the meaning of a Hebrew or Greek word or a name. It explains the word or name and how it is used.",
  "Places & geography": "A note on a location, region, city, or modern equivalent. It supplies geographic or place-related context.",
  "Topics & applications": "A broader subject, modern question, or personal-application note that is not tied to one chapter’s events or one number.",
  "Background & history": "Authorship, timeline, historical figures, or factual context needed to understand a passage or book.",
  "Connections & prophecy": "A note that links people, events, or passages from different places in Scripture, or that discusses prophecy."
};

function loadCustomCategories() {
  try {
    const raw = localStorage.getItem("kjv-custom-categories");
    return raw ? JSON.parse(raw) : {};
  } catch (_) { return {}; }
}

function saveCustomCategories(map) {
  try { localStorage.setItem("kjv-custom-categories", JSON.stringify(map || {})); } catch (_) {}
}

function getAllCategoryDefs() {
  return Object.assign({}, GN_CATEGORIES, loadCustomCategories());
}

function simpleSimilarity(a, b) {
  const wa = new Set(String(a || "").toLowerCase().split(/\W+/).filter(w => w.length > 3));
  const wb = new Set(String(b || "").toLowerCase().split(/\W+/).filter(w => w.length > 3));
  if (!wa.size || !wb.size) return 0;
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter++;
  return inter / Math.min(wa.size, wb.size);
}


function cleanNoteSpacing(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\s+|\s+$/g, '');
}

function startsWithVerseMarker(text) {
  const t = String(text || '').trim();
  if (!t) return true;
  const re = /^(?:(?:v|vv|verse|verses)\.?\s*\d+(?:\s*[-–to]+\s*\d+)?|\d{1,3}[:.]\d+(?:\s*[-–to]+\s*\d+)?)\b/i;
  return re.test(t);
}

function renderRefNotes(cleaned) {
  const paras = String(cleaned || '').split(/\n\n+/).map(p => p.trim()).filter(Boolean);
  if (!paras.length) return '<p class="gn-ref-empty">Empty</p>';
  return paras.map(p => {
    const flag = !startsWithVerseMarker(p);
    const warn = flag
      ? '<span class="gn-warn" title="Missing verse marker at start of this note" aria-label="Missing verse marker">⚠</span> '
      : '';
    return '<div class="gn-ref-note">' + warn + escapeHtml(p).replace(/\n/g, '<br>') + '</div>';
  }).join('');
}

async function loadChapterSummaryFor(bookId, chapter) {
  const book = books.find(b => b.id === bookId);
  if (!book || chapter == null) return null;
  const title = book.name + ' ' + chapter;
  let list = [];
  try { list = await storage.getAllSummaryNotes(); } catch (_) { list = []; }
  const found = (list || []).find((n) => n && n.kind !== 'book' && String(n.title || '').trim().toLowerCase() === title.toLowerCase());
  const answers = found && Array.isArray(found.answers) ? found.answers.slice(0, 4) : ['', '', '', ''];
  while (answers.length < 4) answers.push('');
  return {
    title,
    answers,
    id: found ? found.id : null,
    createdAt: found ? found.createdAt : null,
    legacyText: found ? (found.legacyText || '') : '',
    chapterImages: found ? (found.chapterImages || []) : [],
    bookId,
    chapter
  };
}

async function loadCurrentChapterSummary() {
  if (!currentBookId || currentChapter == null) return null;
  return loadChapterSummaryFor(currentBookId, currentChapter);
}

function openGeneralNoteEditor(existing, opts = {}) {
  // opts.preset {title, category}: a fresh note started from the coverage grid.
  const preset = opts && opts.preset ? opts.preset : null;
  if (preset) existing = null;
  const isNew = !existing || !existing.id;
  const isResume = !!(existing && !existing.id);
  const gnId = existing && existing.id ? existing.id : null;
  const storedDraft = loadGnDraft(gnId);
  const storedHasText = !!(storedDraft && (String(storedDraft.title || '').trim() || String(storedDraft.text || '').trim()));
  // A fresh New note must start empty. The shared "new" draft is leftover from an
  // earlier note and must not be loaded into this one. Resume from Chapter study
  // still carries the note the user was writing.
  if (isNew && !isResume && storedHasText) clearGnDraft(null);
  const gnDraft = (isNew && !isResume) ? null : storedDraft;
  const gnTitle = (gnDraft && gnDraft.title) ? gnDraft.title : (existing && existing.title ? existing.title : (preset && preset.title ? preset.title : ''));
  const navIdx = gnId ? gnNavIds.indexOf(gnId) : -1;
  const gnNavRow = navIdx >= 0 && gnNavIds.length > 1
    ? `<div class="gn-nav-row">
        <button type="button" id="gn-prev"${navIdx === 0 ? ' disabled' : ''}>‹ Previous</button>
        <span class="gn-nav-pos">${navIdx + 1} of ${gnNavIds.length} in list</span>
        <button type="button" id="gn-next"${navIdx === gnNavIds.length - 1 ? ' disabled' : ''}>Next ›</button>
      </div>`
    : '';
  const gnText = (gnDraft && typeof gnDraft.text === 'string') ? gnDraft.text : (existing && existing.text ? existing.text : '');
  const gnDraftNote = (!isNew && gnDraft && (String(gnDraft.title || '').trim() || String(gnDraft.text || '').trim()))
    ? '<p class="theme-note" style="margin:0 0 0.4rem">Restored unsaved edits for this note.</p>'
    : '';
  const overlay = showOverlay(`
    <div class="panel gn-split-panel">
      <div class="gn-header" style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">${isNew ? 'New general note' : 'Edit general note'}</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      ${gnNavRow}
      <div class="gn-body">
        <div class="gn-ref" id="gn-ref">
          <button type="button" id="gn-toggle-ref" class="gn-toggle-ref">Show reference</button>
          <div class="gn-ref-controls" id="gn-ref-controls" style="display:flex;flex-wrap:wrap;gap:0.4rem;margin:0.4rem 0 0.5rem;align-items:center">
            <span id="gn-ref-label" style="font-weight:700;font-size:0.95em">…</span>
            <button type="button" id="gn-ref-pick" style="min-height:40px;padding:0.3rem 0.7rem;border-radius:8px">Change</button>
            <button type="button" id="gn-ref-jump" style="min-height:40px;padding:0.3rem 0.7rem;border-radius:8px">Open in main</button>
            <button type="button" id="gn-ref-back" hidden style="min-height:40px;padding:0.3rem 0.7rem;border-radius:8px">Back</button>
          </div>
          <div class="gn-ref-tabs" id="gn-ref-tabs">
            <button type="button" class="gn-ref-tab gn-tab-on" data-view="summary" id="gn-summary-tab">Chapter summary</button>
            <button type="button" class="gn-ref-tab" data-view="verses">Verses</button>
            <button type="button" class="gn-ref-tab" data-view="notes">Verse notes</button>
          </div>
          <div id="gn-ref-content" class="gn-ref-content">
            <p class="gn-ref-loading">Loading chapter notes…</p>
          </div>
        </div>
        <div class="gn-editor">
          ${gnDraftNote}
          <label style="display:block;font-size:0.9em;color:var(--text-dim);margin-bottom:0.3rem">Title</label>
          <input type="text" id="gn-title" class="search-box" placeholder="Name this note" value="${escapeHtml(gnTitle)}" autocomplete="off" style="margin-bottom:0.3rem">
          <p id="gn-title-warn" class="gn-title-warn" hidden>⚠ This title does not start with a book and chapter (for example “1 Chronicles 25 …”), so the note will not sort in canon order or show in the coverage grid.</p>
          <div style="height:0.4rem"></div>
          <div style="margin-bottom:0.7rem">
            <label style="display:block;font-size:0.9em;color:var(--text-dim);margin-bottom:0.3rem">Category</label>
            <select id="gn-category" style="width:100%;min-height:44px;padding:0.4rem;border-radius:8px">
              <option value="">Uncategorized</option>
            </select>
            <button type="button" id="gn-new-cat" style="margin-top:0.4rem;min-height:40px">New category…</button>
          </div>
          <label style="display:block;font-size:0.9em;color:var(--text-dim);margin-bottom:0.3rem">Note</label>
          <textarea class="note-input" id="gn-text" placeholder="Your notes stay on this device only…" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">${escapeHtml(gnText)}</textarea>
          ${noteImagesMarkup()}
          <button type="button" id="gn-save" style="width:100%;margin-top:1rem;min-height:52px;background:var(--accent);color:#111;font-weight:600">Save</button>
          <button type="button" id="gn-print" style="width:100%;margin-top:0.45rem;min-height:52px">Print</button>
          <button type="button" id="gn-copy" style="width:100%;margin-top:0.45rem;min-height:52px">Copy</button>
          ${isNew ? '' : '<button type="button" id="gn-delete" style="width:100%;margin-top:0.45rem;min-height:48px;color:var(--danger)">Delete note</button>'}
          <button type="button" id="gn-cancel" style="width:100%;margin-top:0.45rem;min-height:48px">Cancel</button>
        </div>
      </div>
    </div>
  `);
  const gnImgs = mountNoteImages(overlay, existing && existing.imageIds);
  const close = () => closeOverlay(overlay);
  let sealGeneralNoteDraft = () => {};

  // Category select + new-category flow (definition first, similarity check)
  const catSelect = $('#gn-category', overlay);
  const newCatBtn = $('#gn-new-cat', overlay);
  const startCategory = (existing && existing.category) || (preset && preset.category) || '';
  function fillCategorySelect(selected) {
    const defs = getAllCategoryDefs();
    // A note's own category is always offered, even with no definition on this
    // device, so Save can never silently drop it.
    const names = Array.from(new Set([...Object.keys(defs), ...(startCategory ? [startCategory] : [])])).sort();
    catSelect.innerHTML = '<option value="">Uncategorized</option>' +
      names.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
    catSelect.value = selected || startCategory || '';
  }
  fillCategorySelect();

  const titleWarn = $('#gn-title-warn', overlay);
  function updateTitleWarn() {
    if (!titleWarn) return;
    const t = ($('#gn-title', overlay).value || '').trim();
    titleWarn.hidden = !(GN_PASSAGE_CATS.includes(catSelect.value) && t && !gnPassage(t));
  }
  $('#gn-title', overlay).addEventListener('input', updateTitleWarn);
  catSelect.addEventListener('change', updateTitleWarn);
  updateTitleWarn();

  if (newCatBtn) {
    newCatBtn.onclick = () => {
      const name = (prompt('New category name') || '').trim();
      if (!name) return;
      const defs = getAllCategoryDefs();
      if (defs[name]) {
        alert('That category already exists. Choose it from the list.');
        catSelect.value = name;
        return;
      }
      const def = (prompt('Write the definition for this category.\n\nBe precise. If this is close to an existing definition, the app will flag it so you can decide whether to reuse or combine.') || '').trim();
      if (!def) {
        alert('A definition is required before a new category can be created.');
        return;
      }
      // Check similarity against existing definitions
      let closest = null;
      let best = 0;
      for (const [existingName, existingDef] of Object.entries(defs)) {
        const sim = simpleSimilarity(def, existingDef);
        if (sim > best) { best = sim; closest = existingName; }
      }
      if (closest && best >= 0.35) {
        const reuse = confirm(`This definition looks close to “${closest}”.\n\nSimilarity score: ${Math.round(best*100)}%\n\nUse the existing category “${closest}” instead of creating a new one?\n\nOK = use existing\nCancel = keep the new category`);
        if (reuse) {
          catSelect.value = closest;
          updateTitleWarn();
          return;
        }
      }
      // Save the new category definition
      const custom = loadCustomCategories();
      custom[name] = def;
      saveCustomCategories(custom);
      fillCategorySelect(name);
      updateTitleWarn();
      alert(`Category “${name}” created.`);
    };
  }

  // Chapter study / Research buttons next to Add image
  (function addChapterTools() {
    const addLabel = overlay.querySelector('.note-add-image');
    if (!addLabel || !addLabel.parentNode) return;
    const row = document.createElement('div');
    row.className = 'note-tools-row';
    row.style.display = 'flex';
    row.style.flexWrap = 'wrap';
    row.style.gap = '0.5rem';
    row.style.alignItems = 'center';
    row.style.marginTop = '0.35rem';
    addLabel.parentNode.insertBefore(row, addLabel);
    row.appendChild(addLabel);

    function captureDraft() {
      return {
        id: existing && existing.id,
        title: ($('#gn-title', overlay).value || '').trim(),
        text: $('#gn-text', overlay).value || '',
        imageIds: gnImgs.getIds(),
        category: ($('#gn-category', overlay).value || '').trim() || undefined,
        createdAt: existing && existing.createdAt
      };
    }

    function goChapterStudy() {
      if (!currentBookId || !currentChapter) {
        showAppStatus('Open a chapter first.', 'fail');
        return;
      }
      resumeGeneralNote = captureDraft();
      sealGeneralNoteDraft(false);
      close();
      openChapterStudy();
    }

    function goResearch() {
      if (!currentBookId || !currentChapter) {
        showAppStatus('Open a chapter first.', 'fail');
        return;
      }
      resumeGeneralNote = captureDraft();
      sealGeneralNoteDraft(false);
      close();
      openResearch();
    }

    const csBtn = document.createElement('button');
    csBtn.type = 'button';
    csBtn.textContent = 'Chapter study';
    csBtn.title = 'Chapter study for the open chapter';
    csBtn.style.minHeight = '48px';
    csBtn.style.padding = '0.4rem 0.9rem';
    csBtn.style.borderRadius = '8px';
    csBtn.onclick = goChapterStudy;
    row.appendChild(csBtn);

    const resBtn = document.createElement('button');
    resBtn.type = 'button';
    resBtn.textContent = 'Research';
    resBtn.title = 'Research for the open chapter';
    resBtn.style.minHeight = '48px';
    resBtn.style.padding = '0.4rem 0.9rem';
    resBtn.style.borderRadius = '8px';
    resBtn.onclick = goResearch;
    row.appendChild(resBtn);
  })();

  let refData = null;
  let refStructure = null;
  let leftView = 'summary';
  let summaryMode = 'structure'; // 'structure' or 'keyverse' — toggled by tapping the summary tab
  let refBookId = null;
  let refChapter = null;
  const refStack = []; // previous {bookId, chapter} for in-pane Back
  const refContent = overlay.querySelector('#gn-ref-content');
  const toggleBtn = overlay.querySelector('#gn-toggle-ref');
  const refPane = overlay.querySelector('#gn-ref');
  const tabBtns = overlay.querySelectorAll('.gn-ref-tab');
  const refLabel = overlay.querySelector('#gn-ref-label');
  const pickBtn = overlay.querySelector('#gn-ref-pick');
  const jumpBtn = overlay.querySelector('#gn-ref-jump');
  const backBtn = overlay.querySelector('#gn-ref-back');

  function refLabelText() {
    if (!refBookId || refChapter == null) return 'No chapter';
    const book = books.find(b => b.id === refBookId);
    return (book ? book.name : refBookId) + ' ' + refChapter;
  }

  function updateRefChrome() {
    if (refLabel) refLabel.textContent = refLabelText();
    if (backBtn) backBtn.hidden = !refStack.length;
  }

  async function setRefChapter(bookId, chapter, pushPrev) {
    if (!bookId || chapter == null) return;
    if (pushPrev && refBookId && (refBookId !== bookId || Number(refChapter) !== Number(chapter))) {
      refStack.push({ bookId: refBookId, chapter: refChapter });
    }
    refBookId = bookId;
    refChapter = Number(chapter);
    updateRefChrome();
    try {
      refData = await loadChapterSummaryFor(refBookId, refChapter);
    } catch (_) {
      refData = null;
    }
    try {
      refStructure = await getStructureRec(refBookId + '.' + refChapter).catch(() => null);
    } catch (_) {
      refStructure = null;
    }
    const s = refStructure && refStructure.structure;
    summaryMode = hasStructure(s) ? 'structure' : 'keyverse';
    updateSummaryTabLabel();
    if (leftView === 'summary') paintRef();
    else setLeftView(leftView);
  }

  function setLeftView(view) {
    if (view === 'summary' && leftView === 'summary') {
      summaryMode = summaryMode === 'structure' ? 'keyverse' : 'structure';
    }
    leftView = view || 'summary';
    updateSummaryTabLabel();
    tabBtns.forEach(btn => {
      btn.classList.toggle('gn-tab-on', btn.dataset.view === leftView);
    });
    if (leftView === 'summary') paintRef();
    else if (leftView === 'verses') paintVerses();
    else if (leftView === 'notes') paintVerseNotes();
  }

  if (toggleBtn && refPane) {
    toggleBtn.onclick = () => {
      const open = refPane.classList.toggle('gn-ref-open');
      toggleBtn.textContent = open ? 'Hide reference' : 'Show reference';
    };
  }

  tabBtns.forEach(btn => {
    btn.onclick = () => setLeftView(btn.dataset.view);
  });

  async function paintVerses() {
    if (!refContent) return;
    const book = books.find(b => b.id === refBookId);
    if (!book || refChapter == null) {
      refContent.innerHTML = '<p class="gn-ref-empty">No chapter selected.</p>';
      return;
    }
    const ch = (book.chapters || []).find(c => Number(c.number) === Number(refChapter));
    const verses = ch && ch.verses ? ch.verses : [];
    if (!verses.length) {
      refContent.innerHTML = '<p class="gn-ref-empty">No verses in this chapter.</p>';
      return;
    }
    const html = verses.map(v =>
      '<div class="gn-verse-item"><span class="gn-verse-num">' + escapeHtml(String(v.number)) + '</span>' +
      escapeHtml(v.text || '') + '</div>'
    ).join('');
    refContent.innerHTML = html;
  }

  async function paintVerseNotes() {
    if (!refContent) return;
    const book = books.find(b => b.id === refBookId);
    if (!book || refChapter == null) {
      refContent.innerHTML = '<p class="gn-ref-empty">No chapter selected.</p>';
      return;
    }
    let notes = [];
    let shared = [];
    try {
      notes = await storage.getAllNotes() || [];
      shared = await storage.getAllSharedNotes() || [];
    } catch (_) {}
    const ch = (book.chapters || []).find(c => Number(c.number) === Number(refChapter));
    const verses = ch && ch.verses ? ch.verses : [];
    const items = [];
    const usedShared = new Set();
    for (const v of verses) {
      const key = bible.verseKey(book.id, refChapter, v.number);
      const priv = notes.find(n => n && n.key === key);
      if (priv && String(priv.text || '').trim()) {
        const ref = book.name + ' ' + refChapter + ':' + v.number;
        items.push({ ref, text: priv.text });
      }
      const sh = shared.find(n => n && Array.isArray(n.verseKeys) && n.verseKeys.includes(key));
      if (sh && sh.id && !usedShared.has(sh.id) && String(sh.text || '').trim()) {
        usedShared.add(sh.id);
        const refs = (sh.verseKeys || []).map(k => {
          const p = bible.parseKey(k);
          const meta = bible.CANONICAL_BOOKS.find(b => b.id === p.bookId);
          return (meta ? meta.name : p.bookId) + ' ' + p.chapter + ':' + p.verse;
        }).join(', ');
        items.push({ ref: 'Shared — ' + refs, text: sh.text });
      }
    }
    if (!items.length) {
      refContent.innerHTML = '<p class="gn-ref-empty">No verse notes for this chapter.</p>';
      return;
    }
    const html = items.map(it =>
      '<div class="gn-note-item"><div class="gn-note-ref">' + escapeHtml(it.ref) + '</div>' +
      '<div class="gn-note-text">' + escapeHtml(it.text).replace(/\n/g, '<br>') + '</div></div>'
    ).join('');
    refContent.innerHTML = html;
  }

  function hasStructure(s) {
    return !!(s && Array.isArray(s.elements) && s.elements.length);
  }

  function updateSummaryTabLabel() {
    const tab = overlay.querySelector('#gn-summary-tab');
    if (!tab) return;
    tab.textContent = summaryMode === 'structure' ? 'Literary structure' : 'Key verse';
  }

  function paintRef() {
    if (!refContent) return;
    updateSummaryTabLabel();
    const structure = refStructure && refStructure.structure;
    if (summaryMode === 'structure' && hasStructure(structure)) {
      let html = '<p class="gn-ref-meta" style="margin:0 0 0.6rem;font-size:0.9rem;color:var(--text-dim)">Literary structure for this chapter. Copy sections into your note in the order you want.</p>';
      structure.elements.forEach((el, ei) => {
        const answers = el.answers || [];
        html += '<section class="gn-ref-section struct-ref">';
        html += '<div class="gn-ref-head"><h3>' + escapeHtml(el.label || '') + ' (' + escapeHtml(el.range || '') + ')</h3></div>';
        if (el.note) html += '<p style="margin:0.2rem 0 0.4rem;font-size:0.9rem;color:var(--text-dim)">' + escapeHtml(el.note) + '</p>';
        INDIVIDUAL_PROMPTS.forEach((p, pi) => {
          const val = String(answers[pi] || '').trim();
          html += '<div class="gn-ref-body" style="margin-bottom:0.5rem"><strong>' + escapeHtml(p) + '</strong><div style="white-space:pre-wrap;margin-top:0.15rem">' + (val ? escapeHtml(val).replace(/\n/g, '<br>') : '<em style="color:var(--text-dim)">—</em>') + '</div></div>';
        });
        html += '</section>';
      });
      (structure.groups || []).forEach((g, gi) => {
        const answers = g.answers || [];
        html += '<section class="gn-ref-section struct-ref" style="border-color:var(--accent)">';
        html += '<div class="gn-ref-head"><h3>' + escapeHtml((g.labels || []).join(' / ')) + ' together</h3></div>';
        COMBINED_PROMPTS.forEach((p, pi) => {
          const val = String(answers[pi] || '').trim();
          html += '<div class="gn-ref-body" style="margin-bottom:0.5rem"><strong>' + escapeHtml(p) + '</strong><div style="white-space:pre-wrap;margin-top:0.15rem">' + (val ? escapeHtml(val).replace(/\n/g, '<br>') : '<em style="color:var(--text-dim)">—</em>') + '</div></div>';
        });
        html += '</section>';
      });
      html += '<p style="margin-top:0.8rem"><button type="button" id="gn-open-cs" style="min-height:40px;padding:0.3rem 0.8rem">Open in Chapter study to edit</button></p>';
      refContent.innerHTML = html;
      const openBtn = refContent.querySelector('#gn-open-cs');
      if (openBtn) openBtn.onclick = () => {
        const csBtn = overlay.querySelector('button[title="Chapter study for the open chapter"]');
        if (csBtn) csBtn.click();
      };
      return;
    }
    if (summaryMode === 'structure') {
      refContent.innerHTML = '<p class="gn-ref-empty">No literary structure is defined for this chapter. Tap the tab again for Key verse, or define a structure first.</p>';
      return;
    }
    // Key verse (four-question summary)
    if (!refData) {
      refContent.innerHTML = '<p class="gn-ref-empty">No chapter selected.</p>';
      return;
    }
    if (!refData.id && refData.answers.every(a => !String(a || '').trim())) {
      refContent.innerHTML = '<p class="gn-ref-empty">No chapter summary or structure analysis yet for this chapter.</p>';
      return;
    }
    const parts = GN_REF_ORDER.map((srcIdx, displayIdx) => {
      const title = GN_REF_TITLES[displayIdx];
      const raw = refData.answers[srcIdx] || '';
      const cleaned = cleanNoteSpacing(raw);
      const body = renderRefNotes(cleaned);
      return `
        <section class="gn-ref-section" data-src="${srcIdx}">
          <div class="gn-ref-head">
            <h3>${escapeHtml(title)}</h3>
            <button type="button" class="gn-ref-edit" data-src="${srcIdx}">Edit</button>
          </div>
          <div class="gn-ref-body" data-src="${srcIdx}">${body}</div>
        </section>`;
    });
    refContent.innerHTML = parts.join('');
    refContent.querySelectorAll('.gn-ref-edit').forEach(btn => {
      btn.onclick = () => startEditSection(Number(btn.dataset.src));
    });
  }

  function startEditSection(srcIdx) {
    if (!refData || !refContent) return;
    const body = refContent.querySelector(`.gn-ref-body[data-src="${srcIdx}"]`);
    if (!body) return;
    const current = refData.answers[srcIdx] || '';
    body.innerHTML = `
      <textarea class="gn-ref-editbox" data-src="${srcIdx}" rows="8">${escapeHtml(current)}</textarea>
      <div style="display:flex;gap:0.4rem;margin-top:0.4rem">
        <button type="button" class="gn-ref-save" data-src="${srcIdx}" style="flex:1;min-height:44px;background:var(--accent);color:#111;font-weight:600">Save to chapter summary</button>
        <button type="button" class="gn-ref-cancel-edit" data-src="${srcIdx}" style="flex:1;min-height:44px">Cancel</button>
      </div>`;
    const box = body.querySelector('textarea');
    if (box) box.focus();
    body.querySelector('.gn-ref-save').onclick = () => saveSection(srcIdx, box.value);
    body.querySelector('.gn-ref-cancel-edit').onclick = paintRef;
  }

  async function saveSection(srcIdx, newText) {
    if (!refData) return;
    const answers = refData.answers.slice();
    answers[srcIdx] = newText;
    const title = refData.title;
    const ref = summaryRefFromTitle(title, 'chapter');
    const lines = summaryQuestionLines('chapter', ref);
    const joined = joinSummaryText(lines, answers);
    const text = String(refData.legacyText || '').trim()
      ? (String(refData.legacyText).replace(/\s+$/g, '') + '\n\n' + joined)
      : joined;
    try {
      const saved = await storage.saveSummaryNote({
        id: refData.id,
        kind: 'chapter',
        title,
        ref,
        answers,
        legacyText: refData.legacyText || '',
        text,
        createdAt: refData.createdAt,
        chapterImages: refData.chapterImages || []
      });
      refData.answers = answers;
      if (saved && saved.id) refData.id = saved.id;
      if (saved && saved.createdAt) refData.createdAt = saved.createdAt;
      paintRef();
      showAppStatus('Section saved to chapter summary.', 'ok');
    } catch (_) {
      alert('Could not save that section.');
    }
  }

  function openRefPicker() {
    const currentLabel = refLabelText();
    const picker = showOverlay(`
      <div class="panel" style="max-width:420px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
          <h2 style="margin:0;border:none;padding:0">Reference chapter</h2>
          <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
        </div>
        <p style="color:var(--text-dim);font-size:0.92em;margin:0 0 0.6rem">Currently: ${escapeHtml(currentLabel)}</p>
        <input type="text" id="gn-ref-pick-input" class="search-box" placeholder="e.g. Psalms 91 or Ps 91" autocomplete="off" style="margin-bottom:0.7rem">
        <button type="button" id="gn-ref-pick-ok" style="width:100%;min-height:48px;background:var(--accent);color:#111;font-weight:600">Use this chapter</button>
        <button type="button" id="gn-ref-pick-cancel" style="width:100%;margin-top:0.45rem;min-height:48px">Cancel</button>
      </div>
    `);
    const closePicker = () => closeOverlay(picker);
    $('.close', picker).onclick = closePicker;
    $('#gn-ref-pick-cancel', picker).onclick = closePicker;
    const input = $('#gn-ref-pick-input', picker);
    $('#gn-ref-pick-ok', picker).onclick = async () => {
      const parsed = parseChapterFromTitle(input.value || '');
      if (!parsed) {
        showAppStatus('Could not read a book and chapter from that.', 'fail');
        return;
      }
      closePicker();
      await setRefChapter(parsed.bookId, parsed.chapter, true);
    };
    setTimeout(() => { if (input) input.focus(); }, 60);
  }

  if (pickBtn) pickBtn.onclick = openRefPicker;
  if (backBtn) {
    backBtn.onclick = async () => {
      const prev = refStack.pop();
      if (!prev) { updateRefChrome(); return; }
      refBookId = prev.bookId;
      refChapter = prev.chapter;
      updateRefChrome();
      try {
        refData = await loadChapterSummaryFor(refBookId, refChapter);
      } catch (_) {
        refData = null;
      }
      setLeftView(leftView);
    };
  }
  if (jumpBtn) {
    jumpBtn.onclick = async () => {
      if (!refBookId || refChapter == null) {
        showAppStatus('No reference chapter selected.', 'fail');
        return;
      }
      if (currentBookId) {
        const main = document.getElementById('main');
        const book = books.find(b => b.id === currentBookId);
        const label = book ? (book.name + ' ' + currentChapter) : (currentBookId + ' ' + currentChapter);
        navStack.push({
          bookId: currentBookId,
          chapter: currentChapter,
          verseKey: (typeof getNearestVerseKey === 'function' ? getNearestVerseKey() : null) || null,
          scrollTop: main ? main.scrollTop : 0,
          label
        });
        updateNavBackButton();
      }
      close();
      await renderChapter(refBookId, refChapter);
    };
  }

  // Initial reference chapter: title parse first, then fall back to open chapter
  (async function initRef() {
    const noteTitle = existing && existing.title ? existing.title : '';
    const parsed = parseChapterFromTitle(noteTitle);
    if (parsed) {
      refBookId = parsed.bookId;
      refChapter = parsed.chapter;
    } else if (currentBookId && currentChapter != null) {
      refBookId = currentBookId;
      refChapter = currentChapter;
    }
    updateRefChrome();
    try {
      refData = refBookId ? await loadChapterSummaryFor(refBookId, refChapter) : null;
    } catch (_) {
      refData = null;
    }
    try {
      refStructure = (refBookId && refChapter != null)
        ? await getStructureRec(refBookId + '.' + refChapter).catch(() => null)
        : null;
    } catch (_) {
      refStructure = null;
    }
    const s = refStructure && refStructure.structure;
    summaryMode = hasStructure(s) ? 'structure' : 'keyverse';
    setLeftView('summary');
  })();

  async function liveGeneralPage() {
    return pageGeneralNote({
      title: ($('#gn-title', overlay).value || '').trim() || 'Untitled note',
      text: $('#gn-text', overlay).value || '',
      imageIds: gnImgs.getIds()
    });
  }
  $('#gn-print', overlay).onclick = async () => printStudyPage(await liveGeneralPage());
  $('#gn-copy', overlay).onclick = async () => copyStudyPage(await liveGeneralPage());
  $('.close', overlay).onclick = close;
  $('#gn-cancel', overlay).onclick = () => {
    sealGeneralNoteDraft(false);
    close();
  };
  function persistGnDraft() {
    saveGnDraft(gnId, {
      title: ($('#gn-title', overlay).value || ''),
      text: ($('#gn-text', overlay).value || '')
    });
  }
  const disposeGnDraft = wireDraftListeners([$('#gn-title', overlay), $('#gn-text', overlay)], persistGnDraft, overlay) || (() => {});
  // clearDraft true = Save/Delete: last write is the clear, nothing may rewrite it.
  // clearDraft false = Cancel / leave for Chapter study: keep the draft, but stop further writes.
  sealGeneralNoteDraft = (clearDraft) => {
    if (!clearDraft) persistGnDraft();
    disposeGnDraft();
    if (clearDraft) clearGnDraft(gnId);
  };
  // What is saved now, to tell whether Previous / Next would lose edits.
  const savedState = JSON.stringify([
    (existing && existing.title) || '', (existing && existing.text) || '',
    (existing && existing.category) || '', (existing && existing.imageIds) || []
  ]);
  function currentState() {
    return JSON.stringify([
      ($('#gn-title', overlay).value || '').trim(), $('#gn-text', overlay).value || '',
      ($('#gn-category', overlay).value || '').trim(), gnImgs.getIds() || []
    ]);
  }
  async function doSave() {
    const title = ($('#gn-title', overlay).value || '').trim() || 'Untitled note';
    const text = $('#gn-text', overlay).value || '';
    const category = ($('#gn-category', overlay).value || '').trim();
    const saved = await storage.saveGeneralNote({
      id: existing && existing.id,
      title,
      text,
      category: category || undefined,
      imageIds: gnImgs.getIds(),
      createdAt: existing && existing.createdAt
    });
    sealGeneralNoteDraft(true);
    if (saved && saved.id) gnSetLastId(saved.id);
    return saved;
  }
  $('#gn-save', overlay).onclick = async () => {
    try {
      await doSave();
      close();
      openGeneralNotesList();
    } catch (_) {
      alert('Could not save the note.');
    }
  };
  async function goNeighbour(step) {
    const i = gnNavIds.indexOf(gnId);
    const targetId = i >= 0 ? gnNavIds[i + step] : null;
    if (!targetId) return;
    if (currentState() !== savedState) {
      if (!confirm('Save changes to this note before moving on?\n\nOK = save and move\nCancel = stay on this note')) return;
      try { await doSave(); } catch (_) { alert('Could not save the note.'); return; }
    } else {
      sealGeneralNoteDraft(true);
    }
    let rec = null;
    try { rec = await storage.getGeneralNote(targetId); } catch (_) {}
    if (!rec) { showAppStatus('That note is no longer here.', 'fail'); return; }
    gnSetLastId(targetId);
    close();
    openGeneralNoteEditor(rec);
  }
  const prevBtn = $('#gn-prev', overlay);
  const nextBtn = $('#gn-next', overlay);
  if (prevBtn) prevBtn.onclick = () => goNeighbour(-1);
  if (nextBtn) nextBtn.onclick = () => goNeighbour(1);
  const del = $('#gn-delete', overlay);
  if (del) {
    del.onclick = async () => {
      if (!confirm('Delete this general note?')) return;
      try {
        await storage.deleteGeneralNote(existing.id);
      } catch (_) {
        alert('Could not delete the note.');
        return;
      }
      // Images go only after the note itself is gone.
      try { await storage.deleteNoteImages(existing.imageIds || []); } catch (_) {}
      sealGeneralNoteDraft(true);
      gnNavIds = gnNavIds.filter(x => x !== existing.id);
      close();
      openGeneralNotesList();
    };
  }
  const gnBox = $('#gn-text', overlay);
  if (gnBox) {
    attachChapterStudyKeyboardFix(gnBox);
  }
  setTimeout(() => {
    const t = $('#gn-title', overlay);
    if (t) t.focus();
  }, 80);
}


async function openManageCategories(currentList, onChanged) {
  const defs = getAllCategoryDefs();
  const used = {};
  (currentList || []).forEach(n => {
    if (n.category) used[n.category] = (used[n.category] || 0) + 1;
  });
  // Include names that notes use even if no definition exists (e.g. from an old backup).
  const names = Array.from(new Set([...Object.keys(defs), ...Object.keys(used)])).sort();

  const rows = names.map(name => {
    const count = used[name] || 0;
    const isBuiltin = !!GN_CATEGORIES[name];
    return `
      <div class="xref-item" style="margin-bottom:0.5rem;padding:0.6rem;display:flex;flex-direction:column;gap:0.4rem">
        <div><strong>${escapeHtml(name)}</strong> <span style="color:var(--text-dim);font-size:0.85em">(${count} note${count===1?'':'s'})</span></div>
        <div style="color:var(--text-dim);font-size:0.9em">${escapeHtml(defs[name] || 'No definition on this device.')}</div>
        <div style="display:flex;gap:0.4rem">
          <button type="button" class="gn-rename" data-name="${escapeHtml(name)}" style="flex:1;min-height:40px">Rename</button>
          <button type="button" class="gn-delete" data-name="${escapeHtml(name)}" style="flex:1;min-height:40px"${isBuiltin ? ' disabled title="Built-in categories can be cleared from notes but not removed"' : ''}>Delete</button>
        </div>
      </div>`;
  }).join('');

  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">Manage categories</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      <p style="color:var(--text-dim);font-size:0.9em;margin-bottom:0.7rem">Rename updates every note that uses the old name and keeps its definition. Delete clears the category from notes (built-in definitions stay available). Neither changes a note’s Last edited date.</p>
      <div style="max-height:65vh;overflow:auto">${rows || '<p>No categories yet.</p>'}</div>
    </div>
  `);
  $('.close', overlay).onclick = () => closeOverlay(overlay);

  $$('.gn-rename', overlay).forEach(btn => {
    btn.onclick = async () => {
      const oldName = btn.dataset.name;
      const newName = (prompt('New name for "' + oldName + '"', oldName) || '').trim();
      if (!newName || newName === oldName) return;
      if (defs[newName]) {
        alert('A category with that name already exists.');
        return;
      }
      let notes = [];
      try { notes = await storage.getAllGeneralNotes(); } catch (_) {}
      for (const n of notes) {
        if (n.category === oldName) {
          n.category = newName;
          await storage.saveGeneralNote(n, { touch: false });
        }
      }
      // The new name always gets the old definition, so it shows in the editor's
      // Category list (a built-in keeps its own entry too).
      const custom = loadCustomCategories();
      custom[newName] = defs[oldName] || custom[oldName] || 'Renamed from “' + oldName + '”.';
      if (custom[oldName]) delete custom[oldName];
      saveCustomCategories(custom);
      const view = loadGnView();
      if (view.cat === oldName) { view.cat = newName; saveGnView(view); }
      if (view.gridCat === oldName) { view.gridCat = newName; saveGnView(view); }
      closeOverlay(overlay);
      if (onChanged) onChanged();
    };
  });

  $$('.gn-delete', overlay).forEach(btn => {
    btn.onclick = async () => {
      const name = btn.dataset.name;
      const count = used[name] || 0;
      if (!confirm('Remove “' + name + '” from ' + count + ' note' + (count===1?'':'s') + '?\n\nThe notes will become Uncategorized.')) return;
      let notes = [];
      try { notes = await storage.getAllGeneralNotes(); } catch (_) {}
      for (const n of notes) {
        if (n.category === name) {
          delete n.category;
          await storage.saveGeneralNote(n, { touch: false });
        }
      }
      const custom = loadCustomCategories();
      if (custom[name]) {
        delete custom[name];
        saveCustomCategories(custom);
      }
      const view = loadGnView();
      if (view.cat === name) { view.cat = ''; saveGnView(view); }
      closeOverlay(overlay);
      if (onChanged) onChanged();
    };
  });
}

/* ----- General notes list: sort, scope, book filter, coverage grid ----- */
const GN_VIEW_KEY = 'kjv-gn-view';
const GN_PASSAGE_CATS = ['Chapter overviews', 'Verse notes'];
const GN_SORTS = {
  edited: 'Last edited',
  created: 'Date created (newest)',
  canon: 'Canon order (English Bible)',
  hebrew: 'Canon order (Hebrew Bible)',
  title: 'Title A–Z'
};
const GN_SCOPES = { both: 'Title + note', title: 'Title only', body: 'Note only' };
// Tanakh: Torah, Nevi'im, Ketuvim (Chronicles last). NT follows in its usual order.
const GN_HEBREW_OT = ['gen','exo','lev','num','deu','jos','jdg','1sa','2sa','1ki','2ki','isa','jer','eze','hos','joe','amo','oba','jon','mic','nah','hab','zep','hag','zec','mal','psa','pro','job','sng','rut','lam','ecc','est','dan','ezr','neh','1ch','2ch'];
const GN_CHAPTER_COUNTS = {
  gen:50, exo:40, lev:27, num:36, deu:34, jos:24, jdg:21, rut:4, '1sa':31, '2sa':24, '1ki':22, '2ki':25,
  '1ch':29, '2ch':36, ezr:10, neh:13, est:10, job:42, psa:150, pro:31, ecc:12, sng:8, isa:66, jer:52,
  lam:5, eze:48, dan:12, hos:14, joe:3, amo:9, oba:1, jon:4, mic:7, nah:3, hab:3, zep:3, hag:2, zec:14,
  mal:4, mat:28, mrk:16, luk:24, jhn:21, act:28, rom:16, '1co':16, '2co':13, gal:6, eph:6, php:4, col:4,
  '1th':5, '2th':3, '1ti':6, '2ti':4, tit:3, phm:1, heb:13, jas:5, '1pe':5, '2pe':3, '1jn':5, '2jn':1,
  '3jn':1, jud:1, rev:22
};
const GN_BOOK_GROUPS = [
  ['grp:ot', 'Old Testament', 'gen', 'mal'],
  ['grp:nt', 'New Testament', 'mat', 'rev'],
  ['grp:law', 'Law (Genesis–Deuteronomy)', 'gen', 'deu'],
  ['grp:history', 'History (Joshua–Esther)', 'jos', 'est'],
  ['grp:poetry', 'Poetry & Wisdom (Job–Song)', 'job', 'sng'],
  ['grp:major', 'Major Prophets (Isaiah–Daniel)', 'isa', 'dan'],
  ['grp:minor', 'Minor Prophets (Hosea–Malachi)', 'hos', 'mal'],
  ['grp:gospels', 'Gospels & Acts', 'mat', 'act'],
  ['grp:paul', 'Paul’s letters (Romans–Philemon)', 'rom', 'phm'],
  ['grp:general', 'Hebrews–Revelation', 'heb', 'rev']
];
let gnNavIds = []; // ids in the order the list last showed them (editor Previous / Next)

function loadGnView() {
  const base = { cat: '', book: '', sort: 'edited', scope: 'both', q: '', scroll: 0, lastId: '', gridBook: '', gridCat: 'Chapter overviews' };
  try {
    const raw = JSON.parse(localStorage.getItem(GN_VIEW_KEY) || '{}');
    const v = Object.assign(base, raw && typeof raw === 'object' ? raw : {});
    if (!GN_SORTS[v.sort]) v.sort = 'edited';
    if (!GN_SCOPES[v.scope]) v.scope = 'both';
    return v;
  } catch (_) { return base; }
}

function saveGnView(view) {
  try { localStorage.setItem(GN_VIEW_KEY, JSON.stringify(view)); } catch (_) {}
}

function gnSetLastId(id) {
  const v = loadGnView();
  v.lastId = id || '';
  saveGnView(v);
}

function gnBookName(bookId) {
  const meta = (bible.CANONICAL_BOOKS || []).find(b => b.id === bookId);
  return meta ? meta.name : String(bookId || '');
}

/** Book + chapter (+ verse) read from the start of a note title, or null. */
function gnPassage(title) {
  const p = parseChapterFromTitle(title);
  if (!p) return null;
  let verse = null;
  const m = new RegExp('(^|\\D)' + p.chapter + '\\s*[:.]\\s*(\\d+)').exec(String(title || ''));
  if (m) verse = Number(m[2]);
  return { bookId: p.bookId, chapter: p.chapter, verse, label: gnBookName(p.bookId) + ' ' + p.chapter + (verse ? ':' + verse : '') };
}

function gnCanonIndex(bookId, hebrew) {
  const canon = bible.CANONICAL_BOOKS || [];
  const i = canon.findIndex(b => b.id === bookId);
  if (!hebrew) return i < 0 ? 999 : i;
  const h = GN_HEBREW_OT.indexOf(bookId);
  if (h >= 0) return h;
  return i < 0 ? 999 : i; // NT keeps its index (39+)
}

/** Set of book ids for the Book filter value, or null for all books. */
function gnBookSet(value) {
  if (!value) return null;
  const canon = (bible.CANONICAL_BOOKS || []).map(b => b.id);
  const grp = GN_BOOK_GROUPS.find(g => g[0] === value);
  if (grp) {
    const a = canon.indexOf(grp[2]), b = canon.indexOf(grp[3]);
    return new Set(canon.slice(a, b + 1));
  }
  return new Set([value]);
}

/** Search terms: words match in any order; "quoted text" must match exactly. */
function gnParseQuery(q) {
  const terms = [];
  String(q || '').replace(/[“”]/g, '"').toLowerCase().replace(/"([^"]+)"|(\S+)/g, (m, ph, w) => {
    const t = String(ph || w || '').trim();
    if (t && t !== '"') terms.push(t);
    return '';
  });
  return terms;
}

/** One matcher for the General notes search box (letters inside words count, as before). */
function gnMatcher(terms) {
  const q = (terms || []).map((t) => (/\s/.test(t) ? '"' + t + '"' : t)).join(' ');
  return hl.createMatcher(q, { wholeWord: false, minLength: 1 });
}

function gnMark(text, terms) {
  if (!terms || !terms.length) return escapeHtml(String(text || ''));
  return hl.markString(text, gnMatcher(terms), { any: true });
}

/** Preview text: around the first match in the note body, else its opening (already marked). */
function gnSnippet(text, terms) {
  const one = String(text || '').replace(/\s+/g, ' ').trim();
  if (!one) return '';
  return hl.snippetHtml(one, gnMatcher(terms || []), { before: 50, after: 120, max: 140 });
}

function gnShortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function gnCategoryMatches(note, cat) {
  if (!cat) return true;
  if (cat === '__none__') return !note.category;
  return note.category === cat;
}

/** Open a chapter in the reader from a notes screen (Back returns to where you were). */
async function gnOpenInReader(bookId, chapter, overlays) {
  if (!books.find(b => b.id === bookId)) {
    showAppStatus(gnBookName(bookId) + ' is not on this device. Load it from Books first.', 'fail');
    return;
  }
  if (currentBookId) {
    const main = document.getElementById('main');
    const book = books.find(b => b.id === currentBookId);
    navStack.push({
      bookId: currentBookId,
      chapter: currentChapter,
      verseKey: (typeof getNearestVerseKey === 'function' ? getNearestVerseKey() : null) || null,
      scrollTop: main ? main.scrollTop : 0,
      label: book ? (book.name + ' ' + currentChapter) : (currentBookId + ' ' + currentChapter)
    });
    updateNavBackButton();
  }
  (overlays || []).forEach(o => closeOverlay(o));
  await renderChapter(bookId, Number(chapter));
}

async function openGeneralNotesList() {
  let list = [];
  try { list = await storage.getAllGeneralNotes(); } catch (_) { list = []; }
  const view = loadGnView();
  const passageOf = new Map(list.map(n => [n.id, gnPassage(n.title)]));

  const overlay = showOverlay(`
    <div class="panel trail-panel gn-list-panel">
      <div class="search-header-top">
        <h2 class="search-title" style="margin:0">General notes</h2>
        <button type="button" class="close search-close" aria-label="Close">×</button>
      </div>
      <div class="gn-controls">
        <label class="gn-ctl"><span>Category</span><select id="gn-cat-filter"></select></label>
        <label class="gn-ctl"><span>Book</span><select id="gn-book-filter"></select></label>
        <label class="gn-ctl"><span>Sort</span><select id="gn-sort"></select></label>
        <label class="gn-ctl"><span>Search in</span><select id="gn-scope"></select></label>
      </div>
      <input id="gn-filter" class="search-box" type="search" placeholder='Search: words in any order, "quotes" for a phrase' autocomplete="off" style="width:100%;margin:0.2rem 0 0.5rem">
      <div class="gn-actions">
        <button type="button" id="gn-new" class="gn-act-main">New note</button>
        <button type="button" id="gn-grid">Coverage grid</button>
        <button type="button" id="gn-print-list" title="Print or copy every note in the list, in this order">Print / copy list</button>
        <button type="button" id="gn-defs" title="What do these categories mean?">Definitions</button>
        <button type="button" id="gn-manage">Categories…</button>
      </div>
      <div class="gn-count-row"><span id="gn-count"></span><button type="button" id="gn-reset" hidden>Clear filters</button></div>
      <div id="gn-list"></div>
    </div>
  `);
  const panel = $('.panel', overlay);
  const el = $('#gn-list', overlay);
  const filterBox = $('#gn-filter', overlay);
  const catFilter = $('#gn-cat-filter', overlay);
  const bookFilter = $('#gn-book-filter', overlay);
  const sortSel = $('#gn-sort', overlay);
  const scopeSel = $('#gn-scope', overlay);
  const countEl = $('#gn-count', overlay);
  const resetBtn = $('#gn-reset', overlay);
  let shown = [];

  $('.search-close', overlay).onclick = () => closeOverlay(overlay);

  function persist() {
    view.cat = catFilter.value;
    view.book = bookFilter.value;
    view.sort = sortSel.value;
    view.scope = scopeSel.value;
    view.q = filterBox.value;
    view.scroll = panel ? panel.scrollTop : 0;
    saveGnView(view);
  }

  function openNote(id) {
    const rec = list.find(x => x.id === id);
    persist();
    gnSetLastId(id);
    closeOverlay(overlay);
    openGeneralNoteEditor(rec || { id });
  }

  // ----- control contents -----
  function populateCatFilter() {
    const defs = getAllCategoryDefs();
    const counts = {};
    let none = 0;
    list.forEach(n => { if (n.category) counts[n.category] = (counts[n.category] || 0) + 1; else none++; });
    const names = Array.from(new Set([...Object.keys(defs), ...Object.keys(counts)])).sort();
    catFilter.innerHTML = `<option value="">All categories (${list.length})</option>` +
      names.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)} (${counts[c] || 0})</option>`).join('') +
      `<option value="__none__">Uncategorized (${none})</option>`;
    catFilter.value = (view.cat === '__none__' || names.includes(view.cat)) ? view.cat : '';
  }

  function populateBookFilter() {
    const counts = {};
    passageOf.forEach(p => { if (p) counts[p.bookId] = (counts[p.bookId] || 0) + 1; });
    const canon = bible.CANONICAL_BOOKS || [];
    const bookOpts = (t) => canon.filter(b => b.testament === t)
      .map(b => `<option value="${b.id}">${escapeHtml(b.name)}${counts[b.id] ? ' (' + counts[b.id] + ')' : ''}</option>`).join('');
    bookFilter.innerHTML = '<option value="">All books</option>' +
      '<optgroup label="Groups">' + GN_BOOK_GROUPS.map(g => `<option value="${g[0]}">${escapeHtml(g[1])}</option>`).join('') + '</optgroup>' +
      '<optgroup label="Old Testament">' + bookOpts('OT') + '</optgroup>' +
      '<optgroup label="New Testament">' + bookOpts('NT') + '</optgroup>';
    bookFilter.value = view.book || '';
    if (bookFilter.value !== (view.book || '')) bookFilter.value = '';
  }

  sortSel.innerHTML = Object.entries(GN_SORTS).map(([k, v]) => `<option value="${k}">${escapeHtml(v)}</option>`).join('');
  sortSel.value = view.sort;
  scopeSel.innerHTML = Object.entries(GN_SCOPES).map(([k, v]) => `<option value="${k}">${escapeHtml(v)}</option>`).join('');
  scopeSel.value = view.scope;
  filterBox.value = view.q || '';
  populateCatFilter();
  populateBookFilter();

  // ----- filtering + sorting -----
  function computeShown() {
    const terms = gnParseQuery(filterBox.value);
    const scope = scopeSel.value;
    const cat = catFilter.value;
    const bookSet = gnBookSet(bookFilter.value);
    const out = list.filter(n => {
      if (!gnCategoryMatches(n, cat)) return false;
      if (bookSet) {
        const p = passageOf.get(n.id);
        if (!p || !bookSet.has(p.bookId)) return false;
      }
      if (!terms.length) return true;
      const hay = (scope === 'title' ? (n.title || '')
        : scope === 'body' ? (n.text || '')
        : (n.title || '') + '\n' + (n.text || '')).toLowerCase();
      return gnMatcher(terms).test(hay);
    });
    const sort = sortSel.value;
    const byTitle = (a, b) => String(a.title || '').localeCompare(String(b.title || ''), undefined, { numeric: true, sensitivity: 'base' });
    if (sort === 'canon' || sort === 'hebrew') {
      const heb = sort === 'hebrew';
      out.sort((a, b) => {
        const pa = passageOf.get(a.id), pb = passageOf.get(b.id);
        if (!pa || !pb) return pa ? -1 : pb ? 1 : byTitle(a, b);
        return (gnCanonIndex(pa.bookId, heb) - gnCanonIndex(pb.bookId, heb)) ||
          (pa.chapter - pb.chapter) || ((pa.verse || 0) - (pb.verse || 0)) || byTitle(a, b);
      });
    } else if (sort === 'title') {
      out.sort(byTitle);
    } else if (sort === 'created') {
      out.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    } else {
      out.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    }
    return { out, terms };
  }

  function rowHtml(n, terms) {
    const scope = scopeSel.value;
    const p = passageOf.get(n.id);
    const titleTerms = scope === 'body' ? [] : terms;
    const bodyTerms = scope === 'title' ? [] : terms;
    const snip = gnSnippet(n.text, bodyTerms);
    const meta = [];
    if (p) meta.push(`<span class="gn-badge">${escapeHtml(p.label)}</span>`);
    else if (GN_PASSAGE_CATS.includes(n.category)) meta.push('<span class="gn-badge gn-badge-warn" title="The title does not start with a book and chapter, so this note cannot sort in canon order or show in the coverage grid">⚠ No passage in title</span>');
    meta.push(escapeHtml(n.category || 'Uncategorized'));
    const ed = gnShortDate(n.updatedAt);
    if (ed) meta.push('Edited ' + escapeHtml(ed));
    return `
      <div class="gn-row-wrap${n.id === view.lastId ? ' gn-row-last' : ''}" data-id="${escapeHtml(n.id)}">
        <button type="button" class="xref-item gn-row" data-id="${escapeHtml(n.id)}">
          <strong>${gnMark(n.title || 'Untitled note', titleTerms)}</strong>
          <div class="gn-row-meta">${meta.join(' · ')}</div>
          ${snip ? `<div class="trail-src">${snip}</div>` : ''}
        </button>
        ${p ? `<button type="button" class="gn-open-reader" data-id="${escapeHtml(n.id)}" title="Open ${escapeHtml(p.label)} in the reader">Open in reader</button>` : ''}
      </div>`;
  }

  function renderList() {
    const { out, terms } = computeShown();
    shown = out;
    gnNavIds = out.map(n => n.id);
    const filtered = !!(catFilter.value || bookFilter.value || terms.length);
    countEl.textContent = filtered
      ? `${out.length} of ${list.length} note${list.length === 1 ? '' : 's'}`
      : `${list.length} note${list.length === 1 ? '' : 's'}`;
    resetBtn.hidden = !filtered;
    if (!list.length) {
      el.innerHTML = '<p style="color:var(--text-dim)">None yet. Tap New note and give it a title.</p>';
      return;
    }
    if (!out.length) {
      el.innerHTML = '<p style="color:var(--text-dim)">No note matches.</p>';
      return;
    }
    const grouped = sortSel.value === 'canon' || sortSel.value === 'hebrew';
    let html = '';
    let lastGroup = null;
    out.forEach(n => {
      if (grouped) {
        const p = passageOf.get(n.id);
        const g = p ? gnBookName(p.bookId) : 'No passage in title';
        if (g !== lastGroup) {
          html += `<h3 class="gn-group-head">${escapeHtml(g)}</h3>`;
          lastGroup = g;
        }
      }
      html += rowHtml(n, terms);
    });
    el.innerHTML = html;
    $$('.gn-row', overlay).forEach(btn => { btn.onclick = () => openNote(btn.dataset.id); });
    $$('.gn-open-reader', overlay).forEach(btn => {
      btn.onclick = () => {
        const p = passageOf.get(btn.dataset.id);
        if (!p) return;
        persist();
        gnSetLastId(btn.dataset.id);
        gnOpenInReader(p.bookId, p.chapter, [overlay]);
      };
    });
  }

  function onFilterChange() {
    renderList();
    if (panel) panel.scrollTop = 0;
    persist();
  }

  filterBox.oninput = onFilterChange;
  catFilter.onchange = onFilterChange;
  bookFilter.onchange = onFilterChange;
  sortSel.onchange = onFilterChange;
  scopeSel.onchange = onFilterChange;
  resetBtn.onclick = () => {
    filterBox.value = '';
    catFilter.value = '';
    bookFilter.value = '';
    onFilterChange();
  };
  if (panel) {
    let t = null;
    panel.addEventListener('scroll', () => {
      clearTimeout(t);
      t = setTimeout(persist, 150);
    });
  }

  // ----- buttons -----
  $('#gn-new', overlay).onclick = () => {
    persist();
    closeOverlay(overlay);
    openGeneralNoteEditor(null);
  };
  $('#gn-defs', overlay).onclick = () => {
    const defs = getAllCategoryDefs();
    const html = Object.keys(defs).sort().map(name =>
      `<p style="margin:0.6rem 0"><strong>${escapeHtml(name)}</strong><br><span style="color:var(--text-dim)">${escapeHtml(defs[name])}</span></p>`
    ).join('');
    const dOverlay = showOverlay(`
      <div class="panel">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
          <h2 style="margin:0;border:none;padding:0">What do these mean?</h2>
          <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
        </div>
        <div style="max-height:70vh;overflow:auto;padding-right:0.4rem">${html || '<p>No categories defined yet.</p>'}</div>
      </div>
    `);
    $('.close', dOverlay).onclick = () => closeOverlay(dOverlay);
  };
  $('#gn-manage', overlay).onclick = () => {
    persist();
    openManageCategories(list, () => {
      closeOverlay(overlay); // replace this list, never stack a second one
      openGeneralNotesList();
    });
  };
  $('#gn-print-list', overlay).onclick = () => {
    if (!shown.length) { showAppStatus('No notes in the list to print or copy.', 'fail'); return; }
    const parts = [];
    if (catFilter.value) parts.push(catFilter.value === '__none__' ? 'Uncategorized' : catFilter.value);
    if (bookFilter.value) parts.push(bookFilter.selectedOptions[0] ? bookFilter.selectedOptions[0].textContent.replace(/\s*\(\d+\)$/, '') : '');
    if (filterBox.value.trim()) parts.push('“' + filterBox.value.trim() + '”');
    const title = 'General notes' + (parts.length ? ' — ' + parts.join(' · ') : '');
    const kind = shown.length + ' note' + (shown.length === 1 ? '' : 's') + ' · ' + GN_SORTS[sortSel.value];
    const notes = shown.slice();
    const build = async () => ({
      title,
      kind,
      blocks: await Promise.all(notes.map(async n => ({
        heading: n.title || 'Untitled note',
        body: n.text || '',
        images: await printImageUrls(n.imageIds)
      })))
    });
    const pOverlay = showOverlay(`
      <div class="panel" style="max-width:440px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
          <h2 style="margin:0;border:none;padding:0">Print or copy list</h2>
          <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
        </div>
        <p style="color:var(--text-dim);margin-top:0">${escapeHtml(title)}<br>${escapeHtml(kind)}, in the order shown.</p>
        ${printCopyRow('gn-pl-print', 'gn-pl-copy')}
      </div>
    `);
    $('.close', pOverlay).onclick = () => closeOverlay(pOverlay);
    $('#gn-pl-print', pOverlay).onclick = async () => { closeOverlay(pOverlay); printStudyPage(await build()); };
    $('#gn-pl-copy', pOverlay).onclick = async () => { closeOverlay(pOverlay); await copyStudyPage(await build()); };
  };
  $('#gn-grid', overlay).onclick = () => {
    persist();
    openGnCoverageGrid(list, passageOf, overlay, (apply) => {
      // "Show these in the list"
      catFilter.value = apply.cat;
      bookFilter.value = apply.book;
      sortSel.value = 'canon';
      filterBox.value = '';
      onFilterChange();
    });
  };

  renderList();
  // Reopen where you were: same scroll, and the note you last opened in view.
  requestAnimationFrame(() => {
    if (!panel) return;
    panel.scrollTop = Number(view.scroll) || 0;
    const last = $('.gn-row-last', overlay);
    if (last) {
      const pr = panel.getBoundingClientRect();
      const lr = last.getBoundingClientRect();
      if (lr.top < pr.top || lr.bottom > pr.bottom) last.scrollIntoView({ block: 'center' });
    }
  });
  if (!view.q && !view.scroll) setTimeout(() => filterBox && filterBox.focus(), 80);
}

/** Chapter tiles for one book: which chapters have a note in the chosen category. */
function openGnCoverageGrid(list, passageOf, listOverlay, onShowInList) {
  const view = loadGnView();
  const canon = bible.CANONICAL_BOOKS || [];
  let gridBook = view.gridBook;
  if (!GN_CHAPTER_COUNTS[gridBook]) {
    const f = view.book && GN_CHAPTER_COUNTS[view.book] ? view.book : '';
    const lastP = view.lastId ? passageOf.get(view.lastId) : null;
    gridBook = f || (lastP && lastP.bookId) || (GN_CHAPTER_COUNTS[currentBookId] ? currentBookId : 'gen');
  }
  const defs = getAllCategoryDefs();
  const catNames = Array.from(new Set([...Object.keys(defs), ...list.map(n => n.category).filter(Boolean)])).sort();
  let gridCat = view.gridCat;
  if (gridCat && gridCat !== '__any__' && !catNames.includes(gridCat)) gridCat = 'Chapter overviews';

  const overlay = showOverlay(`
    <div class="panel gn-grid-panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">Coverage grid</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      <div class="gn-controls">
        <label class="gn-ctl"><span>Book</span><select id="gng-book">
          <optgroup label="Old Testament">${canon.filter(b => b.testament === 'OT').map(b => `<option value="${b.id}">${escapeHtml(b.name)}</option>`).join('')}</optgroup>
          <optgroup label="New Testament">${canon.filter(b => b.testament === 'NT').map(b => `<option value="${b.id}">${escapeHtml(b.name)}</option>`).join('')}</optgroup>
        </select></label>
        <label class="gn-ctl"><span>Notes in</span><select id="gng-cat">
          ${catNames.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}
          <option value="__any__">Any category</option>
        </select></label>
      </div>
      <p id="gng-progress" class="gn-grid-progress"></p>
      <div id="gng-tiles" class="gn-tiles"></div>
      <p class="gn-hint" style="margin-top:0.6rem">Filled = has a note (title starts with the book and chapter). ×2 = more than one note for that chapter. Tap an empty chapter to start its note.</p>
      <button type="button" id="gng-show" style="width:100%;min-height:48px;margin-top:0.4rem">Show these notes in the list</button>
    </div>
  `);
  const bookSel = $('#gng-book', overlay);
  const catSel = $('#gng-cat', overlay);
  const tiles = $('#gng-tiles', overlay);
  const progress = $('#gng-progress', overlay);
  bookSel.value = gridBook;
  catSel.value = gridCat || 'Chapter overviews';
  if (!catSel.value) catSel.value = '__any__';
  $('.close', overlay).onclick = () => closeOverlay(overlay);

  function notesFor(bookId, cat) {
    const byCh = new Map();
    list.forEach(n => {
      if (cat !== '__any__' && n.category !== cat) return;
      const p = passageOf.get(n.id);
      if (!p || p.bookId !== bookId) return;
      if (!byCh.has(p.chapter)) byCh.set(p.chapter, []);
      byCh.get(p.chapter).push(n);
    });
    return byCh;
  }

  function startNote(bookId, ch, cat) {
    const v = loadGnView();
    v.gridBook = bookId; v.gridCat = cat; saveGnView(v);
    closeOverlay(overlay);
    closeOverlay(listOverlay);
    openGeneralNoteEditor(null, { preset: { title: gnBookName(bookId) + ' ' + ch + ' ', category: cat === '__any__' ? 'Chapter overviews' : cat } });
  }

  function openNote(n) {
    const v = loadGnView();
    v.gridBook = bookSel.value; v.gridCat = catSel.value; v.lastId = n.id; saveGnView(v);
    closeOverlay(overlay);
    closeOverlay(listOverlay);
    openGeneralNoteEditor(n);
  }

  function paint() {
    const bookId = bookSel.value;
    const cat = catSel.value;
    const total = GN_CHAPTER_COUNTS[bookId] || 0;
    const byCh = notesFor(bookId, cat);
    let have = 0, dups = 0, html = '';
    for (let ch = 1; ch <= total; ch++) {
      const ns = byCh.get(ch) || [];
      if (ns.length) have++;
      if (ns.length > 1) dups++;
      const cls = ns.length > 1 ? 'gn-tile gn-tile-on gn-tile-dup' : ns.length ? 'gn-tile gn-tile-on' : 'gn-tile';
      const tip = ns.length ? ns.map(n => n.title || 'Untitled note').join('\n') : 'No note yet — tap to start ' + gnBookName(bookId) + ' ' + ch;
      html += `<button type="button" class="${cls}" data-ch="${ch}" title="${escapeHtml(tip)}">${ch}${ns.length > 1 ? `<small>×${ns.length}</small>` : ''}</button>`;
    }
    // Notes whose chapter number is past the end of the book (typo in a title).
    const extra = [...byCh.keys()].filter(c => c > total).sort((a, b) => a - b);
    tiles.innerHTML = html;
    const catLabel = cat === '__any__' ? 'a note' : 'a ' + cat.replace(/s$/, '').toLowerCase();
    progress.innerHTML = `<strong>${have} of ${total}</strong> chapter${total === 1 ? '' : 's'} of ${escapeHtml(gnBookName(bookId))} have ${escapeHtml(catLabel)}` +
      (have < total ? ` · <span class="gn-missing">${total - have} missing</span>` : ' · complete') +
      (dups ? ` · <span class="gn-dup-text">${dups} with duplicates</span>` : '') +
      (extra.length ? ` · <span class="gn-dup-text">titles name chapter ${extra.join(', ')}, which ${escapeHtml(gnBookName(bookId))} does not have</span>` : '');
    $$('.gn-tile', overlay).forEach(btn => {
      btn.onclick = () => {
        const ch = Number(btn.dataset.ch);
        const ns = byCh.get(ch) || [];
        if (!ns.length) { startNote(bookId, ch, cat); return; }
        if (ns.length === 1) { openNote(ns[0]); return; }
        const pick = showOverlay(`
          <div class="panel" style="max-width:480px">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
              <h2 style="margin:0;border:none;padding:0">${escapeHtml(gnBookName(bookId) + ' ' + ch)} — ${ns.length} notes</h2>
              <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
            </div>
            ${ns.map(n => `<button type="button" class="xref-item gn-pick" data-id="${escapeHtml(n.id)}" style="width:100%;text-align:left;margin-bottom:0.45rem;min-height:52px"><strong>${escapeHtml(n.title || 'Untitled note')}</strong><div class="gn-row-meta">${escapeHtml(n.category || 'Uncategorized')} · Edited ${escapeHtml(gnShortDate(n.updatedAt))}</div></button>`).join('')}
          </div>
        `);
        $('.close', pick).onclick = () => closeOverlay(pick);
        $$('.gn-pick', pick).forEach(b => {
          b.onclick = () => { closeOverlay(pick); openNote(ns.find(n => n.id === b.dataset.id)); };
        });
      };
    });
    const v = loadGnView();
    v.gridBook = bookId; v.gridCat = cat; saveGnView(v);
  }

  bookSel.onchange = paint;
  catSel.onchange = paint;
  $('#gng-show', overlay).onclick = () => {
    const cat = catSel.value === '__any__' ? '' : catSel.value;
    closeOverlay(overlay);
    if (onShowInList) onShowInList({ cat, book: bookSel.value });
  };
  paint();
}



async function openChapterStudySearch() {
  const canon = bible.CANONICAL_BOOKS || [];
  const idToName = new Map(canon.map(b => [b.id, b.name]));
  const nameToId = new Map(canon.map(b => [String(b.name || '').toLowerCase(), b.id]));

  // Shared matcher with word endings (Egypt finds Egyptians); a typed phrase stays one phrase
  function csMatcher(phrase) {
    const q = String(phrase || '').trim();
    return hl.createMatcher(/\s/.test(q) && !q.includes('"') ? '"' + q + '"' : q, { stems: true, minLength: 1 });
  }
  function stemMatch(text, phrase) {
    return csMatcher(phrase).test(text || '');
  }

  let notes = [], summaries = [], structures = [];
  try { notes = await storage.getAllNotes() || []; } catch (_) {}
  try { summaries = await storage.getAllSummaryNotes() || []; } catch (_) {}
  try { structures = await storage.getAllLiteraryStructures() || []; } catch (_) {}

  const overlay = showOverlay(`
    <div class="panel gn-work-panel" id="csq-panel">
      <div class="gn-head">
        <h2 class="search-title" style="margin:0">Chapter study search</h2>
        <button type="button" class="close search-close" aria-label="Close">×</button>
      </div>
      <div class="gn-bar">
        <select id="csq-book"><option value="">All books</option></select>
        <input id="csq-ch" type="number" min="1" placeholder="Chapter" style="width:6.5rem">
        <input id="csq-q" class="search-box" type="search" placeholder="Word or phrase" autocomplete="off" style="flex:1;min-width:160px">
        <button type="button" id="csq-go" style="min-width:92px;background:var(--accent);color:#111;font-weight:700">Search</button>
      </div>
      <p style="margin:0.2rem 1.1rem 0.4rem;color:var(--text-dim);font-size:0.95rem">Searches verse notes, your literary structure text, and the key verse.</p>
      <div class="gn-status" id="csq-status"></div>
      <div id="csq-list"></div>
    </div>
  `, { center: true });
  overlay.classList.add('gn-work');

  const bookSel = $('#csq-book', overlay);
  bookSel.innerHTML = '<option value="">All books</option>' + canon.map(b => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)}</option>`).join('');
  const chBox = $('#csq-ch', overlay);
  const qBox = $('#csq-q', overlay);
  const listEl = $('#csq-list', overlay);
  const statusEl = $('#csq-status', overlay);

  function run() {
    const phrase = (qBox.value || '').trim();
    const bookId = bookSel.value;
    const chapter = chBox.value ? Number(chBox.value) : 0;
    if (!phrase) {
      statusEl.textContent = 'Type a word or phrase, then press Search.';
      listEl.innerHTML = '';
      return;
    }
    const hits = [];
    notes.forEach(n => {
      const text = String(n.text || '').trim();
      if (!text || !stemMatch(text, phrase)) return;
      const parsed = bible.parseKey(n.key || '');
      if (!parsed || !parsed.bookId) return;
      if (bookId && parsed.bookId !== bookId) return;
      if (chapter && Number(parsed.chapter) !== chapter) return;
      const name = idToName.get(parsed.bookId) || parsed.bookId;
      hits.push({ part: 'Verse note', title: name + ' ' + parsed.chapter + ':' + parsed.verse, text, bookId: parsed.bookId, chapter: parsed.chapter, key: n.key, view: 'notes' });
    });
    summaries.forEach(n => {
      if (n.kind === 'book') return;
      const answers = Array.isArray(n.answers) ? n.answers : [];
      const keyVerse = String(answers[0] || n.text || n.legacyText || '').trim();
      if (!keyVerse || !stemMatch(keyVerse, phrase)) return;
      const ref = String(n.title || '').trim();
      const m = ref.match(/^((?:[123]\s+)?[A-Za-z]+(?:\s+[A-Za-z]+)?)\s+(\d+)/);
      if (!m) return;
      const bid = nameToId.get(m[1].toLowerCase());
      if (!bid) return;
      if (bookId && bid !== bookId) return;
      if (chapter && Number(m[2]) !== chapter) return;
      hits.push({ part: 'Key verse', title: ref, text: keyVerse, bookId: bid, chapter: Number(m[2]), key: bid + '.' + m[2] + '.1', view: 'summary' });
    });
    structures.forEach(rec => {
      const text = String(rec.outlineText || '').trim();
      if (!text || !stemMatch(text, phrase)) return;
      const parts = String(rec.key || '').split('.');
      if (parts.length < 2) return;
      const bid = parts[0];
      const ch = Number(parts[1]);
      if (bookId && bid !== bookId) return;
      if (chapter && ch !== chapter) return;
      const name = idToName.get(bid) || bid;
      hits.push({ part: 'Literary structure', title: name + ' ' + ch, text, bookId: bid, chapter: ch, key: bid + '.' + ch + '.1', view: 'structure' });
    });
    statusEl.textContent = hits.length ? (hits.length + ' result' + (hits.length === 1 ? '' : 's')) : 'No matches.';
    if (!hits.length) {
      listEl.innerHTML = '<p style="font-size:1rem;color:var(--text);padding:0.4rem 0">No matches.</p>';
      return;
    }
    listEl.innerHTML = hits.map((h, i) => `
      <button type="button" class="xref-item gn-row csq-hit" data-i="${i}" style="width:100%;text-align:left">
        <div class="gn-src">${escapeHtml(h.part)}</div>
        <div class="gn-title">${escapeHtml(h.title)}</div>
        <div class="gn-snip">${hl.snippetHtml(h.text, csMatcher(phrase), { before: 40, after: 110, max: 160 })}</div>
      </button>`).join('');
    $$('.csq-hit', overlay).forEach(btn => {
      btn.onclick = async () => {
        const h = hits[Number(btn.dataset.i)];
        if (!h) return;
        csSearchSession = { overlay };
        overlay.style.display = 'none';
        csOpenedFromSearch = true;
        await openChapterStudyFromVerse(h.key, h.view);
      };
    });
  }

  $('#csq-go', overlay).onclick = run;
  qBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
  $('.search-close', overlay).onclick = () => closeOverlay(overlay);
  setTimeout(() => qBox.focus(), 80);
}


function compareSemver(a, b) {
  const pa = String(a || '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b || '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

async function applyShellUpdate() {
  try {
    // Delete every cache the app may have written
    if (window.caches) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    // Unregister every service worker so the next load starts clean
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
    }
  } catch (_) {}
  // Hard reload that bypasses the HTTP cache as much as the browser allows
  location.reload(true);
}

async function checkForAppUpdate() {
  const status = showOverlay(`
    <div class="panel">
      <button class="close" type="button">×</button>
      <h2>Check for update</h2>
      <p id="upd-msg">This device is v${APP_VERSION}. Asking the site for a newer app file…</p>
      <p style="font-size:0.9em;color:var(--text-dim)">Study data (notes, highlights, imported KJV) stays on this device. Only app files update.</p>
    </div>
  `);
  $('.close', status).onclick = () => closeOverlay(status);
  const msg = $('#upd-msg', status);

  try {
    const resp = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!resp.ok) throw new Error('Could not read version.json (' + resp.status + ')');
    const data = await resp.json();
    const remote = String((data && data.version) || '').trim();
    if (!remote) throw new Error('version.json has no version');

    if (compareSemver(remote, APP_VERSION) > 0) {
      msg.innerHTML = 'Site has <strong>v' + remote + '</strong>. This device has <strong>v' + APP_VERSION + '</strong>.';
      const go = document.createElement('button');
      go.type = 'button';
      go.style.cssText = 'width:100%;margin-top:0.8rem;min-height:52px';
      go.textContent = 'Update now';
      go.onclick = () => {
        if (!confirm('Update this device from v' + APP_VERSION + ' to v' + remote + '? Notes and imported Bible text stay here.')) return;
        msg.textContent = 'Updating app files…';
        applyShellUpdate();
      };
      msg.parentNode.appendChild(go);
      return;
    }

    msg.innerHTML = 'This device already has the latest app on the site: <strong>v' + APP_VERSION + '</strong>.';
  } catch (err) {
    const offline = (typeof navigator !== 'undefined' && navigator.onLine === false);
    msg.innerHTML = (offline
      ? 'Need an internet connection to check the site.'
      : 'Could not check. Connect and try again.') +
      '<br><span style="font-size:0.9em;color:var(--text-dim)">' +
      String(err.message || err) + '</span>';
  }
}

// ---------- Menu (Import, Settings, About) ----------

// ---------- Chapter study (one session: verses, verse notes, chapter summary) ----------
let chapterStudy = null;

function chapterStudyBook() {
  if (!chapterStudy) return null;
  return books.find((b) => b.id === chapterStudy.bookId) || null;
}

function chapterStudyChapter() {
  const book = chapterStudyBook();
  if (!book) return null;
  return (book.chapters || []).find((c) => Number(c.number) === Number(chapterStudy.chapter)) || null;
}

function chapterStudyVerses() {
  const ch = chapterStudyChapter();
  return (ch && ch.verses) ? ch.verses : [];
}

function chapterStudyKey(verseNum) {
  if (!chapterStudy) return '';
  return bible.verseKey(chapterStudy.bookId, chapterStudy.chapter, verseNum);
}

function chapterStudyLabel(verseNum) {
  const book = chapterStudyBook();
  const name = book ? book.name : chapterStudy.bookId;
  return name + ' ' + chapterStudy.chapter + ':' + verseNum;
}

function chapterStudyTitle() {
  const book = chapterStudyBook();
  return (book ? book.name : '') + ' ' + (chapterStudy ? chapterStudy.chapter : '');
}


function noteCopyWithRange(rangeLabel, body) {
  const range = String(rangeLabel || '').trim();
  const text = String(body || '').replace(/\s+$/g, '');
  if (!text) return '';
  if (!range) return text;
  return range + ' ' + text;
}

function fullRangeLabel(bookId, chapter, rangeStr) {
  const r = String(rangeStr || '').trim();
  if (!r) return '';
  const meta = bible.CANONICAL_BOOKS.find((b) => b.id === bookId);
  const name = meta ? meta.name : (bookId || '');
  if (/^\d+:/.test(r)) return (name ? name + ' ' : '') + r;
  if (chapter && /^\d+/.test(r)) return (name ? name + ' ' : '') + chapter + ':' + r;
  return r;
}

async function loadChapterStudyNoteMap() {
  const verses = chapterStudyVerses();
  let privateNotes = [];
  let sharedNotes = [];
  try { privateNotes = await storage.getAllNotes(); } catch (_) { privateNotes = []; }
  try { sharedNotes = await storage.getAllSharedNotes(); } catch (_) { sharedNotes = []; }
  const map = {};
  verses.forEach((v) => {
    const key = chapterStudyKey(v.number);
    const shared = (sharedNotes || []).find((n) => n && Array.isArray(n.verseKeys) && n.verseKeys.includes(key)) || null;
    const priv = (privateNotes || []).find((n) => n && n.key === key) || null;
    if (shared) {
      map[key] = {
        mode: 'shared',
        text: String(shared.text || ''),
        range: String(shared.range || ''),
        imageIds: Array.isArray(shared.imageIds) ? shared.imageIds.slice() : [],
        sharedId: shared.id,
        linkCount: (shared.verseKeys || []).length
      };
    } else {
      map[key] = {
        mode: 'private',
        text: priv ? String(priv.text || '') : '',
        range: priv ? String(priv.range || '') : '',
        imageIds: priv && Array.isArray(priv.imageIds) ? priv.imageIds.slice() : [],
        sharedId: '',
        linkCount: 0
      };
    }
  });
  return map;
}

async function saveChapterStudyNote(key, text) {
  const cached = chapterStudy && chapterStudy.noteMap && chapterStudy.noteMap[key];
  const body = String(text == null ? '' : text);
  const imageIds = cached && Array.isArray(cached.imageIds) ? cached.imageIds.slice() : [];
  if (cached && cached.mode === 'shared' && cached.sharedId) {
    const shared = await storage.findSharedNoteForVerse(key);
    if (!shared) return;
    shared.text = body;
    shared.imageIds = imageIds;
    if (!Array.isArray(shared.verseKeys)) shared.verseKeys = [];
    if (!shared.verseKeys.includes(key)) shared.verseKeys.push(key);
    await storage.saveSharedNote(shared);
    cached.text = body;
    return;
  }
  await storage.setNote(key, body, imageIds);
  if (cached) cached.text = body;
  try { await paintVerseNoteState(key); } catch (_) {}
}

async function flushChapterStudyNotes(overlay) {
  if (!overlay) return;
  const boxes = overlay.querySelectorAll('textarea.cs-note');
  for (const box of boxes) {
    const key = box.dataset.key;
    if (!key) continue;
    const cached = chapterStudy && chapterStudy.noteMap && chapterStudy.noteMap[key];
    const next = box.value || '';
    if (cached && next === cached.text) continue;
    await saveChapterStudyNote(key, next);
  }
}

function rememberChapterStudySummaryCursor(el) {
  if (!chapterStudy || !el || !el.classList || !el.classList.contains('cs-answer')) return;
  chapterStudy.summaryFocus = {
    box: Number(el.dataset.i),
    start: el.selectionStart || 0,
    end: el.selectionEnd || 0
  };
}

function captureChapterStudySummary(overlay) {
  if (!chapterStudy || !overlay) return;
  const boxes = overlay.querySelectorAll('textarea.cs-answer');
  if (!boxes.length) return;
  const active = document.activeElement;
  if (active && active.classList && active.classList.contains('cs-answer')) rememberChapterStudySummaryCursor(active);
  chapterStudy.summaryDraft = Array.from(boxes).map((el) => el.value || '');
  chapterStudy.summaryDirty = true;
}

function restoreChapterStudySummaryFocus(overlay) {
  if (!chapterStudy || !chapterStudy.summaryFocus || !overlay) return;
  const focus = chapterStudy.summaryFocus;
  const box = overlay.querySelector('textarea.cs-answer[data-i="' + focus.box + '"]');
  if (!box) return;
  box.focus();
  const end = box.value.length;
  const start = Math.min(focus.start || 0, end);
  const selEnd = Math.min(focus.end == null ? start : focus.end, end);
  try { box.setSelectionRange(start, selEnd); } catch (_) {}
  keepCaretComfortable(box);
}

async function loadChapterStudySummary() {
  const title = chapterStudyTitle().trim();
  let list = [];
  try { list = await storage.getAllSummaryNotes(); } catch (_) { list = []; }
  const found = fullestSummaryNote(list, title);
  const ref = summaryRefFromTitle(title, 'chapter');
  const lines = summaryQuestionLines('chapter', ref);
  let answers = summaryAnswersFromNote(found, 'chapter');
  const joined = String((found && found.text) || '').trim();
  const legacy = String((found && found.legacyText) || '').trim();
  const source = joined || legacy;
  if (source) {
    const recovered = answersFromSummaryText(source, lines);
    answers = answers.map((a, i) => (String(a || '').trim() ? a : (recovered[i] || '')));
  }
  const chapterImages = Array.isArray(found && found.chapterImages)
    ? found.chapterImages.map((im) => ({
        id: String(im && im.id || ''),
        explanation: String(im && im.explanation || '')
      })).filter((im) => im.id)
    : [];
  return {
    id: found && found.id,
    createdAt: found && found.createdAt,
    legacyText: found && found.legacyText ? String(found.legacyText) : '',
    answers,
    chapterImages
  };
}

async function saveChapterStudySummary(overlay) {
  if (!chapterStudy) return;
  captureChapterStudySummary(overlay);
  const draft = chapterStudy.summaryDraft;
  if (!draft) return;
  const loaded = chapterStudy.summaryLoaded || await loadChapterStudySummary();
  chapterStudy.summaryLoaded = loaded;
  const title = chapterStudyTitle().trim();
  const ref = summaryRefFromTitle(title, 'chapter');
  const lines = summaryQuestionLines('chapter', ref);
  const prev = (loaded.answers || []).slice();
  const answers = draft.slice(0, lines.length);
  while (answers.length < lines.length) answers.push('');
  // Never replace a non-empty stored answer with a blank unless the user confirms.
  const cleared = [];
  for (let i = 0; i < answers.length; i++) {
    const was = String(prev[i] || '').trim();
    const now = String(answers[i] || '').trim();
    if (was && !now) {
      cleared.push(lines[i] || ('answer ' + (i + 1)));
    }
  }
  if (cleared.length) {
    const msg = 'This will clear previously saved notes for:\n\n' + cleared.join('\n') + '\n\nContinue?';
    if (!confirm(msg)) {
      // Restore the previous non-empty answers and do not write.
      chapterStudy.summaryDraft = prev.slice();
      chapterStudy.summaryDirty = false;
      return;
    }
  }
  // For any remaining blanks, keep the previously stored non-empty value (safety).
  for (let i = 0; i < answers.length; i++) {
    if (!String(answers[i] || '').trim() && String(prev[i] || '').trim()) {
      answers[i] = prev[i];
    }
  }
  const keptLegacy = loaded.legacyText || '';
  const joined = joinSummaryText(lines, answers);
  const text = String(keptLegacy).trim()
    ? (String(keptLegacy).replace(/\s+$/g, '') + '\n\n' + joined)
    : joined;
  const saved = await storage.saveSummaryNote({
    id: loaded.id,
    kind: 'chapter',
    title,
    ref,
    answers,
    legacyText: keptLegacy,
    text,
    createdAt: loaded.createdAt,
    chapterImages: loaded.chapterImages || []
  });
  chapterStudy.summaryLoaded = {
    id: saved.id,
    createdAt: saved.createdAt,
    legacyText: keptLegacy,
    answers,
    chapterImages: loaded.chapterImages || []
  };
  chapterStudy.summaryDraft = answers.slice();
  chapterStudy.summaryDirty = false;
}


async function saveChapterStudyImages() {
  if (!chapterStudy) return;
  if (!chapterStudy.summaryLoaded) chapterStudy.summaryLoaded = await loadChapterStudySummary();
  const loaded = chapterStudy.summaryLoaded;
  const title = chapterStudyTitle().trim();
  const ref = summaryRefFromTitle(title, 'chapter');
  const images = (chapterStudy.chapterImages || []).map((im) => ({
    id: String(im.id || ''),
    explanation: String(im.explanation || '')
  })).filter((im) => im.id);
  let stored = null;
  try {
    const all = await storage.getAllSummaryNotes();
    stored = (all || []).find((n) => n && loaded.id && n.id === loaded.id) || null;
  } catch (_) {}
  const saved = await storage.saveSummaryNote({
    id: loaded.id,
    kind: 'chapter',
    title,
    ref,
    answers: (stored && stored.answers) || loaded.answers || [],
    legacyText: (stored && stored.legacyText) || loaded.legacyText || '',
    text: (stored && stored.text) || loaded.text || '',
    chapterImages: images,
    createdAt: (stored && stored.createdAt) || loaded.createdAt
  });
  if (saved && saved.id) {
    loaded.id = saved.id;
    loaded.chapterImages = images;
  }
  chapterStudy.summaryLoaded = loaded;
}


function chapterStudyColoredHtml(text, key) {
  const plain = text || '';
  const raw = (chapterStudy && chapterStudy.highlightMap && chapterStudy.highlightMap[key]) || [];
  const ranges = normalizeRanges(raw, plain.length);
  return buildColoredHtml(plain, ranges, false);
}

async function ensureChapterStudyHighlights(force) {
  if (!chapterStudy) return;
  if (chapterStudy.highlightMap && !force) return;
  const verses = chapterStudyVerses();
  const keys = verses.map((v) => chapterStudyKey(v.number));
  let maps = { highlightMap: {} };
  try {
    maps = await storage.getChapterVerseMaps(keys);
  } catch (_) {}
  chapterStudy.highlightMap = Object.assign({}, maps.highlightMap || {});
}

function captureSelectionFromStudyEl(textEl, key) {
  if (!textEl || !key) return null;
  const result = getSelectionOffsets(textEl);
  if (!result) return null;
  pendingSelection = { key, start: result.start, end: result.end, text: result.text };
  return pendingSelection;
}

function lockStudySelection(key, textEl) {
  let locked = null;
  if (pendingSelection && pendingSelection.key === key && pendingSelection.end > pendingSelection.start) {
    locked = {
      key: pendingSelection.key,
      start: pendingSelection.start,
      end: pendingSelection.end,
      text: pendingSelection.text
    };
  }
  if (!locked && textEl) {
    const live = captureSelectionFromStudyEl(textEl, key);
    if (live) locked = live;
  }
  if (locked && locked.text) {
    const plain = (textEl && textEl.textContent) || '';
    const selText = stripLeadingVerseNum(String(locked.text)).trim();
    if (selText && plain && selText.length < plain.length) {
      let located = locateSelected(plain, selText, locked.start || 0);
      if (!located && plain.startsWith(selText)) located = { start: 0, end: selText.length };
      if (!located) located = locateSelected(plain, selText, 0);
      if (located && (located.end - located.start) < plain.length) {
        locked = { key, start: located.start, end: located.end, text: plain.slice(located.start, located.end) };
      }
    }
  }
  return locked;
}

async function refreshAfterChapterStudyColor(overlay) {
  pendingSelection = null;
  try { window.getSelection().removeAllRanges(); } catch (_) {}
  paintChapterStudyStrip(overlay);
  await paintChapterStudyBody(overlay);
  try {
    if (currentBookId && currentChapter) {
      const main = document.getElementById('main');
      const scrollTop = main ? main.scrollTop : 0;
      await renderChapter(currentBookId, currentChapter, { preserveScroll: scrollTop });
    }
  } catch (_) {}
}

async function applyChapterStudyColor(overlay, key, colorId, sel, senseResolved) {
  const parsed = bible.parseKey(key);
  const plain = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || '';
  const planned = precision.planColorApply(plain, colorId, parsed.bookId, sel, senseResolved ? { senseResolved: true } : null);
  if (planned.needSense) {
    openChapterStudySensePanel(overlay, key, colorId, sel, planned);
    return;
  }
  let ranges = normalizeRanges(await storage.getHighlights(key), plain.length);
  ranges = precision.mergeRanges(
    planned.mode === 'whole-verse' ? [] : ranges,
    planned.ranges,
    plain.length
  );
  if (planned.mode === 'whole-verse') ranges = planned.ranges;
  await storage.setHighlights(key, ranges);
  if (chapterStudy) {
    if (!chapterStudy.highlightMap) chapterStudy.highlightMap = {};
    chapterStudy.highlightMap[key] = ranges;
  }
  closeChapterStudyColorPanel(overlay);
  if (planned.note) showAppStatus(planned.note, 'ok');
  await refreshAfterChapterStudyColor(overlay);
}

async function clearChapterStudySelection(overlay, key, sel) {
  if (!sel || sel.end <= sel.start) {
    showAppStatus('Select the words to clear first.', 'fail');
    return;
  }
  const parsed = bible.parseKey(key);
  const plain = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || '';
  const ranges = normalizeRanges(await storage.getHighlights(key), plain.length);
  const punched = [];
  for (const r of ranges) {
    if (r.end <= sel.start || r.start >= sel.end) punched.push(r);
    else {
      if (r.start < sel.start) punched.push({ color: r.color, start: r.start, end: sel.start });
      if (r.end > sel.end) punched.push({ color: r.color, start: sel.end, end: r.end });
    }
  }
  await storage.setHighlights(key, punched);
  if (chapterStudy) {
    if (!chapterStudy.highlightMap) chapterStudy.highlightMap = {};
    chapterStudy.highlightMap[key] = punched;
  }
  closeChapterStudyColorPanel(overlay);
  showAppStatus('Cleared color on the selected words.', 'ok');
  await refreshAfterChapterStudyColor(overlay);
}

async function clearChapterStudyVerse(overlay, key) {
  await storage.setHighlights(key, []);
  if (chapterStudy) {
    if (!chapterStudy.highlightMap) chapterStudy.highlightMap = {};
    chapterStudy.highlightMap[key] = [];
  }
  closeChapterStudyColorPanel(overlay);
  showAppStatus('Cleared colors on this verse.', 'ok');
  await refreshAfterChapterStudyColor(overlay);
}

function closeChapterStudyColorPanel(overlay) {
  const old = overlay && overlay.querySelector('#cs-color-panel');
  if (old) old.remove();
}

function openChapterStudyColorPanel(overlay, key, textEl) {
  closeChapterStudyColorPanel(overlay);
  const sel = lockStudySelection(key, textEl);
  const parsed = bible.parseKey(key);
  const book = books.find((b) => b.id === parsed.bookId);
  const ref = (book ? book.name : parsed.bookId) + ' ' + parsed.chapter + ':' + parsed.verse;
  const selHtml = sel
    ? '<p class="cs-color-sel">Selected: “' + escapeHtml(sel.text.slice(0, 80)) + (sel.text.length > 80 ? '…' : '') + '”</p>'
    : '<p class="cs-color-sel">No selection — color applies to the whole verse.</p>';
  const chips = analyze.allColors().map((c) =>
    '<button type="button" class="cs-color-chip" data-color="' + escapeHtml(c.id) + '" title="' + escapeHtml(c.label + ' — ' + c.meaning) + '">' +
      '<span class="swatch" style="background:' + c.hex + '"></span>' +
      '<span>' + escapeHtml(c.meaning) + '</span>' +
    '</button>'
  ).join('');
  const panel = document.createElement('div');
  panel.id = 'cs-color-panel';
  panel.className = 'cs-color-panel';
  panel.innerHTML =
    '<div class="cs-color-top">' +
      '<strong>' + escapeHtml(ref) + '</strong>' +
      '<button type="button" id="cs-color-done">Done</button>' +
    '</div>' +
    selHtml +
    '<div class="cs-color-chips">' + chips + '</div>' +
    '<div class="cs-color-extra">' +
      '<button type="button" id="cs-color-clear-sel">Clear selected</button>' +
      '<button type="button" id="cs-color-clear-all">Clear verse</button>' +
    '</div>';
  const scroll = overlay.querySelector('.cs-scroll') || overlay;
  scroll.appendChild(panel);
  panel.querySelector('#cs-color-done').onclick = () => closeChapterStudyColorPanel(overlay);
  panel.querySelectorAll('.cs-color-chip').forEach((btn) => {
    btn.onclick = () => applyChapterStudyColor(overlay, key, btn.dataset.color, sel, false);
  });
  panel.querySelector('#cs-color-clear-sel').onclick = () => clearChapterStudySelection(overlay, key, sel);
  panel.querySelector('#cs-color-clear-all').onclick = () => clearChapterStudyVerse(overlay, key);
  panel.scrollIntoView({ block: 'nearest' });
}

function openChapterStudySensePanel(overlay, key, colorId, sel, planned) {
  closeChapterStudyColorPanel(overlay);
  const token = planned.needSense;
  const choices = precision.senseChoices(token.key) || [];
  const panel = document.createElement('div');
  panel.id = 'cs-color-panel';
  panel.className = 'cs-color-panel';
  panel.innerHTML =
    '<div class="cs-color-top"><strong>Pick the sense</strong><button type="button" id="cs-color-done">Cancel</button></div>' +
    '<p class="cs-color-sel">' + escapeHtml(planned.note || 'This word has more than one sense.') + '</p>' +
    '<div class="cs-color-extra">' +
      choices.map((c) => '<button type="button" data-sense="' + escapeHtml(c.id) + '" data-color="' + escapeHtml(c.colorId || '') + '">' + escapeHtml(c.label) + '</button>').join('') +
    '</div>';
  const scroll = overlay.querySelector('.cs-scroll') || overlay;
  scroll.appendChild(panel);
  panel.querySelector('#cs-color-done').onclick = () => closeChapterStudyColorPanel(overlay);
  panel.querySelectorAll('[data-sense]').forEach((btn) => {
    btn.onclick = async () => {
      const senseColor = btn.dataset.color;
      if (!senseColor) {
        closeChapterStudyColorPanel(overlay);
        showAppStatus('Left unpainted — sense is not a color subject.', 'ok');
        return;
      }
      const choice = choices.find((c) => c.id === btn.dataset.sense);
      const parsed = bible.parseKey(key);
      const plain = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || '';
      const span = precision.identifySpan(plain, token, btn.dataset.sense) || token;
      const reason = (choice && choice.reason) || 'Sense kept';
      const useSel = { start: span.start, end: span.end };
      await applyChapterStudyColor(overlay, key, senseColor, useSel, true);
    };
  });
}

function wireChapterStudyColorButtons(overlay) {
  overlay.querySelectorAll('.cs-color').forEach((btn) => {
    const early = (e) => {
      const row = btn.closest('.cs-row');
      const textEl = row && row.querySelector('.cs-verse-text');
      const key = btn.dataset.key;
      if (textEl && key) captureSelectionFromStudyEl(textEl, key);
    };
    btn.addEventListener('pointerdown', early, { capture: true });
    btn.addEventListener('touchstart', early, { capture: true, passive: true });
    btn.addEventListener('mousedown', early, { capture: true });
    btn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const row = btn.closest('.cs-row');
      const textEl = row && row.querySelector('.cs-verse-text');
      const key = btn.dataset.key;
      if (!key) return;
      if (!(pendingSelection && pendingSelection.key === key)) {
        captureSelectionFromStudyEl(textEl, key);
      }
      openChapterStudyColorPanel(overlay, key, textEl);
    };
  });
}

function paintChapterStudyStrip(overlay) {
  const strip = overlay.querySelector('#cs-strip');
  const verseSelect = overlay.querySelector('#cs-verse-select');
  if (!strip || !chapterStudy) return;
  const verses = chapterStudyVerses();
  const hit = verses.find((v) => Number(v.number) === Number(chapterStudy.verse)) || verses[0];
  if (!hit) {
    strip.textContent = '';
    if (verseSelect) verseSelect.value = '';
    return;
  }
  chapterStudy.verse = Number(hit.number);
  if (verseSelect) verseSelect.value = String(hit.number);
  strip.innerHTML = '<strong>' + escapeHtml(chapterStudyLabel(hit.number)) + '</strong> ' + chapterStudyColoredHtml(hit.text || '', chapterStudyKey(hit.number));
}

function markChapterStudyVerse(overlay, skipScroll) {
  overlay.querySelectorAll('.cs-row').forEach((row) => {
    row.classList.toggle('cs-on', Number(row.dataset.verse) === Number(chapterStudy.verse));
  });
  if (skipScroll) return;
  const on = overlay.querySelector('.cs-row.cs-on');
  const scroller = overlay.querySelector('.cs-scroll');
  if (!on || !scroller) return;
  const top = on.offsetTop - scroller.offsetTop;
  scroller.scrollTop = Math.max(0, top - 8);
}

async function paintChapterStudyBody(overlay) {
  const body = overlay.querySelector('#cs-body');
  if (!body || !chapterStudy) return;
  const view = chapterStudy.view || 'verses';
  const verses = chapterStudyVerses();
  if (view === 'verses' || view === 'notes') {
    await ensureChapterStudyHighlights(false);
  }
  if (view === 'notes') {
    if (!chapterStudy.noteMap) chapterStudy.noteMap = await loadChapterStudyNoteMap();
    body.innerHTML = verses.map((v) => {
      const key = chapterStudyKey(v.number);
      const note = chapterStudy.noteMap[key] || { mode: 'private', text: '', imageIds: [], linkCount: 0 };
      const shared = note.mode === 'shared'
        ? ('<p class="cs-meta">Shared note — edit here updates all ' + note.linkCount + ' linked verses. Images stay attached.</p>')
        : (note.imageIds && note.imageIds.length
          ? '<p class="cs-meta">Image stays on this note. The verse Note tool still edits images.</p>'
          : '');
      return '<article class="cs-row" data-verse="' + v.number + '" data-key="' + escapeHtml(key) + '">' +
        '<div class="cs-row-head">' +
          '<button type="button" class="cs-pick" data-verse="' + v.number + '">' + escapeHtml(chapterStudyLabel(v.number)) + '</button>' +
          '<button type="button" class="cs-sect-note" data-verse="' + v.number + '">Section</button>' +
          '<button type="button" class="cs-color" data-verse="' + v.number + '" data-key="' + escapeHtml(key) + '">Color</button>' +
          '<button type="button" class="cs-copy-note" data-verse="' + v.number + '" data-key="' + escapeHtml(key) + '">Copy</button>' +
        '</div>' +
        '<p class="cs-verse-text">' + chapterStudyColoredHtml(v.text || '', key) + '</p>' +
        shared +
        '<textarea class="cs-note" data-key="' + escapeHtml(key) + '" rows="4" placeholder="Verse note" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">' + escapeHtml(note.text || '') + '</textarea>' +
        '</article>';
    }).join('') + '<button type="button" id="cs-copy-notes" style="width:100%;margin-top:0.6rem;min-height:48px">Copy these verse notes</button>';
    body.querySelectorAll('.cs-pick').forEach((btn) => {
      btn.onclick = () => setChapterStudyVerse(overlay, Number(btn.dataset.verse));
    });
    getStructureRec(chapterStudy.bookId + '.' + chapterStudy.chapter).then((rec) => {
      const s = rec && rec.structure;
      if (!s) return;
      body.querySelectorAll('.cs-sect-note').forEach((btn) => {
        const vnum = Number(btn.dataset.verse);
        const el = sectionForVerse(s, vnum);
        if (el) {
          btn.textContent = el.label + ' ' + el.range;
          btn.onclick = () => {
            const idx = s.elements.indexOf(el);
            const id = 'el-' + idx;
            rememberLastSection(chapterStudy.bookId, chapterStudy.chapter, id);
            switchChapterStudyView(overlay, 'structure');
            setTimeout(() => scrollToStructSection(overlay, id), 150);
          };
        } else {
          btn.hidden = true;
        }
      });
    }).catch(() => {});
    body.querySelectorAll('.cs-copy-note').forEach((btn) => {
      btn.onclick = async () => {
        const key = btn.dataset.key;
        if (!key) return;
        const box = body.querySelector('textarea.cs-note[data-key="' + key + '"]');
        const text = (box ? box.value : ((chapterStudy.noteMap && chapterStudy.noteMap[key] && chapterStudy.noteMap[key].text) || '')).trim();
        if (!text) {
          showAppStatus('No note on this verse.', 'fail');
          return;
        }
        const note = chapterStudy.noteMap && chapterStudy.noteMap[key];
        const rangeLabel = note && note.range
          ? fullRangeLabel(chapterStudy.bookId, chapterStudy.chapter, note.range)
          : '';
        const ok = await copyText(noteCopyWithRange(rangeLabel, text));
        showAppStatus(ok ? 'Copied note.' : 'Could not copy.', ok ? 'ok' : 'fail');
      };
    });
    body.querySelectorAll('textarea.cs-note').forEach((box) => {
      box.addEventListener('focus', () => {
        const row = box.closest('.cs-row');
        if (row) setChapterStudyVerse(overlay, Number(row.dataset.verse), true);
        setTimeout(() => {
          const host = box.closest('.cs-scroll');
          if (host) {
            const br = box.getBoundingClientRect();
            const hr = host.getBoundingClientRect();
            const fullyVisible = br.top >= hr.top + 8 && br.bottom <= hr.bottom - 24;
            if (!fullyVisible) {
              box.scrollIntoView({ block: 'nearest', behavior: 'instant' });
            }
          }
        }, 40);
      });
      box.addEventListener('keydown', (e) => e.stopPropagation());
      box.addEventListener('keyup', (e) => e.stopPropagation());
      box.addEventListener('input', (e) => e.stopPropagation());
      box.addEventListener('blur', async () => {
        try { await saveChapterStudyNote(box.dataset.key, box.value || ''); } catch (_) {
          showAppStatus('Could not save that verse note.', 'fail');
        }
      });
      attachChapterStudyKeyboardFix(box);
    });
    const copyBtn = body.querySelector('#cs-copy-notes');
    if (copyBtn) copyBtn.onclick = () => copyChapterStudyNotes(overlay);
  } else if (view === 'structure') {
    const userKey = chapterStudy.bookId + '.' + chapterStudy.chapter;
    const userRec = await getStructureRec(userKey).catch(() => null);
    let structure = userRec && userRec.structure;
    // Prefer a saved parsed structure. Fall back to parsing the outline text the user loaded/saved,
    // then to the built-in literaryStructures map.
    if (!structure || !Array.isArray(structure.elements) || !structure.elements.length) {
      if (userRec && userRec.outlineText && String(userRec.outlineText).trim()) {
        structure = parseStructureFromOutline(userRec.outlineText);
      }
    }
    if (!structure || !Array.isArray(structure.elements) || !structure.elements.length) {
      const book = chapterStudyBook();
      const staticData = book ? getLiteraryStructure(book.name, chapterStudy.chapter) : null;
      if (staticData && Array.isArray(staticData.outline) && staticData.outline.length) {
        const outlineText = staticData.outline.map(item =>
          (item.label || '') + '  ' + (item.range || '') + (item.note ? '  —  ' + item.note : '')
        ).join('\n');
        structure = parseStructureFromOutline(outlineText);
      }
    }
    if (structure && Array.isArray(structure.elements) && structure.elements.length) {
      if (!chapterStudy.structDraft) chapterStudy.structDraft = JSON.parse(JSON.stringify(structure));
      const s = chapterStudy.structDraft;
      let html = '<p class="cs-meta">Literary structure analysis. Each section and pair has its own fields. Use the Key verse tab for the four-question overview.</p>';
      s.elements.forEach((el, ei) => {
        const sid = 'el-' + ei;
        html += '<div class="struct-el" data-sect="' + sid + '" style="margin:0.45rem 0;padding:0.4rem 0.5rem;border:1px solid var(--border);border-radius:8px">';
        html += '<h3 style="margin:0 0 0.25rem;font-size:1rem">' + escapeHtml(el.label) + ' (' + escapeHtml(el.range) + ') — ' + escapeHtml(el.note || '') + '</h3>';
        INDIVIDUAL_PROMPTS.forEach((p, pi) => {
          const val = (el.answers && el.answers[pi]) || '';
          html += '<p class="sn-q-label">' + escapeHtml(p) + '</p>' +
            '<textarea class="cs-answer sn-answer cs-struct-answer" data-kind="el" data-ei="' + ei + '" data-pi="' + pi + '" rows="4">' + escapeHtml(val) + '</textarea>';
        });
        html += '</div>';
      });
      (s.groups || []).forEach((g, gi) => {
        const sid = 'grp-' + gi;
        html += '<div class="struct-group" data-sect="' + sid + '" style="margin:0.45rem 0;padding:0.4rem 0.5rem;border:1px solid var(--accent);border-radius:8px">';
        html += '<h3 style="margin:0 0 0.25rem;font-size:1rem">' + escapeHtml(g.labels.join(' / ')) + ' together</h3>';
        COMBINED_PROMPTS.forEach((p, pi) => {
          const val = (g.answers && g.answers[pi]) || '';
          html += '<p class="sn-q-label">' + escapeHtml(p) + '</p>' +
            '<textarea class="cs-answer sn-answer cs-struct-answer" data-kind="group" data-gi="' + gi + '" data-pi="' + pi + '" rows="4">' + escapeHtml(val) + '</textarea>';
        });
        html += '</div>';
      });
      html += '<button type="button" id="cs-save-struct" style="width:100%;margin-top:0.7rem;min-height:52px">Save structure analysis</button>';
      body.innerHTML = html;
      body.querySelectorAll('textarea.cs-struct-answer').forEach((box) => {
        box.addEventListener('focus', () => {
          const kind = box.dataset.kind;
          const id = kind === 'el' ? ('el-' + box.dataset.ei) : ('grp-' + box.dataset.gi);
          rememberLastSection(chapterStudy.bookId, chapterStudy.chapter, id);
          updateSectionBar(overlay);
        });
        const saveStructNow = async () => {
          try {
            await storage.saveLiteraryStructure(userKey, userRec.outlineText || '', s);
            chapterStudy.structDirty = false;
            showAppStatus('Structure analysis saved.', 'ok');
            updateSectionBar(overlay);
          } catch (_) {
            showAppStatus('Could not save structure analysis.', 'fail');
          }
        };
        box.addEventListener('input', () => {
          const kind = box.dataset.kind;
          const pi = Number(box.dataset.pi);
          if (kind === 'el') {
            const ei = Number(box.dataset.ei);
            if (!s.elements[ei].answers) s.elements[ei].answers = ['','','','',''];
            s.elements[ei].answers[pi] = box.value || '';
          } else if (kind === 'group') {
            const gi = Number(box.dataset.gi);
            if (!s.groups[gi].answers) s.groups[gi].answers = ['','',''];
            s.groups[gi].answers[pi] = box.value || '';
          }
          chapterStudy.structDirty = true;
        });
        box.addEventListener('blur', () => {
          if (chapterStudy.structDirty) saveStructNow();
        });
        attachChapterStudyKeyboardFix(box);
      });
      const saveStruct = body.querySelector('#cs-save-struct');
      if (saveStruct) {
        saveStruct.onclick = async () => {
          try {
            await storage.saveLiteraryStructure(userKey, userRec.outlineText || '', s);
            chapterStudy.structDirty = false;
            showAppStatus('Structure analysis saved.', 'ok');
            updateSectionBar(overlay);
          } catch (_) {
            showAppStatus('Could not save structure analysis.', 'fail');
          }
        };
      }
      updateSectionBar(overlay);
      const last = recallLastSection(chapterStudy.bookId, chapterStudy.chapter);
      if (last) setTimeout(() => scrollToStructSection(overlay, last), 80);
    } else {
      const pendingDraft = loadStructDraft(userKey).trim();
      body.innerHTML = pendingDraft
        ? '<p class="cs-meta"><b>You typed an outline for this chapter, but it was never saved.</b> Until it is saved, Chapter study and the letter buttons cannot use it.</p>' +
          '<pre style="white-space:pre-wrap;font-family:inherit;margin:0.4rem 0;padding:0.5rem;border:1px solid var(--border);border-radius:8px;line-height:1.4">' + escapeHtml(pendingDraft) + '</pre>' +
          '<button type="button" id="cs-save-draft-struct" style="width:100%;margin-top:0.6rem;min-height:52px">Save this outline</button>' +
          '<button type="button" id="cs-define-struct" class="quiet" style="width:100%;margin-top:0.4rem;min-height:48px">Edit it first</button>'
        : '<p class="cs-meta">No literary structure is defined for this chapter yet.</p>' +
          '<button type="button" id="cs-define-struct" style="width:100%;margin-top:0.6rem;min-height:52px">Define literary structure</button>';
      const saveDraftBtn = body.querySelector('#cs-save-draft-struct');
      if (saveDraftBtn) {
        saveDraftBtn.onclick = async () => {
          try { await saveStructDraftAsStructure(userKey); } catch (_) {
            showAppStatus('Could not save the outline.', 'fail');
          }
        };
      }
      const defineBtn = body.querySelector('#cs-define-struct');
      if (defineBtn) {
        defineBtn.onclick = () => {
          const book = chapterStudyBook();
          if (book) openChapterStructure(book, chapterStudy.chapter);
        };
      }
    }
  } else if (view === 'summary') {
    if (!chapterStudy.summaryLoaded) chapterStudy.summaryLoaded = await loadChapterStudySummary();
    if (!chapterStudy.summaryDraft) chapterStudy.summaryDraft = chapterStudy.summaryLoaded.answers.slice();
    const title = chapterStudyTitle().trim();
    const ref = summaryRefFromTitle(title, 'chapter');
    const lines = summaryQuestionLines('chapter', ref);
    body.innerHTML = '<p class="cs-meta">Four-question chapter summary. Saving here writes that summary. Use the Structure tab for the literary analysis.</p>' +
      lines.map((line, i) => {
        const val = chapterStudy.summaryDraft[i] == null ? '' : chapterStudy.summaryDraft[i];
        return '<p class="sn-q-label">' + escapeHtml(line) + '</p>' +
          '<textarea class="cs-answer sn-answer" data-i="' + i + '" rows="4">' + escapeHtml(val) + '</textarea>' +
          '<button type="button" class="cs-copy-answer" data-i="' + i + '" style="width:100%;margin:0.1rem 0 0.55rem;min-height:40px;font-size:0.95rem">Copy this answer</button>';
      }).join('') +
      '<button type="button" id="cs-copy-summary" style="width:100%;margin-top:0.7rem;min-height:48px">Copy this summary</button>' +
      '<button type="button" id="cs-save-summary" style="width:100%;margin-top:0.45rem;min-height:52px">Save chapter summary</button>';
    body.querySelectorAll('textarea.cs-answer').forEach((box) => {
      box.addEventListener('focus', () => {
        rememberChapterStudySummaryCursor(box);
      });
      box.addEventListener('keydown', (e) => e.stopPropagation());
      box.addEventListener('keyup', (e) => {
        e.stopPropagation();
        rememberChapterStudySummaryCursor(box);
      });
      box.addEventListener('pointerup', () => rememberChapterStudySummaryCursor(box));
      box.addEventListener('input', (e) => {
        e.stopPropagation();
        if (chapterStudy) {
          const i = Number(box.dataset.i);
          if (!chapterStudy.summaryDraft) chapterStudy.summaryDraft = [];
          chapterStudy.summaryDraft[i] = box.value || '';
          chapterStudy.summaryDirty = true;
        }
        rememberChapterStudySummaryCursor(box);
      });
      growSummaryBox(box);
      attachChapterStudyKeyboardFix(box);
    });
    body.querySelectorAll('button.cs-copy-answer').forEach((btn) => {
      btn.onclick = async () => {
        const i = Number(btn.dataset.i);
        const box = body.querySelector('textarea.cs-answer[data-i="' + i + '"]');
        const text = box ? String(box.value || '') : '';
        if (!text.trim()) {
          showAppStatus('Nothing to copy.', 'fail');
          return;
        }
        try {
          const ok = await copyText(text);
          showAppStatus(ok ? 'Copied this answer.' : 'Could not copy.', ok ? 'ok' : 'fail');
        } catch (_) {
          showAppStatus('Could not copy this answer.', 'fail');
        }
      };
    });
    if (chapterStudy.summaryFocus) {
      setTimeout(() => restoreChapterStudySummaryFocus(overlay), 0);
      setTimeout(() => restoreChapterStudySummaryFocus(overlay), 60);
    }
    const copyBtn = body.querySelector('#cs-copy-summary');
    if (copyBtn) {
      copyBtn.onclick = async () => {
        try {
          captureChapterStudySummary(overlay);
          const title = chapterStudyTitle().trim();
          const answers = (chapterStudy.summaryDraft || []).slice();
          const loaded = chapterStudy.summaryLoaded || {};
          const page = {
            title,
            kind: 'Chapter summary',
            blocks: summaryBlocksFromAnswers(title, SUMMARY_CHAPTER_QS, answers, loaded.legacyText || '')
          };
          const ok = await copyText(studyPagePlain(page));
          showAppStatus(ok ? 'Copied this summary.' : 'Could not copy.', ok ? 'ok' : 'fail');
        } catch (_) {
          showAppStatus('Could not copy this summary.', 'fail');
        }
      };
    }
    const saveBtn = body.querySelector('#cs-save-summary');
    if (saveBtn) {
      saveBtn.onclick = async () => {
        try {
          await saveChapterStudySummary(overlay);
          showAppStatus('Chapter summary saved.', 'ok');
        } catch (_) {
          showAppStatus('Could not save the chapter summary.', 'fail');
        }
      };
    }
  } else if (view === 'images') {
    if (!chapterStudy.summaryLoaded) chapterStudy.summaryLoaded = await loadChapterStudySummary();
    if (!chapterStudy.chapterImages) {
      chapterStudy.chapterImages = (chapterStudy.summaryLoaded.chapterImages || []).map((im) => ({
        id: im.id,
        explanation: im.explanation || ''
      }));
    }
    const imgs = chapterStudy.chapterImages;
    body.innerHTML = '<p class="cs-meta">Add one image, write its description, then add another if you need it. Descriptions save as you leave the box.</p>' +
      '<div id="cs-img-list"></div>' +
      '<label class="img-add" id="cs-img-add">' +
        '<span id="cs-img-add-label">Add image</span>' +
        '<input type="file" id="cs-img-file" accept="image/*" hidden>' +
      '</label>';
    const listEl = body.querySelector('#cs-img-list');
    const addLabel = body.querySelector('#cs-img-add-label');
    async function paintImages(focusIndex) {
      if (addLabel) addLabel.textContent = imgs.length ? 'Add another image' : 'Add image';
      if (!imgs.length) {
        listEl.innerHTML = '<p class="theme-note">No image yet.</p>';
        return;
      }
      listEl.innerHTML = imgs.map((im, i) =>
        '<article class="img-card" data-i="' + i + '">' +
          '<p class="img-card-n">Image ' + (i + 1) + '</p>' +
          '<button type="button" class="img-card-open" data-src-id="' + escapeHtml(im.id) + '" aria-label="Open image ' + (i + 1) + ' full size">' +
            '<img class="img-card-pic" alt="Image ' + (i + 1) + '" data-src-id="' + escapeHtml(im.id) + '">' +
            '<span class="img-card-hint">Tap for full size</span>' +
          '</button>' +
          '<label class="img-card-label" for="cs-img-exp-' + i + '">Description</label>' +
          '<textarea class="img-card-text" id="cs-img-exp-' + i + '" data-i="' + i + '" rows="5" placeholder="What does this image show?"></textarea>' +
          '<button type="button" class="img-card-remove" data-i="' + i + '">Remove this image</button>' +
        '</article>'
      ).join('');
      listEl.querySelectorAll('.img-card-text').forEach((box) => {
        const i = Number(box.dataset.i);
        box.value = imgs[i] ? (imgs[i].explanation || '') : '';
      });
      for (const img of listEl.querySelectorAll('img[data-src-id]')) {
        const url = await noteImageObjectUrl(img.getAttribute('data-src-id'));
        if (url) img.src = url;
      }
      listEl.querySelectorAll('.img-card-open').forEach((btn) => {
        btn.onclick = async () => {
          const url = await noteImageObjectUrl(btn.getAttribute('data-src-id'));
          openNoteImageViewer(url, 'Image');
        };
      });
      listEl.querySelectorAll('.img-card-text').forEach((box) => {
        box.addEventListener('input', () => {
          const i = Number(box.dataset.i);
          if (imgs[i]) imgs[i].explanation = box.value;
        });
        box.addEventListener('blur', async () => {
          const i = Number(box.dataset.i);
          if (imgs[i]) imgs[i].explanation = box.value;
          try { await saveChapterStudyImages(); } catch (_) {}
        });
        attachChapterStudyKeyboardFix(box);
      });
      listEl.querySelectorAll('.img-card-remove').forEach((btn) => {
        btn.onclick = async () => {
          const i = Number(btn.dataset.i);
          const removed = imgs.splice(i, 1)[0];
          if (removed && removed.id) {
            try { await storage.deleteNoteImage(removed.id); } catch (_) {}
            revokeNoteImageUrl(removed.id);
          }
          await saveChapterStudyImages();
          await paintImages();
        };
      });
      if (focusIndex != null) {
        const box = listEl.querySelector('#cs-img-exp-' + focusIndex);
        if (box) {
          box.scrollIntoView({ block: 'center' });
          box.focus();
        }
      }
    }
    await paintImages();
    const fileInput = body.querySelector('#cs-img-file');
    if (fileInput) {
      fileInput.onchange = async () => {
        const file = fileInput.files && fileInput.files[0];
        fileInput.value = '';
        if (!file) return;
        if (!String(file.type || '').startsWith('image/')) {
          alert('Please choose an image.');
          return;
        }
        try {
          const rec = await storage.saveNoteImage(file);
          imgs.push({ id: rec.id, explanation: '' });
          await saveChapterStudyImages();
          await paintImages(imgs.length - 1);
        } catch (_) {
          alert('Could not save that image.');
        }
      };
    }
  } else {
    body.innerHTML = verses.map((v) => {
      const key = chapterStudyKey(v.number);
      return '<article class="cs-row" data-verse="' + v.number + '" data-key="' + escapeHtml(key) + '">' +
        '<div class="cs-row-head">' +
          '<button type="button" class="cs-pick" data-verse="' + v.number + '">' + escapeHtml(chapterStudyLabel(v.number)) + '</button>' +
          '<button type="button" class="cs-color" data-verse="' + v.number + '" data-key="' + escapeHtml(key) + '">Color</button>' +
        '</div>' +
        '<p class="cs-verse-text">' + chapterStudyColoredHtml(v.text || '', key) + '</p>' +
        '</article>';
    }).join('');
    body.querySelectorAll('.cs-pick').forEach((btn) => {
      btn.onclick = () => setChapterStudyVerse(overlay, Number(btn.dataset.verse));
    });
  }
  wireChapterStudyColorButtons(overlay);
  markChapterStudyVerse(overlay);
  overlay.querySelectorAll('.cs-tab').forEach((tab) => {
    tab.classList.toggle('cs-tab-on', tab.dataset.view === view);
  });
  const viewLabel = overlay.querySelector('#cs-view-label');
  if (viewLabel) {
    const labels = { verses: 'Verses', notes: 'Verse notes', structure: 'Literary structure', summary: 'Key verse', images: 'Images' };
    viewLabel.textContent = labels[view] || view;
    viewLabel.hidden = (view === 'summary' || view === 'structure');
  }
  const panel = overlay.querySelector('.cs-panel');
  if (panel) panel.classList.toggle('cs-summary-mode', view === 'summary' || view === 'structure');
  const step = overlay.querySelector('.cs-step');
  if (step) step.hidden = (view === 'summary' || view === 'structure');
  const mapRow = overlay.querySelector('.cs-map-row');
  if (mapRow) mapRow.hidden = (view === 'summary' || view === 'structure');
  chapterStudyRefreshMsg(overlay);
}

function setChapterStudyVerse(overlay, verseNum, fromNoteFocus) {
  const verses = chapterStudyVerses();
  if (!verses.length || !chapterStudy) return;
  const nums = verses.map((v) => Number(v.number));
  if (!nums.includes(Number(verseNum))) return;
  chapterStudy.verse = Number(verseNum);
  paintChapterStudyStrip(overlay);
  markChapterStudyVerse(overlay, !!fromNoteFocus);
  chapterStudyRefreshMsg(overlay);
  if (!fromNoteFocus) {
    const on = overlay.querySelector('.cs-row.cs-on textarea');
    if (on && document.activeElement !== on) on.focus();
  }
}

async function flushStructureAnalysis(overlay) {
  if (!chapterStudy || !chapterStudy.structDirty || !chapterStudy.structDraft) return;
  const userKey = chapterStudy.bookId + '.' + chapterStudy.chapter;
  const userRec = await getStructureRec(userKey).catch(() => null);
  try {
    await storage.saveLiteraryStructure(userKey, (userRec && userRec.outlineText) || '', chapterStudy.structDraft);
    chapterStudy.structDirty = false;
    updateSectionBar(overlay);
  } catch (_) {
    showAppStatus('Could not save structure analysis.', 'fail');
  }
}

function lastLookedAtVerseNum() {
  const openKeys = Array.from(openVerseToolKeys);
  const key = openKeys.length ? openKeys[openKeys.length - 1] : (getNearestVerseKey() || verseOnScreenKey());
  const parsed = key ? bible.parseKey(key) : null;
  if (!parsed || parsed.bookId !== currentBookId || Number(parsed.chapter) !== Number(currentChapter) || !parsed.verse) return 0;
  return Number(parsed.verse);
}

function firstVerseForSectId(structure, id) {
  if (!structure || !id) return 0;
  if (id.indexOf('el-') === 0) {
    return firstVerseOfSection(structure.elements[Number(id.slice(3))]);
  }
  if (id.indexOf('grp-') === 0) {
    const g = (structure.groups || [])[Number(id.slice(4))];
    if (!g || !g.labels || !g.labels.length) return 0;
    const el = findElByLabel(structure, g.labels[0]);
    return firstVerseOfSection(el);
  }
  return 0;
}

async function switchChapterStudyView(overlay, view) {
  if (!chapterStudy || chapterStudy.view === view) return;
  try {
    if (chapterStudy.view === 'notes') await flushChapterStudyNotes(overlay);
    if (chapterStudy.view === 'summary') {
      captureChapterStudySummary(overlay);
      await flushStructureAnalysis(overlay);
    }
    if (chapterStudy.view === 'images') {
      try { await saveChapterStudyImages(); } catch (_) {}
    }
  } catch (_) {
    showAppStatus('Could not keep the last edit.', 'fail');
    return;
  }
  if (view === 'notes' && !chapterStudy.sectionPickedVerse) {
    const n = lastLookedAtVerseNum();
    if (n) chapterStudy.verse = n;
  }
  chapterStudy.view = view;
  await paintChapterStudyBody(overlay);
}

async function copyChapterStudyNotes(overlay) {
  try { await flushChapterStudyNotes(overlay); } catch (_) {}
  const verses = chapterStudyVerses();
  const lines = [];
  verses.forEach((v) => {
    const key = chapterStudyKey(v.number);
    const note = chapterStudy.noteMap && chapterStudy.noteMap[key];
    const text = note ? String(note.text || '').trim() : '';
    if (!text) return;
    const rangeLabel = note && note.range
      ? fullRangeLabel(chapterStudy.bookId, chapterStudy.chapter, note.range)
      : chapterStudyLabel(v.number);
    lines.push(noteCopyWithRange(rangeLabel, text));
    lines.push('');
  });
  if (!lines.length) {
    showAppStatus('No verse notes in this chapter.', 'fail');
    return;
  }
  const ok = await copyText(lines.join('\n').trim());
  showAppStatus(ok ? 'Copied verse notes in order.' : 'Could not copy.', ok ? 'ok' : 'fail');
}

async function leaveChapterStudy(overlay) {
  if (chapterStudy && chapterStudy._leaving) return;
  if (chapterStudy) chapterStudy._leaving = true;
  const place = chapterStudy
    ? { bookId: chapterStudy.bookId, chapter: chapterStudy.chapter, verse: chapterStudy.verse }
    : null;
  if (overlay && overlay._narr) overlay._narr.stop(true);
  try {
    if (overlay && chapterStudy) {
      await flushChapterStudyNotes(overlay);
      if (chapterStudy.summaryDirty) {
        await saveChapterStudySummary(overlay);
      }
      await flushStructureAnalysis(overlay);
    }
  } catch (_) {
    showAppStatus('Could not save the chapter study edits.', 'fail');
  }
  chapterStudy = null;
  if (minimizedChapterStudyOverlay === overlay) minimizedChapterStudyOverlay = null;
  updateChapterStudyChip();
  closeOverlay(overlay);
  if (resumeGeneralNote) {
    const draft = resumeGeneralNote;
    resumeGeneralNote = null;
    openGeneralNoteEditor(draft);
    return;
  }
  if (place && place.bookId) {
    const key = bible.verseKey(place.bookId, place.chapter, place.verse);
    try { await renderChapter(place.bookId, place.chapter, { scrollToKey: key }); } catch (_) {}
  }
}


function chapterStudyLabelShort(bookId, chapter) {
  const book = books.find((b) => b.id === bookId);
  return (book ? book.name : bookId) + ' ' + chapter;
}

function pushChapterStudyRecent(bookId, chapter) {
  if (!chapterStudy) return;
  const startId = chapterStudy.startingBookId;
  const startCh = chapterStudy.startingChapter;
  if (bookId === startId && Number(chapter) === Number(startCh)) return;
  const rec = chapterStudy.recent || [];
  const filtered = rec.filter((r) => !(r.bookId === bookId && Number(r.chapter) === Number(chapter)));
  filtered.unshift({ bookId, chapter: Number(chapter) });
  chapterStudy.recent = filtered.slice(0, 5);
}

async function applyChapterStudySwitch(studyOverlay, bookId, chapter) {
  if (!chapterStudy || !studyOverlay) return;
  const book = books.find((b) => b.id === bookId);
  const ch = book && (book.chapters || []).find((c) => Number(c.number) === Number(chapter));
  if (!book || !ch || !(ch.verses || []).length) {
    showAppStatus('That chapter is not available.', 'fail');
    return;
  }
  try {
    if (chapterStudy.view === 'notes') await flushChapterStudyNotes(studyOverlay);
    if (chapterStudy.view === 'summary') captureChapterStudySummary(studyOverlay);
    if (chapterStudy.view === 'images') {
      try { await saveChapterStudyImages(); } catch (_) {}
    }
  } catch (_) {
    showAppStatus('Could not keep the last edit before switching.', 'fail');
    return;
  }
  pushChapterStudyRecent(chapterStudy.bookId, chapterStudy.chapter);
  chapterStudy.bookId = bookId;
  chapterStudy.chapter = Number(chapter);
  chapterStudy.verse = Number(ch.verses[0].number) || 1;
  chapterStudy.noteMap = null;
  chapterStudy.summaryLoaded = null;
  chapterStudy.summaryDraft = null;
  chapterStudy.summaryDirty = false;
  const titleEl = studyOverlay.querySelector('.search-title');
  if (titleEl) titleEl.textContent = 'Chapter study · ' + chapterStudyLabelShort(bookId, chapter);
  const verseSelect = studyOverlay.querySelector('#cs-verse-select');
  if (verseSelect) {
    const verses = chapterStudyVerses();
    verseSelect.innerHTML = verses.map((v) => {
      const n = Number(v.number);
      return '<option value="' + n + '">' + n + '</option>';
    }).join('');
    verseSelect.value = String(chapterStudy.verse);
  }
  await ensureChapterStudyHighlights(true);
  setupChapterStudyNarrator(studyOverlay);
  paintChapterStudyStrip(studyOverlay);
  await paintChapterStudyBody(studyOverlay);
  updateSectionBar(studyOverlay);
  showAppStatus('Switched to ' + chapterStudyLabelShort(bookId, chapter) + '. Your place in ' + chapterStudyLabelShort(chapterStudy.startingBookId, chapterStudy.startingChapter) + ' is kept under Switch Chapter.', 'done');
}

function openSwitchChapter(studyOverlay) {
  if (!chapterStudy) return;
  const startLabel = chapterStudyLabelShort(chapterStudy.startingBookId, chapterStudy.startingChapter);
  const recent = (chapterStudy.recent || []).slice();
  const recentHtml = recent.length
    ? recent.map((r, i) => '<button type="button" class="sw-recent" data-book="' + escapeHtml(r.bookId) + '" data-ch="' + r.chapter + '">' + escapeHtml(chapterStudyLabelShort(r.bookId, r.chapter)) + '</button>').join('')
    : '<p class="sw-none">No other chapters yet.</p>';
  const otBooks = books.filter((b) => (b.testament || '').toUpperCase() === 'OT');
  const ntBooks = books.filter((b) => (b.testament || '').toUpperCase() === 'NT');
  function bookButtons(list) {
    return list.map((b) => '<button type="button" class="sw-book" data-book="' + escapeHtml(b.id) + '">' + escapeHtml(b.name) + '</button>').join('');
  }
  const overlay = showOverlay(
    '<div class="panel sw-panel">' +
      '<div class="search-header-top">' +
        '<h2 class="search-title" style="margin:0">Switch Chapter</h2>' +
        '<button type="button" class="close search-close" id="sw-close" aria-label="Close">×</button>' +
      '</div>' +
      '<div class="sw-section">' +
        '<p class="sw-label">Starting chapter</p>' +
        '<button type="button" id="sw-start" class="sw-start">' + escapeHtml(startLabel) + '</button>' +
      '</div>' +
      '<div class="sw-section">' +
        '<p class="sw-label">Recent</p>' +
        '<div class="sw-recent-row">' + recentHtml + '</div>' +
      '</div>' +
      '<div class="sw-section">' +
        '<p class="sw-label">New chapter</p>' +
        '<div class="sw-test">' +
          '<button type="button" class="sw-test-btn is-on" data-test="OT">Old Testament</button>' +
          '<button type="button" class="sw-test-btn" data-test="NT">New Testament</button>' +
        '</div>' +
        '<div id="sw-books" class="sw-books">' + bookButtons(otBooks) + '</div>' +
        '<div id="sw-chapters" class="sw-chapters" hidden></div>' +
      '</div>' +
      '<div class="sw-actions">' +
        '<button type="button" id="sw-go" disabled>Open this chapter</button>' +
        '<button type="button" id="sw-cancel" class="quiet">Cancel</button>' +
      '</div>' +
    '</div>',
    { center: true }
  );
  let pickedBook = null;
  let pickedChapter = null;
  function setGo() {
    const go = overlay.querySelector('#sw-go');
    if (go) go.disabled = !(pickedBook && pickedChapter);
  }
  function showBooks(test) {
    const list = test === 'NT' ? ntBooks : otBooks;
    const box = overlay.querySelector('#sw-books');
    if (box) box.innerHTML = bookButtons(list);
    const chBox = overlay.querySelector('#sw-chapters');
    if (chBox) { chBox.innerHTML = ''; chBox.hidden = true; }
    pickedBook = null;
    pickedChapter = null;
    setGo();
    wireBooks();
  }
  function wireBooks() {
    overlay.querySelectorAll('.sw-book').forEach((btn) => {
      btn.onclick = () => {
        pickedBook = btn.dataset.book;
        const book = books.find((b) => b.id === pickedBook);
        const chBox = overlay.querySelector('#sw-chapters');
        if (book && chBox) {
          const chs = (book.chapters || []).map((c) => Number(c.number)).filter(Boolean).sort((a, b) => a - b);
          chBox.innerHTML = chs.map((n) => '<button type="button" class="sw-ch" data-ch="' + n + '">' + n + '</button>').join('');
          chBox.hidden = false;
          chBox.querySelectorAll('.sw-ch').forEach((cb) => {
            cb.onclick = () => {
              pickedChapter = Number(cb.dataset.ch);
              chBox.querySelectorAll('.sw-ch').forEach((x) => x.classList.toggle('is-on', x === cb));
              setGo();
            };
          });
        }
        overlay.querySelectorAll('.sw-book').forEach((x) => x.classList.toggle('is-on', x === btn));
        setGo();
      };
    });
  }
  wireBooks();
  overlay.querySelectorAll('.sw-test-btn').forEach((btn) => {
    btn.onclick = () => {
      overlay.querySelectorAll('.sw-test-btn').forEach((x) => x.classList.toggle('is-on', x === btn));
      showBooks(btn.dataset.test);
    };
  });
  function closeSw() { closeOverlay(overlay); }
  overlay.querySelector('#sw-close').onclick = closeSw;
  overlay.querySelector('#sw-cancel').onclick = closeSw;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeSw(); });
  overlay.querySelector('#sw-start').onclick = async () => {
    closeSw();
    await applyChapterStudySwitch(studyOverlay, chapterStudy.startingBookId, chapterStudy.startingChapter);
  };
  overlay.querySelectorAll('.sw-recent').forEach((btn) => {
    btn.onclick = async () => {
      closeSw();
      await applyChapterStudySwitch(studyOverlay, btn.dataset.book, Number(btn.dataset.ch));
    };
  });
  overlay.querySelector('#sw-go').onclick = async () => {
    if (!pickedBook || !pickedChapter) return;
    closeSw();
    await applyChapterStudySwitch(studyOverlay, pickedBook, pickedChapter);
  };
}

async function saveChapterStudyCurrent(overlay) {
  if (!chapterStudy || !overlay) return;
  const view = chapterStudy.view || 'verses';
  try {
    if (view === 'notes') {
      await flushChapterStudyNotes(overlay);
      showAppStatus('Saved the verse notes for ' + chapterStudyTitle().trim() + '.', 'done');
    } else if (view === 'summary') {
      captureChapterStudySummary(overlay);
      await saveChapterStudySummary(overlay);
      showAppStatus('Saved the Key verse answers for ' + chapterStudyTitle().trim() + '.', 'done');
    } else if (view === 'structure') {
      await flushStructureAnalysis(overlay);
      showAppStatus('Saved the literary structure for ' + chapterStudyTitle().trim() + '.', 'done');
    } else if (view === 'images') {
      await saveChapterStudyImages();
      showAppStatus('Saved the images for ' + chapterStudyTitle().trim() + '.', 'done');
    } else {
      showAppStatus('Nothing to save on Verses. Notes are written and saved on Verse notes.', 'info');
    }
  } catch (_) {
    showAppStatus('Could not save. Your text is still on screen. Tap Save again.', 'fail');
  }
}

/** From a verse Tools button: open Chapter study for this chapter, starting at this verse. */
async function openChapterStudyFromVerse(key, initialView) {
  const parsed = key ? bible.parseKey(key) : null;
  if (parsed && parsed.bookId && parsed.chapter &&
      (parsed.bookId !== currentBookId || Number(parsed.chapter) !== Number(currentChapter))) {
    try { await renderChapter(parsed.bookId, parsed.chapter, { scrollToKey: key }); } catch (_) {}
  }
  await openChapterStudy(key, initialView);
}

let minimizedChapterStudyOverlay = null;

function updateChapterStudyChip() {
  // Floating chip removed. Highlight the sidebar Chapter study button when minimized.
  updateSidebarActive();
}

function updateSectionBar(overlay) {
  const bar = overlay.querySelector('#cs-section-bar');
  if (!bar || !chapterStudy) return;
  const userKey = chapterStudy.bookId + '.' + chapterStudy.chapter;
  getStructureRec(userKey).then((rec) => {
    const s = rec && rec.structure;
    const hasStructure = !!(s && Array.isArray(s.elements) && s.elements.length);
    const last = recallLastSection(chapterStudy.bookId, chapterStudy.chapter);
    overlay._csStruct = hasStructure ? s : null;
    overlay._csStructCount = hasStructure ? s.elements.length : 0;
    let html = '';
    if (hasStructure) {
      s.elements.forEach((el, ei) => {
        const id = 'el-' + ei;
        const on = id === last ? ' cs-sect-on' : '';
        html += '<button type="button" class="cs-sect' + on + '" data-sect="' + id + '" data-label="' + escapeHtml(el.label) + '">' + escapeHtml(el.label) + '</button>';
      });
      (s.groups || []).forEach((g, gi) => {
        const id = 'grp-' + gi;
        const on = id === last ? ' cs-sect-on' : '';
        html += '<button type="button" class="cs-sect' + on + '" data-sect="' + id + '" data-label="' + escapeHtml(g.labels.join('/')) + '">' + escapeHtml(g.labels.join('/')) + '</button>';
      });
    } else {
      // Always-visible placeholders when no structure is loaded
      const placeholders = ['A', 'B', 'X', 'B′', 'A′', 'A/A′', 'B/B′'];
      placeholders.forEach((lab) => {
        html += '<button type="button" class="cs-sect cs-sect-ghost" data-sect="empty" data-label="' + escapeHtml(lab) + '">' + escapeHtml(lab) + '</button>';
      });
    }
    html += '<button type="button" class="cs-sect cs-sect-clear" data-sect="clear">Clear place</button>';
    bar.innerHTML = html;
    bar.hidden = false;
    if (overlay._csMsgIsDefault !== false) chapterStudyRefreshMsg(overlay);
    bar.querySelectorAll('.cs-sect').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.sect;
        const label = btn.dataset.label || btn.textContent.trim();
        if (overlay._narr && overlay._narr.toggleSection(id, label)) return;
        if (id === 'clear') {
          chapterStudy.sectionPickedVerse = 0;
          clearLastSection(chapterStudy.bookId, chapterStudy.chapter);
          updateSectionBar(overlay);
          showAppStatus('Place cleared. No letter is selected, so Key verse opens at the top until you tap a letter.', 'done');
          return;
        }
        if (!hasStructure || id === 'empty') {
          if (loadStructDraft(userKey).trim()) {
            showAppStatus('Your outline for ' + chapterStudyTitle().trim() + ' is not saved yet, so letter ' + label + ' has nowhere to go. Open Literary structure in the first menu and tap Save this outline.', 'todo');
          } else {
            showAppStatus(chapterStudyTitle().trim() + ' has no literary structure yet, so letter ' + label + ' has nowhere to go. Open Literary structure in the first menu and tap Define literary structure.', 'todo');
          }
          return;
        }
        rememberLastSection(chapterStudy.bookId, chapterStudy.chapter, id);
        const first = firstVerseForSectId(s, id);
        const view = chapterStudy.view || 'verses';
        if (view === 'verses' || view === 'notes') {
          if (first) {
            chapterStudy.sectionPickedVerse = first;
            setChapterStudyVerse(overlay, first);
          }
          updateSectionBar(overlay);
          const sel = id.indexOf('el-') === 0 ? s.elements[Number(id.slice(3))] : null;
          showAppStatus('Jumped to ' + label + (sel && sel.range ? ' (' + sel.range + ')' : '') + (first ? '. Now on verse ' + first + '.' : '.'), 'info');
          return;
        }
        // Literary structure tab: original behavior preserved
        if (first) {
          chapterStudy.verse = first;
          chapterStudy.sectionPickedVerse = first;
        }
        if (chapterStudy.view !== 'structure') {
          switchChapterStudyView(overlay, 'structure').then(() => {
            setTimeout(() => scrollToStructSection(overlay, id), 80);
          });
        } else {
          scrollToStructSection(overlay, id);
        }
        updateSectionBar(overlay);
      };
    });
  }).catch(() => {
    overlay._csStruct = null;
    overlay._csStructCount = 0;
    // Still show placeholders on error
    const placeholders = ['A', 'B', 'X', 'B′', 'A′', 'A/A′', 'B/B′'];
    let html = placeholders.map(lab => '<button type="button" class="cs-sect cs-sect-ghost" data-sect="empty" data-label="' + escapeHtml(lab) + '">' + escapeHtml(lab) + '</button>').join('');
    html += '<button type="button" class="cs-sect cs-sect-clear" data-sect="clear">Clear place</button>';
    bar.innerHTML = html;
    bar.hidden = false;
    bar.querySelectorAll('.cs-sect').forEach((btn) => {
      btn.onclick = () => {
        if (overlay._narr && overlay._narr.toggleSection(btn.dataset.sect, btn.dataset.label || '')) return;
        if (btn.dataset.sect === 'clear') {
          chapterStudy.sectionPickedVerse = 0;
          clearLastSection(chapterStudy.bookId, chapterStudy.chapter);
          updateSectionBar(overlay);
          showAppStatus('Place cleared. No letter is selected, so Key verse opens at the top until you tap a letter.', 'done');
          return;
        }
        showAppStatus('Could not read the literary structure for ' + chapterStudyTitle().trim() + '. Close Chapter study and open it again.', 'error');
      };
    });
  });
}

function refreshOpenChapterStudyBar() {
  const panel = document.querySelector('.overlay .cs-panel');
  if (!panel || !chapterStudy) return;
  const overlay = panel.closest('.overlay') || panel.parentElement;
  if (!overlay) return;
  updateSectionBar(overlay);
  if ((chapterStudy.view || 'verses') === 'structure' && !chapterStudy.structDirty) {
    chapterStudy.structDraft = null;
    paintChapterStudyBody(overlay);
  }
}
function minimizeChapterStudy(overlay) {
  if (!overlay) return;
  flushStructureAnalysis(overlay);
  minimizedChapterStudyOverlay = overlay;
  overlay.style.display = 'none';
  updateChapterStudyChip();
  showAppStatus('Chapter study minimized.', 'ok');
}

function restoreChapterStudy() {
  if (!minimizedChapterStudyOverlay) return;
  const overlay = minimizedChapterStudyOverlay;
  if (chapterStudy && chapterStudy.view === 'notes' && !chapterStudy.sectionPickedVerse) {
    const n = lastLookedAtVerseNum();
    if (n) chapterStudy.verse = n;
  }
  overlay.style.display = '';
  minimizedChapterStudyOverlay = null;
  updateChapterStudyChip();
  if (chapterStudy && chapterStudy.view === 'notes') markChapterStudyVerse(overlay);
}


// ---------- Chapter study message line (v7.0.39) ----------
// One line under the letters tells the user where they are, what is still to do,
// what went wrong and how to fix it. Kinds: info, todo, error, done, play.
const CS_MSG_ICON = { info: 'i', todo: '!', error: '✕', done: '✓', play: '▶' };
const CS_VIEW_LABELS = { verses: 'Verses', notes: 'Verse notes', structure: 'Literary structure', summary: 'Key verse', images: 'Images' };

function chapterStudyOverlayEl() {
  const panel = document.querySelector('.overlay .cs-panel');
  return panel ? (panel.closest('.overlay') || panel.parentElement) : null;
}

// True when Chapter study is open, visible, and no other window sits on top of it.
function chapterStudyIsFront() {
  const ov = chapterStudyOverlayEl();
  if (!ov || !chapterStudy || ov.style.display === 'none' || ov.classList.contains('is-minimized')) return false;
  const open = Array.from(document.querySelectorAll('.overlay'))
    .filter((o) => o.style.display !== 'none' && !o.classList.contains('is-minimized'));
  return open.length > 0 && open[open.length - 1] === ov;
}

function csSay(overlay, kind, html, actions, isDefault) {
  const el = overlay && overlay.querySelector('#cs-status-msg');
  if (!el) return false;
  const k = CS_MSG_ICON[kind] ? kind : 'info';
  const acts = Array.isArray(actions) ? actions.filter(Boolean) : [];
  el.className = 'cs-msg cs-msg-' + k;
  el.innerHTML =
    '<span class="cs-msg-icon" aria-hidden="true">' + CS_MSG_ICON[k] + '</span>' +
    '<span class="cs-msg-text">' + html + '</span>' +
    (acts.length
      ? '<span class="cs-msg-act">' + acts.map((a, i) =>
          '<button type="button" class="cs-msg-link" data-i="' + i + '">' + escapeHtml(a.label) + '</button>').join('') + '</span>'
      : '');
  el.querySelectorAll('.cs-msg-link').forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      const a = acts[Number(b.dataset.i)];
      if (a && typeof a.fn === 'function') a.fn();
    };
  });
  overlay._csMsgIsDefault = !!isDefault;
  return true;
}

// Called by showAppStatus: while Chapter study is in front, its messages go to the line.
function chapterStudyTakesStatus(message, kind) {
  if (!chapterStudyIsFront()) return false;
  const map = { ok: 'done', fail: 'error' };
  const k = map[kind] || kind || 'info';
  return csSay(chapterStudyOverlayEl(), k, escapeHtml(String(message || '')), null, false);
}

function chapterStudyUnsaved(overlay) {
  const out = [];
  if (!overlay || !chapterStudy) return out;
  const nums = [];
  overlay.querySelectorAll('textarea.cs-note').forEach((box) => {
    const key = box.dataset.key;
    if (!key) return;
    const cached = chapterStudy.noteMap && chapterStudy.noteMap[key];
    const was = cached ? String(cached.text || '') : '';
    if ((box.value || '') !== was) {
      const p = bible.parseKey(key);
      if (p && p.verse) nums.push(Number(p.verse));
    }
  });
  if (nums.length === 1) out.push('verse note ' + nums[0]);
  else if (nums.length > 1) out.push('verse notes ' + nums.slice(0, 5).join(', ') + (nums.length > 5 ? ' and ' + (nums.length - 5) + ' more' : ''));
  if (chapterStudy.summaryDirty) out.push('Key verse answers');
  if (chapterStudy.structDirty) out.push('structure analysis');
  return out;
}

function chapterStudyDefaultMessage(overlay) {
  if (!chapterStudy) return null;
  const view = chapterStudy.view || 'verses';
  const verses = chapterStudyVerses();
  const lastNum = verses.length ? Number(verses[verses.length - 1].number) : 0;
  const name = escapeHtml(chapterStudyTitle().trim());
  let head = name + ' · ' + (CS_VIEW_LABELS[view] || view);
  if ((view === 'verses' || view === 'notes') && lastNum) head += ' · verse ' + chapterStudy.verse + ' of ' + lastNum;
  head = '<b>' + head + '.</b> ';

  const unsaved = chapterStudyUnsaved(overlay);
  if (unsaved.length) {
    return {
      kind: 'todo',
      html: head + '<b>Not saved yet:</b> ' + escapeHtml(unsaved.join(', ')) + (unsaved.length === 1 && /^verse note/.test(unsaved[0])
        ? '. It saves when you tap <b>Save</b> or leave the box.'
        : '. Tap <b>Save</b> before you switch chapter or close.'),
      actions: [{ label: 'Save now', fn: () => saveChapterStudyCurrent(overlay) }]
    };
  }
  const count = overlay ? overlay._csStructCount : undefined;
  if (count === 0) {
    return {
      kind: 'todo',
      html: loadStructDraft(chapterStudy.bookId + '.' + chapterStudy.chapter).trim()
        ? head + '<b>Your outline for this chapter is not saved yet,</b> so the letters are only placeholders. Choose <b>Literary structure</b> in the first menu and tap <b>Save this outline</b>.'
        : head + 'No literary structure yet, so the letters are only placeholders. Choose <b>Literary structure</b> in the first menu, then tap <b>Define literary structure</b>.'
    };
  }
  const tips = {
    verses: 'Tap a letter to jump to its section, or a verse button to work on that verse.',
    notes: 'Type in a verse’s box to write its note. ▲ ▼ jump between verses that have notes.',
    structure: 'Tap a letter to go to that section of the structure.',
    summary: 'Answer the questions, then tap Save.',
    images: 'Add or remove images for this chapter, then tap Save.'
  };
  const sect = (typeof count === 'number' && count > 0) ? 'Structure has ' + count + ' section' + (count === 1 ? '' : 's') + '. ' : '';
  return { kind: 'info', html: head + sect + (tips[view] || '') };
}

// Show the "where you are" message (or the narrator's status in Narrator mode).
function chapterStudyRefreshMsg(overlay) {
  if (!overlay || !chapterStudy) return;
  const N = overlay._narr;
  const m = (N && N.isOn()) ? N.status() : chapterStudyDefaultMessage(overlay);
  if (m) csSay(overlay, m.kind, m.html, m.actions, true);
}

// ---------- Chapter study Narrator (v7.0.39) ----------
// Reads sections (letters) and single verses in the order the user taps them.
// The chosen voice is saved and stays the default until the user picks another.
const NARRATOR_VOICE_KEY = 'kjv-narrator-voice';
const NARRATOR_VOLUME_KEY = 'kjv-narrator-volume';

function narratorStoreGet(key) {
  try { return localStorage.getItem(key) || ''; } catch (_) { return ''; }
}
function narratorStoreSet(key, value) {
  try { localStorage.setItem(key, value); } catch (_) {}
}

function setupChapterStudyNarrator(overlay) {
  if (!overlay) return;
  if (overlay._narr) { overlay._narr.reset(); return; }
  const modeSelect = overlay.querySelector('#cs-mode-select');
  const voiceSelect = overlay.querySelector('#cs-voice-select');
  const volume = overlay.querySelector('#cs-volume');
  const startBtn = overlay.querySelector('#cs-start-btn');
  const stopBtn = overlay.querySelector('#cs-stop-btn');
  const body = overlay.querySelector('#cs-body');
  const bar = overlay.querySelector('#cs-section-bar');
  if (!modeSelect || !voiceSelect || !startBtn || !stopBtn) return;
  const synth = window.speechSynthesis || null;

  const N = {
    queue: [],        // { type: 'sect', id, label, nums } | { type: 'verse', n }
    playing: false,
    runId: 0,
    pos: null,        // { qi, n } while reading
    lastDone: null,   // { items, verses } after a full read
    voiceMissing: ''  // saved default voice that this device does not have
  };
  overlay._narr = N;
  N.isOn = () => modeSelect.value === 'narrator';

  const say = (kind, html, actions) => csSay(overlay, kind, html, actions, false);
  const chap = () => (chapterStudy ? chapterStudy.chapter : '');
  const bookName = () => { const b = chapterStudyBook(); return b ? b.name : ''; };
  const allVoices = () => (synth ? (synth.getVoices() || []) : []);

  function rangeText(nums) {
    if (!nums || !nums.length) return '';
    // Contiguous runs: 1, 2, 26, 27, 28 -> "1:1–2, 26–28"
    const runs = [];
    nums.forEach((n) => {
      const r = runs[runs.length - 1];
      if (r && n === r[1] + 1) r[1] = n;
      else runs.push([n, n]);
    });
    return chap() + ':' + runs.map((r) => (r[0] === r[1] ? String(r[0]) : r[0] + '–' + r[1])).join(', ');
  }
  function itemText(it) {
    if (it.type === 'verse') return chap() + ':' + it.n;
    if (it.range) {
      const r = String(it.range).replace(/-/g, '–');
      return it.label + ' (' + (r.includes(':') ? r : chap() + ':' + r) + ')';
    }
    return it.label + ' (' + rangeText(it.nums) + ')';
  }
  function itemsText() {
    const shown = N.queue.slice(0, 6).map((it) => escapeHtml(itemText(it))).join(' → ');
    return shown + (N.queue.length > 6 ? ' … and ' + (N.queue.length - 6) + ' more' : '');
  }
  function voiceName() {
    const v = voiceSelect.value || '';
    return v ? escapeHtml(v) : '';
  }
  const undoAct = { label: 'Undo', fn: () => { if (N.playing) return; N.queue.pop(); N.lastDone = null; paintBadges(); chapterStudyRefreshMsg(overlay); } };
  const clearAct = { label: 'Clear', fn: () => { if (N.playing) return; N.queue = []; N.lastDone = null; paintBadges(); chapterStudyRefreshMsg(overlay); } };

  N.status = () => {
    if (!synth) return { kind: 'error', html: '<b>This device has no speech voices,</b> so the narrator cannot read. Switch back to Reader.' };
    if (N.playing && N.pos) return playMsg();
    if (N.lastDone && N.queue.length) {
      return {
        kind: 'done',
        html: '<b>Finished: ' + N.lastDone.items + ' item' + (N.lastDone.items === 1 ? '' : 's') + ', ' + N.lastDone.verses + ' verse' + (N.lastDone.verses === 1 ? '' : 's') + '.</b> Start reads them again. Clear starts a new order.',
        actions: [clearAct]
      };
    }
    const vn = voiceName();
    let voiceBit;
    if (N.voiceMissing) voiceBit = ' <b>Your default voice “' + escapeHtml(N.voiceMissing) + '” is not on this device.</b> Pick another in the Voice menu.';
    else if (vn) voiceBit = ' Voice: <b>' + vn + '</b> (your default).';
    else voiceBit = ' Then pick a voice in the Voice menu next to Stop.';
    if (!N.queue.length) {
      const view = chapterStudy ? chapterStudy.view : 'verses';
      const hasVerseBtns = view === 'verses' || view === 'notes';
      const noStruct = overlay._csStructCount === 0;
      let how;
      if (noStruct && hasVerseBtns) how = 'Tap verse buttons in the order you want them read (this chapter has no structure, so the letters cannot be read).';
      else if (noStruct) how = 'This chapter has no structure. Choose Verses in the first menu, then tap verse buttons in the order you want them read.';
      else if (hasVerseBtns) how = 'Tap letters (whole sections) or verse buttons, in the order you want them read.';
      else how = 'Tap letters in the order you want them read. Verse buttons are on the Verses and Verse notes views.';
      return { kind: N.voiceMissing || !vn ? 'todo' : 'info', html: '<b>Narrator.</b> ' + how + voiceBit };
    }
    return {
      kind: 'todo',
      html: '<b>' + N.queue.length + ' to read:</b> ' + itemsText() + '. Tap <b>Start</b>. Tap an item again to take it out.' + (N.voiceMissing || !vn ? voiceBit : ''),
      actions: [undoAct, clearAct]
    };
  };

  function playMsg() {
    const it = N.queue[N.pos.qi];
    const nums = it.type === 'verse' ? [it.n] : it.nums;
    const k = nums.indexOf(N.pos.n);
    const half = N.pos.half === 'a' || N.pos.half === 'b' ? N.pos.half : '';
    const where = it.type === 'verse'
      ? escapeHtml(bookName() + ' ' + chap() + ':' + it.n)
      : escapeHtml(it.label + ', ' + bookName() + ' ' + chap() + ':' + N.pos.n + half) + (nums.length > 1 ? ' (verse ' + (k + 1) + ' of ' + nums.length + ')' : '') +
        (N.pos.half === 'whole' ? ' <b>No clear break in verse ' + N.pos.n + ', so the whole verse is read.</b>' : '');
    return {
      kind: 'play',
      html: '<b>Reading ' + (N.pos.qi + 1) + ' of ' + N.queue.length + ':</b> ' + where + ' · ' + voiceName() + '. <b>Stop</b> ends reading.'
    };
  }

  // ----- what a letter covers -----
  // nums: verse numbers in reading order. parts: { verse: 'a' | 'b' | '?' } for a verse the
  // section covers only part of (2–6a ends with 6a; 6b–11 starts with 6b).
  function sectionInfo(id) {
    const s = overlay._csStruct;
    if (!s || !Array.isArray(s.elements)) return { nums: [], parts: {} };
    let els = [];
    if (id.indexOf('el-') === 0) els = [s.elements[Number(id.slice(3))]];
    else if (id.indexOf('grp-') === 0) {
      const g = (s.groups || [])[Number(id.slice(4))];
      if (g && Array.isArray(g.labels)) els = g.labels.map((l) => findElByLabel(s, l));
    }
    const have = chapterStudyVerses().map((v) => Number(v.number));
    const max = have.length ? have[have.length - 1] : 0;
    const out = [];
    const slices = {};
    els.filter(Boolean).forEach((el) => {
      const a = parseRangeStart(el.range);
      let b = parseRangeEnd(el.range);
      if (!a) return;
      if (b < a) b = max; // range runs into the next chapter
      for (let n = a; n <= b; n++) {
        if (!have.includes(n)) continue;
        const sl = verseSliceFor(el.range, n);
        if (!out.includes(n)) { out.push(n); slices[n] = sl; }
        else if (slices[n] !== sl) slices[n] = ''; // both parts in this pair: read the whole verse
      }
    });
    const parts = {};
    Object.keys(slices).forEach((n) => { if (slices[n]) parts[n] = slices[n]; });
    return { nums: out, parts };
  }

  // ----- choosing the order -----
  N.toggleSection = (id, label) => {
    if (!N.isOn() || id === 'clear') return false;
    if (N.playing) { say('todo', '<b>Reading now.</b> Tap Stop before you change the order.'); return true; }
    if (id === 'empty') {
      const draftKey = chapterStudy.bookId + '.' + chapterStudy.chapter;
      if (loadStructDraft(draftKey).trim()) {
        say('error', '<b>Your outline for ' + escapeHtml(chapterStudyTitle().trim()) + ' is not saved yet,</b> so letters cannot be read. Open Literary structure in the first menu and tap Save this outline.');
      } else {
        say('error', '<b>' + escapeHtml(chapterStudyTitle().trim()) + ' has no literary structure yet,</b> so letters cannot be read. Tap verse buttons instead, or add a structure in Literary structure.');
      }
      return true;
    }
    const i = N.queue.findIndex((q) => q.type === 'sect' && q.id === id);
    if (i >= 0) {
      N.queue.splice(i, 1);
    } else {
      const info = sectionInfo(id);
      const nums = info.nums;
      if (!nums.length) {
        say('error', '<b>Section ' + escapeHtml(label) + ' has no verses in this chapter.</b> Check its range in Literary structure.');
        return true;
      }
      const s = overlay._csStruct;
      const el = id.indexOf('el-') === 0 && s ? s.elements[Number(id.slice(3))] : null;
      N.queue.push({ type: 'sect', id, label, nums, parts: info.parts, range: el ? el.range : '' });
    }
    N.lastDone = null;
    paintBadges();
    chapterStudyRefreshMsg(overlay);
    return true;
  };
  N.toggleVerse = (n) => {
    if (!N.isOn()) return false;
    if (N.playing) { say('todo', '<b>Reading now.</b> Tap Stop before you change the order.'); return true; }
    const i = N.queue.findIndex((q) => q.type === 'verse' && q.n === n);
    if (i >= 0) N.queue.splice(i, 1);
    else N.queue.push({ type: 'verse', n });
    N.lastDone = null;
    paintBadges();
    chapterStudyRefreshMsg(overlay);
    return true;
  };

  // Green order numbers on queued letters and verse buttons.
  function paintBadges() {
    const on = N.isOn();
    overlay.querySelectorAll('.cs-ord').forEach((b) => b.remove());
    overlay.querySelectorAll('.cs-queued').forEach((b) => b.classList.remove('cs-queued'));
    if (!on) return;
    N.queue.forEach((it, i) => {
      const sel = it.type === 'verse'
        ? '#cs-body .cs-pick[data-verse="' + it.n + '"]'
        : '#cs-section-bar .cs-sect[data-sect="' + it.id + '"]';
      overlay.querySelectorAll(sel).forEach((btn) => {
        btn.classList.add('cs-queued');
        const badge = document.createElement('span');
        badge.className = 'cs-ord';
        badge.setAttribute('aria-label', 'number ' + (i + 1) + ' in reading order');
        badge.textContent = String(i + 1);
        btn.appendChild(badge);
      });
    });
  }
  N.paintBadges = paintBadges;

  function markReading(n, scroll) {
    overlay.querySelectorAll('.cs-row.cs-reading').forEach((r) => r.classList.remove('cs-reading'));
    if (!n) return;
    const row = overlay.querySelector('.cs-row[data-verse="' + n + '"]');
    if (!row) return;
    row.classList.add('cs-reading');
    const scroller = overlay.querySelector('.cs-scroll');
    if (scroll && scroller) scroller.scrollTop = Math.max(0, row.offsetTop - scroller.offsetTop - 8);
  }

  // Repaint badges and the reading outline whenever the letters or verse list are redrawn.
  if (window.MutationObserver) {
    const mo = new MutationObserver(() => {
      paintBadges();
      if (N.playing && N.pos) markReading(N.pos.n, false);
    });
    if (bar) mo.observe(bar, { childList: true });
    if (body) mo.observe(body, { childList: true });
  }

  // In Narrator mode a verse button adds or removes that verse instead of moving to it.
  if (body) {
    body.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest && e.target.closest('.cs-pick');
      if (!btn || !N.isOn()) return;
      e.preventDefault();
      e.stopPropagation();
      N.toggleVerse(Number(btn.dataset.verse));
    }, true);
  }

  // ----- voices -----
  let lastVoiceCount = -1;
  function populateVoices() {
    const voices = allVoices();
    if (voices.length === lastVoiceCount) return;
    lastVoiceCount = voices.length;
    const saved = narratorStoreGet(NARRATOR_VOICE_KEY);
    const sorted = voices.slice().sort((a, b) => {
      const ea = /^en/i.test(a.lang) ? 0 : 1;
      const eb = /^en/i.test(b.lang) ? 0 : 1;
      return ea - eb || a.name.localeCompare(b.name);
    });
    voiceSelect.innerHTML = '';
    const ph = document.createElement('option');
    ph.value = '';
    ph.textContent = voices.length ? 'Voice' : 'No voices';
    voiceSelect.appendChild(ph);
    sorted.forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v.name;
      opt.textContent = v.name + (v.lang ? ' (' + v.lang + ')' : '') + (v.name === saved ? ' ★' : '');
      voiceSelect.appendChild(opt);
    });
    if (saved && voices.some((v) => v.name === saved)) {
      voiceSelect.value = saved;
      N.voiceMissing = '';
    } else {
      voiceSelect.value = '';
      N.voiceMissing = (saved && voices.length) ? saved : '';
    }
    if (overlay._csMsgIsDefault !== false && N.isOn() && !N.playing) chapterStudyRefreshMsg(overlay);
  }
  if (synth) {
    synth.getVoices();
    if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', populateVoices);
    else synth.onvoiceschanged = populateVoices;
    populateVoices();
    let tries = 0;
    const iv = setInterval(() => {
      tries++;
      populateVoices();
      if (tries > 30 || allVoices().length || !document.body.contains(voiceSelect)) clearInterval(iv);
    }, 200);
    voiceSelect.addEventListener('focus', populateVoices);
  } else {
    populateVoices();
  }
  voiceSelect.addEventListener('change', () => {
    const name = voiceSelect.value;
    if (!name) {
      const saved = narratorStoreGet(NARRATOR_VOICE_KEY);
      if (saved && allVoices().some((v) => v.name === saved)) voiceSelect.value = saved;
      say('info', saved ? 'Your default voice stays <b>' + escapeHtml(saved) + '</b>.' : '<b>No voice chosen.</b> Pick a voice from the list.');
      return;
    }
    narratorStoreSet(NARRATOR_VOICE_KEY, name);
    N.voiceMissing = '';
    lastVoiceCount = -1;
    populateVoices(); // moves the ★ to the new default
    say('done', '<b>Voice set to ' + escapeHtml(name) + '.</b> It is now your default for every chapter until you change it.' +
      (N.queue.length ? ' Tap <b>Start</b> to read your ' + N.queue.length + ' item' + (N.queue.length === 1 ? '' : 's') + '.' : ''));
  });
  if (volume) {
    const sv = parseFloat(narratorStoreGet(NARRATOR_VOLUME_KEY) || '1');
    volume.value = isNaN(sv) ? 1 : sv;
    volume.addEventListener('input', () => narratorStoreSet(NARRATOR_VOLUME_KEY, volume.value));
  }

  // ----- reading -----
  function speakOne(text, voice) {
    return new Promise((resolve) => {
      let finished = false;
      let keep = null;
      const fin = (ok) => {
        if (finished) return;
        finished = true;
        if (keep) clearInterval(keep);
        resolve(ok);
      };
      const u = new SpeechSynthesisUtterance(String(text || '').replace(/[¶]/g, '').trim());
      u.voice = voice;
      if (voice.lang) u.lang = voice.lang;
      const vol = parseFloat(volume ? volume.value : narratorStoreGet(NARRATOR_VOLUME_KEY) || '1');
      u.volume = isNaN(vol) ? 1 : vol;
      u.rate = 1;
      u.onend = () => fin(true);
      u.onerror = (e) => fin(!!(e && (e.error === 'interrupted' || e.error === 'canceled')));
      synth.speak(u);
      // Desktop Chrome goes silent on speech longer than about 15 seconds; a pause/resume keeps it going.
      if (!/Android|iPhone|iPad/i.test(navigator.userAgent)) {
        keep = setInterval(() => {
          if (!synth.speaking) return;
          synth.pause();
          synth.resume();
        }, 10000);
      }
    });
  }

  async function run(voice) {
    const id = ++N.runId;
    synth.cancel();
    N.playing = true;
    N.lastDone = null;
    let count = 0;
    const verses = chapterStudyVerses();
    for (let qi = 0; qi < N.queue.length; qi++) {
      const it = N.queue[qi];
      const nums = it.type === 'verse' ? [it.n] : it.nums;
      for (const n of nums) {
        if (id !== N.runId) return;
        const v = verses.find((x) => Number(x.number) === n);
        if (!v || !v.text) continue;
        let text = v.text;
        let half = '';
        const slice = it.parts ? it.parts[n] : '';
        if (slice === 'a' || slice === 'b') {
          const halves = splitVerseHalves(v.text);
          if (halves) { text = halves[slice === 'a' ? 0 : 1]; half = slice; }
          else half = 'whole';
        } else if (slice === '?') {
          half = 'whole';
        }
        N.pos = { qi, n, half };
        markReading(n, true);
        const m = playMsg();
        say(m.kind, m.html);
        const ok = await speakOne(text, voice);
        if (id !== N.runId) return;
        if (!ok) {
          N.playing = false;
          N.pos = null;
          markReading(0);
          say('error', '<b>The voice stopped with an error at ' + escapeHtml(bookName() + ' ' + chap() + ':' + n) + '.</b> Tap Start to try again, or pick another voice.');
          return;
        }
        count++;
      }
    }
    if (id !== N.runId) return;
    N.playing = false;
    N.pos = null;
    markReading(0);
    N.lastDone = { items: N.queue.length, verses: count };
    chapterStudyRefreshMsg(overlay);
  }

  N.stop = (silent) => {
    if (!N.playing) return false;
    const where = N.pos ? bookName() + ' ' + chap() + ':' + N.pos.n : '';
    N.runId++;
    N.playing = false;
    N.pos = null;
    if (synth) synth.cancel();
    markReading(0);
    if (!silent) say('info', '<b>Stopped' + (where ? ' at ' + escapeHtml(where) : '') + '.</b> Start reads your order again from the beginning.', [clearAct]);
    return true;
  };

  startBtn.onclick = () => {
    if (!N.isOn()) return;
    if (!synth) { say('error', '<b>This device has no speech voices,</b> so the narrator cannot read.'); return; }
    if (N.playing) { say('info', '<b>Already reading.</b> Tap Stop to end.'); return; }
    if (!N.queue.length) {
      say('error', '<b>Nothing to read yet.</b> Tap letters or verse buttons first, in the order you want them read.');
      return;
    }
    const vn = voiceSelect.value || '';
    const voice = vn ? allVoices().find((v) => v.name === vn) : null;
    if (!voice) {
      say('error', N.voiceMissing
        ? '<b>Your default voice “' + escapeHtml(N.voiceMissing) + '” is not on this device.</b> Pick another voice to read with. The narrator never switches voices on its own.'
        : '<b>No voice chosen.</b> Pick one in the Voice menu next to Stop. It becomes your default until you change it.');
      return;
    }
    run(voice);
  };
  stopBtn.onclick = () => {
    if (!N.stop(false)) {
      say('info', '<b>Nothing is being read.</b>' + (N.queue.length ? ' Tap Start to read your order.' : ''));
    }
  };

  function updateButtons() {
    const on = N.isOn();
    startBtn.style.display = on ? '' : 'none';
    stopBtn.style.display = on ? '' : 'none';
  }
  modeSelect.addEventListener('change', () => {
    if (!N.isOn()) N.stop(true);
    updateButtons();
    paintBadges();
    chapterStudyRefreshMsg(overlay);
  });

  // New chapter: stop reading and start a fresh order.
  N.reset = () => {
    N.stop(true);
    N.queue = [];
    N.lastDone = null;
    paintBadges();
    chapterStudyRefreshMsg(overlay);
  };

  updateButtons();
}

async function openChapterStudy(startKey, initialView) {
  // If a Chapter study session is already minimized for this chapter, restore it
  // instead of creating a second overlay that would orphan the first.
  if (minimizedChapterStudyOverlay && chapterStudy &&
      chapterStudy.bookId === currentBookId &&
      Number(chapterStudy.chapter) === Number(currentChapter)) {
    restoreChapterStudy();
    return;
  }
  recordPlace('Chapter study', 'chapter-study', {});
  const book = books.find((b) => b.id === currentBookId);
  if (!book) {
    showAppStatus('Open a chapter first.', 'fail');
    return;
  }
  const ch = (book.chapters || []).find((c) => Number(c.number) === Number(currentChapter));
  if (!ch || !(ch.verses || []).length) {
    showAppStatus('This chapter has no verses.', 'fail');
    return;
  }
  let verse = Number(ch.verses[0].number) || 1;
  const prefer = startKey ? bible.parseKey(startKey) : null;
  if (prefer && prefer.bookId === book.id && Number(prefer.chapter) === Number(currentChapter) && prefer.verse) {
    verse = Number(prefer.verse);
  } else {
    const onScreen = verseOnScreenKey();
    const parsed = onScreen ? bible.parseKey(onScreen) : null;
    if (parsed && parsed.bookId === book.id && Number(parsed.chapter) === Number(currentChapter) && parsed.verse) {
      verse = Number(parsed.verse);
    }
  }
  // HARD GUARD: if the yellow section/range box requested structure, force it.
  // Later edits must not drop this. See sect-jump handler.
  const forceStructure = initialView === 'structure';
  chapterStudy = {
    bookId: book.id,
    chapter: Number(currentChapter),
    verse,
    view: forceStructure ? 'structure' : (initialView || 'verses'),
    noteMap: null,
    summaryLoaded: null,
    summaryDraft: null,
    summaryDirty: false,
    startingBookId: book.id,
    startingChapter: Number(currentChapter),
    recent: []
  };
  const overlay = showOverlay(
    '<div class="panel cs-panel">' +
      '<div class="cs-float">' +
        '<div class="search-header-top">' +
          '<h2 class="search-title" style="margin:0">Chapter study · ' + escapeHtml(book.name + ' ' + currentChapter) + '</h2>' +
          '<button type="button" id="cs-show-map" style="min-height:36px;margin-right:0.3rem;">Open map</button>' +
          '<button type="button" id="cs-switch-chapter" style="min-height:36px;margin-right:0.3rem;">Switch Chapter</button>' +
          '<button type="button" id="cs-save-btn" class="cs-save-tab" style="min-height:36px;margin-right:0.4rem;">Save</button>' +
          '<button type="button" class="close search-close" id="cs-min" aria-label="Minimize" title="Minimize">–</button>' +
          '<button type="button" class="close search-close" id="cs-close" aria-label="Close">×</button>' +
        '</div>' +
        '<div class="cs-top-controls" style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;margin:0.3rem 0;">' +
          '<select id="cs-view-select" style="background:var(--accent);color:#111;font-weight:700;border:none;border-radius:8px;padding:0.3rem 0.6rem;min-height:36px;">' +
            '<option value="verses">Verses</option>' +
            '<option value="notes">Verse notes</option>' +
            '<option value="structure">Literary structure</option>' +
            '<option value="summary">Key verse</option>' +
            '<option value="images">Images</option>' +
          '</select>' +
          '<select id="cs-mode-select" style="min-height:36px;padding:0.2rem 0.5rem;border-radius:8px;background:var(--bg-alt);color:var(--text);border:1px solid var(--border);">' +
            '<option value="reader">Reader</option>' +
            '<option value="narrator">Narrator</option>' +
          '</select>' +
                    '<button type="button" id="cs-start-btn" style="min-height:36px;">Start</button><button type="button" id="cs-stop-btn" style="min-height:36px;">Stop</button><select id="cs-voice-select" style="min-height:40px;min-width:140px;padding:0.35rem 2rem 0.35rem 0.6rem;border-radius:8px;background:var(--bg-alt);color:var(--text);border:1px solid var(--border);font-size:0.95rem;appearance:auto;-webkit-appearance:menulist;" title="Choose narration voice"><option value="">Voice</option></select>' +
          '<label style="font-size:0.85rem;color:var(--text-dim)">Volume <input type="range" id="cs-volume" min="0" max="1" step="0.05" value="1" style="vertical-align:middle;width:70px;"></label>' +
          
        '</div>' +
        '<div class="cs-step">' +
          '<button type="button" id="cs-prev">Prev verse</button>' +
          '<button type="button" id="cs-first" title="Jump to first verse">First</button>' +
          '<select id="cs-verse-select" class="cs-verse-select" aria-label="Select verse"></select>' +
          '<button type="button" id="cs-last" title="Jump to last verse">Last</button>' +
          '<button type="button" id="cs-prev-note" title="Previous verse with a note">▲</button>' +
          '<button type="button" id="cs-next">Next verse</button>' +
          '<button type="button" id="cs-next-note" title="Next verse with a note">▼</button>' +
        '</div>' +
      '</div>' +

      '<div id="cs-section-bar" class="cs-section-bar" hidden></div>' +
      '<div id="cs-status-msg" class="cs-msg cs-msg-info" role="status" aria-live="polite"><span class="cs-msg-icon" aria-hidden="true">i</span><span class="cs-msg-text">Opening Chapter study…</span></div>' +
      '<div class="cs-scroll">' +
        '<p id="cs-strip" class="cs-strip"></p>' +
        '<div id="cs-body"></div>' +
      '</div>' +
    '</div>',
    { center: true }
  );
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      e.stopImmediatePropagation();
      leaveChapterStudy(overlay);
    }
  }, true);
  $('#cs-close', overlay).onclick = () => leaveChapterStudy(overlay);
  $('#cs-min', overlay).onclick = () => minimizeChapterStudy(overlay);
  const csMapBtn = $('#cs-show-map', overlay);
  if (csMapBtn) csMapBtn.onclick = () => restoreActiveMap();
  const csSwitchBtn = $('#cs-switch-chapter', overlay);
  if (csSwitchBtn) csSwitchBtn.onclick = () => openSwitchChapter(overlay);
  overlay.querySelectorAll('.cs-tab').forEach((tab) => {
    tab.onclick = () => switchChapterStudyView(overlay, tab.dataset.view);
  });
  const saveBtn = $('#cs-save-btn', overlay);
  if (saveBtn) saveBtn.onclick = () => saveChapterStudyCurrent(overlay);
  const viewSelect = overlay.querySelector('#cs-view-select');
  if (viewSelect) {
    viewSelect.value = chapterStudy ? (chapterStudy.view || 'verses') : 'verses';
    viewSelect.onchange = () => {
      const v = viewSelect.value;
      if (v) switchChapterStudyView(overlay, v);
    };
  }

  $('#cs-prev', overlay).onclick = () => stepChapterStudyVerse(overlay, -1);
  $('#cs-next', overlay).onclick = () => stepChapterStudyVerse(overlay, 1);
  const prevNoteBtn = $('#cs-prev-note', overlay);
  if (prevNoteBtn) prevNoteBtn.onclick = () => stepChapterStudyNote(overlay, -1);
  const nextNoteBtn = $('#cs-next-note', overlay);
  if (nextNoteBtn) nextNoteBtn.onclick = () => stepChapterStudyNote(overlay, 1);
  const verseSelect = $('#cs-verse-select', overlay);
  const versesForSelect = chapterStudyVerses();
  if (verseSelect && versesForSelect.length) {
    verseSelect.innerHTML = versesForSelect.map((v) => {
      const n = Number(v.number);
      return '<option value="' + n + '">' + n + '</option>';
    }).join('');
    verseSelect.value = String(chapterStudy.verse);
    verseSelect.onchange = () => {
      const num = Number(verseSelect.value);
      if (num) setChapterStudyVerse(overlay, num);
    };
  }
  const firstBtn = $('#cs-first', overlay);
  if (firstBtn) firstBtn.onclick = () => {
    const vs = chapterStudyVerses();
    if (vs.length) setChapterStudyVerse(overlay, Number(vs[0].number));
  };
  const lastBtn = $('#cs-last', overlay);
  if (lastBtn) lastBtn.onclick = () => {
    const vs = chapterStudyVerses();
    if (vs.length) setChapterStudyVerse(overlay, Number(vs[vs.length - 1].number));
  };
  setupChapterStudyNarrator(overlay);
  let csTypeTimer = null;
  overlay.addEventListener('input', (e) => {
    const t = e.target;
    if (!t || !t.closest || !t.closest('#cs-body')) return;
    clearTimeout(csTypeTimer);
    csTypeTimer = setTimeout(() => chapterStudyRefreshMsg(overlay), 350);
  }, true); // capture: the note boxes stop input events from bubbling
  overlay.addEventListener('focusout', (e) => {
    const t = e.target;
    if (!t || !t.closest || !t.closest('#cs-body')) return;
    setTimeout(() => { if (overlay._csMsgIsDefault) chapterStudyRefreshMsg(overlay); }, 400);
  }, true);
  await ensureChapterStudyHighlights(true);
  paintChapterStudyStrip(overlay);
  await paintChapterStudyBody(overlay);
  updateSectionBar(overlay);
  // HARD GUARD re-assert: yellow section box must stay on Literary structure.
  if (forceStructure && chapterStudy && chapterStudy.view !== 'structure') {
    chapterStudy.view = 'structure';
    await paintChapterStudyBody(overlay);
  }
  if (csOpenedFromSearch) {
    csOpenedFromSearch = false;
    const header = overlay.querySelector('.search-header-top');
    if (header && !header.querySelector('#cs-back-search')) {
      const back = document.createElement('button');
      back.type = 'button';
      back.id = 'cs-back-search';
      back.textContent = 'Back to search';
      back.style.cssText = 'min-height:40px;margin-right:0.4rem;background:var(--accent);color:#111;font-weight:700';
      header.insertBefore(back, header.firstChild);
      back.onclick = () => {
        minimizeChapterStudy(overlay);
        if (csSearchSession && csSearchSession.overlay && csSearchSession.overlay.parentNode) {
          csSearchSession.overlay.style.display = '';
          csSearchSession.overlay.classList.remove('is-minimized');
        }
      };
    }
  }
}

function stepChapterStudyVerse(overlay, dir) {
  const verses = chapterStudyVerses();
  if (!verses.length || !chapterStudy) return;
  const nums = verses.map((v) => Number(v.number));
  let idx = nums.indexOf(Number(chapterStudy.verse));
  if (idx < 0) idx = 0;
  const next = idx + dir;
  if (next < 0 || next >= nums.length) {
    showAppStatus(next < 0
      ? 'Verse ' + nums[0] + ' is the first verse of ' + chapterStudyTitle().trim() + '. Use Switch Chapter to go to another chapter.'
      : 'Verse ' + nums[nums.length - 1] + ' is the last verse of ' + chapterStudyTitle().trim() + '. Use Switch Chapter to go on.', 'info');
    return;
  }
  setChapterStudyVerse(overlay, nums[next]);
}

async function stepChapterStudyNote(overlay, dir) {
  const verses = chapterStudyVerses();
  if (!verses.length || !chapterStudy) return;
  if (!chapterStudy.noteMap) {
    try { chapterStudy.noteMap = await loadChapterStudyNoteMap(); } catch (_) { chapterStudy.noteMap = {}; }
  }
  // Prefer live textarea values when present (unsaved edits).
  const live = {};
  if (overlay) {
    overlay.querySelectorAll('textarea.cs-note').forEach((box) => {
      if (box.dataset.key) live[box.dataset.key] = box.value || '';
    });
  }
  const nums = verses.map((v) => Number(v.number));
  let idx = nums.indexOf(Number(chapterStudy.verse));
  if (idx < 0) idx = 0;
  let found = -1;
  for (let i = idx + dir; i >= 0 && i < nums.length; i += dir) {
    const key = chapterStudyKey(nums[i]);
    const text = (live[key] != null ? live[key] : ((chapterStudy.noteMap && chapterStudy.noteMap[key] && chapterStudy.noteMap[key].text) || '')).trim();
    if (text) {
      found = i;
      break;
    }
  }
  if (found < 0) {
    showAppStatus(dir < 0 ? 'No verse note before verse ' + chapterStudy.verse + ' in this chapter.' : 'No verse note after verse ' + chapterStudy.verse + ' in this chapter.', 'info');
    return;
  }
  setChapterStudyVerse(overlay, nums[found]);
}

function openMenu() {
  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">Menu</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      <button type="button" id="menu-notes" style="width:100%;margin-bottom:0.5rem;min-height:52px">Verse notes</button>
      <button type="button" id="menu-chapter-study" style="width:100%;margin-bottom:0.5rem;min-height:52px">Chapter study</button>
      <button type="button" id="menu-general-notes" style="width:100%;margin-bottom:0.5rem;min-height:52px">General notes</button>
      <button type="button" id="menu-word-list" style="width:100%;margin-bottom:0.5rem;min-height:52px">KJV word list (words requiring look up)</button>
      <button type="button" id="menu-subjects" style="width:100%;margin-bottom:0.5rem;min-height:52px">Study subjects (figures, prophecy, end times, Satan)</button>
      <button type="button" id="menu-measures" style="width:100%;margin-bottom:0.5rem;min-height:52px">Biblical measures</button>
      <button type="button" id="menu-summary-notes" style="width:100%;margin-bottom:0.5rem;min-height:52px">Summary notes</button>
      <button type="button" id="menu-book-summary" style="width:100%;margin-bottom:0.5rem;min-height:52px">Book summary</button>
      <button type="button" id="menu-print-copy" style="width:100%;margin-bottom:0.5rem;min-height:52px">Print or copy</button>
      <button type="button" id="menu-chains" style="width:100%;margin-bottom:0.5rem;min-height:52px">Chains</button>
      <button type="button" id="menu-help" style="width:100%;margin-bottom:0.5rem;min-height:52px">Help / How to use</button>
      <button type="button" id="menu-export" style="width:100%;margin-bottom:0.5rem;min-height:52px">Export study data</button>
      <button type="button" id="menu-import-data" style="width:100%;margin-bottom:0.5rem;min-height:52px">Import study data</button>
      <button type="button" id="menu-import-lex" style="width:100%;margin-bottom:0.5rem;min-height:52px">Import Dictionary (Strong's)</button>
      <button type="button" id="menu-import-tsk" style="width:100%;margin-bottom:0.5rem;min-height:52px">Load More Cross-References (optional)</button>
      <button type="button" id="menu-import-topics" style="width:100%;margin-bottom:0.5rem;min-height:52px">Load Topical Pack (optional)</button>
      <button type="button" id="menu-import-ot" style="width:100%;margin-bottom:0.5rem;min-height:52px">Import Old Testament (JSON)</button>
      <button type="button" id="menu-import-nt" style="width:100%;margin-bottom:0.5rem;min-height:52px">Import New Testament (JSON)</button>
      <button type="button" id="menu-import" style="width:100%;margin-bottom:0.5rem;min-height:52px">Import Book (JSON)</button>
      <button type="button" id="menu-settings" style="width:100%;margin-bottom:0.5rem;min-height:52px">Settings</button>
      <button type="button" id="menu-check-update" style="width:100%;margin-bottom:0.5rem;min-height:52px">Check for update</button>
      <button type="button" id="menu-force-refresh" style="width:100%;margin-bottom:0.5rem;min-height:52px">Force refresh app</button>
      <button type="button" id="menu-about" style="width:100%;margin-bottom:0.5rem;min-height:52px">About / Privacy</button>
      <button type="button" id="menu-lock" style="width:100%;margin-bottom:0.5rem;min-height:52px">Lock app (require password)</button>
      <button type="button" id="menu-clear-sample" style="width:100%;margin-bottom:0.5rem;min-height:52px;color:var(--danger)">Remove sample book</button>
    </div>
  `);
  $('.close', overlay).onclick = () => closeOverlay(overlay);
  [
    ['menu-notes', 'verse-notes'], ['menu-chapter-study', 'chapter-study'],
    ['menu-general-notes', 'general-notes'], ['menu-measures', 'measures'], ['menu-word-list', 'word-list'], ['menu-subjects', 'subjects'],
    ['menu-summary-notes', 'summary-notes'], ['menu-book-summary', 'book-summary'],
    ['menu-print-copy', 'print-copy'], ['menu-chains', 'chains'],
    ['menu-help', 'help'], ['menu-export', 'export']
  ].forEach(([id, act]) => {
    const btn = $('#' + id, overlay);
    if (btn) btn.onclick = () => { closeOverlay(overlay); runShellAction(act); };
  });
  $('#menu-import-data', overlay).onclick = () => { closeOverlay(overlay); openImportData(); };
  $('#menu-import-lex', overlay).onclick = () => { closeOverlay(overlay); openImportLexicon(); };
  $('#menu-import-tsk', overlay).onclick = () => { closeOverlay(overlay); openImportTsk(); };
  $('#menu-import-topics', overlay).onclick = () => { closeOverlay(overlay); openImportTopics(); };
  $('#menu-import-ot', overlay).onclick = () => { closeOverlay(overlay); openBookNav({ importTestament: 'OT' }); };
  $('#menu-import-nt', overlay).onclick = () => { closeOverlay(overlay); openBookNav({ importTestament: 'NT' }); };
  $('#menu-import', overlay).onclick = () => { closeOverlay(overlay); openImport(); };
  $('#menu-settings', overlay).onclick = () => { closeOverlay(overlay); openSettings(); };
  $('#menu-check-update', overlay).onclick = () => { closeOverlay(overlay); checkForAppUpdate(); };
  $('#menu-about', overlay).onclick = () => { closeOverlay(overlay); openAbout(); };
  $('#menu-force-refresh', overlay).onclick = async () => {
    closeOverlay(overlay);
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const r of regs) await r.unregister();
      }
      if (window.caches) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch (_) {}
    location.reload(true);
  };
  $('#menu-lock', overlay).onclick = () => {
    localStorage.removeItem('kjv-unlocked');
    location.reload();
  };
  $('#menu-clear-sample', overlay).onclick = async () => {
    if (confirm('Remove the public-domain sample Genesis book? Your highlights/notes for it will remain in storage but the text will be gone until re-imported.')) {
      await storage.deleteBook('gen');
      books = await storage.getAllBooks();
      closeOverlay(overlay);
      if (books.length) {
        currentBookId = books[0].id;
        currentChapter = 1;
        await renderChapter(currentBookId, currentChapter);
      } else {
        currentBookId = null;
        showEmptyState();
      }
    }
  };
}

function openImport() {
  const overlay = showOverlay(`
    <div class="panel">
      <button class="close" type="button">×</button>
      <h2>Import Book</h2>
      <p style="margin-bottom:0.8rem;font-size:0.95em;line-height:1.5">
        Select a JSON file matching the required schema (one book or multiple).
        The file never leaves this device.
      </p>
      <div class="import-zone">
        <p>Choose .json file</p>
        <input type="file" id="file-input" accept=".json,application/json">
      </div>
      <details style="margin-top:1rem">
        <summary style="cursor:pointer;padding:0.5rem 0">JSON schema (tap to expand)</summary>
        <pre style="font-size:0.8rem;overflow:auto;background:var(--bg);padding:0.8rem;border-radius:8px;margin-top:0.5rem;white-space:pre-wrap">{
  "id": "gen",
  "name": "Genesis",
  "abbrev": "Gen",
  "testament": "OT",
  "chapters": [
    {
      "number": 1,
      "verses": [
        { "number": 1, "text": "In the beginning…" }
      ]
    }
  ]
}</pre>
      </details>
      <p style="margin-top:1rem;font-size:0.9em;color:var(--text-dim)">
        You may also wrap multiple books: <code>{ "books": [ … ] }</code>
      </p>
    </div>
  `, { center: true });
  $('.close', overlay).onclick = () => closeOverlay(overlay);
  $('#file-input', overlay).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const imported = await bible.importBookJSON(json);
      books = await storage.getAllBooks();
      closeOverlay(overlay);
      alert(`Imported ${imported.length} book(s) successfully.`);
      if (imported.length) {
        // Stay on current book if still available; otherwise open first imported
        const stillHere = currentBookId && books.find(b => b.id === currentBookId);
        if (!stillHere) {
          currentBookId = imported[0].id;
          currentChapter = 1;
        }
        await renderChapter(currentBookId, currentChapter);
      }
    } catch (err) {
      console.error('Import failed', err);
      alert('Import failed: ' + (err.message || err) + '\n\nYour existing books and notes are unchanged.');
    }
  };
}


// ---------- Biblical measures converter (length + weight) ----------
function openBiblicalMeasures() {
  const UNITS = [
    // Length
    { id: 'cubit_common', name: 'Cubit (common)', type: 'length', inches: 18, note: 'Common cubit ≈18 in (45.7 cm). From elbow to fingertip. Siloam tunnel suggests ~17.5 in. Used for most building and height descriptions (Noah’s ark, tabernacle, Goliath).' },
    { id: 'cubit_long', name: 'Cubit (long / royal)', type: 'length', inches: 20.4, note: 'Long or royal cubit ≈20.4 in (51.8 cm). Common cubit + one handbreadth (Ezek 40:5). Often used for temple and royal construction.' },
    { id: 'span', name: 'Span', type: 'length', inches: 9, note: 'Span ≈9 in (half a common cubit). Thumb to little finger outstretched. Used for smaller measurements (e.g., breastplate, Goliath’s height “and a span”).' },
    { id: 'handbreadth', name: 'Handbreadth', type: 'length', inches: 3, note: 'Handbreadth ≈3 in (width of four fingers). ≈1/6 cubit. Used for table borders, wall thicknesses, etc.' },
    { id: 'finger', name: 'Finger / Fingerbreadth', type: 'length', inches: 0.75, note: 'Fingerbreadth ≈0.75 in. Smallest common length unit (Jer 52:21).' },
    { id: 'reed', name: 'Reed', type: 'length', inches: 108, note: 'Reed ≈9 ft (6 common cubits). Ezekiel’s measuring reed is 6 long cubits. Used for larger architectural measurements.' },
    { id: 'fathom', name: 'Fathom', type: 'length', inches: 72, note: 'Fathom ≈6 ft (outstretched arms). NT measure of depth (Acts 27:28).' },
    { id: 'stadion', name: 'Stadion / Furlong', type: 'length', inches: 7284, note: 'Stadion ≈607 ft (185 m). Greek length; KJV often translates as “furlong.”' },
    { id: 'mile_roman', name: 'Roman mile', type: 'length', inches: 58320, note: 'Roman mile ≈4,860 ft (1.48 km). NT “mile” (Matt 5:41).' },
    { id: 'sabbath', name: "Sabbath day's journey", type: 'length', inches: 36000, note: 'Sabbath day’s journey ≈2,000 common cubits ≈3,000 ft (≈0.57 mi). Traditional maximum travel distance on the Sabbath (Acts 1:12).' },
    { id: 'days_journey', name: "Day's journey", type: 'length', inches: 1267200, note: 'Approximate day’s journey ≈20–25 miles (often taken as ~20 mi / 32 km for estimation). Varies by terrain and mode of travel.' },

    // Weight
    { id: 'gerah', name: 'Gerah (1/20 shekel)', type: 'weight', grams: 0.5665, note: 'Gerah = 1/20 shekel ≈0.57 g. Smallest standard weight unit (Ex 30:13).' },
    { id: 'beka', name: 'Beka (½ shekel)', type: 'weight', grams: 5.665, note: 'Beka = half shekel ≈5.7 g. Used for temple tax and jewelry (Ex 38:26; Gen 24:22).' },
    { id: 'pim', name: 'Pim (≈⅔ shekel)', type: 'weight', grams: 7.55, note: 'Pim ≈⅔ shekel ≈7.6 g. Appears in 1 Sam 13:21 (price of sharpening). Archaeological weights confirm the value.' },
    { id: 'shekel', name: 'Shekel', type: 'weight', grams: 11.33, note: 'Shekel ≈11.33 g (Judahite archaeological standard). Basic weight unit. Sanctuary shekel is the reference for many calculations (Ex 30:13).' },
    { id: 'mina', name: 'Mina (50 shekels)', type: 'weight', grams: 566.5, note: 'Mina = 50 shekels ≈0.57 kg (most OT contexts). Ezekiel 45:12 uses 60 shekels. Greek/NT mina is larger.' },
    { id: 'talent', name: 'Talent (3,000 shekels)', type: 'weight', grams: 33990, note: 'Talent = 60 minas = 3,000 shekels ≈34 kg (≈75 lb). Largest common weight unit for gold, silver, and bulk goods.' },
    { id: 'litra', name: 'Litra / Pound (NT)', type: 'weight', grams: 340, note: 'Litra (Roman pound) ≈340 g (≈12 oz). NT unit (John 12:3; 19:39).' },

    // Volume – dry
    { id: 'kab', name: 'Kab / Cab', type: 'volume', liters: 1.2, note: 'Kab ≈1.2 L (≈1.3 dry qt). Small dry measure (2 Kgs 6:25).' },
    { id: 'omer', name: 'Omer', type: 'volume', liters: 2.2, note: 'Omer = 1/10 ephah ≈2.2 L (≈2 dry qt). Explicitly defined (Ex 16:36).' },
    { id: 'seah', name: 'Seah', type: 'volume', liters: 7.3, note: 'Seah = 1/3 ephah ≈7.3 L (≈7 dry qt). Used for flour and grain (Gen 18:6).' },
    { id: 'ephah', name: 'Ephah', type: 'volume', liters: 22, note: 'Ephah ≈22 L (≈5.8 US gal / 20 dry qt). Standard dry measure equal to the bath (Ezek 45:11).' },
    { id: 'lethech', name: 'Lethech', type: 'volume', liters: 110, note: 'Lethech = 5 ephahs ≈110 L (half a homer). Rare unit (Hos 3:2).' },
    { id: 'homer', name: 'Homer / Cor (dry)', type: 'volume', liters: 220, note: 'Homer (or cor) = 10 ephahs ≈220 L (≈6.25 US bushels). Largest common dry measure.' },

    // Volume – liquid
    { id: 'log', name: 'Log', type: 'volume', liters: 0.3, note: 'Log ≈0.3 L (≈0.63 US pt). Smallest liquid measure (Lev 14:10).' },
    { id: 'hin', name: 'Hin', type: 'volume', liters: 3.7, note: 'Hin = 1/6 bath ≈3.7 L (≈1 US gal). Used for oil and wine in offerings (Ex 29:40).' },
    { id: 'bath', name: 'Bath', type: 'volume', liters: 22, note: 'Bath ≈22 L (≈5.8 US gal). Liquid equivalent of the ephah (Ezek 45:11). For the molten sea: 1 Kings 7:26 gives ordinary contents (2,000 baths); 2 Chronicles 4:5 gives full capacity to the brim (3,000 baths).' },
    { id: 'cor_liquid', name: 'Cor / Homer (liquid)', type: 'volume', liters: 220, note: 'Cor (or homer) = 10 baths ≈220 L. Large liquid measure.' },
    { id: 'metretes', name: 'Metretes / Firkin (NT)', type: 'volume', liters: 39, note: 'Metretes ≈39 L (≈10.3 US gal). NT unit (John 2:6 – the waterpots at Cana).' },

    // Counting term (KJV English)
    { id: 'score', name: 'Score', type: 'count', factor: 20, note: 'Score = 20. KJV English counting term (not a Hebrew/Greek weight or length unit). “Sixscore” = 120, “threescore” = 60, “fourscore” = 80. Used for ages, quantities, and talents (e.g., 1 Kings 9:14 “sixscore talents”).' }
  ];

  const overlay = showOverlay(`
    <div class="panel" style="max-width:480px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">Biblical measures</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      <p style="margin:0 0 0.8rem;font-size:0.9em;color:var(--text-dim);line-height:1.4">
        Approximate modern equivalents for biblical length, weight, and volume units. Absolute values varied by time and place; the figures used here are common scholarly/archaeological estimates. “Score” is a KJV English counting term (= 20), not an ancient weight or length unit.
      </p>
      <label style="display:block;font-size:0.9em;color:var(--text-dim);margin-bottom:0.3rem">Unit</label>
      <select id="measure-unit" class="search-box" style="margin-bottom:0.8rem;width:100%;min-height:48px">
        ${UNITS.map(u => '<option value="' + u.id + '">' + escapeHtml(u.name) + '</option>').join('')}
      </select>
      <label style="display:block;font-size:0.9em;color:var(--text-dim);margin-bottom:0.3rem">Quantity</label>
      <input type="number" id="measure-input" class="search-box" inputmode="decimal" step="any" min="0" placeholder="e.g. 60" style="margin-bottom:0.8rem" autocomplete="off">
      <div id="measure-result" style="background:var(--bg);border:1px solid var(--border);border-radius:var(--radius);padding:0.9rem 1rem;line-height:1.55;min-height:10rem;font-size:0.95em">
        Select a unit and enter a quantity.
      </div>
      <div style="display:flex;gap:0.5rem;margin-top:0.8rem">
        <button type="button" id="measure-copy" style="flex:1;min-height:48px">Copy results</button>
        <button type="button" id="measure-clear" style="flex:1;min-height:48px">Clear</button>
      </div>
    </div>
  `);

  const close = () => closeOverlay(overlay);
  $('.close', overlay).onclick = close;

  const unitSel = $('#measure-unit', overlay);
  const input = $('#measure-input', overlay);
  const result = $('#measure-result', overlay);

  function fmt(v, d) {
    if (!isFinite(v)) return '—';
    const n = Math.round(v * Math.pow(10, d)) / Math.pow(10, d);
    return n.toFixed(d).replace(/\.?0+$/, '') || '0';
  }

  function update() {
    const unitId = unitSel.value;
    const unit = UNITS.find(u => u.id === unitId) || UNITS[0];
    const raw = (input.value || '').trim();
    if (!raw) {
      result.innerHTML = 'Enter a quantity.';
      return;
    }
    const n = parseFloat(raw);
    if (!isFinite(n) || n < 0) {
      result.innerHTML = 'Enter a valid non-negative number.';
      return;
    }

    let html = '<div><strong>' + escapeHtml(String(n)) + ' ' + escapeHtml(unit.name.toLowerCase()) + (n === 1 ? '' : 's') + '</strong></div>';
    html += '<div style="margin-top:0.35rem;font-size:0.88em;color:var(--text-dim)">' + escapeHtml(unit.note) + '</div>';

    let plain = n + ' ' + unit.name + (n === 1 ? '' : 's') + '\n' + unit.note + '\n\n';

    if (unit.type === 'length') {
      const totalInches = n * unit.inches;
      const feet = totalInches / 12;
      const yards = feet / 3;
      const miles = feet / 5280;
      const meters = totalInches * 0.0254;
      const cm = meters * 100;

      const wholeFeet = Math.floor(feet);
      const remInches = totalInches - wholeFeet * 12;

      html += '<div style="margin-top:0.6rem">Inches: ' + fmt(totalInches, 2) + ' in</div>';
      html += '<div>Feet: ' + fmt(feet, 2) + ' ft';
      if (wholeFeet > 0 || remInches > 0.05) {
        html += '  (' + wholeFeet + ' ft ' + fmt(remInches, 1) + ' in)';
      }
      html += '</div>';
      html += '<div>Yards: ' + fmt(yards, 2) + ' yd</div>';
      if (miles >= 0.01) html += '<div>Miles: ' + fmt(miles, 3) + ' mi</div>';
      html += '<div>Meters: ' + fmt(meters, 2) + ' m</div>';
      html += '<div>Centimeters: ' + fmt(cm, 1) + ' cm</div>';

      plain += 'Inches: ' + fmt(totalInches, 2) + ' in\n';
      plain += 'Feet: ' + fmt(feet, 2) + ' ft';
      if (wholeFeet > 0 || remInches > 0.05) plain += ' (' + wholeFeet + ' ft ' + fmt(remInches, 1) + ' in)';
      plain += '\n';
      plain += 'Yards: ' + fmt(yards, 2) + ' yd\n';
      if (miles >= 0.01) plain += 'Miles: ' + fmt(miles, 3) + ' mi\n';
      plain += 'Meters: ' + fmt(meters, 2) + ' m\n';
      plain += 'Centimeters: ' + fmt(cm, 1) + ' cm\n';
    } else if (unit.type === 'weight') {
      const grams = n * unit.grams;
      const ounces = grams / 28.349523125;
      const pounds = ounces / 16;
      const wholePounds = Math.floor(pounds);
      const remOunces = ounces - wholePounds * 16;
      const kg = grams / 1000;

      html += '<div style="margin-top:0.6rem">Grams: ' + fmt(grams, 2) + ' g</div>';
      html += '<div>Ounces: ' + fmt(ounces, 3) + ' oz</div>';
      html += '<div>Pounds: ' + fmt(pounds, 4) + ' lb</div>';
      if (wholePounds > 0) {
        html += '<div>Combination: ' + wholePounds + ' lb ' + fmt(remOunces, 2) + ' oz</div>';
      }
      if (kg >= 0.1) html += '<div>Kilograms: ' + fmt(kg, 3) + ' kg</div>';

      plain += 'Grams: ' + fmt(grams, 2) + ' g\n';
      plain += 'Ounces: ' + fmt(ounces, 3) + ' oz\n';
      plain += 'Pounds: ' + fmt(pounds, 4) + ' lb\n';
      if (wholePounds > 0) plain += 'Combination: ' + wholePounds + ' lb ' + fmt(remOunces, 2) + ' oz\n';
      if (kg >= 0.1) plain += 'Kilograms: ' + fmt(kg, 3) + ' kg\n';
    } else if (unit.type === 'volume') {
      const liters = n * unit.liters;
      const usGal = liters / 3.785411784;
      const impGal = liters / 4.54609;
      const ml = liters * 1000;

      html += '<div style="margin-top:0.6rem">Liters: ' + fmt(liters, 1) + ' L</div>';
      html += '<div>US gallons: ' + fmt(usGal, 1) + ' gal</div>';
      html += '<div>Imperial gallons: ' + fmt(impGal, 1) + ' gal</div>';
      html += '<div>Milliliters: ' + fmt(ml, 0) + ' mL</div>';

      plain += 'Liters: ' + fmt(liters, 1) + ' L\n';
      plain += 'US gallons: ' + fmt(usGal, 1) + ' gal\n';
      plain += 'Imperial gallons: ' + fmt(impGal, 1) + ' gal\n';
      plain += 'Milliliters: ' + fmt(ml, 0) + ' mL\n';
    } else if (unit.type === 'count') {
      const total = n * unit.factor;
      html += '<div style="margin-top:0.6rem"><strong>Equals: ' + fmt(total, 0) + '</strong></div>';
      html += '<div style="font-size:0.9em;color:var(--text-dim);margin-top:0.3rem">Useful for KJV phrases such as “sixscore talents” (= 120 talents).</div>';
      plain += 'Equals: ' + fmt(total, 0) + '\n';
      plain += 'Useful for KJV phrases such as “sixscore talents” (= 120 talents).\n';
    }

    result.innerHTML = html;
    result.dataset.plain = plain.trim();
  }

  unitSel.onchange = update;
  input.oninput = update;
  input.onkeyup = update;

  $('#measure-clear', overlay).onclick = () => {
    input.value = '';
    update();
    input.focus();
  };

  $('#measure-copy', overlay).onclick = () => {
    const text = result.dataset.plain || '';
    if (!text) {
      alert('Enter a quantity first.');
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        const btn = $('#measure-copy', overlay);
        const orig = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = orig; }, 1500);
      }).catch(() => {
        alert('Could not copy. Select the results and copy manually.');
      });
    } else {
      alert('Clipboard not available. Select the results and copy manually.');
    }
  };

  setTimeout(() => { if (input) input.focus(); }, 80);
  update();
}

function openSettings() {
  const overlay = showOverlay(`
    <div class="panel">
      <button class="close" type="button">×</button>
      <h2>Settings</h2>
      <div class="settings-row">
        <label>Font size</label>
        <div class="font-controls">
          <button type="button" id="set-font-down">A−</button>
          <span id="font-val">${settings.fontSize.toFixed(2)}</span>
          <button type="button" id="set-font-up">A+</button>
        </div>
      </div>
      <div class="settings-row">
        <label>Line spacing</label>
        <div class="font-controls">
          <button type="button" id="set-lh-down">−</button>
          <span id="lh-val">${settings.lineHeight.toFixed(2)}</span>
          <button type="button" id="set-lh-up">+</button>
        </div>
      </div>
      <div class="settings-row">
        <label for="hc-toggle">High contrast</label>
        <input type="checkbox" id="hc-toggle" ${settings.highContrast ? 'checked' : ''} style="width:24px;height:24px">
      </div>
      <p style="margin-top:1.2rem;font-size:0.9em;color:var(--text-dim)">
        All settings and study data are stored only on this device (IndexedDB).
      </p>
    </div>
  `);
  $('.close', overlay).onclick = () => closeOverlay(overlay);

  const update = async () => {
    applySettings();
    await storage.saveSettings(settings);
    $('#font-val', overlay).textContent = settings.fontSize.toFixed(2);
    $('#lh-val', overlay).textContent = settings.lineHeight.toFixed(2);
  };

  $('#set-font-down', overlay).onclick = () => { settings.fontSize = Math.max(0.95, +(settings.fontSize - 0.1).toFixed(2)); update(); };
  $('#set-font-up', overlay).onclick = () => { settings.fontSize = Math.min(2.4, +(settings.fontSize + 0.1).toFixed(2)); update(); };
  $('#set-lh-down', overlay).onclick = () => { settings.lineHeight = Math.max(1.3, +(settings.lineHeight - 0.1).toFixed(2)); update(); };
  $('#set-lh-up', overlay).onclick = () => { settings.lineHeight = Math.min(2.6, +(settings.lineHeight + 0.1).toFixed(2)); update(); };
  $('#hc-toggle', overlay).onchange = (e) => { settings.highContrast = e.target.checked; update(); };
}



async function doExportData() {
  try {
    const data = await storage.exportAllData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `kjv-study-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    alert('Backup downloaded. Keep this file private — it contains your notes and highlights.');
  } catch (e) {
    alert('Export failed: ' + (e.message || e));
  }
}

function openImportData() {
  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">Import study data</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      <p style="margin-bottom:0.9rem;line-height:1.5;font-size:0.95em">
        Choose a backup file previously exported from this app
        (<code>kjv-study-backup-….json</code>).
        This restores highlights, notes, cross-references, learning data, settings, and any books in the backup.
      </p>
      <div class="import-zone">
        <p>Select backup .json file</p>
        <input type="file" id="data-file-input" accept=".json,application/json">
      </div>
      <p style="margin-top:0.9rem;font-size:0.9em;color:var(--text-dim)">
        Existing data with the same keys will be overwritten. Everything stays on this device only.
      </p>
    </div>
  `, { center: true });
  $('.close', overlay).onclick = () => closeOverlay(overlay);
  $('#data-file-input', overlay).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      await storage.importAllData(json);
      books = await storage.getAllBooks();
      settings = await storage.getSettings();
      applySettings();
      closeOverlay(overlay);
      alert('Import complete.');
      if (books.length) {
        const last = await storage.getLastPosition();
        if (last && books.find(b => b.id === last.bookId)) {
          currentBookId = last.bookId;
          currentChapter = last.chapter || 1;
        } else {
          currentBookId = books[0].id;
          currentChapter = 1;
        }
        await renderChapter(currentBookId, currentChapter);
      } else {
        showEmptyState();
      }
    } catch (err) {
      alert('Import failed: ' + (err.message || err));
    }
  };
}





async function openDictionary(prefill) {
  recordPlace('Dictionary', 'dict', {});
  const pack = await storage.getLexiconPack();
  const hasLex = !!(pack && pack.entries);

  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">Dictionary</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      <div style="display:flex;gap:0.4rem;margin-bottom:0.6rem;flex-wrap:wrap">
        <button type="button" class="dict-tab" data-lex="strongs" style="flex:1;min-height:44px;font-weight:700">Strong\'s</button>
        <button type="button" class="dict-tab" data-lex="bdb" style="flex:1;min-height:44px">BDB</button>
        <button type="button" class="dict-tab" data-lex="thayer" style="flex:1;min-height:44px">Thayer\'s</button>
      </div>
      <input type="search" id="dict-q" placeholder="Word or number (H1, G26)"
        style="width:100%;padding:0.7rem;font-size:1.05rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);min-height:48px"
        value="${escapeHtml(prefill || '')}">
      <button type="button" id="dict-go" style="width:100%;margin-top:0.5rem;min-height:48px;background:var(--accent);color:#111;font-weight:600">Search</button>
      <div id="dict-results" style="margin-top:1rem"></div>
      <p id="dict-note" style="margin-top:0.8rem;font-size:0.85em;color:var(--text-dim)"></p>
    </div>
  `);
  $('.close', overlay).onclick = () => closeOverlay(overlay);


  let currentLex = 'strongs';
  const tabs = overlay.querySelectorAll('.dict-tab');
  function setTab(lex) {
    currentLex = lex;
    tabs.forEach(t => {
      const on = t.dataset.lex === lex;
      t.style.fontWeight = on ? '700' : '400';
      t.style.background = on ? 'var(--accent)' : '';
      t.style.color = on ? '#111' : '';
    });
    const note = $('#dict-note', overlay);
    if (note) note.textContent = lex === 'bdb' ? 'Brown-Driver-Briggs Hebrew Lexicon (public domain)'
      : lex === 'thayer' ? "Thayer's Greek-English Lexicon (public domain)"
      : "Strong's Hebrew & Greek (1890)";
  }
  tabs.forEach(t => t.onclick = () => setTab(t.dataset.lex));
  setTab('strongs');

  async function runSearch() {
    const q = ($('#dict-q', overlay).value || '').trim();
    const box = $('#dict-results', overlay);
    if (!q) { box.innerHTML = ''; return; }
    lastDictTerm = q;
    try { sessionStorage.setItem('kjv-last-dict', JSON.stringify(lastDictTerm)); } catch (_) {}
    updateLeftPills();
    box.innerHTML = '<p style="color:var(--text-dim)">Searching…</p>';
    let html = '';
    const upper = q.toUpperCase();
    if (currentLex === 'bdb') {
      const data = await loadBDB();
      let key = upper.startsWith('H') ? upper : ('H' + upper.replace(/\D/g,''));
      const hit = data[key];
      html = hit ? '<div style="line-height:1.5;white-space:pre-wrap">' + escapeHtml(hit) + '</div>' : '<p style="color:var(--text-dim)">No BDB entry. Try a number like H430.</p>';
    } else if (currentLex === 'thayer') {
      const data = await loadThayer();
      let key = upper.startsWith('G') ? upper : ('G' + upper.replace(/\D/g,''));
      const hit = data[key];
      html = hit ? '<div style="line-height:1.5;white-space:pre-wrap">' + escapeHtml(hit) + '</div>' : '<p style="color:var(--text-dim)">No Thayer entry. Try a number like G26.</p>';
    } else {
      const packs = await loadStrongsPacks();
      const gloss = packs.gloss || {};
      const hit = gloss[upper] || gloss[upper.replace(/^H|^G/,'')];
      const text = typeof hit === 'string' ? hit : (hit && (hit.gloss || hit.def || hit.kjv_def)) || '';
      html = text ? '<div><strong>' + escapeHtml(upper) + '</strong><br>' + escapeHtml(text) + '</div>' : '<p style="color:var(--text-dim)">No Strong\'s match. Try H430 or G26.</p>';
    }
    box.innerHTML = html;
  }
  $('#dict-go', overlay).onclick = runSearch;
  $('#dict-q', overlay).addEventListener('keydown', (e) => { if (e.key === 'Enter') runSearch(); });
  if (prefill) setTimeout(runSearch, 40);
}

async function loadCrossRefsForBook(bookId, bookName) {
  const prefix = bookId + '.';
  const existing = await storage.getTskPack();
  const loadedBooks = (existing && Array.isArray(existing.loadedBooks))
    ? existing.loadedBooks.slice()
    : [];

  // Count how many this book already has in the stored pack
  let already = 0;
  if (existing && existing.verses) {
    for (const k of Object.keys(existing.verses)) {
      if (k.startsWith(prefix)) already++;
    }
  }

  // If this book was already marked loaded and has data, just return the count
  if (loadedBooks.includes(bookId) && already > 0) {
    return already;
  }

  // Try to get source data: existing full pack first, else fetch the shipped file
  let sourceVerses = (existing && existing.verses) ? existing.verses : null;

  if (!sourceVerses || already === 0) {
    try {
      const resp = await fetch('./crossrefs-kjv-tsk.json', { cache: 'force-cache' });
      if (!resp.ok) throw new Error('not reachable');
      const json = await resp.json();
      if (!json || !json.verses) throw new Error('invalid file');
      sourceVerses = json.verses;
    } catch (e) {
      throw new Error('Could not reach the cross-reference file. If you are on a phone, open the app from the same folder that contains crossrefs-kjv-tsk.json, or use Menu → Load More Cross-References (optional) once.');
    }
  }

  // Merge this book's verses into the pack
  const merged = (existing && existing.verses) ? { ...existing.verses } : {};
  let count = 0;
  for (const [k, v] of Object.entries(sourceVerses)) {
    if (k.startsWith(prefix)) {
      merged[k] = v;
      count++;
    }
  }
  if (!count) throw new Error('No cross-references found for ' + (bookName || bookId));

  if (!loadedBooks.includes(bookId)) loadedBooks.push(bookId);

  await storage.saveTskPack({
    source: (existing && existing.source) || 'CrossReferences.org / TSK',
    version: (existing && existing.version) || 1,
    verses: merged,
    loadedBooks
  });
  return count;
}

async function loadCrossRefsForLoadedBooks() {
  const existing = await storage.getTskPack();
  let verses = (existing && existing.verses) ? existing.verses : null;
  if (!verses || !Object.keys(verses).length) {
    const resp = await fetch('./crossrefs-kjv-tsk.json', { cache: 'force-cache' });
    if (!resp.ok) throw new Error('Could not reach the cross-reference file.');
    const json = await resp.json();
    if (!json || !json.verses) throw new Error('invalid file');
    verses = json.verses;
  }
  const loadedBooks = (existing && Array.isArray(existing.loadedBooks)) ? existing.loadedBooks.slice() : [];
  for (const book of books) {
    if (!book || !book.id || bible.isSampleBook(book)) continue;
    if (!loadedBooks.includes(book.id)) loadedBooks.push(book.id);
  }
  await storage.saveTskPack({
    source: (existing && existing.source) || 'CrossReferences.org / TSK',
    version: (existing && existing.version) || 1,
    verses,
    loadedBooks
  });
  return loadedBooks.length;
}

async function openImportTopics() {
  const existing = await storage.getTopicsPack().catch(() => null);
  const n = packTopicCount(existing);
  const status0 = n
    ? `<p id="topics-status" class="testament-import-status ok">✓ Topical pack loaded (${n.toLocaleString()} topics). It stays loaded. You can load it again if needed.</p>`
    : `<p id="topics-status" class="testament-import-status">Not loaded. Tap once to load <code>topics-torrey.json</code> from this site (verse references only). The app still works without it.</p>`;

  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">Load Topical Pack</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      ${status0}
      <button type="button" id="topics-load-btn" class="btn-import-testament">${n ? '✓ Loaded — load again' : 'Load Topical Pack'}</button>
      <button type="button" id="topics-retry-btn" class="btn-import-testament-retry" hidden>Try again</button>
      <p style="margin-top:0.9rem;font-size:0.92em;color:var(--text-dim);line-height:1.45">
        File name: <code>topics-torrey.json</code> in the repo root. Or choose the file here.
      </p>
      <div class="import-zone" style="margin-top:0.6rem">
        <p style="font-size:1.05em;margin-bottom:0.5rem">Optional: choose the file</p>
        <input type="file" id="topics-file" accept=".json,application/json" style="font-size:1.05em">
      </div>
    </div>
  `);
  $('.close', overlay).onclick = () => closeOverlay(overlay);
  const statusEl = $('#topics-status', overlay);
  const loadBtn = $('#topics-load-btn', overlay);
  const retryBtn = $('#topics-retry-btn', overlay);

  function setStatus(kind, text) {
    statusEl.classList.remove('ok', 'fail');
    if (kind === 'ok') statusEl.classList.add('ok');
    if (kind === 'fail') statusEl.classList.add('fail');
    statusEl.innerHTML = text;
  }

  function validatePack(json) {
    if (!json || !Array.isArray(json.topics)) {
      throw new Error('Not a valid topical pack for this app (need topics[]).');
    }
    const clean = [];
    for (const t of json.topics) {
      if (!t || !t.name || !Array.isArray(t.refs) || !t.refs.length) continue;
      clean.push({ name: String(t.name), refs: t.refs.map(String).slice(0, 24) });
    }
    if (!clean.length) throw new Error('This pack has no usable topics.');
    return {
      source: json.source || "Torrey's New Topical Textbook",
      version: json.version || 1,
      topics: clean
    };
  }

  async function installPack(json) {
    const pack = validatePack(json);
    await storage.saveTopicsPack(pack);
    setStatus('ok', '✓ Topical pack loaded (' + pack.topics.length.toLocaleString() + ' topics). It stays loaded.');
    loadBtn.textContent = '✓ Loaded';
    loadBtn.style.background = '#2ecc71';
    retryBtn.hidden = true;
  }

  async function loadBundled() {
    loadBtn.disabled = true;
    setStatus('', 'Loading topics-torrey.json…');
    retryBtn.hidden = true;
    try {
      const resp = await fetch('./topics-torrey.json');
      if (!resp.ok) throw new Error('topics-torrey.json was not found next to index.html.');
      const json = await resp.json();
      await installPack(json);
    } catch (err) {
      setStatus('fail', 'Not completed. ' + (err.message || err));
      retryBtn.hidden = false;
    } finally {
      loadBtn.disabled = false;
    }
  }

  loadBtn.onclick = loadBundled;
  retryBtn.onclick = loadBundled;
  $('#topics-file', overlay).onchange = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      setStatus('', 'Loading “' + file.name + '”…');
      const json = JSON.parse(await file.text());
      await installPack(json);
    } catch (err) {
      setStatus('fail', 'Not completed. ' + (err.message || err));
      retryBtn.hidden = false;
    }
  };
}

async function openImportTsk() {
  const existing = await storage.getTskPack();
  const status = existing && existing.verses
    ? `<p style="color:var(--accent);margin-bottom:0.8rem;font-size:1.05em">Already loaded (${Object.keys(existing.verses).length.toLocaleString()} verses). You can load it again if needed.</p>`
    : `<p style="line-height:1.6;margin-bottom:1rem;font-size:1.1em">
        Many cross-references already work without this step.<br><br>
        To load the <strong>complete</strong> list for the whole Bible, tap the button below and choose the file named:<br>
        <code style="font-size:1.05em">crossrefs-kjv-tsk.json</code>
      </p>`;

  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">Load More Cross-References</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      ${status}
      <div class="import-zone">
        <p style="font-size:1.1em;margin-bottom:0.6rem">Tap here and choose the file</p>
        <input type="file" id="tsk-file" accept=".json,application/json" style="font-size:1.05em">
      </div>
    </div>
  `);
  $('.close', overlay).onclick = () => closeOverlay(overlay);
  $('#tsk-file', overlay).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      let rawText;
      if (file.name.endsWith('.gz') || file.type === 'application/gzip') {
        // Decompress with browser DecompressionStream if available
        if (typeof DecompressionStream === 'undefined') {
          throw new Error('This browser cannot decompress .gz files. Please use the uncompressed .json version.');
        }
        const ds = new DecompressionStream('gzip');
        const decompressed = file.stream().pipeThrough(ds);
        rawText = await new Response(decompressed).text();
      } else {
        rawText = await file.text();
      }
      const json = JSON.parse(rawText);
      if (!json.verses || typeof json.verses !== 'object') {
        throw new Error('Not a valid TSK cross-reference pack for this app');
      }
      await storage.saveTskPack({
        source: json.source || 'CrossReferences.org / TSK',
        version: json.version || 1,
        verses: json.verses
      });
      closeOverlay(overlay);
      alert(`TSK pack installed: ${Object.keys(json.verses).length.toLocaleString()} verses with phrase-level cross-references.`);
    } catch (err) {
      alert('Import failed: ' + (err.message || err));
    }
  };
}

function openImportLexicon() {
  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">Import Dictionary</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      <p style="line-height:1.55;margin-bottom:0.9rem">
        Choose the <code>strongs-lexicon.json</code> file (Strong's Hebrew &amp; Greek, public domain).
        Import once; it stays on this device.
      </p>
      <div class="import-zone">
        <p>Select strongs-lexicon.json</p>
        <input type="file" id="lex-file" accept=".json,application/json">
      </div>
    </div>
  `);
  $('.close', overlay).onclick = () => closeOverlay(overlay);
  $('#lex-file', overlay).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      if ((json.format !== 'kjv-study-lexicon' && json.format !== 'nasb-study-lexicon') || !json.entries) {
        throw new Error('Not a valid Strong\'s lexicon file for this app');
      }
      await storage.saveLexiconPack(json);
      closeOverlay(overlay);
      alert(`Dictionary installed: ${json.entryCount || Object.keys(json.entries).length} entries.`);
      // Re-render current chapter so Tap-a-word wrappers become active
      if (currentBookId && currentChapter) {
        await renderChapter(currentBookId, currentChapter, { preserveScroll: document.getElementById('main')?.scrollTop || 0 });
      }
    } catch (err) {
      alert('Import failed: ' + (err.message || err));
    }
  };
}


function occButtons(list) {
  return list.map(r => `
    <button type="button" class="strong-occ" data-key="${escapeHtml(r.key)}" data-hl="${attrEsc(r.hlWord || r.snippet || '')}">
      <div class="ref">${escapeHtml(r.bookName)} ${r.chapter}:${r.verse}</div>
      <div class="snip">${escapeHtml(r.snippet || r.text.slice(0, 90))}</div>
    </button>
  `).join('');
}

function bindOccClicks(overlay) {
  $$('.strong-occ', overlay).forEach(btn => {
    btn.onclick = async () => {
      const key = btn.dataset.key;
      if (!key) return;
      if (currentBookId) {
        const main = document.getElementById('main');
        const book = books.find(b => b.id === currentBookId);
        const label = book ? `${book.name} ${currentChapter}` : `${currentBookId} ${currentChapter}`;
        navStack.push({
          bookId: currentBookId,
          chapter: currentChapter,
          verseKey: getNearestVerseKey() || null,
          scrollTop: main ? main.scrollTop : 0,
          label
        });
        updateNavBackButton();
      }
      closeOverlay(overlay);
      const word = btn.dataset.hl || '';
      await jumpToRef(key, word ? { highlight: word, from: 'Word study' } : undefined);
    };
  });
}

/**
 * Tap-a-word (v6.61.0)
 * The Strong's number is the tag under this word in this verse.
 * Same-number hits follow. The English spelling is never used to pick a number.
 */
let strongsPackPromise = null;
function loadStrongsPacks() {
  if (!strongsPackPromise) {
    strongsPackPromise = Promise.all([
      fetch('./strongs-align.json').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('./strongs-gloss.json').then(r => r.ok ? r.json() : null).catch(() => null)
    ]).then(([align, gloss]) => {
      const byNum = new Map();
      const verses = (align && align.verses) || {};
      for (const [key, spec] of Object.entries(verses)) {
        if (!spec) continue;
        for (const part of String(spec).split(',')) {
          const cut = part.indexOf(':');
          if (cut < 0) continue;
          const index = +part.slice(0, cut);
          for (const id of part.slice(cut + 1).split('+')) {
            if (!id) continue;
            if (!byNum.has(id)) byNum.set(id, []);
            byNum.get(id).push({ key, index });
          }
        }
      }
      return { verses, byNum, gloss: (gloss && gloss.entries) || {}, ok: !!(align && align.verses) };
    });
  }
  return strongsPackPromise;
}


let bdbPromise = null;
function loadBDB() {
  if (!bdbPromise) {
    bdbPromise = fetch('./bdb-clean.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
  }
  return bdbPromise;
}
let thayerPromise = null;
function loadThayer() {
  if (!thayerPromise) {
    thayerPromise = fetch('./thayers.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
  }
  return thayerPromise;
}
async function fullerLexiconFor(id) {
  if (!id) return '';
  const isHeb = String(id).startsWith('H');
  const data = isHeb ? await loadBDB() : await loadThayer();
  return data[id] || '';
}

function wordIndexAt(text, start) {
  if (!Number.isFinite(start)) return -1;
  const re = /[A-Za-z][A-Za-z']*/g;
  let i = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index === start) return i;
    i++;
  }
  return -1;
}

function wordAtIndex(text, index) {
  const re = /[A-Za-z][A-Za-z']*/g;
  let i = 0;
  let m;
  while ((m = re.exec(text || ''))) {
    if (i === index) return m[0];
    i++;
  }
  return '';
}

function tagsAt(spec, index) {
  if (!spec || index < 0) return [];
  for (const part of String(spec).split(',')) {
    const cut = part.indexOf(':');
    if (cut < 0) continue;
    if (+part.slice(0, cut) === index) return part.slice(cut + 1).split('+').filter(Boolean);
  }
  return [];
}

// ---------- KJV word list: "Words requiring look up" (kjv-glossary.js) ----------

/** Open Search already filled in (results then carry the word into the reader). */
async function openSearchFor(query) {
  const q = String(query || '').trim();
  if (!q) return;
  searchSession.query = q;
  searchSession.viewMode = 'books';
  searchSession.selectedBookId = null;
  searchSession.selectedSubjectId = null;
  persistSearchSession();
  await openSearch();
}

function glossaryPrefs() {
  if (!settings.glossary || typeof settings.glossary !== 'object') settings.glossary = { entries: [], hidden: [] };
  if (!Array.isArray(settings.glossary.entries)) settings.glossary.entries = [];
  if (!Array.isArray(settings.glossary.hidden)) settings.glossary.hidden = [];
  return settings.glossary;
}

async function saveGlossaryPrefs() {
  gloss.setUserGlossary(glossaryPrefs());
  await storage.saveSettings(settings);
}

/** Your meaning for a word (new, or replacing the built-in one for you). */
function findMyEntry(term) {
  const t = String(term || '').trim().toLowerCase();
  return glossaryPrefs().entries.find((e) => String(e.term || '').trim().toLowerCase() === t) || null;
}

function lookupMeaningHtml(entry, surface) {
  const note = entry.note ? `<div class="lookup-extra">${escapeHtml(entry.note)}</div>` : '';
  const forms = gloss.plainForms(entry).filter((f) => f.toLowerCase() !== String(surface || '').toLowerCase());
  return `
    <div class="kjv-english-sense">${entry.sometimes ? '<span class="lookup-often">Often means:</span> ' : ''}${escapeHtml(entry.meaning)}</div>
    ${note}
    ${entry.sometimes ? '<div class="lookup-extra">In some verses this word has its everyday meaning; read the verse around it.</div>' : ''}
    ${entry.kind === 'mine' ? '<div class="lookup-mine">Your own meaning</div>' : ''}
    ${forms.length ? `<div class="lookup-extra">Also: ${escapeHtml(forms.slice(0, 8).join(', '))}</div>` : ''}`;
}

/** The look-up box at the top of a tapped word. */
function lookupBlockHtml(hit, word, canMark) {
  if (!hit) {
    return `<div class="kjv-english-note lookup-note lookup-none">
      <div class="kjv-english-label">Words requiring look up</div>
      <div class="lookup-extra">“${escapeHtml(word)}” is not in the KJV word list.</div>
      <div class="lookup-actions">
        <button type="button" class="lookup-edit" data-term="${attrEsc(word)}">Add my meaning</button>
        ${canMark ? '<button type="button" class="lookup-mark">Mark Brown</button>' : ''}
        <button type="button" class="lookup-list" data-q="">Word list</button>
      </div>
    </div>`;
  }
  const e = hit.entry;
  return `<div class="kjv-english-note lookup-note">
    <div class="kjv-english-label">Words requiring look up · ${escapeHtml(gloss.kindLabel(e.kind))}</div>
    <div class="kjv-english-word">“${escapeHtml(hit.text)}”</div>
    ${lookupMeaningHtml(e, hit.text)}
    <div class="lookup-actions">
      <button type="button" class="lookup-find" data-q="${attrEsc(gloss.searchQueryFor(e, /^pattern:/.test(e.id) ? e.term : hit.text))}">Find every use</button>
      ${canMark ? '<button type="button" class="lookup-mark">Mark Brown</button>' : ''}
      <button type="button" class="lookup-edit" data-term="${attrEsc(e.kind === 'mine' ? e.term : hit.text)}" data-meaning="${attrEsc(e.kind === 'mine' ? e.meaning : '')}">${e.kind === 'mine' ? 'Edit my meaning' : 'My meaning'}</button>
      <button type="button" class="lookup-list" data-q="${attrEsc(e.term || hit.text)}">Word list</button>
    </div>
  </div>`;
}

/** Paint one span Brown and keep it (same store as Keep in the colour tray). */
async function markLookupBrown(verseKey, start, end) {
  const parsed = bible.parseKey(verseKey);
  const text = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || '';
  if (!(end > start) || end > text.length) return false;
  const existing = normalizeRanges(await storage.getHighlights(verseKey), text.length);
  const next = existing.filter((r) => r.end <= start || r.start >= end);
  next.push({ color: 'brown', start, end });
  await storage.setHighlights(verseKey, next);
  return true;
}

function bindLookupButtons(overlay, ctx) {
  ctx = ctx || {};
  $$('.lookup-find', overlay).forEach((btn) => {
    btn.onclick = async () => { closeOverlay(overlay); await openSearchFor(btn.dataset.q); };
  });
  $$('.lookup-list', overlay).forEach((btn) => {
    btn.onclick = () => { closeOverlay(overlay); openWordList({ query: btn.dataset.q || '' }); };
  });
  $$('.lookup-edit', overlay).forEach((btn) => {
    btn.onclick = () => openLookupEditor({ term: btn.dataset.term || '', meaning: btn.dataset.meaning || '' }, () => {
      if (ctx.reopen) { closeOverlay(overlay); ctx.reopen(); }
    });
  });
  $$('.lookup-mark', overlay).forEach((btn) => {
    btn.onclick = async () => {
      if (!ctx.verseKey || !(ctx.end > ctx.start)) return;
      const ok = await markLookupBrown(ctx.verseKey, ctx.start, ctx.end);
      closeOverlay(overlay);
      if (ok) {
        const main = document.getElementById('main');
        await renderChapter(currentBookId, currentChapter, { preserveScroll: main ? main.scrollTop : 0 });
        showAppStatus('Marked Brown (Words requiring look up).', 'ok');
      }
    };
  });
}

/** Add or change your own meaning. onDone runs after Save or Delete. */
function openLookupEditor(seed, onDone) {
  const term0 = String(seed && seed.term || '').trim();
  const mine = term0 ? findMyEntry(term0) : null;
  const built = term0 ? gloss.lookupAt('', -1, term0) : null;
  const overlay = showOverlay(`
    <div class="panel lookup-editor">
      <div class="gn-head">
        <h2 class="search-title" style="margin:0">${mine ? 'Edit my meaning' : 'Add my meaning'}</h2>
        <button type="button" class="close search-close" aria-label="Close">×</button>
      </div>
      <label class="lookup-field">Word or phrase
        <input id="lk-term" type="text" autocomplete="off" value="${attrEsc(mine ? mine.term : term0)}" placeholder="for example: wist">
      </label>
      <label class="lookup-field">Other spellings (optional, separated by commas)
        <input id="lk-forms" type="text" autocomplete="off" value="${attrEsc(mine ? (mine.forms || '') : '')}" placeholder="for example: wisteth, wisted">
      </label>
      <label class="lookup-field">Meaning
        <textarea id="lk-meaning" rows="3" placeholder="Plain meaning in your own words">${escapeHtml(mine ? mine.meaning : (seed && seed.meaning) || '')}</textarea>
      </label>
      <label class="lookup-field">Note (optional: where you found it, a verse, a source)
        <textarea id="lk-note" rows="2">${escapeHtml(mine ? (mine.note || '') : '')}</textarea>
      </label>
      ${built && !mine ? `<p class="lookup-extra">Built-in meaning: ${escapeHtml(built.entry.meaning)}. Yours will be shown instead.</p>` : ''}
      <p class="lookup-extra">Your words are painted Brown by the verse-number tap, shown when you tap the word, and saved in Export study data.</p>
      <div class="lookup-actions">
        <button type="button" id="lk-save" class="lookup-primary">Save</button>
        ${mine ? '<button type="button" id="lk-delete" class="lookup-danger">Delete my meaning</button>' : ''}
        <button type="button" id="lk-cancel">Cancel</button>
      </div>
      <p id="lk-msg" class="lookup-msg" role="status"></p>
    </div>`, { center: true });
  const close = () => closeOverlay(overlay);
  $('.close', overlay).onclick = close;
  $('#lk-cancel', overlay).onclick = close;
  $('#lk-save', overlay).onclick = async () => {
    const term = ($('#lk-term', overlay).value || '').trim();
    const meaning = ($('#lk-meaning', overlay).value || '').trim();
    const msg = $('#lk-msg', overlay);
    if (!term) { msg.textContent = 'Type the word or phrase.'; return; }
    if (!meaning) { msg.textContent = 'Type a meaning.'; return; }
    const prefs = glossaryPrefs();
    const old = mine || findMyEntry(term);
    const row = {
      term,
      forms: ($('#lk-forms', overlay).value || '').trim(),
      meaning,
      note: ($('#lk-note', overlay).value || '').trim(),
      updated: new Date().toISOString()
    };
    prefs.entries = prefs.entries.filter((e) => e !== old && String(e.term).trim().toLowerCase() !== term.toLowerCase());
    prefs.entries.push(row);
    await saveGlossaryPrefs();
    close();
    showAppStatus('Saved “' + term + '” in your word list.', 'ok');
    if (typeof onDone === 'function') onDone(row);
  };
  const del = $('#lk-delete', overlay);
  if (del) del.onclick = async () => {
    if (!confirm('Delete your meaning for “' + mine.term + '”?')) return;
    const prefs = glossaryPrefs();
    prefs.entries = prefs.entries.filter((e) => e !== mine);
    await saveGlossaryPrefs();
    close();
    showAppStatus('Deleted your meaning for “' + mine.term + '”.', 'ok');
    if (typeof onDone === 'function') onDone(null);
  };
  setTimeout(() => { try { $(mine || !term0 ? '#lk-term' : '#lk-meaning', overlay).focus(); } catch (_) {} }, 60);
}

let wordListState = { query: '', kind: '', shown: 60, scrollTop: 0 };

/** Menu → KJV word list: browse, search, find in the Bible, add your own. */
function openWordList(opts) {
  opts = opts || {};
  recordPlace('KJV word list', 'word-list', {});
  if (opts.query != null) wordListState = { query: opts.query, kind: '', shown: 60, scrollTop: 0 };
  const kinds = gloss.kindList();
  const overlay = showOverlay(`
    <div class="panel gn-work-panel word-list-panel">
      <div class="gn-head">
        <h2 class="search-title" style="margin:0">KJV word list</h2>
        <button type="button" class="close search-close" aria-label="Close">×</button>
      </div>
      <div class="gn-bar">
        <input id="wl-q" class="search-box" type="search" placeholder="Find a word or a meaning" autocomplete="off" style="flex:1;min-width:160px">
        <select id="wl-kind" aria-label="Kind of word"><option value="">All kinds</option>${kinds.map((k) => `<option value="${k.id}">${escapeHtml(k.label)}</option>`).join('')}<option value="__hidden__">Not suggested</option></select>
        <button type="button" id="wl-add">Add a word</button>
      </div>
      <details class="wl-intro"><summary>How this list works</summary>
        Tap a verse number and the words in this list are offered in Brown (Words requiring look up) with their meaning. Tap any word in the text to see its meaning, mark it Brown, or add your own meaning. “Don’t suggest” stops a word being offered; it is still explained when tapped. Your words are saved in Export study data.
      </details>
      <div class="gn-status" id="wl-status" role="status"></div>
      <div id="wl-list"></div>
    </div>`, { center: true });
  overlay.classList.add('gn-work');
  const qEl = $('#wl-q', overlay);
  const kindEl = $('#wl-kind', overlay);
  const listEl = $('#wl-list', overlay);
  const statusEl = $('#wl-status', overlay);
  const panel = overlay.querySelector('.panel');
  qEl.value = wordListState.query || '';
  kindEl.value = wordListState.kind || '';
  $('.close', overlay).onclick = () => { wordListState.scrollTop = panel ? panel.scrollTop : 0; closeOverlay(overlay); };

  function rowHtml(e) {
    const q = qEl.value.trim();
    const m = q ? hl.createMatcher(q, { wholeWord: false, minLength: 1 }) : null;
    const show = (t) => (m ? hl.markString(t, m, { any: true }) : escapeHtml(t));
    const hidden = gloss.isHidden(e);
    const forms = gloss.plainForms(e).slice(1, 9);
    return `<div class="wl-row${hidden ? ' wl-is-hidden' : ''}" data-id="${attrEsc(e.id)}">
      <div class="wl-head">
        <strong class="wl-term">${show(e.term)}</strong>
        <span class="wl-kind wl-kind-${e.kind}">${escapeHtml(gloss.kindLabel(e.kind))}</span>
        ${hidden ? '<span class="wl-kind">Not suggested</span>' : ''}
        ${e.quiet && e.builtIn ? '<span class="wl-kind" title="Explained when tapped; not painted by the verse-number tap">Tap only</span>' : ''}
      </div>
      ${forms.length ? `<div class="wl-forms">${show(forms.join(', '))}</div>` : ''}
      <div class="wl-meaning">${e.sometimes ? '<span class="lookup-often">Often:</span> ' : ''}${show(e.meaning)}</div>
      ${e.note ? `<div class="wl-note">${show(e.note)}</div>` : ''}
      <div class="wl-actions">
        <button type="button" data-wl="find">Find in Bible</button>
        <button type="button" data-wl="edit">${e.kind === 'mine' ? 'Edit' : 'My meaning'}</button>
        ${e.kind === 'mine' ? '' : `<button type="button" data-wl="hide">${hidden ? 'Suggest again' : 'Don’t suggest'}</button>`}
      </div>
    </div>`;
  }

  function render() {
    wordListState.query = qEl.value;
    wordListState.kind = kindEl.value;
    let list = gloss.searchEntries(qEl.value);
    const k = kindEl.value;
    if (k === '__hidden__') list = list.filter((e) => gloss.isHidden(e));
    else if (k) list = list.filter((e) => e.kind === k);
    const mineCount = glossaryPrefs().entries.length;
    statusEl.textContent = list.length + ' of ' + gloss.allEntries().length + ' words' + (mineCount ? ' · ' + mineCount + ' of them yours' : '');
    if (!list.length) {
      listEl.innerHTML = `<p class="wl-empty">Not in the list. <button type="button" id="wl-add-this">Add “${escapeHtml(qEl.value.trim())}” with my meaning</button></p>`;
      const b = $('#wl-add-this', overlay);
      if (b) b.onclick = () => openLookupEditor({ term: qEl.value.trim() }, () => render());
      return;
    }
    const slice = list.slice(0, wordListState.shown);
    listEl.innerHTML = slice.map(rowHtml).join('') +
      (list.length > slice.length ? `<button type="button" id="wl-more" class="wl-more">Show more (${list.length - slice.length} left)</button>` : '');
    const more = $('#wl-more', overlay);
    if (more) more.onclick = () => { wordListState.shown += 120; render(); };
    const byId = new Map(list.map((e) => [e.id, e]));
    $$('.wl-row', listEl).forEach((row) => {
      const e = byId.get(row.dataset.id);
      if (!e) return;
      row.querySelectorAll('[data-wl]').forEach((btn) => {
        btn.onclick = async () => {
          const act = btn.dataset.wl;
          if (act === 'find') {
            wordListState.scrollTop = panel ? panel.scrollTop : 0;
            closeOverlay(overlay);
            await openSearchFor(gloss.searchQueryFor(e));
          } else if (act === 'edit') {
            openLookupEditor({ term: e.term, meaning: e.kind === 'mine' ? e.meaning : '' }, () => render());
          } else if (act === 'hide') {
            const prefs = glossaryPrefs();
            const set = new Set(prefs.hidden.map((x) => String(x).toLowerCase()));
            if (set.has(e.id)) set.delete(e.id); else set.add(e.id);
            prefs.hidden = Array.from(set);
            await saveGlossaryPrefs();
            showAppStatus(set.has(e.id) ? '“' + e.term + '” will not be suggested (still explained when tapped).' : '“' + e.term + '” will be suggested again.', 'ok');
            render();
          }
        };
      });
    });
  }

  let t = null;
  qEl.oninput = () => { clearTimeout(t); t = setTimeout(() => { wordListState.shown = 60; render(); }, 150); };
  kindEl.onchange = () => { wordListState.shown = 60; render(); };
  $('#wl-add', overlay).onclick = () => openLookupEditor({ term: qEl.value.trim() }, () => render());
  render();
  if (panel && wordListState.scrollTop && opts.query == null) panel.scrollTop = wordListState.scrollTop;
  setTimeout(() => { try { qEl.focus(); } catch (_) {} }, 80);
}

// ---------- Study subjects (subject-lists.js): six colours ----------
// Figures of speech & parables, Tribulation, Prophecy, Rapture, Antichrist, Satan.

function subjectPrefs() {
  if (!settings.subjects || typeof settings.subjects !== 'object') settings.subjects = { entries: [], hidden: [] };
  if (!Array.isArray(settings.subjects.entries)) settings.subjects.entries = [];
  if (!Array.isArray(settings.subjects.hidden)) settings.subjects.hidden = [];
  return settings.subjects;
}

async function saveSubjectPrefs() {
  subj.setUserSubjects(subjectPrefs());
  await storage.saveSettings(settings);
}

function subjectSwatch(color) {
  const meta = analyze.getColorMeta(color);
  return `<span class="subj-swatch" style="background:${meta ? meta.hex : '#888'}" aria-hidden="true"></span>`;
}

function subjectColorLabel(color) {
  const meta = analyze.getColorMeta(color);
  return (meta ? meta.label + ' · ' : '') + subj.subjectName(color);
}

/** Passage buttons: "Matthew 1:22–23" opens that verse. */
function subjectRefButtons(ranges, cls) {
  return (ranges || []).map((r) => `<button type="button" class="${cls || 'subj-ref'}" data-key="${attrEsc(subj.rangeStartKey(r))}">${escapeHtml(subj.formatRange(r))}</button>`).join('');
}

/** The passages this verse is in, and prophecies it fulfils. */
function subjectPassagesHtml(ref) {
  const inside = subj.passagesAt(ref);
  const fulfils = subj.fulfilmentsAt(ref);
  if (!inside.length && !fulfils.length) return '';
  const rows = inside.map((p) => `
      <div class="subj-pass-row" style="--subj:${(analyze.getColorMeta(p.color) || {}).hex || '#888'}">
        <div class="subj-pass-title">${subjectSwatch(p.color)}<strong>${escapeHtml(p.title)}</strong>
          <span class="subj-pass-refs">${escapeHtml(subj.formatRanges(p.ranges))}</span></div>
        ${p.note ? `<div class="subj-pass-note">${escapeHtml(p.note)}</div>` : ''}
        ${p.fulfilled && p.fulfilled.length ? `<div class="subj-pass-links"><span>Fulfilled in:</span> ${subjectRefButtons(p.fulfilled)}</div>` : ''}
        ${p.future ? '<div class="subj-pass-note"><em>Still to be fulfilled.</em></div>' : ''}
      </div>`);
  for (const p of fulfils) {
    rows.push(`
      <div class="subj-pass-row" style="--subj:${(analyze.getColorMeta(p.color) || {}).hex || '#888'}">
        <div class="subj-pass-title">${subjectSwatch(p.color)}<strong>Fulfils: ${escapeHtml(p.title)}</strong></div>
        <div class="subj-pass-links"><span>Prophecy:</span> ${subjectRefButtons(p.ranges)}</div>
      </div>`);
  }
  return `<div class="subj-passages"><p class="ctl-head">In this passage</p>${rows.join('')}</div>`;
}

function subjectTrayHtml(items, ref) {
  const words = items.length ? `
      <div class="subj-words">
        <p class="ctl-head">Study subjects in this verse</p>
        ${items.map((it) => `<div class="ctl-row${it.keep ? '' : ' ctl-dropped'}">
          ${subjectSwatch(it.subject.color)}
          <button type="button" class="ctl-word subj-word" data-subject="${attrEsc(it.subject.color)}" data-q="${attrEsc(it.subject.term)}" style="border-color:${(analyze.getColorMeta(it.subject.color) || {}).hex || '#888'}">${escapeHtml(it.subject.term)}</button>
          <span class="ctl-meaning">${escapeHtml(it.subject.meaning)}</span>
        </div>`).join('')}
      </div>` : '';
  const pass = subjectPassagesHtml(ref);
  return words || pass ? `<div class="color-tray-subjects">${words}${pass}</div>` : '';
}

function bindSubjectTrayButtons(root) {
  root.querySelectorAll('.subj-word').forEach((btn) => {
    btn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); openSubjectList({ query: btn.dataset.q || '', color: btn.dataset.subject || '' }); };
  });
  root.querySelectorAll('.subj-ref').forEach((btn) => {
    btn.onclick = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const key = btn.dataset.key;
      if (verseSuggestPreview || colorSession) { verseSuggestPreview = null; closeColorSession(); }
      await jumpToRef(key);
    };
  });
}

/** The study-subject box at the top of a tapped word. */
function subjectBlockHtml(hit, canMark) {
  if (!hit) return '';
  const e = hit.entry;
  const hex = (analyze.getColorMeta(e.color) || {}).hex || '#888';
  const meaning = hit.outside ? (e.elseMeaning || 'Usually not ' + subj.subjectName(e.color) + ' here.') : e.meaning;
  const where = e.where ? subj.formatRanges(e.where) : '';
  return `<div class="kjv-english-note subj-note" style="border-left-color:${hex}">
    <div class="kjv-english-label">${subjectSwatch(e.color)}${escapeHtml(subjectColorLabel(e.color))}${e.builtIn ? '' : ' · yours'}</div>
    <div class="kjv-english-word">“${escapeHtml(hit.text)}”</div>
    <div class="kjv-english-sense">${hit.outside ? '<span class="lookup-often">In this verse:</span> ' : ''}${escapeHtml(meaning)}</div>
    ${hit.outside ? `<div class="lookup-extra">As ${escapeHtml(subj.subjectName(e.color))}: ${escapeHtml(e.meaning)}</div>` : ''}
    ${where ? `<div class="lookup-extra">Painted ${escapeHtml(subj.subjectName(e.color))} only in: ${escapeHtml(where)}</div>` : ''}
    ${e.quiet ? `<div class="lookup-extra">Explained when tapped; not painted by the verse-number tap.</div>` : ''}
    ${e.note ? `<div class="lookup-extra">${escapeHtml(e.note)}</div>` : ''}
    <div class="lookup-actions">
      <button type="button" class="subj-find" data-q="${attrEsc(subj.searchQueryFor(e, /^re\[/.test(e.forms[0] || '') ? '' : hit.text))}">Find every use</button>
      ${canMark ? `<button type="button" class="subj-mark" data-color="${attrEsc(e.color)}" style="background:${hex};color:${analyze.contrastTextColor(hex)};border-color:${hex}">Mark ${escapeHtml((analyze.getColorMeta(e.color) || {}).label || '')}</button>` : ''}
      <button type="button" class="subj-list" data-q="${attrEsc(e.term || hit.text)}" data-color="${attrEsc(e.color)}">Subject list</button>
    </div>
  </div>`;
}

function bindSubjectButtons(overlay, ctx) {
  ctx = ctx || {};
  $$('.subj-find', overlay).forEach((btn) => {
    btn.onclick = async () => { closeOverlay(overlay); await openSearchFor(btn.dataset.q); };
  });
  $$('.subj-list', overlay).forEach((btn) => {
    btn.onclick = () => { closeOverlay(overlay); openSubjectList({ query: btn.dataset.q || '', color: btn.dataset.color || '' }); };
  });
  $$('.subj-mark', overlay).forEach((btn) => {
    btn.onclick = async () => {
      const h = ctx.hit;
      if (!ctx.verseKey || !h) return;
      const parsed = bible.parseKey(ctx.verseKey);
      const text = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || '';
      if (!(h.end > h.start) || h.end > text.length) return;
      const existing = normalizeRanges(await storage.getHighlights(ctx.verseKey), text.length);
      const next = existing.filter((r) => r.end <= h.start || r.start >= h.end);
      next.push({ color: btn.dataset.color, start: h.start, end: h.end });
      await storage.setHighlights(ctx.verseKey, next);
      closeOverlay(overlay);
      const main = document.getElementById('main');
      await renderChapter(currentBookId, currentChapter, { preserveScroll: main ? main.scrollTop : 0 });
      showAppStatus('Marked ' + subjectColorLabel(btn.dataset.color) + '.', 'ok');
    };
  });
}

/** Add or change your own subject word or passage. */
function openSubjectEditor(seed, onDone) {
  seed = seed || {};
  const prefs = subjectPrefs();
  const mine = seed.row || null;
  const color0 = (mine && mine.color) || seed.color || 'grey';
  const overlay = showOverlay(`
    <div class="panel lookup-editor">
      <div class="gn-head">
        <h2 class="search-title" style="margin:0">${mine ? 'Edit my entry' : 'Add to a study subject'}</h2>
        <button type="button" class="close search-close" aria-label="Close">×</button>
      </div>
      <label class="lookup-field">Subject
        <select id="se-color">${subj.SUBJECT_COLORS.map((c) => `<option value="${c}"${c === color0 ? ' selected' : ''}>${escapeHtml(subjectColorLabel(c))}</option>`).join('')}</select>
      </label>
      <label class="lookup-field">Word or phrase (leave empty to add a whole passage)
        <input id="se-term" type="text" autocomplete="off" value="${attrEsc(mine ? (mine.term || '') : (seed.term || ''))}" placeholder="for example: the god of this world">
      </label>
      <label class="lookup-field">Other spellings (optional, separated by commas)
        <input id="se-forms" type="text" autocomplete="off" value="${attrEsc(mine ? (mine.forms || '') : '')}">
      </label>
      <label class="lookup-field">Passage (optional with a word: paint it only here)
        <input id="se-passage" type="text" autocomplete="off" value="${attrEsc(mine ? (mine.passage || '') : (seed.passage || ''))}" placeholder="for example: Rev 13; Dan 7:7-27; 2 Thess 2:3-12">
      </label>
      <label class="lookup-field">Meaning (for a passage: its title)
        <textarea id="se-meaning" rows="2">${escapeHtml(mine ? (mine.meaning || '') : '')}</textarea>
      </label>
      <label class="lookup-field">Note (optional)
        <textarea id="se-note" rows="2">${escapeHtml(mine ? (mine.note || '') : '')}</textarea>
      </label>
      <p class="lookup-extra">A word is painted in its colour by the verse-number tap (only inside the passage, if you give one). A passage with no word shows in the colour tray for every verse in it. Saved in Export study data.</p>
      <div class="lookup-actions">
        <button type="button" id="se-save" class="lookup-primary">Save</button>
        ${mine ? '<button type="button" id="se-delete" class="lookup-danger">Delete</button>' : ''}
        <button type="button" id="se-cancel">Cancel</button>
      </div>
      <p id="se-msg" class="lookup-msg" role="status"></p>
    </div>`, { center: true });
  const close = () => closeOverlay(overlay);
  $('.close', overlay).onclick = close;
  $('#se-cancel', overlay).onclick = close;
  $('#se-save', overlay).onclick = async () => {
    const msg = $('#se-msg', overlay);
    const row = {
      color: $('#se-color', overlay).value,
      term: ($('#se-term', overlay).value || '').trim(),
      forms: ($('#se-forms', overlay).value || '').trim(),
      passage: ($('#se-passage', overlay).value || '').trim(),
      meaning: ($('#se-meaning', overlay).value || '').trim(),
      note: ($('#se-note', overlay).value || '').trim(),
      updated: new Date().toISOString()
    };
    if (!row.term && !row.passage) { msg.textContent = 'Type a word or phrase, or a passage.'; return; }
    if (row.passage && !subj.parseRefs(row.passage).length) { msg.textContent = 'The passage was not understood. Try: Rev 13:1-10; Dan 7'; return; }
    if (!row.term && !row.meaning) { msg.textContent = 'Give the passage a title.'; return; }
    const id = subj.userRowId(row);
    prefs.entries = prefs.entries.filter((e) => e !== mine && subj.userRowId(e) !== id);
    prefs.entries.push(row);
    await saveSubjectPrefs();
    close();
    showAppStatus('Saved in ' + subj.subjectName(row.color) + '.', 'ok');
    if (typeof onDone === 'function') onDone(row);
  };
  const del = $('#se-delete', overlay);
  if (del) del.onclick = async () => {
    if (!confirm('Delete this entry?')) return;
    prefs.entries = prefs.entries.filter((e) => e !== mine);
    await saveSubjectPrefs();
    close();
    showAppStatus('Deleted.', 'ok');
    if (typeof onDone === 'function') onDone(null);
  };
}

let subjectListState = { query: '', color: '', type: '', shown: 60, scrollTop: 0 };

/** Menu → Study subjects: browse the words and key passages for six colours. */
function openSubjectList(opts) {
  opts = opts || {};
  recordPlace('Study subjects', 'subjects', {});
  if (opts.query != null || opts.color != null) {
    subjectListState = { query: opts.query || '', color: opts.color || '', type: '', shown: 60, scrollTop: 0 };
  }
  const overlay = showOverlay(`
    <div class="panel gn-work-panel word-list-panel subj-list-panel">
      <div class="gn-head">
        <h2 class="search-title" style="margin:0">Study subjects</h2>
        <button type="button" class="close search-close" aria-label="Close">×</button>
      </div>
      <div class="gn-bar">
        <input id="sl-q" class="search-box" type="search" placeholder="Find a word, passage or meaning" autocomplete="off" style="flex:1;min-width:160px">
        <select id="sl-color" aria-label="Subject"><option value="">All six subjects</option>${subj.SUBJECT_COLORS.map((c) => `<option value="${c}">${escapeHtml(subjectColorLabel(c))}</option>`).join('')}</select>
        <select id="sl-type" aria-label="Show">
          <option value="">Words and passages</option>
          <option value="term">Words and phrases</option>
          <option value="passage">Key passages</option>
          <option value="parable">Parables</option>
          <option value="fulfilled">Prophecies and fulfilment</option>
          <option value="mine">Mine</option>
          <option value="hidden">Not suggested</option>
        </select>
        <button type="button" id="sl-add">Add</button>
      </div>
      <details class="wl-intro"><summary>How this list works</summary>
        Tap a verse number and words from these lists are offered in their colour, with their meaning in the colour tray. Some words are painted only in the passages where they mean the subject: “beast” is the Antichrist in Daniel 7 and Revelation 11–20, but an animal elsewhere; “serpent” is Satan in Genesis 3 and Revelation 12. Tap any such word to see both meanings.
        The tray also shows the key passage a verse sits in (a parable, the Olivet Discourse, the Rapture in 1 Thessalonians 4) and, for a prophecy, where it is fulfilled.
        End-times notes follow the pre-tribulation reading: the Church is caught up before the seven-year Tribulation, and Christ returns to the earth with his saints at its end.
        “Don’t suggest” stops an entry being offered; it is still explained when tapped. Your own entries are saved in Export study data.
      </details>
      <div class="gn-status" id="sl-status" role="status"></div>
      <div id="sl-list"></div>
    </div>`, { center: true });
  overlay.classList.add('gn-work');
  const qEl = $('#sl-q', overlay);
  const colorEl = $('#sl-color', overlay);
  const typeEl = $('#sl-type', overlay);
  const listEl = $('#sl-list', overlay);
  const statusEl = $('#sl-status', overlay);
  const panel = overlay.querySelector('.panel');
  qEl.value = subjectListState.query || '';
  colorEl.value = subjectListState.color || '';
  typeEl.value = subjectListState.type || '';
  $('.close', overlay).onclick = () => { subjectListState.scrollTop = panel ? panel.scrollTop : 0; closeOverlay(overlay); };

  function rowHtml(e) {
    const q = qEl.value.trim();
    const m = q ? hl.createMatcher(q, { wholeWord: false, minLength: 1 }) : null;
    const show = (t) => (m ? hl.markString(t, m, { any: true }) : escapeHtml(t));
    const hidden = subj.isHidden(e);
    const hex = (analyze.getColorMeta(e.color) || {}).hex || '#888';
    const pill = `<span class="wl-kind subj-pill">${subjectSwatch(e.color)}${escapeHtml(subj.subjectName(e.color))}</span>`;
    const flags = (hidden ? '<span class="wl-kind">Not suggested</span>' : '') + (e.builtIn ? '' : '<span class="wl-kind wl-kind-mine">Mine</span>');
    if (e.type === 'term') {
      const forms = subj.plainForms(e).slice(1, 9);
      return `<div class="wl-row${hidden ? ' wl-is-hidden' : ''}" data-id="${attrEsc(e.id)}" style="border-left-color:${hex}">
        <div class="wl-head"><strong class="wl-term">${show(e.term)}</strong>${pill}${flags}
          ${e.quiet ? '<span class="wl-kind" title="Explained when tapped; not painted by the verse-number tap">Tap only</span>' : ''}</div>
        ${forms.length ? `<div class="wl-forms">${show(forms.join(', '))}</div>` : ''}
        <div class="wl-meaning">${show(e.meaning)}</div>
        ${e.where ? `<div class="wl-note">Painted only in: ${show(subj.formatRanges(e.where))}</div>` : ''}
        ${e.elseMeaning ? `<div class="wl-note">Elsewhere: ${show(e.elseMeaning)}</div>` : ''}
        ${e.note ? `<div class="wl-note">${show(e.note)}</div>` : ''}
        <div class="wl-actions">
          <button type="button" data-sl="find">Find in Bible</button>
          ${e.where ? subjectRefButtons(e.where.slice(0, 4), 'subj-ref') : ''}
          ${e.builtIn ? `<button type="button" data-sl="hide">${hidden ? 'Suggest again' : 'Don’t suggest'}</button>` : '<button type="button" data-sl="edit">Edit</button>'}
        </div>
      </div>`;
    }
    return `<div class="wl-row${hidden ? ' wl-is-hidden' : ''}" data-id="${attrEsc(e.id)}" style="border-left-color:${hex}">
      <div class="wl-head"><strong class="wl-term">${show(e.title)}</strong>${pill}${flags}
        <span class="wl-kind">${escapeHtml({ parable: 'Parable', figure: 'Figure', prophecy: 'Prophecy', key: 'Key passage', mine: 'Passage' }[e.kind] || 'Passage')}</span></div>
      ${e.note ? `<div class="wl-meaning">${show(e.note)}</div>` : ''}
      <div class="wl-actions">${subjectRefButtons(e.ranges, 'subj-ref')}</div>
      ${e.fulfilled && e.fulfilled.length ? `<div class="wl-actions subj-fulfil"><span>Fulfilled in:</span>${subjectRefButtons(e.fulfilled, 'subj-ref')}</div>` : ''}
      ${e.future ? '<div class="wl-note"><em>Still to be fulfilled.</em></div>' : ''}
      <div class="wl-actions">
        ${e.builtIn ? `<button type="button" data-sl="hide">${hidden ? 'Show in tray again' : 'Don’t show in tray'}</button>` : '<button type="button" data-sl="edit">Edit</button>'}
      </div>
    </div>`;
  }

  function render() {
    subjectListState.query = qEl.value;
    subjectListState.color = colorEl.value;
    subjectListState.type = typeEl.value;
    let list = subj.searchSubjects(qEl.value, colorEl.value);
    const t = typeEl.value;
    if (t === 'term' || t === 'passage') list = list.filter((e) => e.type === t);
    else if (t === 'parable') list = list.filter((e) => e.type === 'passage' && e.kind === 'parable');
    else if (t === 'fulfilled') list = list.filter((e) => e.type === 'passage' && e.color === 'lblue' && ((e.fulfilled && e.fulfilled.length) || e.future));
    else if (t === 'mine') list = list.filter((e) => !e.builtIn);
    else if (t === 'hidden') list = list.filter((e) => subj.isHidden(e));
    const words = list.filter((e) => e.type === 'term').length;
    statusEl.textContent = words + ' words · ' + (list.length - words) + ' passages' + (colorEl.value ? ' · ' + subj.subjectName(colorEl.value) : '');
    if (!list.length) {
      listEl.innerHTML = `<p class="wl-empty">Nothing found. <button type="button" id="sl-add-this">Add “${escapeHtml(qEl.value.trim())}”</button></p>`;
      const b = $('#sl-add-this', overlay);
      if (b) b.onclick = () => openSubjectEditor({ term: qEl.value.trim(), color: colorEl.value || 'grey' }, () => render());
      return;
    }
    const slice = list.slice(0, subjectListState.shown);
    listEl.innerHTML = slice.map(rowHtml).join('') +
      (list.length > slice.length ? `<button type="button" id="sl-more" class="wl-more">Show more (${list.length - slice.length} left)</button>` : '');
    const more = $('#sl-more', overlay);
    if (more) more.onclick = () => { subjectListState.shown += 120; render(); };
    const byId = new Map(list.map((e) => [e.id, e]));
    $$('.wl-row', listEl).forEach((row) => {
      const e = byId.get(row.dataset.id);
      if (!e) return;
      row.querySelectorAll('.subj-ref').forEach((btn) => {
        btn.onclick = async () => {
          subjectListState.scrollTop = panel ? panel.scrollTop : 0;
          closeOverlay(overlay);
          await jumpToRef(btn.dataset.key);
        };
      });
      row.querySelectorAll('[data-sl]').forEach((btn) => {
        btn.onclick = async () => {
          const act = btn.dataset.sl;
          if (act === 'find') {
            subjectListState.scrollTop = panel ? panel.scrollTop : 0;
            closeOverlay(overlay);
            await openSearchFor(subj.searchQueryFor(e));
          } else if (act === 'edit') {
            openSubjectEditor({ row: e.row }, () => render());
          } else if (act === 'hide') {
            const prefs = subjectPrefs();
            const set = new Set(prefs.hidden.map(String));
            if (set.has(e.id)) set.delete(e.id); else set.add(e.id);
            prefs.hidden = Array.from(set);
            await saveSubjectPrefs();
            const name = subj.entryTitle(e);
            showAppStatus(set.has(e.id) ? '“' + name + '” will not be suggested (still explained when tapped).' : '“' + name + '” will be suggested again.', 'ok');
            render();
          }
        };
      });
    });
  }

  let timer = null;
  qEl.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { subjectListState.shown = 60; render(); }, 150); };
  colorEl.onchange = () => { subjectListState.shown = 60; render(); };
  typeEl.onchange = () => { subjectListState.shown = 60; render(); };
  $('#sl-add', overlay).onclick = () => openSubjectEditor({ term: qEl.value.trim(), color: colorEl.value || 'grey' }, () => render());
  render();
  if (panel && subjectListState.scrollTop && opts.query == null) panel.scrollTop = subjectListState.scrollTop;
  setTimeout(() => { try { qEl.focus(); } catch (_) {} }, 80);
}

async function openWordStudy(word, verseKey, startOffset) {
  const clean = (word || '').trim();
  if (!clean) return;

  let verseText = '';
  if (verseKey) {
    const parsed = bible.parseKey(verseKey);
    verseText = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || '';
  }
  // Words requiring look up: the phrase the tap sits in, else the word itself
  const look = gloss.lookupAt(verseText, startOffset, clean);
  const hasStartOffset = Number.isFinite(startOffset) && startOffset >= 0 && !!verseKey;
  const markStart = look && hasStartOffset && verseText.slice(look.start, look.end) === look.text ? look.start : (hasStartOffset ? startOffset : -1);
  const markEnd = look && markStart === look.start ? look.end : (hasStartOffset ? startOffset + clean.length : -1);

  const bookMeta = currentBookId ? books.find(b => b.id === currentBookId) : null;
  const bookName = bookMeta ? bookMeta.name : (currentBookId || 'this book');

  let title = clean;
  if (look && /\s/.test(look.text)) title = look.text;
  const englishBlock = lookupBlockHtml(look, clean, markEnd > markStart && markStart >= 0);
  // Study subjects: the subject phrase the tap sits in (Satan, Antichrist, figures…)
  const tapRef = verseKey ? bible.parseKey(verseKey) : null;
  const subjHit = subj.subjectAt(verseText, tapRef, startOffset, clean);
  const subjOnText = !!(subjHit && hasStartOffset && verseText.slice(subjHit.start, subjHit.end) === subjHit.text);
  const subjectBlock = subjectBlockHtml(subjHit, subjOnText);

  const packs = await loadStrongsPacks();
  const wordIndex = wordIndexAt(verseText, startOffset);
  const spec = (packs.verses && verseKey) ? packs.verses[verseKey] : '';
  const ids = packs.ok ? tagsAt(spec, wordIndex) : [];
  let dictQuery = ids[0] || '';

  function sameNumberHtml(id) {
    const hits = packs.byNum.get(id) || [];
    const bookHits = [];
    const otherHits = [];
    for (const hit of hits) {
      if (hit.key === verseKey && hit.index === wordIndex) continue;
      const parsed = bible.parseKey(hit.key);
      const book = books.find(b => b.id === parsed.bookId);
      if (!book) continue;
      const text = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || '';
      const surface = wordAtIndex(text, hit.index) || id;
      const row = {
        key: hit.key,
        bookName: book.name,
        chapter: parsed.chapter,
        verse: parsed.verse,
        snippet: surface
      };
      if (parsed.bookId === currentBookId) bookHits.push(row);
      else otherHits.push(row);
    }
    bookHits.sort((a, b) => noteCanonRank(a.key) - noteCanonRank(b.key));
    otherHits.sort((a, b) => noteCanonRank(a.key) - noteCanonRank(b.key));
    const show = (list) => list.length
      ? occButtons(list.slice(0, 12))
      : `<p style="font-size:0.9em;color:var(--text-dim)">No other loaded hits.</p>`;
    return `
      <div class="word-occ-block">
        <p class="word-occ-head">${escapeHtml(id)} in ${escapeHtml(bookName)}
          <span class="word-occ-count">${bookHits.length}</span></p>
        ${show(bookHits)}
        ${bookHits.length > 12 ? `<p class="word-occ-more">Showing 12 of ${bookHits.length}</p>` : ''}
      </div>
      <div class="word-occ-block">
        <p class="word-occ-head">${escapeHtml(id)} in the loaded KJV
          <span class="word-occ-count">${otherHits.length}</span></p>
        ${show(otherHits)}
        ${otherHits.length > 12 ? `<p class="word-occ-more">Showing 12 of ${otherHits.length}</p>` : ''}
      </div>`;
  }

  function entryHtml(id) {
    const e = packs.gloss[id] || {};
    const lemma = e.lemma ? escapeHtml(e.lemma) : '';
    const xlit = e.xlit ? escapeHtml(e.xlit) : '';
    const pron = e.pron ? escapeHtml(e.pron) : '';
    const outline = e.outline ? escapeHtml(e.outline) : '';
    const gloss = e.gloss ? escapeHtml(e.gloss) : '';
    return `
      <div class="strongs-second">
        <p style="font-weight:600;margin:0 0 0.35rem">This word in this verse</p>
        <div style="font-weight:700;font-size:1.15em;color:var(--accent);margin-bottom:0.25rem">${escapeHtml(id)}
          ${lemma ? `<span style="color:var(--text);font-weight:500"> ${lemma}</span>` : ''}
        </div>
        ${xlit || pron ? `<div style="font-size:0.95em;color:var(--text-dim);margin-bottom:0.35rem">${xlit}${pron && xlit ? ' · ' : ''}${pron}${e.pos ? ' · ' + escapeHtml(e.pos) : ''}</div>` : ''}
        ${outline ? `<div style="line-height:1.5;margin:0 0 0.45rem;white-space:pre-wrap">${outline}</div>` : ''}
        ${gloss ? `<div style="font-size:0.9em;color:var(--text-dim);line-height:1.45">Strong's one-line gloss: ${gloss}</div>` : ''}
        <p style="font-size:0.85em;color:var(--text-dim);margin:0.45rem 0 0.2rem">Other verses below are this number, not the English spelling.</p>
      </div>
      ${sameNumberHtml(id)}`;
  }

  let strongsBlock = '';
  let listsBlock = '';
  if (!packs.ok) {
    strongsBlock = `
      <div class="strongs-second">
        <p style="font-weight:600;margin:0 0 0.35rem">Strong’s</p>
        <p style="line-height:1.55;margin:0">The verse-tag pack did not load. This spelling was not used to guess a number.</p>
      </div>`;
  } else if (!ids.length) {
    strongsBlock = `
      <div class="strongs-second">
        <p style="font-weight:600;margin:0 0 0.35rem">Strong’s</p>
        <p style="line-height:1.55;margin:0">No Strong's number is tagged under this word in this verse. It is not guessed from the spelling “${escapeHtml(clean)}”.</p>
      </div>`;
  } else {
    strongsBlock = ids.map(entryHtml).join('');
    listsBlock = '';
  }

  const hasStart = Number.isFinite(startOffset) && startOffset >= 0 && verseKey;
  let isMarked = false;
  if (hasStart) {
    const existing = await storage.getWordMarks(verseKey);
    isMarked = existing.includes(startOffset);
  }
  const markHtml = hasStart
    ? (isMarked
      ? `<button type="button" id="strong-mark-btn" class="strong-mark-btn is-marked">Remove mark</button>`
      : `<button type="button" id="strong-mark-btn" class="strong-mark-btn">Mark this word</button>`)
    : '';

  // Fuller lexicon (BDB for Hebrew, Thayer's for Greek)
  let fullerBlock = '';
  if (ids && ids.length) {
    const fuller = await fullerLexiconFor(ids[0]);
    if (fuller) {
      const label = String(ids[0]).startsWith('H') ? "Brown-Driver-Briggs" : "Thayer's Greek Lexicon";
      fullerBlock = `<div class="strongs-second" style="margin-top:0.8rem">
        <p style="font-weight:600;margin:0 0 0.35rem">${escapeHtml(label)} · ${escapeHtml(ids[0])}</p>
        <div style="line-height:1.5;white-space:pre-wrap">${escapeHtml(fuller)}</div>
      </div>`;
    }
  }

  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">${escapeHtml(title)}</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      ${subjectBlock}
      ${englishBlock}
      ${listsBlock}
      ${strongsBlock}
      ${fullerBlock}
      ${markHtml}
    </div>
  `);
  $('.close', overlay).onclick = () => closeOverlay(overlay);
  bindLookupButtons(overlay, { verseKey, start: markStart, end: markEnd, reopen: () => openWordStudy(word, verseKey, startOffset) });
  bindSubjectButtons(overlay, { verseKey, hit: subjOnText ? subjHit : null, reopen: () => openWordStudy(word, verseKey, startOffset) });

  const importBtn = $('#strong-import-now', overlay);
  if (importBtn) importBtn.onclick = () => { closeOverlay(overlay); openImportLexicon(); };
  const dictBtn = $('#strong-open-dict', overlay);
  if (dictBtn) dictBtn.onclick = () => { closeOverlay(overlay); openDictionary(dictQuery || clean); };

  const markBtn = $('#strong-mark-btn', overlay);
  if (markBtn && hasStart) {
    markBtn.onclick = async () => {
      const current = await storage.getWordMarks(verseKey);
      let next;
      if (isMarked) next = current.filter(s => s !== startOffset);
      else next = current.includes(startOffset) ? current : [...current, startOffset];
      await storage.setWordMarks(verseKey, next);
      closeOverlay(overlay);
      const main = document.getElementById('main');
      const scrollTop = main ? main.scrollTop : 0;
      if (currentBookId && currentChapter) {
        await renderChapter(currentBookId, currentChapter, { preserveScroll: scrollTop });
      }
    };
  }
  bindOccClicks(overlay);
}

async function openVerseSuggestions(key) {
  const parsed = bible.parseKey(key);
  const text = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse);
  if (!text) return;
  const spans = analyze.suggestWordSpans(text, parsed);

  document.querySelectorAll('.suggest-empty-note').forEach(n => n.remove());

  // No reasoned spans: do not remount the chapter (that flash) and do not
  // open the Keep/Clear bar. Existing highlights stay put.
  if (!spans.length) {
    verseSuggestPreview = null;
    const verseEl = document.getElementById('v-' + key.replace(/\./g, '-'));
    if (verseEl) {
      const note = document.createElement('div');
      note.className = 'suggest-empty-note';
      note.textContent = analyze.explainNoSuggestion(bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || '');
      const passHtml = subjectPassagesHtml(parsed);
      if (passHtml) {
        const box = document.createElement('div');
        box.innerHTML = passHtml;
        note.appendChild(box);
        bindSubjectTrayButtons(note);
      }
      verseEl.appendChild(note);
      // The note sits under the verse; on a long verse (often verse 1) it can land
      // below the screen and the tap looks dead. Bring it into view and say so.
      try { note.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {}
      showAppStatus('Verse ' + parsed.verse + ': nothing to paint' + (passHtml ? ' (see the passage note under the verse).' : '. Note shown under the verse.'), 'ok');
    }
    return;
  }

  verseSuggestPreview = {
    key,
    items: spans.map(s => ({ ...s, keep: true }))
  };
  colorSession = { key, sense: null, mode: "suggest", selectedStart: null };
  const main = document.getElementById('main');
  const scrollTop = main ? main.scrollTop : 0;
  pauseChromeHide(600);
  await renderChapter(currentBookId, currentChapter, { preserveScroll: scrollTop });
  pauseChromeHide(600);
}

function mountSuggestBar(main) {
  const old = document.getElementById('suggest-bar');
  if (old) old.remove();
  // Step 2: suggestions use the color tray. Do not also mount the old bar.
  if (colorSession && colorSession.mode === "suggest") return;
  if (!verseSuggestPreview || !verseSuggestPreview.key) return;
  const parsed = bible.parseKey(verseSuggestPreview.key);
  if (parsed.bookId !== currentBookId || parsed.chapter !== currentChapter) return;

  const kept = verseSuggestPreview.items.filter(i => i.keep);
  const reasons = [...new Set(kept.map(i => i.reason))];
  const bar = document.createElement('div');
  bar.id = 'suggest-bar';
  bar.className = 'suggest-bar';
  bar.innerHTML = `
    <div class="suggest-bar-copy">
      <strong>Not saved.</strong>
      ${kept.length ? reasons.map(r => escapeHtml(r)).join(' · ') : 'All suggestions cleared from this preview.'}
    </div>
    <div class="suggest-bar-actions">
      <button type="button" id="sug-keep" ${kept.length ? '' : 'disabled'}>Keep</button>
      <button type="button" id="sug-clear">Clear</button>
    </div>
    <p class="suggest-bar-hint">Tap a faint word to drop it before Keep. Reason is why that span is painted — not a lesson.</p>
  `;
  main.appendChild(bar);

  // Tap a suggested word to drop/restore that span (does not open word study)
  main.querySelectorAll('.tap-suggest').forEach(el => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const start = +el.dataset.start;
      const item = verseSuggestPreview.items.find(it => start >= it.start && start < it.end);
      if (!item) return;
      item.keep = !item.keep;
      const scrollTop = main.scrollTop;
      renderChapter(currentBookId, currentChapter, { preserveScroll: scrollTop });
    }, true);
  });

  $('#sug-keep', bar).onclick = async () => {
    const key = verseSuggestPreview.key;
    const text = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse) || '';
    const existing = normalizeRanges(await storage.getHighlights(key), text.length);
    const next = existing.slice();
    for (const it of verseSuggestPreview.items) {
      if (!it.keep) continue;
      next.push({ color: it.colorId, start: it.start, end: it.end });
    }
    await storage.setHighlights(key, next);
    verseSuggestPreview = null;
    const scrollTop = main.scrollTop;
    await renderChapter(currentBookId, currentChapter, { preserveScroll: scrollTop });
  };
  $('#sug-clear', bar).onclick = async () => {
    verseSuggestPreview = null;
    const scrollTop = main.scrollTop;
    await renderChapter(currentBookId, currentChapter, { preserveScroll: scrollTop });
  };
}

// ---------- Then / Kind / Now (offline prompts only) ----------
function openThenKindNow(key) {
  const parsed = bible.parseKey(key);
  const text = bible.getVerseText(books, parsed.bookId, parsed.chapter, parsed.verse);
  if (!text) return;
  const bookMeta = books.find(b => b.id === parsed.bookId) || bible.CANONICAL_BOOKS.find(b => b.id === parsed.bookId);
  const ctx = getChapterContext(parsed.bookId, parsed.chapter);
  const pack = buildThenKindNow({
    text,
    bookId: parsed.bookId,
    bookName: bookMeta ? bookMeta.name : parsed.bookId,
    chapter: parsed.chapter,
    verse: parsed.verse,
    purpose: ctx.purpose,
    themes: ctx.themes
  });

  const qList = (arr) => '<ol class="tkn-q">' + arr.map(q => `<li>${escapeHtml(q)}</li>`).join('') + '</ol>';
  const kindLine = pack.kind
    ? `${escapeHtml(pack.kind.label)} — ${escapeHtml(pack.kind.why)}`
    : 'No kind named. The verse does not make one obvious.';

  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">Then · Kind · Now</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      <p style="font-weight:700;color:var(--accent);margin:0 0 0.35rem">${escapeHtml(pack.ref)}</p>
      <p style="line-height:1.5;margin:0 0 0.9rem">${escapeHtml(pack.text)}</p>
      <p class="tkn-disclaimer">Questions only. Not a sermon. Not an answer key. Nothing is saved.</p>
      <h3 class="tkn-h">Then</h3>
      ${qList(pack.thenQs)}
      <h3 class="tkn-h">Kind</h3>
      <p class="tkn-kind">${kindLine}</p>
      ${qList(pack.kindQs)}
      <h3 class="tkn-h">Now</h3>
      ${qList(pack.nowQs)}
    </div>
  `);
  $('.close', overlay).onclick = () => closeOverlay(overlay);
}

// ---------- Context panel (offline book/chapter overview) ----------
function openContext() {
  recordPlace('Context', 'context', {});
  if (!currentBookId || !currentChapter) {
    alert("Open a chapter first, then use Context.");
    return;
  }
  const bookMeta = bible.CANONICAL_BOOKS.find(b => b.id === currentBookId);
  const bookName = bookMeta ? bookMeta.name : currentBookId;
  const ctx = getChapterContext(currentBookId, currentChapter);

  const themesHtml = (ctx.themes && ctx.themes.length)
    ? `<ul class="context-themes">${ctx.themes.map(t => `<li>${escapeHtml(t)}</li>`).join("")}</ul>`
    : `<p class="context-dim">—</p>`;

  const outlineHtml = (ctx.outline && ctx.outline.length)
    ? `<ul class="context-outline">${ctx.outline.map(o => `<li>${escapeHtml(o)}</li>`).join("")}</ul>`
    : `<p class="context-dim">—</p>`;

  const overlay = showOverlay(`
    <div class="panel context-panel">
      <div class="context-header">
        <h2 class="context-title">Context – ${escapeHtml(bookName)} ${currentChapter}</h2>
        <button type="button" class="close context-close" aria-label="Close">×</button>
      </div>
      <div class="context-body">
        <section class="context-section">
          <h3>Book purpose</h3>
          <p>${escapeHtml(ctx.purpose || "")}</p>
        </section>
        <section class="context-section">
          <h3>Key themes</h3>
          ${themesHtml}
        </section>
        <section class="context-section">
          <h3>This chapter</h3>
          ${outlineHtml}
        </section>
        <section class="context-section">
          <h3>Where this chapter sits</h3>
          <p>${escapeHtml(ctx.place || "")}</p>
        </section>
        <p class="context-footer">Offline overview · not a commentary. Read the text itself.</p>
      </div>
    </div>
  `);
  const closeBtn = overlay.querySelector(".context-close") || overlay.querySelector(".close");
  if (closeBtn) closeBtn.onclick = () => closeOverlay(overlay);
}

// ---------- Research / Commentary (bible.helloao.org) ----------
const COMMENTARY_SOURCES = [
  { id: "adam-clarke", label: "Adam Clarke", short: "Clarke" },
  { id: "jamieson-fausset-brown", label: "Jamieson-Fausset-Brown", short: "JFB" },
  { id: "tyndale", label: "Tyndale Open Study Notes", short: "Tyndale" }
];

/*
  helloao Clarke catalog (GET /api/c/adam-clarke/books.json) lists NUM and does
  not list DEU. Every Clarke NUM chapter payload was fetched and checked:

    NUM 1–34  introduction is Deuteronomy N (Clarke heading “Deu N:…”, no verse notes)
    NUM 35–36 introduction and verse notes are Numbers

  So Clarke Deuteronomy notes live in the NUM slot. Clarke Numbers 1–34 are not
  on this feed. Tyndale lists both NUM and DEU and files each book under its
  own code. Research must not scan the whole note text for book names — that
  counted cross-references and hid Tyndale (and labeled it as Clarke).
*/
const CLARKE_INTRO_BOOK = {
  gen: "GEN", exo: "EXO", lev: "LEV", num: "NUM",
  deu: "DEU", deut: "DEU", jos: "JOS", jdg: "JDG", judg: "JDG"
};

function commentaryFetchBook(sourceId, apiBook) {
  if (sourceId === "adam-clarke" && apiBook === "DEU") return "NUM";
  return apiBook;
}

function clarkeHeadingBook(data) {
  const intro = String(((data || {}).chapter || {}).introduction || "");
  const m = intro.match(/\b(Gen|Exo|Lev|Num|Deu|Deut|Jos|Jdg|Judg)\b/i);
  if (!m) return null;
  return CLARKE_INTRO_BOOK[m[1].toLowerCase()] || null;
}

function clarkePayloadMatchesRequest(apiBook, fetchBook, data) {
  const heading = clarkeHeadingBook(data);
  if (!heading) return true;
  if (apiBook === "DEU" && fetchBook === "NUM" && heading === "DEU") return true;
  return heading === apiBook;
}




const THEME_STOP = new Set(("a an the and or of to in on at by for from with as is be was were are not but if then so this that these those it its he his him she her they them their ye you your we our us which who what when where why how also even unto into upon over under after before among between out up down all any no nor such than there here shall will may can one two").split(" "));

function themeContextLabel() {
  const bookMeta = bible.CANONICAL_BOOKS.find(b => b.id === currentBookId);
  const bookName = bookMeta ? bookMeta.name : (currentBookId || "—");
  const verse = getNearestVerseKey();
  let verseBit = "";
  if (verse) {
    try {
      const p = bible.parseKey(verse);
      if (p && p.verse) verseBit = ":" + p.verse;
    } catch (_) {}
  }
  return currentBookId ? `${bookName} ${currentChapter}${verseBit}` : "no chapter open";
}

function themeSeedWords(raw) {
  const words = String(raw || "").toLowerCase().match(/[a-z']{3,}/g) || [];
  const out = [];
  const seen = new Set();
  for (const w of words) {
    if (THEME_STOP.has(w) || seen.has(w)) continue;
    if (/theolog|signific|meaning|motif|weight|loaded|passage|verse|every|around|direction|question|rewrite|sloppy|sermon|application|incidental|geography|weather/.test(w)) continue;
    seen.add(w);
    out.push(w);
    if (out.length >= 4) break;
  }
  return out;
}

function improveThemeQuestion(raw, contextLabel) {
  const q = String(raw || "").replace(/\s+/g, " ").trim();
  if (!q) return { improved: "", prompt: "", note: "Type a short theme first. The question box stays yours." };
  const hasTheo = /theolog|significan|mean(ing)?|motif|weight|loaded/i.test(q);
  const hasList = /list|passage|verse/i.test(q);
  const parts = [`Context: ${contextLabel}.`];
  if (!hasTheo) {
    parts.push(`Theme: ${q}.`);
    parts.push("KJV passages where this carries theological weight, not mere geography, weather, or incidental mention.");
  } else {
    parts.push(q.endsWith(".") ? q : q + ".");
  }
  if (!hasList) parts.push("List verses first. One short reason each. No sermon. No application. Mark weak hits.");
  parts.push("If this question is sloppy, rewrite it once, then answer the rewrite.");
  const note = "Prompt built below. Your theme text was not replaced.";
  return { improved: q, prompt: parts.join(" "), note };
}

function buildGrokThemePrompt(question, contextLabel, seedSummary) {
  const q = String(question || "").trim();
  const lines = [
    "KJV only.",
    "Where I am: " + contextLabel + ".",
    q ? "Question: " + q : "Question: (none yet).",
    "Return a working list: reference + why it belongs. Drop or mark weak hits.",
    "Do not write a sermon. Do not invent application."
  ];
  if (seedSummary) lines.push("Local whole-word inventory from loaded books (not theology by itself): " + seedSummary);
  lines.push("If this question is sloppy, rewrite it once, then answer the rewrite.");
  return lines.join("\n");
}

function parseThemeRefList(raw) {
  const parts = String(raw || "").split(/[\n;,]+/).map(s => s.trim()).filter(Boolean);
  const rows = [];
  const seen = new Set();
  for (const part of parts) {
    const bit = part.replace(/^[-*•]\s*/, "").replace(/\s+[—–-]\s+.*$/, "").trim();
    const parsed = parseUserRef(bit) || parseUserRef((bit.match(/^[1-3]?\s*[A-Za-z]+\s+\d+\s*:\s*\d+/) || [""])[0]);
    if (!parsed || seen.has(parsed.key)) continue;
    seen.add(parsed.key);
    rows.push(parsed);
  }
  return rows;
}

async function openResearch() {
  recordPlace('Research', 'research', {});
  const cur = getNearestVerseKey();
  if (cur) trailPush(cur, 'research');
  if (!currentBookId || !currentChapter) {
    alert("Open a chapter first, then use Research.");
    return;
  }
  const apiBook = bible.toApiBookCode(currentBookId);
  const bookMeta = bible.CANONICAL_BOOKS.find(b => b.id === currentBookId);
  const bookName = bookMeta ? bookMeta.name : currentBookId;

  let preferred = localStorage.getItem("kjv-research-source") || "tyndale";
  if (reopenResearchTheme) {
    preferred = "theme";
    reopenResearchTheme = false;
  }
  if (reopenResearchPlaces) {
    preferred = "places";
    reopenResearchPlaces = false;
  }

  function scrollKey(src) {
    return `${src}:${currentBookId}:${currentChapter}`;
  }
  function loadScrollMap() {
    try {
      return JSON.parse(localStorage.getItem("kjv-research-scroll") || "{}") || {};
    } catch (_) { return {}; }
  }
  function saveScrollPos(src, top) {
    const map = loadScrollMap();
    map[scrollKey(src)] = Math.max(0, Math.round(top || 0));
    const keys = Object.keys(map);
    if (keys.length > 80) {
      keys.slice(0, keys.length - 80).forEach(k => delete map[k]);
    }
    try { localStorage.setItem("kjv-research-scroll", JSON.stringify(map)); } catch (_) {}
  }
  function getSavedScroll(src) {
    return loadScrollMap()[scrollKey(src)] || 0;
  }

  // Layout: panel is flex column. Header (title + X) never scrolls.
  // Only #research-body scrolls. That is the single scroll container we track.
  const overlay = showOverlay(`
    <div class="panel research-panel">
      <div class="research-header">
        <h2 class="research-title">Research – ${escapeHtml(bookName)} ${currentChapter}</h2>
        <button type="button" class="close research-close" aria-label="Close">×</button>
      </div>
      <div class="research-sources">
        ${COMMENTARY_SOURCES.map(s => `
          <button type="button" class="research-src" data-id="${s.id}"
            style="background:${s.id === preferred ? "var(--accent)" : "var(--bg)"};color:${s.id === preferred ? "#111" : "var(--text)"}">
            ${s.short}
          </button>`).join("")}
        <button type="button" class="research-src" data-id="theme"
          style="background:var(--bg);color:var(--text)">Theme</button>
        <button type="button" class="research-src" data-id="places"
          style="background:${preferred === "places" ? "var(--accent)" : "var(--bg)"};color:${preferred === "places" ? "#111" : "var(--text)"}">Places</button>
        <button type="button" class="research-src" data-id="people"
          style="background:var(--bg);color:var(--text)">People</button>
        <button type="button" class="research-src" data-id="prophecy"
          style="background:var(--bg);color:var(--text)">Prophecy</button>
      </div>
      <div id="research-status" class="research-status">Loading…</div>
      <div id="research-body" class="research-body"></div>
      <p class="research-footer">
        Commentary: public-domain / CC via <a href="https://bible.helloao.org" target="_blank" rel="noopener">bible.helloao.org</a>.
        Places tab: Theographic + map in this panel. Place in notes is remembered.
      </p>
    </div>
  `);

  const panelEl = overlay.querySelector(".panel");
  const bodyEl = $("#research-body", overlay);
  const statusEl = $("#research-status", overlay);
  const closeBtn = $(".research-close", overlay) || $(".close", overlay);
  let activeSource = preferred;
  let scrollTimer = null;

  // True only after commentary HTML has been rendered into bodyEl
  let bodyHasContent = false;

  function persistCurrentScroll() {
    // Never write 0 over a real saved position when the body is empty
    // (that was wiping memory every time Research opened).
    if (!bodyEl || !bodyHasContent) return;
    saveScrollPos(activeSource, bodyEl.scrollTop);
  }

  // Only the commentary body scrolls — track it
  bodyEl.addEventListener("scroll", () => {
    if (scrollTimer) clearTimeout(scrollTimer);
    scrollTimer = setTimeout(persistCurrentScroll, 60);
  }, { passive: true });

  function doClose() {
    persistCurrentScroll();
    closeOverlay(overlay);
    if (resumeGeneralNote) {
      const draft = resumeGeneralNote;
      resumeGeneralNote = null;
      openGeneralNoteEditor(draft);
    }
  }

  if (closeBtn) {
    const onClose = (e) => {
      e.preventDefault();
      e.stopPropagation();
      doClose();
    };
    closeBtn.onclick = onClose;
    closeBtn.addEventListener('touchend', onClose, { passive: false });
  }

  // Backdrop tap: save then close (and resume note if needed)
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) {
      e.stopImmediatePropagation();
      doClose();
    }
  }, true);

  function restoreScroll(src) {
    const saved = getSavedScroll(src);
    if (!saved || !bodyEl) return;

    const tryRestore = (attempt) => {
      if (!bodyEl) return;
      // Wait until content has real height so iOS does not clamp scrollTop to 0
      const ready = bodyEl.scrollHeight > bodyEl.clientHeight + 20 || attempt >= 12;
      if (!ready) {
        setTimeout(() => tryRestore(attempt + 1), 40);
        return;
      }
      bodyEl.scrollTop = saved;
      if (Math.abs(bodyEl.scrollTop - saved) > 2 && attempt < 15) {
        setTimeout(() => tryRestore(attempt + 1), 50);
      }
    };
    requestAnimationFrame(() => tryRestore(0));
  }

  async function showPlacesPanel() {
    if (bodyHasContent && bodyEl && activeSource !== "places") {
      saveScrollPos(activeSource, bodyEl.scrollTop);
    }
    activeSource = "places";
    try { localStorage.setItem("kjv-research-source", "places"); } catch (_) {}
    overlay.querySelectorAll(".research-src").forEach(btn => {
      const active = btn.dataset.id === "places";
      btn.style.background = active ? "var(--accent)" : "var(--bg)";
      btn.style.color = active ? "#111" : "var(--text)";
    });
    statusEl.textContent = "Places · loading this chapter…";
    bodyEl.innerHTML = `
      <p class="theme-ctx"><strong>Reading from:</strong> ${escapeHtml(bookName)} ${currentChapter}</p>
      <p class="theme-step">Find a place</p>
      <div class="places-search-row">
        <input type="search" id="places-q" class="places-q" placeholder="Haran, Canaan, Damascus…" autocomplete="off">
        <button type="button" id="places-go">Search</button>
      </div>
      <div id="places-results" class="places-results"></div>
      <p class="theme-step">This chapter</p>
      <button type="button" id="places-open-map" style="width:100%;margin:0 0 0.45rem;min-height:48px">Open map</button>
      <button type="button" id="places-picture">Chapter picture</button>
      <div id="places-chapter">Loading chapter places…</div>
      <div id="places-detail" class="places-detail" hidden></div>
      <p class="research-note" style="margin-top:1rem">Data: Theographic via bible.helloao.org (CC BY-SA). Map tiles: OpenStreetMap. Uncertain sites: OpenBible.info Geocoding.</p>
    `;
    bodyHasContent = true;

    const qEl = $("#places-q", overlay);
    const resultsEl = $("#places-results", overlay);
    const chapterEl = $("#places-chapter", overlay);
    const detailEl = $("#places-detail", overlay);
    const openMapBtn = $("#places-open-map", overlay);
    if (openMapBtn) openMapBtn.onclick = () => { closeOverlay(overlay); restoreActiveMap(); };
    const pictureBtn = $("#places-picture", overlay);
    if (pictureBtn) {
      if (!chapterPicture()) pictureBtn.setAttribute("hidden", "");
      else pictureBtn.onclick = () => openChapterPicture();
    }

    function renderPlaceButtons(list, emptyText) {
      if (!list || !list.length) return `<p class="theme-note">${escapeHtml(emptyText)}</p>`;
      return list.map((p) => {
        const verses = Array.isArray(p.verses) && p.verses.length
          ? ` · vv. ${p.verses.join(", ")}`
          : (p.numberOfReferences ? ` · ${p.numberOfReferences} refs` : "");
        const kind = p.featureType ? escapeHtml(p.featureType) : "";
        return `<button type="button" class="place-hit" data-id="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name || "")}">
          <strong>${escapeHtml(p.kjvName || p.name || p.id)}</strong>
          <span>${kind}${verses}</span>
        </button>`;
      }).join("");
    }

    async function showPlaceDetail(placeId, fallbackName) {
      detailEl.hidden = false;
      detailEl.innerHTML = `<p class="theme-note">Loading ${escapeHtml(fallbackName || placeId)}…</p>`;
      detailEl.scrollIntoView({ block: "nearest" });
      try {
        const data = await theoFetchJson(THEO_API + "/places/" + encodeURIComponent(placeId) + ".json");
        const p = data.place || {};
        const name = p.kjvName || p.name || fallbackName || placeId;
        const lat = Number(p.latitude);
        const lon = Number(p.longitude);
        const hasCoord = Number.isFinite(lat) && Number.isFinite(lon);
        const desc = Array.isArray(p.description) ? p.description.join(" ") : (p.description || "");
        detailEl.innerHTML = `
          <h3 class="places-detail-title">${escapeHtml(name)}</h3>
          <p class="theme-note">${escapeHtml(p.featureType || "Place")}${hasCoord ? " · " + lat.toFixed(4) + ", " + lon.toFixed(4) : " · no coordinates"}</p>
          <button type="button" id="places-full-btn" class="places-full-btn">Open full map</button>
          ${desc ? `<p class="research-note">${escapeHtml(desc)}</p>` : ""}
        `;
        const fullBtn = $("#places-full-btn", overlay);
        if (fullBtn) fullBtn.onclick = () => openPlaceMapScreen(p);
        openPlaceMapScreen(p);
      } catch (err) {
        detailEl.innerHTML = `<p class="theme-note">Could not load that place. Check the connection and try again.</p>`;
      }
    }

    function bindHits(root) {
      root.querySelectorAll(".place-hit").forEach((btn) => {
        btn.onclick = () => showPlaceDetail(btn.dataset.id, btn.dataset.name);
      });
    }

    async function runSearch() {
      const q = (qEl.value || "").trim().toLowerCase();
      if (q.length < 2) {
        resultsEl.innerHTML = `<p class="theme-note">Type at least two letters.</p>`;
        return;
      }
      resultsEl.innerHTML = `<p class="theme-note">Searching…</p>`;
      try {
        const all = await loadTheoPlacesIndex();
        const hits = all.filter((p) => {
          const n = String(p.name || "").toLowerCase();
          const k = String(p.kjvName || "").toLowerCase();
          const id = String(p.id || "").toLowerCase();
          return n.includes(q) || k.includes(q) || id.includes(q);
        }).slice(0, 40);
        resultsEl.innerHTML = renderPlaceButtons(hits, "No place name matched.");
        bindHits(resultsEl);
      } catch (err) {
        resultsEl.innerHTML = `<p class="theme-note">Search needs internet the first time (places index).</p>`;
      }
    }

    $("#places-go", overlay).onclick = runSearch;
    qEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        runSearch();
      }
    });

    try {
      const chap = await theoFetchJson(THEO_API + "/" + encodeURIComponent(apiBook) + "/" + currentChapter + ".json");
      let places = (chap.chapter && chap.chapter.places) || [];
      places.sort((a, b) => ((a.verses && a.verses[0]) || 99) - ((b.verses && b.verses[0]) || 99));
      const coords = places.map(placeCoords).filter(Boolean);
      const shared = coords.length >= 2 && coords.every((c) => sameMapPoint(c, coords[0]));
      chapterEl.innerHTML = chapterWalkHtml(places) + renderPlaceButtons(places, "No named places in this chapter’s Theographic file.");
      bindHits(chapterEl);
      statusEl.textContent = !places.length
        ? "Places · none listed for this chapter. Use Search."
        : shared
          ? ("Places · " + places.length + " in this chapter. Shared map point — no walk distance.")
          : ("Places · " + places.length + " in this chapter. Tap one for map.");
      loadTheoPlacesIndex().catch(() => {});
    } catch (err) {
      chapterEl.innerHTML = `<p class="theme-note">Could not load chapter places. Internet is required the first time. Then Search still works if the index loaded.</p>`;
      statusEl.textContent = "Places · chapter list unavailable.";
    }
    restoreScroll("places");
  }

  async function showPeoplePanel() {
    if (bodyHasContent && bodyEl && activeSource !== "people") {
      saveScrollPos(activeSource, bodyEl.scrollTop);
    }
    activeSource = "people";
    try { localStorage.setItem("kjv-research-source", "people"); } catch (_) {}
    overlay.querySelectorAll(".research-src").forEach(btn => {
      const active = btn.dataset.id === "people";
      btn.style.background = active ? "var(--accent)" : "var(--bg)";
      btn.style.color = active ? "#111" : "var(--text)";
    });
    statusEl.textContent = "People · Theographic names in this chapter";
    bodyEl.innerHTML = '<p class="theme-note">Loading people for this chapter…</p>';
    bodyHasContent = true;
    try {
      const url = THEO_API + '/' + apiBook + '/' + currentChapter + '.json';
      const data = await theoFetchJson(url);
      const people = (data && data.chapter && Array.isArray(data.chapter.people)) ? data.chapter.people : [];
      if (!people.length) {
        bodyEl.innerHTML = '<p class="theme-note">No named people listed for this chapter in Theographic.</p>';
        return;
      }
      bodyEl.innerHTML = people.map((p) => {
        const verses = Array.isArray(p.verses) ? p.verses.slice(0, 24).join(', ') : '';
        return `<div class="search-result people-row">
          <span class="ref">${escapeHtml(p.name || p.id || 'Person')}</span>
          ${p.gender ? `<div class="theme-hit-text">${escapeHtml(p.gender)}</div>` : ''}
          ${verses ? `<div class="theme-hit-text">Verses ${escapeHtml(String(verses))}</div>` : ''}
        </div>`;
      }).join('');
    } catch (err) {
      bodyEl.innerHTML = `<p class="theme-note">Could not load people (needs internet the first time). ${escapeHtml(String(err.message || err))}</p>`;
    }
  }

  async function showThemePanel() {
    if (bodyHasContent && bodyEl && activeSource !== "theme") {
      saveScrollPos(activeSource, bodyEl.scrollTop);
    }
    activeSource = "theme";
    try { localStorage.setItem("kjv-research-source", "theme"); } catch (_) {}
    overlay.querySelectorAll(".research-src").forEach(btn => {
      const active = btn.dataset.id === "theme";
      btn.style.background = active ? "var(--accent)" : "var(--bg)";
      btn.style.color = active ? "#111" : "var(--text)";
    });
    const ctx = themeContextLabel();
    const savedQ = localStorage.getItem("kjv-theme-question") || "";
    const savedPrompt = localStorage.getItem("kjv-theme-prompt") || "";
    const savedPaste = localStorage.getItem("kjv-theme-paste") || "";
    statusEl.textContent = "Theme · do the numbered steps. Clear starts the next theme.";
    bodyEl.innerHTML = `
      <div class="theme-toolbar">
        <p class="theme-ctx"><strong>Reading from:</strong> ${escapeHtml(ctx)}</p>
        <button type="button" id="theme-clear" class="theme-clear">Clear theme</button>
        <button type="button" id="theme-save-dossier">Save dossier</button>
        <button type="button" id="theme-open-dossiers">Open saved</button>
      </div>
      <ol class="theme-recipe">
        <li>Type short theme words in the box.</li>
        <li>Tap <strong>Scan KJV</strong>.</li>
        <li>Tap a hit to peek. Stay here, or Open chapter (← Back returns to Theme).</li>
        <li>Optional: <strong>Build prompt</strong> → <strong>Copy prompt</strong> → paste Grok’s list below.</li>
        <li>Tap <strong>Show pasted refs</strong>, peek those the same way.</li>
      </ol>
      <p class="theme-lead">Done with this motif? Tap <strong>Clear theme</strong> before you start the next one.</p>

      <p class="theme-step">1 · Type the theme</p>
      <textarea id="theme-q" class="theme-q" rows="2" placeholder="e.g. east west">${escapeHtml(savedQ)}</textarea>
      <p id="theme-improve-note" class="theme-note"></p>

      <p class="theme-step">2 · Scan KJV</p>
      <div class="theme-actions">
        <button type="button" id="theme-hits">Scan KJV</button>
      </div>
      <div id="theme-peek" class="theme-peek" hidden></div>
      <div id="theme-hits-box" class="theme-hits"></div>

      <p class="theme-step">3 · Peek a verse <span class="theme-step-hint">(tap a hit above — panel stays open)</span></p>

      <p class="theme-step">4 · Optional Grok prompt</p>
      <div class="theme-actions">
        <button type="button" id="theme-improve">Build prompt</button>
        <button type="button" id="theme-copy">Copy prompt</button>
      </div>
      <pre id="theme-prompt" class="theme-prompt"${savedPrompt ? "" : " hidden"}>${escapeHtml(savedPrompt)}</pre>

      <p class="theme-step">5 · Paste Grok’s verse list</p>
      <textarea id="theme-paste" class="theme-q" rows="3" placeholder="Genesis 3:24, Numbers 2:3, Ezekiel 10:19">${escapeHtml(savedPaste)}</textarea>
      <button type="button" id="theme-open-list" class="theme-open-list">Show pasted refs</button>
      <div id="theme-paste-list"></div>
    `;
    bodyHasContent = true;

    const qEl = $("#theme-q", overlay);
    const noteEl = $("#theme-improve-note", overlay);
    const promptEl = $("#theme-prompt", overlay);
    const hitsBox = $("#theme-hits-box", overlay);
    const pasteEl = $("#theme-paste", overlay);
    const pasteList = $("#theme-paste-list", overlay);
    const peekEl = $("#theme-peek", overlay);

    function persistThemeFields() {
      try {
        localStorage.setItem("kjv-theme-question", (qEl.value || "").trim());
        localStorage.setItem("kjv-theme-paste", (pasteEl.value || "").trim());
        localStorage.setItem("kjv-theme-prompt", (promptEl.textContent || "").trim());
      } catch (_) {}
    }

    function verseCardHtml(key, label, snippet) {
      return `<div class="search-result theme-hit" data-key="${escapeHtml(key)}">
        <span class="ref">${escapeHtml(label)}</span>
        ${snippet ? `<div class="theme-hit-text">${escapeHtml(snippet)}</div>` : ""}
      </div>`;
    }

    function textForKey(key) {
      try {
        const p = bible.parseKey(key);
        if (!p) return "";
        return bible.getVerseText(books, p.bookId, p.chapter, p.verse) || "";
      } catch (_) { return ""; }
    }

    function labelForKey(key) {
      try {
        const p = bible.parseKey(key);
        if (!p) return key;
        const meta = bible.CANONICAL_BOOKS.find(b => b.id === p.bookId);
        return `${meta ? meta.name : p.bookId} ${p.chapter}:${p.verse}`;
      } catch (_) { return key; }
    }

    function showPeek(key) {
      const label = labelForKey(key);
      const text = textForKey(key);
      const loaded = !!text;
      peekEl.hidden = false;
      peekEl.innerHTML = `
        <div class="theme-peek-head">
          <strong>${escapeHtml(label)}</strong>
          <button type="button" class="theme-peek-x" aria-label="Close peek">×</button>
        </div>
        <p class="theme-peek-text">${loaded ? escapeHtml(text) : "Book is not loaded. Import it to read the verse here."}</p>
        <div class="theme-peek-actions">
          <button type="button" id="theme-peek-stay">Stay in Theme</button>
          <button type="button" id="theme-peek-open">Open chapter</button>
          <button type="button" id="theme-peek-trail">Add to trail</button>
        </div>
      `;
      peekEl.scrollIntoView({ block: "nearest" });
      $(".theme-peek-x", peekEl).onclick = () => { peekEl.hidden = true; peekEl.innerHTML = ""; };
      $("#theme-peek-stay", peekEl).onclick = () => { peekEl.hidden = true; peekEl.innerHTML = ""; };
      $("#theme-peek-trail", peekEl).onclick = () => {
        trailPush(key, "theme");
        noteEl.textContent = label + " added to trail. Theme panel stayed open.";
      };
      $("#theme-peek-open", peekEl).onclick = async () => {
        persistThemeFields();
        if (currentBookId) {
          const main = document.getElementById("main");
          const book = books.find(b => b.id === currentBookId);
          const originLabel = book ? `${book.name} ${currentChapter}` : `${currentBookId} ${currentChapter}`;
          navStack.push({
            bookId: currentBookId,
            chapter: currentChapter,
            verseKey: getNearestVerseKey() || null,
            scrollTop: main ? main.scrollTop : 0,
            label: "Theme · " + originLabel,
            reopenTheme: true
          });
          updateNavBackButton();
        }
        closeOverlay(overlay);
        await jumpToRef(key);
      };
    }

    async function inventorySummary() {
      const seeds = themeSeedWords(qEl.value);
      if (!seeds.length) return { text: "", html: "<p class='theme-note'>Need a theme word first (east, west, glory…).</p>" };
      const blocks = [];
      const summaryBits = [];
      for (const seed of seeds) {
        const rows = await bible.searchBooks(seed, books);
        summaryBits.push(seed + " ×" + rows.length);
        const cap = rows.slice(0, 30);
        const list = cap.map(r => verseCardHtml(r.key, `${r.bookName} ${r.chapter}:${r.verse}`, r.snippet)).join("");
        blocks.push(`<p class="subject-section-label">${escapeHtml(seed)} · ${rows.length} in loaded books${rows.length > 30 ? " (showing 30)" : ""}</p>${list || "<p class='theme-note'>No whole-word hits.</p>"}`);
      }
      return { text: summaryBits.join("; "), html: blocks.join("") };
    }

    function bindHitClicks(container) {
      $$(".theme-hit", container).forEach(row => {
        row.onclick = async () => {
          persistThemeFields();
          showPeek(row.dataset.key);
        };
      });
    }

    $("#theme-improve", overlay).onclick = () => {
      persistThemeFields();
      const r = improveThemeQuestion(qEl.value, ctx);
      noteEl.textContent = r.note;
      if (r.prompt) {
        promptEl.hidden = false;
        promptEl.textContent = r.prompt;
      }
      persistThemeFields();
    };

    $("#theme-hits", overlay).onclick = async () => {
      persistThemeFields();
      hitsBox.innerHTML = "<p class='theme-note'>Scanning loaded books…</p>";
      const inv = await inventorySummary();
      hitsBox.innerHTML = inv.html;
      bindHitClicks(hitsBox);
      noteEl.textContent = "Tap a hit to peek at the verse without leaving Theme.";
    };

    $("#theme-copy", overlay).onclick = async () => {
      persistThemeFields();
      const inv = await inventorySummary();
      const built = (promptEl.textContent || "").trim() || buildGrokThemePrompt(qEl.value, ctx, inv.text);
      promptEl.hidden = false;
      promptEl.textContent = built;
      const ok = await copyText(built);
      noteEl.textContent = ok
        ? "Prompt copied. Paste it to Grok. Bring the verse list back to step 5."
        : "Could not copy. Select the prompt text.";
      persistThemeFields();
    };

    $("#theme-open-list", overlay).onclick = () => {
      persistThemeFields();
      const rows = parseThemeRefList(pasteEl.value);
      if (!rows.length) {
        pasteList.innerHTML = "<p class='theme-note'>No recognizable refs (use Genesis 3:24 or gen.3.24).</p>";
        return;
      }
      pasteList.innerHTML = rows.map(r => verseCardHtml(r.key, r.label, textForKey(r.key))).join("");
      bindHitClicks(pasteList);
      noteEl.textContent = "Tap a pasted ref to peek. Open chapter only if you want the full page.";
    };

    $("#theme-clear", overlay).onclick = () => {
      qEl.value = "";
      pasteEl.value = "";
      promptEl.textContent = "";
      promptEl.hidden = true;
      hitsBox.innerHTML = "";
      pasteList.innerHTML = "";
      peekEl.hidden = true;
      peekEl.innerHTML = "";
      noteEl.textContent = "Cleared. Step 1: type the next theme.";
      try {
        localStorage.removeItem("kjv-theme-question");
        localStorage.removeItem("kjv-theme-paste");
        localStorage.removeItem("kjv-theme-prompt");
      } catch (_) {}
      qEl.focus();
    };

    function loadDossiers() {
      try { return JSON.parse(localStorage.getItem('kjv-theme-dossiers') || '[]'); }
      catch (_) { return []; }
    }
    function saveDossiers(list) {
      try { localStorage.setItem('kjv-theme-dossiers', JSON.stringify(list.slice(0, 40))); } catch (_) {}
    }
    const saveDos = $('#theme-save-dossier', overlay);
    if (saveDos) {
      saveDos.onclick = () => {
        persistThemeFields();
        const title = (qEl.value || '').trim() || 'Untitled theme';
        const list = loadDossiers();
        list.unshift({
          id: 'td_' + Date.now().toString(36),
          title,
          question: (qEl.value || '').trim(),
          prompt: (promptEl.textContent || '').trim(),
          paste: (pasteEl.value || '').trim(),
          context: ctx,
          savedAt: new Date().toISOString()
        });
        saveDossiers(list);
        noteEl.textContent = 'Saved dossier: ' + title;
        showAppStatus('Theme dossier saved on this device.', 'ok');
      };
    }
    const openDos = $('#theme-open-dossiers', overlay);
    if (openDos) {
      openDos.onclick = () => {
        const list = loadDossiers();
        if (!list.length) {
          noteEl.textContent = 'No saved dossiers yet.';
          return;
        }
        hitsBox.innerHTML = list.map((d) =>
          `<div class="search-result dossier-row" data-id="${escapeHtml(d.id)}">
            <span class="ref">${escapeHtml(d.title)}</span>
            <div class="theme-hit-text">${escapeHtml(d.context || '')}</div>
          </div>`
        ).join('');
        $$('.dossier-row', hitsBox).forEach((row) => {
          row.onclick = async () => {
            const d = list.find((x) => x.id === row.dataset.id);
            if (!d) return;
            qEl.value = d.question || '';
            pasteEl.value = d.paste || '';
            promptEl.textContent = d.prompt || '';
            promptEl.hidden = !d.prompt;
            persistThemeFields();
            noteEl.textContent = 'Loaded dossier: ' + (d.title || '');
          };
        });
      };
    }

    qEl.addEventListener("blur", persistThemeFields);
    pasteEl.addEventListener("blur", persistThemeFields);

    if (savedPaste.trim()) {
      const rows = parseThemeRefList(savedPaste);
      if (rows.length) {
        pasteList.innerHTML = rows.map(r => verseCardHtml(r.key, r.label, textForKey(r.key))).join("");
        bindHitClicks(pasteList);
      }
    }
  }


  async function showProphecyPanel() {
    activeSource = "prophecy";
    preferred = "prophecy";
    overlay.querySelectorAll(".research-src").forEach(btn => {
      const active = btn.dataset.id === "prophecy";
      btn.style.background = active ? "var(--accent)" : "var(--bg)";
      btn.style.color = active ? "#111" : "var(--text)";
    });
    statusEl.textContent = "Messianic / prophetic catalog";
    bodyEl.innerHTML = `
      <div style="padding:0.8rem 0;line-height:1.55">
        <p><strong>Search recognized Messianic and prophetic passages</strong></p>
        <p>Free, searchable collection of the 191 Messianic prophecies catalogued by J. Barton Payne (the standard scholarly list). Filter or search by book, chapter, and verse.</p>
        <p><a href="https://www.wineofcana.com/" target="_blank" rel="noopener" style="display:inline-block;margin:0.6rem 0;padding:0.55rem 1rem;background:var(--accent);color:#111;border-radius:8px;text-decoration:none;font-weight:600">Open Messianic Prophecies Explorer</a></p>
        <p style="color:var(--text-dim);font-size:0.92em">Current context: <strong>${escapeHtml(bookName)} ${currentChapter}</strong>. On the site, search or browse by reference (example: ${escapeHtml(bookName)} ${currentChapter}). Nothing is saved in this app; use the link for research, then return here to mark verses if you choose.</p>
        <p style="color:var(--text-dim);font-size:0.9em;margin-top:1rem">Tip: the Light Blue (Prophecy) color suggestions on a verse-number tap have also been expanded with more prophetic language markers. Suggestions still require your explicit Keep before anything is saved.</p>
      </div>
    `;
    bodyHasContent = true;
  }

  async function loadSource(sourceId) {
    if (sourceId === "theme") {
      await showThemePanel();
      return;
    }
    if (sourceId === "places") {
      await showPlacesPanel();
      return;
    }
    if (sourceId === "people") {
      await showPeoplePanel();
      return;
    }
    if (sourceId === "prophecy") {
      await showProphecyPanel();
      return;
    }
    // Save previous source position only if we actually had content on screen
    if (bodyHasContent && bodyEl) {
      saveScrollPos(activeSource, bodyEl.scrollTop);
    }
    activeSource = sourceId;
    preferred = sourceId;
    localStorage.setItem("kjv-research-source", sourceId);
    try { localStorage.setItem("kjv-research-notes-source", sourceId); } catch (_) {}
    bodyHasContent = false;

    overlay.querySelectorAll(".research-src").forEach(btn => {
      const active = btn.dataset.id === sourceId;
      btn.style.background = active ? "var(--accent)" : "var(--bg)";
      btn.style.color = active ? "#111" : "var(--text)";
    });

    statusEl.textContent = "Loading…";
    bodyEl.innerHTML = "";

    const fetchBook = commentaryFetchBook(sourceId, apiBook);
    const cacheKey = `c3:${sourceId}:${apiBook}:${currentChapter}`;
    let data = null;
    let fromCache = false;

    try {
      const cached = await storage.getCachedCommentary(cacheKey);
      if (cached && cached.payload) {
        data = cached.payload;
        fromCache = true;
      }
    } catch (_) {}

    if (!data) {
      try {
        const url = `https://bible.helloao.org/api/c/${sourceId}/${fetchBook}/${currentChapter}.json`;
        const resp = await fetch(url, { mode: "cors" });
        if (!resp.ok) {
          if (resp.status === 404) {
            statusEl.textContent = "No notes available for this book/chapter in the selected commentary.";
            bodyEl.innerHTML = `<p style="color:var(--text-dim)">The free commentary source does not currently have notes for <strong>${escapeHtml(apiBook)} ${currentChapter}</strong>.</p>`;
            return;
          }
          throw new Error(`HTTP ${resp.status}`);
        }
        data = await resp.json();
      } catch (err) {
        console.error(err);
        statusEl.textContent = "Could not load commentary.";
        bodyEl.innerHTML = `<p style="color:var(--danger)">Network error or offline. Connect once to download this chapter, then it will work offline.</p>
          <p style="font-size:0.9em;color:var(--text-dim)">${escapeHtml(String(err.message || err))}</p>`;
        return;
      }
    }

    if (sourceId === "adam-clarke" && !clarkePayloadMatchesRequest(apiBook, fetchBook, data)) {
      const heading = clarkeHeadingBook(data) || "another book";
      statusEl.textContent = "Clarke notes for this chapter are not on this feed.";
      bodyEl.innerHTML = `<p style="color:var(--text-dim)">Adam Clarke’s <strong>Numbers</strong> notes for chapter ${escapeHtml(String(currentChapter))} are not in the free feed (the NUM/${currentChapter} file is ${escapeHtml(heading)}). Nothing was cached. Use <strong>JFB</strong> or <strong>Tyndale</strong> for this chapter.</p>`;
      bodyHasContent = true;
      return;
    }

    try {
      if (!fromCache) {
        await storage.saveCachedCommentary(cacheKey, { payload: data, sourceId, book: apiBook, chapter: currentChapter });
      }
    } catch (e) {
      console.warn("Could not cache commentary", e);
    }

    const srcLabel = (COMMENTARY_SOURCES.find(s => s.id === sourceId) || {}).label || sourceId;
    statusEl.textContent = fromCache
      ? `${srcLabel} · cached on this device`
      : `${srcLabel} · just downloaded & cached`;

    const ch = data.chapter || {};
    let html = "";
    if (ch.introduction) {
      html += `<div class="research-intro">
        <strong>Chapter introduction</strong>
        <div style="margin-top:0.35rem;white-space:pre-wrap">${escapeHtml(ch.introduction)}</div>
      </div>`;
    }

    const verses = Array.isArray(ch.content) ? ch.content.filter(v => v && v.type === "verse") : [];
    if (!verses.length && !ch.introduction) {
      html += `<p style="color:var(--text-dim)">No verse notes found for this chapter.</p>`;
    } else {
      for (const v of verses) {
        const num = v.number;
        const notes = Array.isArray(v.content) ? v.content : (v.content ? [v.content] : []);
        if (!notes.length) continue;
        html += `<div class="research-verse" data-verse="${num}">
          <div class="research-verse-num">Verse ${escapeHtml(String(num))}</div>
          ${notes.map(n => `<div class="research-note">${escapeHtml(String(n))}</div>`).join("")}
        </div>`;
      }
    }
    const pinKey = getNearestVerseKey();
    const pinVerse = pinKey ? (bible.parseKey(pinKey).verse || currentChapter) : null;
    bodyEl.innerHTML = `<div class="research-tools">
        <input type="search" id="research-find" placeholder="Find in this note" autocomplete="off">
        <span id="research-find-count"></span>
      </div>` + (html || `<p style="color:var(--text-dim)">No content.</p>`);
    bodyHasContent = true;
    const findInput = $('#research-find', overlay);
    if (findInput) {
      findInput.oninput = () => {
        const q = (findInput.value || '').trim().toLowerCase();
        const notes = $$('.research-note, .research-intro', bodyEl);
        let hits = 0;
        let first = null;
        notes.forEach((el) => {
          const n = q.length >= 2 ? markFilterHits(el, q) : (hl.unmarkElement(el), 0);
          const on = n > 0;
          el.classList.toggle('research-find-hit', on);
          if (on) { hits++; if (!first) first = el.querySelector('mark.search-mark'); }
        });
        if (first) { try { first.scrollIntoView({ block: 'center' }); } catch (_) {} }
        const countEl = $('#research-find-count', overlay);
        if (countEl) countEl.textContent = q.length >= 2 ? (hits + ' hit' + (hits === 1 ? '' : 's')) : '';
      };
    }
    if (pinVerse) {
      const target = bodyEl.querySelector('.research-verse[data-verse="' + pinVerse + '"]');
      if (target) {
        statusEl.textContent = (statusEl.textContent || '') + ' · pinned to verse ' + pinVerse;
        setTimeout(() => {
          try { target.scrollIntoView({ block: 'start' }); } catch (_) {}
          target.classList.add('research-pinned');
        }, 80);
      } else {
        restoreScroll(sourceId);
      }
    } else {
      restoreScroll(sourceId);
    }
  }

  overlay.querySelectorAll(".research-src").forEach(btn => {
    btn.onclick = () => loadSource(btn.dataset.id);
  });

  loadSource(preferred);
}

function openHelp() {
  const overlay = showOverlay(`
    <div class="panel">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.6rem">
        <h2 style="margin:0;border:none;padding:0">How to use</h2>
        <button type="button" class="close" style="float:none;min-width:52px;min-height:52px;font-size:1.5rem">×</button>
      </div>
      <div style="line-height:1.65;font-size:1.02em">
        <p style="margin-bottom:1rem"><strong>Which Bible text am I reading?</strong><br>
        The first-run sample is public-domain KJV Genesis 1–2.<br>
        Full KJV is already in this app folder. Use the banner, Books, or Menu → <strong>Import Old Testament / New Testament</strong> to load every missing book. That does not touch your notes.<br>
        Per-book <strong>Import Book (JSON)</strong> is only for your own extra file.<br>
        Highlights and notes stay by verse reference (e.g. gen.1.1) when you replace text for the same numbers.</p>

        <p style="margin-bottom:1rem"><strong>Color tray</strong><br>
        Color opens a tray and leaves it open. Select words, tap a color, select the next group, tap a color. Same color or a different one. Done closes the tray. A tap with no words selected does not paint the verse.</p>

        <p style="margin-bottom:1rem"><strong>Color precision</strong><br>
        Color and Analyze paint a speech frame (<em>God said</em>, <em>Jesus saith</em>) when that is the subject — not the whole quote. Tap a color chip for the saved span, Unpaint, or Shrink speech colors to frames. Bare <em>spirit / beast / serpent</em> ask for a sense first. Holy Spirit paints yellow, Antichrist figure paints pink, and Satan paints grey. The other choice leaves the word unpainted. Review by color lists the painted words.</p>
        <p style="margin-bottom:1rem"><strong>Verse tools</strong><br>
        Each verse keeps a compact row: colored dots if a note, cross-ref, chain, or color is stored. Tap <strong>Tools</strong> for Analyze, Color, Note, Cross-refs, Chains, Then-Now, Places, <strong>Chapter notes</strong>, and <strong>Chapter study</strong>. Tap a green/color dot to open that tool directly.<br>
        <strong>Chapter notes</strong> opens this chapter’s verse-note list in one tap (filter already set). Gold <strong>Back to verse</strong> returns to the verse you left. From the list, <strong>Edit this note</strong> (in Read mode) or a row opens the note so you can correct it then and there.<br>
        <strong>Chapter study</strong> opens the same Chapter study screen as Menu → Chapter study, from the same Tools row.</p>
        <p style="margin-bottom:1rem"><strong>Color a few words (segment)</strong><br>
        1. Long-press the verse and drag to select only the words you want.<br>
        2. Lift your finger (keep the selection visible a moment).<br>
        3. Tap <strong>Tools</strong> → <strong>Color</strong> → choose color → <strong>Apply Color</strong>.<br>
        The app remembers the selection even after the blue highlight disappears on phones.</p>

        <p style="margin-bottom:1rem"><strong>Shared notes</strong><br>
        Note → type → add other refs (gen.1.3 or Genesis 1:3) → Add links → Save Note.</p>

        <p style="margin-bottom:1rem"><strong>Chapter study</strong><br>
        Menu → <strong>Chapter study</strong> opens the chapter on screen as one session. Verses, verse notes, and the chapter summary stay on that session. Use Prev, Next, First, Last, or the verse number menu to move. The working verse stays the same in all three views. A private note saved empty is cleared. A shared note edited here updates every verse it is linked to. Images stay on the note. Close returns to that verse in reading. Menu → Verse notes, Summary notes, and Book summary are unchanged.</p>

        <p style="margin-bottom:1rem"><strong>Find your verse notes</strong><br>
        Menu → <strong>Verse notes</strong>. Filter matches the note text and the verse reference.
        Tap a row to open that verse and the note. Shared notes appear once with every linked verse listed.<br>
        <strong>Read these notes</strong> shows that same page on screen. <strong>Copy these notes</strong> and <strong>Print these notes</strong> use it too. Each note keeps its verse number, then the note as written, with a blank line between notes.<br>
        <strong>Open</strong> under a note goes to that verse. <strong>Back to notes</strong> returns to the same place in the list or the reading page.<br>
        <strong>Chapter summary</strong> opens the summary for the chapter on screen. <strong>Back to verse notes</strong> returns to the same note. <strong>Back to chapter summary</strong> returns to the same answer box.<br>
        On a verse note, <strong>Chapter summary</strong> opens that chapter’s summary. <strong>Back to</strong> the verse returns to the same cursor.<br>
        On a chapter summary, the gold <strong>Verse notes</strong> button stays on screen. It returns to the verse that was on screen, with the Note button green when that verse has a note. On verse notes, the gold <strong>Back to chapter summary</strong> button stays on screen and returns to the same answer box.<br>
        From any verse: Tools → <strong>Chapter notes</strong> or <strong>Chapter study</strong> without going through Menu. Gold hop buttons keep your place between verse, verse notes, and chapter summary.</p>

        <p style="margin-bottom:1rem"><strong>General notes</strong><br>
        Menu or Path → <strong>General notes</strong>. Filter by category and by book (or a group such as Minor Prophets). Sort by Last edited, Date created, Title, or canon order (English or Hebrew Bible). Search the title, the note, or both; several words match in any order, "quotes" match an exact phrase. The list reopens where you left it. <strong>Coverage grid</strong> shows which chapters of a book have a note, so a skipped chapter stands out; tap an empty chapter to start its note. In a note, <strong>Previous / Next</strong> follow the list order. <strong>Print / copy list</strong> puts every note in the list into one document.
        These notes are not tied to a verse. They stay on this device and go out with Export study data.</p>

        <p style="margin-bottom:1rem"><strong>Summary notes</strong><br>
        Menu → <strong>Summary notes</strong>. A chapter note locks the four questions, each with this chapter’s reference, and each has its own answer box. The question lines do not change.<br>
        <strong>Read these notes</strong>, <strong>Copy these notes</strong>, and <strong>Print these notes</strong> use the notes on screen, in order. Each note keeps its title, then the note as written, with a blank line between notes.<br>
        <strong>Edit this note</strong> opens that summary. Save or Cancel returns to the same place in the reading page.<br>
        Menu → <strong>Book summary</strong> opens this book. The five questions use the same locked lines and answer boxes. Chapter summaries stay on that screen, in order. A missing chapter stays marked not written.<br>
        Menu → <strong>Print or copy</strong>. Title, size, and bold are already set. Chapter notes print as one document. A general note prints alone, with its image. A chapter summary, a book’s chapter summaries, and the book summary each have their own page.<br>
        <strong>Summary</strong> in Controls opens this chapter’s note. <strong>Minimize</strong> saves it and leaves a chip beside Controls. Tap the chip to return to the same answer box.<br>
        No length limit. Saved on this device until you delete them. They go out with Export study data.</p>

        <p style="margin-bottom:1rem"><strong>Anchor</strong><br>
        One reading spot. Books, Search, and hops do not move it.<br>
        <strong>Set Anchor here</strong> saves the verse at the top of the screen.<br>
        <strong>Tools → Set Anchor</strong> saves that verse, including the last verse of a chapter.<br>
        <strong>Anchor</strong> returns you there. <strong>Undo</strong> is offered for a few seconds after a set.<br>
        When controls are hidden, the Anchor chip at the top also returns you.</p>

        <p style="margin-bottom:1rem"><strong>Chapters</strong><br>
        ◀ ▶ move chapters and leave Controls open, so Set Anchor here is still there. Dim at first/last. Sample has Gen 1–2.</p>

        <p style="margin-bottom:1rem"><strong>Context (offline)</strong><br>
        Tap <strong>Context</strong> while viewing a chapter for a short overview: book purpose, key themes, simple chapter outline, and where the chapter sits in the larger story. Fully offline.</p>

        <p style="margin-bottom:1rem"><strong>Research / Commentary</strong><br>
        Tap <strong>Research</strong> while viewing a chapter. Choose Adam Clarke, Jamieson-Fausset-Brown (all 66 books), or Tyndale Open Study Notes.
        Notes are fetched from the free bible.helloao.org API and cached on this device so they work offline afterward.</p>
        <p style="margin-bottom:1rem"><strong>Research / Theme</strong><br>
        Same Research button, then <strong>Theme</strong>. Follow the numbered steps on that tab.
        <strong>Clear theme</strong> wipes the box, prompt, hits, and pasted list so the next motif starts clean.
        <strong>Scan KJV</strong> lists whole-word hits. Tap a hit to peek. <strong>Open chapter</strong> jumps to the reader; ← Back returns to Theme.</p>
        <p style="margin-bottom:1rem"><strong>Research / Places</strong><br>
        Tools → <strong>Places</strong> opens this chapter’s place list. <strong>Chapter picture</strong> plots towns, districts, and regions on one map. Gold is a usual site. Blue is proposed. Rings are regions. The dashed line is a straight-line picture, not a surveyed walk.</p>

        <p style="margin-bottom:1rem"><strong>Import a whole testament</strong><br>
        Open Books. Tap <strong>Import missing Old Testament</strong> or <strong>Import missing New Testament</strong>. The app reads the bundled KJV files on this site (<code>kjv-ot.json</code> / <code>kjv-nt.json</code>) and stores only books that are not already loaded. Green when done. Red <strong>Not completed</strong> plus <strong>Try again</strong> if a pack file is missing. Per-book Import still accepts your own JSON.</p>

        <p style="margin-bottom:1rem"><strong>Search</strong><br>
        Type a word, a subject, or a reference such as <strong>John 3:16</strong> or <strong>jhn.3.16</strong>. A reference is offered first. Word hits scan loaded books in canon order (you will see which book is being scanned). Subject headings still come from the topical pack, then aliases.<br>
        Every search uses the same rules: whole words in any order, <strong>"quotes"</strong> for an exact phrase (punctuation inside does not matter), and 40 also finds forty. Matches are highlighted in the results.<br>
        Open a result from Search, Focused Search or a word study and the word stays highlighted in the reading area, even in the next chapter. The chapter search box shows it; <strong>Clear</strong> stops it.</p>
        <p style="margin-bottom:1rem"><strong>Topical pack (Step B, optional)</strong><br>
        Menu → <strong>Load Topical Pack</strong>. One action. Green when loaded. Red <strong>Not completed</strong> and <strong>Try again</strong> if it fails.
        Place <code>topics-torrey.json</code> in the repo root (same folder as index.html), same pattern as the TSK pack. The app still works if that file is missing.</p>

        <p style="margin-bottom:1rem"><strong>Tap-a-word</strong><br>
        Tap a word: its meaning from the <strong>KJV word list</strong> first (Words requiring look up), then this word in this book, then in the loaded KJV. Strong’s stays second if the dictionary is installed.<br>
        In the meaning box: <strong>Find every use</strong> opens Search, <strong>Mark Brown</strong> saves it as Words requiring look up, <strong>My meaning</strong> adds or changes your own meaning.<br>
        Use <strong>Mark this word</strong> inside the panel to put a thin outline on that occurrence only.<br>
        <strong>Remove mark</strong> clears it. Long-press + drag still selects text for Color as before.</p>
        <p style="margin-bottom:1rem"><strong>Verse number</strong><br>
        Tap a verse number. Faint groups open on the same color tray. Nothing is saved. Tap a group, then a color, to recolor it. Tap that group again to drop it. Select words the app missed, then tap a color, to add them. Keep writes the set once. Clear throws the preview away. If nothing qualifies, the note quotes the verse and says why it was left alone.<br>
        Brown (Words requiring look up) offers every word and phrase in the KJV word list, and the tray lists each one with its meaning.</p>
        <p style="margin-bottom:1rem"><strong>KJV word list</strong><br>
        Menu → <strong>KJV word list</strong> (or Word Study in the sidebar). About 460 old words, words whose meaning has changed (meat, conversation, prevent), measures and money (cubit, talent, penny), worship words (ephod, heave offering) and sayings (gird up thy loins). Search a word or a meaning, filter by kind, <strong>Find in Bible</strong>, add <strong>My meaning</strong>, or <strong>Don’t suggest</strong> a word you already know. Your words are saved with Export study data.</p>
        <p style="margin-bottom:1rem"><strong>Phrase as a unit</strong><br>
        If you tap a word that belongs to a known phrase (meal offering, burnt offering, holy convocation), the phrase is treated first: one sense, then that phrase in this book, then in the loaded KJV.</p>
        <p style="margin-bottom:1rem"><strong>Then · Kind · Now</strong><br>
        On a verse tap <strong>Tools</strong> then <strong>Then-Now</strong>. You get Then / Kind / Now questions only. Close returns to the verse. Nothing is saved.</p>

        <p style="margin-bottom:1rem"><strong>Backup</strong><br>
        Menu → Export / Import study data.</p>

        <p style="margin-bottom:1rem"><strong>Check for update</strong><br>
        Menu → <strong>Check for update</strong>. Needs internet. Compares this device to <code>version.json</code> on the site.
        If the site is newer, Update now replaces app files only. Notes, highlights, and imported KJV stay on this device.
        <strong>Force refresh app</strong> is the iOS hammer: drops the service worker cache and reloads.</p>
        <p style="margin-bottom:0.5rem"><strong>Version</strong> ${APP_VERSION}</p>
      </div>
    </div>
  `);
  $('.close', overlay).onclick = () => closeOverlay(overlay);
}

function openAbout() {
  showOverlay(`
    <div class="panel">
      <button class="close" type="button">×</button>
      <h2>About – KJV Study v${APP_VERSION}</h2>
      <p style="line-height:1.65;margin-bottom:0.8rem">
        Strictly private, local-only Progressive Web App for personal Bible study.
        Designed for comfortable long sessions and deep color-index thematic study.
      </p>
      <p style="line-height:1.65;margin-bottom:0.8rem">
        <strong>Privacy:</strong> No accounts, no servers, no analytics, no sync.
        All Bible text you import, all highlights, notes, cross-references and
        Analyze learning data remain on this device only (IndexedDB).
      </p>
      <p style="line-height:1.65;margin-bottom:0.8rem">
        <strong>Text:</strong> Public-domain KJV. Genesis 1–2 is the first-run sample.
        Full OT and NT JSON files ship with the app. Use Books or Menu to load missing books.
        A lock screen password only hides the UI on this device; it is not encryption.
        Study data stays in this browser profile (IndexedDB). App updates replace files only.
      </p>
      <p style="line-height:1.65;margin-bottom:0.8rem">
        <strong>Context:</strong> Offline book purpose, key themes, chapter outline, and place in the story for the current chapter.<br><br>
        <strong>Research:</strong> Adam Clarke, Jamieson-Fausset-Brown (66 books), and Tyndale Open Study Notes
        (via the free bible.helloao.org API). Chapters are cached locally after first load.
        <strong>Theme</strong> tab is a workbench: scan loaded KJV, peek verses in place, then optionally copy a Grok prompt. It does not answer as Grok.
        <strong>Places</strong> tab loads Theographic places, then a full-screen zoomable OpenStreetMap with footnotes under the map.
      </p>
      <p style="line-height:1.65;margin-bottom:0.8rem">
        <strong>Install:</strong> On supported browsers (Chrome, Edge, Safari on iOS/iPadOS,
        Chromebook) use the browser’s “Add to Home Screen” / “Install app” option
        for a full-screen, offline-capable experience.
      </p>
      <p style="font-size:0.9em;color:var(--text-dim)">Version ${APP_VERSION} – personal data stays on device</p>
    </div>
  `).querySelector('.close').onclick = function () {
    closeOverlay(this.closest('.overlay'));
  };
}

// ---------- Start ----------
function boot() {
  init().catch(err => {
    const app = document.getElementById('app');
    if (app) app.innerHTML = '<pre style="color:#e57373;padding:1rem;white-space:pre-wrap">' + (err && err.stack ? err.stack : String(err)) + '</pre>';
  });
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
window.addEventListener('error', (e) => {
  const app = document.getElementById('app');
  if (app && app.textContent.includes('Loading')) {
    app.innerHTML = '<pre style="color:#e57373;padding:1rem;white-space:pre-wrap">ERROR: ' + e.message + '\n' + (e.error && e.error.stack || '') + '</pre>';
  }
});

// ---------- Chapter search + verse nav (inside verse Tools) ----------
let chapterSearchState = { term: '', matches: [] };
let chapterSearchScrollTop = null; // scroll position before the current search

function setupVerseNavDelegation() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    // Structure scope buttons inside verse Tools
    if (btn.hasAttribute('data-scope-label')) {
      const label = btn.getAttribute('data-scope-label');
      if (selectedStructureLabels.has(label)) selectedStructureLabels.delete(label);
      else selectedStructureLabels.add(label);
      updateStructureSidebar();
      clearStructJumpHits();
      updateSearchScopeUI();
      applyOutOfScopeDimming();
      const term = (chapterSearchState && chapterSearchState.term) || '';
      if (term && term.length >= 2) applyChapterSearch(term);
      return;
    }
    if (btn.hasAttribute('data-scope-all')) {
      selectedStructureLabels.clear();
      updateStructureSidebar();
      clearStructJumpHits();
      updateSearchScopeUI();
      applyOutOfScopeDimming();
      const term = (chapterSearchState && chapterSearchState.term) || '';
      if (term && term.length >= 2) applyChapterSearch(term, { skipJump: true });
      return;
    }
    if (btn.classList.contains('search-go')) {
      const row = btn.closest('.verse-nav-row');
      const input = row ? row.querySelector('.chapter-search') : null;
      const term = input ? input.value.trim() : '';
      // Sync all inputs
      document.querySelectorAll('.chapter-search').forEach((inp) => { inp.value = term; });
      hl.setActiveSearch(term, { from: 'Search in this chapter' });
      applyChapterSearch(term);
    } else if (btn.classList.contains('search-clear')) {
      hl.clearActiveSearch();
      document.querySelectorAll('.chapter-search').forEach((inp) => { inp.value = ''; });
      selectedStructureLabels.clear();
      updateStructureSidebar();
      clearStructJumpHits();
      chapterSearchScrollTop = null;
      applyChapterSearch('');
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.classList && e.target.classList.contains('chapter-search') && e.key === 'Enter') {
      e.preventDefault();
      const term = e.target.value.trim();
      document.querySelectorAll('.chapter-search').forEach((inp) => { inp.value = term; });
      hl.setActiveSearch(term, { from: 'Search in this chapter' });
      applyChapterSearch(term);
    }
  });
  document.addEventListener('change', (e) => {
    if (e.target.classList && e.target.classList.contains('nav-verse-select')) {
      const num = Number(e.target.value);
      if (num) {
        if (anchorColorKey && openVerseToolKeys.has(anchorColorKey)) {
          applyAnchorButtonColor(anchorColorKey, 'red');
        }
        jumpToVerseNum(num);
      }
    }
  });
}

function getChapterVerses() {
  const book = books.find(b => b.id === currentBookId);
  if (!book) return [];
  const ch = (book.chapters || []).find(c => Number(c.number) === Number(currentChapter));
  return ch ? (ch.verses || []) : [];
}

function verseElByNum(num) {
  const key = bible.verseKey(currentBookId, currentChapter, num);
  return document.getElementById('v-' + String(key).replace(/\./g, '-'));
}

function jumpToVerseNum(num) {
  const el = verseElByNum(num);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function updateVerseSelect(optionsNums) {
  // Group by structure letter for quick section density view
  const groups = [];
  let lastLabel = null;
  for (const n of optionsNums) {
    const sect = currentChapterStructure ? sectionForVerse(currentChapterStructure, n) : null;
    const label = sect ? sect.label : '';
    groups.push({ n, label, showLabel: label && label !== lastLabel });
    lastLabel = label;
  }
  const html = groups.map(g => {
    const prefix = g.showLabel ? (g.label + ' — ') : '    ';
    return '<option value="' + g.n + '">' + prefix + g.n + '</option>';
  }).join('');
  document.querySelectorAll('.nav-verse-select').forEach((sel) => {
    const current = sel.value;
    sel.innerHTML = html;
    if (optionsNums.includes(Number(current))) sel.value = current;
    else if (optionsNums.length) sel.value = String(optionsNums[0]);
  });
}

function updateSearchScopeUI() {
  const labels = Array.from(selectedStructureLabels);
  const isAll = !labels.length;
  const text = isAll ? 'Scope: All' : 'Scope: ' + labels.join(', ');
  document.querySelectorAll('.search-scope-label').forEach((el) => {
    el.textContent = text;
    el.classList.toggle('is-all', isAll);
    el.title = isAll ? 'Searching the whole chapter' : 'Searching only the selected section(s)';
  });
}

function applyOutOfScopeDimming() {
  const hasScope = selectedStructureLabels.size > 0 && currentChapterStructure;
  document.querySelectorAll('.verse').forEach((verse) => {
    if (!hasScope) {
      verse.classList.remove('out-of-scope');
      return;
    }
    const num = Number((verse.dataset.key || '').split('.').pop());
    if (num && !verseInSelectedSections(num)) verse.classList.add('out-of-scope');
    else verse.classList.remove('out-of-scope');
  });
}

function applyChapterSearch(term, opts) {
  opts = opts || {};
  const main = document.getElementById('main');
  // Clear no longer restores a previous scroll position
  // Clear previous highlights and marks
  document.querySelectorAll('.verse.search-hit').forEach(el => el.classList.remove('search-hit'));
  document.querySelectorAll('.verse.struct-jump-hit').forEach(el => el.classList.remove('struct-jump-hit'));
  document.querySelectorAll('.verse-text').forEach((el) => hl.unmarkElement(el));

  const prevTerm = chapterSearchState.term || '';
  const prevMatch = chapterSearchState.lastMatch || 0;
  const prevAnnounced = chapterSearchState.announced || '';
  chapterSearchState = { term: term || '', matches: [], lastMatch: prevTerm === term ? prevMatch : 0, announced: prevAnnounced };

  const allVerses = getChapterVerses().map(v => Number(v.number));

  if (!term || term.length < 2) {
    updateVerseSelect(allVerses);
    updateSearchScopeUI();
    applyOutOfScopeDimming();
    chapterSearchScrollTop = null;
    return;
  }

  // Same rules as Search: whole words, any order, "quotes" for a phrase, 40 = forty
  const matcher = bible.bibleMatcher(term);
  const matches = [];
  document.querySelectorAll('.verse').forEach((verse) => {
    const textEl = verse.querySelector('.verse-text');
    if (!textEl) return;
    const num = Number((verse.dataset.key || '').split('.').pop());
    if (num && !verseInSelectedSections(num)) return;
    if (hl.markElement(textEl, matcher) > 0) {
      verse.classList.add('search-hit');
      if (num) matches.push(num);
    }
  });

  chapterSearchState.matches = matches;
  updateSearchScopeUI();
  applyOutOfScopeDimming();
  if (matches.length) {
    updateVerseSelect(matches);
    if (!opts.skipJump) {
      // Jump to the next match at or after the current view, not always the first
      const main = document.getElementById('main');
      const viewTop = main ? main.scrollTop : 0;
      let target = matches[0];
      for (const n of matches) {
        const el = verseElByNum(n);
        if (el && el.offsetTop >= viewTop - 40) {
          target = n;
          break;
        }
      }
      // If we already landed on this match before, advance to the following one
      if (prevTerm === term && prevMatch && matches.includes(prevMatch)) {
        const idx = matches.indexOf(prevMatch);
        if (idx >= 0 && idx + 1 < matches.length) target = matches[idx + 1];
      }
      chapterSearchState.lastMatch = target;
      jumpToVerseNum(target);
    }
    const scopeLabel = selectedStructureLabels.size
      ? ' in ' + Array.from(selectedStructureLabels).join(', ')
      : '';
    if (opts.quiet && chapterSearchState.announced === term + '|' + currentBookId + '.' + currentChapter) return;
    chapterSearchState.announced = term + '|' + currentBookId + '.' + currentChapter;
    const carried = hl.getActiveSearch();
    const fromLabel = carried && carried.from && carried.from !== 'Search in this chapter' ? ' · from ' + carried.from : '';
    showAppStatus('“' + term + '” · ' + matches.length + ' here' + scopeLabel + fromLabel, 'ok');
  } else {
    updateVerseSelect([]);
    if (opts.quiet) return; // carried into a chapter without it: no nagging message
    const scope = selectedStructureLabels.size
      ? 'section ' + Array.from(selectedStructureLabels).join(', ')
      : 'this chapter';
    // Check if the term exists anywhere in the chapter
    let fullCount = 0;
    if (selectedStructureLabels.size) {
      document.querySelectorAll('.verse').forEach((verse) => {
        const textEl = verse.querySelector('.verse-text');
        if (!textEl) return;
        if (matcher.test(textEl.textContent || '')) fullCount++;
      });
    }
    if (fullCount > 0) {
      showAppStatus('No matches in ' + scope + '. ' + fullCount + ' in the chapter — tap All to search the whole chapter', 'ok');
    } else {
      showAppStatus('No matches for “' + term + '” in ' + scope, 'ok');
    }
  }
}


