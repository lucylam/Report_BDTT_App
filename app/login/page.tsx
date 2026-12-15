"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CompanyBrand } from "@/components/CompanyBrand";
import { PwaInstallButton } from "@/components/PwaInstallButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Alert, Button, Field, Icon, Input } from "@/components/ui";
import { useAppData } from "@/hooks/useAppData";
import { loadRememberLoginPreference } from "@/lib/storage";

const LoginPage = (): React.ReactElement => {
  const router = useRouter();
  const { currentAccount, data, login } = useAppData({ sessionOnly: true });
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

  useEffect(() => {
    if (!data || !currentAccount) return;
    if (currentAccount.mustChangePassword) {
      router.replace("/change-password");
      return;
    }
    router.replace("/");
  }, [currentAccount, data, router]);

  const submitLogin = async (
    event: React.FormEvent<HTMLFormElement>
  ): Promise<void> => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const account = await login(username, password, rememberLogin);
      if (account.mustChangePassword) {
        router.replace("/change-password");
      } else {
        router.replace("/");
      }
    } catch (loginError) {
      console.error("[LoginPage.submitLogin]", loginError);
      setError(
        loginError instanceof Error ? loginError.message : "Không đăng nhập được."
      );
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-5 md:py-8">
      <section className="app-shell v10-shell grid w-full max-w-5xl gap-4 overflow-hidden rounded-[var(--radius-panel)] p-4 md:grid-cols-[0.92fr_1.08fr] md:p-5">
        <div className="v10-sidebar flex flex-col gap-6 rounded-[20px] border border-[var(--v10-sidebar-border)] p-5 text-white shadow-[var(--shadow-soft-md)] md:justify-between md:p-7">
          <div>
            <p className="text-3xl font-semibold leading-tight tracking-tight md:text-5xl">BDTT 2026</p>
            <p className="mt-4 max-w-sm text-[15px] font-medium leading-6 text-white/80">
              Tổ Thiết bị Đo lường & Điều khiển
            </p>
          </div>
          <div className="max-w-48">
            <LoginMetric icon="calendar" label="Mốc nhắc" value="14:00" />
          </div>
        </div>

        <div className="v10-card min-w-0 p-5 md:p-7">
          <div className="flex items-start justify-between gap-4">
            <CompanyBrand
              className="min-w-0 flex-1"
              showDescription={false}
              variant="full"
            />
            <ThemeToggle className="shrink-0" />
          </div>

          <div className="mt-6">
            <h1 className="text-3xl font-semibold leading-tight md:text-4xl">
              Đăng nhập
            </h1>
          </div>

          <form className="mt-5 flex flex-col gap-4" onSubmit={submitLogin}>
            <Field label="Tên đăng nhập">
              <Input
                autoComplete="username"
                onChange={(event) => setUsername(event.target.value)}
                required
                value={username}
              />
            </Field>
            <Field label="Mật khẩu">
              <Input
                autoComplete="current-password"
                onChange={(event) => setPassword(event.target.value)}
                required
                trailing={
                  <button
                    className="focus-ring min-h-10 rounded-r-xl border-l border-[var(--v10-card-outer-ring)] px-3.5 text-[13px] font-medium text-[var(--v10-emerald-text)]"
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
            <label className="v10-subcard flex min-h-11 cursor-pointer items-center gap-3 px-3.5 py-2.5 text-[13.5px] font-medium text-[var(--foreground)]">
              <input
                checked={rememberLogin}
                className="h-4.5 w-4.5 accent-[var(--v10-emerald)]"
                onChange={(event) => setRememberLogin(event.target.checked)}
                type="checkbox"
              />
              <span>Ghi nhớ đăng nhập trên thiết bị này</span>
            </label>
            {error ? <Alert>{error}</Alert> : null}
            <Button disabled={isSubmitting} full type="submit">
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
          <PwaInstallButton className="mt-4" compact />
        </div>
      </section>
    </main>
  );
};

const LoginMetric = ({
  icon,
  label,
  value
}: {
  readonly icon: "calendar";
  readonly label: string;
  readonly value: string;
}): React.ReactElement => (
  <div className="rounded-xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-md">
    <Icon className="text-[var(--v10-emerald)]" name={icon} />
    <p className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-white/75">{label}</p>
    <p className="mt-1 text-xl font-semibold tabular-nums text-white">{value}</p>
  </div>
);

export default LoginPage;
