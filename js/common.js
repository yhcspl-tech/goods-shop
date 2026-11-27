// 모든 페이지가 함께 쓰는 코드
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// 지금 로그인한 사용자 (없으면 null)
async function getUser() {
  const { data } = await sb.auth.getSession();
  return data.session ? data.session.user : null;
}

function isAdmin(user) {
  return !!user && user.email === ADMIN_EMAIL;
}

// 로그인이 꼭 필요한 페이지에서 사용: 안 되어 있으면 로그인 페이지로 보낸다
async function requireUser() {
  const user = await getUser();
  if (!user) {
    const here = (location.pathname.split("/").pop() || "index.html") + location.search;
    location.href = "login.html?next=" + encodeURIComponent(here);
    return null;
  }
  return user;
}

// 로그인 후 돌아갈 주소가 우리 페이지인지 확인 (다른 사이트로 튕기지 않게)
function safeNext(next) {
  return /^[a-z]+\.html(\?(id=\d+|items=[0-9x,]+(&from=cart)?))?$/.test(next || "") ? next : "index.html";
}

// ================= 장바구니 (브라우저 localStorage에 저장) =================
// 저장 모양: [{ id: 1, qty: 2 }, ...]  — 이름·가격은 저장하지 않고 화면마다 DB에서 새로 읽는다
const CART_KEY = "cart";
const MAX_QTY = 10;     // 상품당 최대 수량
const MAX_LINES = 20;   // 한 주문 최대 상품 종류

function clampQty(n) {
  return Math.min(MAX_QTY, Math.max(1, Math.floor(Number(n)) || 1));
}

function getCart() {
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    return raw
      .filter((x) => x && Number.isInteger(x.id) && x.id > 0 && Number.isFinite(Number(x.qty)) && !seen.has(x.id) && seen.add(x.id))
      .map((x) => ({ id: x.id, qty: clampQty(x.qty) }))
      .slice(0, MAX_LINES);
  } catch {
    return [];
  }
}

function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  updateCartBadge();
}

// 담기: 이미 있으면 수량을 더한다. 결과 수량을 돌려준다 (넘치면 10에서 멈춤, 종류가 꽉 차면 0)
function addToCart(id, qty = 1) {
  const cart = getCart();
  const line = cart.find((x) => x.id === id);
  if (line) {
    line.qty = clampQty(line.qty + qty);
  } else {
    if (cart.length >= MAX_LINES) return 0;
    cart.push({ id, qty: clampQty(qty) });
  }
  saveCart(cart);
  return (line || cart[cart.length - 1]).qty;
}

function setCartQty(id, qty) {
  const cart = getCart();
  const line = cart.find((x) => x.id === id);
  if (line) {
    line.qty = clampQty(qty);
    saveCart(cart);
  }
}

function removeFromCart(id) {
  saveCart(getCart().filter((x) => x.id !== id));
}

function clearCart() {
  saveCart([]);
}

// 담긴 총 수량 (헤더 배지에 표시)
function cartCount() {
  return getCart().reduce((sum, x) => sum + x.qty, 0);
}

// [{id:1,qty:2},{id:4,qty:1}] → "1x2,4x1"
function itemsToString(list) {
  return list.map((x) => x.id + "x" + x.qty).join(",");
}

// "1x2,4x1" → [{id:1,qty:2},{id:4,qty:1}]. 규칙에 어긋나면 null
function parseItems(str) {
  if (!/^\d{1,6}x\d{1,2}(,\d{1,6}x\d{1,2}){0,19}$/.test(str || "")) return null;
  const list = str.split(",").map((part) => {
    const [id, qty] = part.split("x").map(Number);
    return { id, qty };
  });
  const ids = new Set(list.map((x) => x.id));
  if (ids.size !== list.length) return null;                              // 같은 상품이 두 번
  if (list.some((x) => x.id < 1 || x.qty < 1 || x.qty > MAX_QTY)) return null;
  return list;
}

function updateCartBadge() {
  const badge = document.querySelector(".cart-badge");
  const link = document.querySelector(".cart-link");
  if (!badge || !link) return;
  const n = cartCount();
  badge.textContent = n > 99 ? "99+" : String(n);
  badge.hidden = n === 0;
  link.setAttribute("aria-label", "장바구니 " + n + "개");
}

// 다른 탭에서 장바구니가 바뀌어도 배지를 맞춘다
window.addEventListener("storage", (e) => {
  if (e.key === CART_KEY) updateCartBadge();
});

// 화면 아래에 잠깐 뜨는 안내 문구
function showToast(text) {
  let el = document.querySelector(".toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("role", "status");
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => el.classList.remove("show"), 2000);
}

// 29900 → "29,900원"
function won(n) {
  return Number(n).toLocaleString("ko-KR") + "원";
}

function formatDate(s) {
  return new Date(s).toLocaleString("ko-KR", {
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });
}

// 사용자가 입력한 글자를 화면에 안전하게 표시 (HTML 코드로 실행되지 않게)
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

// 상단 헤더 그리기. active: 지금 페이지 이름
// 폰: 1줄(로고 + 계정) + 2줄(메뉴 탭) / 넓은 화면: 한 줄
async function renderHeader(active) {
  const user = await getUser();
  const links = [["index.html", "상품"]];
  if (user) links.push(["my.html", "내 결제내역"]);
  if (isAdmin(user)) links.push(["admin.html", "관리자"]);

  const account = user
    ? `<span class="avatar" title="${esc(user.email)}" aria-hidden="true">${esc(user.email[0].toUpperCase())}</span>
       <span class="account-email">${esc(user.email)}</span>
       <button type="button" id="logout" class="account-btn">로그아웃</button>`
    : `<a href="login.html" class="account-btn primary">로그인</a>`;

  document.getElementById("top").innerHTML = `
    <a class="logo" href="index.html" aria-label="굿즈샵 홈">
      <span class="logo-mark" aria-hidden="true">G</span>
      <span class="logo-text">굿즈샵</span>
    </a>
    <nav class="nav-links" aria-label="주요 메뉴">
      ${links.map(([href, label]) =>
        `<a href="${href}"${href === active ? ' aria-current="page"' : ""}>${label}</a>`).join("")}
    </nav>
    <div class="account">
      <a href="cart.html" class="cart-link"${active === "cart.html" ? ' aria-current="page"' : ""}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2"/>
          <circle cx="9.5" cy="20" r="1.3"/><circle cx="17.5" cy="20" r="1.3"/>
        </svg>
        <span class="cart-badge" hidden>0</span>
      </a>
      ${account}
    </div>`;
  updateCartBadge();

  const logout = document.getElementById("logout");
  if (logout) {
    logout.onclick = async () => {
      await sb.auth.signOut();
      location.href = "index.html";
    };
  }
  return user;
}

// 결제 내역 표 그리기 (my.html, admin.html 공용)
// 폰에서는 CSS가 각 줄을 카드 모양으로 바꿔 보여준다
function paymentsTable(rows, showEmail) {
  const head = `<tr><th>결제일시</th>${showEmail ? "<th>구매자</th>" : ""}<th>상품</th><th>금액</th><th>주문번호</th></tr>`;
  const body = rows.map((p) => `
    <tr>
      <td data-label="결제일시">${formatDate(p.created_at)}</td>
      ${showEmail ? `<td data-label="구매자">${esc(p.user_email)}</td>` : ""}
      <td data-label="상품" class="cell-name">
        <div>
          ${esc(p.product_name)}
          ${Array.isArray(p.items) && p.items.length
            ? `<ul class="item-lines">${p.items.map((it) => `<li>${esc(it.name)}&nbsp;<span class="nowrap">× ${Number(it.qty)}</span></li>`).join("")}</ul>`
            : ""}
        </div>
      </td>
      <td data-label="금액" class="cell-amount">${won(p.amount)}</td>
      <td data-label="주문번호" class="cell-order">${esc(p.order_id)}</td>
    </tr>`).join("");
  return `<table class="pay-table"><thead>${head}</thead><tbody>${body}</tbody></table>`;
}
