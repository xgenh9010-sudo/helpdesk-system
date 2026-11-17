import type { Metadata } from 'next';
import { Prompt } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';

const prompt = Prompt({
  subsets: ['latin', 'thai'],
  weight: ['300', '400', '500', '600', '700'],
});

export const metadata: Metadata = {
  title: 'ระบบแจ้งซ่อมอุปกรณ์ | Equipment Repair Management',
  description: 'ระบบบริหารจัดการการแจ้งซ่อมอุปกรณ์และสถานที่ภายในคณะ',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body className={`${prompt.className} bg-[#F5F7FB] text-slate-800 antialiased`}>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
