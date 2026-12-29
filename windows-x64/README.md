# برق (Barq Downloader) — ويندوز 64-بت

تطبيق سطح مكتب لنظام **Windows 10/11 (64-bit)** يجمع بين:
- **متصفح ويب مدمج** يلتقط أي نقرة تنزيل تلقائياً ويحوّلها فوراً إلى محرك برق.
- **محرك تنزيل متعدد المسارات (حتى 32 مساراً متوازياً)** عبر HTTP Range مع إمكانية الإيقاف المؤقت والاستكمال.
- **دمج بطاقات الشبكة المتاحة** (`Wi-Fi` + `Ethernet` + `USB Tethering`) بتوزيع المسارات تلقائياً على الواجهات المتصلة عبر `localAddress`.
- **مُثبّت تطبيقات ذكي** يميّز ملفات `.exe` و `.msi` و `.msix` و `.zip` ويعرض زر تثبيت آمن بعد التحقق من بصمة SHA-256.

> ملاحظة تقنية: تسريع التنزيل وتجميع الشبكات يعتمد على سرعة مزود الخدمة ودعم الخادم للـ HTTP Range، وعلى عدد بطاقات الشبكة المتصلة فعلياً باللابتوب.

---

## الطريقة 1: البناء التلقائي عبر GitHub (لا يحتاج تثبيت برامج ثقيلة)

1. أنشئ مستودعاً جديداً (Repository) على حسابك في GitHub.
2. ارفع جميع ملفات هذا المجلد (بما فيها المجلد المخفي `.github/workflows/build-windows-x64.yml`) إلى المستودع:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Barq Downloader Windows x64"
   git branch -M main
   git remote add origin https://github.com/USERNAME/REPO_NAME.git
   git push -u origin main
   ```
3. ادخل إلى تبويب **Actions** داخل المستودع على GitHub.
4. انتظر انتهاء سير العمل **Build Windows x64 Installer**.
5. نزّل ملفات `.exe` من قسم **Artifacts** (`Barq-Downloader-Windows-x64`).
6. إذا أردت نشر نسخة رسمية في **Releases** مباشرة:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

---

## الطريقة 2: البناء مباشرة على جهاز ويندوز 64-بت

1. ثبّت **Node.js 20 أو أحدث** من `https://nodejs.org`.
2. انقر نقراً مزدوجاً على الملف **`build-windows.bat`**.
3. بعد انتهاء البناء ستجد ملف المثبّت (`NSIS .exe`) والنسخة المحمولة (`Portable .exe`) داخل المجلد **`release\`**.

---

## هيكل المجلد

```text
windows-x64/
├── .github/workflows/build-windows-x64.yml   # ملف البناء التلقائي على GitHub Actions
├── assets/icon.svg                           # أيقونة التطبيق
├── electron/
│   ├── main.js                               # العملية الرئيسية والتقاط تنزيلات المتصفح
│   ├── preload.js                            # جسر IPC آمن
│   └── engine.js                             # محرك التنزيل متعدد المسارات ودمج الشبكات
├── src/
│   ├── index.html                            # واجهة التطبيق العربية
│   ├── styles.css                            # تنسيقات الواجهة
│   └── app.js                                # منطق المتصفح ومدير التنزيل
├── build-windows.bat                         # سكربت بناء بنقرة واحدة لويندوز
├── electron-builder.yml                      # إعدادات حزمة ويندوز x64 (NSIS + Portable)
├── package.json                              # تعريف الحزم وأوامر البناء
└── README.md                                 # هذا الدليل
```
