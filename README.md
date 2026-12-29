# فاصله‌نگار

اصلاح‌گر نیم‌فاصله و فاصله‌گذاری فارسی — وب‌اپ کاملاً استاتیک و آفلاین (TXT/Markdown).

- همه پردازش‌ها در مرورگر انجام می‌شود؛ سرور/دیتابیس/API ندارد.
- موتور اصلاح (`src/core`, `src/rules`) از رابط کاربری مستقل است.

## داکیومنت

راهنمای کامل و فشرده: [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md)

## راه‌اندازی

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # dist/
npm test           # 105 تست
npm run typecheck
npm run dict:build
```
