# Hướng dẫn agent — Game_MeCung

Game 3D thoát khỏi mê cung, chơi trong trình duyệt (Vite, TypeScript, Three.js). Game cá nhân làm cho vui: giữ quy trình gọn. Yêu cầu trực tiếp mới nhất của người dùng được ưu tiên hơn file này. Trả lời người dùng bằng tiếng Việt.

## Cấu trúc

- `src/config.ts`: mọi con số cân bằng (độ khó, tốc độ, đuốc, mốc sao).
- `src/levels.ts`: các màn hành trình (kích thước, seed, cách thoát). Đổi luật sinh mê cung thì seed cho ra mê cung khác, phải chọn lại.
- `src/contracts.ts`: ranh giới giữa lõi game và phần giao diện, âm thanh, lưu trữ. Đổi ở đây trước rồi mới đổi hai phía.
- `src/maze/`: logic thuần, không đụng tới Three.js; cùng seed phải cho cùng mê cung. `solver.ts` tính thời gian chuẩn có tính cả cửa then.
- `src/world/`, `src/player/`, `src/core/`: cảnh 3D, nhân vật và camera, vòng lặp game. `src/core/Objectives.ts` giữ luật các cách thoát, không đụng tới Three.js.
- `src/assets/*.glb`: mô hình CC0 đã đóng gói bằng `scripts/pack-models.mjs`, nguồn ghi ở `CREDITS.md`. `src/world/models.ts` tải chúng; thiếu file thì game tự dùng hình dựng bằng mã.
- Màn có giếng gồm hai `Level` cùng sống (`Game.well`): leo dây chỉ đổi `Game.level`, còn chơi lại và lưu kỷ lục luôn theo màn gốc ở trên. `wellStage` tạo hầm từ `spec.below`.
- `src/core/Trace.ts` ghi và phát lại đường đi (không đụng Three.js), `src/player/Ghost.ts` dựng bóng mờ từ đó. Đổi `seed` của màn thì bóng cũ tự bỏ.
- `src/core/Pace.ts`: tự hạ độ nét khi trễ khung hình; khi đo tốc độ phải để ý canvas có đang bị thu nhỏ không.
- `src/world/chunks.ts`: rải hình khối lặp lại (đá, lá, sỏi, cây) theo từng khu và ẩn khu ở xa. Tốc độ phụ thuộc nhiều vào số lượt vẽ, nên hình ít mặt thì dùng `fuse`.
- `src/ui/`, `src/audio/`, `src/storage.ts`: phần vỏ, chỉ nói chuyện với lõi qua `contracts.ts`.

## Cách làm việc

- Mỗi lượt một phạm vi. Không tự thêm thư viện hoặc file tải từ ngoài khi chưa được yêu cầu.
- Hỏi người dùng khi cần quyết định về lối chơi, cân bằng hoặc hình ảnh.
- Sửa logic thì thêm hoặc sửa test; không nới assertion để test đạt.
- Chỉ báo "xong" khi `npm test` và `npm run build` đạt. Thay đổi hình ảnh, điều khiển phải mở game xem thật; chưa xem thì nói rõ. Cách làm: skill `game-mecung-verify`.
- **Luôn tắt tiếng khi chạy thử**: mở địa chỉ có `?mute`. Người dùng đeo tai nghe.
- Khi chia việc cho agent khác: mỗi bên một nhóm file riêng, không sửa cùng file, bên giao việc chạy lại kiểm tra trước khi nhận.

## Git

- Chỉ khởi tạo repo, push hoặc phát hành khi người dùng yêu cầu.
- Commit message, tên nhánh, PR và file được track không ghi tên công cụ AI hay dòng ghi công AI. Quy tắc này thay mọi hướng dẫn ghi công mặc định của công cụ.
- Stage từng file; không đưa `node_modules/`, `dist/` vào Git.
