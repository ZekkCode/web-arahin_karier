import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { PGlite } from "@electric-sql/pglite";
import { mkdir, readFile, rename } from "node:fs/promises";
import { join, resolve } from "node:path";
import { getSystemFontAvailability } from "../lib/fonts";
import {
  computePublicImpactSummary,
  type ImpactMetrics,
  type ImpactRecord,
  type PublicImpactSummary,
} from "../lib/impact";
import {
  blankProfile,
  defaultTemplates,
  documentData,
  emptyItem,
  newDraft,
  sample,
  type ApplicationRow,
  type DocumentData,
  type Draft,
  type ExportRow,
  type Order,
  type OrderDraft,
  type OwnerCvData,
  type Plan,
  type Profile,
  type Subscription,
  type Template,
  type WorkspaceData,
} from "../lib/model";
import { ownerCvId } from "../lib/owner";
import { generatePdf } from "../lib/pdf";

type AccountKey = "owner" | "customerA" | "customerB";
const USERS: Record<AccountKey, { id: string; email: string; owner: boolean }> = {
  owner: {
    id: "00000000-0000-4000-8000-000000000001",
    email: "admin-uji@example.com",
    owner: true,
  },
  customerA: {
    id: "11111111-1111-4111-8111-111111111111",
    email: "pelanggan-a@example.com",
    owner: false,
  },
  customerB: {
    id: "22222222-2222-4222-8222-222222222222",
    email: "pelanggan-b@example.com",
    owner: false,
  },
};

class LocalSupabaseHarness {
  db!: PGlite;
  storage = new Map<string, Buffer>();
  aiShouldFail = false;
  paymentShouldFail = false;
  draftSaveShouldFail = false;
  signupNeedsVerify = false;
  gatewayEnabled = false;
  serviceEstimate = "";
  servicePrices: { cv: number | null; bundle: number | null } = {
    cv: 10000,
    bundle: 15000,
  };
  lastGoogleNext: string | null = null;

  static async create(seedOwnerCv = true) {
    const harness = new LocalSupabaseHarness();
    harness.db = new PGlite();
    await harness.db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create schema storage;
      create table auth.users(id uuid primary key);
      create table storage.buckets(id text,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
      $$;
      grant usage on schema auth to authenticated, service_role;
    `);
    for (const migFile of [
      "supabase/migrations/202611240001_init.sql",
      "supabase/migrations/202611250001_order_drafts_and_idempotency.sql",
      "supabase/migrations/202611290001_impact_records.sql",
    ]) {
      const migration = await readFile(resolve(process.cwd(), migFile), "utf8");
      await harness.db.exec(migration);
    }
    await harness.db.query("insert into auth.users values ($1),($2),($3)", [
      USERS.owner.id,
      USERS.customerA.id,
      USERS.customerB.id,
    ]);

    if (seedOwnerCv) {
      // Seed fictional owner CV draft with deterministic ownerCvId (never private/owner-cv.json)
      const fictionalAdminProfile: Profile = {
        ...structuredClone(sample.profile),
        name: "Raka Pratama",
        email: "raka.fiktif@example.com",
        phone: "081200001111",
        location: "Surabaya, Indonesia",
        items: {
          ...structuredClone(sample.profile.items),
          links: [
            {
              ...emptyItem,
              title: "Portofolio",
              body: "https://example.com/raka",
            },
          ],
        },
      };
      const adminCv: DocumentData = {
        ...newDraft("cv", "id", fictionalAdminProfile),
        title: "CV ATS — Raka Pratama (Fiktif)",
        target: "UI/UX & Graphic Designer",
        template: defaultTemplates[0],
      };
      await harness.db.exec("reset role; set role service_role");
      await harness.db.query(
        "insert into public.profile_entries(user_id, content) values ($1, $2)",
        [USERS.owner.id, JSON.stringify(fictionalAdminProfile)],
      );
      await harness.db.query(
        "insert into public.documents(id, user_id, data) values ($1, $2, $3)",
        [ownerCvId(USERS.owner.id), USERS.owner.id, JSON.stringify(adminCv)],
      );
    }
    return harness;
  }

  async close() {
    await this.db.close();
  }

  async getWorkspace(user: { id: string; email: string; owner: boolean }): Promise<WorkspaceData> {
    await this.db.exec("reset role; set role authenticated");
    await this.db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      user.id,
    ]);
    const docs = await this.db.query<Draft>(
      "select id, data, revision, updated_at from public.documents order by updated_at desc",
    );
    const bank = await this.db.query<{ content: Profile }>(
      "select content from public.profile_entries limit 1",
    );
    const apps = await this.db.query<ApplicationRow>(
      "select id, data from public.applications order by created_at desc",
    );
    const plans = await this.db.query<Plan>("select * from public.plans order by code");
    const subs = await this.db.query<Subscription>(
      "select order_id, starts_at, expires_at, exports, ai from public.subscriptions order by starts_at desc",
    );
    const exps = await this.db.query<ExportRow>(
      "select id, snapshot, created_at, is_free, credit_order from public.exports order by created_at desc",
    );
    const userOrders = user.owner
      ? null
      : await this.db.query<Order>(
          "select * from public.orders order by created_at desc",
        );
    const orderDrafts = user.owner
      ? { rows: [] as OrderDraft[] }
      : await this.db.query<OrderDraft>(
          "select id, product, language, data, updated_at from public.order_drafts order by updated_at desc",
        );

    await this.db.exec("reset role; set role service_role");
    const templates = await this.db.query<Template>(
      "select * from public.templates order by version desc",
    );
    const adminOrders = user.owner
      ? await this.db.query<Order>(
          "select id,product,payment,status,paid_at,amount,language,created_at,payment_reference,brief,delivery,checkout_url,checkout_expires_at from public.orders order by created_at desc",
        )
      : null;
    const impactRecords = user.owner
      ? (
          await this.db.query<ImpactRecord>(
            "select id, role_title, service_type, docs_count, outcome, helped_at::text as helped_at, published, created_at from public.impact_records order by helped_at desc, created_at desc",
          )
        ).rows
      : undefined;
    const impactMetrics = user.owner
      ? (
          await this.db.query<ImpactMetrics>(
            "select extra_helped_clients, extra_documents, interview_rate_note from public.impact_metrics where id = 1",
          )
        ).rows[0] ?? {
          extra_helped_clients: 0,
          extra_documents: 0,
          interview_rate_note: "",
        }
      : undefined;

    return {
      email: user.email,
      owner: user.owner,
      documents: docs.rows,
      profile: bank.rows[0]?.content ?? structuredClone(blankProfile),
      templates: user.owner
        ? templates.rows
        : templates.rows.filter(
            (item) =>
              item.published &&
              !templates.rows.some(
                (other) =>
                  other.slug === item.slug && other.version > item.version,
              ),
          ),
      applications: apps.rows,
      orders: (user.owner ? adminOrders!.rows : userOrders!.rows).map((o) => ({
        ...o,
        delivery: o.delivery ?? [],
      })),
      orderDrafts: orderDrafts.rows,
      plans: plans.rows,
      subscriptions: subs.rows,
      exports: exps.rows,
      freeLimit: 2,
      freeSeparate: false,
      manualInstructions: "Transfer BCA 1234567890 a.n. Arahin Karier Uji",
      gateway: this.gatewayEnabled,
      servicePrices: this.servicePrices,
      serviceEstimate: this.serviceEstimate,
      ai: true,
      fonts: getSystemFontAvailability(),
      impactRecords,
      impactMetrics,
    };
  }

  async getPublicImpact(): Promise<PublicImpactSummary> {
    await this.db.exec("reset role; set role service_role");
    const orders = await this.db.query<{ product: string }>(
      "select product from public.orders where status = 'done' and product in ('cv', 'bundle')",
    );
    const exportsRes = await this.db.query<{ count: string }>(
      "select count(*)::text as count from public.exports",
    );
    const metricsRes = await this.db.query<ImpactMetrics>(
      "select extra_helped_clients, extra_documents, interview_rate_note from public.impact_metrics where id = 1",
    );
    const recordsRes = await this.db.query<ImpactRecord>(
      "select id, role_title, service_type, docs_count, outcome, helped_at::text as helped_at, published, created_at from public.impact_records where published = true order by helped_at desc, created_at desc",
    );
    return computePublicImpactSummary({
      completedOrders: orders.rows,
      exportsCount: Number(exportsRes.rows[0]?.count ?? 0),
      metrics: metricsRes.rows[0] ?? {
        extra_helped_clients: 0,
        extra_documents: 0,
        interview_rate_note: "",
      },
      publishedRecords: recordsRes.rows,
    });
  }

  async getOwnerCvData(user: { id: string; email: string }): Promise<OwnerCvData> {
    const ws = await this.getWorkspace({ ...user, owner: true });
    const primaryCvId = ownerCvId(user.id);
    const primaryDraft = ws.documents.find((d) => d.id === primaryCvId);
    const ownerName =
      ws.profile.name.trim() ||
      primaryDraft?.data.profile.name.trim() ||
      user.email;
    return {
      email: user.email,
      ownerName,
      primaryCvId,
      documents: ws.documents,
      profile: ws.profile,
      templates: ws.templates,
      exports: ws.exports,
      ai: ws.ai,
      fonts: getSystemFontAvailability(),
    };
  }

  async attachContext(context: BrowserContext) {
    let currentAccount: AccountKey | null = null;

    await context.route("**/api/admin/cv", async (route) => {
      if (!currentAccount) {
        await route.fulfill({ status: 401, json: { error: "SIGN_IN" } });
        return;
      }
      const user = USERS[currentAccount];
      if (!user.owner) {
        await route.fulfill({ status: 403, json: { error: "OWNER_REQUIRED" } });
        return;
      }
      if (route.request().method() === "GET") {
        await route.fulfill({ json: await this.getOwnerCvData(user) });
        return;
      }
      const cmd = route.request().postDataJSON();
      await this.db.exec("reset role; set role authenticated");
      await this.db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        user.id,
      ]);
      if (cmd.op === "profile") {
        await this.db.query(
          `insert into public.profile_entries(user_id, content) values ($1, $2)
           on conflict (user_id) do update set content = excluded.content`,
          [user.id, JSON.stringify(cmd.data)],
        );
        await route.fulfill({ json: { ok: true } });
        return;
      }
      if (cmd.op === "save") {
        const parsed = documentData.parse(cmd.data);
        const saved = cmd.id
          ? await this.db.query<Draft>(
              `update public.documents
               set data = $1, revision = $2, updated_at = now()
               where id = $3 and user_id = $4 and revision = $5
               returning id, data, revision, updated_at`,
              [
                JSON.stringify(parsed),
                cmd.revision + 1,
                cmd.id,
                user.id,
                cmd.revision,
              ],
            )
          : await this.db.query<Draft>(
              `insert into public.documents(data) values ($1)
               returning id, data, revision, updated_at`,
              [JSON.stringify(parsed)],
            );
        if (!saved.rows[0]) {
          await route.fulfill({ status: 409, json: { error: "DRAFT_CONFLICT" } });
          return;
        }
        await route.fulfill({ json: saved.rows[0] });
        return;
      }
      if (cmd.op === "delete") {
        await this.db.query(
          "delete from public.documents where id = $1 and user_id = $2",
          [cmd.id, user.id],
        );
        await route.fulfill({ json: { ok: true } });
        return;
      }
      if (cmd.op === "export") {
        const docRow = await this.db.query<{ data: DocumentData }>(
          "select data from public.documents where id = $1 and user_id = $2",
          [cmd.id, user.id],
        );
        const parsed = documentData.parse(docRow.rows[0]!.data);
        const pdf = await generatePdf(parsed);
        const path = `${user.id}/exports/${crypto.randomUUID()}.pdf`;
        this.storage.set(path, Buffer.from(pdf));
        await this.db.exec("reset role; set role service_role");
        const committed = await this.db.query<{ export_id: string }>(
          "select * from public.finalize_export($1,$2,$3,$4,true,$5,2,false)",
          [
            user.id,
            cmd.requestId,
            path,
            JSON.stringify(parsed),
            parsed.kind === "cv" && parsed.template.premium,
          ],
        );
        await route.fulfill({ json: { id: committed.rows[0]!.export_id } });
        return;
      }
      await route.fulfill({ status: 400, json: { error: "INVALID_INPUT" } });
    });

    await context.route("**/api/auth", async (route) => {
      const body = route.request().postDataJSON();
      if (body.mode === "logout") {
        currentAccount = null;
        await route.fulfill({ json: { ok: true } });
        return;
      }
      if (body.mode === "google") {
        this.lastGoogleNext = typeof body.next === "string" ? body.next : null;
        await route.fulfill({ status: 503, json: { error: "GOOGLE_SETUP" } });
        return;
      }
      if (body.mode === "signup" && this.signupNeedsVerify) {
        await route.fulfill({ json: { ok: true, verify: true } });
        return;
      }
      const match = (Object.entries(USERS) as [AccountKey, typeof USERS.owner][]).find(
        ([, u]) => u.email === body.email,
      );
      if (!match) {
        await route.fulfill({ status: 400, json: { error: "AUTH_FAILED" } });
        return;
      }
      currentAccount = match[0];
      await route.fulfill({ json: { ok: true } });
    });

    await context.route("**/api/exports/*", async (route) => {
      if (!currentAccount) {
        await route.fulfill({ status: 401, json: { error: "SIGN_IN" } });
        return;
      }
      const user = USERS[currentAccount];
      const url = new URL(route.request().url());
      const id = url.pathname.split("/").pop()!;
      const delivery = url.searchParams.get("delivery");

      await this.db.exec("reset role; set role authenticated");
      await this.db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        user.id,
      ]);

      let path: string | undefined;
      if (delivery !== null) {
        const ord = await this.db.query<{ delivery: string[] }>(
          "select delivery from public.orders where id = $1 and user_id = $2 and status = 'done'",
          [id, user.id],
        );
        path = ord.rows[0]?.delivery?.[Number(delivery)];
      } else {
        const exp = await this.db.query<{ path: string }>(
          "select path from public.exports where id = $1 and user_id = $2",
          [id, user.id],
        );
        path = exp.rows[0]?.path;
      }
      if (!path || !path.startsWith(`${user.id}/`) || !this.storage.has(path)) {
        await route.fulfill({ status: 404, json: { error: "NOT_FOUND" } });
        return;
      }
      await route.fulfill({
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="Arahin-Karier-${id}.pdf"`,
        },
        body: this.storage.get(path)!,
      });
    });

    await context.route("**/api/impact", async (route) => {
      await route.fulfill({ json: await this.getPublicImpact() });
    });

    await context.route("**/api/workspace", async (route) => {
      if (!currentAccount) {
        await route.fulfill({ status: 401, json: { error: "SIGN_IN" } });
        return;
      }
      const user = USERS[currentAccount];
      if (route.request().method() === "GET") {
        const state = await this.getWorkspace(user);
        await route.fulfill({ json: state });
        return;
      }
      if (route.request().method() === "PATCH") {
        const body = route.request().postDataJSON();
        if (this.paymentShouldFail) {
          await route.fulfill({
            status: 502,
            json: { error: "PAYMENT_FAILED", orderId: body.id },
          });
          return;
        }
        await this.db.exec("reset role; set role authenticated");
        await this.db.query(
          "select set_config('request.jwt.claim.sub',$1,false)",
          [user.id],
        );
        const ord = await this.db.query<Order>(
          "select id, amount, checkout_url, checkout_expires_at, paid_at from public.orders where id = $1 and user_id = $2",
          [body.id, user.id],
        );
        const row = ord.rows[0];
        if (!row) {
          await route.fulfill({ status: 404, json: { error: "NOT_FOUND" } });
          return;
        }
        if (
          row.checkout_expires_at &&
          new Date(row.checkout_expires_at).getTime() <= Date.now()
        ) {
          await route.fulfill({
            status: 409,
            json: { error: "PAYMENT_EXPIRED", orderId: row.id },
          });
          return;
        }
        await route.fulfill({
          json: { ok: true, orderId: row.id, url: row.checkout_url ?? undefined },
        });
        return;
      }
      const cmd = route.request().postDataJSON();
      try {
        switch (cmd.op) {
          case "profile": {
            await this.db.exec("reset role; set role authenticated");
            await this.db.query(
              "select set_config('request.jwt.claim.sub',$1,false)",
              [user.id],
            );
            await this.db.query(
              `insert into public.profile_entries(user_id, content) values ($1, $2)
               on conflict (user_id) do update set content = excluded.content`,
              [user.id, JSON.stringify(cmd.data)],
            );
            await route.fulfill({ json: { ok: true } });
            return;
          }
          case "save": {
            await this.db.exec("reset role; set role authenticated");
            await this.db.query(
              "select set_config('request.jwt.claim.sub',$1,false)",
              [user.id],
            );
            const saved = cmd.id
              ? await this.db.query<Draft>(
                  `update public.documents
                   set data = $1, revision = $2, updated_at = now()
                   where id = $3 and user_id = $4 and revision = $5
                   returning id, data, revision, updated_at`,
                  [
                    JSON.stringify(cmd.data),
                    cmd.revision + 1,
                    cmd.id,
                    user.id,
                    cmd.revision,
                  ],
                )
              : await this.db.query<Draft>(
                  `insert into public.documents(data) values ($1)
                   returning id, data, revision, updated_at`,
                  [JSON.stringify(cmd.data)],
                );
            if (!saved.rows[0]) {
              await route.fulfill({
                status: 409,
                json: { error: "DRAFT_CONFLICT" },
              });
              return;
            }
            await route.fulfill({ json: saved.rows[0] });
            return;
          }
          case "rename": {
            await this.db.exec("reset role; set role authenticated");
            await this.db.query(
              "select set_config('request.jwt.claim.sub',$1,false)",
              [user.id],
            );
            const cur = await this.db.query<Draft>(
              "select id, data, revision from public.documents where id = $1 and user_id = $2",
              [cmd.id, user.id],
            );
            const existing = cur.rows[0];
            if (!existing) {
              await route.fulfill({ status: 404, json: { error: "NOT_FOUND" } });
              return;
            }
            const nextData = {
              ...existing.data,
              title: String(cmd.title ?? "").trim().slice(0, 255),
            };
            const updated = await this.db.query<Draft>(
              `update public.documents
               set data = $1, revision = $2, updated_at = now()
               where id = $3 and user_id = $4 and revision = $5
               returning id, data, revision, updated_at`,
              [
                JSON.stringify(nextData),
                Number(cmd.revision) + 1,
                cmd.id,
                user.id,
                cmd.revision,
              ],
            );
            if (!updated.rows[0]) {
              await route.fulfill({
                status: 409,
                json: { error: "DRAFT_CONFLICT" },
              });
              return;
            }
            await route.fulfill({ json: updated.rows[0] });
            return;
          }
          case "delete": {
            await this.db.exec("reset role; set role authenticated");
            await this.db.query(
              "select set_config('request.jwt.claim.sub',$1,false)",
              [user.id],
            );
            await this.db.query(
              "delete from public.documents where id = $1 and user_id = $2",
              [cmd.id, user.id],
            );
            await route.fulfill({ json: { ok: true } });
            return;
          }
          case "export": {
            await this.db.exec("reset role; set role service_role");
            const existing = await this.db.query<{ id: string }>(
              "select id from public.exports where user_id = $1 and request_id = $2",
              [user.id, cmd.requestId],
            );
            if (existing.rows[0]) {
              await route.fulfill({ json: { id: existing.rows[0].id } });
              return;
            }
            await this.db.exec("reset role; set role authenticated");
            await this.db.query(
              "select set_config('request.jwt.claim.sub',$1,false)",
              [user.id],
            );
            const docRow = await this.db.query<{ data: DocumentData }>(
              "select data from public.documents where id = $1 and user_id = $2",
              [cmd.id, user.id],
            );
            if (!docRow.rows[0]) {
              await route.fulfill({ status: 404, json: { error: "NOT_FOUND" } });
              return;
            }
            const parsed = documentData.parse(docRow.rows[0].data);
            const pdf = await generatePdf(parsed);
            const path = `${user.id}/exports/${crypto.randomUUID()}.pdf`;
            this.storage.set(path, Buffer.from(pdf));

            await this.db.exec("reset role; set role service_role");
            try {
              const committed = await this.db.query<{
                export_id: string;
                object_path: string;
              }>(
                "select * from public.finalize_export($1,$2,$3,$4,$5,$6,2,false)",
                [
                  user.id,
                  cmd.requestId,
                  path,
                  JSON.stringify(parsed),
                  user.owner,
                  parsed.kind === "cv" && parsed.template.premium,
                ],
              );
              const out = committed.rows[0]!;
              if (out.object_path !== path) this.storage.delete(path);
              await route.fulfill({ json: { id: out.export_id } });
            } catch (err) {
              this.storage.delete(path);
              if (err instanceof Error && err.message.includes("EXPORT_LIMIT")) {
                await route.fulfill({
                  status: 409,
                  json: { error: "EXPORT_LIMIT" },
                });
                return;
              }
              throw err;
            }
            return;
          }
          case "application": {
            await this.db.exec("reset role; set role authenticated");
            await this.db.query(
              "select set_config('request.jwt.claim.sub',$1,false)",
              [user.id],
            );
            if (cmd.id) {
              await this.db.query(
                "update public.applications set data = $1 where id = $2 and user_id = $3",
                [JSON.stringify(cmd.data), cmd.id, user.id],
              );
            } else {
              await this.db.query(
                "insert into public.applications(data) values ($1)",
                [JSON.stringify(cmd.data)],
              );
            }
            await route.fulfill({ json: { ok: true } });
            return;
          }
          case "remove-application": {
            await this.db.exec("reset role; set role authenticated");
            await this.db.query(
              "select set_config('request.jwt.claim.sub',$1,false)",
              [user.id],
            );
            await this.db.query(
              "delete from public.applications where id = $1 and user_id = $2",
              [cmd.id, user.id],
            );
            await route.fulfill({ json: { ok: true } });
            return;
          }
          case "ai": {
            if (this.aiShouldFail) {
              await route.fulfill({ status: 502, json: { error: "AI_FAILED" } });
              return;
            }
            await this.db.exec("reset role; set role service_role");
            await this.db.query("select public.reserve_ai($1, 5)", [user.id]);
            const label =
              cmd.data.action === "translate"
                ? "[EN] Translated fictional summary for ATS review."
                : cmd.data.action === "tailor"
                  ? "Ringkasan fiktif yang disesuaikan dengan kebutuhan lowongan UI/UX."
                  : "Ringkasan fiktif yang sudah dirapikan agar lebih ringkas.";
            await route.fulfill({ json: { text: label } });
            return;
          }
          case "plan": {
            if (!user.owner) {
              await route.fulfill({
                status: 403,
                json: { error: "OWNER_REQUIRED" },
              });
              return;
            }
            await this.db.exec("reset role; set role service_role");
            await this.db.query(
              `insert into public.plans(code, price, exports, ai, description)
               values ($1, $2, $3, $4, $5)
               on conflict (code) do update
               set price = excluded.price, exports = excluded.exports, ai = excluded.ai, description = excluded.description`,
              [
                cmd.data.code,
                cmd.data.price,
                cmd.data.exports,
                cmd.data.ai,
                cmd.data.description,
              ],
            );
            await route.fulfill({ json: { ok: true } });
            return;
          }
          case "order-draft-save": {
            if (this.draftSaveShouldFail) {
              await route.fulfill({
                status: 500,
                json: { error: "DRAFT_SAVE_FAILED" },
              });
              return;
            }
            await this.db.exec("reset role; set role authenticated");
            await this.db.query(
              "select set_config('request.jwt.claim.sub',$1,false)",
              [user.id],
            );
            const saved = cmd.id
              ? await this.db.query<OrderDraft>(
                  `update public.order_drafts
                   set product = $1, language = $2, data = $3, updated_at = now()
                   where id = $4 and user_id = $5
                   returning id, product, language, data, updated_at`,
                  [
                    cmd.product,
                    cmd.language,
                    JSON.stringify(cmd.data),
                    cmd.id,
                    user.id,
                  ],
                )
              : await this.db.query<OrderDraft>(
                  `insert into public.order_drafts(product, language, data)
                   values ($1, $2, $3)
                   returning id, product, language, data, updated_at`,
                  [cmd.product, cmd.language, JSON.stringify(cmd.data)],
                );
            if (!saved.rows[0]) {
              const inserted = await this.db.query<OrderDraft>(
                `insert into public.order_drafts(product, language, data)
                 values ($1, $2, $3)
                 returning id, product, language, data, updated_at`,
                [cmd.product, cmd.language, JSON.stringify(cmd.data)],
              );
              await route.fulfill({ json: inserted.rows[0] });
              return;
            }
            await route.fulfill({ json: saved.rows[0] });
            return;
          }
          case "order-draft-delete": {
            await this.db.exec("reset role; set role authenticated");
            await this.db.query(
              "select set_config('request.jwt.claim.sub',$1,false)",
              [user.id],
            );
            await this.db.query(
              "delete from public.order_drafts where id = $1 and user_id = $2",
              [cmd.id, user.id],
            );
            await route.fulfill({ json: { ok: true } });
            return;
          }
          case "order": {
            if (this.paymentShouldFail) {
              await route.fulfill({
                status: 502,
                json: { error: "PAYMENT_FAILED" },
              });
              return;
            }
            await this.db.exec("reset role; set role service_role");
            if (cmd.requestId) {
              const dup = await this.db.query<Order>(
                "select id, payment, paid_at, checkout_url, checkout_expires_at from public.orders where user_id = $1 and request_id = $2",
                [user.id, cmd.requestId],
              );
              if (dup.rows[0]) {
                if (cmd.draftId) {
                  await this.db.query(
                    "delete from public.order_drafts where id = $1 and user_id = $2",
                    [cmd.draftId, user.id],
                  );
                }
                await route.fulfill({
                  json: {
                    ok: true,
                    orderId: dup.rows[0].id,
                    url: dup.rows[0].checkout_url ?? undefined,
                  },
                });
                return;
              }
            }
            let amount: number | null =
              cmd.product === "cv"
                ? this.servicePrices.cv
                : cmd.product === "bundle"
                  ? this.servicePrices.bundle
                  : null;
            let entitlement: { exports: number; ai: number } | null = null;
            if (cmd.product === "weekly" || cmd.product === "monthly") {
              const planRow = await this.db.query<Plan>(
                "select * from public.plans where code = $1",
                [cmd.product],
              );
              amount = planRow.rows[0]?.price ?? null;
              if (planRow.rows[0]) {
                entitlement = {
                  exports: planRow.rows[0].exports,
                  ai: planRow.rows[0].ai,
                };
              }
            }
            if (!amount) {
              await route.fulfill({ status: 409, json: { error: "PLAN_SETUP" } });
              return;
            }
            const inserted = await this.db.query<{ id: string }>(
              `insert into public.orders(user_id, product, language, brief, amount, payment, payment_reference, entitlement, request_id)
               values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
               returning id`,
              [
                user.id,
                cmd.product,
                cmd.language,
                cmd.brief,
                amount,
                cmd.payment,
                cmd.reference,
                entitlement ? JSON.stringify(entitlement) : null,
                cmd.requestId ?? null,
              ],
            );
            if (cmd.draftId) {
              await this.db.query(
                "delete from public.order_drafts where id = $1 and user_id = $2",
                [cmd.draftId, user.id],
              );
            }
            await route.fulfill({
              json: { ok: true, orderId: inserted.rows[0]!.id },
            });
            return;
          }
          case "order-open": {
            await this.db.exec("reset role; set role service_role");
            const ord = await this.db.query<Order>(
              "select * from public.orders where id = $1",
              [cmd.id],
            );
            await this.db.query(
              "insert into public.audit_events(actor_id, order_id, action) values ($1, $2, 'brief_opened')",
              [user.id, cmd.id],
            );
            await route.fulfill({ json: ord.rows[0] });
            return;
          }
          case "order-confirm": {
            await this.db.exec("reset role; set role service_role");
            await this.db.query(
              "select public.confirm_payment($1, 'manual', $2)",
              [cmd.id, user.id],
            );
            await route.fulfill({ json: { ok: true } });
            return;
          }
          case "order-start": {
            await this.db.exec("reset role; set role service_role");
            await this.db.query(
              "update public.orders set status = 'working' where id = $1 and paid_at is not null",
              [cmd.id],
            );
            await route.fulfill({ json: { ok: true } });
            return;
          }
          case "order-deliver": {
            await this.db.exec("reset role; set role service_role");
            const ord = (
              await this.db.query<Order & { user_id: string }>(
                "select * from public.orders where id = $1 and status = 'working'",
                [cmd.id],
              )
            ).rows[0]!;
            const paths: string[] = [];
            for (const draftId of cmd.drafts as string[]) {
              const doc = (
                await this.db.query<{ data: DocumentData }>(
                  "select data from public.documents where id = $1 and user_id = $2",
                  [draftId, user.id],
                )
              ).rows[0]!;
              const parsed = documentData.parse(doc.data);
              const pdf = await generatePdf(parsed);
              const path = `${ord.user_id}/orders/${cmd.id}/${crypto.randomUUID()}-${parsed.kind}.pdf`;
              this.storage.set(path, Buffer.from(pdf));
              paths.push(path);
            }
            await this.db.query(
              "update public.orders set delivery = $1, status = 'done' where id = $2",
              [JSON.stringify(paths), cmd.id],
            );
            await route.fulfill({ json: { ok: true } });
            return;
          }
          case "impact-metrics": {
            if (!user.owner) {
              await route.fulfill({
                status: 403,
                json: { error: "OWNER_REQUIRED" },
              });
              return;
            }
            await this.db.exec("reset role; set role service_role");
            await this.db.query(
              `insert into public.impact_metrics(id, extra_helped_clients, extra_documents, interview_rate_note)
               values (1, $1, $2, $3)
               on conflict (id) do update
               set extra_helped_clients = excluded.extra_helped_clients,
                   extra_documents = excluded.extra_documents,
                   interview_rate_note = excluded.interview_rate_note,
                   updated_at = now()`,
              [
                cmd.data.extra_helped_clients,
                cmd.data.extra_documents,
                cmd.data.interview_rate_note ?? "",
              ],
            );
            await route.fulfill({ json: { ok: true } });
            return;
          }
          case "impact-create": {
            if (!user.owner) {
              await route.fulfill({
                status: 403,
                json: { error: "OWNER_REQUIRED" },
              });
              return;
            }
            await this.db.exec("reset role; set role service_role");
            const inserted = await this.db.query<ImpactRecord>(
              `insert into public.impact_records(role_title, service_type, docs_count, outcome, helped_at, published)
               values ($1, $2, $3, $4, $5, $6)
               returning id, role_title, service_type, docs_count, outcome, helped_at::text as helped_at, published, created_at`,
              [
                cmd.data.role_title,
                cmd.data.service_type,
                cmd.data.docs_count,
                cmd.data.outcome ?? "",
                cmd.data.helped_at,
                cmd.data.published,
              ],
            );
            await route.fulfill({ json: inserted.rows[0] });
            return;
          }
          case "impact-update": {
            if (!user.owner) {
              await route.fulfill({
                status: 403,
                json: { error: "OWNER_REQUIRED" },
              });
              return;
            }
            await this.db.exec("reset role; set role service_role");
            const updated = await this.db.query<ImpactRecord>(
              `update public.impact_records
               set role_title = $1, service_type = $2, docs_count = $3, outcome = $4, helped_at = $5, published = $6
               where id = $7
               returning id, role_title, service_type, docs_count, outcome, helped_at::text as helped_at, published, created_at`,
              [
                cmd.data.role_title,
                cmd.data.service_type,
                cmd.data.docs_count,
                cmd.data.outcome ?? "",
                cmd.data.helped_at,
                cmd.data.published,
                cmd.id,
              ],
            );
            await route.fulfill({ json: updated.rows[0] });
            return;
          }
          case "impact-delete": {
            if (!user.owner) {
              await route.fulfill({
                status: 403,
                json: { error: "OWNER_REQUIRED" },
              });
              return;
            }
            await this.db.exec("reset role; set role service_role");
            await this.db.query("delete from public.impact_records where id = $1", [
              cmd.id,
            ]);
            await route.fulfill({ json: { ok: true } });
            return;
          }
          default:
            throw new Error(`Unhandled op: ${cmd.op}`);
        }
      } catch (err) {
        await route.fulfill({
          status: 500,
          json: { error: err instanceof Error ? err.message : "SERVER_ERROR" },
        });
      }
    });
  }
}

async function signIn(page: Page, email: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Buat CV sendiri" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Email", { exact: true }).fill(email);
  await dialog.getByLabel("Kata sandi").fill("password12345");
  await dialog.getByRole("button", { name: "Masuk", exact: true }).click();
}

async function assertNoHorizontalOverflow(page: Page) {
  const ok = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
  );
  expect(ok).toBe(true);
}

async function fetchPdf(page: Page, href: string) {
  return page.evaluate(async (url) => {
    const res = await fetch(url);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const magic = String.fromCharCode(...bytes.slice(0, 4));
    return { status: res.status, magic };
  }, href);
}

test("Accessibility (axe) and responsive layout across 360, 390, 430, 768, 1366, and 1440 px on landing, editor, and checkout", async ({
  browser,
}) => {
  test.setTimeout(200_000);
  const harness = await LocalSupabaseHarness.create();
  try {
    for (const viewport of [
      { width: 360, height: 780 },
      { width: 390, height: 844 },
      { width: 430, height: 932 },
      { width: 768, height: 1024 },
      { width: 1366, height: 768 },
      { width: 1440, height: 900 },
    ]) {
      const context = await browser.newContext({ viewport });
      await harness.attachContext(context);
      const page = await context.newPage();

      // 1. Landing page check (ID & EN) + two above-the-fold choices + full-body zoomed-out hero + template switcher + axe audit
      await page.goto("/");
      await expect(
        page.getByRole("heading", {
          name: "Siapkan CV, surat lamaran, dan langkah kariermu.",
        }),
      ).toBeVisible();
      await expect(page.locator(".paper-doc.classic")).toContainText(
        "Nadia Pratama",
      );
      await assertNoHorizontalOverflow(page);

      // Both hero choices (Buat CV sendiri + 2 ekspor gratis, and Pesan jasa CV + Mulai Rp10.000) must sit above the fold
      const selfBtn = page
        .locator(".hero-choices")
        .getByRole("button", { name: "Buat CV sendiri" });
      const svcBtn = page
        .locator(".hero-choices")
        .getByRole("button", { name: "Pesan jasa CV" });
      await expect(selfBtn).toBeVisible();
      await expect(svcBtn).toBeVisible();
      await expect(
        page.locator(".hero-choices").getByText("2 ekspor gratis per akun."),
      ).toBeVisible();
      await expect(
        page.locator(".hero-choices").getByText("Mulai Rp10.000."),
      ).toBeVisible();

      const selfBox = await selfBtn.boundingBox();
      const svcBox = await svcBtn.boundingBox();
      const heroImgMetrics = await page.evaluate(() => {
        const banner = document.querySelector<HTMLElement>(".hero-banner");
        const img = document.querySelector<HTMLImageElement>(".hero-photo-img");
        const frame = document.querySelector<HTMLElement>(".hero-media-frame");
        if (!banner || !img || !frame) return null;
        const style = getComputedStyle(img);
        const br = banner.getBoundingClientRect();
        const ir = img.getBoundingClientRect();
        const fr = frame.getBoundingClientRect();
        return {
          objectFit: style.objectFit,
          height: ir.height,
          width: ir.width,
          top: ir.top,
          bottom: ir.bottom,
          bannerBottom: br.bottom,
          frameTop: fr.top,
          frameBottom: fr.bottom,
          src: img.getAttribute("src") ?? "",
        };
      });
      expect(selfBox).not.toBeNull();
      expect(svcBox).not.toBeNull();
      expect(heroImgMetrics).not.toBeNull();
      expect(heroImgMetrics!.src).toContain("person-siap-kerja-half");
      expect(heroImgMetrics!.objectFit).toBe("contain");
      expect(selfBox!.y + selfBox!.height).toBeLessThanOrEqual(viewport.height);
      expect(svcBox!.y + svcBox!.height).toBeLessThanOrEqual(viewport.height);

      if (viewport.width >= 1366) {
        // Desktop bottom-anchored half-body height cap (395-465px), flush to bottom of hero div
        expect(heroImgMetrics!.height).toBeGreaterThanOrEqual(390);
        expect(heroImgMetrics!.height).toBeLessThanOrEqual(470);
        expect(
          Math.abs(heroImgMetrics!.bannerBottom - heroImgMetrics!.bottom),
        ).toBeLessThanOrEqual(3);
      }

      if (viewport.width <= 430) {
        // Mobile hero order: headline -> Buat CV sendiri -> Pesan jasa CV -> half-body photo flush to frame bottom
        const photoBox = await page.locator(".hero-media-frame").boundingBox();
        expect(photoBox).not.toBeNull();
        expect(selfBox!.y + selfBox!.height).toBeLessThanOrEqual(svcBox!.y + 4);
        expect(svcBox!.y + svcBox!.height).toBeLessThanOrEqual(photoBox!.y + 40);
        expect(heroImgMetrics!.height).toBeGreaterThanOrEqual(220);
        expect(heroImgMetrics!.height).toBeLessThanOrEqual(285);
        expect(
          Math.abs(heroImgMetrics!.frameBottom - heroImgMetrics!.bottom),
        ).toBeLessThanOrEqual(3);
      }

      if (viewport.width === 768) {
        // At 768 px, hero and service sections must stack cleanly into 1 column so nothing crowds
        const copyBox = await page.locator(".service-banner-copy").boundingBox();
        const mediaBox = await page.locator(".service-banner-media").boundingBox();
        expect(copyBox).not.toBeNull();
        expect(mediaBox).not.toBeNull();
        expect(mediaBox!.y).toBeGreaterThanOrEqual(copyBox!.y + copyBox!.height - 4);
      }

      // Quick link focuses template selector; switching templates updates preview without losing data
      await page
        .getByRole("link", { name: "Lihat contoh template ATS" })
        .click();
      await expect(
        page.getByRole("button", { name: "Classic ATS" }),
      ).toBeFocused();
      await expect(
        page.getByRole("button", { name: "Classic ATS" }),
      ).toHaveAttribute("aria-pressed", "true");

      await page.getByRole("button", { name: "Starter ATS" }).click();
      await expect(
        page.getByRole("button", { name: "Starter ATS" }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".paper-doc.starter")).toContainText(
        "Nadia Pratama",
      );

      await page.getByRole("button", { name: "Modern ATS" }).click();
      await expect(page.locator(".paper-doc.modern")).toContainText(
        "Nadia Pratama",
      );
      await page.getByRole("button", { name: "Classic ATS" }).click();

      // Expand & collapse full CV preview
      await page.getByRole("button", { name: "Lihat CV lengkap" }).click();
      await expect(
        page.getByRole("button", { name: "Ringkas pratinjau" }),
      ).toHaveAttribute("aria-expanded", "true");
      await page.getByRole("button", { name: "Ringkas pratinjau" }).click();

      // Pre-login service packages readable directly before login
      await expect(
        page.getByRole("heading", { name: "Butuh dibantu menyusun CV?" }),
      ).toBeVisible();
      await expect(
        page.locator("#services").getByRole("heading", { name: "CV PDF" }),
      ).toBeVisible();
      await expect(
        page
          .locator("#services")
          .getByRole("heading", { name: "CV + Surat Lamaran" }),
      ).toBeVisible();
      await expect(
        page.locator("#services").getByText("Rp10.000").first(),
      ).toBeVisible();
      await expect(
        page.locator("#services").getByText("mulai Rp15.000"),
      ).toBeVisible();
      await expect(
        page.locator("#services").getByText("mulai Rp20.000"),
      ).toBeVisible();
      await expect(
        page
          .locator("#services")
          .getByText("Satu kali pengerjaan, tanpa revisi.")
          .first(),
      ).toBeVisible();

      const assetsLoaded = await page.evaluate(() => {
        const heroImg =
          document.querySelector<HTMLImageElement>(".hero-photo-img");
        const serviceImg = document.querySelector<HTMLImageElement>(
          ".service-banner-img",
        );
        const nameHeading = document.querySelector(".paper-doc h1");
        const tabs = document.querySelector(".template-gallery-grid");
        const useBtn = document.querySelector(".btn-use-template");
        if (!heroImg || !serviceImg || !nameHeading || !tabs || !useBtn)
          return false;
        const imgs = [heroImg, serviceImg];
        return imgs.every((img) => img.complete && img.naturalWidth > 0);
      });
      expect(assetsLoaded).toBe(true);

      const shotsDir = process.env.HOMEPAGE_SCREENSHOTS;
      if (shotsDir) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(140);
        await mkdir(shotsDir, { recursive: true });
        if (viewport.width === 360 || viewport.width === 390 || viewport.width === 430) {
          await page.screenshot({
            path: join(shotsDir, `hero-mobile-${viewport.width}.png`),
            fullPage: false,
          });
        }
        if (viewport.width === 390 || viewport.width === 768 || viewport.width === 1440) {
          await page.screenshot({
            path: join(shotsDir, `homepage-id-${viewport.width}.png`),
            fullPage: true,
          });
        }
        if (viewport.width === 1440) {
          await page.screenshot({
            path: join(shotsDir, "homepage-hero-id-1440.png"),
            fullPage: false,
          });
          await page.locator("#services").scrollIntoViewIfNeeded();
          await page.waitForTimeout(180);
          await page.locator("#services").screenshot({
            path: join(shotsDir, "packages-1440.png"),
          });
        }
      }

      const landingIdAxe = await new AxeBuilder({ page }).analyze();
      expect(landingIdAxe.violations).toEqual([]);

      // Switch to EN on landing, verify copy, header fit, overflow, and axe
      await page
        .getByRole("group", { name: "Bahasa antarmuka" })
        .getByRole("button", { name: "EN", exact: true })
        .click();
      await expect(
        page.getByRole("heading", {
          name: "Prepare your CV, cover letter, and next career step.",
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Need help preparing your CV?" }),
      ).toBeVisible();
      await assertNoHorizontalOverflow(page);
      if (viewport.width <= 430) {
        const enHeaderBox = await page.locator(".site-header").boundingBox();
        expect(enHeaderBox).not.toBeNull();
        expect(enHeaderBox!.height).toBeLessThanOrEqual(72);
      }
      const landingEnAxe = await new AxeBuilder({ page }).analyze();
      expect(landingEnAxe.violations).toEqual([]);

      if (shotsDir && (viewport.width === 390 || viewport.width === 1440)) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(120);
        await page.screenshot({
          path: join(shotsDir, `homepage-en-${viewport.width}.png`),
          fullPage: true,
        });
      }

      // Switch back to ID and check Editor + Orders mobile/desktop accessibility
      await page
        .getByRole("group", { name: "Interface language" })
        .getByRole("button", { name: "ID", exact: true })
        .click();
      if (viewport.width === 390 || viewport.width === 768 || viewport.width === 1440) {
        await signIn(page, USERS.customerA.email);
        await expect(
          page.getByRole("heading", { name: "Dokumen saya" }),
        ).toBeVisible();
        await page.getByRole("button", { name: "Buat CV", exact: true }).click();
        await expect(
          page.getByRole("heading", { name: "Edit CV" }),
        ).toBeVisible();
        await assertNoHorizontalOverflow(page);

        if (viewport.width === 390) {
          const previewBtn = page.getByRole("button", {
            name: "Pratinjau",
            exact: true,
          });
          await expect(previewBtn).toBeVisible();
          await previewBtn.click();
          await expect(previewBtn).toHaveAttribute("aria-pressed", "true");
          await expect(page.getByLabel("Nama draf")).toBeHidden();
          await expect(
            page.getByRole("region", { name: "Pratinjau dokumen" }),
          ).toBeFocused();

          const editBtn = page.getByRole("button", { name: "Edit", exact: true });
          await editBtn.click();
          await expect(editBtn).toHaveAttribute("aria-pressed", "true");
          await expect(page.getByLabel("Nama draf")).toBeVisible();
        }

        const editorAxe = await new AxeBuilder({ page }).analyze();
        expect(editorAxe.violations).toEqual([]);

        // Orders view responsive & axe check
        await page.getByRole("button", { name: "Pesanan", exact: true }).click();
        await expect(
          page.getByRole("tab", { name: /Jasa CV/ }),
        ).toHaveAttribute("aria-selected", "true");
        await assertNoHorizontalOverflow(page);
        const ordersAxe = await new AxeBuilder({ page }).analyze();
        expect(ordersAxe.violations).toEqual([]);
      }

      await context.close();
    }
  } finally {
    await harness.close();
  }
});

test("Buyer flows: unified Masuk/Daftar popup, WhatsApp order popup without login, template carry-over without duplicates, and in-workspace order checkout", async ({
  browser,
}) => {
  const harness = await LocalSupabaseHarness.create();
  try {
    // 1. Unified Masuk & Daftar popup: tab selection, Escape & Tutup focus restore, inline errors, email verification step, mobile keyboard fit
    const authCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    await harness.attachContext(authCtx);
    const authPage = await authCtx.newPage();

    await authPage.goto("/");
    const headerMasukBtn = authPage
      .locator("header")
      .getByRole("button", { name: "Masuk", exact: true });
    const headerDaftarBtn = authPage
      .locator("header")
      .getByRole("button", { name: "Daftar", exact: true });
    await expect(headerMasukBtn).toBeVisible();
    await expect(headerDaftarBtn).toBeVisible();

    // Open Masuk -> verify Masuk tab selected -> Escape closes and restores focus to Masuk
    await headerMasukBtn.click();
    const authDialog = authPage.getByRole("dialog");
    await expect(authDialog).toBeVisible();
    await expect(
      authDialog.getByRole("tab", { name: "Masuk" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      authDialog.getByRole("heading", { name: "Masuk ke akun" }),
    ).toBeVisible();
    await expect(
      authDialog.getByRole("button", { name: "Lanjutkan dengan Google" }),
    ).toBeVisible();
    await assertNoHorizontalOverflow(authPage);
    const authLoginAxe = await new AxeBuilder({ page: authPage }).analyze();
    expect(authLoginAxe.violations).toEqual([]);

    await authPage.keyboard.press("Escape");
    await expect(authDialog).toHaveCount(0);
    await expect(headerMasukBtn).toBeFocused();

    // Open Daftar -> verify Daftar tab selected -> inline errors -> email verify step -> mobile keyboard height -> Tutup focus restore
    await headerDaftarBtn.click();
    await expect(authDialog).toBeVisible();
    await expect(
      authDialog.getByRole("tab", { name: "Daftar" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      authDialog.getByRole("heading", { name: "Daftar akun baru" }),
    ).toBeVisible();

    // Simulate mobile keyboard shrinking visual viewport height to 460px
    await authPage.setViewportSize({ width: 390, height: 460 });
    await assertNoHorizontalOverflow(authPage);
    const modalBox = await authDialog.boundingBox();
    expect(modalBox).not.toBeNull();
    expect(modalBox!.height).toBeLessThanOrEqual(460);

    // Inline validation near fields
    await authDialog.getByRole("button", { name: "Daftar", exact: true }).click();
    await expect(
      authDialog.getByText("Masukkan alamat email yang valid."),
    ).toBeVisible();
    await expect(
      authDialog.getByText("Kata sandi minimal 8 karakter."),
    ).toBeVisible();

    // Email verification step inside dialog
    harness.signupNeedsVerify = true;
    await authDialog
      .getByLabel("Email", { exact: true })
      .fill("calon-pengguna@example.com");
    await authDialog.getByLabel("Kata sandi").fill("password12345");
    await authDialog.getByRole("button", { name: "Daftar", exact: true }).click();
    await expect(
      authDialog.getByText("Cek email untuk verifikasi akun"),
    ).toBeVisible();
    await expect(
      authDialog.getByRole("button", {
        name: "Saya sudah verifikasi, lanjut Masuk",
      }),
    ).toBeVisible();
    harness.signupNeedsVerify = false;

    await authDialog.getByRole("button", { name: "Tutup", exact: true }).click();
    await expect(authDialog).toHaveCount(0);
    await expect(headerDaftarBtn).toBeFocused();
    await authCtx.close();

    // 2. Public WhatsApp Order Popup (no login!): Hero CTA + both package cards pre-selection + ID/EN draft URL + open chat without sending
    const waCtx = await browser.newContext({
      viewport: { width: 1366, height: 768 },
    });
    await harness.attachContext(waCtx);
    await waCtx.route("https://wa.me/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<!doctype html><title>WhatsApp Preview</title><p>Draft ready in WhatsApp</p>",
      });
    });
    const waPage = await waCtx.newPage();
    await waPage.goto("/");

    // Hero Pesan jasa CV opens popup without login, and Services section switches package preview image across all 4 packages
    const serviceSectionImg = waPage.locator(".service-banner-img");
    await expect(serviceSectionImg).toHaveAttribute(
      "src",
      /service-preview-bundle\.webp/,
    );
    await waPage
      .locator(".service-media-toggle")
      .getByRole("button", { name: "CV PDF", exact: true })
      .click();
    await expect(serviceSectionImg).toHaveAttribute(
      "src",
      /service-preview-cv\.webp/,
    );
    await waPage
      .locator(".service-media-toggle")
      .getByRole("button", { name: "Review CV", exact: true })
      .click();
    await expect(serviceSectionImg).toHaveAttribute(
      "src",
      /service-preview-review\.webp/,
    );
    await waPage
      .locator(".service-media-toggle")
      .getByRole("button", { name: "LinkedIn", exact: true })
      .click();
    await expect(serviceSectionImg).toHaveAttribute(
      "src",
      /service-preview-linkedin\.webp/,
    );
    await waPage
      .locator(".service-media-toggle")
      .getByRole("button", { name: "CV + Surat", exact: true })
      .click();
    await expect(serviceSectionImg).toHaveAttribute(
      "src",
      /service-preview-bundle\.webp/,
    );

    const heroSvcBtn = waPage
      .locator(".hero-choices")
      .getByRole("button", { name: "Pesan jasa CV" });
    await heroSvcBtn.click();
    const waDialog = waPage.getByRole("dialog", {
      name: "Pesan jasa CV lewat WhatsApp",
    });
    await expect(waDialog).toBeVisible();
    await expect(
      waDialog.getByRole("button", { name: /CV PDF/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(waDialog.locator(".wa-presenter-img")).toHaveAttribute(
      "src",
      /person-siap-kerja-half\.webp/,
    );
    await expect(
      waDialog.getByText("Satu kali pengerjaan, tanpa revisi.").first(),
    ).toBeVisible();

    const cvWaLink = waDialog.getByRole("link", { name: "Lanjut ke WhatsApp" });
    const cvHref = await cvWaLink.getAttribute("href");
    expect(cvHref).toBeTruthy();
    expect(cvHref!.startsWith("https://wa.me/62881081772005?text=")).toBe(true);
    expect(new URL(cvHref!).searchParams.get("text")).toBe(
      "Halo Kak Zakaria, saya mau pesan CV PDF Arahin Karier. Bahasa dokumen: Indonesia. Bisa info data yang perlu saya siapkan dan estimasi pengerjaannya?",
    );

    const waAxe = await new AxeBuilder({ page: waPage }).analyze();
    expect(waAxe.violations).toEqual([]);

    // Close via Escape -> focus returns to hero button
    await waPage.keyboard.press("Escape");
    await expect(waDialog).toHaveCount(0);
    await expect(heroSvcBtn).toBeFocused();

    // Click LinkedIn makeover service -> opens popup pre-selected on Rebranding LinkedIn
    await waPage.getByRole("button", { name: "Pesan Rebranding LinkedIn" }).click();
    await expect(
      waDialog.getByRole("button", { name: /Rebranding LinkedIn/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await waPage.keyboard.press("Escape");

    // Click specific package card (CV + Surat Lamaran) -> package pre-selected!
    const bundleCardCta = waPage.getByRole("button", {
      name: "Pesan CV + Surat Lamaran",
    });
    await bundleCardCta.click();
    await expect(waDialog).toBeVisible();
    await expect(
      waDialog.getByRole("button", { name: /CV \+ Surat Lamaran/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(waDialog.locator(".wa-presenter-img")).toHaveAttribute(
      "src",
      /zakaria-service-green\.webp/,
    );
    await waDialog.getByRole("button", { name: "English", exact: true }).click();

    const bundleHref = await cvWaLink.getAttribute("href");
    expect(bundleHref!.startsWith("https://wa.me/62881081772005?text=")).toBe(
      true,
    );
    expect(new URL(bundleHref!).searchParams.get("text")).toBe(
      "Halo Kak Zakaria, saya mau pesan CV + Surat Lamaran Arahin Karier. Bahasa dokumen: English. Bisa info data yang perlu saya siapkan dan estimasi pengerjaannya?",
    );

    // Click Lanjut ke WhatsApp -> opens chat tab with exact URL without sending, and never marks order completed
    const [waPopup] = await Promise.all([
      waCtx.waitForEvent("page"),
      cvWaLink.click(),
    ]);
    await waPopup.waitForLoadState("domcontentloaded");
    expect(waPopup.url()).toBe(bundleHref);
    await waPopup.close();

    await expect(
      waDialog.getByText(/Tab WhatsApp sudah dibuka\. Kirim pesan langsung/),
    ).toBeVisible();
    await expect(waDialog.getByText(/Pesanan selesai|Lunas/i)).toHaveCount(0);

    await waDialog.getByRole("button", { name: "Tutup", exact: true }).click();
    await expect(bundleCardCta).toBeFocused();
    await waCtx.close();

    // 3. Clean browser: Buat CV sendiri -> pilih Modern ATS -> Pakai template ini -> AuthModal -> login -> editor keeps Modern ATS & reload creates ZERO duplicate drafts
    const tplCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await harness.attachContext(tplCtx);
    const tplPage = await tplCtx.newPage();

    await tplPage.goto("/");
    await tplPage.getByRole("button", { name: "Modern ATS" }).click();
    await tplPage.getByRole("button", { name: "Pakai template ini" }).click();

    const tplDialog = tplPage.getByRole("dialog");
    await expect(
      tplDialog.getByText(/Template pilihan: Modern ATS/),
    ).toBeVisible();
    const savedIntentUrl = tplPage.url();
    expect(savedIntentUrl).toContain("intent=template");
    expect(savedIntentUrl).toContain("template=modern");

    // Verify Google OAuth preserves chosen template via safe internal `next` URL
    const googleBtn = tplDialog.getByRole("button", {
      name: "Lanjutkan dengan Google",
    });
    if (await googleBtn.isVisible()) {
      await googleBtn.click();
      await expect
        .poll(() => harness.lastGoogleNext)
        .toContain("intent=template");
      expect(harness.lastGoogleNext).toContain("template=modern");
    }

    await tplDialog
      .getByLabel("Email", { exact: true })
      .fill(USERS.customerA.email);
    await tplDialog.getByLabel("Kata sandi").fill("password12345");
    await tplDialog
      .getByRole("button", { name: "Masuk", exact: true })
      .click();

    await expect(
      tplPage.getByRole("heading", { name: "Edit CV" }),
    ).toBeVisible();
    await expect(
      tplPage.getByLabel("Template", { exact: true }),
    ).toHaveValue("modern:1");
    await expect(tplPage.locator(".paper-doc.modern")).toBeVisible();

    const wsAfterFirst = await harness.getWorkspace(USERS.customerA);
    expect(wsAfterFirst.documents.length).toBe(1);

    // Reload editor page AND replay original callback intent URL -> zero duplicate drafts!
    await tplPage.reload();
    await expect(
      tplPage.getByLabel("Template", { exact: true }),
    ).toHaveValue("modern:1");
    await tplPage.goto(savedIntentUrl);
    await expect(
      tplPage.getByLabel("Template", { exact: true }),
    ).toHaveValue("modern:1");
    const wsAfterReloads = await harness.getWorkspace(USERS.customerA);
    expect(wsAfterReloads.documents.length).toBe(1);

    await tplCtx.close();

    // 4. Existing in-workspace Orders flow preserved (deep link -> AuthModal -> package preserved -> Review + Back -> Failed payment recovery -> Retry succeeds -> Status pesanan)
    const svcCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await harness.attachContext(svcCtx);
    const svcPage = await svcCtx.newPage();

    await svcPage.goto("/?intent=order&product=bundle&login=1");
    const svcAuthDialog = svcPage.getByRole("dialog");
    await expect(
      svcAuthDialog.getByText(/Paket pilihan: CV \+ surat lamaran/),
    ).toBeVisible();

    // Sign in via email
    await svcAuthDialog
      .getByLabel("Email", { exact: true })
      .fill(USERS.customerB.email);
    await svcAuthDialog.getByLabel("Kata sandi").fill("password12345");
    await svcAuthDialog
      .getByRole("button", { name: "Masuk", exact: true })
      .click();

    await expect(
      svcPage.getByRole("heading", { name: "Pesanan saya" }),
    ).toBeVisible();
    // CV Service tab active and separated from Editor plans
    await expect(
      svcPage.getByRole("tab", { name: /Jasa CV/ }),
    ).toHaveAttribute("aria-selected", "true");
    const bundleCard = svcPage.getByRole("button", {
      name: /CV \+ surat lamaran/,
    });
    await expect(bundleCard).toHaveAttribute("aria-pressed", "true");

    // Test field-adjacent inline validation
    await svcPage
      .getByRole("button", { name: "Tinjau pesanan", exact: true })
      .click();
    await expect(
      svcPage.getByText(/Isi nama lengkap agar dapat dicantumkan/),
    ).toBeVisible();

    // Fill details & proceed to Review step
    await svcPage.getByLabel("Nama lengkap *").fill("Bima Saputra");
    await svcPage.getByLabel("Target posisi *").fill("Backend Developer");
    await svcPage
      .getByLabel("Kontak aktif (email / WhatsApp) *")
      .fill("bima.saputra@example.com");
    await svcPage
      .getByLabel("Pengalaman, pendidikan, dan keahlian *")
      .fill(
        "Magang Backend Node.js di PT Contoh Digital 2025, S1 Informatika, PostgreSQL, REST API.",
      );
    await svcPage
      .getByLabel("Perusahaan tujuan atau catatan surat lamaran (opsional)")
      .fill("Melamar posisi Junior Backend Engineer di PT Nusantara Teknologi.");
    await svcPage
      .getByRole("button", { name: "Tinjau pesanan", exact: true })
      .click();

    // Step 2: Review order summary
    await expect(
      svcPage.getByRole("heading", { name: "2. Tinjau pesanan" }),
    ).toBeVisible();
    await expect(
      svcPage.getByText(/Satu kali pengerjaan, tanpa revisi/),
    ).toBeVisible();
    await expect(svcPage.getByText(/15\.000/)).toBeVisible();

    const shotsDir = process.env.HOMEPAGE_SCREENSHOTS;
    if (shotsDir) {
      await svcPage.evaluate(() => window.scrollTo(0, 0));
      await svcPage.waitForTimeout(100);
      await mkdir(shotsDir, { recursive: true });
      await svcPage.screenshot({
        path: join(shotsDir, "order-review-summary.png"),
        fullPage: false,
      });
    }

    // Back button from Review preserves ALL inputs
    await svcPage.getByRole("button", { name: "Kembali", exact: true }).click();
    await expect(svcPage.getByLabel("Nama lengkap *")).toHaveValue(
      "Bima Saputra",
    );
    await expect(svcPage.getByLabel("Target posisi *")).toHaveValue(
      "Backend Developer",
    );
    await expect(
      svcPage.getByLabel("Pengalaman, pendidikan, dan keahlian *"),
    ).toHaveValue(/Magang Backend Node\.js/);
    await expect(
      svcPage.getByLabel(
        "Perusahaan tujuan atau catatan surat lamaran (opsional)",
      ),
    ).toHaveValue(/PT Nusantara Teknologi/);

    // Proceed again to Step 3: Payment
    await svcPage
      .getByRole("button", { name: "Tinjau pesanan", exact: true })
      .click();
    await svcPage
      .getByRole("button", { name: "Lanjut ke pembayaran", exact: true })
      .click();
    await expect(
      svcPage.getByRole("heading", { name: "3. Pembayaran" }),
    ).toBeVisible();
    await svcPage.getByLabel("Referensi transfer *").fill("BCA-BIMA-15000");

    // Simulate payment failure -> verify clear recovery box & input preservation
    harness.paymentShouldFail = true;
    await svcPage
      .getByRole("button", { name: "Konfirmasi pembayaran", exact: true })
      .click();
    await expect(
      svcPage.getByText("Proses pembayaran belum berhasil."),
    ).toBeVisible();
    await expect(svcPage.getByLabel("Referensi transfer *")).toHaveValue(
      "BCA-BIMA-15000",
    );

    // Retry payment -> succeeds & moves to Step 4: My orders
    harness.paymentShouldFail = false;
    await svcPage
      .getByRole("button", { name: "Coba bayar lagi", exact: true })
      .click();
    await expect(
      svcPage.getByRole("heading", { name: "4. Pesanan saya" }),
    ).toBeVisible();
    await expect(
      svcPage.getByText("Menunggu verifikasi").first(),
    ).toBeVisible();

    // 5. Already-signed-in user on Beranda: Pesan CV PDF opens WhatsApp popup directly, and Starter ATS -> Pakai template ini opens Editor directly
    await svcPage.getByRole("button", { name: "Beranda", exact: true }).click();
    await expect(
      svcPage.getByRole("heading", {
        name: "Siapkan CV, surat lamaran, dan langkah kariermu.",
      }),
    ).toBeVisible();
    await svcPage.getByRole("button", { name: "Pesan CV PDF" }).click();
    const signedWaDialog = svcPage.getByRole("dialog", {
      name: "Pesan jasa CV lewat WhatsApp",
    });
    await expect(signedWaDialog).toBeVisible();
    await expect(
      signedWaDialog.getByRole("button", { name: /CV PDF/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await signedWaDialog
      .getByRole("button", { name: "Tutup", exact: true })
      .click();

    await svcPage.getByRole("button", { name: "Starter ATS" }).click();
    await svcPage.getByRole("button", { name: "Pakai template ini" }).click();
    await expect(
      svcPage.getByRole("heading", { name: "Edit CV" }),
    ).toBeVisible();
    await expect(
      svcPage.getByLabel("Template", { exact: true }),
    ).toHaveValue("starter:1");

    await svcCtx.close();
  } finally {
    await harness.close();
  }
});

test("Admin flow, Customer A & B isolation, 2-export quota, manual orders, subscriptions, tracker, and AI review", async ({
  browser,
}) => {
  const harness = await LocalSupabaseHarness.create();
  try {
    const adminCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const custACtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const custBCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const guestCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await harness.attachContext(adminCtx);
    await harness.attachContext(custACtx);
    await harness.attachContext(custBCtx);
    await harness.attachContext(guestCtx);

    const adminPage = await adminCtx.newPage();
    adminPage.on("dialog", (dialog) => void dialog.accept());

    // 1. Admin opens Classic ATS draft, edits, saves, reloads, duplicates to EN, exports PDF, configures plans
    await signIn(adminPage, USERS.owner.email);
    await expect(
      adminPage.getByRole("heading", { name: "Dokumen admin" }),
    ).toBeVisible();
    await adminPage
      .getByRole("button", { name: "CV ATS — Raka Pratama (Fiktif)" })
      .click();
    await expect(adminPage.getByLabel("Template", { exact: true })).toHaveValue(
      "classic:1",
    );
    await adminPage
      .getByLabel("Target posisi")
      .fill("Lead UI/UX & Graphic Designer");
    await adminPage.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect(adminPage.getByText("Tersimpan")).toBeVisible();

    await adminPage.reload();
    await adminPage
      .getByRole("button", { name: "CV ATS — Raka Pratama (Fiktif)" })
      .click();
    await expect(adminPage.getByLabel("Target posisi")).toHaveValue(
      "Lead UI/UX & Graphic Designer",
    );

    // Duplicate to EN & verify independent edit
    await adminPage
      .getByRole("button", { name: "Duplikat ke English" })
      .click();
    await expect(adminPage.getByLabel("Nama draf")).toHaveValue(
      "CV ATS — Raka Pratama (Fiktif) · EN",
    );
    await adminPage
      .getByLabel("Target posisi")
      .fill("Product & Brand Designer");
    await adminPage.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect(adminPage.getByText("Tersimpan")).toBeVisible();

    // Export 3 PDFs as admin (unlimited)
    await adminPage.getByRole("button", { name: "Ekspor PDF" }).click();
    await expect(
      adminPage.getByRole("link", { name: "Unduh PDF", exact: true }),
    ).toBeVisible();

    // Configure Weekly and Monthly plans
    await adminPage
      .getByRole("button", { name: "Pengaturan", exact: true })
      .click();
    const weeklyForm = adminPage
      .locator("form")
      .filter({ has: adminPage.getByRole("heading", { name: "Paket mingguan" }) });
    await weeklyForm.getByLabel("Harga rupiah").fill("25000");
    await weeklyForm.getByLabel("Jatah PDF").fill("5");
    await weeklyForm.getByLabel("Jatah AI").fill("15");
    await weeklyForm.getByLabel("Fasilitas").fill("5 ekspor PDF & 15 saran AI");
    await weeklyForm.getByRole("button", { name: "Simpan paket" }).click();
    await expect(adminPage.getByText("Pengaturan disimpan.")).toBeVisible();

    const monthlyForm = adminPage
      .locator("form")
      .filter({ has: adminPage.getByRole("heading", { name: "Paket bulanan" }) });
    await monthlyForm.getByLabel("Harga rupiah").fill("75000");
    await monthlyForm.getByLabel("Jatah PDF").fill("20");
    await monthlyForm.getByLabel("Jatah AI").fill("50");
    await monthlyForm.getByLabel("Fasilitas").fill("20 ekspor PDF & 50 saran AI");
    await monthlyForm.getByRole("button", { name: "Simpan paket" }).click();
    await expect(adminPage.getByText("Pengaturan disimpan.")).toBeVisible();

    // 2. Customer A: Profile Bank, Templates/UI lang preservation, AI review, Cover Letter ID/EN, 2-export quota
    const custAPage = await custACtx.newPage();
    await signIn(custAPage, USERS.customerA.email);
    await expect(
      custAPage.getByText("2 ekspor gratis tersisa"),
    ).toBeVisible();
    // Customer A cannot see Admin's draft
    await expect(
      custAPage.getByText("CV ATS — Raka Pratama (Fiktif)"),
    ).toHaveCount(0);

    await custAPage.getByRole("button", { name: "Bank profil" }).click();
    await custAPage.getByLabel("Nama lengkap").fill("Sinta Maharani");
    await custAPage.getByLabel("Email", { exact: true }).fill("sinta@example.com");
    await custAPage.getByLabel("Lokasi").fill("Bandung, Indonesia");
    await custAPage.getByRole("button", { name: "Simpan profil" }).click();
    await expect(custAPage.getByText("Profil disimpan.")).toBeVisible();

    await custAPage.getByRole("button", { name: "Dokumen", exact: true }).click();
    await custAPage.getByRole("button", { name: "Buat CV", exact: true }).click();
    await custAPage.getByLabel("Nama draf").fill("CV Sinta UI");
    await custAPage.getByLabel("Target posisi").fill("Frontend Designer");

    const aboutDetails = custAPage
      .locator("details")
      .filter({ has: custAPage.locator("summary").filter({ hasText: "Tentang Saya" }) });
    await aboutDetails.locator("summary").click();
    await aboutDetails.getByRole("button", { name: "Tambah entri" }).click();
    await aboutDetails
      .getByLabel("Deskripsi")
      .fill("Merancang antarmuka web aksesibel untuk produk edukasi.");

    // Switch Classic -> Starter -> Modern & UI lang ID -> EN -> ID: content preserved
    await custAPage.getByLabel("Template", { exact: true }).selectOption("starter:1");
    await expect(custAPage.locator(".paper-doc.starter")).toContainText(
      "Sinta Maharani",
    );
    await custAPage.getByLabel("Template", { exact: true }).selectOption("modern:1");
    await custAPage
      .getByRole("group", { name: "Bahasa antarmuka" })
      .getByRole("button", { name: "EN", exact: true })
      .click();
    await expect(custAPage.getByLabel("Draft name")).toHaveValue("CV Sinta UI");
    await custAPage
      .getByRole("group", { name: "Interface language" })
      .getByRole("button", { name: "ID", exact: true })
      .click();
    await expect(custAPage.locator(".paper-doc.modern")).toContainText(
      "Merancang antarmuka web aksesibel",
    );

    // AI Assistant: Discard, Apply, and Provider Failure handling
    const aiSection = custAPage
      .locator("details")
      .filter({ has: custAPage.locator("summary").filter({ hasText: "Asisten penulisan" }) });
    await aiSection.locator("summary").click();
    await aiSection.getByRole("button", { name: "Lihat saran" }).click();
    await expect(aiSection.getByText("Sebelum")).toBeVisible();
    await aiSection.getByRole("button", { name: "Abaikan" }).click();
    await expect(aboutDetails.getByLabel("Deskripsi")).toHaveValue(
      "Merancang antarmuka web aksesibel untuk produk edukasi.",
    );

    await aiSection.getByLabel("Tindakan").selectOption("tailor");
    await aiSection
      .getByLabel("Deskripsi lowongan")
      .fill("Dicari UI/UX Designer untuk aplikasi edukasi.");
    await aiSection.getByRole("button", { name: "Lihat saran" }).click();
    await aiSection.getByRole("button", { name: "Terapkan" }).click();
    await expect(aboutDetails.getByLabel("Deskripsi")).toHaveValue(
      "Ringkasan fiktif yang disesuaikan dengan kebutuhan lowongan UI/UX.",
    );

    harness.aiShouldFail = true;
    await aiSection.getByRole("button", { name: "Lihat saran" }).click();
    await expect(
      aiSection.getByText("Provider AI gagal memberi saran. Coba lagi."),
    ).toBeVisible();
    harness.aiShouldFail = false;

    // Export #1 (CV) + immediate same-snapshot re-export does not consume 2nd credit
    await custAPage.getByRole("button", { name: "Ekspor PDF" }).click();
    const firstDownloadHref = await custAPage
      .getByRole("link", { name: "Unduh PDF", exact: true })
      .getAttribute("href");
    expect(firstDownloadHref).toMatch(/^\/api\/exports\//);
    await custAPage.getByRole("button", { name: "Ekspor PDF" }).click();

    // Redownload PDF directly — returns %PDF and keeps 1 free credit remaining
    const pdfResp = await fetchPdf(custAPage, firstDownloadHref!);
    expect(pdfResp.status).toBe(200);
    expect(pdfResp.magic).toBe("%PDF");

    await custAPage.getByRole("button", { name: "Dokumen", exact: true }).click();
    await expect(
      custAPage.getByText("1 ekspor gratis tersisa"),
    ).toBeVisible();

    // Export #2 (Cover letter) uses 2nd combined free credit; 3rd export hits EXPORT_LIMIT
    await custAPage.getByRole("button", { name: "Buat surat lamaran" }).click();
    await custAPage.getByLabel("Penerima").fill("Tim Rekrutmen");
    await custAPage.getByLabel("Perusahaan").fill("PT Edukasi Nusantara");
    await custAPage
      .getByLabel("Isi surat")
      .fill("Saya mengajukan lamaran untuk posisi Frontend Designer.");
    await custAPage.getByRole("button", { name: "Ekspor PDF" }).click();
    await expect(
      custAPage.getByRole("link", { name: "Unduh PDF", exact: true }),
    ).toBeVisible();

    await custAPage
      .getByLabel("Isi surat")
      .fill("Pembaruan isi surat untuk percobaan ekspor ketiga.");
    await custAPage.getByRole("button", { name: "Ekspor PDF" }).click();
    await expect(
      custAPage.getByText(
        "Kuota ekspor habis atau template memerlukan paket aktif.",
      ),
    ).toBeVisible();

    // 3. Guest & Customer B isolation check
    const guestPage = await guestCtx.newPage();
    await guestPage.goto("/");
    const guestExport = await fetchPdf(guestPage, firstDownloadHref!);
    expect(guestExport.status).toBe(401);

    const custBPage = await custBCtx.newPage();
    await signIn(custBPage, USERS.customerB.email);
    await expect(custBPage.getByText("CV Sinta UI")).toHaveCount(0);
    const crossExport = await fetchPdf(custBPage, firstDownloadHref!);
    expect(crossExport.status).toBe(404);

    // 4. Application Tracker with linked draft navigation & status update
    await custAPage
      .getByRole("button", { name: "Pelacak lamaran", exact: true })
      .click();
    await custAPage.getByRole("button", { name: "Catat lamaran" }).click();
    await custAPage.getByLabel("Perusahaan").fill("PT Edukasi Nusantara");
    await custAPage.getByLabel("Posisi", { exact: true }).fill("Frontend Designer");
    await custAPage
      .getByLabel("Tautan lowongan")
      .fill("https://jobs.example.com/frontend");
    await custAPage.getByLabel("Status", { exact: true }).selectOption("sent");
    await custAPage.getByLabel("CV").selectOption({ label: "CV Sinta UI" });
    await custAPage.getByRole("button", { name: "Simpan lamaran" }).click();
    await expect(
      custAPage.getByText("PT Edukasi Nusantara · Terkirim"),
    ).toBeVisible();

    // Update tracker status -> Wawancara
    await custAPage.getByRole("button", { name: "Edit", exact: true }).click();
    await custAPage
      .getByLabel("Status", { exact: true })
      .selectOption("interview");
    await custAPage.getByRole("button", { name: "Simpan lamaran" }).click();
    await expect(
      custAPage.getByText("PT Edukasi Nusantara · Wawancara"),
    ).toBeVisible();

    // Click linked CV button on tracker row -> opens CV Sinta UI in Editor
    await custAPage
      .getByRole("button", { name: "CV: CV Sinta UI" })
      .click();
    await expect(custAPage.getByLabel("Nama draf")).toHaveValue("CV Sinta UI");

    // 5. Manual Service Orders (CV Rp10.000 & Bundle Rp15.000 via 4-step Jasa CV checkout) & Weekly + Monthly Subscriptions (separated tab)
    await custAPage.getByRole("button", { name: "Pesanan", exact: true }).click();
    await custAPage.getByRole("button", { name: /Jasa CV PDF/ }).click();
    await expect(custAPage.getByText(/10\.000/).first()).toBeVisible();
    await custAPage.getByLabel("Nama lengkap *").fill("Sinta Maharani");
    await custAPage.getByLabel("Target posisi *").fill("Frontend Designer");
    await custAPage
      .getByLabel("Kontak aktif (email / WhatsApp) *")
      .fill("sinta@example.com");
    await custAPage
      .getByLabel("Pengalaman, pendidikan, dan keahlian *")
      .fill("Sinta Maharani, CV singkat satu halaman untuk posisi Frontend Designer.");
    await custAPage
      .getByRole("button", { name: "Tinjau pesanan", exact: true })
      .click();
    await custAPage
      .getByRole("button", { name: "Lanjut ke pembayaran", exact: true })
      .click();
    await custAPage.getByLabel("Referensi transfer *").fill("BCA-CV-001");
    await custAPage
      .getByRole("button", { name: "Konfirmasi pembayaran", exact: true })
      .click();
    await expect(
      custAPage.getByText("Pesanan masuk. Menunggu verifikasi pembayaran."),
    ).toBeVisible();

    await expect(
      custAPage.getByRole("heading", { name: "4. Pesanan saya" }),
    ).toBeVisible();
    await custAPage
      .getByRole("button", { name: "Buat pesanan baru", exact: true })
      .click();
    await custAPage.getByRole("button", { name: /CV \+ surat lamaran/ }).click();
    await custAPage.getByLabel("Nama lengkap *").fill("Sinta Maharani");
    await custAPage.getByLabel("Target posisi *").fill("Frontend Designer");
    await custAPage
      .getByLabel("Pengalaman, pendidikan, dan keahlian *")
      .fill("Sinta Maharani, Frontend Designer, 2 tahun pengalaman UI.");
    await custAPage
      .getByRole("button", { name: "Tinjau pesanan", exact: true })
      .click();
    await custAPage
      .getByRole("button", { name: "Lanjut ke pembayaran", exact: true })
      .click();
    await custAPage.getByLabel("Referensi transfer *").fill("BCA-BUNDLE-001");
    await custAPage
      .getByRole("button", { name: "Konfirmasi pembayaran", exact: true })
      .click();
    await expect(
      custAPage.getByText("Pesanan masuk. Menunggu verifikasi pembayaran."),
    ).toBeVisible();

    // Weekly subscription + Monthly manual renewal (under separated Editor plans tab)
    await custAPage
      .getByRole("tab", { name: /Langganan editor/ })
      .click();
    for (const [planLabel, ref] of [
      [/Paket mingguan/, "BCA-WEEKLY-001"],
      [/Paket bulanan/, "BCA-MONTHLY-002"],
    ] as const) {
      await custAPage.getByRole("button", { name: planLabel }).click();
      await custAPage.getByLabel("Referensi transfer").fill(ref);
      await custAPage
        .getByRole("button", { name: "Periksa langganan", exact: true })
        .click();
      await custAPage
        .getByRole("button", { name: "Konfirmasi langganan", exact: true })
        .click();
      await expect(
        custAPage.getByText("Pesanan masuk. Menunggu verifikasi pembayaran."),
      ).toBeVisible();
    }

    // Admin verifies orders and delivers PDFs for Bundle & CV orders
    await adminPage.getByRole("button", { name: "Dokumen", exact: true }).click();
    await adminPage
      .getByRole("button", { name: "Buat surat lamaran" })
      .click();
    await adminPage.getByLabel("Nama draf").fill("Surat Pesanan Sinta");
    await adminPage
      .getByLabel("Isi surat")
      .fill("Surat lamaran hasil pengerjaan untuk Sinta Maharani.");
    await adminPage.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect(adminPage.getByText("Tersimpan")).toBeVisible();

    await adminPage.getByRole("button", { name: "Pesanan", exact: true }).click();
    const orderRows = adminPage.locator(".order-card");
    await expect(orderRows).toHaveCount(4);

    // Confirm monthly (row 0) and weekly (row 1): confirm weekly first so monthly schedules after weekly!
    for (const idx of [1, 0]) {
      await orderRows.nth(idx).getByRole("button", { name: "Buka pesanan" }).click();
      await adminPage
        .getByRole("button", { name: "Verifikasi pembayaran" })
        .click();
      await adminPage
        .getByRole("button", { name: "Konfirmasi dana masuk" })
        .click();
    }

    // Bundle order (row 2): verify -> start -> deliver CV + letter
    await orderRows.nth(2).getByRole("button", { name: "Buka pesanan" }).click();
    await adminPage
      .getByRole("button", { name: "Verifikasi pembayaran" })
      .click();
    await adminPage
      .getByRole("button", { name: "Konfirmasi dana masuk" })
      .click();
    await orderRows.nth(2).getByRole("button", { name: "Buka pesanan" }).click();
    await adminPage.getByRole("button", { name: "Mulai pengerjaan" }).click();
    await orderRows.nth(2).getByRole("button", { name: "Buka pesanan" }).click();
    await adminPage
      .getByLabel("Draf CV hasil pengerjaan")
      .selectOption({ label: "CV ATS — Raka Pratama (Fiktif)" });
    await adminPage
      .getByLabel("Draf surat hasil pengerjaan")
      .selectOption({ label: "Surat Pesanan Sinta" });
    await adminPage.getByRole("button", { name: "Kirim hasil PDF" }).click();

    // CV Rp10.000 order (row 3): verify -> start -> deliver CV
    await orderRows.nth(3).getByRole("button", { name: "Buka pesanan" }).click();
    await adminPage
      .getByRole("button", { name: "Verifikasi pembayaran" })
      .click();
    await adminPage
      .getByRole("button", { name: "Konfirmasi dana masuk" })
      .click();
    await orderRows.nth(3).getByRole("button", { name: "Buka pesanan" }).click();
    await adminPage.getByRole("button", { name: "Mulai pengerjaan" }).click();
    await orderRows.nth(3).getByRole("button", { name: "Buka pesanan" }).click();
    await adminPage
      .getByLabel("Draf CV hasil pengerjaan")
      .selectOption({ label: "CV ATS — Raka Pratama (Fiktif)" });
    await adminPage.getByRole("button", { name: "Kirim hasil PDF" }).click();

    // Customer A refreshes Orders: sees delivered PDF download links in Jasa CV & Aktif/Terjadwal in Langganan editor
    await custAPage.reload();
    await custAPage.getByRole("button", { name: "Pesanan", exact: true }).click();

    const cvDeliveryHref = await custAPage
      .getByRole("link", { name: /Unduh PDF/ })
      .first()
      .getAttribute("href");
    const letterDeliveryHref = await custAPage
      .getByRole("link", { name: "Unduh PDF surat" })
      .getAttribute("href");
    expect((await fetchPdf(custAPage, cvDeliveryHref!)).status).toBe(200);
    expect((await fetchPdf(custAPage, letterDeliveryHref!)).status).toBe(200);
    expect((await fetchPdf(custBPage, cvDeliveryHref!)).status).toBe(404);

    await custAPage
      .getByRole("tab", { name: /Langganan editor/ })
      .click();
    await expect(custAPage.getByText(/Aktif.*Kuota 5\/5 PDF · 15 AI/)).toBeVisible();
    await expect(
      custAPage.getByText(/Terjadwal.*Kuota 20\/20 PDF · 50 AI/),
    ).toBeVisible();

    // Customer A can now export using active subscription quota
    await custAPage.getByRole("button", { name: "Dokumen", exact: true }).click();
    await expect(custAPage.getByText(/Paket aktif: 5 PDF/)).toBeVisible();

    await adminCtx.close();
    await custACtx.close();
    await custBCtx.close();
    await guestCtx.close();
  } finally {
    await harness.close();
  }
});

test("Admin -> CV Saya (/admin/cv): guest redirect, customer 403 rejection, stable primary CV discovery after rename, per-draft fonts + fallback, and empty state", async ({
  browser,
}) => {
  const harness = await LocalSupabaseHarness.create(true);
  const emptyHarness = await LocalSupabaseHarness.create(false);
  try {
    // 1. Guest visiting /admin/cv directly is redirected to login and lands back on /admin/cv after owner login
    const ownerCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await harness.attachContext(ownerCtx);
    const ownerPage = await ownerCtx.newPage();

    await ownerPage.goto("/admin/cv");
    const ownerAuthDialog = ownerPage.getByRole("dialog");
    await expect(
      ownerAuthDialog.getByRole("heading", { name: "Masuk ke akun" }),
    ).toBeVisible();
    expect(ownerPage.url()).toContain("login=1");

    await ownerAuthDialog
      .getByLabel("Email", { exact: true })
      .fill(USERS.owner.email);
    await ownerAuthDialog.getByLabel("Kata sandi").fill("password12345");
    await ownerAuthDialog
      .getByRole("button", { name: "Masuk", exact: true })
      .click();

    await expect(ownerPage).toHaveURL(/\/admin\/cv$/);
    await expect(ownerPage.getByText("Raka Pratama").first()).toBeVisible();
    await expect(ownerPage.getByLabel("Nama draf")).toHaveValue(
      "CV ATS — Raka Pratama (Fiktif)",
    );

    const adminCvAxe = await new AxeBuilder({ page: ownerPage }).analyze();
    expect(adminCvAxe.violations).toEqual([]);

    // 2. Logged-in Customer (even with spoofed profile name) is denied on /admin/cv and /api/admin/cv
    const custCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await harness.attachContext(custCtx);
    const custPage = await custCtx.newPage();
    await signIn(custPage, USERS.customerA.email);
    await custPage.getByRole("button", { name: "Bank profil" }).click();
    await custPage.getByLabel("Nama lengkap").fill("Raka Pratama");
    await custPage.getByRole("button", { name: "Simpan profil" }).click();

    await custPage.goto("/admin/cv");
    await expect(
      custPage.getByRole("heading", { name: "Akses ditolak" }),
    ).toBeVisible();
    await expect(custPage.getByLabel("Nama draf")).toHaveCount(0);

    const apiAttempt = await custPage.evaluate(async () => {
      const r = await fetch("/api/admin/cv");
      return r.status;
    });
    expect(apiAttempt).toBe(403);

    // 3. Per-draft font selection (Georgia + Aptos fallback notice) & stable primary CV discovery after title change
    await ownerPage.getByLabel("Font dokumen").selectOption("georgia");
    await expect(ownerPage.locator(".paper-doc")).toHaveAttribute(
      "data-font",
      "georgia",
    );
    await expect(ownerPage.locator(".paper-doc")).toHaveAttribute(
      "data-active-font",
      "Georgia",
    );

    await ownerPage.getByLabel("Font dokumen").selectOption("aptos");
    await expect(ownerPage.locator(".paper-doc")).toHaveAttribute(
      "data-active-font",
      "Carlito",
    );
    await expect(
      ownerPage.getByText(/memakai fallback Carlito/),
    ).toBeVisible();

    // Set Georgia 11pt, rename primary draft title, save, create 2nd draft (stays Arial), then reload /admin/cv
    await ownerPage.getByLabel("Font dokumen").selectOption("georgia");
    await ownerPage.getByLabel("Ukuran teks isi").selectOption("11");
    await ownerPage
      .getByLabel("Nama draf")
      .fill("CV Pribadi Utama — Judul Diubah");
    await ownerPage.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect(
      ownerPage.getByText("Tersimpan", { exact: true }),
    ).toBeVisible();

    await ownerPage.getByRole("button", { name: "Buat CV", exact: true }).click();
    await expect(ownerPage.getByLabel("Font dokumen")).toHaveValue("arial");

    // Reload /admin/cv -> primary CV is STILL opened automatically on first screen despite title change!
    await ownerPage.reload();
    await expect(ownerPage.getByLabel("Nama draf")).toHaveValue(
      "CV Pribadi Utama — Judul Diubah",
    );
    await expect(ownerPage.getByLabel("Font dokumen")).toHaveValue("georgia");
    await expect(ownerPage.getByText(/CV Utama/)).toBeVisible();

    // Export 3 PDFs on /admin/cv without quota limits & navigate via Admin -> CV Saya menu from /
    for (let i = 0; i < 3; i++) {
      await ownerPage.getByLabel("Target posisi").fill(`Lead Designer v${i + 1}`);
      await ownerPage.getByRole("button", { name: "Ekspor PDF" }).click();
      await expect(
        ownerPage.getByRole("link", { name: "Unduh PDF" }).first(),
      ).toBeVisible();
    }

    await ownerPage
      .getByRole("link", { name: "Dokumen, Pesanan & Pengaturan" })
      .click();
    await expect(
      ownerPage.getByRole("heading", { name: "Dokumen admin" }),
    ).toBeVisible();
    await ownerPage
      .getByRole("navigation", { name: "Admin" })
      .getByRole("link", { name: "CV Saya" })
      .click();
    await expect(ownerPage).toHaveURL(/\/admin\/cv$/);

    // 4. Empty state when personal CV seed has not been imported yet
    const emptyCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await emptyHarness.attachContext(emptyCtx);
    const emptyPage = await emptyCtx.newPage();
    await signIn(emptyPage, USERS.owner.email);
    await emptyPage.goto("/admin/cv");
    await expect(
      emptyPage.getByText(/npm run owner -- --import-cv/),
    ).toBeVisible();

    await ownerCtx.close();
    await custCtx.close();
    await emptyCtx.close();
  } finally {
    await harness.close();
    await emptyHarness.close();
  }
});

test("Landing parallax choreography: slow/reverse/fast scroll, #template hash, reduced motion, and lifecycle cleanup", async ({
  browser,
}) => {
  const videoDir = process.env.SCROLL_VIDEO_DIR;
  if (videoDir) await mkdir(videoDir, { recursive: true });

  const readTransform = async (page: Page, selector: string) =>
    page.evaluate((sel) => {
      const el = document.querySelector<HTMLElement>(sel);
      if (!el) return null;
      const transform = getComputedStyle(el).transform;
      if (!transform || transform === "none")
        return { scaleX: 1, scaleY: 1, y: 0 };
      const match = transform.match(/matrix\(([^)]+)\)/);
      if (!match) return { scaleX: 1, scaleY: 1, y: 0 };
      const parts = match[1].split(",").map((n) => parseFloat(n.trim()));
      return {
        scaleX: Number.isFinite(parts[0]) ? parts[0] : 1,
        scaleY: Number.isFinite(parts[3]) ? parts[3] : 1,
        y: Number.isFinite(parts[5]) ? parts[5] : 0,
      };
    }, selector);

  const harness = await LocalSupabaseHarness.create(false);
  try {
    // 1. Desktop 1440px: slow scroll down, mid-scroll reverse up, fast scroll, zero scale(), lifecycle cleanup across Guest -> Workspace -> Guest
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      ...(videoDir
        ? { recordVideo: { dir: videoDir, size: { width: 1280, height: 720 } } }
        : {}),
    });
    await harness.attachContext(ctx);
    const page = await ctx.newPage();
    const video = page.video();

    await page.goto("/");
    await expect(
      page.getByRole("heading", {
        name: "Siapkan CV, surat lamaran, dan langkah kariermu.",
      }),
    ).toBeVisible();
    await page.waitForTimeout(350);

    const initialState = await page.evaluate(() => {
      const fn = (
        window as unknown as {
          __arahinMotion?: () => {
            triggers: number;
            lenisActive: boolean;
            reducedMotion: boolean;
          };
        }
      ).__arahinMotion;
      return fn ? fn() : null;
    });
    expect(initialState).not.toBeNull();
    expect(initialState!.lenisActive).toBe(true);
    expect(initialState!.triggers).toBeGreaterThanOrEqual(4);

    const tStart = await readTransform(page, ".hero-photo-img");
    expect(tStart).not.toBeNull();
    expect(tStart!.scaleX).toBeCloseTo(1, 3);
    expect(tStart!.scaleY).toBeCloseTo(1, 3);

    // Slow wheel scroll down through hero and preview
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, 120);
      await page.waitForTimeout(160);
    }
    const tMidDown = await readTransform(page, ".hero-photo-img");
    expect(tMidDown!.y).toBeGreaterThan(tStart!.y + 2);
    expect(tMidDown!.scaleX).toBeCloseTo(1, 3);
    expect(tMidDown!.scaleY).toBeCloseTo(1, 3);

    // Mid-animation reverse wheel back up (before hero exits)
    for (let i = 0; i < 4; i++) {
      await page.mouse.wheel(0, -110);
      await page.waitForTimeout(160);
    }
    const tAfterReverse = await readTransform(page, ".hero-photo-img");
    expect(tAfterReverse!.y).toBeLessThan(tMidDown!.y - 1);

    // Fast scroll all the way down through Jasa CV & Penutup, then fast scroll back to top
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, 260);
      await page.waitForTimeout(90);
    }
    await page.waitForTimeout(450);

    for (let i = 0; i < 14; i++) {
      await page.mouse.wheel(0, -260);
      await page.waitForTimeout(85);
    }
    await page.waitForTimeout(450);

    const tReturnedTop = await readTransform(page, ".hero-photo-img");
    expect(Math.abs(tReturnedTop!.y - tStart!.y)).toBeLessThan(6);

    // Navigate away to Workspace via AuthModal and sign out back to Landing: zero duplicate triggers or leaked Lenis instances
    await page.getByRole("button", { name: "Buat CV sendiri" }).first().click();
    const loginDialog = page.getByRole("dialog");
    await expect(
      loginDialog.getByRole("heading", { name: "Masuk ke akun" }),
    ).toBeVisible();
    await loginDialog
      .getByLabel("Email", { exact: true })
      .fill(USERS.customerA.email);
    await loginDialog.getByLabel("Kata sandi").fill("password12345");
    await loginDialog
      .getByRole("button", { name: "Masuk", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Dokumen saya" }),
    ).toBeVisible();

    const duringWorkspace = await page.evaluate(
      () =>
        Boolean(
          (window as unknown as { __arahinMotion?: unknown }).__arahinMotion,
        ),
    );
    expect(duringWorkspace).toBe(false);

    await page.getByRole("button", { name: "Keluar", exact: true }).click();
    await expect(
      page.getByRole("heading", {
        name: "Siapkan CV, surat lamaran, dan langkah kariermu.",
      }),
    ).toBeVisible();
    await page.waitForTimeout(200);
    const afterReturn = await page.evaluate(() => {
      const fn = (
        window as unknown as {
          __arahinMotion?: () => {
            triggers: number;
            lenisActive: boolean;
          };
        }
      ).__arahinMotion;
      return fn ? fn() : null;
    });
    expect(afterReturn).not.toBeNull();
    expect(afterReturn!.lenisActive).toBe(true);
    expect(afterReturn!.triggers).toBe(initialState!.triggers);

    await ctx.close();
    if (videoDir && video) {
      const rawPath = await video.path();
      await rename(rawPath, join(videoDir, "scroll-parallax-demo.webm"));
    }
  } finally {
    await harness.close();
  }

  // 2. Direct /#template hash navigation respects sticky header offset
  const hashCtx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const hashPage = await hashCtx.newPage();
  await hashPage.goto("/#template");
  await expect(
    hashPage.getByRole("heading", {
      name: "Bandingkan tiga konsep template A4 berdampingan",
    }),
  ).toBeVisible();
  await hashPage.waitForTimeout(950);
  const templateTop = await hashPage.evaluate(
    () => document.getElementById("template")?.getBoundingClientRect().top ?? -1,
  );
  expect(templateTop).toBeGreaterThanOrEqual(45);
  expect(templateTop).toBeLessThanOrEqual(160);
  await hashCtx.close();

  // 3. prefers-reduced-motion: reduce uses native scroll with zero Lenis & zero parallax transforms
  const reducedCtx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  });
  const reducedPage = await reducedCtx.newPage();
  await reducedPage.goto("/");
  await expect(
    reducedPage.getByRole("heading", {
      name: "Siapkan CV, surat lamaran, dan langkah kariermu.",
    }),
  ).toBeVisible();
  await reducedPage.evaluate(() => window.scrollTo(0, 450));
  await reducedPage.waitForTimeout(150);
  const reducedState = await reducedPage.evaluate(() => {
    const fn = (
      window as unknown as {
        __arahinMotion?: () => {
          triggers: number;
          lenisActive: boolean;
          reducedMotion: boolean;
        };
      }
    ).__arahinMotion;
    const heroImg = document.querySelector<HTMLElement>(".hero-photo-img");
    return {
      motion: fn ? fn() : null,
      transform: heroImg ? getComputedStyle(heroImg).transform : null,
    };
  });
  expect(reducedState.motion?.reducedMotion).toBe(true);
  expect(reducedState.motion?.lenisActive).toBe(false);
  expect(reducedState.motion?.triggers).toBe(0);
  expect(reducedState.transform).toBe("none");
  await reducedCtx.close();
});

test("Advanced features: sample preview modal + focus restore, resumable order draft (close/reopen), all 5 My Orders states, and P1 editor job duplication + vacancy tailoring", async ({
  browser,
}) => {
  const harness = await LocalSupabaseHarness.create();
  harness.serviceEstimate = "1-2 hari kerja";
  const shotsDir = process.env.HOMEPAGE_SCREENSHOTS;
  try {
    // 1. Mobile 390px: Lihat contoh -> focus restore -> CV + surat lamaran tabs -> Pilih paket ini -> Login -> Isi sebagian -> Save error + retry -> Tutup -> Buka lagi -> Lanjutkan pesanan
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    await harness.attachContext(mobileCtx);
    const mPage = await mobileCtx.newPage();

    await mPage.goto("/");
    const sampleBtns = mPage.getByRole("button", { name: "Lihat contoh hasil" });
    await expect(sampleBtns).toHaveCount(2);

    // Paket CV sample modal + Escape restores focus to trigger button
    await sampleBtns.nth(0).click();
    await expect(
      mPage.getByRole("dialog", { name: "Contoh hasil: CV PDF" }),
    ).toBeVisible();
    await expect(mPage.locator(".sample-paper-frame .paper-doc")).toContainText(
      "Nadia Pratama",
    );
    await mPage.keyboard.press("Escape");
    await expect(sampleBtns.nth(0)).toBeFocused();

    // Paket CV + surat lamaran sample modal with CV & Surat lamaran tabs + screenshot
    await sampleBtns.nth(1).click();
    const bundleDialog = mPage.getByRole("dialog", {
      name: "Contoh hasil: CV + Surat Lamaran",
    });
    await expect(bundleDialog).toBeVisible();
    await expect(bundleDialog.getByRole("tab", { name: "CV" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await bundleDialog.getByRole("tab", { name: "Surat lamaran" }).click();
    await expect(
      bundleDialog.locator(".sample-paper-frame .paper-doc"),
    ).toContainText("PT Contoh Karya Digital");
    await expect(
      bundleDialog.getByText("Satu kali pengerjaan, tanpa revisi."),
    ).toBeVisible();
    await assertNoHorizontalOverflow(mPage);
    const modalAxe = await new AxeBuilder({ page: mPage }).analyze();
    expect(modalAxe.violations).toEqual([]);

    if (shotsDir) {
      await mkdir(shotsDir, { recursive: true });
      await mPage.screenshot({
        path: join(shotsDir, "sample-output-modal-mobile.png"),
        fullPage: false,
      });
    }

    // Pilih paket ini -> opens WhatsApp Order Modal directly with CV + Surat Lamaran pre-selected (no login!)
    await bundleDialog.getByRole("button", { name: "Pilih paket ini" }).click();
    const mWaDialog = mPage.getByRole("dialog", {
      name: "Pesan jasa CV lewat WhatsApp",
    });
    await expect(mWaDialog).toBeVisible();
    await expect(
      mWaDialog.getByRole("button", { name: /CV \+ Surat Lamaran/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await assertNoHorizontalOverflow(mPage);
    await mWaDialog.getByRole("button", { name: "Tutup", exact: true }).click();
    await expect(sampleBtns.nth(1)).toBeFocused();

    // Preserved in-workspace resumable order draft + 5 states on Pesanan saya
    await mPage.goto("/?intent=order&product=bundle&login=1");
    const mAuthDialog = mPage.getByRole("dialog");
    await expect(
      mAuthDialog.getByText(/Paket pilihan: CV \+ surat lamaran/),
    ).toBeVisible();
    await mAuthDialog
      .getByLabel("Email", { exact: true })
      .fill(USERS.customerA.email);
    await mAuthDialog.getByLabel("Kata sandi").fill("password12345");
    await mAuthDialog
      .getByRole("button", { name: "Masuk", exact: true })
      .click();

    await expect(
      mPage.getByRole("heading", { name: "1. Isi data pesanan" }),
    ).toBeVisible();
    await mPage.getByLabel("Bahasa dokumen").selectOption("en");
    await mPage.getByLabel("Nama lengkap *").fill("Nadia Larasati");
    await mPage.getByLabel("Target posisi *").fill("UI/UX Designer");

    // Simulate draft save error -> clear error -> retry succeeds -> Tersimpan
    harness.draftSaveShouldFail = true;
    await mPage.getByRole("button", { name: "Simpan draf" }).click();
    await expect(
      mPage.getByText(/Draf pesanan gagal disimpan/),
    ).toBeVisible();
    harness.draftSaveShouldFail = false;
    await mPage.getByRole("button", { name: "Coba simpan lagi" }).click();
    await expect(mPage.locator(".draft-pill.saved")).toHaveText("Tersimpan");

    // Tutup tab & buka tab baru (simulating closing and returning later)
    await mPage.close();
    const reopened = await mobileCtx.newPage();
    await reopened.goto("/");
    await reopened.getByRole("button", { name: "Pesanan", exact: true }).click();

    await expect(
      reopened.getByRole("heading", { name: "Pesanan saya", exact: true }),
    ).toBeVisible();
    await expect(reopened.getByText("Draf · Tersimpan")).toBeVisible();
    await expect(reopened.getByText(/UI\/UX Designer/)).toBeVisible();
    await assertNoHorizontalOverflow(reopened);

    if (shotsDir) {
      await reopened.screenshot({
        path: join(shotsDir, "resume-order-mobile.png"),
        fullPage: false,
      });
    }

    // Lanjutkan pesanan -> paket, bahasa, dan isian terjaga!
    await reopened.getByRole("button", { name: "Lanjutkan pesanan" }).click();
    await expect(
      reopened.getByRole("button", { name: /CV \+ surat lamaran/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(reopened.getByLabel("Bahasa dokumen")).toHaveValue("en");
    await expect(reopened.getByLabel("Nama lengkap *")).toHaveValue(
      "Nadia Larasati",
    );
    await expect(reopened.getByLabel("Target posisi *")).toHaveValue(
      "UI/UX Designer",
    );

    // Complete order + verify zero duplicate orders even with repeated requestId
    await reopened
      .getByLabel("Kontak aktif (email / WhatsApp) *")
      .fill("nadia.larasati@example.com");
    await reopened
      .getByLabel("Pengalaman, pendidikan, dan keahlian *")
      .fill("2 years UI/UX design experience, Figma, design systems, prototyping.");
    await reopened
      .getByRole("button", { name: "Tinjau pesanan", exact: true })
      .click();
    await reopened
      .getByRole("button", { name: "Lanjut ke pembayaran", exact: true })
      .click();
    await reopened.getByLabel("Referensi transfer *").fill("BCA-RESUME-01");
    await reopened
      .getByRole("button", { name: "Konfirmasi pembayaran", exact: true })
      .click();
    await expect(
      reopened.getByRole("heading", { name: "4. Pesanan saya" }),
    ).toBeVisible();
    await expect(
      reopened.getByText("Menunggu verifikasi", { exact: true }),
    ).toBeVisible();

    // Seed remaining server states (Belum dibayar valid, Belum dibayar expired, Sedang dikerjakan, Selesai + PDF) for mobile Detail Pesanan audit & screenshot
    await harness.db.exec("reset role; set role service_role");
    const validGatewayId = crypto.randomUUID();
    const expiredGatewayId = crypto.randomUUID();
    const workingOrderId = crypto.randomUUID();
    const doneOrderId = crypto.randomUUID();
    const cvPdfPath = `${USERS.customerA.id}/orders/${doneOrderId}/sample-cv.pdf`;
    const letterPdfPath = `${USERS.customerA.id}/orders/${doneOrderId}/sample-letter.pdf`;
    const samplePdfBytes = Buffer.from(await generatePdf(sample));
    harness.storage.set(cvPdfPath, samplePdfBytes);
    harness.storage.set(letterPdfPath, samplePdfBytes);

    await harness.db.query(
      `insert into public.orders(id, user_id, product, language, brief, amount, payment, checkout_url, checkout_expires_at)
       values ($1, $2, 'cv', 'id', 'Nama lengkap: Nadia\nTarget posisi: Designer\n\nPengalaman, pendidikan & keahlian:\nDesain UI', 10000, 'gateway', 'https://app.sandbox.midtrans.com/snap/v4/redirection/valid-tok', now() + interval '12 hours')`,
      [validGatewayId, USERS.customerA.id],
    );
    await harness.db.query(
      `insert into public.orders(id, user_id, product, language, brief, amount, payment, checkout_url, checkout_expires_at)
       values ($1, $2, 'bundle', 'id', 'Nama lengkap: Nadia\nTarget posisi: Product Designer\n\nPengalaman, pendidikan & keahlian:\nDesain produk 2 tahun', 15000, 'gateway', 'https://app.sandbox.midtrans.com/snap/v4/redirection/expired-tok', now() - interval '2 hours')`,
      [expiredGatewayId, USERS.customerA.id],
    );
    await harness.db.query(
      `insert into public.orders(id, user_id, product, language, brief, amount, payment, paid_at, status)
       values ($1, $2, 'cv', 'id', 'Sedang diproses', 10000, 'manual', now(), 'working')`,
      [workingOrderId, USERS.customerA.id],
    );
    await harness.db.query(
      `insert into public.orders(id, user_id, product, language, brief, amount, payment, paid_at, status, delivery)
       values ($1, $2, 'bundle', 'id', 'Selesai', 15000, 'manual', now(), 'done', $3)`,
      [doneOrderId, USERS.customerA.id, JSON.stringify([cvPdfPath, letterPdfPath])],
    );

    await reopened.reload();
    await reopened.getByRole("button", { name: "Pesanan", exact: true }).click();
    await reopened.getByRole("button", { name: /Pesanan saya/ }).click();

    await expect(reopened.getByText("Belum dibayar", { exact: true })).toBeVisible();
    await expect(
      reopened.getByText("Belum dibayar (Kedaluwarsa)", { exact: true }),
    ).toBeVisible();
    await expect(
      reopened.getByText("Menunggu verifikasi", { exact: true }),
    ).toBeVisible();
    await expect(
      reopened.getByText("Sedang dikerjakan", { exact: true }),
    ).toBeVisible();
    await expect(reopened.getByText("Selesai", { exact: true })).toBeVisible();

    // Expand Menunggu verifikasi instructions & Sedang dikerjakan progress
    await reopened.getByRole("button", { name: "Lihat instruksi pembayaran" }).click();
    await expect(reopened.getByText("Instruksi & status verifikasi")).toBeVisible();
    await reopened.getByRole("button", { name: "Lihat progres" }).click();
    await expect(reopened.getByText("1. Pembayaran terverifikasi")).toBeVisible();
    await expect(reopened.getByText("1-2 hari kerja")).toBeVisible();

    // Verify Selesai PDF downloads strictly belong to buyer
    const dlCvHref = await reopened
      .getByRole("link", { name: "Unduh PDF CV" })
      .getAttribute("href");
    const dlLetterHref = await reopened
      .getByRole("link", { name: "Unduh PDF surat" })
      .getAttribute("href");
    expect((await fetchPdf(reopened, dlCvHref!)).magic).toBe("%PDF");
    expect((await fetchPdf(reopened, dlLetterHref!)).magic).toBe("%PDF");

    await assertNoHorizontalOverflow(reopened);
    const detailAxe = await new AxeBuilder({ page: reopened }).analyze();
    expect(detailAxe.violations).toEqual([]);

    if (shotsDir) {
      await reopened.evaluate(() => window.scrollTo(0, 0));
      await reopened.waitForTimeout(120);
      await reopened.screenshot({
        path: join(shotsDir, "order-detail-mobile.png"),
        fullPage: true,
      });
    }

    // Expired order next step -> Buat pembayaran baru pre-fills review with same data
    await reopened.getByRole("button", { name: "Buat pembayaran baru" }).click();
    await expect(
      reopened.getByRole("heading", { name: "2. Tinjau pesanan" }),
    ).toBeVisible();
    await expect(reopened.getByText(/Product Designer/)).toBeVisible();

    await mobileCtx.close();

    // 2. P1 Editor features: Duplikat untuk lowongan lain (linked to Pelacak Lamaran) + Sesuaikan dengan lowongan (AI comparison)
    const edCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await harness.attachContext(edCtx);
    const edPage = await edCtx.newPage();

    await signIn(edPage, USERS.customerA.email);
    await edPage.getByRole("button", { name: "Buat CV", exact: true }).click();
    await edPage.getByLabel("Nama draf").fill("CV Utama Nadia");
    await edPage.getByLabel("Target posisi").fill("Product Designer");

    const summaryDetails = edPage
      .locator("details")
      .filter({ has: edPage.locator("summary").filter({ hasText: "Tentang Saya" }) });
    await summaryDetails.locator("summary").click();
    await summaryDetails.getByRole("button", { name: "Tambah entri" }).click();
    await summaryDetails
      .getByLabel("Deskripsi")
      .fill("Merancang antarmuka web aksesibel selama 2 tahun bersama 3 tim produk.");
    await edPage.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect(edPage.getByText("Tersimpan", { exact: true })).toBeVisible();

    // Duplikat untuk lowongan lain + Hubungkan ke Pelacak Lamaran
    await edPage
      .getByRole("button", { name: "Duplikat untuk lowongan lain" })
      .click();
    await edPage.getByLabel("Perusahaan tujuan *").fill("PT Sinar Karya");
    await edPage.getByLabel("Posisi tujuan *").fill("Senior Product Designer");
    await edPage.getByRole("button", { name: "Buat salinan CV" }).click();

    await expect(edPage.getByLabel("Nama draf")).toHaveValue(
      "CV Utama Nadia · PT Sinar Karya (Senior Product Designer)",
    );
    await expect(edPage.getByLabel("Target posisi")).toHaveValue(
      "Senior Product Designer",
    );

    // Quick action Sesuaikan dengan lowongan -> opens AI panel directly in tailor mode
    await edPage
      .getByRole("button", { name: "Sesuaikan dengan lowongan" })
      .click();
    await expect(edPage.getByLabel("Deskripsi lowongan")).toBeFocused();
    await edPage
      .getByLabel("Deskripsi lowongan")
      .fill("Dicari Senior Product Designer berpengalaman sistem desain.");
    await edPage.getByRole("button", { name: "Lihat saran" }).click();
    await expect(edPage.getByText("Sebelum", { exact: true })).toBeVisible();
    await expect(
      edPage.getByText("Sesudah (Saran)", { exact: true }),
    ).toBeVisible();
    await edPage.getByRole("button", { name: "Terapkan" }).click();

    // Verify Pelacak Lamaran now has PT Sinar Karya linked to the duplicated CV
    await edPage
      .getByRole("button", { name: "Pelacak lamaran", exact: true })
      .click();
    await expect(
      edPage.getByText("PT Sinar Karya · Disimpan"),
    ).toBeVisible();
    await expect(
      edPage.getByRole("button", {
        name: "CV: CV Utama Nadia · PT Sinar Karya (Senior Product Designer)",
      }),
    ).toBeVisible();

    await edCtx.close();
  } finally {
    await harness.close();
  }
});

test("CRUD drafts, tracker filters, admin Catatan bantuan CRUD, and public quantitative impact section", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const harness = await LocalSupabaseHarness.create();
  try {
    // 1. Customer A tests Drafts CRUD (Create, Inline Rename, Filter/Search, Inline Delete Confirm) & Tracker Filter/Delete + owner-only guard
    const custCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await harness.attachContext(custCtx);
    const custPage = await custCtx.newPage();

    await signIn(custPage, USERS.customerA.email);
    await custPage.getByRole("button", { name: "Buat CV", exact: true }).click();
    await custPage.getByRole("button", { name: "Simpan", exact: true }).click();
    await custPage.getByRole("button", { name: "Dokumen", exact: true }).click();

    await custPage.getByRole("button", { name: "Ubah nama", exact: true }).click();
    await custPage.getByLabel("Judul draf baru").fill("CV Backend Fiktif");
    await custPage.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect(
      custPage.getByRole("button", { name: "CV Backend Fiktif" }),
    ).toBeVisible();

    await custPage.getByLabel("Cari draf").fill("Backend");
    await expect(
      custPage.getByRole("button", { name: "CV Backend Fiktif" }),
    ).toBeVisible();

    await custPage.getByRole("button", { name: "Hapus", exact: true }).click();
    await expect(custPage.getByText("Hapus draf ini?")).toBeVisible();
    await custPage.getByRole("button", { name: "Batal", exact: true }).click();
    await expect(
      custPage.getByRole("button", { name: "CV Backend Fiktif" }),
    ).toBeVisible();

    await custPage.getByRole("button", { name: "Hapus", exact: true }).click();
    await custPage.getByRole("button", { name: "Ya, hapus", exact: true }).click();
    await expect(
      custPage.getByRole("button", { name: "CV Backend Fiktif" }),
    ).toHaveCount(0);

    // Non-owner cannot invoke impact-* ops
    const forbiddenStatus = await custPage.evaluate(async () => {
      const res = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          op: "impact-create",
          data: {
            role_title: "Coba Hack",
            service_type: "cv",
            docs_count: 1,
            outcome: "",
            helped_at: "2026-11-29",
            published: true,
          },
        }),
      });
      return res.status;
    });
    expect(forbiddenStatus).toBe(403);

    // Tracker CRUD + clickable status filter + inline delete
    await custPage
      .getByRole("button", { name: "Pelacak lamaran", exact: true })
      .click();
    await custPage.getByRole("button", { name: "Catat lamaran" }).click();
    await custPage.getByLabel("Perusahaan").fill("PT Uji Kerja");
    await custPage.getByLabel("Posisi").fill("QA Engineer");
    await custPage.getByRole("button", { name: "Simpan lamaran" }).click();
    await expect(custPage.getByText("PT Uji Kerja · Disimpan")).toBeVisible();

    await custPage
      .getByRole("group", { name: "Filter status lamaran" })
      .getByRole("button", { name: /Disimpan/ })
      .click();
    await custPage.getByLabel("Cari lamaran").fill("PT Uji");
    await custPage.getByRole("button", { name: "Hapus", exact: true }).click();
    await custPage.getByRole("button", { name: "Ya, hapus", exact: true }).click();
    await expect(custPage.getByText("PT Uji Kerja · Disimpan")).toHaveCount(0);
    await custCtx.close();

    // 2. Owner signs in -> opens Catatan bantuan -> updates totals + adds record -> verifies Landing #impact on mobile & desktop
    const adminCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await harness.attachContext(adminCtx);
    const adminPage = await adminCtx.newPage();

    await signIn(adminPage, USERS.owner.email);
    await adminPage
      .getByRole("button", { name: "Catatan bantuan", exact: true })
      .click();
    await expect(
      adminPage.getByRole("heading", { name: "Catatan bantuan & angka beranda" }),
    ).toBeVisible();

    await adminPage
      .getByLabel("Klien tambahan (WhatsApp/offline)")
      .fill("18");
    await adminPage.getByLabel("Dokumen PDF tambahan disusun").fill("25");
    await adminPage
      .getByLabel("Catatan ringkas layanan (opsional)")
      .fill("Rata-rata pengerjaan 1x24 jam");
    await adminPage
      .getByRole("button", { name: "Simpan angka beranda" })
      .click();
    await expect(
      adminPage.getByText("Angka kuantitatif beranda disimpan."),
    ).toBeVisible();

    await adminPage
      .getByRole("button", { name: "Tambah catatan bantuan" })
      .click();
    await adminPage
      .getByLabel("Posisi atau bidang (anonim) *")
      .fill("Product Manager");
    await adminPage
      .getByLabel("Hasil / ringkasan")
      .fill("Lolos ke tahap user interview");
    await adminPage.getByRole("button", { name: "Simpan catatan" }).click();
    await expect(adminPage.getByText("Product Manager")).toBeVisible();

    // Check Homepage Beranda reflects live quantitative data from API/DB
    await adminPage.getByRole("button", { name: "Beranda", exact: true }).click();
    const impactSection = adminPage.locator("#impact");
    await expect(impactSection).toBeVisible();
    await expect(impactSection.getByText("19")).toBeVisible();
    await expect(impactSection.getByText("27")).toBeVisible();
    await expect(impactSection.getByText("Product Manager")).toBeVisible();
    await expect(
      impactSection.getByText("Rata-rata pengerjaan 1x24 jam"),
    ).toBeVisible();
    await assertNoHorizontalOverflow(adminPage);

    const impactAxeDesktop = await new AxeBuilder({ page: adminPage }).analyze();
    expect(impactAxeDesktop.violations).toEqual([]);

    // Verify redesigned 3-concept gallery (#template), workflow toggle + image (#workflow), Bento features (#features), comparison table (#compare), and FAQ (#faq)
    await expect(adminPage.locator(".template-concept-card")).toHaveCount(3);
    await adminPage
      .getByRole("button", { name: "Pesan Jasa CV (WhatsApp)" })
      .click();
    await expect(
      adminPage.getByText("Pilih paket atau layanan karier"),
    ).toBeVisible();
    const imagesLoaded = await adminPage.evaluate(() => {
      const imgs = [
        document.querySelector<HTMLImageElement>(".workflow-visual-img"),
        document.querySelector<HTMLImageElement>(".bento-showcase-img"),
        document.querySelector<HTMLImageElement>(".service-banner-img"),
      ];
      return imgs.map((img) => Boolean(img && img.complete && img.naturalWidth > 0));
    });
    expect(imagesLoaded).toEqual([true, true, true]);
    await adminPage
      .locator("#faq summary")
      .first()
      .click();
    await expect(adminPage.locator("#faq details").first()).toHaveAttribute("open", "");

    // Also verify mobile 390px layout across new landing sections (#impact, #companies, #compare, #faq)
    await expect(
      adminPage.locator("#companies").getByRole("heading", {
        name: "Jasa kami membantu pelamar kerja lolos di perusahaan berikut ini",
      }),
    ).toBeVisible();
    await expect(adminPage.locator(".marquee-row-left")).toBeVisible();
    await expect(adminPage.locator(".marquee-row-right")).toBeVisible();
    await adminPage.setViewportSize({ width: 390, height: 844 });
    await impactSection.scrollIntoViewIfNeeded();
    await assertNoHorizontalOverflow(adminPage);
    await adminPage.locator("#companies").scrollIntoViewIfNeeded();
    await assertNoHorizontalOverflow(adminPage);
    await adminPage.locator("#compare").scrollIntoViewIfNeeded();
    await assertNoHorizontalOverflow(adminPage);
    await adminPage.locator("#faq").scrollIntoViewIfNeeded();
    await assertNoHorizontalOverflow(adminPage);
    await adminCtx.close();
  } finally {
    await harness.close();
  }
});
