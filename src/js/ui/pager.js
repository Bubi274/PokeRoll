// Phân trang lịch sử quay: dùng cho Recent drops (trang Case) và Roll history (trang Collection).
// Mỗi trang HISTORY_PAGE_SIZE lượt, mới nhất ở trang 1.
// Có lượt mới khi đang xem trang khác trang 1: giữ nguyên số trang (nội dung trượt xuống), hiện nhãn "New" trên nút về trang đầu.
"use strict";

const HISTORY_PAGE_SIZE = 5;

// Trạng thái phân trang (không đụng tới giao diện, để test bằng Node):
//   page  trang đang xem (từ 1), pages tổng số trang (ít nhất 1)
//   top   lượt mới nhất ở lần hiện trước (so sánh theo tham chiếu đối tượng trong lịch sử)
//   fresh true: có lượt mới từ lúc rời trang 1, nhãn "New" đang hiện
const newPager = () => ({ page: 1, pages: 1, top: null, fresh: false });

// Cập nhật pager theo danh sách list (mới nhất trước) và trả về các lượt của trang đang xem.
function pageOf(pager, list, size = HISTORY_PAGE_SIZE) {
  const top = list[0] || null;
  if (top !== pager.top) {
    if (top && pager.top && pager.page > 1) pager.fresh = true;
    pager.top = top;
  }
  pager.pages = Math.max(1, Math.ceil(list.length / size));
  pager.page = Math.min(Math.max(1, pager.page), pager.pages);
  if (pager.page === 1) pager.fresh = false;
  return list.slice((pager.page - 1) * size, pager.page * size);
}

// Chuyển trang: "first", "prev", "next", "last". Trả về true nếu trang có đổi.
function goPage(pager, where) {
  const to = { first: 1, prev: pager.page - 1, next: pager.page + 1, last: pager.pages }[where];
  const page = Math.min(Math.max(1, to || 1), pager.pages);
  if (page === pager.page) return false;
  pager.page = page;
  return true;
}

// Về trang 1, bỏ nhãn "New" (vd. sau Clear data).
function resetPager(pager) {
  Object.assign(pager, newPager());
}

// ----- Thanh chuyển trang (chỉ chạy trong trình duyệt) -----

// Dựng thanh chuyển trang trong phần tử nav (#id) một lần; bấm nút thì đổi trang rồi gọi render().
function mountPager(navId, pager, render) {
  const nav = $(navId);
  nav.innerHTML = `
    <div class="pager-bar">
      <button type="button" class="pager-btn pager-prev" data-go="prev" aria-label="Previous page">‹ Prev</button>
      <button type="button" class="pager-btn pager-edge pager-first" data-go="first" aria-label="First page" title="First page">«<span class="pager-new" hidden>New</span></button>
      <span class="pager-info" aria-live="polite"></span>
      <button type="button" class="pager-btn pager-edge pager-last" data-go="last" aria-label="Last page" title="Last page">»</button>
      <button type="button" class="pager-btn pager-next" data-go="next" aria-label="Next page">Next ›</button>
    </div>`;
  nav.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-go]");
    if (btn && !btn.disabled && goPage(pager, btn.dataset.go)) render();
  });
}

// Cập nhật thanh chuyển trang theo pager: số trang, nút mờ ở đầu / cuối, nhãn "New". show: false để ẩn (lịch sử trống).
function updatePagerNav(navId, pager, show = true) {
  const nav = $(navId);
  nav.hidden = !show;
  const atFirst = pager.page <= 1, atLast = pager.page >= pager.pages;
  for (const btn of nav.querySelectorAll("[data-go]")) {
    btn.disabled = btn.dataset.go === "first" || btn.dataset.go === "prev" ? atFirst : atLast;
  }
  nav.querySelector(".pager-info").textContent = `Page ${pager.page} / ${pager.pages}`;
  const first = nav.querySelector(".pager-first");
  first.querySelector(".pager-new").hidden = !pager.fresh;
  first.classList.toggle("has-new", pager.fresh);
  first.setAttribute("aria-label", pager.fresh ? "First page (new rolls)" : "First page");
  first.title = pager.fresh ? "New rolls on page 1" : "First page";
}
