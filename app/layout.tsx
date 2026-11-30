import type { Metadata } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { App, ConfigProvider } from 'antd';
import viVN from 'antd/locale/vi_VN';
import './globals.css';

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['vietnamese', 'latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-be-vietnam-pro',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Hệ thống Quản lý Đánh giá Xếp loại Nhân viên (PMS)',
  description: 'Performance Management System - Enterprise HR & Appraisal Council',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className={`${beVietnamPro.className} ${beVietnamPro.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-slate-100 text-slate-800 font-sans">
        <AntdRegistry>
          <ConfigProvider
            locale={viVN}
            theme={{
              token: {
                colorPrimary: '#1677ff',
                borderRadius: 8,
                fontFamily: beVietnamPro.style.fontFamily,
              },
            }}
          >
            <App component={false}>{children}</App>
          </ConfigProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
