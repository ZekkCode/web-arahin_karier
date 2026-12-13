import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import {
  blankProfile,
  defaultTemplates,
  type Application,
  type WorkspaceData,
  type Draft,
} from "../lib/model";

async function main() {
  const base = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
  const screenshotDir = process.env.TEST_SCREENSHOTS;
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
  });
  try {
    const landing = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    });
    await landing.goto(base);
    assert.equal(await landing.title(), "Arahin Karier");
    await landing
      .getByRole("heading", {
        name: "Siapkan CV, surat lamaran, dan langkah kariermu.",
      })
      .waitFor();
    await landing.getByRole("button", { name: "Starter ATS" }).click();
    assert.equal(await landing.locator(".paper-doc.starter").count(), 1);
    if (screenshotDir) {
      await mkdir(screenshotDir, { recursive: true });
      await landing.screenshot({
        path: `${screenshotDir}/landing-desktop.png`,
        fullPage: true,
      });
    }
    await landing
      .getByRole("group", { name: "Bahasa antarmuka" })
      .getByRole("button", { name: "EN", exact: true })
      .click();
    await landing.getByRole("button", { name: "Arahin Karier" }).waitFor();
    assert.equal(await landing.title(), "Arahin Karier");
    await landing.reload();
    await landing
      .getByRole("heading", {
        name: "Prepare your CV, cover letter, and next career step.",
      })
      .waitFor();
    assert.equal(await landing.title(), "Arahin Karier");
    await landing.close();
    console.log("Landing: template preview and persistent ID/EN switch.");

    for (const owner of [true, false]) {
      const page = await browser.newPage({
        viewport: owner
          ? { width: 1440, height: 900 }
          : { width: 390, height: 844 },
      });
      const state: WorkspaceData = {
        email: "test@example.com",
        owner,
        documents: [],
        profile: structuredClone(blankProfile),
        templates: defaultTemplates,
        applications: [],
        orders: [],
        plans: [],
        subscriptions: [],
        exports: [],
        freeLimit: 2,
        freeSeparate: false,
        manualInstructions: "",
        gateway: false,
        ai: false,
      };
      const paths = new Map<string, string>();
      let session = false;
      await page.route("**/api/auth", async (route) => {
        session = true;
        await route.fulfill({ json: { ok: true } });
      });
      await page.route("**/api/workspace", async (route) => {
        if (!session) {
          await route.fulfill({ status: 401, json: { error: "SIGN_IN" } });
          return;
        }
        if (route.request().method() === "GET") {
          await route.fulfill({ json: state });
          return;
        }
        const input = route.request().postDataJSON();
        if (input.op === "save") {
          const previous = state.documents.find((item) => item.id === input.id);
          if (previous) assert.equal(previous.revision, input.revision);
          const draft: Draft = {
            id: input.id ?? crypto.randomUUID(),
            data: input.data,
            revision: previous ? previous.revision + 1 : 0,
            updated_at: new Date().toISOString(),
          };
          state.documents = [
            draft,
            ...state.documents.filter((item) => item.id !== draft.id),
          ];
          await route.fulfill({ json: draft });
          return;
        }
        if (input.op === "application") {
          const application: Application = input.data;
          state.applications.push({
            id: crypto.randomUUID(),
            data: application,
          });
          await route.fulfill({ json: { ok: true } });
          return;
        }
        if (input.op === "export") {
          const prior = paths.get(input.requestId);
          if (prior) {
            await route.fulfill({ json: { id: prior } });
            return;
          }
          if (!owner && state.exports.length === 2) {
            await route.fulfill({
              status: 409,
              json: { error: "EXPORT_LIMIT" },
            });
            return;
          }
          const selected = state.documents.find(
            (item) => item.id === input.id,
          )!;
          const id = crypto.randomUUID();
          paths.set(input.requestId, id);
          state.exports.push({
            id,
            snapshot: selected.data,
            created_at: new Date().toISOString(),
            is_free: !owner,
          });
          await route.fulfill({ json: { id } });
          return;
        }
        throw new Error(`Unexpected UI request: ${input.op}`);
      });
      await page.goto(base);
      await page.getByRole("button", { name: "Buat CV sendiri" }).first().click();
      const authDialog = page.getByRole("dialog");
      await authDialog.getByLabel("Email", { exact: true }).fill("test@example.com");
      await authDialog.getByLabel("Kata sandi").fill("example_password");
      await authDialog
        .getByRole("button", { name: "Masuk", exact: true })
        .click();
      await page
        .getByRole("heading", {
          name: owner ? "Dokumen admin" : "Dokumen saya",
        })
        .waitFor();
      await page.getByRole("button", { name: "Buat CV", exact: true }).click();
      await page.getByLabel("Nama draf").fill("Draf ATS uji");
      await page.getByLabel("Nama lengkap").fill("Nadia Pratama");
      await page.getByLabel("Target posisi").fill("Product Designer");
      await page
        .getByLabel("Template", { exact: true })
        .selectOption("modern:1");
      await page.getByLabel("Bahasa dokumen").selectOption("en");
      const summary = page
        .locator("details")
        .filter({
          has: page.locator("summary").filter({ hasText: "Tentang Saya" }),
        });
      await summary.locator("summary").click();
      await summary.getByRole("button", { name: "Tambah entri" }).click();
      await summary
        .getByLabel("Deskripsi")
        .fill("Product designer with experience improving onboarding flows.");
      await page.getByRole("button", { name: "Simpan", exact: true }).click();
      if (!owner) {
        await page
          .getByRole("button", { name: "Pratinjau", exact: true })
          .click();
        assert.equal(await page.getByLabel("Nama draf").isVisible(), false);
      }
      await page
        .locator(".paper-doc.modern")
        .getByRole("heading", { name: "Nadia Pratama" })
        .waitFor();
      if (screenshotDir)
        await page.screenshot({
          path: `${screenshotDir}/${owner ? "editor-desktop" : "editor-mobile"}.png`,
          fullPage: true,
        });
      await page.getByRole("button", { name: "Ekspor PDF" }).click();
      await page
        .getByRole("link", { name: "Unduh PDF", exact: true })
        .waitFor();
      await page.reload();
      await page.getByRole("button", { name: "Draf ATS uji" }).click();
      assert.equal(
        await page.getByLabel("Template", { exact: true }).inputValue(),
        "modern:1",
      );
      await page.getByRole("button", { name: "Dokumen", exact: true }).click();
      await page.getByRole("button", { name: "Buat surat lamaran" }).click();
      await page
        .getByLabel("Isi surat")
        .fill("Saya ingin melamar posisi desainer produk.");
      await page.getByRole("button", { name: "Ekspor PDF" }).click();
      await page
        .getByRole("link", { name: "Unduh PDF", exact: true })
        .waitFor();
      await page.getByLabel("Isi surat").fill("Versi kedua surat lamaran.");
      await page.getByRole("button", { name: "Ekspor PDF" }).click();
      if (owner)
        await page
          .getByRole("link", { name: "Unduh PDF", exact: true })
          .waitFor();
      else
        await page
          .getByText("Kuota ekspor habis atau template memerlukan paket aktif.")
          .waitFor();
      assert.equal(state.exports.length, owner ? 3 : 2);
      await page
        .getByRole("button", { name: "Pelacak lamaran", exact: true })
        .click();
      await page.getByRole("button", { name: "Catat lamaran" }).click();
      await page.getByLabel("Perusahaan").fill("Studio Contoh");
      await page.getByLabel("Posisi", { exact: true }).fill("Product Designer");
      await page.getByLabel("Status", { exact: true }).selectOption("sent");
      await page.getByRole("button", { name: "Simpan lamaran" }).click();
      await page.getByText("Studio Contoh · Terkirim").waitFor();
      assert.equal(state.applications.length, 1);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
      );
      await page.close();
      console.log(
        owner
          ? "Owner desktop: create, save, reload and three exports (API fixtures)."
          : "Customer mobile: create, preview and two-export limit (API fixtures).",
      );
    }
  } finally {
    await browser.close();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
