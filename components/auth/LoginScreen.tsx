"use client";

import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PwaInstallButton } from "@/components/PwaInstallButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Alert, Button, Field, Icon, Input } from "@/components/ui";
import { enterTestAccountSession, isTestFeatureEnabled } from "@/components/xuong/XuongTestBar";
import { loadRememberLoginPreference } from "@/lib/storage";
import type { AuthAccount } from "@/types/domain";

interface LoginScreenProps {
  readonly onLogin: (
    username: string,
    password: string,
    rememberLogin: boolean
  ) => Promise<AuthAccount>;
}

export const LoginScreen = ({ onLogin }: LoginScreenProps): React.ReactElement => {
  const router = useRouter();
  const pathname = usePathname();
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [rememberLogin, setRememberLogin] = useState<boolean>(true);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      setRememberLogin(loadRememberLoginPreference());
    }, 0);
    return () => window.clearTimeout(timerId);
  }, []);

  const submitLogin = async (
    event: React.FormEvent<HTMLFormElement>
  ): Promise<void> => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    // Tài khoản test/test chỉ dùng khi bật Chế độ Test (dev hoặc NEXT_PUBLIC_XUONG_TEST_MODE=1).
    // Trên production không bật cờ, "test" đi đường đăng nhập thường và bị từ chối như tài khoản lạ.
    if (isTestFeatureEnabled() && username.trim().toLowerCase() === "test" && password === "test") {
      enterTestAccountSession();
      return;
    }
    try {
      const account = await onLogin(username, password, rememberLogin);
      if (account.mustChangePassword) {
        router.replace("/change-password");
      } else if (pathname !== "/") {
        router.replace("/");
      }
    } catch (loginError) {
      console.warn("[LoginScreen.submitLogin]", loginError);
      setError(
        loginError instanceof Error
          ? loginError.message
          : "Không đăng nhập được. Vui lòng thử lại."
      );
      setIsSubmitting(false);
    }
  };

  return (
    <main className="v10-shell flex min-h-dvh flex-col px-4 py-6 sm:px-6 lg:px-10">
      <div className="mx-auto flex w-full max-w-[980px] items-center justify-end">
        <ThemeToggle className="shrink-0" />
      </div>

      <section className="mx-auto flex w-full max-w-[980px] flex-1 flex-col items-center justify-center gap-8 py-8 lg:flex-row lg:items-center lg:justify-between lg:gap-14">
        <div className="w-full max-w-[460px] text-center lg:text-left">
          <div className="inline-flex items-center gap-3.5 lg:flex">
            <Image
              alt="PETROVIETNAM PVCFC"
              className="h-16 w-16 shrink-0 object-contain drop-shadow-[0_4px_12px_rgba(11,107,75,0.12)] dark:drop-shadow-[0_1px_10px_rgba(236,253,245,0.42)] sm:h-[74px] sm:w-[74px]"
              height={74}
              priority
              src="/brand/pvcfc-logo.png"
              width={74}
            />
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--v10-emerald-text)]">
              Nhà máy Đạm Cà Mau · PVCFC
            </p>
          </div>

          <h1 className="mt-4 text-[36px] font-bold leading-[1.1] tracking-[-0.03em] text-[var(--v10-emerald-strong)] dark:text-emerald-300 sm:text-[46px]">
            Xưởng Điều khiển
          </h1>

          <p className="mt-2.5 text-[16px] font-normal leading-relaxed text-[var(--foreground)]/80 sm:text-[18px]">
            Cổng vận hành nội bộ
          </p>
        </div>

        <div className="w-full max-w-[400px] shrink-0">
          <div className="v10-card rounded-2xl p-6 sm:p-7">
            <form className="flex flex-col gap-3.5" onSubmit={submitLogin}>
              <Field label="Tên đăng nhập">
                <Input
                  autoComplete="username"
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="Nhập tên đăng nhập"
                  required
                  value={username}
                />
              </Field>
              <Field label="Mật khẩu">
                <Input
                  autoComplete="current-password"
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Nhập mật khẩu"
                  required
                  trailing={
                    <button
                      className="focus-ring min-h-10 rounded-r-xl border-l border-[var(--v10-card-outer-ring)] px-3.5 text-[13px] font-medium text-[var(--v10-emerald-text)] transition hover:bg-[var(--v10-card-hover)]"
                      onClick={() => setShowPassword((current) => !current)}
                      type="button"
                    >
                      {showPassword ? "Ẩn" : "Hiện"}
                    </button>
                  }
                  type={showPassword ? "text" : "password"}
                  value={password}
                />
              </Field>
              <label className="flex cursor-pointer items-center gap-2.5 py-0.5 text-[13px] font-medium text-[var(--text-muted)]">
                <input
                  checked={rememberLogin}
                  className="h-4 w-4 rounded accent-[var(--v10-emerald)]"
                  onChange={(event) => setRememberLogin(event.target.checked)}
                  type="checkbox"
                />
                <span>Ghi nhớ đăng nhập trên thiết bị này</span>
              </label>

              {error ? <Alert tone="danger">{error}</Alert> : null}

              <Button
                className="mt-1 min-h-11 text-[15px]"
                disabled={isSubmitting}
                full
                type="submit"
              >
                {isSubmitting ? (
                  <>
                    <Icon className="animate-spin" name="loading" />
                    Đang đăng nhập...
                  </>
                ) : (
                  <>
                    <Icon name="account" />
                    Đăng nhập
                  </>
                )}
              </Button>
            </form>
          </div>

          <div className="mt-4 flex flex-col items-center gap-2 text-center">
            <PwaInstallButton compact />
            <p className="text-[12px] text-[var(--text-soft)]">
              Tổng Công Ty Phân Bón Dầu Khí Cà Mau · Nhà máy Đạm Cà Mau
            </p>
          </div>
        </div>
      </section>
    </main>
  );
};
