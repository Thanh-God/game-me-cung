# Kế hoạch đợt 2 (24/12/2026)

Mục tiêu: thêm ba cách thoát còn thiếu, giếng dẫn xuống bản đồ thứ hai, đủ 8 màn hành trình, và cải thiện hình ảnh mà vẫn giữ mượt ở mức đồ họa Vừa.

## Luật mới

| Cách | Cách làm | Manh mối | Đánh đổi |
|---|---|---|---|
| Cần gạt | Gạt các cần đúng thứ tự thì cửa đá mở; sai một cần là tất cả bật lại | Thứ tự ký hiệu khắc ngay trên cửa đá | Không phải mang gì nhưng phải đi nhiều và nhớ |
| Giếng | Tìm dây thừng, mang tới giếng giữa vườn, buộc vào rồi leo xuống hầm; tìm lối ra ở dưới | Giếng nằm trong phòng giữa mê cung | Hai bản đồ, đường dài nhất |
| Lối bí mật | Tìm bức tường giả trên biên rồi đẩy | Gió rít, bụi bay ra từ khe, vết xước trên nền, lửa đuốc ngả đi | Ngắn nhất nhưng game không chỉ dẫn |

- Giếng: leo lên xuống bao nhiêu lần cũng được, dây ở lại đó. Đang cầm rìu thì phải đặt xuống mới leo.
- Mê cung phía trên đứng yên trong lúc ở dưới hầm; đồng hồ tính chung và mỗi lần leo dây tốn 3 giây, số sao so với tổng thời gian chuẩn của cả hai bản đồ.
- Xuống hầm vẫn cầm đèn lồng nhưng đèn hao dầu; dưới hầm có củi và dầu.
- Thoát từ dưới hầm tính là cách thoát "Đáy giếng" của màn.
- Mọi ô vẫn luôn thông nhau dù chưa mở gì, nên không thể bị kẹt.

## Tám màn

| # | Màn | Ý mới | Cách thoát |
|---|---|---|---|
| 1 | Vườn nhập môn | Làm quen | Chìa |
| 2 | Kho củi bỏ hoang | Rìu | Chìa, rìu |
| 3 | Thành cổ | Cửa then | Chìa, rìu |
| 4 | Vườn tượng | Cần gạt, tượng làm mốc | Cần gạt, chìa |
| 5 | Giếng cổ | Hai bản đồ | Giếng, chìa |
| 6 | Hành lang gió | Tường giả | Cần gạt, bí mật |
| 7 | Vườn nửa đêm | Bắt đầu ban đêm | Giếng, rìu |
| 8 | Đại mê cung | Tổng hợp | Chìa, rìu, cần gạt, bí mật |

Chơi tự do: độ khó Vừa và Khó thêm cần gạt trong hầm ngục, thêm giếng trong khu vườn.

## Sổ tay thất lạc và màn ẩn

- Mỗi màn hành trình giấu một trang, thêm một trang dưới mỗi cái giếng: tổng cộng 10 trang (`src/notebook.ts`). Trang nằm ở ngõ cụt xa mọi thứ phải ghé qua (`src/maze/pages.ts`), không đụng tới cách sinh mê cung, thời gian chuẩn hay kỷ lục.
- Nhặt là lưu ngay, kể cả khi chưa thoát. Nhấn N hoặc nút "Sổ tay" để đọc. Game không bao giờ chỉ đường tới trang sổ.
- Trang 1 đến 4 và 6 dạy những bí mật sẵn có. Trang 5, 7, 8, 9 ghép lại thành cách vào màn ẩn; trang 10 nói về cửa đá mòn.
- Cách vào (**lộ bí mật**): ở đài nước của màn 1, vẽ ít nhất bốn mũi tên phấn vây quanh và cùng chỉ vào bể (`src/core/Pool.ts`), rồi chờ trời tối. Ban ngày nước chỉ rung lên để báo là đã đúng. Không cần đủ trang vẫn vào được nếu tự đoán ra.
- Màn 9 "Bầu trời dưới nước": đêm vĩnh viễn, không bản đồ. Cửa đá đã mòn, thứ tự gạt cần là ký hiệu cùng số vạch ở góc trang 7, 2, 9, 5. Đổi seed của màn này thì phải sửa các góc trang, đã có test canh. Lối thứ hai là giếng, dưới đó phải tìm rìu.

## Bóng của chính mình

- Thoát một màn hành trình thì lượt nhanh nhất qua mỗi lối được giữ lại (`src/core/Trace.ts`: năm mẫu mỗi giây, bỏ lượt quá 15 phút). Đổi seed của màn thì bóng cũ tự mất hiệu lực. Chơi tự do không có bóng vì mê cung luôn mới.
- Đua từ nút "Đua" cạnh từng lối ở menu hoặc nút ở bảng kết quả; "Chơi lại" giữ nguyên đối thủ. Mặc định không có bóng để người chơi tự khám phá trước.
- Bóng (`src/player/Ghost.ts`) không va chạm, không đổ bóng, mờ hẳn khi sát camera, đi theo cả xuống giếng, và hiện chấm xanh trên bản đồ.
- Huy chương Thợ săn: xong trong thời gian chuẩn (`MEDAL` trong `config.ts`) và không nhờ đom đóm. Thời gian chuẩn tính theo tốc độ đi bộ, nên phải thuộc đường và chạy. Đã đạt thì giữ mãi.

## Hình ảnh

- Đã có: tia sáng rọi từ miệng giếng; tượng thú trong vườn; mỗi phòng trong hầm một mốc (chậu lửa, cột gãy, quan tài đá, bàn thờ) và một sắc đá riêng; lửa đuốc ngả theo gió gần tường giả.
- Đã có: mức Thấp và Vừa tự hạ độ nét khi khung hình bị trễ, mượt lại thì nâng lên, giảm mà không nhanh hơn thì trả lại đủ nét; mức Cao luôn giữ đủ nét.
- Đã có: dây leo rủ trên tường hầm, rậm nhất ở khu đá xanh rêu; đài phun nước ở phòng trống đầu tiên của mỗi vườn.
- Đã có: tiếng nước chảy, to dần khi tới gần đài, lệch trái phải theo hướng nhìn và bị hàng rào cản bớt.

## Bot thử game

`scripts/thu-game.js` tự chơi trên trang dev (mở với `?mute`): `kiemTra()` thử lại các lỗi từng gặp, `diMan(0)` tới `diMan(8)` thoát từng màn, 8 là màn ẩn, bằng mọi lối. Cách gọi ghi ở đầu file.

## Không làm

Kẻ địch, cốt truyện, tải thêm mô hình hoặc thư viện.
