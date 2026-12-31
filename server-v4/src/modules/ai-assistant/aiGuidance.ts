import { foldText, type AiActor } from './aiTools.js';
import type { AiStore } from './aiStore.js';
import { visible } from './aiPrivacy.js';

const guides = [
  {
    topic: /\blech\b/,
    text: 'Vào [Tờ khai](/?section=operations&tab=import&importTab=list) → Công cụ → Xử lý lệch ECUS. Lọc theo ngày hoặc MST rồi mở tờ cần kiểm tra. Đối chiếu người làm nháp, truyền nháp và truyền chính thức trước khi xác nhận.',
  },
  {
    topic: /\b(?:ngoai le|giay phep|loai tru)\b/,
    text: 'Mở [Quy tắc KPI](/?section=performance&tab=rules) → Bộ quy tắc → Giấy phép. Quản trị viên chọn chỉnh sửa rồi Thêm ngoại lệ, tìm doanh nghiệp theo tên hoặc MST, chọn bên thuê, mã và thời hạn. Dùng Thử tính điểm để đối chiếu trước khi lưu.',
  },
  {
    topic: /\b(?:quy tac|tinh diem|tinh kpi|diem kpi|cham diem)\b/,
    text: 'Trong [Quy tắc KPI](/?section=performance&tab=rules), chọn Thử tính điểm rồi tìm tờ khai theo số hoặc MST. So sánh điểm cơ bản, mục hàng, giấy phép và C/O theo ngày khai. Để xem điểm đã ghi nhận, mở tờ khai và chọn Điểm KPI.',
  },
  {
    topic: /\b(?:gan|sua|doi)\b.*\bdai ly\b.*\bto khai\b|\bto khai\b.*\bdai ly\b/,
    text: 'Mở [Tờ khai](/?section=operations&tab=import&importTab=list), chọn tờ rồi Sửa đại lý. Để gán nhiều tờ, đánh dấu các dòng và chọn Gán đại lý. Xem thay đổi KPI trước khi lưu.',
  },
  {
    topic: /\b(?:dai ly|doi tac|ben thue|vai tro)\b/,
    text: 'Mở [Gán MST và Đại lý → Đối tác dịch vụ](/?section=operations&tab=mst-hq&mstTab=hq). Tìm theo tên, tên viết tắt hoặc MST rồi bấm tên hay MST để mở hồ sơ. Xem Khách qua đại lý theo ngày. Để đổi bên thuê cho khách, mở MST của khách ở tab Gắn MST và chọn Sửa vai trò.',
  },
  {
    topic: /\b(?:gan mst|phan cong|chuyen giao|phu trach)\b/,
    text: 'Mở [Gán MST và Đại lý → Gắn MST](/?section=operations&tab=mst-hq&mstTab=mst), tìm doanh nghiệp rồi bấm MST. Kiểm tra giai đoạn phụ trách nhập và xuất. Dùng Chuyển giao để đổi người từ ngày có hiệu lực.',
  },
  {
    topic: /\b(?:dong bo|ecus|nhap excel|nhap (?:du lieu|file|to khai)|phan luong|khai nhap|khoi phuc)\b/,
    text: 'Trong [Tờ khai](/?section=operations&tab=import), chọn Nhập dữ liệu để nhập Excel hoặc Đồng bộ ngay để lấy dữ liệu ECUS. Kiểm tra kết quả ở [Lịch sử nhập](/?section=operations&tab=import&importTab=history). Tờ thiếu luồng cần đối chiếu trước khi tính KPI. Khi nhập lại tờ đã xóa, kiểm tra số tờ, nhánh và MST trước khi chọn khôi phục.',
  },
  {
    topic: /\b(?:phieu|cong tru)\b/,
    text: 'Mở [Điểm cộng trừ](/?section=performance&tab=adjustments) và chọn đúng kỳ. Mở phiếu để xem người nhận, điểm và trạng thái. Chỉ phiếu đã duyệt mới được cộng vào báo cáo.',
  },
  {
    topic: /\b(?:xep hang|bao cao|dan dau)\b/,
    text: 'Vào [Báo cáo KPI → Theo nhân viên](/?tab=reports&view=staff), chọn kỳ cần xem. Điểm xếp hạng gồm điểm tờ khai và điều chỉnh đã tính. Người chỉ đếm tờ được thống kê sản lượng.',
  },
  {
    topic: /\b(?:tro ly|ket noi ai|cau hinh ai)\b/,
    text: 'Bật hoặc tắt kết nối ngay trên ô nhập của Trợ lý. Chọn Dùng mặc định để theo cài đặt chung. Quản trị viên quản lý kết nối và mặc định ở Quản trị → Trợ lý AI.',
  },
];
export const GENERAL_PROMPT = 'Bạn là trợ lý của Golden Logistics. Trả lời tự nhiên, ngắn gọn bằng tiếng Việt hoặc ngôn ngữ được yêu cầu. ' +
  'Hỗ trợ cả câu hỏi đời thường, viết, dịch, tính toán và hỏi tiếp. Nếu chưa rõ, hỏi lại và đề xuất lựa chọn. ' +
  'Lượt này không có công cụ. Không suy đoán số liệu nội bộ, không tự nhận đã lưu dữ liệu, tra báo cáo hoặc truy cập Internet.';
export const SYSTEM_GUIDE = 'Hướng dẫn thao tác trong ứng dụng. Chỉ gợi ý thao tác phù hợp quyền người hỏi.\n' +
  guides.map(g => g.text).join('\n');

export function guidanceFor(question: string) {
  const q = foldText(question);
  if (/^(?:ban |tro ly )?(?:lam duoc gi|co the (?:giup|lam).*gi|giup toi duoc gi|huong dan su dung)[?.! ]*$/.test(q))
    return 'Bạn có thể hỏi “Ai dẫn đầu KPI hôm nay?”, hỏi tiếp “Ai cao thứ 5?” hoặc hỏi “Xử lý lệch ECUS ở đâu?”. Khi bật kết nối AI, bạn cũng có thể nhờ soạn email, dịch câu hoặc giải thích công thức Excel.';
  if (!/\b(?:o dau|cho nao|cach |huong dan|lam sao|the nao de|vao dau|bam dau|phai lam gi|dung the nao|nhu the nao|quy trinh|la gi|tai sao.*chua co luong)\b/.test(q)) return;
  if (/\b(?:ai cao|bao nhieu|so lieu|ho so nay|to nay|phieu nay|cua toi)\b|\d{10}/.test(q)) return;
  return guides.find(guide => guide.topic.test(q))?.text;
}

// Tra cứu lại các ghi nhớ được phép đọc, kể cả ghi nhớ vừa được duyệt. Không gửi nội dung ra ngoài.
export async function findNote(question: string, actor: AiActor, store: AiStore) {
  const q = foldText(question);
  if (!/\b(?:khi nao|bao gio|the nao|quy dinh|quy uoc|lich|ghi chu|so tay|luu y|ghi nho gi|nhac lai)\b/.test(q)) return;
  const ignored = new Set('ban toi minh cho hoi ve cua la gi duoc co da nao khi bao gio the nhu nhac lai ghi chu nho quy uoc dinh so tay luu y hay va xin giup ngay hom nay'.split(' '));
  const words = (v: string) => new Set(foldText(v).split(/[^a-z0-9]+/).filter(w => w.length > 1 && !ignored.has(w)));
  const query = [...words(question)];
  if (!query.length) return;
  const matches = (await store.listLearnings()).filter(item => item.kind === 'note' && visible(item, actor)).map(item => {
    const content = words(item.body);
    return { item, hits: query.filter(w => content.has(w)).length };
  }).filter(({ hits }) => hits >= Math.max(Math.min(2, query.length), Math.ceil(query.length * 0.6)))
    .sort((a, b) => b.hits - a.hits);
  if (matches.length) return matches.slice(0, 3).map(({ item }) => '- ' + item.body).join('\n');
}

export function internalAnswer(text: string, label: string) {
  return { text, steps: [{ label }], cards: [], skillIds: [], usage: { promptTokens: 0, completionTokens: 0 }, connectionName: 'Nội bộ' };
}
