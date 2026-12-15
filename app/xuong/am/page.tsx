"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AppLoadingState } from "@/components/ui";

const XuongAmAliasPage = (): React.ReactElement => {
  const router = useRouter();

  useEffect(() => {
    router.replace("/am");
  }, [router]);

  return (
    <AppLoadingState
      description="Đang mở Công tác AM trực thuộc Xưởng Điều khiển."
      icon="calendar"
      title="Đang mở Công tác AM"
    />
  );
};

export default XuongAmAliasPage;
