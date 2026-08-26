/* 資料集ページ */
"use strict";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MEDIA_O = (typeof MEDIA !== "undefined" && MEDIA.ogp) || {};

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

const T = TRIP;
const SECTIONS = [];

function sec(id, title, lead, body) {
  SECTIONS.push({ id, title });
  return `<section id="${id}">
    <h2>${esc(title)}</h2>
    ${lead ? `<p class="lead">${esc(lead)}</p>` : ""}
    ${body}
  </section>`;
}

// ---------- 各セクション ----------
const conclusionSec = sec("conclusion", "結論 — 迷ったらこの組み合わせ",
  "候補を比較検討した結果の「予算最優先の本命」。個別の根拠は以降の各セクションにあります。", `
  <div class="tbl-wrap"><table class="tbl">
    <tr><th>項目</th><th>推奨</th></tr>
    ${T.conclusion.rows.map(r => `<tr><td class="nw">${esc(r.item)}</td><td>${esc(r.rec)}</td></tr>`).join("")}
  </table></div>
  <h3>宿を押さえる手順</h3>
  <ol class="steps">${T.conclusion.bookingOrder.map(s => `<li>${esc(s)}</li>`).join("")}</ol>
  <div class="callout gold">宿泊料金は日々変動するため、本資料の金額は「3名1室で予約する際の狙い目上限」。検索画面でこの上限を超えた宿は飛ばし、キャンセル無料プランから先に確保する。</div>`);

const flightsSec = sec("flights", "航空便とアクセス",
  "航空券は購入前提の確定扱い。帰路は空港→関空→京都の乗り継ぎ時刻まで決めてあります。", `
  <div class="tbl-wrap"><table class="tbl">
    <tr><th>日</th><th>便</th><th>区間</th><th>時刻</th><th>人数</th><th>運賃</th></tr>
    ${T.flights.rows.map(f => `<tr><td>${esc(f.date)}</td><td>${esc(f.flight)}</td><td>${esc(f.route)}</td><td class="num">${esc(f.time)}</td><td>${esc(f.pax)}</td><td class="num">${esc(f.price)}</td></tr>`).join("")}
    <tr><td colspan="5"><b>合計</b></td><td class="num"><b>55,950円</b></td></tr>
  </table></div>
  <ul class="notes">${T.flights.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>
  <h3>帰路のリムジンバス(関空T2 → 京都駅八条口)</h3>
  <p>21:30関空着に対し、22:17発が本命(2,800円/人目安)。乗り遅れても2本の予備がある。</p>
  <div class="tbl-wrap"><table class="tbl slim">
    <tr><th>T2発</th><th>京都駅八条口着</th></tr>
    ${T.flights.returnBus.backup.map(b => `<tr><td class="num">${esc(b.dep)}</td><td class="num">${esc(b.arr)}</td></tr>`).join("")}
  </table></div>`);

const spotOrder = ["kenashi", "yoichi", "niki", "muranoakari", "view-plaza", "takahashi",
  "fukidashi", "yotei-park", "makkari-flower", "rusutsu", "ukimido", "lakehill", "silo"];
const matrixRows = spotOrder.map(sid => {
  const cells = T.day2.variants.map(v => {
    const hit = v.timeline.find(e => e.spot === sid);
    return hit ? `<td class="hit">${esc(hit.t)}</td>` : `<td class="miss">—</td>`;
  }).join("");
  return `<tr><td>${esc(T.spots[sid].name)}</td>${cells}</tr>`;
}).join("");

const day2Sec = sec("day2", "2日目 — ドライブルート10案の比較",
  "朝の小樽と夜の洞爺湖は全案共通。あいだの「10:35小樽発〜夕方の宿着」をどう走るかで、基本5案(A〜E)と大型スポット追加5案(F〜J)に分かれます。", `
  <h3>基本5案 — どこに寄るか一覧</h3>
  <div class="tbl-wrap"><table class="tbl matrix">
    <tr><th class="w160">立寄り先</th>${T.day2.variants.map(v => `<th>${v.id}案<br><small>${esc(v.badge)}</small></th>`).join("")}</tr>
    ${matrixRows}
    <tr><th>宿着</th>${T.day2.variants.map(v => `<td class="num"><b>${esc(v.arrive)}</b></td>`).join("")}</tr>
    <tr><th>追加費用(3名)</th>${T.day2.variants.map(v => `<td class="num">${v.extraCost ? "+" + v.extraCost.toLocaleString() + "円" : "—"}</td>`).join("")}</tr>
  </table></div>
  <div class="cards">
    ${T.day2.variants.map(v => `<div class="mini-card"><b>${v.id}案 ${esc(v.name)}</b><p>${esc(v.desc)}</p></div>`).join("")}
  </div>
  <h3>大型スポット追加5案(F〜J)</h3>
  <p>90分前後の目玉を1か所足す場合の再編成。短時間の立ち寄りを全部残すと宿着が18時を超えるため、各案で省略地点を決めてあります。</p>
  <div class="tbl-wrap"><table class="tbl">
    <tr><th>案</th><th>目玉スポット</th><th>現地所要</th><th>3名費用</th><th>宿着</th><th>省略・短縮</th><th>ひとこと</th></tr>
    ${T.day2.addons.map(a => `<tr ${a.id === "H" ? 'class="star"' : ""}><td><b>${a.id}</b></td>
      <td>${esc(T.spots[a.target].name)}</td><td>${esc(a.stay)}</td><td class="num">${esc(a.cost3)}</td>
      <td class="num">${esc(a.arrive)}</td><td>${esc(a.omit)}</td><td>${esc(a.eval)}</td></tr>`).join("")}
  </table></div>
  <h3>選び方の目安</h3>
  <div class="tbl-wrap"><table class="tbl slim">
    <tr><th>重視すること</th><th>選ぶ案</th></tr>
    ${T.day2.addonGuide.map(([a, b]) => `<tr><td>${esc(a)}</td><td><b>${esc(b)}</b></td></tr>`).join("")}
  </table></div>
  <h3>自分たちで組み替えるときの部品表</h3>
  <div class="tbl-wrap"><table class="tbl">
    <tr><th>候補</th><th>必要時間</th><th>差し替え相手</th><th>向く人</th></tr>
    ${T.day2.swapTable.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}
  </table></div>
  <div class="callout">${T.day2.swapRules.map(esc).join("。")}。</div>`);

const day3Row = r => `<tr ${["F", "C"].includes(r.id) ? 'class="star"' : ""}><td><b>${r.id}</b></td>
  <td>${esc(r.act)}</td><td class="num">${esc(r.cost)}</td><td>${esc(r.resv)}</td>
  <td>${esc(r.wet)}</td><td class="num"><b>${esc(r.dep)}</b></td><td>${esc(r.eval)}</td></tr>`;
const day3Sec = sec("day3", "3日目 — 8案の比較(登別系+支笏湖系)",
  "3日目は行き先の系統が2つに分かれます。参考動画をもとに登別の火山地獄をめぐる登別系(F・G・I)と、支笏湖に集中する支笏湖系(A〜E)。登別系は洞爺湖からオロフレ峠を越えて大きく東へ周遊します。", `
  <h3>登別系 — オロフレ峠→登別→苫小牧→支笏湖</h3>
  <p class="note">参考にしたドライブVlog: <a href="https://www.youtube.com/watch?v=bzMvvdEWbKg" target="_blank" rel="noopener">洞爺湖→登別→支笏湖(YouTube)</a></p>
  <div class="tbl-wrap"><table class="tbl">
    <tr><th>案</th><th>行うこと</th><th>3名費用</th><th>予約</th><th>濡れ</th><th>宿出発</th><th>ひとこと</th></tr>
    ${T.day3.compareRows.filter(r => r.group === "登別系").map(day3Row).join("")}
  </table></div>
  <h3>支笏湖系 — 支笏湖に集中する</h3>
  <div class="tbl-wrap"><table class="tbl">
    <tr><th>案</th><th>行うこと</th><th>3名費用</th><th>予約</th><th>濡れ</th><th>宿出発</th><th>ひとこと</th></tr>
    ${T.day3.compareRows.filter(r => r.group === "支笏湖系").map(day3Row).join("")}
  </table></div>
  <ul class="notes">${T.day3.compareNotes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>
  <h3>登別系の遅延時の切り方</h3>
  <ul class="notes">
    <li>押しはじめたら最初に倶多楽湖を省略(F・G)</li>
    <li>マルトマ食堂は行列次第。F=11:35 / G=12:30 / I=昼枠までに入店できなければ支笏湖方面で昼食に切替</li>
    <li>オロフレ峠は霧が出やすい。視界不良なら展望をあきらめ通過(I)</li>
    <li>支笏湖の水中遊覧船は強風欠航あり。欠航時は湖畔園地・ビジターセンターへ</li>
    <li>えこりん村「とまとの森」は16:00終了。到着後まず見学(F)</li>
    <li>いずれの案も新千歳を余裕をもって発てるよう、支笏湖は遅くとも15:55出発</li>
  </ul>
  <h3>費用差(C案基準・3名合計)</h3>
  <div class="tbl-wrap"><table class="tbl slim">
    <tr><th>案</th><th>3名合計</th><th>差</th></tr>
    ${T.budget.day3Deltas.map(r => `<tr ${r.id === "C" ? 'class="star"' : ""}><td>${esc(r.label)}</td><td class="num">${esc(r.cost)}</td><td class="num">${esc(r.diff)}</td></tr>`).join("")}
  </table></div>
  <div class="callout"><b>紋別岳登山を残す場合</b><br>${esc(T.day3.monbetsuNote)}</div>`);

const alertsSec = sec("alerts", "定休日・休業アラート",
  "旅程が火曜と水曜に当たるため、使えない店・施設があらかじめ分かっています。当日に空振りしないための確認済みリスト。", `
  <div class="callout warn"><ul>${T.day2.closedAlerts.map(a => `<li>${esc(a)}</li>`).join("")}</ul></div>
  <ul class="notes">
    <li>${esc(T.day2.artMuseumNote)}</li>
    <li>火曜定休のため小樽夕食から除外: とろり庵、群来膳など</li>
  </ul>`);

const hotelBlock = (h, hasOnsen) => `
  <div class="tbl-wrap"><table class="tbl">
    <tr><th>#</th><th>宿名</th><th>狙い目(3名)</th><th>駐車</th>${hasOnsen ? "<th>温泉</th>" : ""}<th>評価</th>${h.rows[0].fit !== undefined ? "<th>向くケース</th>" : ""}</tr>
    ${h.rows.map(r => `<tr ${r.star ? 'class="star"' : ""}><td class="num">${r.rank}</td><td><b>${esc(r.name)}</b></td>
      <td class="num">${esc(r.price)}</td><td>${esc(r.parking)}</td>${hasOnsen ? `<td>${esc(r.onsen || "")}</td>` : ""}
      <td>${esc(r.eval)}</td>${r.fit !== undefined ? `<td>${esc(r.fit)}</td>` : ""}</tr>`).join("")}
  </table></div>
  <div class="callout"><b>予約の判定基準</b><ul>${h.judgment.map(j => `<li>${esc(j)}</li>`).join("")}</ul></div>
  <h4>候補以外から自分で探す場合の条件</h4>
  <div class="tbl-wrap"><table class="tbl">
    <tr><th>条件</th><th>合格ライン</th><th>理由・破った場合の影響</th></tr>
    ${h.constraints.map(row => `<tr>${row.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}
  </table></div>
  <p class="note">${esc(h.areaNote)}</p>`;

const hotelsSec = sec("hotels", "宿泊 — 小樽8候補・洞爺湖8候補",
  "金額は3名1室・素泊まりの「狙い目上限」。★が本命。スケジュール上の制約(徒歩圏・チェックイン時刻・早朝出庫)も条件表にしてあります。", `
  <h3>小樽泊(8/25 火)</h3>${hotelBlock(T.hotels.otaru, false)}
  <h3>洞爺湖泊(8/26 水)</h3>${hotelBlock(T.hotels.toya, true)}`);

const mealsSec = sec("meals", "食事 — 6場面の候補",
  "★が本命。取り消し線は定休日にあたるため今回は使えない店(参考のため残置)。8/25は火曜、8/26は水曜です。", `
  ${T.meals.map(g => {
    const rows = g.rows.map(r => {
      const star = r[r.length - 1] === true;
      const cells = star ? r.slice(0, -1) : r;
      const ng = cells.some(c => String(c).includes("今回は不可"));
      return `<tr class="${star ? "star" : ""}${ng ? " ng" : ""}">${cells.map((c, i) =>
        `<td class="${ng && i === cells.length - 1 ? "keep" : ""}">${esc(c)}</td>`).join("")}</tr>`;
    }).join("");
    return `<h3>${esc(g.label)} <small>(${esc(g.count)})</small></h3>
      <div class="tbl-wrap"><table class="tbl"><tr>${g.cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr>${rows}</table></div>
      ${g.warn ? `<p class="note">${esc(g.warn)}</p>` : ""}`;
  }).join("")}`);

const maxV = Math.max(...T.budget.rows.map(r => r.std));
const budgetSec = sec("budget", "予算 — 3名合計の見積もり",
  "節約型と標準型の2本立て。バーの濃い緑が節約型、金色が標準型の金額です。", `
  ${T.budget.rows.map(r => `
    <div class="bar-row"><div>${esc(r.item)}</div>
      <div class="bar-track" title="${esc(r.note)}">
        <div class="bar-fill std" style="width:${r.std / maxV * 100}%"></div>
        <div class="bar-fill" style="width:${r.save / maxV * 100}%"></div></div>
      <div class="bar-val">${r.save.toLocaleString()}〜${r.std.toLocaleString()}円</div></div>`).join("")}
  <div class="bar-row total">
    <div><b>合計</b></div><div class="bar-note">${esc(T.budget.total.note)}</div>
    <div class="bar-val"><b>${T.budget.total.save.toLocaleString()}〜${T.budget.total.std.toLocaleString()}円</b></div></div>
  <div class="bar-row"><div><b>1人平均</b></div><div class="bar-note">${esc(T.budget.perPerson.note)}</div>
    <div class="bar-val"><b>${esc(T.budget.perPerson.save)}〜${esc(T.budget.perPerson.std)}</b></div></div>
  <h3>個人別の目安</h3>
  <p>共通費を3等分し、航空券と京都⇔関空だけ各自の実費とした場合。</p>
  <div class="tbl-wrap"><table class="tbl slim"><tr><th>人</th><th>節約型</th><th>標準型</th></tr>
    ${T.budget.perPersonDetail.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table></div>
  <h3>プラン選択で動く費用(3名)</h3>
  <div class="two-col">
    <div><h4>2日目の追加案</h4>
      <div class="tbl-wrap"><table class="tbl slim"><tr><th>案</th><th>追加費用</th></tr>
      ${T.budget.addonCosts.map(r => `<tr><td>${esc(r[0])}</td><td class="num">${esc(r[1])}</td></tr>`).join("")}</table></div></div>
    <div><h4>3日目の支笏湖案</h4>
      <div class="tbl-wrap"><table class="tbl slim"><tr><th>案</th><th>3名合計</th><th>差</th></tr>
      ${T.budget.day3Deltas.map(r => `<tr><td>${esc(r.label)}</td><td class="num">${esc(r.cost)}</td><td class="num">${esc(r.diff)}</td></tr>`).join("")}</table></div></div>
  </div>
  <h3>予算を絞るときの順番</h3>
  <ol class="steps">${T.budget.cutOrder.map(s => `<li>${esc(s)}</li>`).join("")}</ol>`);

const parkingSec = sec("parking", "駐車場一覧",
  "行程で使う駐車場を訪問順に。★は本命。", `
  <div class="tbl-wrap"><table class="tbl">
    <tr><th>場所</th><th>駐車場</th><th>料金目安</th><th>台数・条件</th><th>使い方</th></tr>
    ${T.parking.map(r => {
      const star = r[r.length - 1] === true;
      const cells = star ? r.slice(0, -1) : r;
      return `<tr ${star ? 'class="star"' : ""}>${cells.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`;
    }).join("")}
  </table></div>`);

const packingSec = sec("packing", "持ち物・レンタカー確認",
  "夏の北海道でも朝晩は冷えることがあり、雨具は全日程で携帯します。", `
  <h3>各自の持ち物</h3>
  <ul class="cols2">${T.packing.personal.map(p => `<li>${esc(p)}</li>`).join("")}</ul>
  <div class="callout">${esc(T.packing.personalNote)}</div>
  <h3>レンタカー受け取り時のチェック</h3>
  <ul>${T.packing.rentacar.map(p => `<li>${esc(p)}</li>`).join("")}</ul>`);

const checksSec = sec("checks", "直前チェックのスケジュール",
  "予約・天候・運行状況をいつ確認するかの期限表。", `
  <div class="tbl-wrap"><table class="tbl slim"><tr><th>期限</th><th>確認すること</th></tr>
    ${T.finalChecks.map(([a, c]) => `<tr><td class="num nw"><b>${esc(a)}</b></td><td>${esc(c)}</td></tr>`).join("")}</table></div>`);

const decisionsSec = sec("decisions", "検討の経緯 — 見つかった問題と直し方",
  "この旅程がなぜ今の形になったか。計画段階で洗い出した問題と、その解決の記録です。", `
  <div class="tbl-wrap"><table class="tbl"><tr><th>当初の懸念</th><th>解決</th></tr>
    ${T.decisions.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join("")}</table></div>`);

const dpSec = sec("dp", "ポケモンDP「聖地」の楽しみ方",
  "シンオウ地方のモデルとされる北海道。公式に明言されていない場所も多いため、「景観の連想」を楽しむスタンスで巡ります。", `
  <ul>${T.dp.points.map(p => `<li>${esc(p.label)}</li>`).join("")}</ul>
  <div class="callout">${esc(T.dp.tip)}</div>`);

const linksSec = sec("links", "参考リンク集",
  "計画の根拠にした公式情報源。カードはリンク先のOGP情報から生成しています。", `
  <div class="linkgrid">${T.refLinks.map(([l, h]) => linkCard(l, h)).join("")}</div>`);

// ---------- 描画 ----------
document.getElementById("doc-main").innerHTML =
  conclusionSec + flightsSec + day2Sec + day3Sec + alertsSec + hotelsSec +
  mealsSec + budgetSec + parkingSec + packingSec + checksSec + decisionsSec + dpSec + linksSec;

document.getElementById("toc").innerHTML = `
  <div class="toc-inner">
    <div class="toc-title">目次</div>
    ${SECTIONS.map(s => `<a href="#${s.id}">${esc(s.title)}</a>`).join("")}
  </div>`;

// 現在位置のハイライト
const tocLinks = [...document.querySelectorAll("#toc a")];
const obs = new IntersectionObserver(entries => {
  entries.forEach(en => {
    if (en.isIntersecting) {
      tocLinks.forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#" + en.target.id));
    }
  });
}, { rootMargin: "-20% 0px -70% 0px" });
document.querySelectorAll("#doc-main section").forEach(s => obs.observe(s));
