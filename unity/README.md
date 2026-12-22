# Pro Unity Translator

- `index.html`: giao diện Pro riêng.
- `app.js`: khởi động trình chỉnh sửa dùng chung.
- `engine.js`, `parsers/`: mã xử lý định dạng Unity.
- `style.css`: kế thừa giao diện Pro Ren’Py (các kiểu dùng chung trong aio/pro.css).
- Kho dự án: vn-unity; giữ nguyên dữ liệu đã lưu trên cùng origin.

### Safe text discovery

The web editor does not blindly scan executable assemblies, IL2CPP string pools,
or arbitrary serialized bytes for English-looking strings. It recognizes
localization data, typed UI fields, and supported script formats. Debugger UI is
identified by verified component classes and its object hierarchy. For JSON,
the owning field/container and locale are checked before the value is offered
for translation; export validates current editable locations again. Unknown or
ambiguous data may require another format-specific reader, so complete text
coverage is not guaranteed. Re-importing the original preserves matching drafts
and backs up excluded drafts.

Reference implementations studied (independent implementation, not copied):
- [AnyLang](https://github.com/giveptr/anylang): class-aware MonoBehaviour fields,
  localization table identity, and structured TextAsset rewriting.
- [UnityLocalizer](https://github.com/Lord0fTurk/UnityLocalizer): TypeTree field
  classification, technical key exclusion, explicit localization languages.
- [UnityPy](https://github.com/K0lb3/UnityPy) and
  [TypeTreeGeneratorAPI](https://github.com/UnityPy-Org/TypeTreeGeneratorAPI):
  independent asset parsing and type-tree metadata.
- [game-locale-extractor](https://github.com/ruonanzh/game-locale-extractor):
  matching localization table values with their shared entry keys.
- [Contextual.StaticTranslatorUnity](https://github.com/Dianat3/Contextual.StaticTranslatorUnity):
  protecting placeholder tokens and runtime text replacement.
