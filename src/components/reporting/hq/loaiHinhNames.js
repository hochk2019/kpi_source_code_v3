// Tên loại hình tờ khai theo danh mục VNACCS của Tổng cục Hải quan (spec staff-hq-tab L3).
// Chỉ gồm các mã công ty đang dùng; mã lạ hiện câu báo thay vì đoán tên.

export const LOAI_HINH_NAMES = {
  A11: "Nhập kinh doanh tiêu dùng",
  A12: "Nhập kinh doanh sản xuất",
  A21: "Chuyển tiêu thụ nội địa từ nguồn tạm nhập",
  A31: "Nhập hàng xuất khẩu bị trả lại",
  A41: "Nhập kinh doanh theo quyền nhập khẩu",
  B11: "Xuất kinh doanh",
  B12: "Xuất sau khi tạm xuất",
  B13: "Xuất trả hàng đã nhập khẩu",
  E11: "Nhập nguyên liệu của DN chế xuất",
  E13: "Nhập tạo tài sản cố định của DN chế xuất",
  E15: "Nhập nguyên liệu của DN chế xuất từ nội địa",
  E21: "Nhập nguyên liệu để gia công",
  E23: "Nhập nguyên liệu gia công từ hợp đồng khác chuyển sang",
  E31: "Nhập nguyên liệu sản xuất xuất khẩu",
  E42: "Xuất sản phẩm của DN chế xuất",
  E52: "Xuất sản phẩm gia công",
  E54: "Xuất nguyên liệu gia công sang hợp đồng khác",
  E62: "Xuất sản phẩm sản xuất xuất khẩu",
  G13: "Tạm nhập miễn thuế",
  G23: "Tạm xuất miễn thuế",
  G51: "Tái xuất hàng đã tạm nhập",
  H11: "Hàng nhập khẩu khác",
  H21: "Hàng xuất khẩu khác",
};

export const UNKNOWN_LOAI_HINH_NAME = "Chưa có tên trong danh mục";

export function loaiHinhName(code) {
  const key = typeof code === "string" ? code.trim().toUpperCase() : "";
  return LOAI_HINH_NAMES[key] || UNKNOWN_LOAI_HINH_NAME;
}
