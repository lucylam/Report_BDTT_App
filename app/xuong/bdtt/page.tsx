"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AppLoadingState } from "@/components/ui";
import { useAppData } from "@/hooks/useAppData";
import { isReadOnlyBdttAccount, isZoneViewerAccount } from "@/lib/permissions";

const XuongBdttAliasPage = (): React.ReactElement => {
  const router = useRouter();
  const { currentAccount, data } = useAppData({ sessionOnly: true });

  useEffect(() => {
    if (!data) return;
    if (!currentAccount) {
      router.replace("/");
      return;
    }
    if (currentAccount.mustChangePassword) {
      router.replace("/change-password");
      return;
    }
    if (isZoneViewerAccount(currentAccount)) {
      router.replace("/admin/tasks");
      return;
    }
    if (currentAccount.role === "admin" || isReadOnlyBdttAccount(currentAccount)) {
      router.replace("/admin");
      return;
    }
    router.replace("/worker");
  }, [currentAccount, data, router]);

  return (
    <AppLoadingState
      description="Đang mở Bảo dưỡng tổng thể (BDTT) trực thuộc Xưởng Điều khiển."
      icon="workorder"
      title="Đang mở BDTT"
    />
  );
};

export default XuongBdttAliasPage;
