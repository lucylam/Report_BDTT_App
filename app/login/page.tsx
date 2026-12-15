"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { isTestAccountSession } from "@/components/xuong/XuongTestBar";
import { useAppData } from "@/hooks/useAppData";

const LoginPage = (): React.ReactElement => {
  const router = useRouter();
  const { currentAccount, data, login } = useAppData({ sessionOnly: true });

  useEffect(() => {
    if (isTestAccountSession()) router.replace("/xuong");
  }, [router]);

  useEffect(() => {
    if (!data || !currentAccount) return;
    if (currentAccount.mustChangePassword) {
      router.replace("/change-password");
      return;
    }
    router.replace("/");
  }, [currentAccount, data, router]);

  return <LoginScreen onLogin={login} />;
};

export default LoginPage;
