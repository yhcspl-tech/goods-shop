// 공개해도 되는 설정값만 둔다. (비밀 키는 절대 여기에 넣지 않는다)
// - Supabase publishable 키: 브라우저용 공개 키. 데이터 보호는 DB 보안 규칙(RLS)이 맡는다.
// - 토스 클라이언트 키: 결제위젯을 그리는 공개 키 (토스 개발자센터 > 결제위젯 연동 키 > 클라이언트 키, test_gck_로 시작)
const SUPABASE_URL = "https://jvhaoxgqpcdwfrkvoitg.supabase.co";
const SUPABASE_KEY = "sb_publishable_cE3icH7vxS4XKOY7PaRO_Q_Gq_Or9im";
const TOSS_CLIENT_KEY = ""; // 비어 있으면 주문 페이지에 "결제 준비 중"이 표시된다
const ADMIN_EMAIL = "admin@admin.com";
