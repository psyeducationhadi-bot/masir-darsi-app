# ساخت APK نسخه UI جدید

این سورس یک اپ Native با Expo/React Native است؛ وب‌اپ یا WebView نیست.

## روش سریع با Android Studio

1. پروژه را باز کنید.
2. اگر `node_modules` وجود نداشت:

```bash
npm install
```

3. پروژه اندروید را آماده کنید:

```bash
npx expo prebuild --platform android
```

4. APK دیباگ نصب‌شدنی:

```bash
cd android
./gradlew assembleDebug
```

خروجی:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

## نسخه ریلیز

برای نسخه release باید keystore بسازید یا keystore قبلی را داشته باشید:

```bash
cd android
./gradlew assembleRelease
```

## نسخه ۱.۴.۰ — برنامه PDF «صفر تا صد»

- برنامه ۱۱۴ روزه (مهر تا دی) جایگزین برنامه قبلی شده است؛ روز اول (۷ مهر در PDF) روی **۳۰ آبان ۱۴۰۵** قرار دارد.
- داده برنامه با `node tools/build_plan_data.mjs` ساخته می‌شود (فایل خروجی: `src/data/seed-data.json`).
- تاریخ شروع از «تنظیمات ← تاریخ شروع برنامه» قابل تغییر است؛ همه روزها و مرورها روی تقویم جابه‌جا می‌شوند.
- مرورهای ۱ روز، ۳ روز، ۲ هفته، ۱ ماه و ۳ ماه بعد از تاریخ واقعی مطالعه‌ی هر مبحث چیده می‌شوند.
- ثبت‌های نسخه‌های قبلی (برنامه ۸۱ روزه) هنگام اولین اجرا در فایل `masir-balini-state-v4-archive.json` آرشیو می‌شوند؛ دفتر خطا، تنظیمات و چک‌لیست‌ها حفظ می‌شوند.
