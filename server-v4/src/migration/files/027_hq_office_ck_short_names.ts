/**
 * Migration 027: shortened display names for the border-gate office group, in the form
 * Lan approved — "HQ CK Thanh Hóa" instead of "HQ Cửa khẩu cảng Thanh Hóa"
 * (follow-up of bead cng-4cgk). Rule: drop "cửa khẩu" and the transport classifier
 * (cảng / sân bay / đường / ga); keep a short classifier only where one place has BOTH
 * an airport and a seaport gate (Da Nang, Cam Ranh) because dropping it there would
 * merge two genuinely different offices. Also repairs the doubled word in the source
 * export ("cửa khẩu cửa khẩu quốc tế Ma Lù Thàng"). Pure UPDATEs of display_name:
 * raw_name stays untouched, every statement can be run again safely, and offices not in
 * the border-gate group are not affected.
 */
import { computeChecksum, type MigrationFile } from '../migrationEngine.js';

const up = `
UPDATE hq_office_catalog SET display_name = 'HQ CK A Đớt' WHERE ma_hq IN ('33BA');
UPDATE hq_office_catalog SET display_name = 'HQ CK Bát Xát' WHERE ma_hq IN ('13BD');
UPDATE hq_office_catalog SET display_name = 'HQ CK Bắc Phong Sinh' WHERE ma_hq IN ('20BD');
UPDATE hq_office_catalog SET display_name = 'HQ CK Bình Thuận' WHERE ma_hq IN ('41NM', '47NM');
UPDATE hq_office_catalog SET display_name = 'HQ CK Buprăng' WHERE ma_hq IN ('41B1');
UPDATE hq_office_catalog SET display_name = 'HQ CK Cà Roòng' WHERE ma_hq IN ('31BF');
UPDATE hq_office_catalog SET display_name = 'HQ CK Cái Mép' WHERE ma_hq IN ('51CI');
UPDATE hq_office_catalog SET display_name = 'HQ CK cảng Cam Ranh' WHERE ma_hq IN ('41CC');
UPDATE hq_office_catalog SET display_name = 'HQ CK cảng Đà Nẵng' WHERE ma_hq IN ('34CE');
UPDATE hq_office_catalog SET display_name = 'HQ CK Cát Lở' WHERE ma_hq IN ('51BE');
UPDATE hq_office_catalog SET display_name = 'HQ CK Cẩm Phả' WHERE ma_hq IN ('20CG');
UPDATE hq_office_catalog SET display_name = 'HQ CK Cần Thơ' WHERE ma_hq IN ('54CB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Chân Mây' WHERE ma_hq IN ('33CC', '33CF');
UPDATE hq_office_catalog SET display_name = 'HQ CK Chi Ma' WHERE ma_hq IN ('15BC');
UPDATE hq_office_catalog SET display_name = 'HQ CK Cốc Nam' WHERE ma_hq IN ('15BD');
UPDATE hq_office_catalog SET display_name = 'HQ CK Côn Đảo' WHERE ma_hq IN ('51CH');
UPDATE hq_office_catalog SET display_name = 'HQ CK Cửa Lò' WHERE ma_hq IN ('29CC');
UPDATE hq_office_catalog SET display_name = 'HQ CK Cửa Việt' WHERE ma_hq IN ('32CD');
UPDATE hq_office_catalog SET display_name = 'HQ CK Dung Quất' WHERE ma_hq IN ('35CB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Đình Vũ' WHERE ma_hq IN ('03EE');
UPDATE hq_office_catalog SET display_name = 'HQ CK Đồng Nai' WHERE ma_hq IN ('47D1', '47D2', '47D3');
UPDATE hq_office_catalog SET display_name = 'HQ CK Đồng Tháp' WHERE ma_hq IN ('49C1', '49C2');
UPDATE hq_office_catalog SET display_name = 'HQ CK Đường sắt quốc tế Đồng Đăng' WHERE ma_hq IN ('15SI');
UPDATE hq_office_catalog SET display_name = 'HQ CK Đường sắt quốc tế Lào Cai' WHERE ma_hq IN ('13G1', '13G2');
UPDATE hq_office_catalog SET display_name = 'HQ CK Hải Phòng khu vực 1' WHERE ma_hq IN ('03CC');
UPDATE hq_office_catalog SET display_name = 'HQ CK Hải Phòng khu vực 2' WHERE ma_hq IN ('03CE');
UPDATE hq_office_catalog SET display_name = 'HQ CK Hải Phòng khu vực 3' WHERE ma_hq IN ('03TG');
UPDATE hq_office_catalog SET display_name = 'HQ CK Hoàng Diệu' WHERE ma_hq IN ('61BB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Hoành Mô' WHERE ma_hq IN ('20BC');
UPDATE hq_office_catalog SET display_name = 'HQ CK Hòn Gai' WHERE ma_hq IN ('20CF');
UPDATE hq_office_catalog SET display_name = 'HQ CK Hòn La' WHERE ma_hq IN ('31CD');
UPDATE hq_office_catalog SET display_name = 'HQ CK Kà Tum' WHERE ma_hq IN ('45BE');
UPDATE hq_office_catalog SET display_name = 'HQ CK Khánh Bình' WHERE ma_hq IN ('50BK');
UPDATE hq_office_catalog SET display_name = 'HQ CK Kỳ Hà' WHERE ma_hq IN ('60CB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Lộc Thịnh' WHERE ma_hq IN ('61BC');
UPDATE hq_office_catalog SET display_name = 'HQ CK Lý Vạn' WHERE ma_hq IN ('11G1', '11G2');
UPDATE hq_office_catalog SET display_name = 'HQ CK Mường Khương' WHERE ma_hq IN ('13BC');
UPDATE hq_office_catalog SET display_name = 'HQ CK Mỹ Quý Tây' WHERE ma_hq IN ('48BC');
UPDATE hq_office_catalog SET display_name = 'HQ CK Mỹ Tho' WHERE ma_hq IN ('48CG', '49CG');
UPDATE hq_office_catalog SET display_name = 'HQ CK Mỹ Thới' WHERE ma_hq IN ('50CE');
UPDATE hq_office_catalog SET display_name = 'HQ CK Năm Căn' WHERE ma_hq IN ('59BD');
UPDATE hq_office_catalog SET display_name = 'HQ CK Nghi Sơn' WHERE ma_hq IN ('27F2');
UPDATE hq_office_catalog SET display_name = 'HQ CK Nha Trang' WHERE ma_hq IN ('41CB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Nhơn Trạch' WHERE ma_hq IN ('47NG');
UPDATE hq_office_catalog SET display_name = 'HQ CK Nội Bài' WHERE ma_hq IN ('01B1', '01B5', '01B6');
UPDATE hq_office_catalog SET display_name = 'HQ CK Phú Mỹ' WHERE ma_hq IN ('51C1', '51C2');
UPDATE hq_office_catalog SET display_name = 'HQ CK Phước Tân' WHERE ma_hq IN ('45BD');
UPDATE hq_office_catalog SET display_name = 'HQ CK Pò Peo' WHERE ma_hq IN ('11BH');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Bình Hiệp' WHERE ma_hq IN ('48BD');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Bờ Y' WHERE ma_hq IN ('34PD', '38BC', '38PD');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Buprăng' WHERE ma_hq IN ('40B1');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Cầu Treo' WHERE ma_hq IN ('30BB', '30BI');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Cha Lo' WHERE ma_hq IN ('31BB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Dinh Bà' WHERE ma_hq IN ('49BF', '49BG');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Hà Tiên' WHERE ma_hq IN ('53BC', '53BK', '53CD');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Hoa Lư' WHERE ma_hq IN ('61BA');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Hữu Nghị' WHERE ma_hq IN ('15BB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế La Lay' WHERE ma_hq IN ('32BC');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Lao Bảo' WHERE ma_hq IN ('32BB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Lào Cai' WHERE ma_hq IN ('13BB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Lệ Thanh' WHERE ma_hq IN ('38B1', '38B2');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Long An' WHERE ma_hq IN ('48CF');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Lóng Sập' WHERE ma_hq IN ('12BE', '27BE');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Ma Lù Thàng' WHERE ma_hq IN ('12H1', '12H2');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Móng Cái' WHERE ma_hq IN ('20BB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Mộc Bài' WHERE ma_hq IN ('45B1', '45B2');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Na Mèo' WHERE ma_hq IN ('27B1', '27B2');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Nam Giang' WHERE ma_hq IN ('60BD');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Nậm Cắn' WHERE ma_hq IN ('29BB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Tây Trang' WHERE ma_hq IN ('12B1', '12B2');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Thanh Thủy' WHERE ma_hq IN ('10BB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Thường Phước' WHERE ma_hq IN ('49BB', '49BE');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Tịnh Biên' WHERE ma_hq IN ('50BB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Trà Lĩnh' WHERE ma_hq IN ('11BE');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Vĩnh Xương' WHERE ma_hq IN ('50BD');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quốc tế Xa Mát' WHERE ma_hq IN ('45C1', '45C2');
UPDATE hq_office_catalog SET display_name = 'HQ CK Quy Nhơn' WHERE ma_hq IN ('37CB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Sài Gòn khu vực 1' WHERE ma_hq IN ('02CI');
UPDATE hq_office_catalog SET display_name = 'HQ CK Sài Gòn khu vực 2' WHERE ma_hq IN ('02CV');
UPDATE hq_office_catalog SET display_name = 'HQ CK Sài Gòn khu vực 3' WHERE ma_hq IN ('02H1', '02H2', '02H3');
UPDATE hq_office_catalog SET display_name = 'HQ CK Sài Gòn khu vực 4' WHERE ma_hq IN ('02IK');
UPDATE hq_office_catalog SET display_name = 'HQ CK Săm Pun' WHERE ma_hq IN ('10BD', '10BF');
UPDATE hq_office_catalog SET display_name = 'HQ CK sân bay Cam Ranh' WHERE ma_hq IN ('41AB');
UPDATE hq_office_catalog SET display_name = 'HQ CK sân bay Đà Nẵng' WHERE ma_hq IN ('34AB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Sóc Giang' WHERE ma_hq IN ('11BF');
UPDATE hq_office_catalog SET display_name = 'HQ CK Tà Lùng' WHERE ma_hq IN ('11B1', '11B2');
UPDATE hq_office_catalog SET display_name = 'HQ CK Tân Sơn Nhất' WHERE ma_hq IN ('02B1');
UPDATE hq_office_catalog SET display_name = 'HQ CK Tân Thanh' WHERE ma_hq IN ('15BE');
UPDATE hq_office_catalog SET display_name = 'HQ CK Thanh Hóa' WHERE ma_hq IN ('27F1');
UPDATE hq_office_catalog SET display_name = 'HQ CK Thanh Thủy' WHERE ma_hq IN ('29BH');
UPDATE hq_office_catalog SET display_name = 'HQ CK Tổng hợp Bình Dương' WHERE ma_hq IN ('43CN');
UPDATE hq_office_catalog SET display_name = 'HQ CK Trà Vinh' WHERE ma_hq IN ('54CF');
UPDATE hq_office_catalog SET display_name = 'HQ CK Vạn Gia' WHERE ma_hq IN ('20CE');
UPDATE hq_office_catalog SET display_name = 'HQ CK Vân Phong' WHERE ma_hq IN ('41PE');
UPDATE hq_office_catalog SET display_name = 'HQ CK Vĩnh Hội Đông' WHERE ma_hq IN ('50BC');
UPDATE hq_office_catalog SET display_name = 'HQ CK Vĩnh Long' WHERE ma_hq IN ('54CD');
UPDATE hq_office_catalog SET display_name = 'HQ CK Vũng Áng' WHERE ma_hq IN ('30F1', '30F2');
UPDATE hq_office_catalog SET display_name = 'HQ CK Vũng tàu' WHERE ma_hq IN ('51CB');
UPDATE hq_office_catalog SET display_name = 'HQ CK Xín Mần' WHERE ma_hq IN ('10BC');
UPDATE hq_office_catalog SET display_name = 'HQ CK Xuân Hải' WHERE ma_hq IN ('30CC');
`;

// Rollback khoi phuc dung cac ten dai migration 026 da viet cho nhom nay.
const down = `
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu A Đớt' WHERE ma_hq IN ('33BA');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Bát Xát' WHERE ma_hq IN ('13BD');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Bắc Phong Sinh' WHERE ma_hq IN ('20BD');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Buprăng' WHERE ma_hq IN ('41B1');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Cà Roòng' WHERE ma_hq IN ('31BF');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Bình Thuận' WHERE ma_hq IN ('41NM', '47NM');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Cái Mép' WHERE ma_hq IN ('51CI');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Cam Ranh' WHERE ma_hq IN ('41CC');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Cát Lở' WHERE ma_hq IN ('51BE');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Cẩm Phả' WHERE ma_hq IN ('20CG');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Cần Thơ' WHERE ma_hq IN ('54CB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Chân Mây' WHERE ma_hq IN ('33CC', '33CF');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Côn Đảo' WHERE ma_hq IN ('51CH');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Cửa Lò' WHERE ma_hq IN ('29CC');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Cửa Việt' WHERE ma_hq IN ('32CD');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Dung Quất' WHERE ma_hq IN ('35CB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Đà Nẵng' WHERE ma_hq IN ('34CE');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Đình Vũ' WHERE ma_hq IN ('03EE');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Đồng Nai' WHERE ma_hq IN ('47D1', '47D2', '47D3');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Đồng Tháp' WHERE ma_hq IN ('49C1', '49C2');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Hải Phòng khu vực 1' WHERE ma_hq IN ('03CC');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Hải Phòng khu vực 2' WHERE ma_hq IN ('03CE');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Hải Phòng khu vực 3' WHERE ma_hq IN ('03TG');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Hòn Gai' WHERE ma_hq IN ('20CF');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Hòn La' WHERE ma_hq IN ('31CD');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Kỳ Hà' WHERE ma_hq IN ('60CB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Mỹ Tho' WHERE ma_hq IN ('48CG', '49CG');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Mỹ Thới' WHERE ma_hq IN ('50CE');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Năm Căn' WHERE ma_hq IN ('59BD');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Nghi Sơn' WHERE ma_hq IN ('27F2');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Nha Trang' WHERE ma_hq IN ('41CB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Nhơn Trạch' WHERE ma_hq IN ('47NG');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Phú Mỹ' WHERE ma_hq IN ('51C1', '51C2');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng quốc tế Long An' WHERE ma_hq IN ('48CF');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Quy Nhơn' WHERE ma_hq IN ('37CB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Sài Gòn khu vực 1' WHERE ma_hq IN ('02CI');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Sài Gòn khu vực 2' WHERE ma_hq IN ('02CV');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Sài Gòn khu vực 3' WHERE ma_hq IN ('02H1', '02H2', '02H3');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Sài Gòn khu vực 4' WHERE ma_hq IN ('02IK');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Thanh Hóa' WHERE ma_hq IN ('27F1');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng tổng hợp Bình Dương' WHERE ma_hq IN ('43CN');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Trà Vinh' WHERE ma_hq IN ('54CF');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Vạn Gia' WHERE ma_hq IN ('20CE');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Vân Phong' WHERE ma_hq IN ('41PE');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Vũng Áng' WHERE ma_hq IN ('30F1', '30F2');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Vũng tàu' WHERE ma_hq IN ('51CB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cảng Xuân Hải' WHERE ma_hq IN ('30CC');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Chi Ma' WHERE ma_hq IN ('15BC');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Cốc Nam' WHERE ma_hq IN ('15BD');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu cửa khẩu quốc tế Ma Lù Thàng' WHERE ma_hq IN ('12H1', '12H2');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu ga đường sắt quốc tế Đồng Đăng' WHERE ma_hq IN ('15SI');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu ga đường sắt quốc tế Lào Cai' WHERE ma_hq IN ('13G1', '13G2');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Hoàng Diệu' WHERE ma_hq IN ('61BB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Hoành Mô' WHERE ma_hq IN ('20BC');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Kà Tum' WHERE ma_hq IN ('45BE');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Khánh Bình' WHERE ma_hq IN ('50BK');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Lộc Thịnh' WHERE ma_hq IN ('61BC');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Lý Vạn' WHERE ma_hq IN ('11G1', '11G2');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Mường Khương' WHERE ma_hq IN ('13BC');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Mỹ Quý Tây' WHERE ma_hq IN ('48BC');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Phước Tân' WHERE ma_hq IN ('45BD');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Pò Peo' WHERE ma_hq IN ('11BH');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Bình Hiệp' WHERE ma_hq IN ('48BD');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Bờ Y' WHERE ma_hq IN ('34PD', '38BC', '38PD');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Buprăng' WHERE ma_hq IN ('40B1');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Cầu Treo' WHERE ma_hq IN ('30BB', '30BI');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Cha Lo' WHERE ma_hq IN ('31BB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Dinh Bà' WHERE ma_hq IN ('49BF', '49BG');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Hà Tiên' WHERE ma_hq IN ('53BC', '53BK', '53CD');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Hoa Lư' WHERE ma_hq IN ('61BA');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Hữu Nghị' WHERE ma_hq IN ('15BB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế La Lay' WHERE ma_hq IN ('32BC');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Lao Bảo' WHERE ma_hq IN ('32BB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Lào Cai' WHERE ma_hq IN ('13BB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Lệ Thanh' WHERE ma_hq IN ('38B1', '38B2');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Lóng Sập' WHERE ma_hq IN ('12BE', '27BE');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Móng Cái' WHERE ma_hq IN ('20BB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Mộc Bài' WHERE ma_hq IN ('45B1', '45B2');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Na Mèo' WHERE ma_hq IN ('27B1', '27B2');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Nam Giang' WHERE ma_hq IN ('60BD');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Nậm Cắn' WHERE ma_hq IN ('29BB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Tây Trang' WHERE ma_hq IN ('12B1', '12B2');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Thanh Thủy' WHERE ma_hq IN ('10BB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Thường Phước' WHERE ma_hq IN ('49BB', '49BE');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Tịnh Biên' WHERE ma_hq IN ('50BB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Trà Lĩnh' WHERE ma_hq IN ('11BE');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Vĩnh Xương' WHERE ma_hq IN ('50BD');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu quốc tế Xa Mát' WHERE ma_hq IN ('45C1', '45C2');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Săm Pun' WHERE ma_hq IN ('10BD', '10BF');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu sân bay quốc tế Cam Ranh' WHERE ma_hq IN ('41AB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu sân bay quốc tế Đà Nẵng' WHERE ma_hq IN ('34AB');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu sân bay quốc tế Nội Bài' WHERE ma_hq IN ('01B1', '01B5', '01B6');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu sân bay quốc tế Tân Sơn Nhất' WHERE ma_hq IN ('02B1');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Sóc Giang' WHERE ma_hq IN ('11BF');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Tà Lùng' WHERE ma_hq IN ('11B1', '11B2');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Tân Thanh' WHERE ma_hq IN ('15BE');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Thanh Thủy' WHERE ma_hq IN ('29BH');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Vĩnh Hội Đông' WHERE ma_hq IN ('50BC');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Vĩnh Long' WHERE ma_hq IN ('54CD');
UPDATE hq_office_catalog SET display_name = 'HQ Cửa khẩu Xín Mần' WHERE ma_hq IN ('10BC');
`;

export const migration027: MigrationFile = {
  version: 27,
  name: 'hq_office_ck_short_names',
  up: up.trim(),
  down: down.trim(),
  checksum: computeChecksum(up.trim()),
};
