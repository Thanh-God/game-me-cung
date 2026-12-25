# Thoát khỏi mê cung

Game 3D chơi ngay trên trình duyệt: lạc trong hầm ngục hoặc khu vườn, bạn phải tự tìm một lối ra. Chơi được ở góc nhìn thứ nhất hoặc thứ ba.

## Chơi ngay

### 👉 [thanh-god.github.io/game-me-cung](https://thanh-god.github.io/game-me-cung/)

Không cần cài đặt hay đăng ký gì.

- Cần **máy tính có chuột và bàn phím**; game chưa có nút điều khiển cho điện thoại.
- Game có âm thanh, đeo tai nghe chơi sẽ hay hơn. Âm lượng chỉnh ở mục Cài đặt.
- Nếu bị giật, vào **Cài đặt → Đồ họa** chọn mức Vừa hoặc Thấp.
- Tiến trình lưu ngay trên trình duyệt của bạn. Xóa dữ liệu trình duyệt hoặc đổi máy thì phải chơi lại từ đầu.

## Cách chơi

Thoát ra bằng **bất kỳ lối nào** cũng qua màn. Mỗi màn có thể có nhiều lối, và mỗi lối có số sao cùng kỷ lục riêng.

- **Cổng sắt** mở khi bạn nhặt đủ chìa khóa.
- **Cửa gỗ** phải phá bằng rìu. Rìu nặng nên cầm theo thì không chạy được.
- **Cửa đá** mở bằng các cần gạt, gạt đúng thứ tự khắc trên cửa.
- **Giếng** cần dây thừng để leo xuống, dưới đó là cả một mê cung khác.
- **Cửa then** chỉ rút được từ một phía, mở rồi thành đường tắt.
- Trong hầm, **đuốc và đèn** cháy hết dần. Nhặt củi hoặc dầu để giữ lửa.

Còn vài bí mật nữa, nhưng phần đó để bạn tự tìm. Mỗi màn đều giấu trang của một cuốn sổ tay cũ, hãy để ý các ngõ cụt.

Thoát được rồi thì quay lại **đua với bóng** của lượt nhanh nhất, và săn **huy chương Thợ săn** khó hơn cả 3 sao.

Có hai chế độ: **Hành trình** gồm 8 màn mở dần, và **Chơi tự do** với mê cung ngẫu nhiên theo ba độ khó.

## Phím điều khiển

| Phím | Tác dụng |
|---|---|
| `W` `A` `S` `D` hoặc `↑` `↓` | Di chuyển |
| Chuột hoặc `←` `→` | Nhìn xung quanh |
| `Shift` | Giữ để chạy |
| `R` | Bật/tắt tự chạy |
| `E` hoặc chuột trái | Nhặt, mở, gạt, chém |
| `Q` | Đặt đồ đang cầm xuống |
| `F` | Vẽ/xóa mũi tên phấn để nhớ đường |
| `H` | Xin gợi ý; nhấn lần nữa thì đom đóm dẫn đường nhưng tối đa 2 sao |
| `M` | Bật/tắt bản đồ |
| `N` | Đọc sổ tay |
| `V` | Đổi góc nhìn |
| `Esc` | Tạm dừng |

## Chạy trên máy của bạn

Cần [Node.js](https://nodejs.org) bản 22.12 trở lên.

```sh
git clone https://github.com/Thanh-God/game-me-cung.git
cd game-me-cung
npm install
npm run dev
```

Rồi mở địa chỉ hiện ra trong cửa sổ lệnh. `npm test` chạy bộ kiểm tra, `npm run build` tạo bản phát hành trong thư mục `dist`.

> **Cảnh báo lộ bí mật:** `KE_HOACH.md` ghi lời giải của phần ẩn. Chơi xong hãy đọc.

## Nguồn

Làm bằng [Three.js](https://threejs.org), TypeScript và Vite. Mô hình 3D của [Quaternius](https://quaternius.com), giấy phép CC0; chi tiết ở [`src/assets/CREDITS.md`](src/assets/CREDITS.md).
