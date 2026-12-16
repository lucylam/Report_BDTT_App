import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { PwaRuntime } from "@/components/PwaRuntime";
import { RouteProgress } from "@/components/RouteProgress";
import { XuongWorkspace } from "@/components/xuong/XuongWorkspace";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { THEME_COOKIE_NAME } from "@/lib/theme";
import { uiPrefsBootScript } from "@/lib/uiPrefs";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin", "vietnamese"],
  display: "swap",
  variable: "--font-plus-jakarta"
});

export const metadata: Metadata = {
  applicationName: "Cổng vận hành Xưởng Điều khiển",
  title: "Cổng vận hành Xưởng Điều khiển",
  description: "Công tác, nhiệm vụ và báo cáo nội bộ của Xưởng Điều khiển",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Xưởng Điều khiển"
  },
  icons: {
    icon: [
      { url: "/icons/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/app-icon-512.png", sizes: "512x512", type: "image/png" }
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: ["/icons/app-icon-192.png"]
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f5f4" },
    { media: "(prefers-color-scheme: dark)", color: "#121614" }
  ]
};

interface RootLayoutProps {
  readonly children: React.ReactNode;
}

// Đặt giao diện sáng/tối trước khi vẽ trang, đọc từ trình duyệt (localStorage, rồi cookie).
// "system" = theo máy (prefers-color-scheme).
// Nhờ vậy layout không phải đọc cookie trên máy chủ, các trang được dựng tĩnh và cache ở CDN.
const themeBootScript = `(function(){try{var k=${JSON.stringify(THEME_COOKIE_NAME)};var t=localStorage.getItem(k);if(t==="system"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}else if(t!=="dark"&&t!=="light"){var m=document.cookie.match(new RegExp("(?:^|; )"+k+"=(dark|light)"));t=m?m[1]:"light";}var d=document.documentElement;if(t==="dark")d.classList.add("dark");d.style.colorScheme=t;}catch(e){}})();`;

const RootLayout = ({ children }: RootLayoutProps): React.ReactElement => {
  return (
    <html
      className={plusJakartaSans.variable}
      lang="vi"
      style={{ colorScheme: "light" }}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <script dangerouslySetInnerHTML={{ __html: uiPrefsBootScript }} />
      </head>
      <body>
        <Suspense fallback={null}>
          <RouteProgress />
        </Suspense>
        <PwaRuntime />
        <a
          className="fixed left-4 top-4 z-[2000] -translate-y-[200%] rounded-[var(--radius-field)] bg-[var(--primary-strong)] px-4 py-3 font-semibold text-[var(--primary-contrast)] transition-transform focus:translate-y-0"
          href="#main-content"
        >
          Bỏ qua đến nội dung chính
        </a>
        <XuongWorkspace>{children}</XuongWorkspace>
        <SpeedInsights />
      </body>
    </html>
  );
};

export default RootLayout;
