/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Địa chỉ API khi API chạy ở máy khác. Để trống thì gọi /api trên cùng địa chỉ với trang. */
  readonly VITE_API_URL?: string; /** Thời gian một phiên dùng web khách, tính bằng phút (mặc định 1). Đặt 0 để tắt. */
  readonly VITE_SESSION_MINUTES?: string;
}
