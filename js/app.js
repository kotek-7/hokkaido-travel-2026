/* 北海道旅行しおり — 地図ジャーニー UI */
"use strict";

const $ = (sel, root = document) => root.querySelector(sel);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MEDIA_G = (typeof MEDIA !== "undefined" && MEDIA.gallery) || {};
const MEDIA_O = (typeof MEDIA !== "undefined" && MEDIA.ogp) || {};

const state = { ch: 0, step: 0, d2: "A", d3: "C", playing: false, timer: null };

// ---------- 状態の永続化(URLハッシュ + sessionStorage) ----------
// 資料集など別ページから戻ったときに、見ていた章・ルート・位置を復元する。
const STATE_KEY = "shiori-state";

function syncUrl() {
  const h = `#ch=${state.ch}&d2=${state.d2}&d3=${state.d3}&step=${state.step}`;
  if (location.hash !== h) history.replaceState(null, "", h);
  try { sessionStorage.setItem(STATE_KEY, h); } catch (_) { /* プライベートモード等 */ }
}

function restoreState() {
  let h = location.hash;
  if (!/ch=/.test(h)) {
    try { h = sessionStorage.getItem(STATE_KEY) || ""; } catch (_) { h = ""; }
  }
  const p = new URLSearchParams(h.replace(/^#/, ""));
  if (!p.has("ch")) return false;
  const ch = Number(p.get("ch"));
  if (![0, 1, 2, 3].includes(ch)) return false;
  const d2 = p.get("d2"), d3 = p.get("d3");
  if ([...TRIP.day2.variants, ...TRIP.day2.addons].some(v => v.id === d2)) state.d2 = d2;
  if (TRIP.day3.variants.some(v => v.id === d3)) state.d3 = d3;
  state.ch = ch;
  state.restoredStep = Math.max(0, Number(p.get("step")) || 0);
  return true;
}

// ---------- 写真ヘルパ ----------
function mainPhoto(spotId, w) {
  const spot = TRIP.spots[spotId];
  if (!spot || !spot.photo || !PHOTOS[spot.photo]) return null;
  const url = PHOTOS[spot.photo];
  return w ? url.replace(/width=\d+/, "width=" + w) : url;
}
function gallery(spotId) {
  const set = [];
  const main = mainPhoto(spotId);
  if (main) set.push(main);
  (MEDIA_G[spotId] || []).forEach(u => { if (!set.includes(u)) set.push(u); });
  return set;
}
function gmapLink(spot) {
  const q = encodeURIComponent(spot.name.replace(/[(（].*$/, "") + " " + spot.area);
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

// ---------- 行程データ ----------
function day2FullTimeline(sel) {
  const d = TRIP.day2;
  const addon = d.addons.find(a => a.id === sel);
  if (addon) {
    if (sel === "F" || sel === "G") return [...d.commonAM.slice(0, 2), ...addon.timeline, ...d.commonPM];
    return [...d.commonAM.slice(0, -1), ...addon.timeline, ...d.commonPM];
  }
  const v = d.variants.find(x => x.id === sel);
  return [...d.commonAM.slice(0, -1), ...v.timeline, ...d.commonPM];
}
function day2Plan(sel) { return TRIP.day2.variants.find(x => x.id === sel) || TRIP.day2.addons.find(a => a.id === sel); }
function day3Plan(sel) { return TRIP.day3.variants.find(x => x.id === sel); }

// 登別系(F/G/I)は空港到着まで自前の行程を持つため、共通PMのうち
// 「関空→京都」の末尾だけを連結する。支笏湖系(A〜E)は共通PM全体を連結。
const NOBORI_PLANS = ["F", "G", "I"];
function day3FullTimeline(id) {
  const base = day3Plan(id).timeline;
  if (NOBORI_PLANS.includes(id)) {
    const tail = TRIP.day3.commonPM.filter(e => ["kix", "kyoto-st"].includes(e.spot));
    return [...base, ...tail];
  }
  return [...base, ...TRIP.day3.commonPM];
}

function chapterEntries(ch) {
  if (ch === 1) return TRIP.day1.timeline;
  if (ch === 2) return day2FullTimeline(state.d2);
  if (ch === 3) return day3FullTimeline(state.d3);
  return [];
}

const CH_META = {
  1: { label: "1日目", date: "8/25(火)", lead: "京都から札幌へ。3人がそろい、北大とクラーク像を巡って小樽の夜景へ。" },
  2: { label: "2日目", date: "8/26(水)", lead: "朝市と六花亭のあと、選んだルートで羊蹄山麓を走り、洞爺湖の花火で締める。" },
  3: { label: "3日目", date: "8/27(木)", lead: "洞爺湖から登別の火山地獄か支笏湖ブルーへ。選んだ系統を回り、新千歳19:10発で京都へ帰る。" },
};

// タイムラインを「地図上の停車地(モーメント)」へ集約する
function buildMoments(entries) {
  const moments = [];
  let pending = [];
  entries.forEach(e => {
    const hasSpot = e.spot && TRIP.spots[e.spot];
    if (hasSpot) {
      const cur = moments[moments.length - 1];
      if (cur && cur.spot === e.spot) { cur.entries.push(e); return; }
      moments.push({ spot: e.spot, coord: TRIP.spots[e.spot].coord, entries: [...pending, e] });
      pending = [];
    } else {
      const cur = moments[moments.length - 1];
      if (cur) cur.entries.push(e); else pending.push(e);
    }
  });
  moments.forEach(m => {
    m.t = m.entries.find(e => e.spot === m.spot)?.t || m.entries[0].t;
    m.kind = m.entries.some(e => e.type === "highlight") ? "highlight"
      : m.entries.some(e => ["visit", "meal", "hotel", "flight"].includes(e.type)) ? (m.entries.find(e => e.type !== "move" && e.type !== "task")?.type || "move") : "move";
    m.name = TRIP.spots[m.spot].name;
  });
  return moments;
}

// ---------- 地図 ----------
const DAY_CLS = { 1: "d1", 2: "d2", 3: "d3" };
const DAY_COLOR = { 1: "#2f6db3", 2: "#0e7a6c", 3: "#a25b12" };
let map, routeLayer, carMarker, popupRef = null;
let moments = [];
let momentMarkers = [];

function initMap() {
  map = L.map("map", {
    zoomControl: false,
    scrollWheelZoom: false, // 標準実装はデバウンスで追従が悪いため自前実装に置き換える
    zoomSnap: 0,            // 連続ズームを許可
    zoomDelta: 0.5,         // ボタン/キー1回のズーム量
  });
  L.control.zoom({ position: "bottomright" }).addTo(map);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 22,        // ここまでズーム操作を許可(19超は拡大表示)
    maxNativeZoom: 19,  // OSMタイルの実データ上限
    keepBuffer: 4,
    attribution: "&copy; OpenStreetMap contributors | 写真: Wikimedia Commons",
  }).addTo(map);
  routeLayer = L.layerGroup().addTo(map);
  map.setView([43.0, 141.0], 8);
  setupSmoothWheelZoom();
}

// ホイールに即時追従する連続ズーム(1ノッチ ≈ 0.55段)。
// setView系のハードリセットはタイルを全破棄して灰色になるため、
// moveStart〜move〜moveEnd の移動としてズームする。これにより
// ロード済みタイルはCSS拡大で表示され続け、新しいタイルが並行ロードされる。
function setupSmoothWheelZoom() {
  const el = map.getContainer();
  let active = false, curZoom = 0, goalZoom = 0, zoomPoint = null, endTimer = null;

  const centerForZoomAround = (containerPoint, zoom) => {
    const scale = map.getZoomScale(zoom, map.getZoom());
    const viewHalf = map.getSize().divideBy(2);
    const offset = containerPoint.subtract(viewHalf).multiplyBy(1 - 1 / scale);
    return map.containerPointToLatLng(viewHalf.add(offset));
  };

  const step = () => {
    if (!active) return;
    curZoom += (goalZoom - curZoom) * 0.35;
    if (Math.abs(goalZoom - curZoom) < 0.005) curZoom = goalZoom;
    map._move(centerForZoomAround(zoomPoint, curZoom), curZoom);
    requestAnimationFrame(step);
  };

  const finish = () => {
    if (!active) return;
    active = false;
    map._move(centerForZoomAround(zoomPoint, goalZoom), goalZoom);
    map._moveEnd(true);
  };

  el.addEventListener("wheel", e => {
    e.preventDefault();
    const px = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; // 行スクロール環境をピクセル換算
    if (!active) { curZoom = map.getZoom(); goalZoom = curZoom; }
    goalZoom = Math.max(map.getMinZoom(),
      Math.min(map.getMaxZoom(), goalZoom - px / 190));
    const rect = el.getBoundingClientRect();
    zoomPoint = L.point(e.clientX - rect.left, e.clientY - rect.top);
    if (!active) {
      active = true;
      map._stop();
      map._moveStart(true, false);
      requestAnimationFrame(step);
    }
    clearTimeout(endTimer);
    endTimer = setTimeout(finish, 180);
  }, { passive: false });
}

function hokkaidoBounds(ms) {
  const pts = ms.filter(m => !["kix", "kyoto-st"].includes(m.spot)).map(m => m.coord);
  return pts.length ? L.latLngBounds(pts) : null;
}

// 画面上のUI(左パネル/上部バー)を避ける fitBounds 用の余白
function fitPadding() {
  const narrow = window.matchMedia("(max-width: 900px)").matches;
  return narrow
    ? { paddingTopLeft: L.point(20, 70), paddingBottomRight: L.point(20, 80) }
    : { paddingTopLeft: L.point(340, 60), paddingBottomRight: L.point(30, 30) };
}

function markerIcon(cls, label, size) {
  const s = size || 26;
  return L.divIcon({
    className: "", iconSize: [s, s], iconAnchor: [s / 2, s / 2],
    html: `<div class="stop-marker ${cls}">${label ?? ""}</div>`,
  });
}

// ---------- 章の描画 ----------
function renderChapter() {
  routeLayer.clearLayers();
  momentMarkers = [];
  carMarker = null;
  if (popupRef) { map.closePopup(popupRef); popupRef = null; }

  if (state.ch === 0) { renderOverviewChapter(); return; }

  moments = buildMoments(chapterEntries(state.ch));
  const cls = DAY_CLS[state.ch];
  const color = DAY_COLOR[state.ch];
  const coords = moments.map(m => m.coord);

  L.polyline(coords, { color: "#7d8f8b", weight: 2, dashArray: "5 7", opacity: .8 }).addTo(routeLayer);
  state.traveled = L.polyline([], { color, weight: 4, opacity: .9 }).addTo(routeLayer);

  moments.forEach((m, i) => {
    const mk = L.marker(m.coord, { icon: markerIcon(cls, i + 1), zIndexOffset: 100 }).addTo(routeLayer);
    mk.bindTooltip(`${esc(m.t)} ${esc(m.name)}`, { direction: "top", offset: [0, -12] });
    mk.on("click", () => goToStep(i, true));
    momentMarkers.push(mk);
  });

  carMarker = L.marker(moments[0].coord, {
    icon: L.divIcon({ className: "", html: '<div class="car-marker">🚗</div>', iconSize: [26, 26], iconAnchor: [13, 13] }),
    zIndexOffset: 500,
  }).addTo(routeLayer);

  const b = hokkaidoBounds(moments);
  if (b) map.fitBounds(b.pad(0.18), fitPadding());

  renderPanel();
  renderRoutePill();
  state.step = Math.min(state.step, moments.length - 1);
  setTimeout(() => goToStep(state.step, false), 350);
}

// 全体章: 3日分の経路を色分け表示
function renderOverviewChapter() {
  moments = [];
  const days = [
    { ch: 1, entries: TRIP.day1.timeline },
    { ch: 2, entries: day2FullTimeline(state.d2) },
    { ch: 3, entries: day3FullTimeline(state.d3) },
  ];
  const all = [];
  days.forEach(d => {
    const ms = buildMoments(d.entries).filter(m => !["kix", "kyoto-st"].includes(m.spot));
    const coords = ms.map(m => m.coord);
    all.push(...coords);
    L.polyline(coords, { color: DAY_COLOR[d.ch], weight: 3, dashArray: "6 6", opacity: .75 }).addTo(routeLayer);
    ms.forEach(m => {
      const mk = L.marker(m.coord, { icon: markerIcon(DAY_CLS[d.ch], "", 14) }).addTo(routeLayer);
      mk.bindTooltip(`${d.ch}日目 ${esc(m.t)} ${esc(m.name)}`, { direction: "top", offset: [0, -8] });
      mk.on("click", () => openSheet(m.spot));
    });
  });
  if (all.length) map.fitBounds(L.latLngBounds(all).pad(0.1), fitPadding());
  renderOverviewPanel();
  renderRoutePill();
}

// ---------- 左パネル(行程タイムライン) ----------
function entryLine(e) {
  const cost = e.cost ? `<span class="tl-cost">${esc(e.cost)}</span>` : "";
  const note = e.note ? `<span class="tl-note">${esc(e.note)}</span>` : "";
  return `<div class="tl-entry type-${e.type || "visit"}">
    <span class="tl-time">${esc(e.t)}</span>
    <span class="tl-txt">${esc(e.title)}${cost}${note}</span>
  </div>`;
}

function renderPanel() {
  const meta = CH_META[state.ch];
  $("#panel-title").innerHTML = `
    <div class="pt-day">${esc(meta.label)} <small>${esc(meta.date)}</small></div>
    <div class="pt-lead">${esc(meta.lead)}</div>`;
  $("#panel-body").innerHTML = moments.map((m, i) => `
    <div class="tl-moment kind-${m.kind}" data-step="${i}">
      <div class="tl-head">
        <span class="tl-no">${i + 1}</span>
        <span class="tl-name">${esc(m.name)}</span>
        <span class="tl-t">${esc(m.t)}</span>
      </div>
      <div class="tl-entries">${m.entries.map(entryLine).join("")}</div>
    </div>`).join("");
}

function renderOverviewPanel() {
  $("#panel-title").innerHTML = `
    <div class="pt-day">旅の全体像 <small>2泊3日</small></div>
    <div class="pt-lead">3日分の動線を一枚の地図に重ねています。日を選ぶと行程を順にたどれます。</div>`;
  const days = [
    { ch: 1, spot: "otaru-canal", meta: CH_META[1] },
    { ch: 2, spot: "silo", meta: CH_META[2] },
    { ch: 3, spot: "shikotsu", meta: CH_META[3] },
  ];
  $("#panel-body").innerHTML = days.map(d => {
    const th = mainPhoto(d.spot, 400);
    return `<div class="day-card" data-ch-jump="${d.ch}">
      <div class="dc-ph">${th ? `<img src="${esc(th)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</div>
      <div class="dc-txt"><b class="dc-b ${DAY_CLS[d.ch]}">${esc(d.meta.label)} ${esc(d.meta.date)}</b>${esc(d.meta.lead)}</div>
    </div>`;
  }).join("") + `
    <a class="day-card lib-card" href="docs.html">
      <div class="dc-txt"><b class="dc-b">📚 資料集</b>宿16候補・食事30候補・ルート比較・予算——旅の意思決定資料を別ページに整理しています。</div>
    </a>`;
}

function highlightPanel() {
  document.querySelectorAll(".tl-moment").forEach(el => {
    const on = Number(el.dataset.step) === state.step;
    el.classList.toggle("current", on);
    if (on) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
}

// ---------- ステップ移動・アニメーション ----------
function stepZoom(i) {
  if (i === 0) return 12;
  const d = map.distance(moments[i - 1].coord, moments[i].coord);
  return d > 60000 ? 9.5 : d > 25000 ? 10.5 : d > 8000 ? 12 : 13.5;
}

let carAnim = null;
function animateCar(from, to, dur, done) {
  if (carAnim) cancelAnimationFrame(carAnim);
  const t0 = performance.now();
  const step = now => {
    const p = Math.min(1, (now - t0) / dur);
    const ease = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    carMarker.setLatLng([
      from[0] + (to[0] - from[0]) * ease,
      from[1] + (to[1] - from[1]) * ease,
    ]);
    if (p < 1) carAnim = requestAnimationFrame(step);
    else { carAnim = null; done && done(); }
  };
  carAnim = requestAnimationFrame(step);
}

function goToStep(i, animate) {
  if (state.ch === 0 || !moments.length) return;
  const prev = state.step;
  state.step = Math.max(0, Math.min(i, moments.length - 1));
  const m = moments[state.step];

  state.traveled.setLatLngs(moments.slice(0, state.step + 1).map(x => x.coord));
  momentMarkers.forEach((mk, j) => {
    const cls = DAY_CLS[state.ch] + (j < state.step ? " done" : j === state.step ? " current" : "");
    mk.setIcon(markerIcon(cls, j + 1));
  });

  const showPopup = () => showMomentPopup(m);
  if (animate && prev !== state.step && Math.abs(prev - state.step) === 1 && carMarker) {
    map.flyTo(m.coord, stepZoom(state.step), { duration: 1.1 });
    animateCar(moments[prev].coord, m.coord, 1100, showPopup);
  } else {
    if (carMarker) carMarker.setLatLng(m.coord);
    if (animate) { map.flyTo(m.coord, stepZoom(state.step), { duration: .9 }); setTimeout(showPopup, 950); }
    else { map.setView(m.coord, stepZoom(state.step)); showPopup(); }
  }
  highlightPanel();
  syncUrl();
}

// ポップアップ: 場所の概要と魅力(時間割は左パネルへ)
function showMomentPopup(m) {
  const spot = TRIP.spots[m.spot];
  const url = mainPhoto(m.spot, 500);
  const chips = (spot.info || []).slice(0, 2).map(([k, v]) =>
    `<span class="pop-chip"><b>${esc(k)}</b> ${esc(v)}</span>`).join("");
  const html = `
    ${url ? `<div class="pop-ph"><img src="${esc(url)}" alt="" onerror="this.parentNode.style.display='none'">
      <span class="pop-time">${esc(m.t)}</span></div>` : ""}
    <div class="pop-body">
      <h3>${esc(m.name)}</h3>
      <p class="pop-blurb">${esc(spot.blurb || spot.desc)}</p>
      ${chips ? `<div class="pop-chips">${chips}</div>` : ""}
      <button class="pop-more" data-open-spot="${m.spot}">この場所を詳しく ▸</button>
    </div>`;
  const narrow = window.matchMedia("(max-width: 900px)").matches;
  popupRef = L.popup({
    className: "step-pop", closeButton: true, maxWidth: 290, minWidth: 272,
    autoPanPaddingTopLeft: narrow ? L.point(12, 118) : L.point(356, 92),
    autoPanPaddingBottomRight: narrow ? L.point(12, 76) : L.point(60, 40),
    offset: [0, -8],
  }).setLatLng(m.coord).setContent(html).openOn(map);
}

// ---------- 再生 ----------
function setPlaying(on) {
  state.playing = on;
  $("#btn-play").textContent = on ? "⏸ 停止" : "▶ 再生";
  $("#btn-play").classList.toggle("playing", on);
  clearTimeout(state.timer);
  if (on) tickPlay();
}
function tickPlay() {
  if (!state.playing) return;
  if (state.ch === 0) { switchChapter(1); state.step = 0; }
  else if (state.step >= moments.length - 1) {
    if (state.ch < 3) { switchChapter(state.ch + 1); state.step = 0; }
    else { setPlaying(false); return; }
  } else {
    goToStep(state.step + 1, true);
  }
  state.timer = setTimeout(tickPlay, 3400);
}

// ---------- 章切替 ----------
function switchChapter(ch) {
  state.ch = ch;
  state.step = 0;
  document.querySelectorAll(".ch").forEach(b => b.classList.toggle("active", Number(b.dataset.ch) === ch));
  if (ch === 2 || ch === 3) {
    if (!$("#route-panel").classList.contains("hidden")) renderRoutePanel();
  } else closeRoutePanel();
  renderChapter();
  syncUrl();
}

// ---------- ルート選択 ----------
function renderRoutePill() {
  const pill = $("#route-pill");
  if (state.ch === 2) {
    const p = day2Plan(state.d2);
    pill.innerHTML = `<span class="rp-label">2日目ルート</span>${p.id}案 ${esc(p.name)} ▾`;
    pill.classList.remove("hidden");
  } else if (state.ch === 3) {
    const p = day3Plan(state.d3);
    pill.innerHTML = `<span class="rp-label">支笏湖の過ごし方</span>${p.id}案 ${esc(p.name)} ▾`;
    pill.classList.remove("hidden");
  } else pill.classList.add("hidden");
}

// ---------- ルート選択パネル ----------
// 地図を見ながら案を切り替える。クリックで即適用、ホバーで経路プレビュー。
let previewLayer = null;

function variantCoords(ch, id) {
  const entries = ch === 2
    ? day2FullTimeline(id)
    : day3FullTimeline(id);
  return buildMoments(entries)
    .filter(m => !["kix", "kyoto-st"].includes(m.spot))
    .map(m => m.coord);
}

function showPreview(ch, id) {
  clearPreview();
  if ((ch === 2 && id === state.d2) || (ch === 3 && id === state.d3)) return;
  previewLayer = L.polyline(variantCoords(ch, id), {
    color: "#5a4fb3", weight: 3.5, dashArray: "2 8", opacity: .85,
  }).addTo(map);
}
function clearPreview() {
  if (previewLayer) { map.removeLayer(previewLayer); previewLayer = null; }
}

function rpOption(id, star, name, facts, picked, attr, title) {
  return `<button class="rp-opt ${picked ? "sel" : ""}" ${attr}="${id}" ${title ? `title="${esc(title)}"` : ""}>
    <span class="rp-id">${id}</span>
    <span class="rp-main">
      <span class="rp-name">${esc(name)}${star ? ' <span class="star">★</span>' : ""}</span>
      <span class="rp-facts">${facts}</span>
    </span>
    <span class="rp-check">${picked ? "✓" : ""}</span>
  </button>`;
}

function renderRoutePanel() {
  const body = $("#rp-body");
  if (state.ch === 2) {
    const sel = day2Plan(state.d2);
    const isAddon = !!TRIP.day2.addons.find(a => a.id === state.d2);
    $("#rp-title").textContent = "2日目のルートを選ぶ";
    body.innerHTML = `
      <p class="rp-lead">朝の小樽と夜の洞爺湖は共通。「10:35小樽発〜夕方の宿着」だけが変わります。案に触れると経路をプレビュー、クリックで切替。</p>
      <div class="rp-selected">
        <b>${sel.id}案 ${esc(sel.name)}</b>
        <p>${esc(sel.desc)}</p>
        ${isAddon ? `<p class="rp-omit">省略・短縮: ${esc(sel.omit)}</p>` : ""}
      </div>
      <div class="rp-group">基本5案 — 走る道の性格で選ぶ</div>
      ${TRIP.day2.variants.map(v => rpOption(
        v.id, v.badge === "本命", v.name,
        `宿着 <b>${esc(v.arrive)}</b> · ${v.extraCost ? "+" + v.extraCost.toLocaleString() + "円" : "追加費用なし"} · ${esc(v.badge)}`,
        state.d2 === v.id, "data-pick-d2")).join("")}
      <div class="rp-group">目玉スポット追加5案 — A案に90分級を1つ足す</div>
      ${TRIP.day2.addons.map(a => rpOption(
        a.id, (a.eval || "").startsWith("総合本命"), a.name.replace(/を追加$/, ""),
        `宿着 <b>${esc(a.arrive)}</b> · +${esc(a.cost3)}`,
        state.d2 === a.id, "data-pick-d2", `省略: ${a.omit}`)).join("")}
      <div class="rp-foot">
        <a href="docs.html#day2">📊 比較マトリクスで精密に見る</a>
        <a href="docs.html#alerts">⚠ 定休日・休業アラート</a>
      </div>`;
  } else if (state.ch === 3) {
    const selRow = TRIP.day3.compareRows.find(r => r.id === state.d3);
    $("#rp-title").textContent = "3日目のルートを選ぶ";
    const rowHtml = r => rpOption(
      r.id, ["F", "C"].includes(r.id), day3Plan(r.id).name.replace(/[(（].*$/, ""),
      `宿発 <b>${esc(r.dep)}</b> · ${esc(r.cost.replace(/[+＋].*$/, ""))} · 予約${esc(r.resv)}`,
      state.d3 === r.id, "data-pick-d3");
    const nobori = TRIP.day3.compareRows.filter(r => r.group === "登別系");
    const shikotsu = TRIP.day3.compareRows.filter(r => r.group === "支笏湖系");
    body.innerHTML = `
      <p class="rp-lead">3日目は行き先の系統が2つ。参考動画をもとに登別の火山地獄をめぐる案(F・G・I)と、支笏湖に集中する案(A〜E)。案に触れると経路をプレビュー。</p>
      <div class="rp-selected">
        <b>${selRow.id}案 ${esc(day3Plan(state.d3).name)}</b>
        <p>${esc(selRow.eval)}</p>
      </div>
      <div class="rp-group">登別系 — オロフレ峠→登別→苫小牧→支笏湖と大周遊 <span class="rp-new">NEW</span></div>
      ${nobori.map(rowHtml).join("")}
      <div class="rp-group">支笏湖系 — 支笏湖に集中する</div>
      ${shikotsu.map(rowHtml).join("")}
      <div class="rp-foot">
        <a href="docs.html#day3">📊 8案の費用・条件くらべ</a>
        <a href="https://www.youtube.com/watch?v=bzMvvdEWbKg" target="_blank" rel="noopener">▶ 参考動画(登別ドライブVlog)</a>
      </div>`;
  }
}

function openRoutePanel() {
  renderRoutePanel();
  $("#route-panel").classList.remove("hidden");
}
function closeRoutePanel() {
  clearPreview();
  $("#route-panel").classList.add("hidden");
}
function toggleRoutePanel() {
  $("#route-panel").classList.contains("hidden") ? openRoutePanel() : closeRoutePanel();
}

// ---------- スポット詳細シート ----------
const APPEARS = (() => {
  const idx = {};
  const add = (sid, label) => { if (sid) { (idx[sid] = idx[sid] || []).includes(label) || idx[sid].push(label); } };
  TRIP.day1.timeline.forEach(e => add(e.spot, `1日目 ${e.t}`));
  TRIP.day2.commonAM.forEach(e => add(e.spot, `2日目共通 ${e.t}`));
  TRIP.day2.commonPM.forEach(e => add(e.spot, `2日目共通 ${e.t}`));
  TRIP.day2.variants.forEach(v => v.timeline.forEach(e => add(e.spot, `2日目${v.id}案 ${e.t}`)));
  TRIP.day2.addons.forEach(v => v.timeline.forEach(e => add(e.spot, `2日目${v.id}案 ${e.t}`)));
  TRIP.day3.variants.forEach(v => v.timeline.forEach(e => add(e.spot, `3日目${v.id}案 ${e.t}`)));
  TRIP.day3.commonPM.forEach(e => add(e.spot, `3日目共通 ${e.t}`));
  return idx;
})();

// スポット → 関連する資料集セクション
const SPOT_LIB = {
  "sankaku": [["三角市場の食堂くらべ", "meals"], ["駐車場一覧", "parking"]],
  "otaru-canal": [["小樽の宿8候補", "hotels"], ["小樽の夕食候補", "meals"]],
  "clark-shokudo": [["札幌昼食の候補", "meals"]],
  "muranoakari": [["ドライブ昼食の候補", "meals"]],
  "view-plaza": [["ドライブ昼食の候補", "meals"]],
  "toya-onsen": [["洞爺湖の宿8候補", "hotels"], ["洞爺湖の夕食候補", "meals"]],
  "shikotsu": [["3日目8案の比較", "day3"], ["支笏湖昼食の候補", "meals"]],
  "shikotsu-vc": [["3日目8案の比較", "day3"]],
  "jigokudani": [["3日目8案の比較", "day3"]],
  "oyunuma": [["3日目8案の比較", "day3"]],
  "orofure": [["3日目8案の比較", "day3"]],
  "kuttara": [["3日目8案の比較", "day3"]],
  "marutoma": [["3日目8案の比較", "day3"]],
  "eniwa-keikoku": [["3日目8案の比較", "day3"]],
  "ecorin": [["3日目8案の比較", "day3"]],
  "usuzan": [["2日目追加案の比較", "day2"]],
  "otaru-museum": [["2日目追加案の比較", "day2"]],
  "aquarium": [["2日目追加案の比較", "day2"]],
  "toya-cruise": [["2日目追加案の比較", "day2"]],
  "toya-vc": [["2日目追加案の比較", "day2"]],
  "cts": [["航空便・アクセス", "flights"], ["持ち物チェック", "packing"]],
  "kix": [["航空便・アクセス", "flights"]],
};

function linkCard(label, href) {
  const o = MEDIA_O[href] || {};
  const host = (href.match(/^https?:\/\/([^/]+)/) || [])[1] || "";
  const img = o.i
    ? `<div class="lc-img" style="background-image:url('${esc(o.i)}')"></div>`
    : `<div class="lc-img"><img src="https://www.google.com/s2/favicons?domain=${esc(host)}&sz=32" alt="" onerror="this.remove()"></div>`;
  return `<a class="linkcard" href="${esc(href)}" target="_blank" rel="noopener">
    ${img}
    <div class="lc-txt">
      <div class="lc-t">${esc(o.t || label)}</div>
      ${o.d ? `<div class="lc-d">${esc(o.d)}</div>` : ""}
      <div class="lc-host">${esc(host)}</div>
    </div></a>`;
}

function openSheet(spotId) {
  const spot = TRIP.spots[spotId];
  if (!spot) return;
  const imgs = gallery(spotId);
  const hero = imgs[0];
  const thumbs = imgs.length > 1
    ? `<div class="sheet-thumbs">${imgs.map((u, i) =>
        `<img src="${esc(u)}" class="${i === 0 ? "sel" : ""}" data-hero="${esc(u)}" loading="lazy" alt="" onerror="this.remove()">`).join("")}</div>`
    : "";
  const info = (spot.info || []).map(([k, v]) => `<div class="row"><b>${esc(k)}</b><span>${esc(v)}</span></div>`).join("");
  const rel = SPOT_LIB[spotId] || [];
  const appears = APPEARS[spotId] || [];
  $("#sheet-body").innerHTML = `
    <div class="sheet-hero">${hero ? `<img id="sheet-hero-img" src="${esc(hero)}" alt="${esc(spot.name)}" onerror="this.remove()">
      <span class="credit">写真: Wikimedia Commons</span>` : ""}</div>
    ${thumbs}
    <div class="sheet-inner">
      <h2>${esc(spot.name)}</h2>
      <div class="sheet-area">${esc(spot.area)}</div>
      <p class="sheet-desc">${esc(spot.desc)}</p>
      ${spot.deep ? `<p class="sheet-deep">💡 ${esc(spot.deep)}</p>` : ""}
      ${info ? `<div class="sheet-info">${info}</div>` : ""}
      <div class="sheet-h">外部リンク</div>
      ${(spot.links || []).map(([l, h]) => linkCard(l, h)).join("")}
      ${linkCard("📍 Googleマップで開く", gmapLink(spot))}
      ${rel.length ? `<div class="sheet-h">関連資料</div>
        <div class="chips">${rel.map(([l, sec]) => `<a class="chip link" href="docs.html#${sec}">📚 ${esc(l)}</a>`).join("")}</div>` : ""}
      ${appears.length ? `<div class="sheet-h">登場する場面</div>
        <div class="chips">${appears.map(a => `<span class="chip">${esc(a)}</span>`).join("")}</div>` : ""}
    </div>`;
  $("#sheet").classList.remove("hidden");
  $("#sheet").scrollTop = 0;
}

// ---------- イントロ ----------
function renderIntro() {
  const days = [
    { ch: 1, spot: "otaru-canal", b: "1日目 8/25(火)", d: "札幌合流 → 北大 → クラーク像 → 小樽夜景" },
    { ch: 2, spot: "silo", b: "2日目 8/26(水)", d: "海鮮朝食 → 六花亭 → 羊蹄山麓ドライブ → 洞爺湖花火" },
    { ch: 3, spot: "shikotsu", b: "3日目 8/27(木)", d: "支笏湖アウトドア → 19:10発で帰京" },
  ];
  $("#intro-days").innerHTML = days.map(d => {
    const url = mainPhoto(d.spot, 500);
    return `<div class="intro-day" style="${url ? `background-image:url('${esc(url)}')` : ""}" data-intro-ch="${d.ch}">
      <div class="id-shade"></div>
      <div class="id-txt"><b>${esc(d.b)}</b>${esc(d.d)}</div>
    </div>`;
  }).join("");
}

// ---------- イベント ----------
document.addEventListener("click", e => {
  const t = e.target;
  const chBtn = t.closest(".ch");
  if (chBtn) { setPlaying(false); switchChapter(Number(chBtn.dataset.ch)); return; }
  const chJump = t.closest("[data-ch-jump]");
  if (chJump) { setPlaying(false); switchChapter(Number(chJump.dataset.chJump)); return; }
  const mo = t.closest(".tl-moment");
  if (mo) { setPlaying(false); goToStep(Number(mo.dataset.step), true); return; }
  const os = t.closest("[data-open-spot]");
  if (os) { openSheet(os.dataset.openSpot); return; }
  if (t.closest("[data-sheet-close]")) { $("#sheet").classList.add("hidden"); return; }
  if (t.closest("[data-rp-close]")) { closeRoutePanel(); return; }
  const p2 = t.closest("[data-pick-d2]");
  if (p2) {
    state.d2 = p2.dataset.pickD2; state.step = 0;
    clearPreview(); renderChapter(); renderRoutePanel();
    return;
  }
  const p3 = t.closest("[data-pick-d3]");
  if (p3) {
    state.d3 = p3.dataset.pickD3; state.step = 0;
    clearPreview(); renderChapter(); renderRoutePanel();
    return;
  }
  const th = t.closest(".sheet-thumbs img");
  if (th) {
    $("#sheet-hero-img") && ($("#sheet-hero-img").src = th.dataset.hero);
    document.querySelectorAll(".sheet-thumbs img").forEach(i => i.classList.toggle("sel", i === th));
    return;
  }
});

$("#btn-prev").addEventListener("click", () => { setPlaying(false); goToStep(state.step - 1, true); });
$("#btn-next").addEventListener("click", () => { setPlaying(false); goToStep(state.step + 1, true); });
$("#btn-play").addEventListener("click", () => setPlaying(!state.playing));
$("#route-pill").addEventListener("click", toggleRoutePanel);

// ホバーで経路プレビュー(タッチ環境ではクリック切替のみ)
$("#rp-body").addEventListener("mouseover", e => {
  const opt = e.target.closest(".rp-opt");
  if (!opt) return;
  if (opt.dataset.pickD2) showPreview(2, opt.dataset.pickD2);
  if (opt.dataset.pickD3) showPreview(3, opt.dataset.pickD3);
});
$("#rp-body").addEventListener("mouseout", e => {
  if (e.target.closest(".rp-opt")) clearPreview();
});
$("#panel-toggle").addEventListener("click", () => document.body.classList.toggle("panel-open"));
$("#intro-start").addEventListener("click", () => { $("#intro").remove(); switchChapter(1); });
document.addEventListener("click", e => {
  const d = e.target.closest("[data-intro-ch]");
  if (d) { $("#intro").remove(); switchChapter(Number(d.dataset.introCh)); }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    $("#sheet").classList.add("hidden");
    closeRoutePanel();
  }
  if (e.key === "ArrowRight") { setPlaying(false); goToStep(state.step + 1, true); }
  if (e.key === "ArrowLeft") { setPlaying(false); goToStep(state.step - 1, true); }
});

// ---------- 起動 ----------
initMap();
renderIntro();
// モバイルでは行程パネルを最初から開いておく
if (window.matchMedia("(max-width: 900px)").matches) document.body.classList.add("panel-open");
if (restoreState()) {
  // 続きから再開: イントロは出さない
  $("#intro")?.remove();
  switchChapter(state.ch);
  state.step = state.restoredStep; // renderChapter 内の遅延 goToStep がこの値を拾う
} else {
  switchChapter(0);
}
