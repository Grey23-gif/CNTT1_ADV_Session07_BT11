# Kế hoạch sửa lỗi Đặt lịch lặp hằng tuần (`ex11/app`)

## Nguyên tắc
- Tuân thủ toàn bộ quy ước trong `AGENTS.md` (giao diện & báo lỗi tiếng Việt; nút chính `#b3121b`, bo góc `8px`; ngày hiển thị dạng `Thứ Hai, 14/12`, API/DB giữ `YYYY-MM-DD`; xóa mềm bằng `cancelled_at`; đổi lịch = hủy dòng cũ + thêm dòng mới; trình bày bằng thẻ; hỏi xác nhận trước khi hủy).
- Thực hiện theo đúng thứ tự ưu tiên từ mức nguy hiểm **cao** đến **thấp**.

## Thứ tự thực hiện

### Giai đoạn 1 — Xử lý lỗi mức nguy hiểm CAO
1. **Sửa "Hủy các buổi còn lại" không hủy các buổi trước đó (Mục #1 — `code sai`)**
   - `server/index.js`: Truy vấn `SELECT id, date, series_id FROM bookings WHERE id = ? AND cancelled_at IS NULL`. Khi `scope === 'following'` và có `series_id`, cập nhật `WHERE series_id = ? AND date >= ? AND cancelled_at IS NULL`. Trả `{ok: true, cancelledCount: result.changes}`.
   - `src/MyBookings.jsx`: Khi `scope === 'following'`, chỉ loại khỏi state các buổi thỏa `item.seriesId === target.seriesId && item.date >= target.date`.
2. **Chặn đặt lịch ngày đã qua & bảo vệ lịch đã qua khỏi hủy/đổi giờ (Mục #5, #6 — `spec không nói`)**
   - `server/index.js`: Thêm hàm `getTodayIso()` theo giờ địa phương (`YYYY-MM-DD`).
     - `POST /api/bookings`: Từ chối `400` (`Không thể đặt lịch cho ngày đã qua`) nếu `date < today`.
     - `PATCH /api/bookings/:id/cancel`: Từ chối `400` (`Không thể hủy lịch đã qua`) nếu `current.date < today`.
     - `PATCH /api/bookings/:id/reschedule`: Từ chối `400` (`Không thể đổi giờ lịch đã qua`) nếu `existing.date < today`.
   - `src/BookingForm.jsx`: Đặt ngày mặc định động bằng ngày hôm nay (`getTodayIso()`), gắn `min={today}` trên `<input type="date">`, kiểm tra trước khi gửi.
   - `src/MyBookings.jsx`: Với buổi có `booking.date < today`, hiển thị nhãn `"Đã qua"` và ẩn nút `"Đổi giờ"`, `"Hủy lịch"`.
3. **Giữ `series_id` khi đổi giờ 1 buổi trong chuỗi (Mục #4 — `spec không nói`)**
   - `server/index.js`: Trong `PATCH /api/bookings/:id/reschedule`, chọn thêm cột `series_id` từ dòng cũ và ghi lại `series_id` khi `INSERT` dòng mới.
4. **Giới hạn số tuần lặp 1..12 (Mục #2 — `code sai`)**
   - `server/index.js`: Kiểm tra `!Number.isInteger(weeks) || weeks < 1 || weeks > 12` → trả `400` (`Số tuần phải là số nguyên từ 1 đến 12`).
   - `src/BookingForm.jsx`: Đổi `max="52"` thành `max="12"`, hiển thị rõ gợi ý `1 là không lặp, tối đa 12 tuần`.
5. **Luồng trùng một vài tuần có 2 lựa chọn "Đặt các tuần còn trống" / "Thôi" (Mục #3 — `code sai`)**
   - `server/index.js`:
     - Tách `dates` thành `busy` (trùng) và `free` (còn trống).
     - Nếu `busy.length > 0`:
       - Nếu `free.length === 0`: trả `409` với `{error: 'Tất cả các tuần đều đã có người đặt trong giờ này', conflictDates: busy, availableDates: []}`.
       - Nếu `free.length > 0` và `!skipConflicts`: chưa chèn gì, trả `409` với `{error: 'Một số tuần đã có người đặt trong giờ này', conflictDates: busy, availableDates: free}`.
       - Nếu `free.length > 0` và `skipConflicts === true`: chèn các ngày trong `free` trong một transaction (`BEGIN/COMMIT`), chỉ tạo `seriesId` khi `free.length > 1`; trả `201` với `{ok: true, createdCount: free.length, skippedDates: busy, createdDates: free}`.
   - `src/BookingForm.jsx` & `src/styles.css`:
     - Khi nhận `409` có `availableDates.length > 0`: hiển thị khung cảnh báo liệt kê ngày trùng theo định dạng `Thứ Hai, 14/12`, kèm số tuần còn trống và 2 nút **"Đặt các tuần còn trống"** (nút chính `#b3121b`, bo góc `8px`) và **"Thôi"** (nút phụ).
     - Khi bấm **"Thôi"**: đóng khung cảnh báo, không đặt buổi nào, hiển thị thông báo đã thôi.
     - Khi người dùng sửa bất kỳ trường nào trên form: tự động xóa trạng thái cảnh báo trùng cũ.

### Giai đoạn 2 — Xử lý lỗi mức nguy hiểm THẤP
6. **Trùng toàn bộ các tuần (Mục #7 — `spec không nói`)**: Khi `availableDates.length === 0`, chỉ liệt kê ngày trùng và báo lỗi, không hiện nút "Đặt các tuần còn trống".
7. **Chỉ còn 1 tuần trống khi bỏ qua tuần trùng & nhãn "Lặp hằng tuần" (Mục #8, #9 — `spec không nói` & `spec sai`)**: `seriesId = targetDates.length > 1 ? randomUUID() : null`.
8. **Chuẩn hóa định dạng ngày dùng chung & thông báo lỗi (Mục #10 — `code sai`)**: Tạo helper `src/dateUtils.js` (`formatDate`, `getTodayIso`) dùng chung giữa `BookingForm.jsx` và `MyBookings.jsx`.
9. **Validate tiêu đề rỗng / chỉ khoảng trắng (Mục #11 — `spec không nói`)**: Trim `title` và `owner` ở backend, từ chối chuỗi rỗng với lỗi `400`.

## Kế hoạch kiểm thử sau khi sửa
1. Chạy `npm run build` kiểm tra build sạch không lỗi.
2. Khởi chạy server + web trên dữ liệu sạch (xóa `server/data.db`), kiểm tra đầy đủ:
   - TC1: Đặt 13 tuần → bị từ chối.
   - TC2: Có lịch ở tuần 2, đặt 3 tuần → thấy danh sách ngày trùng dạng `Thứ X, DD/MM` và 2 nút `"Đặt các tuần còn trống"` / `"Thôi"`; bấm `"Thôi"` không tạo lịch; bấm `"Đặt các tuần còn trống"` tạo đúng 2 buổi có cùng `series_id`.
   - TC3: Chuỗi 3 tuần, hủy các buổi còn lại từ tuần 2 → tuần 1 còn nguyên, tuần 2 và 3 có `cancelled_at` trong DB.
   - TC4: Đặt ngày đã qua bị từ chối; buổi đã qua hiển thị `"Đã qua"` và không cho hủy/đổi giờ.
   - TC5: Đổi giờ tuần 2 trong chuỗi 3 tuần → giữ nguyên `series_id` và nhãn `"Lặp hằng tuần"`; sau đó hủy các buổi còn lại từ tuần 1 → hủy đủ cả 3 buổi (gồm cả buổi tuần 2 đã đổi giờ).
   - TC6: Trùng toàn bộ các tuần → không hiện nút `"Đặt các tuần còn trống"`.
   - TC7: Đặt 2 tuần bị trùng 1 tuần, chọn `"Đặt các tuần còn trống"` → tạo 1 buổi với `series_id = null` (không gắn nhãn `"Lặp hằng tuần"`).
3. Chạy `npm run show:bookings` đối chiếu từng dòng dữ liệu (`cancelled_at`, `series_id`) và chụp ảnh màn hình lưu vào `evidence/`.
