// Recent drops (trang Case) và Roll history (trang Collection) xem theo trang 5 lượt:
// lịch sử trống, số trang và nút mờ ở đầu / cuối, lượt mới khi ở trang 1 và khi ở trang khác (giữ trang + nhãn "New"),
// không lộ kết quả trước khi dải dừng, bấm dòng mở chi tiết, Clear data về trang 1, layout không tràn / không cuộn ở 320–1280px.
const { app, BrowserWindow } = require("electron");
const path = require("path");
const fs = require("fs");
const TMP = path.join(require("os").tmpdir(), "pokeroll-tests");
app.setPath("userData", path.join(TMP, "userdata-history-pages"));
const PAGE = path.join(__dirname, "..", "..", "index.html");
const SHOTS = path.join(TMP, "shots");
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, info = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? "  — " + info : ""}`); };

// Lịch sử giả: n lượt, mới nhất trước, id = 1..n (lượt mới nhất id n)
const TIERS = ["blue", "purple", "pink", "red", "gold"];
const fakeHistory = (n) => Array.from({ length: n }, (_, i) => ({ id: n - i, rarity: TIERS[i % 5], shiny: i === 2, t: 1760000000000 + (n - i) * 1000 }));

process.on("unhandledRejection", (e) => { console.log("FAIL  test crashed: " + e); app.exit(1); });
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1280, height: 900, show: false, webPreferences: { offscreen: true } });
  const errors = [];
  win.webContents.on("console-message", (e, level, msg) => {
    const lv = e.level !== undefined ? e.level : level, text = e.message !== undefined ? e.message : msg;
    if (lv === "error" || lv === 3) errors.push(text);
  });
  const js = (code) => win.webContents.executeJavaScript(code);
  const shot = async (name) => fs.writeFileSync(path.join(SHOTS, name), (await win.webContents.capturePage()).toPNG());
  const seed = async (history) => {
    await js(`localStorage.clear(); ${history ? `localStorage.setItem("pokeroll.history", ${JSON.stringify(JSON.stringify(history))})` : ""}`);
    await win.reload(); await sleep(500);
  };
  // Trạng thái một khung: list "#recent-row" / "#history-list", nav "#recent-pager" / "#history-pager"
  const read = (list, nav) => js(`(() => { const nav = document.querySelector("${nav}"), b = (w) => nav.querySelector('[data-go="' + w + '"]');
    return { ids: [...document.querySelectorAll("${list} [data-pokemon]")].map((x) => Number(x.dataset.pokemon)),
      empty: (document.querySelector("${list} .recent-empty, ${list} .hint") || {}).textContent || "",
      hidden: nav.hidden, info: nav.hidden ? "" : nav.querySelector(".pager-info").textContent,
      off: ["prev", "first", "last", "next"].filter((w) => b(w) && b(w).disabled).join(),
      fresh: Boolean(nav.querySelector(".pager-new")) && !nav.querySelector(".pager-new").hidden }; })()`);
  const recent = () => read("#recent-row", "#recent-pager");
  const hist = () => read("#history-list", "#history-pager");
  const go = (nav, where) => js(`document.querySelector('${nav} [data-go="${where}"]').click()`);
  const view = async (v) => { await js(`showView("${v}")`); await sleep(150); };
  // Mở hòm (Quick open) và đợi dải dừng (popup kết quả hiện ra), rồi đóng popup
  const quickOpen = async () => {
    await js(`document.getElementById("btn-quick").click()`);
    for (let i = 0; i < 50 && !(await js(`document.getElementById("result-modal").open`)); i++) await sleep(50);
    await js(`document.getElementById("result-modal").close()`); await sleep(100);
    return js(`state.history[0].id`);
  };
  const range = (a, b) => Array.from({ length: a - b + 1 }, (_, i) => a - i).join(); // a, a-1, …, b

  await win.loadFile(PAGE, { query: { nomotion: "1" } });

  // ---- 1. Lịch sử trống ----
  await seed(null);
  let r = await recent();
  check("Empty: Recent drops says \"No rolls yet\", page bar hidden", r.empty === "No rolls yet" && r.hidden && r.ids.length === 0, JSON.stringify(r));
  await view("collection");
  r = await hist();
  check("Empty: Roll history shows its hint, page bar hidden", r.empty.startsWith("No cases opened yet") && r.hidden && r.ids.length === 0, JSON.stringify(r));
  await view("case");

  // ---- 2. 23 lượt: 5 trang, 5 dòng mỗi trang, nút mờ ở đầu / cuối ----
  await seed(fakeHistory(23));
  r = await recent();
  check("Recent drops page 1: the 5 newest, \"Page 1 / 5\"", r.ids.join() === range(23, 19) && r.info === "Page 1 / 5" && !r.hidden, JSON.stringify(r));
  check("Page 1: ‹ Prev and « dimmed, » and Next › active", r.off === "prev,first", r.off);
  check("Row content kept: name, #dex, tier colour, ★ on the shiny one", await js(`(() => { const b = document.querySelectorAll("#recent-row .recent-item");
    return b.length === 5 && b[0].querySelector(".recent-name").textContent === state.byId.get(23).name && b[0].querySelector(".recent-id").textContent.startsWith("#0023")
      && b[0].classList.contains("r-blue") && b[2].querySelector(".recent-shiny") && !b[1].querySelector(".recent-shiny") && b[0].querySelector("img.mini-img"); })()`));
  await go("#recent-pager", "next");
  r = await recent();
  check("Next › → page 2: rolls 6–10, all buttons active", r.ids.join() === range(18, 14) && r.info === "Page 2 / 5" && r.off === "", JSON.stringify(r));
  await go("#recent-pager", "last");
  r = await recent();
  check("» → last page: the 3 oldest, » and Next › dimmed", r.ids.join() === "3,2,1" && r.info === "Page 5 / 5" && r.off === "last,next", JSON.stringify(r));
  check("Last page keeps the 5-row height (bar does not move up)", await js(`document.getElementById("recent-row").getBoundingClientRect().height`) === 5 * 50 + 4 * 6);
  await go("#recent-pager", "prev");
  check("‹ Prev → page 4", (await recent()).info === "Page 4 / 5");
  await go("#recent-pager", "first");
  check("« → page 1", (await recent()).ids.join() === range(23, 19));

  // Bấm dòng: mở chi tiết Pokémon như cũ
  await js(`document.querySelector("#recent-row .recent-item").click()`); await sleep(200);
  check("Clicking a row opens the Pokémon detail", await js(`document.getElementById("detail-modal").open && document.getElementById("detail-body").textContent.includes(state.byId.get(23).name)`));
  await js(`document.getElementById("detail-modal").close()`);

  // ---- 3. Lượt mới khi đang ở trang 1 ----
  // Bắt đầu quay (có hiệu ứng): lượt đã được ghi vào lịch sử nhưng Recent drops chưa đổi cho tới khi dải dừng
  const midSpin = await js(`(() => { document.getElementById("btn-spin").click();
    return { recorded: state.history.length, top: Number(document.querySelector("#recent-row [data-pokemon]").dataset.pokemon), info: document.querySelector("#recent-pager .pager-info").textContent }; })()`);
  check("While the reel spins: drop already saved, Recent drops not updated yet", midSpin.recorded === 24 && midSpin.top === 23 && midSpin.info === "Page 1 / 5", JSON.stringify(midSpin));
  for (let i = 0; i < 200 && !(await js(`document.getElementById("result-modal").open`)); i++) await sleep(50);
  await js(`document.getElementById("result-modal").close()`); await sleep(100);
  let newest = await js(`state.history[0].id`);
  r = await recent();
  check("After the reel stops (on page 1): the new roll is on top", r.ids[0] === newest && r.ids.slice(1).join() === range(23, 20) && r.info === "Page 1 / 5" && !r.fresh, JSON.stringify(r));

  // ---- 4. Lượt mới khi đang ở trang khác: giữ trang, nhãn "New" trên « ----
  await go("#recent-pager", "next"); await go("#recent-pager", "next");
  const page3 = (await recent()).ids;
  newest = await quickOpen();
  r = await recent();
  check("New roll on page 3: stays on page 3, rows slide down by one", r.info === "Page 3 / 5" && r.ids.join() === [page3[0] + 1, ...page3.slice(0, 4)].join(), `${page3.join()} → ${r.ids.join()} (${r.info})`);
  check("…\"New\" label on the first-page button", r.fresh && await js(`document.querySelector("#recent-pager .pager-first").getAttribute("aria-label")`) === "First page (new rolls)");
  await shot("history-pages-new.png");
  await go("#recent-pager", "next");
  check("…label stays while browsing other pages", (await recent()).fresh);
  await go("#recent-pager", "first");
  r = await recent();
  check("« → page 1: newest roll on top, label gone", r.ids[0] === newest && !r.fresh && r.info === "Page 1 / 5", JSON.stringify(r));

  // ---- 5. Roll history: cùng kiểu, "Last N opens" giữ nguyên ----
  await view("collection");
  r = await hist();
  check("Roll history page 1: 5 rows, \"Page 1 / 5\", count still \"Last 25 opens\"", r.ids.length === 5 && r.ids[0] === newest && r.info === "Page 1 / 5" && r.off === "prev,first"
    && await js(`document.getElementById("history-count").textContent`) === "Last 25 opens", JSON.stringify(r));
  check("Roll history rows keep tier, time and source tag", await js(`(() => { const b = document.querySelector("#history-list .hist"); return b.querySelector(".hist-rarity") && b.querySelector(".hist-time") && b.querySelector(".src-tag"); })()`));
  await go("#history-pager", "last");
  r = await hist();
  check("Roll history last page: the oldest rolls, » and Next › dimmed", r.ids.join() === range(5, 1) && r.info === "Page 5 / 5" && r.off === "last,next", JSON.stringify(r));
  check("Roll history list does not scroll", await js(`(() => { const l = document.getElementById("history-list"), s = getComputedStyle(l); return s.overflowY === "visible" && l.scrollHeight <= l.clientHeight + 1; })()`));
  await go("#history-pager", "prev"); await go("#history-pager", "prev"); // trang 3
  const hPage3 = (await hist()).ids;
  await view("case");
  newest = await quickOpen();
  await view("collection");
  r = await hist();
  check("Roll history: new roll while on page 3 → stays on page 3, rows slide, \"New\" shown", r.info === "Page 3 / 6" && r.fresh
    && r.ids.join() === [hPage3[0] + 1, ...hPage3.slice(0, 4)].join(), `${hPage3.join()} → ${r.ids.join()} (${r.info})`);
  check("Roll history count updated", await js(`document.getElementById("history-count").textContent`) === "Last 26 opens");
  await js(`document.querySelector("#history-list .hist").click()`); await sleep(200);
  check("Roll history: clicking a row opens the Pokémon detail", await js(`document.getElementById("detail-modal").open`));
  await js(`document.getElementById("detail-modal").close()`);
  // Chuyển bộ lọc bộ sưu tập (vẽ lại trang) không làm đổi trang lịch sử
  await js(`document.getElementById("f-sort").value = "rarity"; document.getElementById("f-sort").dispatchEvent(new Event("change"))`);
  check("Collection filter change keeps the Roll history page", (await hist()).info === "Page 3 / 6");
  await go("#history-pager", "first");
  r = await hist();
  check("Roll history « → page 1: newest on top, label gone", r.ids[0] === newest && !r.fresh);

  // ---- 6. Clear data: xoá lịch sử, về trang 1 ----
  await go("#history-pager", "last");
  await view("case"); await go("#recent-pager", "last"); await view("collection");
  await js(`window.confirm = () => true; document.getElementById("btn-clear").click()`); await sleep(200);
  r = await hist();
  check("Clear data: Roll history empty, page bar hidden", r.ids.length === 0 && r.hidden, JSON.stringify(r));
  await view("case");
  r = await recent();
  check("Clear data: Recent drops \"No rolls yet\", page bar hidden", r.empty === "No rolls yet" && r.hidden, JSON.stringify(r));
  newest = await quickOpen();
  r = await recent();
  check("First roll after Clear data: page 1 / 1, no \"New\"", r.ids.join() === String(newest) && r.info === "Page 1 / 1" && r.off === "prev,first,last,next" && !r.fresh, JSON.stringify(r));
  await view("collection");
  r = await hist();
  check("…Roll history too", r.ids.join() === String(newest) && r.info === "Page 1 / 1" && !r.fresh, JSON.stringify(r));

  // ---- 7. Bố cục 320–1280px: đúng 5 dòng + thanh chuyển trang, không cuộn, không tràn ----
  await seed(fakeHistory(200));
  for (const w of [320, 360, 390, 430, 768, 1023, 1024, 1280]) {
    win.setContentSize(w, 900); await sleep(250);
    for (const [v, list, nav, panel] of [["case", "#recent-row", "#recent-pager", "#recent-panel"], ["collection", "#history-list", "#history-pager", "#history-list"]]) {
      await view(v);
      await js(`document.querySelector('${nav} [data-go="first"]').click(); for (let i = 0; i < 11; i++) document.querySelector('${nav} [data-go="next"]').click()`); // "Page 12 / 40"
      const m = await js(`(() => { const d = document.documentElement, list = document.querySelector("${list}"), nav = document.querySelector("${nav}");
        const box = document.querySelector("${panel}").closest(".panel").getBoundingClientRect(), n = nav.getBoundingClientRect();
        const kids = [...nav.querySelectorAll(".pager-btn, .pager-info")].map((x) => x.getBoundingClientRect());
        const overlap = kids.some((a, i) => kids.some((b, j) => i < j && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5));
        const info = nav.querySelector(".pager-info");
        const cut = [...nav.querySelectorAll(".pager-btn, .pager-info")].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.dataset.go || "info");
        const rows = [...list.children].map((li) => li.getBoundingClientRect());
        const inside = kids.every((k) => k.left >= box.left - 0.5 && k.right <= box.right + 0.5) && rows.every((k) => k.left >= box.left - 0.5 && k.right <= box.right + 0.5);
        return { sw: d.scrollWidth, cw: d.clientWidth, rows: rows.length, listH: list.getBoundingClientRect().height, scroll: list.scrollHeight - list.clientHeight,
          ov: getComputedStyle(list).overflowY, overlap, cut, inside, info: info.textContent, below: n.top >= list.getBoundingClientRect().bottom - 0.5,
          gap: n.top - list.getBoundingClientRect().bottom }; })()`);
      const ok = m.sw <= m.cw && m.rows === 5 && m.scroll <= 1 && m.ov === "visible" && !m.overlap && !m.cut.length && m.inside && m.info === "Page 12 / 40" && m.below
        && (v === "case" ? m.listH === 5 * 50 + 4 * 6 : true);
      check(`${w}px ${v}: 5 rows, no scrollbar, page bar fits under the list`, ok, ok ? "" : JSON.stringify(m));
    }
    // Khung Recent drops cao vừa 5 dòng + thanh chuyển trang (màn hình nhỏ; màn hình rộng thì cao bằng khu vực mở hòm bên trái)
    await view("case");
    const fit = await js(`(() => { const p = document.getElementById("recent-panel").getBoundingClientRect(), more = document.getElementById("btn-see-collection").getBoundingClientRect(),
      nav = document.getElementById("recent-pager").getBoundingClientRect(), stage = document.querySelector(".case-stage").getBoundingClientRect();
      return { slack: p.bottom - nav.bottom, moreIn: more.bottom <= p.bottom + 0.5 && more.top >= p.top - 0.5, panelH: p.height, stageH: stage.height }; })()`);
    const fitOk = fit.moreIn && (w < 1024 ? fit.slack <= 24 : Math.abs(fit.panelH - fit.stageH) <= 1);
    check(`${w}px: Recent drops panel = 5 rows + page bar, View collection kept`, fitOk, fitOk ? "" : JSON.stringify(fit));
    if (w === 1280) {
      await view("collection");
      const order = await js(`[...document.querySelectorAll("#history-pager .pager-btn, #history-pager .pager-info")]
        .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left).map((x) => x.dataset.go || "info").join()`);
      check("Page bar order: ‹ Prev, «, Page X / Y, », Next ›", order === "prev,first,info,last,next", order);
      await view("case");
    }
    if (w === 320 || w === 1280) await shot(`history-pages-${w}.png`);
  }

  check("No console errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
  app.exit(fails ? 1 : 0);
});
