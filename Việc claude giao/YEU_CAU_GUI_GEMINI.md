# Nội dung gửi cho Gemini (dán nguyên)

Mình đang làm chức năng Hình học không gian (hhkg) của web Dobai. Mình đính kèm gói "kéo đỉnh theo GeoGebra". Hãy đọc KE_HOACH_KEO_DINH_THEO_GEOGEBRA.md rồi làm theo lộ trình P0 → P1 (làm P2 sau khi mình xác nhận P1 chạy tốt).

VẤN ĐỀ (xem video và số liệu trong §1): khi kéo một đỉnh, chỉ đỉnh đó dịch chuyển; đáy hình vuông bị méo, S không còn ⊥ đáy mà dấu góc vuông vẫn hiện; kéo đỉnh phụ thuộc (S, O) thì ràng buộc bị xóa âm thầm.

YÊU CẦU:
1. Tạo Dobai/js/hhkg-constraints.js (hàm thuần, không đụng DOM) đúng hợp đồng API ở §5: analyzeVertexRoles, inferConstructionFromScene, applyVertexDrag, evaluateRightAngles (và beginVertexDrag nếu kịp).
2. Làm theo nguyên lý GeoGebra: hình là đồ thị phụ thuộc; chỉ đỉnh tự do được đặt trực tiếp; đỉnh phụ thuộc được tính lại theo thứ tự topo; đỉnh "thẳng đứng trên" bị chặn khi kéo ngang (không xóa def); đỉnh phụ thuộc khác dùng "kéo ngược" (§4.4). Hãy đối chiếu hành vi GeoGebra với tài liệu chính thức của GeoGebra rồi báo mình chỗ nào bạn làm khác.
3. Thêm def mới (rotInPlane…) và CẬP NHẬT sanitizeDef, describeVertexConstraint, bộ lọc tham chiếu treo, xuất GeoGebra để def mới không bị xóa.
4. Gọi inferConstructionFromScene sau refineAiGeometryPayload và khi mở cảnh đã lưu để cảnh do AI tạo (tọa độ thô) cũng kéo đúng. KHÔNG đổi schema JSON của AI, KHÔNG sửa api-worker.js.
5. Nối vào UI theo §6: handleCanvasVertexDrag dùng applyVertexDrag; khi bị chặn hiện thông báo + làm sáng đỉnh cha; thêm công tắc "Giữ hình dạng" và nút "Gỡ ràng buộc".
6. Chạy được: HHKG_CONSTRAINTS=./Dobai/js/hhkg-constraints.js node --test tests/hhkg-drag.test.mjs → T1–T11 phải xanh (hiện hành vi cũ đỏ 7/11). reference/hhkg-constraints.proto.js chỉ là bản mẫu chạy được cho ca video; hãy viết bản tổng quát, nhanh (không structuredClone trong vòng giải), đừng sao chép nguyên.
7. Tuân thủ mục 9 (ràng buộc dự án) và trả lời lại 4 câu hỏi mở ở mục 10 kèm lựa chọn của bạn.

KHI GỬI LẠI cho mình: (a) các file đã sửa/tạo; (b) kết quả chạy test (dán nguyên đầu ra); (c) danh sách chỗ khác GeoGebra; (d) những gì bạn CHƯA kiểm thử (đặc biệt trên điện thoại thật: kéo 3D/2D, chế độ XY/Z, bắt lưới).
