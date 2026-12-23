import { cp, rm } from "node:fs/promises";
import path from "path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const imageLibraryPlugin = {
  name: "copy-static-assets",
  apply: "build" as const,
  async closeBundle() {
    // Keep the original demo video in the repository, but do not publish the
    // 177 MiB source file as a Worker static asset (Workers limit: 25 MiB/file).
    // It is not referenced by the public site; large media belongs on a video
    // host or R2 rather than inside the Worker static asset bundle.
    await rm(path.resolve(rootDir, "dist", "Demo Video.mp4"), { force: true });
    await cp(
      path.resolve(rootDir, "Images"),
      path.resolve(rootDir, "dist", "Images"),
      { recursive: true },
    );
    await cp(
      path.resolve(rootDir, "script"),
      path.resolve(rootDir, "dist", "script"),
      { recursive: true },
    );
  },
};

export default defineConfig(() => {
  return {
    plugins: [imageLibraryPlugin],
    appType: "mpa" as const,
    resolve: {
      alias: {
        "@": rootDir,
      },
    },
    build: {
      rollupOptions: {
        input: {
          home: path.resolve(rootDir, "index.html"),
          "404": path.resolve(rootDir, "404.html"),
          mandiPrices: path.resolve(rootDir, "mandi-prices.html"),
          about: path.resolve(rootDir, "about.html"),
          teamDivyansh: path.resolve(rootDir, "team-divyansh.html"),
          teamAbhayGautam: path.resolve(rootDir, "team-abhay-gautam.html"),
          contact: path.resolve(rootDir, "contact.html"),
          weather: path.resolve(rootDir, "weather.html"),
          terms: path.resolve(rootDir, "terms.html"),
          privacy: path.resolve(rootDir, "privacy.html"),
          disclaimer: path.resolve(rootDir, "disclaimer.html"),
          editorialPolicy: path.resolve(rootDir, "editorial-policy.html"),
          dataSources: path.resolve(rootDir, "data-sources.html"),
          guides: path.resolve(rootDir, "guides.html"),
          uiFieldGuide: path.resolve(rootDir, "ui-field-guide.html"),
          guideReadingMandiPriceReports: path.resolve(rootDir, "guide-reading-mandi-price-reports.html"),
          guideQuintalKgTonnePriceConversion: path.resolve(rootDir, "guide-quintal-kg-tonne-price-conversion.html"),
          guideWhyMandiPricesDiffer: path.resolve(rootDir, "guide-why-mandi-prices-differ.html"),
          guideMspAndMandiPrices: path.resolve(rootDir, "guide-msp-and-mandi-prices.html"),
          guideReadingWeatherBeforeFarmWork: path.resolve(rootDir, "guide-reading-weather-before-farm-work.html"),
          guideKeepYourOwnPriceRecord: path.resolve(rootDir, "guide-keep-your-own-price-record.html"),
          guideHowRateGptGetsItsData: path.resolve(rootDir, "guide-how-rate-gpt-gets-its-data.html"),
          guideHowIndianMandiPricesAreCollected: path.resolve(rootDir, "guide-how-indian-mandi-prices-are-collected.html"),
          guideUnderstandingMandiPriceFluctuations: path.resolve(rootDir, "guide-understanding-mandi-price-fluctuations.html"),
          guideReadingHistoricalPriceTrends: path.resolve(rootDir, "guide-reading-historical-price-trends.html"),
          guideUnderstandingAgmarknetData: path.resolve(rootDir, "guide-understanding-agmarknet-data.html"),
          guideUnderstandingMarketArrivalsAndDataLimits: path.resolve(rootDir, "guide-understanding-market-arrivals-and-data-limits.html"),
        },
      },
    },
    server: {
      host: "0.0.0.0",
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== "true",
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === "true" ? null : {},
    },
  };
});
