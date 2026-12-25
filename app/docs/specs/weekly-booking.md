# Spec: Đặt lịch lặp hằng tuần

## Vấn đề
Họp giao ban tuần nào cũng có mà phải đặt từng tuần.

## Phạm vi
- Làm: đặt chuỗi 2 đến 12 tuần cùng thứ, cùng giờ; hủy một buổi hoặc các buổi còn lại.
- Không làm: chọn nhiều thứ trong tuần; ngày kết thúc; sửa hàng loạt.

## Hành vi
1. Số tuần mặc định 1 (không lặp). Chuỗi lặp từ 2 đến 12 tuần; từ chối số tuần không phải số nguyên trong khoảng 1 đến 12 (ví dụ 0, số âm, 13 trở lên) với thông báo lỗi rõ ràng.
2. Một vài tuần bị trùng: chưa đặt gì, liệt kê ngày trùng (hiển thị dạng `Thứ Hai, 14/12`, API giữ `YYYY-MM-DD`), cho chọn "Đặt các tuần còn trống" hoặc "Thôi".
   - Nếu tất cả các tuần đều bị trùng (không còn tuần trống): chưa đặt gì, liệt kê ngày trùng và không hiện lựa chọn "Đặt các tuần còn trống".
   - Nếu chọn "Đặt các tuần còn trống" mà chỉ còn đúng 1 tuần trống: đặt như một buổi đơn (không gắn `series_id`, không có nhãn "Lặp hằng tuần"); nếu còn từ 2 tuần trống trở lên thì gắn chung một `series_id` và có nhãn "Lặp hằng tuần".
3. Mỗi buổi **thuộc chuỗi lặp** (từ 2 buổi trở lên, có `series_id`) là một thẻ có nhãn "Lặp hằng tuần". Buổi đặt đơn (1 tuần) không có nhãn này.
4. "Hủy các buổi còn lại" hủy từ buổi đang chọn về sau (`date >= ngày của buổi đang chọn` trong cùng `series_id`); các buổi trước đó giữ nguyên.
5. Không cho đặt lịch mới vào ngày đã qua (`date < ngày hiện tại`). Ngày mặc định trên biểu mẫu đặt phòng là ngày hiện tại. Nội dung cuộc họp không được để trống hoặc chỉ gồm khoảng trắng.
6. Không cho hủy hoặc đổi giờ đối với buổi có ngày đã qua (`date < ngày hiện tại`); giao diện hiển thị trạng thái "Đã qua" và không cho thao tác sửa/hủy.
7. Đổi giờ một buổi trong chuỗi lặp chỉ đổi giờ riêng buổi đó (hủy mềm dòng cũ, tạo dòng mới theo quy ước) và **giữ nguyên `series_id`** để buổi đó vẫn giữ nhãn "Lặp hằng tuần" và vẫn thuộc chuỗi khi thực hiện "Hủy các buổi còn lại".

## Tiêu chí nghiệm thu
1. Đặt 13 tuần bị từ chối.
2. Có lịch ở tuần thứ hai, đặt 3 tuần: thấy ngày trùng và hai lựa chọn; chọn "Đặt các tuần còn trống" thì có 2 buổi (vẫn thuộc cùng chuỗi lặp); chọn "Thôi" thì không tạo buổi nào.
3. Chuỗi 3 tuần, hủy các buổi còn lại từ tuần 2: tuần 1 còn, tuần 2 và 3 mất (được ghi `cancelled_at`, không xóa dòng khỏi DB).
4. Đặt lịch vào ngày đã qua bị từ chối; buổi đã qua không thể hủy hoặc đổi giờ.
5. Đổi giờ tuần 2 trong chuỗi 3 tuần: buổi tuần 2 đổi sang giờ mới, vẫn giữ nhãn "Lặp hằng tuần" và cùng `series_id`; sau đó bấm "Hủy các buổi còn lại" từ tuần 1 thì cả tuần 1, tuần 2 (đã đổi giờ) và tuần 3 đều bị hủy.
6. Khi tất cả các tuần trong chuỗi đều bị trùng, chỉ thông báo lỗi kèm ngày trùng, không hiện nút "Đặt các tuần còn trống".
