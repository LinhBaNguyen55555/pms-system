import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { getSession } from '@/lib/auth';

const DOC_CONFIG = {
  tech: {
    filename: 'TAI_LIEU_KY_THUAT_HE_THONG_PMS.md',
    title: 'Tài Liệu Kỹ Thuật PMS Enterprise',
    subtitle: 'Phiên bản 1.0 • Chuẩn in A4',
    pageTitle: 'Báo Cáo Kỹ Thuật Hệ Thống PMS Enterprise',
    docCode: 'DOC-TECH-01',
  },
  testing: {
    filename: 'TAI_LIEU_HUONG_DAN_KIEM_THU_PMS.md',
    title: 'Hướng Dẫn Kiểm Thử Toàn Diện PMS Enterprise',
    subtitle: 'Phiên bản 2.0 • QA Test Plan & Sign-Off (A4)',
    pageTitle: 'Tài Liệu Hướng Dẫn Kiểm Thử Toàn Diện — PMS Enterprise',
    docCode: 'DOC-QA-02',
  },
} as const;

type DocKey = keyof typeof DOC_CONFIG;

export async function GET(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
    }

    const docParam = request.nextUrl.searchParams.get('doc') || 'tech';
    if (docParam !== 'tech' && docParam !== 'testing') {
      return NextResponse.json({ error: 'Loại tài liệu không hợp lệ' }, { status: 400 });
    }

    const config = DOC_CONFIG[docParam as DocKey];
    const filePath = path.join(process.cwd(), config.filename);

    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'Tệp tài liệu không tồn tại' }, { status: 404 });
    }

    const fileContent = fs.readFileSync(filePath, 'utf-8');
    const format = request.nextUrl.searchParams.get('format');

    // Return HTML Print / PDF View
    if (format === 'html') {
      const mdQuery = docParam === 'tech' ? '' : `?doc=${docParam}`;
      const switchDoc: DocKey = docParam === 'testing' ? 'tech' : 'testing';
      const switchLabel =
        docParam === 'testing' ? '📘 Xem Tài liệu Kỹ thuật' : '🧪 Xem Hướng dẫn Kiểm thử QA';

      const safeJsonMarkdown = JSON.stringify(fileContent)
        .replace(/<\/script/gi, '<\\/script')
        .replace(/<!--/g, '<\\!--');

      const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${config.pageTitle}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap">
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/github-markdown-css/5.5.1/github-markdown-light.min.css">
  <script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 12mm 16mm 12mm;
    }
    * {
      box-sizing: border-box;
    }
    body {
      min-width: 200px;
      max-width: 1020px;
      margin: 0 auto;
      padding: 32px 24px 48px;
      font-family: "Be Vietnam Pro", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;
      background: #f1f5f9;
      color: #0f172a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      position: sticky;
      top: 16px;
      z-index: 100;
      margin-bottom: 20px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      justify-content: space-between;
      align-items: center;
      background: rgba(255, 255, 255, 0.94);
      backdrop-filter: blur(12px);
      padding: 12px 18px;
      border-radius: 12px;
      border: 1px solid #cbd5e1;
      box-shadow: 0 6px 24px rgba(15, 23, 42, 0.08);
    }
    .toolbar-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 14px;
      font-size: 13px;
      font-weight: 600;
      border-radius: 8px;
      cursor: pointer;
      text-decoration: none;
      transition: all 0.2s;
      border: 1px solid transparent;
    }
    .btn-primary {
      background: #2563eb;
      color: #ffffff;
    }
    .btn-primary:hover {
      background: #1d4ed8;
    }
    .btn-secondary {
      background: #f8fafc;
      color: #334155;
      border-color: #cbd5e1;
    }
    .btn-secondary:hover {
      background: #e2e8f0;
    }
    .paper-sheet {
      background: #ffffff;
      padding: 36px 44px;
      border-radius: 14px;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06);
      border: 1px solid #cbd5e1;
    }
    .print-doc-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 12px;
      margin-bottom: 18px;
      border-bottom: 2px solid #1e3a8a;
      font-size: 12px;
      color: #475569;
    }
    .print-doc-brand {
      font-weight: 800;
      color: #1e3a8a;
      letter-spacing: 0.03em;
      font-size: 13px;
    }
    .markdown-body {
      background: transparent;
      font-family: inherit;
      font-size: 13.5px;
      line-height: 1.55;
      color: #1e293b;
    }
    .markdown-body h1 {
      font-size: 19px;
      color: #0f172a;
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 6px;
      margin-top: 0;
      margin-bottom: 10px;
    }
    .markdown-body h2 {
      font-size: 14.5px;
      color: #1e3a8a;
      background: #f8fafc;
      border-left: 4px solid #2563eb;
      border-bottom: 1px solid #e2e8f0;
      padding: 5px 10px;
      margin-top: 16px;
      margin-bottom: 10px;
    }
    .markdown-body h3 {
      font-size: 13px;
      color: #0f172a;
      margin-top: 12px;
      margin-bottom: 6px;
    }
    .markdown-body table {
      width: 100%;
      display: table;
      border-collapse: collapse;
      margin: 8px 0 12px;
      font-size: 11.5px;
      table-layout: auto;
    }
    .markdown-body table th,
    .markdown-body table td {
      border: 1px solid #cbd5e1;
      padding: 5px 7px;
      vertical-align: top;
      word-break: normal;
      overflow-wrap: normal;
    }
    .markdown-body table th {
      background: #f1f5f9;
      color: #0f172a;
      font-weight: 700;
      text-align: center;
    }
    .markdown-body code {
      background: #f1f5f9;
      padding: 1px 4px;
      border-radius: 4px;
      font-size: 11px;
      color: #0f172a;
      border: 1px solid #e2e8f0;
      overflow-wrap: anywhere;
    }
    .markdown-body table code {
      overflow-wrap: normal;
      word-break: normal;
    }
    .markdown-body hr {
      height: 1px;
      background: #e2e8f0;
      border: none;
      margin: 16px 0;
    }
    .tc-card-keep {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 14px;
      margin-bottom: 12px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .tc-card-keep > h3 {
      margin-top: 0 !important;
      padding-bottom: 4px;
      border-bottom: 1px dashed #cbd5e1;
      color: #1d4ed8;
    }
    .print-page-break {
      break-before: page;
      page-break-before: always;
    }
    @media print {
      body {
        max-width: none;
        width: 100%;
        padding: 0;
        margin: 0;
        background: #ffffff;
      }
      .toolbar {
        display: none !important;
      }
      .paper-sheet {
        box-shadow: none;
        border: none;
        border-radius: 0;
        padding: 0;
      }
      .markdown-body {
        font-size: 11.5px;
        line-height: 1.45;
      }
      .markdown-body table {
        font-size: 10.5px;
      }
      .markdown-body h1,
      .markdown-body h2,
      .markdown-body h3,
      .markdown-body h4 {
        break-after: avoid;
        page-break-after: avoid;
      }
      thead {
        display: table-header-group;
      }
      tr, blockquote, .tc-card-keep {
        break-inside: avoid;
        page-break-inside: avoid;
      }
      a {
        color: inherit;
        text-decoration: none;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <strong style="color: #0f172a; font-size: 14px;">${config.title}</strong>
      <span style="color: #64748b; font-size: 12px; margin-left: 8px;">${config.subtitle}</span>
    </div>
    <div class="toolbar-actions">
      <a href="/api/docs/download?doc=${switchDoc}&format=html" class="btn btn-secondary">
        ${switchLabel}
      </a>
      <a href="/api/docs/download${mdQuery}" class="btn btn-secondary">
        ⬇️ Tải Markdown (.md)
      </a>
      <button type="button" onclick="window.print()" class="btn btn-primary">
        🖨️ In / Lưu thành PDF (A4)
      </button>
    </div>
  </div>

  <div class="paper-sheet">
    <div class="print-doc-header">
      <span class="print-doc-brand">PMS ENTERPRISE • ${config.docCode}</span>
      <span>${config.subtitle}</span>
    </div>

    <article class="markdown-body" id="content">
      <div style="text-align: center; color: #64748b; padding: 40px;">Đang biên dịch nội dung tài liệu...</div>
    </article>
  </div>

  <script>
    (function () {
      const rawMarkdown = ${safeJsonMarkdown};
      const container = document.getElementById('content');
      if (!container) return;

      if (typeof window.marked !== 'undefined' && typeof window.marked.parse === 'function') {
        container.innerHTML = window.marked.parse(rawMarkdown, { gfm: true, breaks: false });

        // Group each Test Case (h3 starting with TC-) into an unbreakable print card
        const children = Array.from(container.children);
        let idx = 0;
        while (idx < children.length) {
          const el = children[idx];
          if (el.tagName === 'H3' && /^TC-\\d+/i.test((el.textContent || '').trim())) {
            const wrapper = document.createElement('section');
            wrapper.className = 'tc-card-keep';
            container.insertBefore(wrapper, el);
            wrapper.appendChild(el);
            idx++;
            while (idx < children.length) {
              const nextEl = children[idx];
              if (nextEl.tagName === 'H2' || nextEl.tagName === 'H3' || nextEl.tagName === 'HR') {
                if (nextEl.tagName === 'HR') {
                  nextEl.remove();
                  idx++;
                }
                break;
              }
              wrapper.appendChild(nextEl);
              idx++;
            }
          } else {
            // Start Section 6 Sign-Off Checklist on a fresh A4 page when printing testing manual
            if (
              ${JSON.stringify(docParam)} === 'testing' &&
              el.tagName === 'H2' &&
              (el.textContent || '').includes('BẢNG TỔNG HỢP')
            ) {
              el.classList.add('print-page-break');
            }
            idx++;
          }
        }
      } else {
        const pre = document.createElement('pre');
        pre.style.whiteSpace = 'pre-wrap';
        pre.style.fontFamily = 'inherit';
        pre.textContent = rawMarkdown;
        container.innerHTML = '';
        container.appendChild(pre);
      }
    })();
  </script>
</body>
</html>`;

      return new NextResponse(html, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
        },
      });
    }

    // Default: Return Markdown File Download
    return new NextResponse(fileContent, {
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="${config.filename}"`,
      },
    });
  } catch (error) {
    console.error('Lỗi khi tải tài liệu:', error);
    return NextResponse.json({ error: 'Lỗi tải tệp tài liệu' }, { status: 500 });
  }
}
