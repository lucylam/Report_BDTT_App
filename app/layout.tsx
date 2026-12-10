import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { FirstRunOnboarding } from "@/components/FirstRunOnboarding";
import { DemoModeBanner } from "@/components/DemoModeBanner";
import { PwaRuntime } from "@/components/PwaRuntime";
import { RouteProgress } from "@/components/RouteProgress";
import { XuongWorkspace } from "@/components/xuong/XuongWorkspace";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { THEME_COOKIE_NAME } from "@/lib/theme";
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
      { url: "/icons/app-icon.svg", type: "image/svg+xml" },
      { url: "/icons/app-icon-192.svg", sizes: "192x192", type: "image/svg+xml" },
      { url: "/icons/app-icon-512.svg", sizes: "512x512", type: "image/svg+xml" }
    ]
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
// Nhờ vậy layout không phải đọc cookie trên máy chủ, các trang được dựng tĩnh và cache ở CDN.
const themeBootScript = `(function(){try{var k=${JSON.stringify(THEME_COOKIE_NAME)};var t=localStorage.getItem(k);if(t!=="dark"&&t!=="light"){var m=document.cookie.match(new RegExp("(?:^|; )"+k+"=(dark|light)"));t=m?m[1]:"light";}var d=document.documentElement;if(t==="dark")d.classList.add("dark");d.style.colorScheme=t;}catch(e){}})();`;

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
      </head>
      <body>
        <Suspense fallback={null}>
          <RouteProgress />
        </Suspense>
        <PwaRuntime />
        <FirstRunOnboarding />
        <DemoModeBanner />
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
