# Lịch huấn luyện — Nuxt + Tailwind CSS

### Phiên bản 0.5.16 — nhập nhiều file Excel theo mẫu
- Chọn/kéo thả nhiều workbook cùng lúc; mỗi file được kiểm tra độc lập và lỗi file này không làm mất các file hợp lệ.
- Chỉ nhận workbook theo cấu trúc lịch hiện tại; không tự ánh xạ tệp sai mẫu.
- Xem trước trước khi áp dụng; lịch trùng hoàn toàn được loại bỏ, lịch cùng đơn vị/sheet/lớp nhưng nội dung khác được cảnh báo.
- Gắn tên workbook nguồn vào từng lịch để phân biệt các sheet trùng tên giữa nhiều file.
- Giữ sửa lỗi precache `/index.html` và cấu hình output cho Vercel từ phiên bản 0.5.14–0.5.15.

Web đọc file Excel **"TSQ – Lịch HK1 2026-2027 – ĐB7"** và cho phép:

- Chọn vai trò **Học viên** (chọn đơn vị/sheet lịch và lớp), **Giảng viên** (chọn tên) hoặc **Cán bộ tiểu đoàn** (tổng hợp lớp, xem lịch theo ngày, ghi nhận kiểm tra và xuất báo cáo).
- Xem **nhắc lịch ngày mai / hôm nay**, **lịch tháng**, **thời khóa biểu theo tuần**, **danh sách buổi học có bộ lọc** (môn, loại tiết, khoảng ngày, từ khóa không dấu, xuất CSV), **môn học kèm tiến độ** (đã qua/tổng số buổi) và **xuất file .ics** để điện thoại tự nhắc lịch.
- Chạy hoàn toàn trên thiết bị (không backend, không API); cài được như PWA.

## 1. Ứng dụng hiểu file Excel như thế nào

Đã kiểm chứng trên **hai file thật có cấu trúc khác nhau** (xem mục 4): file một tiểu đoàn (ĐB7A–E) và file **nhiều tiểu đoàn** (8 sheet lịch × 6 sheet danh mục: QK-QL d18, CN1 d20, TCM d20, ĐH30 d26, ĐH31 d30, ĐH32 d28).

**Nhận diện tự động (không dựa vào tên sheet):**

- **Sheet lịch** = sheet có hàng tiêu đề `LỚP`/`TIẾT` lặp theo từng khối 4 tuần và nhiều ô mã môn. Sheet **ẩn** và sheet mẫu cũ bị bỏ qua.
- **Sheet danh mục** = sheet có hàng tiêu đề gồm cột mã (`KÝ HIỆU` hoặc `Mã`) và cột `Tên…`. Các cột còn lại được ánh xạ **theo tên tiêu đề, không theo vị trí** (mỗi sheet sắp xếp cột khác nhau: `KHỐI HỌC` / `Đối tượng`; `SỐ TC` / `Tín chỉ` / `TC`; `LT` / `Lên lớp`; `TH N`+`TH Đ` / `THN`+`THĐ`…).
- **Ghép lịch ↔ danh mục theo độ phủ**: danh mục nào chứa nhiều cặp (lớp, mã môn) của lịch nhất được chọn; thêm danh mục khác nếu bổ sung được cặp còn thiếu (ví dụ lớp TCM có danh mục riêng). Bạn có thể bỏ chọn/thêm danh mục ngay ở màn hình tải file.
- **Khối học** hiểu được các kiểu: `ĐB7AB`, `CN1ABC`, `ĐH30LQAB`, `ĐH31LQAH`, `ĐH30TCM`, `QL15, QK20`, `ĐH32LQA,D`, `ĐH31TCM, HQ`, `ĐH31HQ+TCM`, `ĐH32HQ` (= lớp `ĐH32LQHQ`). Lớp không có trong sheet lịch này (thuộc sheet lịch khác) bị bỏ qua.

**Quy tắc đọc:**

- Mỗi ô lưới là **mã môn 4 số + hậu tố**: `H` thực hành, `T` tự học, `K` thi/kiểm tra, `Đ` tập đêm, không hậu tố = lên lớp. Ý nghĩa lấy từ chú giải trong file (nếu file không có thì dùng chú giải mặc định).
- Ô gộp (ngày lễ, nghỉ Tết, khai giảng…) được trải ra toàn bộ vùng gộp. Nhãn lạ (`ÔN`, `LAO ĐỘNG`, `VHTT`, `KM`…) hiển thị **nguyên văn**, không đoán nghĩa.
- **Ngày của từng cột suy ra tuần tự từ ngày đầu tiên** và đối chiếu với số ngày ghi trong ô; lệch sẽ báo ở "Cảnh báo dữ liệu". Không tin nhãn tháng của các khối sau (file có nhãn sai năm như "THÁNG 10 - 2025").
- Cùng một mã môn có thể có **2 dòng** (phần 1 / phần 2, ví dụ Thể thao QS 2 = bơi + P2): gộp tên chung và gộp giảng viên khi tra cho lớp; danh sách môn vẫn liệt kê riêng từng phần.
- Tên giảng viên được chuẩn hóa `V.Đông` = `V. Đông` (bỏ khoảng trắng thừa).
- **Một file nhiều lịch**: học viên chọn *đơn vị/sheet → lớp*; **giảng viên được gộp mọi sheet** (một người có thể dạy nhiều tiểu đoàn), các buổi trùng (lớp TCM xuất hiện ở hai sheet) chỉ tính một lần.
- **Mã môn không phải khóa duy nhất.** Trong file nhiều tiểu đoàn: 306 dòng danh mục → 80 mã; 4 mã (4135, 5632, 5864, 9362) bị dùng cho **các môn khác nhau** ở các đơn vị khác nhau, và tín chỉ / số tiết / giảng viên của cùng một mã cũng khác nhau theo lớp. Vì vậy ứng dụng tra theo cặp **(lớp, mã môn)** trong đúng danh mục của lớp đó (không tra theo mã đơn thuần), còn bảng tổng hợp theo mã chỉ dùng để tra cứu và làm **tên dự phòng** khi mọi nơi cùng gọi một môn (so tên gốc, bỏ phần trong ngoặc, coi "HCM" = "Hồ Chí Minh").
- Mọi mã môn trong lưới đều được đối chiếu với danh mục; thiếu thì báo ở mục Cảnh báo và (nếu mọi danh mục khác gọi cùng một tên) dùng tên đó làm tên dự phòng, **không bịa giảng viên**.

## 2. Cài đặt và chạy

Yêu cầu Node.js 20+ (khuyến nghị 22). Các component giao diện cốt lõi là Vue component tự viết trong `app/components/` (Button, Input, Label, Table, Alert). Ứng dụng không nạp module `shadcn-nuxt`; cấu hình `components.json` chỉ được giữ làm tham chiếu nếu sau này muốn sinh thêm component bằng CLI.

```bash
npm install                 # tự chạy `nuxt prepare` (tạo thư mục .nuxt)
npm run dev                 # http://localhost:3000
```

Ghi chú:

- `app/assets/css/tailwind.css` định nghĩa các biến màu; `app/assets/css/theme.css` định nghĩa màu sáng/kem/tối và quy tắc giao diện chung. Giữ cả hai file khi chỉnh giao diện.
- Thư viện đọc Excel là SheetJS **0.20.3** cài từ `cdn.sheetjs.com` (bản `xlsx` trên npm là 0.18.5, có lỗ hổng đã biết). Chỉ cần mạng lúc `npm install`; khi chạy, thư viện đã được đóng gói cùng ứng dụng, **không tải gì từ CDN**. Muốn cố định hẳn: tải file `.tgz`, bỏ vào `vendor/` và đổi dependency thành `file:vendor/xlsx-0.20.3.tgz`.
- Nếu sau này muốn dùng shadcn-vue CLI để sinh component, kiểm tra alias trong `components.json` và tránh tạo component trùng tên với các component đang có trong `app/components/`.

## 3. Cách dùng và giao diện (bản 0.5.16 — hướng dẫn tương tác, ưu tiên điện thoại)

1. Mở web → chọn/kéo thả một hoặc nhiều file `.xlsx`, `.xlsm`, `.xls`. Mỗi file hiện kết quả hợp lệ/lỗi riêng; ứng dụng liệt kê các lịch tìm thấy và tự ghép danh mục (chỉnh được).
2. Kiểm tra màn hình xem trước: file sai mẫu không được nhập; bản lịch trùng hoàn toàn sẽ được bỏ qua; các lịch cùng đơn vị/sheet/lớp nhưng nội dung khác nhau cần được đối chiếu trước khi xác nhận. Sau đó chọn **Học viên** (đơn vị/sheet lịch → lớp), **Giảng viên** (gộp mọi sheet) hoặc **Cán bộ tiểu đoàn** (tổng hợp và ghi nhận kiểm tra cho các lớp).
3. Năm mục, thanh điều hướng **dưới cùng** trên điện thoại (trên máy tính ở thanh trên):

| Mục | Có gì |
|---|---|
| **Hôm nay** | Thẻ **Buổi tiếp theo** (đếm ngược nếu đã nhập giờ) → khối ngày tập trung với nút **Hôm nay / Ngày mai** và dải 15 ngày cuộn ngang (chấm màu theo môn; sau 17h mặc định hiện *Ngày mai*) → nút **Chia sẻ lịch** (Zalo/tin nhắn, hoặc sao chép) → **Kiểm tra/thi sắp tới** (chọn 4, 8, 12 hoặc tất cả kỳ trong tương lai), **Nghỉ lễ & sự kiện sắp tới** (gộp đợt nghỉ Tết 14 ngày), **7 ngày tới** (đếm môn duy nhất mỗi ngày, chạm để nhảy tới ngày) → tổng quan học kỳ |
| **Lịch** | *Theo tuần* (điện thoại: dải 7 ngày + danh sách; máy tính: bảng 7 ngày × tiết, có nút In) và *Theo tháng* (chấm màu). **Vuốt trái/phải** để đổi tuần/tháng |
| **Tìm** | Ô tìm không dấu, nút khoảng ngày nhanh (Hôm nay, Ngày mai, Tuần này, Tuần sau, Tháng này, Sắp tới), "Lọc thêm" (môn, loại tiết, bộ chọn ngày theo giao diện), xuất CSV. Điện thoại: thẻ gom theo ngày; máy tính: bảng |
| **Môn học** | Thông tin danh mục + thanh tiến độ + nút *Xem mọi buổi của môn này* |
| **Cài đặt** | Giao diện, xuất `.ics`, giờ học, cài ứng dụng/offline, tra cứu mã môn, dữ liệu, cảnh báo — dạng mục gập gọn |

**Màn hình Cán bộ tiểu đoàn** là màn hình quản lý riêng, không nằm trong năm mục trên: tổng hợp lớp theo đơn vị/sheet, lọc ngày và trạng thái kiểm tra, xem buổi học của từng lớp, đánh dấu đã kiểm tra, ghi chú, in hoặc xuất báo cáo CSV.

### Hướng dẫn trực quan theo vai trò (bản 0.5.11)

- Lần đầu vào màn hình sau khi chọn vai trò, ứng dụng tự mở tour hướng dẫn; mỗi vai trò có nội dung riêng: **Học viên**, **Giảng viên** và **Cán bộ tiểu đoàn**.
- Tour làm tối phần còn lại của màn hình và khoanh vùng đang giải thích; chú thích chữ lớn, nút **Quay lại**, **Tiếp theo**, **Hoàn tất** và **Bỏ qua hướng dẫn**, phù hợp dùng trên điện thoại hoặc màn hình cảm ứng.
- Học viên được hướng dẫn xem lịch hôm nay, lịch tuần/tháng, mật độ tiết, tìm buổi, học bù, môn học và cài offline. Giảng viên được hướng dẫn tìm lịch và tra môn phụ trách. Cán bộ tiểu đoàn được hướng dẫn lọc ngày/đơn vị, xem danh sách lớp, ghi nhận kiểm tra, ghi chú và xuất báo cáo.
- Có thể mở lại bằng nút **Hướng dẫn** ở thanh trên; trong Cài đặt cũng có nút **Hướng dẫn sử dụng**. Tour tự nhớ đã xem riêng theo từng vai trò trên thiết bị, không cần mạng sau khi ứng dụng đã tải.


Chạm vào **bất kỳ buổi học nào** để mở bảng chi tiết (ngày, tiết, giờ, lớp, giảng viên, *buổi thứ n/N*, buổi kế tiếp, nút xem mọi buổi của môn).

### Cập nhật giao diện 0.5.3

- Bổ sung component Vue thực sự cho `Button`, `Input`, `Label`, `Table*` và `Alert*`. Trước đó các thẻ viết hoa này có thể bị render như thẻ HTML chưa đăng ký, khiến thuộc tính `variant` không có tác dụng, nút thiếu viền, bảng mất padding và các cột dính vào nhau.
- Nút chọn lớp hiện có trạng thái `aria-pressed` và kiểu `default/outline` rõ ràng; sau khi chọn, nút sẽ đổi giao diện thay vì chỉ đổi dữ liệu nội bộ.
- Thống nhất chiều cao, focus ring, viền, nền, hover, trạng thái disabled và khoảng đệm cho các nút, ô nhập và bảng trên toàn bộ màn hình.

### Phong cách giao diện

Lấy cảm hứng từ chanhdai.com (tối giản, "pixel-perfect"), viết lại bằng Tailwind CSS v4 với các component Vue tự viết:

- **Đơn sắc, đường kẻ mảnh**: không còn khối màu/gradient; màu chỉ xuất hiện ở các chấm nhỏ (môn học, loại tiết).
- **Khung trang** có hai đường kẻ dọc ở mép; đường kẻ ngang kéo dài hết chiều rộng màn hình; các khối ngăn cách bằng **dải sọc chéo** (`.hatch`). Ngày nghỉ lễ cũng được tô bằng họa tiết sọc chéo.
- **Tiêu đề khối** lớn, kèm số đếm nhỏ dạng mono như "Kiểm tra / thi (3)"; chú thích **"Fig. n."** dạng mono; nhãn, giờ, mã môn dùng **Geist Mono**; chữ chính **Geist** (đóng gói cùng ứng dụng bằng `@fontsource-variable/*`, không tải từ CDN nên vẫn offline).
- **Biểu đồ nhiệt học kỳ** (giống khối "contributions"): mỗi ô là một ngày, đậm nhạt theo số buổi; chạm để nhảy tới ngày đó.
- **Phím tắt `Ctrl/⌘ + K`** mở mục Tìm và đưa con trỏ vào ô tìm kiếm.
- Hàng danh sách sát hai mép khung, có đường kẻ, vạch màu mảnh bên trái theo môn; chạm để mở bảng chi tiết.

### Dễ nhìn, dịu mắt

- **3 giao diện + tự động**: *Sáng* (trắng, chữ đen mềm), *Dịu mắt* (nền kem ấm), *Tối* (nền gần đen, chữ xám sáng — không dùng trắng thuần). Nút giao diện ở thanh trên đổi nhanh theo vòng Sáng → Kem → Tối → Sáng; nếu đang để Tự động, bấm một lần sẽ chuyển sang Kem. Nút hiển thị rõ giao diện hiện tại và chú thích giao diện tiếp theo.
- **Cỡ chữ 3 mức** (Nhỏ / Vừa / Lớn), nhớ lại lần sau; giao diện không bị chớp sáng khi mở lên.
- Màn hình cảm ứng: mọi nút và ô nhập cao tối thiểu **44 px**; chữ phụ không nhỏ hơn 12 px; tôn trọng chế độ "giảm chuyển động" của hệ điều hành.

### Nhắc lịch thật trên điện thoại (khuyến nghị)

Web/PWA không hẹn giờ thông báo đáng tin cậy khi đã đóng ứng dụng (nhất là iOS). Cách chắc hơn: **Cài đặt → Nhắc lịch → Tải lịch .ics** rồi mở file bằng Google Calendar / Lịch iPhone / Outlook. Mỗi ngày có học là một sự kiện cả ngày liệt kê các tiết, kèm nhắc **20:00 tối hôm trước**. Khi lịch đổi: xuất lại và xóa lịch cũ trong ứng dụng Lịch để khỏi trùng.

### Màn hình Cán bộ tiểu đoàn — phạm vi hiện tại

- Dữ liệu lịch lấy từ các sheet lịch được nạp trong file Excel. Bộ lọc **Tất cả đơn vị/lịch** cho phép rà soát tổng hợp; có thể chọn riêng một sheet, ngày và tình trạng kiểm tra.
- Theo từng lớp trong ngày, cán bộ có thể xem các tiết/môn đã xếp, đánh dấu đã kiểm tra và lưu ghi chú. Có nút chuyển nhanh tới ngày có lịch tiếp theo, in danh sách và xuất báo cáo CSV.
- **Sổ kiểm tra lưu trong `localStorage` của trình duyệt đang sử dụng**, tách biệt theo ngày, sheet/đơn vị và lớp. Nó không tự đồng bộ giữa máy tính/điện thoại hay tài khoản khác; nếu cần sổ dùng chung cho nhiều cán bộ, bước tiếp theo là bổ sung đăng nhập, API và cơ sở dữ liệu. Màn hình vai trò hiện tại chỉ là lựa chọn giao diện, không phải cơ chế bảo mật/phân quyền.
- Lịch chỉ hiển thị đúng phạm vi nguồn: nếu file Excel chỉ chứa một tiểu đoàn thì màn hình quản lý chỉ tổng hợp tiểu đoàn đó; muốn quản lý nhiều tiểu đoàn phải nạp file có các sheet lịch tương ứng.

## 4. Kiểm thử

```bash
npm test     # node --experimental-strip-types --test tests/schedule-core.test.ts tests/multi.test.ts tests/features.test.ts
```

51 test chạy trên **hai file thật** (đã xuất sang `tests/fixtures/`):

- **File một tiểu đoàn (ĐB7)**: 196 ngày liên tục, 2640/2640 ô khớp đáp án tính độc lập, GV1/GV2, môn chung khối, nhắc ngày mai, bộ lọc, CSV, lịch tháng, tiến độ, `.ics`.
- **Tiện ích** (`features.test.ts`): buổi tiếp theo (trước giờ / đang học / sau giờ / qua ngày / hôm nay nghỉ lễ / hết lịch, có và không có giờ), kỳ thi sắp tới khớp đáp án độc lập, sự kiện lớn (gộp nghỉ Tết 14 ngày, loại chào cờ/khám sức khỏe), văn bản chia sẻ, buổi thứ n/N, khoảng ngày nhanh, mật độ buổi học theo ngày (biểu đồ nhiệt).
- **File nhiều tiểu đoàn**: bỏ qua sheet ẩn; nhận 8 sheet lịch + 6 danh mục (kể cả danh mục cột `Mã`); ghép đúng từng cặp; **toàn bộ ô của cả 8 sheet khớp SHA-1 với đáp án tính độc lập** (`scripts/dump_multi.py`, tự kiểm số ngày trong ô); đọc khối học 13 kiểu viết; gộp phần 1/2; bảng tổng hợp mã môn (4 mã trùng khác môn, mã 8362 thiếu danh mục, tên dự phòng); giảng viên nhiều tiểu đoàn không trùng buổi; đóng gói/khôi phục dữ liệu; các điểm thiếu thật của file nguồn được báo đúng.

Hiệu năng đo trên file nhiều tiểu đoàn (Node): nhận diện 0,4 s, dựng 8 lịch 0,25 s, lập danh sách một giảng viên ≤ 20 ms; dữ liệu lưu trên máy ≈ 0,5 MB (nguyên dạng 3,5 MB sẽ vượt giới hạn localStorage nên được đóng gói gọn).

Dùng cho học kỳ mới: `python3 scripts/dump_multi.py "file-moi.xlsx"` (hoặc `dump_fixture.py` cho file một tiểu đoàn) rồi cập nhật ngày bắt đầu `START` và các giá trị mong đợi trong test.

### Nút chuẩn bị offline (bản 0.5.9)

- Nút **Chuẩn bị dùng offline** có ở cả màn hình tải file ban đầu và Cài đặt. Khi có mạng, nút đăng ký/cập nhật Service Worker, chờ kích hoạt rồi kiểm tra cache precache có `index.html` và các tài nguyên hay chưa.
- Giao diện hiển thị trạng thái, bước xử lý và số tài nguyên tìm thấy trong precache. Nếu đang mất mạng nhưng cache chưa sẵn sàng, ứng dụng báo cần kết nối mạng để chuẩn bị lần đầu; nút không giả vờ đã cache khi chưa có trang chính.
- Dùng nút này trên bản production qua HTTPS hoặc `localhost`, không dùng `npm run dev`. Sau khi báo sẵn sàng, nên tải lại trang một lần rồi kiểm tra bằng cách tắt mạng.

## 5. PWA / offline và triển khai

- Service Worker của bản production precache trang SPA (`/index.html`), JavaScript/CSS, font, manifest và icon. Fallback điều hướng trỏ thẳng đến `/index.html` trong precache (không trỏ `/`, tránh lệch cache key khiến trình duyệt báo “You're offline” khi mở lại). Tài nguyên đơn lẻ tối đa 20 MB; cache cũ tự được dọn và bản mới tự cập nhật.
- `readWorkbook()` đọc file người dùng chọn trực tiếp bằng `File.arrayBuffer()` và phân tích trên trình duyệt. Không có API upload; việc chọn file Excel vẫn hoạt động khi không có mạng, miễn là chính ứng dụng đã được tải/cache trước đó.
- Build tĩnh: `npm run generate`. Lệnh này tự chạy `scripts/check-offline-build.mjs`, kiểm tra `index.html`, `sw.js`, manifest và tài nguyên cục bộ trước khi báo thành công. Ở máy local, Nuxt thường xuất ra `.output/public`; trên Vercel, Nitro có thể xuất trực tiếp vào `.vercel/output/static`. Bộ kiểm tra tự nhận diện đúng thư mục theo môi trường nên không báo lỗi giả vì khác đường dẫn.
- **Kiểm thử offline trên máy tính:** khi dependencies đã cài, chạy `npm run generate`, rồi `npm run preview:offline` và mở `http://localhost:4173` khi đang có mạng. Chờ Service Worker hoạt động; trong DevTools → Application → Service Workers, trạng thái phải là activated/running. Sau đó chọn Network → Offline (hoặc tắt Wi-Fi), tải lại trang và thử nạp file Excel từ ổ đĩa. Trình preview tĩnh chạy trên `localhost` để trình duyệt cho phép Service Worker.
- **Không dùng `npm run dev` để kiểm tra offline.** Service Worker dev đang tắt có chủ ý để tránh cache HMR gây sai kết quả. Bản build production/preview mới là cách kiểm tra đúng.
- **Vercel:** Build command `npm run generate`; không override Output Directory nếu Vercel/Nitro đã tạo `.vercel/output/static` theo Output API. Bộ kiểm tra offline tự dò `.vercel/output/static` khi chạy trong môi trường Vercel. **Cloudflare Pages:** Build command `npm run generate`, Output directory `.output/public`, Node 20+. Cần HTTPS (Pages có sẵn) để Service Worker hoạt động.
- **Lần đầu bắt buộc phải mở ứng dụng khi có mạng qua HTTPS hoặc localhost** để tải các tài nguyên và cài Service Worker. Chờ mục Cài đặt báo Service Worker đang kiểm soát trang; nếu đang cập nhật từ phiên bản cũ, hãy mở ứng dụng khi có mạng một lần để nhận `sw.js` mới rồi tải lại. Sau khi trạng thái offline đã sẵn sàng, người dùng có thể mở lại ứng dụng, chọn file Excel trong thiết bị và xem lịch mà không cần kết nối mạng. Bật “Ghi nhớ lịch” để lưu lịch đã phân tích cho lần mở tiếp theo; file Excel gốc không được lưu.
- Nếu thử offline sau khi nâng phiên bản: DevTools → Application → Service Workers → *Unregister*, Storage → *Clear site data*, mở lại trang khi có mạng và chờ cache hoàn tất trước khi ngắt mạng.

## 6. Quyền riêng tư — dữ liệu nào được lưu

- File Excel **không bao giờ rời thiết bị** và **không được lưu lại**.
- Nếu tick "Ghi nhớ": lịch đã phân tích (JSON) + lựa chọn vai trò/lớp/giờ học được lưu trong `localStorage` của trình duyệt (không mã hóa). Sổ kiểm tra của vai trò **Cán bộ tiểu đoàn** cũng lưu trong `localStorage` trên thiết bị hiện tại; nút **Xóa dữ liệu** xóa cả lịch, lựa chọn và sổ kiểm tra.
- Không có analytics, quảng cáo, font/CDN bên ngoài.

## 7. Giới hạn đã biết — đọc kỹ

**Giới hạn kiểm thử:**
- Bộ kiểm thử tự động xác nhận cấu hình precache, icon variants và việc đọc file Excel bằng API cục bộ; tuy vậy, Service Worker vẫn cần được xác nhận trên trình duyệt/máy thật bằng quy trình ở mục 5.
- `npm run dev` cố ý không bật Service Worker. Dùng `npm run generate` + `npm run preview:offline` để kiểm thử offline đúng kiểu production.
- Đã kiểm thử tự động: logic lịch và học bù (mục 4), cùng cấu hình PWA/offline (mục 5).

**Giới hạn của dữ liệu:**
- File nhiều tiểu đoàn hiện có **vài chỗ thiếu thật** (ứng dụng báo, không đoán): mã 8362 của ĐH31PKA/PKB/HQ, 6362 của ĐH31TCM, 9263 của ĐH30PKB, 5863 của QK20, 2231 của QL18/QK23 không có trong danh mục nào → các buổi đó hiển thị mã (hoặc tên dự phòng) nhưng không có giảng viên.
- Buổi có mã môn không có trong danh mục nào (hiện chỉ mã 8362) hiển thị "Mã … (chưa có trong danh mục)"; buổi có tên suy ra từ mã được gắn nhãn "tên theo mã".
- Cùng một giảng viên có thể được ghi khác nhau ở các sheet ("V. Đông" / "Văn Đông") → hiện thành hai mục; ngược lại hai người trùng tên ngắn bị gộp một.
- Với môn chia nhiều phần cho nhiều giảng viên, lưới lịch không cho biết tiết nào thuộc phần nào nên giảng viên của một phần sẽ thấy cả các buổi của phần kia.
- **Không có giờ học** trong file → chỉ hiển thị số tiết (hoặc giờ bạn tự nhập).
- Danh mục chỉ ghi **tên ngắn** giảng viên (vd "Hùng", "Tuấn") → hai người trùng tên sẽ gộp chung; giảng viên GV2 có thể là người dạy kèm, lưới không cho biết ai dạy tiết nào.
- Ký hiệu không có trong chú giải (`KG`, `GDNH`, `CTTSSCĐ`…) được hiển thị **nguyên văn**, không đoán nghĩa. "Lên lớp" cho ô không hậu tố là cách gọi của ứng dụng, không phải của file.
- "SỐ TIẾT" trong danh mục **không bằng** tổng số tiết đã xếp trong lưới (ví dụ ĐB7B – Truyền sóng: 50 so với 30), nên ứng dụng hiển thị hai số này riêng biệt, không so sánh.
- Lỗi chính tả trong file được giữ nguyên (ví dụ "Ngyễn Hoàng").
- Nếu cấu trúc file học kỳ sau khác (không còn hàng "LỚP"/"KÝ HIỆU", khối tháng không 28 ngày…), ứng dụng báo lỗi cụ thể thay vì hiển thị sai.

**Giao diện chưa được dựng và nhìn thử:** mình không cài được Nuxt trong môi trường viết mã nên chưa xem được ảnh chụp thực tế; phong cách dựa trên những gì quan sát được ở chanhdai.com (không sao chép mã nguồn). Nếu `npm install` không tìm thấy `@fontsource-variable/geist*`, xóa hai dòng font trong `nuxt.config.ts` — chữ tự rơi về font hệ thống. Geist có thể thiếu một số dấu tiếng Việt, khi đó trình duyệt dùng font hệ thống cho ký tự đó.

**Chưa kiểm thử trên thiết bị thật (giao diện cảm ứng):** vuốt trái/phải, bảng chi tiết dạng bottom sheet, chia sẻ (`navigator.share` chỉ có trên HTTPS và trình duyệt hỗ trợ; nếu không có sẽ sao chép vào bộ nhớ tạm), nút cài ứng dụng (`beforeinstallprompt` chỉ có trên Chromium/Android).

**Tính năng chưa làm:**
- **Thông báo đẩy nền** (nhắc tự bật lúc 20:00): web offline không hẹn giờ đáng tin cậy được, nhất là trên iOS. Lời nhắc hiện hiển thị khi mở ứng dụng. Muốn nhắc chủ động cần Web Push + máy chủ (xem mục 8).
- Tải CSV trong PWA standalone trên iOS có thể bị Safari hạn chế; cần thử trên máy thật.
- File `.ics` mới chỉ được kiểm tra cú pháp bằng test tự động, **chưa thử nhập vào Google/Apple/Outlook Calendar thật**.
- Chưa dùng Web Worker: file ~430 KB đọc nhanh; nếu sau này có file lớn hơn nhiều thì chuyển `readWorkbook` vào worker.

## 8. Hướng mở rộng (gắn với Rails + PostgreSQL)

Khi đưa vào nền tảng học tập điện tử: giữ nguyên `schedule-core.ts` (thuần TypeScript) làm bộ phân tích; thêm API Rails nhận JSON lịch đã phân tích → lưu PostgreSQL (bảng `subjects`, `sessions`, `lecturers`), gán tài khoản ↔ lớp/giảng viên (hết nhầm trùng tên), và dùng Web Push từ Rails để nhắc ngày mai.

## 9. Cấu trúc

```
app/
  pages/index.vue            luồng: tải file → chọn vai trò → 5 mục (Hôm nay, Lịch, Tìm, Môn học, Cài đặt)
  components/                khối dùng chung: Panel, Seg, Tag, AccordionCard
                             khung: AppHeader, BottomNav, AppFooter
                             Hôm nay: HomeHero, NextUpCard, FocusDay (+ DayCard, DayHeading), UpcomingPanel, SemesterHeatmap
                             Lịch: CalendarTab (WeekTimetable, MonthCalendar)   Tìm: SessionTable   Môn học: SubjectList
                             Cài đặt: SettingsPanel, MasterCatalog   Khác: UploadPanel, RolePicker, SessionSheet
  composables/               useSchedule (trạng thái + localStorage), useTheme (giao diện, cỡ chữ), useSwipe, useInstall
  assets/css/theme.css       bảng màu sáng / dịu mắt / tối, khung trang, họa tiết sọc chéo, biểu đồ nhiệt
  utils/schedule-core.ts     phân tích lưới + danh mục, nhiều lịch, truy vấn học viên/giảng viên, lọc, lịch tháng, tiến độ,
                             buổi tiếp theo, kỳ thi/sự kiện, chia sẻ, mật độ theo ngày, CSV, .ics, bảng mã môn (đã test)
  utils/excel-reader.ts      SheetJS: file → mảng 2 chiều + ô gộp + sheet ẩn
  utils/ui.ts, nav.ts        bảng màu theo môn, nhãn, tải file, mục điều hướng
scripts/dump_fixture.py      xuất dữ liệu kiểm thử + đáp án độc lập (file một tiểu đoàn)
scripts/dump_multi.py        như trên cho file nhiều tiểu đoàn (SHA-1 từng sheet)
scripts/check_static.py      kiểm tra tĩnh .vue/.ts không cần cài Nuxt (import, component, thẻ HTML)
tests/                       43 test (node:test) + fixtures từ hai file thật
```

## 10. Nhật ký sửa lỗi (bản 0.4)

- **Lỗi kiểu TypeScript** ở `schedule-core.ts` (chỉ số mảng có thể `undefined`, Nuxt 4 bật `noUncheckedIndexedAccess`): đã sửa; toàn bộ file `.ts` đã qua `tsc --strict`.
- **Hiệu năng**: dữ liệu lịch (hàng chục nghìn ô) trước đây bị Vue bọc proxy phản ứng cho từng ô qua `useState`, làm chậm và tốn RAM trên điện thoại → nay đánh dấu `markRaw`.
- **Sự kiện sắp tới** bỏ sót đợt nghỉ Tết (chỉ chiếm một hàng tiết mỗi ngày) → nay giữ đợt phủ cả ngày hoặc kéo dài ≥ 5 ngày.
- Lỗi `window` trong template Vue (nút In), cú pháp `!` của Tailwind v3 → v4, các import không dùng: đã dọn; `check_static.py` giữ cho không tái phát.

### Cài đặt dependencies (phiên bản 0.5.5)

- Dùng `@lucide/vue` thay cho package `lucide-vue-next` đã bị deprecated.
- `app/components/ui/` được đưa vào mã nguồn để `nuxt prepare` không cảnh báo thiếu thư mục.
- `allowScripts.esbuild` cho phép script cài đặt chính thức của esbuild tải binary nền tảng cần cho Vite.
- Override `glob` lên nhánh đang được hỗ trợ để tránh các bản glob 10/11 bị đánh dấu deprecated.

Sau khi đổi dependencies, hãy chạy `npm install`, sau đó `npm test` và `npm run build`. Nên commit cả `package-lock.json` được tạo bởi npm để những lần cài đặt sau dùng cùng dependency tree.


## 0.5.3 — học bù và tối ưu giao diện

- Mục **Học bù** cho học viên: tìm buổi cùng môn ở lớp khác trong các lịch đã nạp, thêm vào lịch cá nhân và xóa khi không cần nữa. Học bù được đưa vào lịch cá nhân và tệp `.ics`; đây không phải xác nhận cho phép học bù của cán bộ/giảng viên.
- Khung giờ chuẩn theo tiết 1–2, 3–4, 5–6, 7–8 và tiết 9 đã được đặt làm mặc định, có thể chỉnh hoặc xóa riêng từng tiết. Tệp `.ics` sử dụng giờ bắt đầu/kết thúc đã cấu hình.
- Heatmap được dàn đều trên màn hình PC và vẫn cuộn ngang trên thiết bị nhỏ. Chuyển sang lịch tháng mở tháng hiện tại. Checkbox theo theme, label ngày có khoảng cách rõ hơn và nhãn tiết trong màn hình cán bộ không bị xuống dòng.
- Học bù lưu trên thiết bị đang sử dụng; cần nạp các sheet lịch liên quan để tìm được lớp khác.


## 0.5.4 — icon ứng dụng số 10

- Thay icon PWA/Android/iOS bằng biểu tượng lịch tông kem–nâu, số **10** là điểm nhấn chính, đồng bộ phong cách đường viền mảnh và chấm màu của giao diện.
- Cập nhật các kích thước `192x192`, `512x512`, `512x512 maskable`, `180x180` cho Apple Touch Icon, favicon PNG `32x32` và favicon ICO nhiều kích thước.
- Đồng bộ `theme-color` và màu nền PWA thành `#f5eddc`; khi trình duyệt cài lại/cập nhật PWA, thanh trình duyệt và màn hình khởi chạy khớp tông icon hơn.


## 0.5.12 — tương thích đường dẫn build Vercel

- Bộ kiểm tra offline tự nhận diện `.vercel/output/static` trong môi trường Vercel và `.output/public` khi chạy local; không còn lỗi giả `Thiếu /vercel/path0/.output/public/index.html`.
- Máy chủ `preview:offline` tự nhận diện đầu ra local/Vercel nếu cần.

## 0.5.5 — icon không viền ngoài và chế độ offline

- Tạo lại icon từ duy nhất hình lịch số **10**; bỏ tile/khung vuông ngoài. Đồng bộ favicon, icon 32/192/512, Apple Touch Icon và maskable icon từ cùng một artwork; bản maskable có nền kem phẳng và đặt hình lịch trong vùng an toàn cho phép hệ điều hành cắt hình. File nguồn PNG nền trong suốt nằm ở `lich-hoc-icon-10-transparent.png`.
- Bổ sung precache rõ ràng cho các loại tài nguyên và ngưỡng 20 MB, đồng thời thêm máy chủ preview tĩnh không cần cài thêm package để kiểm tra offline ở `localhost:4173`.
- Luồng Excel dùng File API ngay trên thiết bị; chọn file không cần kết nối mạng sau khi ứng dụng đã được cache.


## v0.5.6 — Mật độ môn/tiết

- Di chuột hoặc focus vào từng ô mật độ để xem lịch trong ngày; chạm ô vẫn chuyển đến ngày đó.
- Đổi số liệu mật độ từ số mục lịch sang tổng tiết thực tế (ví dụ tiết 1–2 tính là 2 tiết).
- Bổ sung thống kê môn duy nhất và chi tiết từng môn, số tiết, khung tiết, loại tiết, lớp và giảng viên trong bảng xem nhanh.
- Ngày chỉ có sự kiện được hiển thị riêng, không bị tính nhầm thành tiết học.


## 0.5.8 — sửa offline shell

- Workbox điều hướng fallback trực tiếp `/index.html` thay vì `/`, để dùng đúng URL được precache khi khởi chạy PWA ngoại tuyến.
- Tăng giới hạn mỗi tài nguyên precache từ 5 MB lên 20 MB để tránh bỏ sót chunk lớn.
- Trạng thái offline chỉ báo sẵn sàng khi Service Worker active và đang kiểm soát trang hiện tại.
- `npm run generate` kiểm tra đầu ra static: `index.html`, `sw.js`, manifest, logic precache và tham chiếu tài nguyên cục bộ; build sẽ báo lỗi rõ nếu thiếu offline shell.


## 0.5.11 — hướng dẫn trực quan và chuyển giao diện 3 chế độ

- Nút đổi giao diện ở thanh trên chuyển lần lượt **Sáng → Kem → Tối → Sáng**; khi đang ở chế độ Tự động, nhấn nút sẽ chuyển sang Kem. Nút có nhãn giao diện hiện tại và mô tả hỗ trợ trình đọc màn hình.

- Thêm tour tương tác với vùng được khoanh/focus, nền làm tối, chú thích lớn và tiến trình từng bước cho cả ba vai trò.
- Tour tự chạy một lần riêng cho mỗi vai trò; hoàn tất/bỏ qua được lưu cục bộ để không làm phiền ở lần mở sau. Có thể khởi chạy lại từ nút **Hướng dẫn** ở thanh trên hoặc trong Cài đặt.
- Thêm kiểm thử để bảo đảm mọi điểm được hướng dẫn đều được gắn đúng selector trong giao diện.


## 0.5.15 — vệ sinh cảnh báo build Vercel

- Tập trung các type `ThemePref` và `FontScale` tại `app/utils/theme.ts`; composable dùng `import type` thay vì export lại, tránh cảnh báo Nuxt auto-import trùng tên.
- Giới hạn Node.js trong major 22 (`>=22.12.0 <23`) để bản deploy không tự nhảy sang major mới ngoài dự kiến. Trong Vercel, chọn Node.js 22.x nếu phần cài đặt cho phép.
- Vercel: giữ Build Command `npm run generate`; để Output Directory Override tắt khi Nuxt/Nitro đã tạo `.vercel/output/static`.
- Nếu log báo `Unknown env config "cache-dir"`, xóa `NPM_CONFIG_CACHE_DIR` trong Project Settings → Environment Variables hoặc bỏ `cache-dir=...` khỏi `.npmrc`. npm dùng cấu hình `cache`, không phải `cache-dir`. Dự án không cần cấu hình cache riêng để build.


## Nhận diện giao diện Trường Sĩ quan Thông tin

- Đỏ truyền thống: `#C51F32` — nút chính, tab/trạng thái đang chọn và tiến trình.
- Vàng tín hiệu: `#FFD72E` — vùng nhấn, focus và chi tiết cần chú ý.
- Kem ngà: `#FFF8E5` — nền mặc định của ứng dụng.

Chế độ Kem được chọn mặc định cho người dùng mới; người dùng vẫn có thể chọn Sáng, Tối hoặc Tự động trong Cài đặt.


## Nhập nhiều file Excel (0.5.16)

- Có thể chọn hoặc kéo thả nhiều file `.xlsx`, `.xlsm`, `.xls` trong cùng một lần; mỗi workbook được kiểm tra độc lập theo cấu trúc lịch hiện có.
- File không hợp lệ được liệt kê riêng với lý do; không làm mất các file hợp lệ. Không có chế độ tự ánh xạ file khác cấu trúc.
- Các sheet lịch giữ metadata `sourceFile` để phân biệt lịch cùng tên đến từ các workbook khác nhau.
- Trước khi áp dụng, ứng dụng có màn hình xem trước; lịch trùng hoàn toàn được loại bỏ, lịch cùng đơn vị/sheet/lớp nhưng dữ liệu khác nhau được cảnh báo và giữ nguyên cho người dùng quyết định.
- Workbook được đọc tuần tự để giảm áp lực bộ nhớ; dữ liệu chỉ xử lý trên thiết bị.
