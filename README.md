# همراه اضطراری — نسخه وب (React + TypeScript + Vite + PWA)

نسخه وب پیش‌رونده (PWA) اپلیکیشن **همراه اضطراری**؛ کاملاً فارسی (RTL)، بدون وابستگی به سرور خارجی، قابل نصب روی صفحه اصلی اندروید، آیفون (iOS) و دسکتاپ، و آماده انتشار خودکار روی **GitHub Pages**.

## اجرای محلی (Development)
```bash
npm install
npm run dev
```

## ساخت نسخه نهایی (Production Build)
```bash
npm run build
```

## راهنمای انتشار رایگان روی GitHub Pages (با HTTPS خودکار)
1. یک ریپازیتوری جدید در GitHub بسازید (مثلاً `hamrah-emergency-web`).
2. تمام فایل‌ها و پوشه‌های داخل این پروژه (شامل پوشه `.github`) را آپلود و Commit کنید.
3. در ریپازیتوری وارد تب **Settings → Pages** شوید.
4. در بخش **Build and deployment** گزینه **Source** را روی **`GitHub Actions`** قرار دهید.
5. وارد تب **Actions** شوید؛ ورک‌فلو `Deploy Hamrah Emergency Web PWA to GitHub Pages` به صورت خودکار پروژه را ساخته و منتشر می‌کند و لینک نهایی (`https://<username>.github.io/<repo>/`) را نمایش می‌دهد.
