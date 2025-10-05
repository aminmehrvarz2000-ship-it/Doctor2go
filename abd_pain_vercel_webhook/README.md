# Vercel Serverless Webhook for Dialogflow ES (Persian, Abdominal Pain)

## دیپلوی در Vercel (رایگان)
1) این زیپ را دانلود و از حالت فشرده خارج کن.
2) یک ریپو بساز (GitHub/GitLab/Bitbucket) و فایل‌ها را push کن.
3) در Vercel روی "New Project" بزن، ریپو را انتخاب کن، تنظیم خاصی لازم نیست.
4) بعد از Deploy، آدرس عمومی می‌گیری مثل: https://YOUR-PROJECT.vercel.app/webhook
5) همین URL را در Dialogflow ES → Fulfillment → Webhook بگذار و فعال کن.

## تست لوکال
```bash
npm i -g vercel
npm install
vercel dev   # سرویس لوکال
# یا فقط:
# npm start (البته این فقط فایل را اجرا می‌کند و شبیه سرورلس نیست)
```

## توجه
- مسیر `/webhook` همان endpoint اصلی است.
- نیازی به Express نیست؛ Vercel Function مستقیماً req/res را می‌گیرد و با `dialogflow-fulfillment` سازگار است.