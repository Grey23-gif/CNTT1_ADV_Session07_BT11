# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào |
|---|---|---|---|
| 1 | Yêu cầu đầy đủ S07 Bài 11: phân tích mọi chỗ lệch giữa `ex11/app` và `docs/specs/weekly-booking.md`, phân loại `code sai / spec sai / spec không nói`, thử thêm tình huống ngoài spec (ngày đã qua, đổi giờ một buổi trong chuỗi, ...), xếp thứ tự sửa theo mức nguy hiểm, không sửa code trước khi quyết, bổ sung spec, lập plan rồi sửa và kiểm lại bằng `npm run show:bookings` + chụp `evidence/`. | Agent chạy thử bản gốc trước khi sửa, tái hiện các lỗi qua API/UI/`npm run show:bookings`, chụp 3 ảnh trước khi sửa (`01`–`03`), lập bảng 11 chỗ lệch trong `answers.md`, cập nhật `docs/specs/weekly-booking.md`, viết `docs/plans/fix-weekly-booking.md`, sau đó mới sửa `server/index.js`, `src/dateUtils.js`, `src/BookingForm.jsx`, `src/MyBookings.jsx`, `src/styles.css`, chạy `npm run build`, kiểm thử toàn bộ kịch bản kèm `npm run show:bookings` và chụp 5 ảnh sau khi sửa (`04`–`08`). | Kiểm tra trực tiếp mã nguồn đã sửa, đối chiếu từng mục trong bảng `answers.md` với spec gốc, xem cả 8 ảnh chụp màn hình trước/sau trong `evidence/`, kiểm tra kết quả `npm run build` và bảng dữ liệu thực tế từ `npm run show:bookings` (cột `cancelled_at` và `series_id`). |

## 2. Quyết định đã chốt

| Tình huống | Bạn chọn | Lý do |
|---|---|---|
| "Hủy các buổi còn lại" từ tuần 2 | Chỉ hủy các buổi cùng `series_id` có `date >= ngày đang chọn`, giữ nguyên buổi trước đó | Đúng spec (Hành vi 4 & TC3) và khắc phục trực tiếp lỗi chị Linh báo (mất buổi đã họp). |
| Số tuần lặp tối đa | Chặn ở `1..12` (UI `max="12"` + backend kiểm số nguyên `1..12`, dùng `noValidate` để hiện thông báo tiếng Việt nhất quán) | Đúng spec (Hành vi 1 & TC1), tránh giữ phòng quá dài (52 tuần) và tránh tooltip tiếng Anh của trình duyệt vi phạm `AGENTS.md`. |
| Một vài tuần bị trùng | Chưa đặt gì, trả `conflictDates` và `availableDates` (ISO `YYYY-MM-DD`), UI hiển thị ngày theo `Thứ Hai, 14/12` kèm 2 nút `"Đặt các tuần còn trống"` và `"Thôi"` | Đúng spec (Hành vi 2 & TC2) và đúng quy ước định dạng ngày của `AGENTS.md`. |
| Trùng toàn bộ các tuần (0 tuần trống) | Chỉ báo lỗi kèm danh sách ngày trùng, không hiện nút `"Đặt các tuần còn trống"` | Tránh nút vô nghĩa tạo 0 buổi; làm rõ chỗ spec chưa nói. |
| Đặt bỏ qua tuần trùng nhưng chỉ còn đúng 1 buổi trống | Tạo buổi đơn (`series_id = null`, không gắn nhãn `"Lặp hằng tuần"`) | Một buổi duy nhất không phải chuỗi lặp; chỉ gắn `series_id` khi số buổi thực tạo ≥ 2. |
| Đổi giờ một buổi trong chuỗi lặp | Đổi giờ riêng buổi đó (hủy mềm dòng cũ, tạo dòng mới) và **giữ nguyên `series_id`** | Buổi đã đổi giờ vẫn thuộc chuỗi lặp, giữ nhãn `"Lặp hằng tuần"` và không bị bỏ sót thành lịch "ma" khi hủy các buổi còn lại từ tuần trước đó. |
| Đặt lịch ngày đã qua | Từ chối (HTTP 400 `"Không thể đặt lịch cho ngày đã qua"`), ngày mặc định form lấy động theo ngày hôm nay (`min={today}`) | Ngăn tạo lịch sử giả trong quá khứ và sửa lỗi form gốc mặc định `2026-12-16` bị quá hạn. |
| Hủy hoặc đổi giờ buổi đã qua | Từ chối ở backend (HTTP 400), giao diện gắn nhãn `"Đã qua"` và ẩn nút thao tác | Bảo vệ lịch sử các buổi đã họp khỏi bị sửa/hủy nhầm. |
| Câu chữ Hành vi 3 trong spec (`"Mỗi buổi là một thẻ có nhãn 'Lặp hằng tuần'"`) | Sửa spec thành `"Mỗi buổi thuộc chuỗi lặp (từ 2 buổi trở lên, có series_id) là một thẻ có nhãn 'Lặp hằng tuần'"` | Loại bỏ sự mơ hồ dễ làm gắn nhãn lặp nhầm cho lịch đơn 1 tuần. |

## 3. Một chỗ agent làm lệch, làm thiếu hoặc tự đoán

- Lệch gì: Trong lần thử chụp ảnh màn hình giao diện đầu tiên và rà soát CSS/validation của `BookingForm.jsx`, có hai điểm kỹ thuật nhỏ cần chủ động chỉnh: (1) quy tắc `form button` cũ trong `src/styles.css` tô đỏ `#b3121b` mọi nút bên trong `<form>`, nếu thêm nút `"Thôi"` mà không giới hạn thành `form button:not(.btn-secondary)` thì nút phụ `"Thôi"` sẽ bị tô đỏ như nút chính; (2) nếu không đặt `noValidate` trên `<form>`, khi nhập `13` tuần trình duyệt hiển thị tooltip tiếng Anh mặc định thay vì thông báo lỗi tiếng Việt theo `AGENTS.md`.
- Phát hiện bằng cách nào: Đọc kỹ `src/styles.css` trước khi sửa và kiểm tra ảnh chụp màn hình giao diện thực tế (`04-after-13-weeks-rejected.png`, `06-after-partial-conflict-options.png`).
- Đã xử lý và kiểm lại ra sao: Đổi selector thành `form button:not(.btn-secondary)` trong `src/styles.css`, thêm `noValidate` trên `<form>` của `src/BookingForm.jsx` để luôn hiện lời báo lỗi tiếng Việt rõ ràng, sau đó build lại (`npm run build`), chạy lại kịch bản kiểm thử toàn diện và mở từng ảnh chụp trong `evidence/` xác nhận nút `"Đặt các tuần còn trống"` màu `#b3121b` bo góc `8px`, nút `"Thôi"` màu trắng viền xám, và lỗi tiếng Việt hiển thị đúng.
