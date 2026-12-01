// Phân trang lịch sử (src/js/ui/pager.js) bằng Node: 5 lượt mỗi trang, số trang, chuyển trang, kẹp trang khi lịch sử ngắn lại,
// lượt mới khi đang ở trang 1 / trang khác (giữ số trang + nhãn "New"), reset (Clear data).
const { loadApp } = require("../sources");
const { A } = loadApp();
let fails = 0;
const check = (name, ok, info = "") => { if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? "  — " + info : ""}`); };

// Lịch sử giả: n lượt, mới nhất trước (t lớn nhất ở đầu)
const hist = (n, from = 0) => Array.from({ length: n }, (_, i) => ({ t: from + n - i }));
const ts = (list) => list.map((h) => h.t).join();

check("5 rolls per page", A.HISTORY_PAGE_SIZE === 5);

// 1. Lịch sử trống và số trang
let p = A.newPager();
check("Empty history: page 1 / 1, no rows", A.pageOf(p, []).length === 0 && p.page === 1 && p.pages === 1 && !p.fresh);
for (const [n, pages] of [[1, 1], [5, 1], [6, 2], [10, 2], [11, 3], [200, 40], [202, 41], [400, 80]]) {
  p = A.newPager();
  A.pageOf(p, hist(n));
  check(`${n} rolls → ${pages} pages`, p.pages === pages, `${p.pages}`);
}

// 2. Nội dung từng trang, chuyển trang
let h = hist(23);
p = A.newPager();
check("Page 1: the 5 newest rolls", ts(A.pageOf(p, h)) === "23,22,21,20,19");
check("prev / first on page 1 do nothing", !A.goPage(p, "prev") && !A.goPage(p, "first") && p.page === 1);
check("next → page 2", A.goPage(p, "next") && p.page === 2 && ts(A.pageOf(p, h)) === "18,17,16,15,14");
check("last → page 5 with the 3 oldest rolls", A.goPage(p, "last") && p.page === 5 && ts(A.pageOf(p, h)) === "3,2,1");
check("next / last on the last page do nothing", !A.goPage(p, "next") && !A.goPage(p, "last") && p.page === 5);
check("prev → page 4", A.goPage(p, "prev") && p.page === 4 && ts(A.pageOf(p, h)) === "8,7,6,5,4");
check("first → page 1", A.goPage(p, "first") && p.page === 1);

// 3. Lượt mới khi đang ở trang 1: trang 1 có ngay lượt mới, không có nhãn "New"
p = A.newPager();
A.pageOf(p, h);
h = [{ t: 100 }, ...h];
check("New roll on page 1: shown at the top right away, no \"New\" label", ts(A.pageOf(p, h)) === "100,23,22,21,20" && p.page === 1 && !p.fresh);

// 4. Lượt mới khi đang ở trang 3: giữ trang 3 (nội dung trượt 1 dòng), bật "New"
A.goPage(p, "next"); A.goPage(p, "next");
const before = ts(A.pageOf(p, h));
h = [{ t: 101 }, ...h];
const after = ts(A.pageOf(p, h));
check("New roll on page 3: stays on page 3", p.page === 3, `page ${p.page}`);
check("…its rows slide down by one", before === "14,13,12,11,10" && after === "15,14,13,12,11", `${before} → ${after}`);
check("…and the \"New\" label shows", p.fresh);
check("Re-rendering without a new roll keeps the label and the page", (A.pageOf(p, h), p.fresh && p.page === 3));
A.goPage(p, "next");
A.pageOf(p, h);
check("Moving to another page (not page 1) keeps the label", p.fresh && p.page === 4);
A.goPage(p, "first");
check("Back on page 1: label gone, newest roll on top", ts(A.pageOf(p, h)).startsWith("101,100,") && !p.fresh);

// 5. Lịch sử ngắn lại (vd. Clear data, mục hỏng bị bỏ): trang kẹp lại trong khoảng
A.goPage(p, "last");
A.pageOf(p, h);
check("History shrinks: page clamped to the new last page", (A.pageOf(p, hist(7)), p.page === 2 && p.pages === 2), `${p.page} / ${p.pages}`);
check("History emptied: page 1 / 1", (A.pageOf(p, []), p.page === 1 && p.pages === 1 && !p.fresh));

// 6. Reset (Clear data): về trang 1, bỏ nhãn
p = A.newPager();
h = hist(30);
A.pageOf(p, h); A.goPage(p, "last"); h = [{ t: 999 }, ...h]; A.pageOf(p, h);
check("Before reset: last page (6) kept after a new roll, with the label", p.page === 6 && p.pages === 7 && p.fresh);
A.resetPager(p);
check("resetPager: page 1, no label", p.page === 1 && !p.fresh && p.top === null);
check("After reset: the first roll does not raise the label", (A.pageOf(p, [{ t: 1 }]), !p.fresh && p.page === 1));

console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
