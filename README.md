<div align="center">
  <img src="https://vietquest-studio.contentmetal512.chatgpt.site/assets/logo.jpeg" alt="VN Translator" width="120" />
  <h1>VN Translator</h1>
  <p><strong>Game Translation Toolkit · Web-based · Desktop & Android</strong></p>
  <p>
    <a href="https://vietquest-studio.contentmetal512.chatgpt.site/"><img src="https://img.shields.io/badge/Live_Demo-Open_App-7C3AED?style=for-the-badge" alt="Live Demo" /></a>
    <a href="https://github.com/chiuchanva/VN-Translator/releases/latest"><img src="https://img.shields.io/badge/Download-Full_Source-2563EB?style=for-the-badge" alt="Full source" /></a>
    <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="MIT" />
  </p>
</div>

**VN Translator** là bộ công cụ dịch game trên trình duyệt, dành cho người Việt hóa game, modder và nhà phát triển. Công cụ tự nhận diện các nguồn văn bản tương thích, hỗ trợ dịch máy và chỉnh sửa thủ công, bảo vệ mã điều khiển và xuất lại dữ liệu game. Sử dụng trên máy tính và điện thoại Android mà không cần cài phần mềm dịch riêng.

## 🌐 Sử dụng trực tuyến

- [Trang chính](https://vietquest-studio.contentmetal512.chatgpt.site/)
- [Pro Unity Translator](https://vietquest-studio.contentmetal512.chatgpt.site/unity/)
- [Pro Godot Translator](https://vietquest-studio.contentmetal512.chatgpt.site/godot/)
- [Pro Ren’Py Translator](https://vietquest-studio.contentmetal512.chatgpt.site/prenpy/)
- [Tải toàn bộ mã nguồn](https://github.com/chiuchanva/VN-Translator/releases/latest)

## ✨ Tính năng chính

- Nhập nhiều tệp, thư mục hoặc gói game được hỗ trợ.
- Tự nhận diện nguồn văn bản theo cấu trúc engine và ngôn ngữ.
- Bảng Source / Translation, tìm kiếm, lọc, chọn dòng, Undo / Redo, Find / Replace.
- Dịch hàng loạt, dịch dòng đã chọn hoặc các dòng chưa dịch.
- Translation Memory, tự lưu tiến độ và hỗ trợ tiếp tục dự án.
- Kiểm tra placeholder, biến và thẻ định dạng để hạn chế lỗi sau khi dịch.
- Xuất tệp hoặc ZIP phù hợp với engine; giữ nguyên dữ liệu không cần dịch khi cấu trúc được xác minh.
- Giao diện tối, thích ứng với desktop và điện thoại.

## 🎮 Các engine & công cụ

| Công cụ | Chức năng |
| --- | --- |
| Ren’Py / Pro Ren’Py | Trích xuất và dịch hội thoại từ script .rpy, giữ biến và thẻ Ren’Py. |
| Ren’Py Compiler | Tiện ích xử lý script Ren’Py tương thích. |
| RPG Maker / Pro RPG Maker | Dịch dữ liệu JSON và hội thoại RPG Maker MV/MZ. |
| RPGM Ultimate | Quy trình trích xuất, dịch và ghép bản dịch. |
| Kirikiri / KAG | Xử lý hội thoại trong script .ks tương thích. |
| Artemis | Xử lý hội thoại AST được hỗ trợ. |
| Pro Unity | Quét tài nguyên Unity, bảng ngôn ngữ, thoại và UI text. |
| Pro Godot | Nhập và chỉnh sửa tài nguyên văn bản Godot tương thích. |
| Game Text Editor | Chỉnh sửa các tệp văn bản game. |

## 🧊 Pro Unity Translator

### Nhận diện dữ liệu tự động

Hỗ trợ các cấu trúc phổ biến: APK, ZIP, thư mục game, RAR5 không solid tương thích; .assets, .unity3d, UnityFS / AssetBundle, Addressables, StreamingAssets; TextAsset, Localization StringTable, I2 Localization, Naninovel, Utage, ScenarioData; CSV, TSV, JSON, XML, XLIFF, RESX, SRT; UI Text, TextMeshPro và trường hội thoại MonoBehaviour có TypeTree được xác minh.

### Nhận diện ngôn ngữ

- **Auto (English first):** nếu game có English, chỉ chọn English. Nếu không có English, chọn Japanese hoặc một ngôn ngữ nguồn duy nhất đã nhận diện được.
- **English only:** chỉ lấy văn bản English.
- Khi nhập dự án mới, ô Translation để trống; không lấy bản Việt có sẵn làm bản dịch.

### Bảo vệ cấu trúc game

- Ưu tiên trường hiển thị thoại, menu, lựa chọn và nội dung người chơi đọc được.
- Loại bỏ key, ID, tên biến, đường dẫn tài nguyên, trường kỹ thuật, lệnh game và metadata khi nhận diện được.
- Bảo toàn placeholder, thẻ định dạng, mã điều khiển và dữ liệu ngoài mục tiêu.
- Báo khi có tài nguyên chưa quét được; không đánh đồng kết quả chưa đầy đủ với toàn bộ thoại.
- Kiểm tra cấu trúc, dữ liệu không thay đổi và CRC ở các AssetBundle được hỗ trợ.

> **Lưu ý:** Unity có nhiều cấu trúc tùy biến. Game mã hóa, định dạng độc quyền, MonoBehaviour thiếu schema hoặc nội dung chỉ sinh lúc chạy có thể cần công cụ hỗ trợ khác. Luôn sao lưu dữ liệu gốc và thử nghiệm bản dịch trong game.

## 🤖 Dịch máy

Các lựa chọn có thể gồm DeepSeek, OpenAI, Gemini, DeepL, Index-Translate và Lingva/Google, tùy engine và cấu hình. Các API trả phí cần khóa API hợp lệ. Không đăng API key lên GitHub. Hãy rà soát ngữ cảnh, xưng hô và định dạng trước khi xuất.

## 📖 Hướng dẫn sử dụng

1. Chọn công cụ đúng engine game.
2. Mở tệp, thư mục hoặc APK/ZIP được hỗ trợ.
3. Kiểm tra ngôn ngữ nguồn, số dòng và cảnh báo quét.
4. Chọn ngôn ngữ đích, dịch theo lô hoặc chỉnh sửa thủ công.
5. Kiểm tra placeholder, định dạng và chất lượng bản dịch.
6. Xuất file hoặc ZIP. Sao lưu dữ liệu gốc rồi thử bản dịch trong game.

## 📁 Cấu trúc mã nguồn

```text
VN-Translator/
├── README.md
├── package.json
├── build.mjs
├── verify.mjs
├── serve.mjs
├── worker.mjs
└── site/
    ├── index.html
    ├── unity/       # Pro Unity Translator
    ├── godot/       # Pro Godot Translator
    ├── renpy/       # Ren’Py Translator
    ├── prenpy/      # Pro Ren’Py Translator
    ├── renpyc/      # Ren’Py Compiler
    ├── rpgm/        # RPG Maker Translator
    ├── prpgm/       # Pro RPG Maker Translator
    ├── rpgmu/       # RPGM Ultimate
    ├── kag/         # Kirikiri / KAG
    ├── artemis/     # Artemis AST Translator
    ├── aio/         # Giao diện và xử lý chung
    ├── api/         # Client và proxy dịch
    ├── functions/   # API phía server
    ├── assets/
    └── docs/
```

## 💻 Chạy thử cục bộ

Tải file **VN-Translator-Full-Source.zip** từ Releases và giải nén. Yêu cầu Node.js 20+ cho kiểm thử:

```bash
node verify.mjs
```

Có thể xem trang tĩnh với Python:

```bash
python -m http.server 8080 --directory site
```

Mở http://localhost:8080. Một số proxy API cần server tương ứng. Cấu hình hosting riêng của nhà cung cấp cần được thiết lập khi triển khai worker.

## 🔒 An toàn & quyền riêng tư

- Xuất bản dịch định kỳ để tránh mất tiến độ nếu xóa dữ liệu trình duyệt.
- Khi dùng dịch máy, văn bản cần dịch có thể được gửi tới nhà cung cấp dịch vụ đã chọn.
- Chỉ dịch game bạn có quyền sử dụng; luôn giữ bản gốc và kiểm thử trước khi chia sẻ bản vá.

## 📜 Giấy phép & ghi nhận

Dự án kế thừa [VN Translator của ZiolKen](https://github.com/ZiolKen/vntranslator) theo giấy phép MIT. Các cải tiến Unity/Godot được tích hợp trong bản này. Thông tin bản quyền và thông báo giấy phép của các thư viện bên thứ ba được giữ trong mã nguồn.

**Báo lỗi và góp ý:** [GitHub Issues](https://github.com/chiuchanva/VN-Translator/issues). Vui lòng nêu engine, loại tệp và các bước tái hiện.
