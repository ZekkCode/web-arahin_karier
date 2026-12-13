import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { documentData, newDraft, profile, sample } from "../lib/model";
import { ownerCvId } from "../lib/owner";
const ownerCvInput = z.object({
  version: z.literal(1),
  title: z.string().trim().min(1).max(250),
  target: z.string().trim().max(250),
  profile,
});

async function loadOwnerCv(required: boolean) {
  let contents: string;
  try {
    contents = await readFile(resolve("private/owner-cv.json"), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    if (required) throw new Error("Private CV file is missing.");
    return null;
  }

  const input = ownerCvInput.safeParse(JSON.parse(contents));
  if (!input.success) throw new Error("Private CV file has an invalid format.");
  const { title, target, profile } = input.data;
  return documentData.parse({ ...newDraft("cv", "id", profile), title, target });
}

async function main() {
  const {
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_KEY,
    SUPABASE_SERVICE_ROLE_KEY,
    OWNER_EMAIL,
    OWNER_PASSWORD,
  } = process.env;
  if (
    !NEXT_PUBLIC_SUPABASE_URL ||
    !SUPABASE_SERVICE_ROLE_KEY ||
    !OWNER_EMAIL ||
    !OWNER_PASSWORD ||
    OWNER_PASSWORD.length < 12
  ) {
    console.error(
      "Set the Supabase URL, service role key, owner email and a password of at least 12 characters.",
    );
    process.exit(1);
  }
  const useSample = process.argv.includes("--sample");
  const importExisting = process.argv.includes("--import-cv");
  if (useSample && importExisting) throw new Error("Choose either --sample or --import-cv.");
  const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(
    new URL(NEXT_PUBLIC_SUPABASE_URL).hostname,
  );
  if ((useSample || importExisting) && !isLocal) {
    throw new Error("Import and sample setup require a loopback Supabase URL.");
  }
  const ownerCv = !useSample && isLocal ? await loadOwnerCv(importExisting) : null;
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const supabase = createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, options);

  let userId: string;
  if (importExisting) {
    if (!NEXT_PUBLIC_SUPABASE_KEY) throw new Error("Set the Supabase publishable key to authenticate the existing owner.");
    const client = createClient(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_KEY, options);
    const { data, error } = await client.auth.signInWithPassword({
      email: OWNER_EMAIL,
      password: OWNER_PASSWORD,
    });
    if (error || data.user?.app_metadata.role !== "owner") {
      throw new Error("Sign in with the existing owner account to import the private CV.");
    }
    userId = data.user.id;
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email: OWNER_EMAIL,
      password: OWNER_PASSWORD,
      email_confirm: true,
      app_metadata: { role: "owner" },
    });
    if (error || !data.user) throw new Error(error?.message || "Could not create owner.");
    userId = data.user.id;
    console.log("Owner created.");
  }

  if (ownerCv) {
    const bank = await supabase.from("profile_entries").upsert(
      { user_id: userId, content: ownerCv.profile },
      { onConflict: "user_id", ignoreDuplicates: true },
    );
    if (bank.error) throw new Error("Could not import the private profile. Retry with --import-cv.");
    const draft = await supabase.from("documents").upsert(
      { id: ownerCvId(userId), user_id: userId, data: ownerCv },
      { onConflict: "id", ignoreDuplicates: true },
    );
    if (draft.error) throw new Error("Could not import the private draft. Retry with --import-cv.");
    console.log("Private Classic ATS draft is available in the owner dashboard. Existing edits were preserved.");
  }

  if (useSample) {
    const letter = newDraft("letter", "en", sample.profile);
    letter.target = "Product Designer";
    letter.letter = {
      recipient: "Hiring team",
      company: "Example Studio",
      opening: "Dear hiring team,",
      body: "I am applying for the Product Designer role. During my internship I designed an onboarding flow and tested it with six participants.",
      closing: "Thank you for considering my application.",
      signature: "Nadia Pratama",
    };
    const profile = await supabase
      .from("profile_entries")
      .insert({ user_id: userId, content: sample.profile });
    const drafts = await supabase.from("documents").insert([
      { user_id: userId, data: { ...sample, title: "Nadia Pratama · CV demo" } },
      { user_id: userId, data: letter },
    ]);
    if (profile.error || drafts.error) {
      console.error(profile.error?.message || drafts.error?.message);
      process.exit(1);
    }
    console.log("Added a fictional profile, CV and cover letter.");
  }
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Owner setup failed.");
  process.exitCode = 1;
});
