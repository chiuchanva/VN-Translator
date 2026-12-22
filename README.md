<div align="center">
  <a href="https://vietquest-studio.contentmetal512.chatgpt.site/"><img src="assets/logo.jpeg" alt="VN Translator" width="250" /></a>
  <h1>VN Translator</h1>  <img src="https://capsule-render.vercel.app/api?type=waving&amp;height=100&amp;section=header&amp;theme=cobalt" alt="VN Translator banner" width="100%" />
  <h3>Modern Web Toolkit for Translating Ren’Py &amp; RPG Maker Games</h3>
  <p><strong>Also supporting Unity, Godot, Kirikiri/KAG, Artemis and more · Desktop &amp; Android</strong></p>
  <img src="assets/thumbnail.png" alt="VN Translator preview" width="720" />
  <p>
    <a href="https://vietquest-studio.contentmetal512.chatgpt.site/"><img src="https://img.shields.io/badge/Live_Demo-Open_App-7C3AED?style=for-the-badge" alt="Live Demo" /></a>
    <a href="https://github.com/chiuchanva/VN-Translator/releases/latest"><img src="https://img.shields.io/badge/Download-Full_Source-2563EB?style=for-the-badge" alt="Full source" /></a>
    <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="MIT" />
  </p>
</div>

**VN Translator** là bộ công cụ dịch game trên trình duyệt, dành cho người Việt hóa game, modder và nhà phát triển. Công cụ tự nhận diện các nguồn văn bản tương thích, hỗ trợ dịch máy và chỉnh sửa thủ công, bảo vệ mã điều khiển và xuất lại dữ liệu game. Sử dụng trên máy tính và điện thoại Android mà không cần cài phần mềm dịch riêng.

## 🎮 Game thực tế đã dùng để kiểm thử và nâng cấp Unity

Danh sách game dùng trong quá trình kiểm thử và cải tiến công cụ (22/12/2026):

| Game | Dữ liệu và cải tiến đã kiểm thử | Số dòng/mục nhận diện |
| --- | --- | ---: |
| **Bomb Defusal** | Game được bổ sung theo danh sách của chủ dự án; chi tiết kiểm thử chưa được đối chiếu lại. | — |
| **Breast Milkshake Cafe** | Windows và Android; StreamingAssets / Localization tiếng Anh, 10 tệp CSV mỗi bản, nhập/xuất theo đúng đường dẫn. | Windows: 2.904 · Android: 3.512 |
| **Sisters Connect** | APK Android, Unity AssetBundle .bin, bảng kịch bản tiếng Anh; tìm và đọc hai gói t001n.bin / t001.bin, bảo toàn manifest. | 28.703 dòng / 265 script |
| **Happiness Double Room** | APK Android, Naninovel, data.unity3d; chỉ lấy English, loại bản Việt có sẵn khi nhập, đọc/ghi theo từng khối và sửa cảnh báo placeholder sai. | 14.706 mục English |
| **V-Lover** | APK Android; Unity mới, I2 Localization và Utage AdvImportBook; nhập và xuất lại hai bảng, giữ mã kỹ thuật. | 3.073 I2 + 4.907 Utage = 7.980 |
| **Doll Room (エレノア)** | APK Android; TextAsset và uGUI Text, loại chữ mẫu prefab, giữ nguyên dữ liệu ngoài mục tiêu khi xuất. | 511 mục English |
| **Office Peeping (办公室的窥视 v1.3.1)** | APK Android; Unity Addressables / StringTable, quét đủ 127 gói ứng viên, lọc Debug UI, CRC catalog, giữ kiểu nén và kiểm tra bản xuất. | 7.091 mục English trong bảng + 12 dòng UI cảnh xác minh riêng |
| **XSerum DEMO 0.0.6.1** | RAR5 không solid, data.unity3d và bảng kịch bản riêng; nhận diện locale và xuất bản vá có kiểm tra cấu trúc. | 1.295 mục English (1.181 kịch bản + 114 UI) |
| **RoundAndRoundTrain 1.0** | APK Android; ScenarioData tiếng Trung, hơn 4.000 TextAsset, uGUI Text; chế độ Auto đọc ngôn ngữ nguồn, bảo toàn lệnh kịch bản và kiểm tra xuất lại. | 11.627 thoại + 503 UI = 12.130 |

**Phạm vi kiểm thử:** số liệu là kết quả bộ đọc tại từng đợt phát triển và trên các mẫu tệp tương ứng, không phải số lượng thoại tuyệt đối của mọi phiên bản game. Đã kiểm tra nhập, lọc, xuất và đọc lại dữ liệu ở các trường hợp nêu trên; chưa xác nhận chạy game đã dịch trên tất cả thiết bị. Không công bố APK, tài nguyên game, bản dịch hay liên kết tải game trong repository. Xem thêm [ghi chú kỹ thuật Unity](UNITY-EXTRACTION-NOTES.md).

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

## 🧰 Danh sách đầy đủ công cụ

- [Ren’Py Translator](https://vietquest-studio.contentmetal512.chatgpt.site/renpy/) — Dịch script, hội thoại và biến được bảo vệ.
- [Pro Ren’Py Translator](https://vietquest-studio.contentmetal512.chatgpt.site/prenpy/) — Dịch theo lô, lọc dòng, tìm/thay thế, TM và xuất dự án.
- [Ren’Py Compiler](https://vietquest-studio.contentmetal512.chatgpt.site/renpyc/) — Tiện ích xử lý script Ren’Py.
- [RPG Maker Translator](https://vietquest-studio.contentmetal512.chatgpt.site/rpgm/) — Dữ liệu JSON, lời thoại và văn bản hệ thống MV/MZ.
- [Pro RPG Maker Translator](https://vietquest-studio.contentmetal512.chatgpt.site/prpgm/) — Bảng dịch nâng cao, chỉnh sửa và xuất file.
- [RPGM Ultimate](https://vietquest-studio.contentmetal512.chatgpt.site/rpgmu/) — Trích xuất, dịch, ghép bản dịch.
- [Kirikiri / KAG Translator](https://vietquest-studio.contentmetal512.chatgpt.site/kag/) — Xử lý văn bản và script .ks.
- [Artemis AST Translator](https://vietquest-studio.contentmetal512.chatgpt.site/artemis/) — Trích xuất hội thoại từ AST và ghép lại.
- [Pro Unity Translator](https://vietquest-studio.contentmetal512.chatgpt.site/unity/) — Tự quét tài nguyên, lọc ngôn ngữ và mã game, xuất file tương thích.
- [Pro Godot Translator](https://vietquest-studio.contentmetal512.chatgpt.site/godot/) — Dịch bảng ngôn ngữ và tài nguyên văn bản Godot tương thích.
- [Game Text Editor](https://vietquest-studio.contentmetal512.chatgpt.site/ace-editor.html) — Soạn thảo văn bản game trong trình duyệt.
- [VN Translator AIO](https://vietquest-studio.contentmetal512.chatgpt.site/aio/) — Giao diện công cụ dịch tích hợp.
- [Tài liệu hướng dẫn](https://vietquest-studio.contentmetal512.chatgpt.site/docs/) — Hướng dẫn các công cụ, API keys, quy trình và kiểm tra lỗi.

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

## 🛠️ Lịch sử phát triển và toàn bộ cải tiến

### 1. Nền tảng và giao diện
- Giữ bộ công cụ Ren’Py, Pro Ren’Py, RPG Maker, Pro RPG Maker, RPGM Ultimate, Kirikiri/KAG, Artemis, trình xử lý script Ren’Py và trình chỉnh văn bản.
- Tách Pro Unity và Pro Godot thành các trang công cụ độc lập, đồng bộ giao diện với Pro Ren’Py: toolbar, Source / Translation / Meta, tìm kiếm, lọc, dịch hàng loạt, xuất tệp và Translation Memory.
- Tối ưu màn hình điện thoại, vùng Source có thể cuộn để đọc đủ câu dài. Bỏ màn hình giới thiệu thừa. Giữ tiến độ bản dịch đã lưu khi cập nhật.

### 2. Đọc tệp và tự động nhận diện Unity
- Mở APK, ZIP, thư mục, RAR5 không solid tương thích; nhận diện tài nguyên theo header, đường dẫn, đuôi tệp, thay vì chỉ dựa vào resources.assets.
- Quét StreamingAssets, Localization, Unity SerializedFile, resources, sharedassets, mainData, level, data.unity3d, UnityFS, AssetBundle, Addressables và bundle không có đuôi rõ ràng.
- Mở rộng bảng văn bản CSV/TSV/JSON/XML, YAML, XLIFF, RESX, SRT, TextAsset UTF-8/UTF-16, XUnity dictionary, Yarn Spinner, Ink, Lean Localization và dữ liệu dạng .bytes/.loc/.lang đã xác minh.
- Nhận diện I2 Localization, Utage, Naninovel, ScenarioData, StringTable, ResourceManager và các bảng tùy biến có cấu trúc. Nhận diện trường hiển thị của uGUI Text, TextMeshPro, TextMesh, dropdown, DialogueDatabase và MonoBehaviour có TypeTree xác minh được.
- Quét nhiều tài nguyên hơn, hỗ trợ tệp lớn theo từng vùng; báo rõ gói chưa đọc được và tránh khẳng định đã quét hết nếu chưa đủ bằng chứng.

### 3. Lọc ngôn ngữ và văn bản game
- English-first: ưu tiên bảng và cột English thực sự nếu game chứa nhiều ngôn ngữ. Chế độ English only không lấy các ngôn ngữ khác.
- Nếu không có English, Auto lấy Japanese hoặc một ngôn ngữ nguồn duy nhất xác minh được (ví dụ Chinese, Korean, Russian, French, Thai). Không gộp nhiều nguồn ngôn ngữ khi chưa rõ.
- Nhận diện theo metadata locale, đường dẫn, cấu trúc bảng và phân tích ngôn ngữ; không chỉ dựa vào bảng chữ cái.
- Không lấy bản Việt có sẵn vào ô Translation khi mở dự án mới. Tự lưu tiến độ cũ, giữ bản dịch khi nâng cấp và hỗ trợ cập nhật dự án.
- Lọc code, ID, key, tên biến, đường dẫn, hash, trường debug, lệnh điều khiển, metadata không phải lời thoại; bảo vệ placeholder, thẻ và cấu trúc. Giảm cảnh báo sai đối với dấu câu, dấu ba chấm và lời nói lắp.

### 4. Xuất bản dịch và kiểm tra tính toàn vẹn
- Bảo toàn dữ liệu không dịch, các cột/ngôn ngữ khác, ID và mã điều khiển. Tái dựng các cấu trúc binary được xác minh, cập nhật kích thước và CRC khi cần.
- Giữ kiểu nén UnityFS/LZ4 và cập nhật Addressables catalog trong trường hợp hỗ trợ. Kiểm tra đối tượng không chỉnh sửa và tệp ghi ra qua bộ đọc độc lập khi có thể.
- Xuất tệp/ZIP, patch Unity tương thích và tiện ích Python cho các trường hợp cần áp lại bản dịch. Dữ liệu không đủ bằng chứng để ghi trực tiếp phải được báo giới hạn.

### 5. Định dạng và kiến trúc tham khảo
- Nghiên cứu AnyLang, UnityLocalizer, UnityPy, AssetStudio/AssetRipper, TypeTreeGeneratorAPI, game-locale-extractor và Contextual.StaticTranslatorUnity; triển khai logic phù hợp trình duyệt.
- Không khẳng định đã port toàn bộ các công cụ PC: tính năng native, runtime hook, dữ liệu mã hóa, và schema thiếu vẫn là giới hạn.
- Giữ giấy phép thư viện và thông tin bản quyền; xem [Ghi chú kỹ thuật Unity](UNITY-EXTRACTION-NOTES.md) để đọc chi tiết từng đợt cải tiến và kiểm thử.

### 6. Kiểm thử và phát hành
- Kiểm thử nhập, dịch, xuất, đọc lại; multilingual, placeholder, locale, dữ liệu có cấu trúc và binary, RAR, AssetBundle, Addressables và quét trên 300 tệp văn bản mẫu.
- Đối chiếu một số game Unity thật bằng UnityPy độc lập để kiểm tra các đối tượng thay đổi và giữ nguyên các đối tượng khác. Kiểm thử cấu trúc không đồng nghĩa mọi game đã được chạy thử sau khi áp bản dịch.
- Công khai đầy đủ mã nguồn trên GitHub; đưa mọi thư mục engine ra gốc như VN Translator ban đầu; bảo toàn README, giấy phép và tài nguyên dự án. Không đưa game thử nghiệm hay API key vào repo.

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
├── LICENSE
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
├── docs/
├── build.mjs
├── verify.mjs
├── serve.mjs
├── worker.mjs
├── web-files.mjs
└── package.json
```

## 💻 Chạy thử cục bộ

Clone repository hoặc chọn **Code → Download ZIP** để lấy mã nguồn theo cấu trúc thư mục gốc. Yêu cầu Node.js 20+ cho kiểm thử:

```bash
npm run build
npm test
```

Có thể xem trang tĩnh với Python:

```bash
python -m http.server 8080
```

Mở http://localhost:8080. Một số proxy API cần server tương ứng. Cấu hình hosting riêng của nhà cung cấp cần được thiết lập khi triển khai worker.

## 🔒 An toàn & quyền riêng tư

- Xuất bản dịch định kỳ để tránh mất tiến độ nếu xóa dữ liệu trình duyệt.
- Khi dùng dịch máy, văn bản cần dịch có thể được gửi tới nhà cung cấp dịch vụ đã chọn.
- Chỉ dịch game bạn có quyền sử dụng; luôn giữ bản gốc và kiểm thử trước khi chia sẻ bản vá.

## 📜 Giấy phép & ghi nhận

Dự án kế thừa [VN Translator của ZiolKen](https://github.com/ZiolKen/vntranslator) theo [giấy phép MIT](LICENSE). Các cải tiến Unity/Godot được tích hợp trong bản này. Thông tin bản quyền và thông báo giấy phép của các thư viện bên thứ ba được giữ trong mã nguồn.

**Báo lỗi và góp ý:** [GitHub Issues](https://github.com/chiuchanva/VN-Translator/issues). Vui lòng nêu engine, loại tệp và các bước tái hiện.


Các mẫu cấu hình GitHub Actions và Funding gốc được lưu trong upstream-github/, không tự kích hoạt triển khai hoặc tài trợ.
