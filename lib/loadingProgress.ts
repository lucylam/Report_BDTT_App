// Trạng thái thanh tiến trình đầu trang (dùng chung mọi module).
// Thanh chạy khi: đang chuyển trang (bấm link nội bộ) hoặc có khung chờ tải dữ liệu đang hiện.

type Listener = () => void;

let navigating = false;
let busyCount = 0;
const listeners = new Set<Listener>();

const emit = (): void => {
  for (const listener of listeners) listener();
};

export const subscribeLoadingProgress = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const isLoadingProgressActive = (): boolean => navigating || busyCount > 0;

export const startNavigationProgress = (): void => {
  if (navigating) return;
  navigating = true;
  emit();
};

export const doneNavigationProgress = (): void => {
  if (!navigating) return;
  navigating = false;
  emit();
};

/** Khung chờ tải gọi khi hiện; hàm trả về dùng khi ẩn. */
export const beginLoadingBusy = (): (() => void) => {
  busyCount += 1;
  emit();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    busyCount = Math.max(0, busyCount - 1);
    emit();
  };
};

export interface LinkClickInfo {
  readonly button: number;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
  readonly href: string | null;
  readonly target: string | null;
  readonly download: boolean;
}

/** Chỉ chạy thanh khi click trái thường vào link nội bộ dẫn tới trang/khác query. */
export const shouldTrackLinkClick = (click: LinkClickInfo, currentHref: string): boolean => {
  if (click.button !== 0 || click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return false;
  if (!click.href || click.download) return false;
  if (click.target && click.target !== "_self") return false;

  let current: URL;
  let next: URL;
  try {
    current = new URL(currentHref);
    next = new URL(click.href, current);
  } catch {
    return false;
  }
  if (next.protocol !== "http:" && next.protocol !== "https:") return false;
  if (next.origin !== current.origin) return false;
  // Chỉ đổi #hash: không phải chuyển trang.
  return next.pathname !== current.pathname || next.search !== current.search;
};

/** Bước tăng dần, chậm lại khi gần đích, không bao giờ tới 100% trước khi xong. */
export const trickleProgress = (value: number): number => {
  if (value >= 0.94) return value;
  const step = value < 0.2 ? 0.1 : value < 0.5 ? 0.04 : value < 0.8 ? 0.02 : 0.005;
  return Math.min(0.94, value + step);
};
