import { defineConfig, devices } from "@playwright/test";

import { PREVIEW_DEVICE_ID } from "./features/devices/preview-constants";

const port = 3100;
const baseURL = `http://127.0.0.1:${port}`;
const readinessURL = `${baseURL}/app/devices/${PREVIEW_DEVICE_ID}`;
const browserChannel = process.env.PLAYWRIGHT_CHANNEL;
const channelOverride = browserChannel ? { channel: browserChannel } : {};

export default defineConfig({
  testDir: "./e2e",
  testIgnore: ["phase5-live-device.spec.ts", "phase6-private-beta.spec.ts"],
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], ...channelOverride },
    },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"], ...channelOverride },
    },
  ],
  webServer: {
    command: `npm run dev -- --hostname 127.0.0.1 --port ${port}`,
    env: {
      ...process.env,
      TALENCE_ISOLATED_PREVIEW: "true",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
      NEXT_PUBLIC_SUPABASE_URL: "",
      TALENCE_ENABLE_STATIC_APP_PREVIEW: "true",
    },
    url: readinessURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
