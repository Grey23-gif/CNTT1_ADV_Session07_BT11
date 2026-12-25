# Phân tích sai lệch giữa Sản phẩm (`ex11/app`) và Spec (`docs/specs/weekly-booking.md`)

## 1. Bảng phân tích chi tiết các chỗ lệch và tình huống biên

> Đã kiểm tra thực tế trên phiên bản gốc của `ex11/app` (trước khi sửa code) bằng cả giao diện web, API và `npm run show:bookings`.

| STT | Thao tác | Spec nói | Web làm (trước khi sửa) | Loại | Mức nguy hiểm | Xử lý |
|---|---|---|---|---|---|---|
| 1 | Chuỗi 3 tuần, mở **Lịch của tôi** → bấm **Hủy lịch** → **Hủy các buổi còn lại** từ tuần 2 | "Hủy các buổi còn lại" hủy từ buổi đang chọn về sau; buổi trước đó giữ nguyên (TC3: tuần 1 còn, tuần 2 và 3 mất) | Backend `UPDATE` theo `series_id` không có điều kiện `date >= ngày đang chọn` và UI lọc bỏ toàn bộ `seriesId` → hủy sạch cả tuần 1 (mất luôn buổi đã họp — đúng lỗi chị Linh phản ánh) | `code sai` | `cao` | Sửa backend lọc `WHERE series_id = ? AND date >= ? AND cancelled_at IS NULL` và sửa UI chỉ loại các buổi cùng `seriesId` có `date >= buổi đang chọn` |
| 2 | Đặt chuỗi lặp **13 tuần** (hoặc đến 52 tuần) | Số tuần mặc định 1 (không lặp); chuỗi lặp từ **2 đến 12 tuần**; đặt 13 tuần bị từ chối (TC1) | UI để `max="52"`, backend chấp nhận `1..52` → đặt 13 tuần thành công (`Đã đặt 13 buổi`, chèn 13 dòng vào DB) | `code sai` | `cao` | Sửa UI `max="12"` và backend chỉ cho phép số nguyên `1..12`, từ chối `> 12` (HTTP 400) |
| 3 | Đã có lịch ở tuần 2, đặt chuỗi **3 tuần** cùng phòng và khung giờ | Một vài tuần bị trùng: chưa đặt gì, liệt kê ngày trùng, cho chọn **"Đặt các tuần còn trống"** hoặc **"Thôi"**; chọn đặt tuần trống thì có 2 buổi (TC2) | Trả HTTP 409 với một dòng chữ báo lỗi chung (`Phòng đã có người đặt trong giờ này (04/01/2027)`), **không có** 2 lựa chọn **"Đặt các tuần còn trống"** và **"Thôi"**; backend chưa có chế độ đặt bỏ qua tuần trùng | `code sai` | `cao` | Backend trả 409 kèm `conflictDates` và `availableDates` (ISO `YYYY-MM-DD`), hỗ trợ `skipConflicts: true`; UI hiện danh sách ngày trùng (định dạng `Thứ X, DD/MM`) cùng 2 nút **"Đặt các tuần còn trống"** và **"Thôi"** |
| 4 | Bấm **Đổi giờ** cho 1 buổi (tuần 2) trong chuỗi lặp 3 tuần | Spec chỉ nói "Không làm: sửa hàng loạt", không nói rõ khi đổi giờ 1 buổi thì buổi đó còn thuộc chuỗi hay tách khỏi chuỗi | Backend hủy dòng cũ và thêm dòng mới **không chép `series_id`** (`series_id = NULL`) → buổi đã đổi giờ mất nhãn `"Lặp hằng tuần"` và bị bỏ sót khi bấm "Hủy các buổi còn lại" từ tuần 1 | `spec không nói` | `cao` | Bổ sung vào spec: đổi giờ 1 buổi trong chuỗi chỉ đổi giờ riêng buổi đó và **giữ nguyên `series_id`**; sửa `PATCH /api/bookings/:id/reschedule` chép `series_id` sang dòng mới |
| 5 | Đặt lịch mới vào **ngày đã qua** (ví dụ `2026-12-01` hoặc ngày mặc định `2026-12-16` khi hôm nay là `24/12/2026`) | Spec không nói quy định về đặt lịch ngày đã qua | Form để sẵn `2026-12-16` (đã qua), không có `min`; backend trả 201 và lưu lịch vào quá khứ | `spec không nói` | `cao` | Bổ sung vào spec: không cho đặt lịch cho ngày đã qua (`date < hôm nay`); backend trả 400 `"Không thể đặt lịch cho ngày đã qua"`; UI lấy ngày mặc định là hôm nay và gắn `min={today}` |
| 6 | Bấm **Hủy lịch** hoặc **Đổi giờ** trên buổi có **ngày đã qua** (ví dụ các buổi mẫu `14/12`, `15/12` khi hôm nay là `24/12`) | Spec không nói có cho hủy/đổi giờ buổi đã diễn ra hay không | Web vẫn cho bấm "Đổi giờ" và "Hủy lịch" trên buổi đã qua, có nguy cơ sửa/xóa mất lịch sử cuộc họp đã diễn ra | `spec không nói` | `cao` | Bổ sung vào spec: buổi đã qua (`date < hôm nay`) không thể hủy hoặc đổi giờ; backend trả 400; UI hiển thị trạng thái `"Đã qua"` và ẩn nút thao tác |
| 7 | Đặt chuỗi mà **tất cả các tuần đều bị trùng** (0 tuần còn trống) | Spec chỉ nói "Một vài tuần bị trùng", không nói trường hợp trùng toàn bộ | Trả 409 chung chung; nếu hiện nút "Đặt các tuần còn trống" sẽ vô nghĩa (tạo 0 buổi) | `spec không nói` | `thấp` | Bổ sung vào spec: khi trùng toàn bộ, liệt kê ngày trùng và **không hiện** nút "Đặt các tuần còn trống" |
| 8 | Đặt chuỗi 2 tuần, bị trùng 1 tuần, chọn **"Đặt các tuần còn trống"** (chỉ còn đúng 1 buổi) | Spec không nói buổi duy nhất còn lại có gắn nhãn `"Lặp hằng tuần"` (`series_id`) hay coi là buổi đơn | Chưa có tính năng bỏ qua tuần trùng nên chưa xử lý | `spec không nói` | `thấp` | Bổ sung vào spec: chỉ gắn `series_id` và nhãn `"Lặp hằng tuần"` khi số buổi thực tế tạo ra ≥ 2; nếu chỉ còn 1 buổi thì lưu như buổi đơn (`series_id = NULL`) |
| 9 | Đặt buổi đơn 1 tuần (không lặp) và kiểm tra nhãn `"Lặp hằng tuần"` | Hành vi 3 viết *"Mỗi buổi là một thẻ có nhãn 'Lặp hằng tuần'"* — diễn đạt thiếu cụm *"trong chuỗi lặp"*, dễ gây hiểu nhầm buổi đơn cũng gắn nhãn | Web chỉ gắn nhãn `"Lặp hằng tuần"` khi có `seriesId` (buổi đơn không có nhãn) | `spec sai` | `thấp` | Sửa câu chữ Hành vi 3 trong spec thành *"Mỗi buổi **thuộc chuỗi lặp** (từ 2 buổi trở lên, có `series_id`) là một thẻ có nhãn 'Lặp hằng tuần'"* |
| 10 | Hiển thị ngày trùng và thông báo lỗi khi nhập số tuần ngoài biên (`0`, `-1`, `13`, `53`) | `AGENTS.md` quy ước ngày hiển thị `Thứ Hai, 14/12`, API giữ `YYYY-MM-DD`; spec quy định 1 (không lặp) hoặc 2–12 tuần | API ghép ngày trùng dạng `04/01/2027` (`DD/MM/YYYY`) vào chuỗi lỗi; thông báo lỗi số tuần ghi `"Số tuần lặp phải từ 2 đến 52"` (sai cả biên 1 và biên 12) | `code sai` | `thấp` | API trả `conflictDates` dạng `YYYY-MM-DD`, UI format thành `Thứ Hai, 04/01`; sửa thông báo lỗi thành `"Số tuần phải là số nguyên từ 1 đến 12"` |
| 11 | Đặt lịch với nội dung (tiêu đề) **chỉ gồm khoảng trắng** (`"   "`) | Spec không nói rõ việc chuẩn hóa khoảng trắng tiêu đề | Backend kiểm tra `!title` nên chấp nhận `"   "` và lưu tiêu đề rỗng vào DB | `spec không nói` | `thấp` | Bổ sung quy tắc validate trong spec và code: `trim()` tiêu đề, từ chối nếu rỗng |

## 2. Thứ tự ưu tiên sửa theo mức nguy hiểm

### Nhóm mức nguy hiểm CAO (sửa trước)
1. **#1 (`code sai`) — Lỗi "Hủy các buổi còn lại" hủy luôn các buổi trước đó**: Mất dữ liệu lịch sử/các buổi đã họp, trực tiếp gây ra sự cố chị Linh báo.
2. **#5 & #6 (`spec không nói`) — Đặt/hủy/đổi giờ lịch ngày đã qua**: Ngăn tạo lịch ảo trong quá khứ và bảo vệ các buổi đã họp khỏi bị sửa/hủy nhầm.
3. **#4 (`spec không nói`) — Mất `series_id` khi đổi giờ 1 buổi trong chuỗi**: Ngăn tình trạng buổi bị tách khỏi chuỗi và sót phòng "ma" khi hủy các buổi còn lại.
4. **#2 (`code sai`) — Cho phép đặt tới 52 tuần thay vì 12 tuần**: Ngăn chiếm dụng phòng kéo dài sai quy định và đạt Tiêu chí nghiệm thu 1.
5. **#3 (`code sai`) — Thiếu luồng "Đặt các tuần còn trống" / "Thôi" khi trùng một phần**: Hoàn thiện tính năng cốt lõi theo Tiêu chí nghiệm thu 2.

### Nhóm mức nguy hiểm THẤP (sửa sau)
6. **#7 (`spec không nói`) — Trùng toàn bộ các tuần**: Không hiển thị nút đặt tuần trống khi không còn tuần nào.
7. **#8 (`spec không nói`) & #9 (`spec sai`) — Nhãn "Lặp hằng tuần" và trường hợp còn 1 buổi trống**: Làm rõ spec và chỉ cấp `series_id` khi thực tạo ≥ 2 buổi.
8. **#10 (`code sai`) — Chuẩn hóa định dạng ngày `Thứ Hai, 14/12` và thông báo lỗi số tuần `1..12`**.
9. **#11 (`spec không nói`) — Chặn tiêu đề chỉ chứa khoảng trắng**.

## 3. Tài liệu đã cập nhật và lập mới trước khi sửa code
- Spec đã bổ sung & chỉnh sửa: [`docs/specs/weekly-booking.md`](docs/specs/weekly-booking.md)
- Kế hoạch sửa lỗi chi tiết: [`docs/plans/fix-weekly-booking.md`](docs/plans/fix-weekly-booking.md)

## 4. Kết quả kiểm thử lại sau khi sửa và đối chiếu `npm run show:bookings`

| STT | Kịch bản kiểm thử | Kết quả sau khi sửa | Đối chiếu `npm run show:bookings` / Trạng thái |
|---|---|---|---|
| 1 | Đặt chuỗi **13 tuần** (`28/12/2026`, 09:00–10:00) | UI báo lỗi `"Số tuần phải là số nguyên từ 1 đến 12"` (HTTP 400) | Không có dòng nào được thêm vào DB — **Đạt (TC1)** |
| 2 | Có lịch ở tuần 2 (`04/01/2027`), đặt chuỗi **3 tuần** (`28/12/2026`, 10:00–11:00) | Khung cảnh báo liệt kê ngày trùng `Thứ Hai, 04/01`, còn trống 2 tuần (`Thứ Hai, 28/12; Thứ Hai, 11/01`), có 2 nút `"Đặt các tuần còn trống"` và `"Thôi"`. Bấm `"Thôi"` không tạo lịch; bấm `"Đặt các tuần còn trống"` báo `"Đã đặt 2 buổi (đã bỏ qua 1 tuần bị trùng)"` | DB có 2 dòng `id 7` (`2026-12-28`) và `id 8` (`2027-01-11`) cùng chung `series_id`, `cancelled_at = null` — **Đạt (TC2)** |
| 3 | Chuỗi 3 tuần (`29/12`, `05/01`, `12/01`), bấm **"Hủy các buổi còn lại"** từ tuần 2 | UI giữ lại đúng thẻ tuần 1 (`Thứ Ba, 29/12`), ẩn tuần 2 và tuần 3 | DB: `id 9` (`2026-12-29`) có `cancelled_at = null`; `id 10` (`2027-01-05`) và `id 11` (`2027-01-12`) đều được ghi `cancelled_at` (xóa mềm, không mất dòng) — **Đạt (TC3)** |
| 4 | Đặt lịch vào **ngày đã qua** (`2026-12-01`) | UI báo lỗi `"Không thể đặt lịch cho ngày đã qua"` (HTTP 400); ngày mặc định form là hôm nay (`min={today}`) | Không tạo dòng mới trong DB — **Đạt (TC4)** |
| 5 | **Hủy / Đổi giờ** buổi đã qua (`2026-12-14`, `2026-12-15`) | UI hiển thị nhãn `"Đã qua"`, ẩn nút thao tác; gọi trực tiếp API trả 400 (`Không thể hủy lịch đã qua` / `Không thể đổi giờ lịch đã qua`) | Dòng `id 1`, `id 2` giữ nguyên `cancelled_at = null` — **Đạt (TC4)** |
| 6 | **Đổi giờ tuần 2** trong chuỗi 3 tuần (`Chuỗi đổi giờ`), rồi bấm **"Hủy các buổi còn lại"** từ tuần 1 | Dòng mới (`id 15`, 16:00–17:00) giữ nguyên `series_id` của chuỗi và vẫn có nhãn `"Lặp hằng tuần"`. Khi hủy các buổi còn lại từ tuần 1, cả 3 buổi (`id 12`, `id 14`, `id 15`) đều bị hủy (`cancelledCount = 3`) | Dòng cũ `id 13` và 3 dòng sau hủy (`id 12`, `id 14`, `id 15`) đều có cùng `series_id` và được ghi `cancelled_at` — **Đạt (TC5)** |
| 7 | **Trùng toàn bộ** các tuần (0 tuần trống) | API trả 409 với `availableDates: []`; UI chỉ báo lỗi kèm ngày trùng, không hiện nút `"Đặt các tuần còn trống"` | Không tạo dòng nào — **Đạt (TC6)** |
| 8 | Đặt chuỗi 2 tuần, trùng 1 tuần, chọn **"Đặt các tuần còn trống"** (chỉ còn 1 tuần) | Tạo 1 buổi đơn | DB: `id 5` có `series_id = null` (không gắn nhãn lặp) — **Đạt** |
| 9 | Đặt lịch tiêu đề chỉ gồm khoảng trắng (`"   "`) | API trả 400 `"Thông tin chưa hợp lệ"` | Không tạo dòng nào — **Đạt** |
| 10 | Build sản phẩm (`npm run build`) | `vite build` thành công, không lỗi | **Đạt** |

### Dữ liệu thực tế trích từ `npm run show:bookings` sau kiểm thử

```text
┌─────────┬────┬─────────┬───────┬──────────────────────────┬──────────────┬────────────┬──────────┬────────────────────────────┬────────────────────────────────────────┐
│ (index) │ id │ room_id │ owner │ title                    │ date         │ start_time │ end_time │ cancelled_at               │ series_id                              │
├─────────┼────┼─────────┼───────┼──────────────────────────┼──────────────┼────────────┼──────────┼────────────────────────────┼────────────────────────────────────────┤
│ 0       │ 1  │ 1       │ 'Nam' │ 'Họp nhóm tuần'          │ '2026-12-14' │ '09:00'    │ '10:00'  │ null                       │ null                                   │
│ 1       │ 2  │ 3       │ 'Nam' │ 'Demo cho khách'         │ '2026-12-15' │ '14:00'    │ '15:30'  │ null                       │ null                                   │
│ 2       │ 3  │ 2       │ 'Hà'  │ 'Phỏng vấn'              │ '2026-12-14' │ '13:30'    │ '14:30'  │ null                       │ null                                   │
│ 3       │ 4  │ 1       │ 'Hà'  │ 'Chặn 1/2 tuần'          │ '2027-01-18' │ '13:00'    │ '14:00'  │ null                       │ null                                   │
│ 4       │ 5  │ 1       │ 'Nam' │ 'Đặt 2 tuần còn 1'       │ '2027-01-11' │ '13:00'    │ '14:00'  │ '2026-12-24T07:10:05.217Z' │ null                                   │
│ 5       │ 6  │ 2       │ 'Hà'  │ 'Lịch chắn tuần 2'       │ '2027-01-04' │ '10:00'    │ '11:00'  │ null                       │ null                                   │
│ 6       │ 7  │ 2       │ 'Nam' │ 'Họp dự án 3 tuần'       │ '2026-12-28' │ '10:00'    │ '11:00'  │ null                       │ 'aa2d8588-5468-4998-b922-04b624b4ecef' │
│ 7       │ 8  │ 2       │ 'Nam' │ 'Họp dự án 3 tuần'       │ '2027-01-11' │ '10:00'    │ '11:00'  │ null                       │ 'aa2d8588-5468-4998-b922-04b624b4ecef' │
│ 8       │ 9  │ 3       │ 'Nam' │ 'Giao ban tuần (3 buổi)' │ '2026-12-29' │ '15:00'    │ '16:00'  │ null                       │ '1d2860ef-ef39-43a5-b524-30ac51565176' │
│ 9       │ 10 │ 3       │ 'Nam' │ 'Giao ban tuần (3 buổi)' │ '2027-01-05' │ '15:00'    │ '16:00'  │ '2026-12-24T07:10:15.206Z' │ '1d2860ef-ef39-43a5-b524-30ac51565176' │
│ 10      │ 11 │ 3       │ 'Nam' │ 'Giao ban tuần (3 buổi)' │ '2027-01-12' │ '15:00'    │ '16:00'  │ '2026-12-24T07:10:15.206Z' │ '1d2860ef-ef39-43a5-b524-30ac51565176' │
│ 11      │ 12 │ 1       │ 'Nam' │ 'Chuỗi đổi giờ'          │ '2026-12-30' │ '14:00'    │ '15:00'  │ '2026-12-24T07:10:16.539Z' │ '7929cda4-5fab-42f0-98c1-e472192a8000' │
│ 12      │ 13 │ 1       │ 'Nam' │ 'Chuỗi đổi giờ'          │ '2027-01-06' │ '14:00'    │ '15:00'  │ '2026-12-24T07:10:13.972Z' │ '7929cda4-5fab-42f0-98c1-e472192a8000' │
│ 13      │ 14 │ 1       │ 'Nam' │ 'Chuỗi đổi giờ'          │ '2027-01-13' │ '14:00'    │ '15:00'  │ '2026-12-24T07:10:16.539Z' │ '7929cda4-5fab-42f0-98c1-e472192a8000' │
│ 14      │ 15 │ 1       │ 'Nam' │ 'Chuỗi đổi giờ'          │ '2027-01-06' │ '16:00'    │ '17:00'  │ '2026-12-24T07:10:16.539Z' │ '7929cda4-5fab-42f0-98c1-e472192a8000' │
└─────────┴────┴─────────┴───────┴──────────────────────────┴──────────────┴────────────┴──────────┴────────────────────────────┴────────────────────────────────────────┘
```

## 5. Danh sách ảnh chụp bằng chứng (`evidence/`)
- `evidence/01-before-13-weeks-accepted.png` — Trước khi sửa: đặt 13 tuần được chấp nhận (`Đã đặt 13 buổi`).
- `evidence/02-before-partial-conflict-no-options.png` — Trước khi sửa: trùng tuần 2 chỉ báo lỗi text `(04/01/2027)`, không có 2 lựa chọn.
- `evidence/03-before-cancel-following-wiped-week1.png` — Trước khi sửa: hủy các buổi còn lại từ tuần 2 làm mất sạch cả tuần 1 (`Giao ban tuần (3 buổi)` còn 0 thẻ).
- `evidence/04-after-13-weeks-rejected.png` — Sau khi sửa: đặt 13 tuần bị từ chối bằng thông báo tiếng Việt.
- `evidence/05-after-past-date-rejected.png` — Sau khi sửa: đặt ngày đã qua bị từ chối.
- `evidence/06-after-partial-conflict-options.png` — Sau khi sửa: trùng tuần 2 liệt kê ngày trùng (`Thứ Hai, 04/01`) kèm 2 nút `"Đặt các tuần còn trống"` và `"Thôi"`.
- `evidence/07-after-book-available-weeks.png` — Sau khi sửa: chọn `"Đặt các tuần còn trống"` tạo đúng 2 buổi.
- `evidence/08-after-my-bookings-verified.png` — Sau khi sửa: màn hình **Lịch của tôi** xác nhận tuần 1 còn nguyên sau khi hủy các buổi còn lại từ tuần 2, buổi đổi giờ giữ nhãn `"Lặp hằng tuần"`, buổi đã qua hiện `"Đã qua"`.
