import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { faNumber, formatMinutes, persianLongDate, persianShortDate } from './format';
import type { PlanDay } from './plan';
import type { StudyLog, TestError, UserSettings } from '@/types/app';
import type { MissedPart } from './missed';

const BASE_HTML_STYLE = `
  @import url('https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;600;700;800;900&display=swap');
  @page {
    size: A4 portrait;
    margin: 12mm 10mm;
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  body {
    direction: rtl;
    font-family: 'Vazirmatn', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    background-color: #F8FAFC;
    color: #0F172A;
    margin: 0;
    padding: 16px;
    font-size: 11pt;
    line-height: 1.6;
  }
  .container {
    max-width: 820px;
    margin: 0 auto;
    background: #FFFFFF;
    border-radius: 16px;
    border: 1px solid #E2E8F0;
    padding: 24px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.05);
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 2px solid #6366F1;
    padding-bottom: 16px;
    margin-bottom: 20px;
  }
  .header-titles h1 {
    font-size: 20pt;
    font-weight: 900;
    color: #1E1B4B;
    margin: 0 0 4px 0;
  }
  .header-titles p {
    font-size: 10pt;
    color: #64748B;
    margin: 0;
  }
  .badge-app {
    background: #4F46E5;
    color: #FFFFFF;
    padding: 6px 14px;
    border-radius: 9999px;
    font-weight: 800;
    font-size: 9.5pt;
    letter-spacing: 0.5px;
  }
  .meta-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    background: #F1F5F9;
    padding: 12px 16px;
    border-radius: 12px;
    margin-bottom: 20px;
  }
  .meta-item {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .meta-label {
    font-size: 8.5pt;
    color: #64748B;
    font-weight: 600;
  }
  .meta-value {
    font-size: 10pt;
    color: #0F172A;
    font-weight: 800;
  }
  .kpi-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 12px;
    margin-bottom: 24px;
  }
  .kpi-card {
    background: #F8FAFC;
    border: 1px solid #E2E8F0;
    border-radius: 12px;
    padding: 12px;
    text-align: center;
  }
  .kpi-title {
    font-size: 8.5pt;
    color: #64748B;
    font-weight: 700;
    margin-bottom: 4px;
  }
  .kpi-value {
    font-size: 16pt;
    font-weight: 900;
    color: #4F46E5;
  }
  .section-title {
    font-size: 12pt;
    font-weight: 900;
    color: #1E293B;
    border-right: 4px solid #4F46E5;
    padding-right: 8px;
    margin: 20px 0 12px 0;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 20px;
    font-size: 9pt;
  }
  th {
    background: #EEF2F6;
    color: #334155;
    font-weight: 800;
    padding: 8px 10px;
    text-align: right;
    border: 1px solid #CBD5E1;
  }
  td {
    padding: 8px 10px;
    border: 1px solid #E2E8F0;
    color: #1E293B;
  }
  tr:nth-child(even) {
    background-color: #F8FAFC;
  }
  .tag {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 6px;
    font-size: 8pt;
    font-weight: 700;
  }
  .tag-success { background: #DCFCE7; color: #166534; }
  .tag-warning { background: #FEF3C7; color: #92400E; }
  .tag-danger { background: #FEE2E2; color: #991B1B; }
  .tag-primary { background: #E0E7FF; color: #3730A3; }
  .counselor-box {
    margin-top: 24px;
    border: 1.5px dashed #CBD5E1;
    border-radius: 12px;
    padding: 16px;
    background: #FAFAFA;
    page-break-inside: avoid;
  }
  .counselor-box h3 {
    margin: 0 0 8px 0;
    font-size: 10.5pt;
    font-weight: 800;
    color: #334155;
  }
  .counselor-lines {
    min-height: 60px;
    border-bottom: 1px dotted #CBD5E1;
    margin-bottom: 8px;
  }
  .counselor-signature {
    display: flex;
    justify-content: space-between;
    margin-top: 14px;
    font-size: 9pt;
    color: #64748B;
  }
  .footer {
    text-align: center;
    font-size: 8pt;
    color: #94A3B8;
    margin-top: 24px;
    border-top: 1px solid #E2E8F0;
    padding-top: 8px;
  }
`;

/**
 * Shared helper to output PDF and trigger sharing dialog
 */
async function printAndShareHtml(html: string, dialogTitle: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      await Print.printAsync({ html });
      return 'printed-web';
    }

    const { uri } = await Print.printToFileAsync({
      html,
      margins: { left: 20, top: 20, right: 20, bottom: 20 },
    });

    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(uri, {
        UTI: '.pdf',
        mimeType: 'application/pdf',
        dialogTitle,
      });
    }

    return uri;
  } catch (error) {
    console.error('PDF generation error:', error);
    return null;
  }
}

/**
 * 1. Weekly Performance Report Card PDF
 */
export async function generateWeeklyReportPdf(options: {
  settings: UserSettings;
  weekNumber: number;
  startDateIso: string;
  endDateIso: string;
  studyLogs: StudyLog[];
  plannedMinutes: number;
  days: PlanDay[];
}): Promise<string | null> {
  const { settings, weekNumber, startDateIso, endDateIso, studyLogs, plannedMinutes, days } = options;

  const dayIds = new Set(days.map((d) => d.id));
  const weekLogs = studyLogs.filter((l) => dayIds.has(l.dayId) || (Boolean(l.studiedIso) && l.studiedIso >= startDateIso && l.studiedIso <= endDateIso));

  const totalMinutes = weekLogs.reduce((sum, log) => sum + log.durationMinutes, 0);
  const totalPages = weekLogs.reduce((sum, log) => sum + log.pages, 0);
  const totalTests = weekLogs.reduce((sum, log) => sum + log.tests, 0);
  const totalReviews = weekLogs.reduce((sum, log) => sum + log.reviews, 0);
  const avgFocus = weekLogs.length ? (weekLogs.reduce((sum, log) => sum + log.focus, 0) / weekLogs.length).toFixed(1) : '۰';
  const realizationPercent = plannedMinutes > 0 ? Math.round((totalMinutes / plannedMinutes) * 100) : 0;

  // Day rows
  const dayRows = days
    .map((day) => {
      const logs = studyLogs.filter((l) => l.dayId === day.id);
      const dayMinutes = logs.reduce((s, l) => s + l.durationMinutes, 0);
      const dayTests = logs.reduce((s, l) => s + l.tests, 0);
      const dayPages = logs.reduce((s, l) => s + l.pages, 0);
      const courses = [...new Set(logs.map((l) => l.course))].join('، ') || '—';
      const statusClass = dayMinutes >= day.plannedMinutes * 0.9 ? 'tag-success' : dayMinutes >= day.plannedMinutes * 0.4 ? 'tag-warning' : 'tag-danger';
      const statusText = dayMinutes >= day.plannedMinutes * 0.9 ? 'انجام‌شده' : dayMinutes >= day.plannedMinutes * 0.4 ? 'نیمه‌انجام' : 'انجام‌نشده';

      return `
        <tr>
          <td><strong>${day.dayName}</strong> <br/><span style="color:#64748B;font-size:8pt">${day.persianDate}</span></td>
          <td>${courses}</td>
          <td>${faNumber(formatMinutes(dayMinutes))} <span style="color:#94A3B8">(${faNumber(day.plannedMinutes)} د)</span></td>
          <td>${faNumber(dayTests)}</td>
          <td>${faNumber(dayPages)}</td>
          <td><span class="tag ${statusClass}">${statusText}</span></td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <!DOCTYPE html>
    <html dir="rtl" lang="fa">
    <head>
      <meta charset="utf-8" />
      <title>کارنامه گزارش هفتگی - مسیر بالینی پرو</title>
      <style>${BASE_HTML_STYLE}</style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <div class="header-titles">
            <h1>کارنامه عملکرد و گزارش هفتگی</h1>
            <p>مسیر بالینی پرو • برنامه جامع کنکور کارشناسی ارشد و آزمون‌های بالینی</p>
          </div>
          <div class="badge-app">هفته ${faNumber(weekNumber)}</div>
        </div>

        <div class="meta-grid">
          <div class="meta-item">
            <span class="meta-label">نام داوطلب</span>
            <span class="meta-value">${settings.name}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">بازه زمانی</span>
            <span class="meta-value">${persianShortDate(startDateIso)} تا ${persianShortDate(endDateIso)}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">هدف هفتگی مصوب</span>
            <span class="meta-value">${faNumber(formatMinutes(settings.weeklyGoalMinutes))}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">درصد تحقق برنامه</span>
            <span class="meta-value" style="color: ${realizationPercent >= 80 ? '#166534' : '#991B1B'}">${faNumber(realizationPercent)}٪</span>
          </div>
        </div>

        <div class="kpi-row">
          <div class="kpi-card">
            <div class="kpi-title">مجموع ساعت مطالعه</div>
            <div class="kpi-value">${faNumber((totalMinutes / 60).toFixed(1))} س</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-title">تست‌های حل‌شده</div>
            <div class="kpi-value">${faNumber(totalTests)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-title">صفحات مطالعه‌شده</div>
            <div class="kpi-value">${faNumber(totalPages)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-title">میانگین تمرکز (از ۵)</div>
            <div class="kpi-value">${faNumber(avgFocus)}</div>
          </div>
        </div>

        <div class="section-title">ریز گزارش روزانه هفته</div>
        <table>
          <thead>
            <tr>
              <th>روز و تاریخ</th>
              <th>دروس مطالعه‌شده</th>
              <th>زمان واقعی</th>
              <th>تست</th>
              <th>صفحه</th>
              <th>وضعیت</th>
            </tr>
          </thead>
          <tbody>
            ${dayRows}
          </tbody>
        </table>

        <div class="counselor-box">
          <h3>تحلیل، ارزیابی و توصیه‌های مشاور تحصیلی:</h3>
          <div class="counselor-lines"></div>
          <div class="counselor-signature">
            <span>تاریخ بررسی و تایید: ___________________</span>
            <span>امضا و مهر مشاور: ___________________</span>
          </div>
        </div>

        <div class="footer">
          تولید شده توسط نرم‌افزار جامع مسیر بالینی پرو نسخه ۱.۴.۰ • ثبت و نگهداری آفلاین داده‌ها
        </div>
      </div>
    </body>
    </html>
  `;

  return printAndShareHtml(html, `کارنامه_هفتگی_${weekNumber}.pdf`);
}

/**
 * 2. Wrong Questions & Error Log PDF
 */
export async function generateWrongQuestionsPdf(options: {
  settings: UserSettings;
  testErrors: TestError[];
}): Promise<string | null> {
  const { settings, testErrors } = options;

  const totalErrors = testErrors.length;
  const openCount = testErrors.filter((e) => e.status === 'باز').length;
  const inProgressCount = testErrors.filter((e) => e.status === 'در حال اصلاح').length;
  const resolvedCount = testErrors.filter((e) => e.status === 'رفع‌شده').length;

  const errorRows = testErrors
    .map((error, index) => {
      const statusClass = error.status === 'رفع‌شده' ? 'tag-success' : error.status === 'در حال اصلاح' ? 'tag-warning' : 'tag-danger';
      return `
        <tr>
          <td style="font-weight:900;text-align:center">${faNumber(index + 1)}</td>
          <td><strong>${error.course}</strong><br/><span style="color:#64748B;font-size:8pt">${error.topic}</span></td>
          <td style="text-align:center">${faNumber(error.questionNumber)}</td>
          <td><span class="tag tag-primary">${error.errorType}</span></td>
          <td>${error.rootCause || '—'}</td>
          <td style="color:#1E1B4B;font-weight:600">${error.correction || '—'}</td>
          <td><span class="tag ${statusClass}">${error.status}</span></td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <!DOCTYPE html>
    <html dir="rtl" lang="fa">
    <head>
      <meta charset="utf-8" />
      <title>دفترچه تحلیل تست‌های اشتباه - مسیر بالینی پرو</title>
      <style>${BASE_HTML_STYLE}</style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <div class="header-titles">
            <h1>دفترچه تحلیل تست‌های اشتباه و نکات دام‌دار</h1>
            <p>مسیر بالینی پرو • آرشیو سوالات چالش‌برانگیز جهت مرور ماه‌های پایانی</p>
          </div>
          <div class="badge-app">${faNumber(totalErrors)} تست خطادار</div>
        </div>

        <div class="meta-grid">
          <div class="meta-item">
            <span class="meta-label">نام داوطلب</span>
            <span class="meta-value">${settings.name}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">تاریخ استخراج</span>
            <span class="meta-value">${persianLongDate(new Date().toISOString().slice(0, 10))}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">خطاهای باز و معلق</span>
            <span class="meta-value" style="color:#991B1B">${faNumber(openCount)} مورد</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">رفع‌شده با تسلط کامل</span>
            <span class="meta-value" style="color:#166534">${faNumber(resolvedCount)} مورد</span>
          </div>
        </div>

        <div class="section-title">فهرست سوالات خطادار و راهکار اصلاحی</div>
        <table>
          <thead>
            <tr>
              <th style="width:30px">ردیف</th>
              <th>درس و مبحث</th>
              <th>شماره</th>
              <th>نوع خطا</th>
              <th>علت ریشه‌ای</th>
              <th>نکته کلیدی اصلاحی</th>
              <th>وضعیت</th>
            </tr>
          </thead>
          <tbody>
            ${errorRows || '<tr><td colspan="7" style="text-align:center;padding:20px;color:#64748B">هیچ خطایی ثبت نشده است.</td></tr>'}
          </tbody>
        </table>

        <div class="counselor-box">
          <h3>توصیه آموزشی مشاور برای تست‌های پرتکرار:</h3>
          <p style="font-size:9pt;color:#64748B;margin:0 0 8px 0">خطاهای ناشی از «بی‌دقتی در صورت سوال» نیازمند علامت‌گذاری افعال منفی است؛ خطاهای مفهومی باید با بازگشت به رفرنس در پارت جبرانی رفع شوند.</p>
          <div class="counselor-lines" style="min-height:40px"></div>
        </div>

        <div class="footer">
          مسیر بالینی پرو • کارنامه و گزارش رسمی چاپ • حفظ انحصاری داده‌های داوطلب
        </div>
      </div>
    </body>
    </html>
  `;

  return printAndShareHtml(html, `دفترچه_خطاها_${settings.name}.pdf`);
}

export type OverdueReviewItem = {
  unitTitle: string;
  course: string;
  step: number;
  label: string;
  dueIso: string;
  overdueDays: number;
};

/**
 * 3. Compensatory / Catch-up Plan PDF
 */
export async function generateCatchupPlanPdf(options: {
  settings: UserSettings;
  missedParts: MissedPart[];
  overdueReviewCount?: number;
  overdueReviews?: OverdueReviewItem[];
}): Promise<string | null> {
  const { settings, missedParts, overdueReviews } = options;
  const overdueReviewCount = overdueReviews?.length ?? options.overdueReviewCount ?? 0;

  const totalCatchupMinutes = missedParts.reduce((sum, item) => sum + item.part.duration, 0);

  const missedRows = missedParts
    .map((item, index) => `
      <tr>
        <td style="font-weight:900;text-align:center">${faNumber(index + 1)}</td>
        <td><strong>${item.part.course}</strong></td>
        <td>روز ${faNumber(item.dayNumber)} (${item.dayName})</td>
        <td>${item.part.title}</td>
        <td>${faNumber(item.part.duration)} دقیقه</td>
        <td><span class="tag tag-danger">${faNumber(item.overdueDays)} روز قبل</span></td>
        <td style="text-align:center">🔲</td>
      </tr>
    `)
    .join('');

  const overdueRows = (overdueReviews || [])
    .map((item, index) => `
      <tr>
        <td style="font-weight:900;text-align:center">${faNumber(index + 1)}</td>
        <td><strong>${item.course}</strong></td>
        <td>${item.unitTitle}</td>
        <td>${item.label} (مرحله ${faNumber(item.step)})</td>
        <td>${persianShortDate(item.dueIso)}</td>
        <td><span class="tag tag-warning">${faNumber(item.overdueDays)} روز تاخیر</span></td>
        <td style="text-align:center">🔲</td>
      </tr>
    `)
    .join('');

  const html = `
    <!DOCTYPE html>
    <html dir="rtl" lang="fa">
    <head>
      <meta charset="utf-8" />
      <title>برنامه نجات و جبران عقب‌افتادگی‌ها - مسیر بالینی پرو</title>
      <style>${BASE_HTML_STYLE}</style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <div class="header-titles">
            <h1>برنامه اضطراری جبرانی و نجات (Catch-up Plan)</h1>
            <p>مسیر بالینی پرو • سازماندهی پارت‌های جامانده و مرورهای سررسید</p>
          </div>
          <div class="badge-app" style="background:#DC2626">${faNumber(missedParts.length)} پارت معوق</div>
        </div>

        <div class="meta-grid">
          <div class="meta-item">
            <span class="meta-label">نام داوطلب</span>
            <span class="meta-value">${settings.name}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">تاریخ تهیه گزارش</span>
            <span class="meta-value">${persianLongDate(new Date().toISOString().slice(0, 10))}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">مجموع زمان کسری</span>
            <span class="meta-value" style="color:#DC2626">${faNumber(formatMinutes(totalCatchupMinutes))}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">مرورهای معوقه در انتظار</span>
            <span class="meta-value" style="color:#D97706">${faNumber(overdueReviewCount)} مرور</span>
          </div>
        </div>

        <div class="section-title">لیست اولویت‌بندی‌شده پارت‌های جبرانی</div>
        <table>
          <thead>
            <tr>
              <th style="width:30px">ردیف</th>
              <th>درس</th>
              <th>روز مرجع</th>
              <th>مبحث آموزشی</th>
              <th>زمان برآورد</th>
              <th>تاخیر</th>
              <th>انجام</th>
            </tr>
          </thead>
          <tbody>
            ${missedRows || '<tr><td colspan="7" style="text-align:center;padding:20px;color:#166534">هیچ پارت جاافتاده‌ای وجود ندارد. وضعیت عالی است!</td></tr>'}
          </tbody>
        </table>

        ${
          overdueRows
            ? `
        <div class="section-title">لیست مرورهای معوق فاصله‌دار (Ebbinghaus Recovery)</div>
        <table>
          <thead>
            <tr>
              <th style="width:30px">ردیف</th>
              <th>درس</th>
              <th>مبحث مرجع</th>
              <th>مرحله مرور</th>
              <th>سررسید اولیه</th>
              <th>تاخیر</th>
              <th style="width:40px;text-align:center">انجام</th>
            </tr>
          </thead>
          <tbody>
            ${overdueRows}
          </tbody>
        </table>
        `
            : ''
        }

        <div class="counselor-box">
          <h3>راهبرد پیشنهادی مشاور برای بازه جبرانی (جمعه‌ها و روزهای ایستگاه):</h3>
          <p style="font-size:9pt;color:#334155;margin:0 0 6px 0">• پارت‌های دروس ماژور (بالینی، آسیب، رشد) در اولویت اول هستند.</p>
          <p style="font-size:9pt;color:#334155;margin:0 0 6px 0">• سقف جبران روزانه حداکثر ۳ ساعت به زمان جاری افزوده شود تا از فرسودگی ذهنی جلوگیری گردد.</p>
          <div class="counselor-signature" style="margin-top:20px">
            <span>تایید مشاور: ___________________</span>
            <span>تعهد داوطلب جهت اتمام تا تاریخ: ____________</span>
          </div>
        </div>

        <div class="footer">
          برنامه جبرانی اختصاصی مسیر بالینی پرو • قابل چاپ و اشتراک‌گذاری در پیام‌رسان‌ها
        </div>
      </div>
    </body>
    </html>
  `;

  return printAndShareHtml(html, `برنامه_جبرانی_${settings.name}.pdf`);
}
