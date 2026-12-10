import { Suspense, type ReactNode } from "react";
import { AppLoadingState } from "@/components/ui";

// Suspense cho useSearchParams trong các trang Cổng Xưởng (trang render phía client).
const XuongLayout = ({ children }: { readonly children: ReactNode }): React.ReactElement => (
  <Suspense fallback={<AppLoadingState title="Đang mở Cổng Xưởng" />}>{children}</Suspense>
);

export default XuongLayout;
