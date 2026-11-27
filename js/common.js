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
  return /^[a-z]+\.html(\?id=\d+)?$/.test(next || "") ? next : "index.html";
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
    <div class="account">${account}</div>`;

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
      <td data-label="상품" class="cell-name">${esc(p.product_name)}</td>
      <td data-label="금액" class="cell-amount">${won(p.amount)}</td>
      <td data-label="주문번호" class="cell-order">${esc(p.order_id)}</td>
    </tr>`).join("");
  return `<table class="pay-table"><thead>${head}</thead><tbody>${body}</tbody></table>`;
}
