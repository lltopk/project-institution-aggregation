import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '政企事业单位招聘信息聚合',
  description: '聚合长三角与珠三角地区国央企、政府性、高校类招聘信息',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
