import type { Metadata } from 'next';
import { Vazirmatn } from 'next/font/google';
import './globals.css';

const vazirmatn = Vazirmatn({
  subsets: ['arabic'],
  weight: ['400', '500', '700', '900'],
  variable: '--font-vazirmatn',
});

export const metadata: Metadata = {
  title: 'مسیر درسی | برنامه‌ریزی و گزارش کنکور و امتحان نهایی',
  description:
    'اپلیکیشن دو‌بخشی برنامه‌ریزی، ثبت دقیق مطالعه و گزارش‌گیری ویژهٔ دانش‌آموزان متوسطهٔ دوم و مشاوران',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable}>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased font-[family-name:var(--font-vazirmatn)]">
        {children}
      </body>
    </html>
  );
}
