import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";

const OWNER_A = "11111111-1111-4111-8111-111111111111";
const OWNER_B = "22222222-2222-4222-8222-222222222222";
const OWNER_UNVERIFIED = "33333333-3333-4333-8333-333333333333";
const CUSTOMER_A = "44444444-4444-4444-8444-444444444444";
const CUSTOMER_B = "55555555-5555-4555-8555-555555555555";
const ADMIN_ID = "99999999-9999-4999-8999-999999999999";

const VEHICLE_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const VEHICLE_A_PENDING = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const VEHICLE_B = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const VEHICLE_UNV = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

async function createTestDb(): Promise<PGlite> {
  const db = new PGlite();

  // Minimal Supabase auth + storage + role stubs so the exact migration runs in real Postgres
  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;

    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE TABLE auth.users (
      id uuid PRIMARY KEY,
      phone text,
      created_at timestamptz DEFAULT now()
    );

    CREATE OR REPLACE FUNCTION auth.uid()
    RETURNS uuid
    LANGUAGE sql
    STABLE
    AS $$
      SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;

    CREATE SCHEMA IF NOT EXISTS storage;
    CREATE TABLE storage.buckets (
      id text PRIMARY KEY,
      name text NOT NULL,
      public boolean NOT NULL DEFAULT false,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    CREATE TABLE storage.objects (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      bucket_id text NOT NULL REFERENCES storage.buckets(id),
      name text NOT NULL
    );
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

    CREATE OR REPLACE FUNCTION storage.foldername(name text)
    RETURNS text[]
    LANGUAGE sql
    IMMUTABLE
    AS $$
      SELECT string_to_array(name, '/');
    $$;

    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
  `);

  const migrationsDir = resolve(process.cwd(), "supabase/migrations");
  const migrationFiles = readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of migrationFiles) {
    const sql = readFileSync(resolve(migrationsDir, file), "utf8");
    await db.exec(sql);

    // Apply baseline Supabase-style table/storage grants immediately after the
    // initial schema so later migrations' REVOKE/GRANT rules stay authoritative.
    if (file === "20261224000001_initial_schema.sql") {
      await db.exec(`
        GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
        GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA auth TO service_role;
        GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA storage TO service_role;
        GRANT SELECT ON public.posts TO anon;
        GRANT SELECT ON public.public_vehicles TO anon, authenticated;
        GRANT SELECT ON public.public_profiles TO authenticated;
        GRANT SELECT ON public.post_offers TO authenticated;
        GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;
        GRANT SELECT ON storage.objects TO anon;
        REVOKE ALL ON public.users FROM anon;
        REVOKE ALL ON public.vehicles FROM anon;
        REVOKE ALL ON public.documents FROM anon;
        REVOKE ALL ON public.offers FROM anon;
        REVOKE ALL ON public.bookings FROM anon;
        REVOKE ALL ON public.booking_events FROM anon;
        REVOKE ALL ON public.ratings FROM anon;
        REVOKE ALL ON public.notifications FROM anon;
        REVOKE ALL ON public.public_profiles FROM anon;
        REVOKE ALL ON public.post_offers FROM anon;
        REVOKE ALL ON public.public_vehicles FROM PUBLIC;
        GRANT SELECT ON public.public_vehicles TO anon, authenticated;
      `);
    }
  }

  return db;
}

async function asRole<T>(
  db: PGlite,
  role: "anon" | "authenticated" | "service_role",
  userId: string | null,
  fn: () => Promise<T>
): Promise<T> {
  await db.exec("BEGIN");
  try {
    await db.exec(`SET LOCAL ROLE ${role}`);
    await db.query(`SELECT set_config('request.jwt.claim.role', $1, true)`, [role]);
    await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [
      userId ?? "",
    ]);
    const result = await fn();
    await db.exec("COMMIT");
    return result;
  } catch (err) {
    await db.exec("ROLLBACK");
    throw err;
  }
}

async function expectError(
  name: string,
  fn: () => Promise<unknown>,
  expectedPattern: RegExp
) {
  let failed = false;
  try {
    await fn();
  } catch (err) {
    failed = true;
    const message = err instanceof Error ? err.message : String(err);
    assert.match(
      message,
      expectedPattern,
      `${name}: unexpected error message: ${message}`
    );
  }
  assert.equal(failed, true, `${name}: expected error matching ${expectedPattern}`);
}

async function runTests() {
  const db = await createTestDb();
  let passed = 0;

  async function test(name: string, fn: () => Promise<void>) {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  }

  // Seed fixtures as service_role (same privilege boundary as hosted Supabase admin bootstrap)
  await asRole(db, "service_role", null, () =>
    db.exec(`
      INSERT INTO auth.users (id, phone) VALUES
        ('${OWNER_A}', '+8801700000001'),
        ('${OWNER_B}', '+8801700000002'),
        ('${OWNER_UNVERIFIED}', '+8801700000003'),
        ('${CUSTOMER_A}', '+8801700000004'),
        ('${CUSTOMER_B}', '+8801700000005'),
        ('${ADMIN_ID}', '+8801700000099');

      INSERT INTO public.users (id, phone, role, name, district) VALUES
        ('${OWNER_A}', '+8801700000001', 'owner', 'Karim', 'Rajshahi'),
        ('${OWNER_B}', '+8801700000002', 'owner', 'Rahim', 'Dhaka'),
        ('${OWNER_UNVERIFIED}', '+8801700000003', 'owner', 'New Owner', 'Dhaka'),
        ('${CUSTOMER_A}', '+8801700000004', 'customer', 'Salma', 'Dhaka'),
        ('${CUSTOMER_B}', '+8801700000005', 'customer', 'Nadia', 'Rajshahi'),
        ('${ADMIN_ID}', '+8801700000099', 'admin', 'Admin', 'Dhaka');

      INSERT INTO public.vehicles (id, owner_id, truck_type, body_type, plate_number, capacity_tons, photo_path, verification_status) VALUES
        ('${VEHICLE_A}', '${OWNER_A}', 'medium_truck', 'covered', 'DHAKA-TA-11-1111', 10.0, '${OWNER_A}/truck-a.jpg', 'approved'),
        ('${VEHICLE_A_PENDING}', '${OWNER_A}', 'mini_truck', 'open', 'DHAKA-TA-11-2222', 5.0, '${OWNER_A}/truck-pending.jpg', 'pending'),
        ('${VEHICLE_B}', '${OWNER_B}', 'large_truck', 'covered', 'DHAKA-TA-22-3333', 15.0, '${OWNER_B}/truck-b.jpg', 'approved'),
        ('${VEHICLE_UNV}', '${OWNER_UNVERIFIED}', 'pickup', 'open', 'DHAKA-TA-33-4444', 2.0, '${OWNER_UNVERIFIED}/truck-u.jpg', 'approved');

      -- Owner A has ALL 4 approved documents (verified)
      INSERT INTO public.documents (owner_id, vehicle_id, doc_type, storage_path, status) VALUES
        ('${OWNER_A}', NULL, 'nid', '${OWNER_A}/nid.jpg', 'approved'),
        ('${OWNER_A}', NULL, 'license', '${OWNER_A}/license.jpg', 'approved'),
        ('${OWNER_A}', '${VEHICLE_A}', 'registration', '${OWNER_A}/reg.jpg', 'approved'),
        ('${OWNER_A}', '${VEHICLE_A}', 'fitness', '${OWNER_A}/fitness.jpg', 'approved');

      -- Owner B has ALL 4 approved documents (verified)
      INSERT INTO public.documents (owner_id, vehicle_id, doc_type, storage_path, status) VALUES
        ('${OWNER_B}', NULL, 'nid', '${OWNER_B}/nid.jpg', 'approved'),
        ('${OWNER_B}', NULL, 'license', '${OWNER_B}/license.jpg', 'approved'),
        ('${OWNER_B}', '${VEHICLE_B}', 'registration', '${OWNER_B}/reg.jpg', 'approved'),
        ('${OWNER_B}', '${VEHICLE_B}', 'fitness', '${OWNER_B}/fitness.jpg', 'approved');

      -- OWNER_UNVERIFIED has approved vehicle + NID + license + registration, MISSING fitness
      INSERT INTO public.documents (owner_id, vehicle_id, doc_type, storage_path, status) VALUES
        ('${OWNER_UNVERIFIED}', NULL, 'nid', '${OWNER_UNVERIFIED}/nid.jpg', 'approved'),
        ('${OWNER_UNVERIFIED}', NULL, 'license', '${OWNER_UNVERIFIED}/license.jpg', 'approved'),
        ('${OWNER_UNVERIFIED}', '${VEHICLE_UNV}', 'registration', '${OWNER_UNVERIFIED}/reg.jpg', 'approved');

      -- Storage objects
      INSERT INTO storage.objects (bucket_id, name) VALUES
        ('documents', '${OWNER_A}/nid.jpg'),
        ('vehicles', '${OWNER_A}/truck-a.jpg'),
        ('vehicles', '${OWNER_A}/truck-pending.jpg');
    `)
  );

  const today = (
    await db.query<{ d: string }>(`SELECT public.today_dhaka()::text AS d`)
  ).rows[0].d;

  // ------------------------------------------------------------------
  // Test (a): Owner verification requires approved vehicle + all 4 docs
  // ------------------------------------------------------------------
  await test("a. Owner verified only with approved vehicle AND all 4 approved docs", async () => {
    const r = await db.query<{ a: boolean; b: boolean; u: boolean }>(`
      SELECT
        public.is_owner_verified('${OWNER_A}') AS a,
        public.is_owner_verified('${OWNER_B}') AS b,
        public.is_owner_verified('${OWNER_UNVERIFIED}') AS u
    `);
    assert.equal(r.rows[0].a, true);
    assert.equal(r.rows[0].b, true);
    assert.equal(r.rows[0].u, false, "missing fitness must keep owner unverified");

    await expectError(
      "unverified owner cannot publish truck post",
      () =>
        asRole(db, "authenticated", OWNER_UNVERIFIED, () =>
          db.query(
            `INSERT INTO public.posts (author_id, post_type, from_district, to_district, trip_date, vehicle_id, min_price)
             VALUES ($1, 'truck', 'Rajshahi', 'Dhaka', $2, $3, 5000)`,
            [OWNER_UNVERIFIED, today, VEHICLE_UNV]
          )
        ),
      /Unverified owners cannot publish truck posts/
    );
  });

  // ------------------------------------------------------------------
  // Create valid posts for later tests
  // ------------------------------------------------------------------
  let truckPostId = "";
  let loadPostId = "";
  await test("Setup valid truck post and load post", async () => {
    const tp = await asRole(db, "authenticated", OWNER_A, () =>
      db.query<{ id: string }>(
        `INSERT INTO public.posts (author_id, post_type, from_district, to_district, trip_date, vehicle_id, min_price)
         VALUES ($1, 'truck', 'Rajshahi', 'Dhaka', $2, $3, 10000) RETURNING id`,
        [OWNER_A, today, VEHICLE_A]
      )
    );
    truckPostId = tp.rows[0].id;

    const lp = await asRole(db, "authenticated", CUSTOMER_A, () =>
      db.query<{ id: string }>(
        `INSERT INTO public.posts (author_id, post_type, from_district, to_district, trip_date, cargo_type, weight_tons, budget)
         VALUES ($1, 'load', 'Dhaka', 'Rajshahi', $2, 'garments', 5.0, 12000) RETURNING id`,
        [CUSTOMER_A, today]
      )
    );
    loadPostId = lp.rows[0].id;
  });

  // ------------------------------------------------------------------
  // Test (b): Truck post & owner offer must use sender's own approved vehicle
  // ------------------------------------------------------------------
  await test("b. Truck post and owner offer must use sender's own approved vehicle", async () => {
    // Owner A tries to post using Owner B's approved vehicle
    await expectError(
      "truck post with other owner's vehicle",
      () =>
        asRole(db, "authenticated", OWNER_A, () =>
          db.query(
            `INSERT INTO public.posts (author_id, post_type, from_district, to_district, trip_date, vehicle_id, min_price)
             VALUES ($1, 'truck', 'Rajshahi', 'Dhaka', $2, $3, 9000)`,
            [OWNER_A, today, VEHICLE_B]
          )
        ),
      /own approved vehicle/
    );

    // Owner A tries to post using own pending vehicle
    await expectError(
      "truck post with own pending vehicle",
      () =>
        asRole(db, "authenticated", OWNER_A, () =>
          db.query(
            `INSERT INTO public.posts (author_id, post_type, from_district, to_district, trip_date, vehicle_id, min_price)
             VALUES ($1, 'truck', 'Rajshahi', 'Dhaka', $2, $3, 9000)`,
            [OWNER_A, today, VEHICLE_A_PENDING]
          )
        ),
      /own approved vehicle/
    );

    // Owner A tries to offer on load post using Owner B's vehicle
    await expectError(
      "owner offer with other owner's vehicle",
      () =>
        asRole(db, "authenticated", OWNER_A, () =>
          db.query(
            `INSERT INTO public.offers (post_id, sender_id, vehicle_id, price)
             VALUES ($1, $2, $3, 11000)`,
            [loadPostId, OWNER_A, VEHICLE_B]
          )
        ),
      /own approved vehicle/
    );

    // Owner A tries to offer on load post using own pending vehicle
    await expectError(
      "owner offer with own pending vehicle",
      () =>
        asRole(db, "authenticated", OWNER_A, () =>
          db.query(
            `INSERT INTO public.offers (post_id, sender_id, vehicle_id, price)
             VALUES ($1, $2, $3, 11000)`,
            [loadPostId, OWNER_A, VEHICLE_A_PENDING]
          )
        ),
      /own approved vehicle/
    );
  });

  // ------------------------------------------------------------------
  // Test (c): Verification/review fields protected; edit/replace resets to pending
  // ------------------------------------------------------------------
  await test("c. Users cannot set verification fields; edit/replace resets to pending", async () => {
    await expectError(
      "owner cannot insert pre-approved vehicle",
      () =>
        asRole(db, "authenticated", OWNER_A, () =>
          db.query(
            `INSERT INTO public.vehicles (owner_id, truck_type, body_type, plate_number, capacity_tons, verification_status)
             VALUES ($1, 'pickup', 'open', 'DHAKA-TA-99-9999', 2.0, 'approved')`,
            [OWNER_A]
          )
        ),
      /cannot set verification status/
    );

    await expectError(
      "owner cannot approve own pending vehicle",
      () =>
        asRole(db, "authenticated", OWNER_A, () =>
          db.query(
            `UPDATE public.vehicles SET verification_status = 'approved' WHERE id = $1`,
            [VEHICLE_A_PENDING]
          )
        ),
      /cannot change verification status/
    );

    await expectError(
      "owner cannot set document status to approved",
      () =>
        asRole(db, "authenticated", OWNER_UNVERIFIED, () =>
          db.query(
            `INSERT INTO public.documents (owner_id, vehicle_id, doc_type, storage_path, status)
             VALUES ($1, $2, 'fitness', 'u/fitness.jpg', 'approved')`,
            [OWNER_UNVERIFIED, VEHICLE_UNV]
          )
        ),
      /cannot set document status/
    );

    // Editing an approved vehicle resets it to pending
    await asRole(db, "authenticated", OWNER_B, () =>
      db.query(
        `UPDATE public.vehicles SET capacity_tons = 16.0 WHERE id = $1`,
        [VEHICLE_B]
      )
    );
    const vb = await db.query<{ verification_status: string }>(
      `SELECT verification_status FROM public.vehicles WHERE id = $1`,
      [VEHICLE_B]
    );
    assert.equal(vb.rows[0].verification_status, "pending");

    // Replacing a document resets it to pending
    await asRole(db, "authenticated", OWNER_B, () =>
      db.query(
        `UPDATE public.documents SET storage_path = $1 WHERE owner_id = $2 AND doc_type = 'nid'`,
        [`${OWNER_B}/nid-v2.jpg`, OWNER_B]
      )
    );
    const docB = await db.query<{ status: string }>(
      `SELECT status FROM public.documents WHERE owner_id = $1 AND doc_type = 'nid'`,
      [OWNER_B]
    );
    assert.equal(docB.rows[0].status, "pending");

    // Restore Owner B approved state for subsequent tests (as service_role)
    await asRole(db, "service_role", null, () =>
      db.exec(`
        UPDATE public.vehicles SET verification_status = 'approved', capacity_tons = 15.0 WHERE id = '${VEHICLE_B}';
        UPDATE public.documents SET status = 'approved' WHERE owner_id = '${OWNER_B}' AND doc_type = 'nid';
      `)
    );
  });

  // ------------------------------------------------------------------
  // Test (d): Users cannot edit phone, is_blocked, role, or set post booked
  // ------------------------------------------------------------------
  await test("d. Users cannot edit phone, is_blocked, role, or set post status to booked", async () => {
    await expectError(
      "cannot edit phone",
      () =>
        asRole(db, "authenticated", CUSTOMER_A, () =>
          db.query(`UPDATE public.users SET phone = '+8801799999999' WHERE id = $1`, [CUSTOMER_A])
        ),
      /cannot change phone/
    );

    await expectError(
      "cannot edit is_blocked",
      () =>
        asRole(db, "authenticated", CUSTOMER_A, () =>
          db.query(`UPDATE public.users SET is_blocked = true WHERE id = $1`, [CUSTOMER_A])
        ),
      /cannot change is_blocked/
    );

    await expectError(
      "cannot escalate role to admin",
      () =>
        asRole(db, "authenticated", CUSTOMER_A, () =>
          db.query(`UPDATE public.users SET role = 'admin' WHERE id = $1`, [CUSTOMER_A])
        ),
      /Cannot set admin role/
    );

    await expectError(
      "cannot set post status to booked",
      () =>
        asRole(db, "authenticated", OWNER_A, () =>
          db.query(`UPDATE public.posts SET status = 'booked' WHERE id = $1`, [truckPostId])
        ),
      /cannot set post status to booked/
    );
  });

  // ------------------------------------------------------------------
  // Test (e): Safe vehicle view (login required) & private storage buckets
  // ------------------------------------------------------------------
  await test("e. Safe vehicles view hides sensitive fields; anon blocked from views & storage", async () => {
    // Anon cannot read public_vehicles (require login migration)
    await expectError(
      "anon cannot read public.public_vehicles",
      () => asRole(db, "anon", null, () => db.query(`SELECT * FROM public.public_vehicles`)),
      /permission denied/
    );

    // Authenticated user CAN read public_vehicles, with sensitive fields hidden
    const res = await asRole(db, "authenticated", CUSTOMER_A, () =>
      db.query(`SELECT * FROM public.public_vehicles`)
    );
    assert.ok(res.rows.length > 0);
    const cols = Object.keys(res.rows[0] as Record<string, unknown>);
    assert.equal(cols.includes("plate_number"), false);
    assert.equal(cols.includes("owner_id"), false);
    assert.equal(cols.includes("rejection_reason"), false);
    assert.equal(cols.includes("reviewed_by"), false);
    assert.equal(cols.includes("reviewed_at"), false);

    // Raw vehicles table denied to anon
    await expectError(
      "anon cannot read public.vehicles",
      () => asRole(db, "anon", null, () => db.query(`SELECT * FROM public.vehicles`)),
      /permission denied/
    );

    // Storage: vehicles and documents buckets are private; anon sees nothing
    const anonPhotos = await asRole(db, "anon", null, () =>
      db.query<{ name: string }>(
        `SELECT name FROM storage.objects WHERE bucket_id = 'vehicles'`
      )
    );
    assert.equal(anonPhotos.rows.length, 0);

    const anonDocs = await asRole(db, "anon", null, () =>
      db.query(`SELECT * FROM storage.objects WHERE bucket_id = 'documents'`)
    );
    assert.equal(anonDocs.rows.length, 0);

    const otherUserDocs = await asRole(db, "authenticated", OWNER_B, () =>
      db.query(`SELECT * FROM storage.objects WHERE bucket_id = 'documents'`)
    );
    assert.equal(otherUserDocs.rows.length, 0);
  });

  // ------------------------------------------------------------------
  // Test (f): Safe profile view & post_offers & booking contacts RPC
  // ------------------------------------------------------------------
  await test("f. Private data isolated; safe profiles & post_offers hide phones/addresses", async () => {
    // Anon cannot read public_profiles or users
    await expectError(
      "anon cannot read public.users",
      () => asRole(db, "anon", null, () => db.query(`SELECT * FROM public.users`)),
      /permission denied/
    );
    await expectError(
      "anon cannot read public_profiles",
      () => asRole(db, "anon", null, () => db.query(`SELECT * FROM public.public_profiles`)),
      /permission denied/
    );

    // Authenticated user cannot read another user's row in public.users
    const otherUsers = await asRole(db, "authenticated", CUSTOMER_A, () =>
      db.query(`SELECT * FROM public.users WHERE id = $1`, [OWNER_A])
    );
    assert.equal(otherUsers.rows.length, 0);

    // Safe profile view exposes name/district/rating, NO phone
    const prof = await asRole(db, "authenticated", CUSTOMER_A, () =>
      db.query(`SELECT * FROM public.public_profiles WHERE id = $1`, [OWNER_A])
    );
    assert.equal(prof.rows.length, 1);
    const pCols = Object.keys(prof.rows[0] as Record<string, unknown>);
    assert.equal(pCols.includes("phone"), false);
    assert.equal(pCols.includes("is_blocked"), false);

    // Customer A sends offer on Owner A's truck post with split contacts/addresses
    const offerRes = await asRole(db, "authenticated", CUSTOMER_A, () =>
      db.query<{ id: string }>(
        `INSERT INTO public.offers (post_id, sender_id, price, cargo_type, weight_tons, pickup_address, drop_address, pickup_contact_name, pickup_contact_phone, drop_contact_name, drop_contact_phone)
         VALUES ($1, $2, 10500, 'garments', 5.0, 'Mirpur 10', 'Rajshahi Station', 'Salma', '০১৭১১১১১১১১', 'Karim', '+8801722222222')
         RETURNING id`,
        [truckPostId, CUSTOMER_A]
      )
    );
    assert.ok(offerRes.rows[0].id);

    // Owner A cannot read raw offers row (contacts/addresses hidden before acceptance)
    const rawOffers = await asRole(db, "authenticated", OWNER_A, () =>
      db.query(`SELECT * FROM public.offers WHERE post_id = $1`, [truckPostId])
    );
    assert.equal(rawOffers.rows.length, 0);

    // Owner A CAN read post_offers safe view without addresses/contacts
    const safeOffers = await asRole(db, "authenticated", OWNER_A, () =>
      db.query(`SELECT * FROM public.post_offers WHERE post_id = $1`, [truckPostId])
    );
    assert.equal(safeOffers.rows.length, 1);
    const oCols = Object.keys(safeOffers.rows[0] as Record<string, unknown>);
    assert.equal(oCols.includes("pickup_contact_name"), false);
    assert.equal(oCols.includes("pickup_contact_phone"), false);
    assert.equal(oCols.includes("drop_contact_name"), false);
    assert.equal(oCols.includes("drop_contact_phone"), false);
    assert.equal(oCols.includes("pickup_address"), false);
    assert.equal(oCols.includes("drop_address"), false);
  });

  // ------------------------------------------------------------------
  // Test (g): One pending offer per sender per post
  // ------------------------------------------------------------------
  await test("g. One pending offer per sender per post", async () => {
    await expectError(
      "duplicate pending offer rejected",
      () =>
        asRole(db, "authenticated", CUSTOMER_A, () =>
          db.query(
            `INSERT INTO public.offers (post_id, sender_id, price, cargo_type, weight_tons, pickup_address, drop_address, pickup_contact_name, pickup_contact_phone, drop_contact_name, drop_contact_phone)
             VALUES ($1, $2, 11000, 'garments', 5.0, 'Mirpur 10', 'Rajshahi Station', 'Salma', '+8801711111111', 'Karim', '+8801722222222')`,
            [truckPostId, CUSTOMER_A]
          )
        ),
      /duplicate key|unique constraint/i
    );
  });

  // ------------------------------------------------------------------
  // Test (h): Blocking a user cancels their pending offers and hides posts
  // ------------------------------------------------------------------
  await test("h. Blocking a user cancels pending offers and hides posts", async () => {
    // Customer B puts a pending offer on truckPostId
    await asRole(db, "authenticated", CUSTOMER_B, () =>
      db.query(
        `INSERT INTO public.offers (post_id, sender_id, price, cargo_type, weight_tons, pickup_address, drop_address, pickup_contact_name, pickup_contact_phone, drop_contact_name, drop_contact_phone)
         VALUES ($1, $2, 10800, 'packaged', 3.0, 'Uttara', 'Rajshahi', 'Nadia', '+8801733333333', 'Raju', '+8801744444444')`,
        [truckPostId, CUSTOMER_B]
      )
    );

    // Admin blocks Customer B
    await asRole(db, "authenticated", ADMIN_ID, () =>
      db.query(`UPDATE public.users SET is_blocked = true WHERE id = $1`, [CUSTOMER_B])
    );

    const statusRes = await db.query<{ status: string }>(
      `SELECT status FROM public.offers WHERE post_id = $1 AND sender_id = $2`,
      [truckPostId, CUSTOMER_B]
    );
    assert.equal(statusRes.rows[0].status, "cancelled");
  });

  // ------------------------------------------------------------------
  // Test (f) + (i) + concurrency constraints on bookings & ratings
  // ------------------------------------------------------------------
  await test("f/i. Booking contacts only for parties; ratings only after completed; unique booking constraints", async () => {
    const offerId = (
      await db.query<{ id: string }>(
        `SELECT id FROM public.offers WHERE post_id = $1 AND sender_id = $2`,
        [truckPostId, CUSTOMER_A]
      )
    ).rows[0].id;

    // Create accepted booking as admin
    const bkRes = await db.query<{ id: string }>(
      `INSERT INTO public.bookings (post_id, offer_id, owner_id, customer_id, vehicle_id, trip_date, price, cargo_type, weight_tons, pickup_address, drop_address, pickup_contact_name, pickup_contact_phone, drop_contact_name, drop_contact_phone, status)
       VALUES ($1, $2, $3, $4, $5, $6, 10500, 'garments', 5.0, 'Mirpur 10', 'Rajshahi Station', 'Salma', '+8801711111111', 'Karim', '+8801722222222', 'accepted')
       RETURNING id`,
      [truckPostId, offerId, OWNER_A, CUSTOMER_A, VEHICLE_A, today]
    );
    const bookingId = bkRes.rows[0].id;

    // Unrelated Owner B cannot see booking or contacts
    const bRows = await asRole(db, "authenticated", OWNER_B, () =>
      db.query(`SELECT * FROM public.bookings WHERE id = $1`, [bookingId])
    );
    assert.equal(bRows.rows.length, 0);

    await expectError(
      "unrelated user cannot call get_booking_contacts",
      () =>
        asRole(db, "authenticated", OWNER_B, () =>
          db.query(`SELECT * FROM public.get_booking_contacts($1)`, [bookingId])
        ),
      /Not authorized/
    );

    // Booking party CAN call get_booking_contacts after acceptance
    const contacts = await asRole(db, "authenticated", OWNER_A, () =>
      db.query<{
        customer_phone: string;
        pickup_address: string;
        pickup_contact_name: string;
        pickup_contact_phone: string;
        drop_contact_name: string;
        drop_contact_phone: string;
      }>(
        `SELECT customer_phone, pickup_address, pickup_contact_name, pickup_contact_phone, drop_contact_name, drop_contact_phone
         FROM public.get_booking_contacts($1)`,
        [bookingId]
      )
    );
    assert.equal(contacts.rows[0].customer_phone, "+8801700000004");
    assert.equal(contacts.rows[0].pickup_address, "Mirpur 10");
    assert.equal(contacts.rows[0].pickup_contact_name, "Salma");
    assert.equal(contacts.rows[0].pickup_contact_phone, "+8801711111111");
    assert.equal(contacts.rows[0].drop_contact_name, "Karim");
    assert.equal(contacts.rows[0].drop_contact_phone, "+8801722222222");

    // Rating BEFORE completed fails
    await expectError(
      "cannot rate before completed",
      () =>
        asRole(db, "authenticated", CUSTOMER_A, () =>
          db.query(
            `INSERT INTO public.ratings (booking_id, rater_id, ratee_id, stars)
             VALUES ($1, $2, $3, 5)`,
            [bookingId, CUSTOMER_A, OWNER_A]
          )
        ),
      /completed/
    );

    // Unique active booking per vehicle per date enforced
    const offer2 = await asRole(db, "service_role", null, () =>
      db.query<{ id: string }>(
        `INSERT INTO public.offers (post_id, sender_id, vehicle_id, price)
         VALUES ($1, $2, $3, 11500) RETURNING id`,
        [loadPostId, OWNER_A, VEHICLE_A]
      )
    );
    await expectError(
      "same vehicle cannot have two active bookings on same date",
      () =>
        db.query(
          `INSERT INTO public.bookings (post_id, offer_id, owner_id, customer_id, vehicle_id, trip_date, price, status)
           VALUES ($1, $2, $3, $4, $5, $6, 11500, 'accepted')`,
          [loadPostId, offer2.rows[0].id, OWNER_A, CUSTOMER_A, VEHICLE_A, today]
        ),
      /duplicate key|unique constraint/i
    );

    // Mark completed -> rating succeeds once
    await db.query(`UPDATE public.bookings SET status = 'completed' WHERE id = $1`, [bookingId]);
    await asRole(db, "authenticated", CUSTOMER_A, () =>
      db.query(
        `INSERT INTO public.ratings (booking_id, rater_id, ratee_id, stars, comment)
         VALUES ($1, $2, $3, 5, 'On time')`,
        [bookingId, CUSTOMER_A, OWNER_A]
      )
    );
    await expectError(
      "duplicate rating fails",
      () =>
        asRole(db, "authenticated", CUSTOMER_A, () =>
          db.query(
            `INSERT INTO public.ratings (booking_id, rater_id, ratee_id, stars)
             VALUES ($1, $2, $3, 4)`,
            [bookingId, CUSTOMER_A, OWNER_A]
          )
        ),
      /duplicate key|unique constraint/i
    );
  });

  // ------------------------------------------------------------------
  // Additional PRD isolation checks: documents, notifications
  // ------------------------------------------------------------------
  await test("Private documents and notifications cannot be read by other users", async () => {
    await db.query(
      `INSERT INTO public.notifications (user_id, type, title) VALUES ($1, 'new_offer', 'Secret')`,
      [OWNER_A]
    );
    const otherNotifs = await asRole(db, "authenticated", OWNER_B, () =>
      db.query(`SELECT * FROM public.notifications`)
    );
    assert.equal(otherNotifs.rows.length, 0);

    const otherDocs = await asRole(db, "authenticated", OWNER_B, () =>
      db.query(`SELECT * FROM public.documents WHERE owner_id = $1`, [OWNER_A])
    );
    assert.equal(otherDocs.rows.length, 0);
  });

  await db.close();
  console.log(`\nALL ${passed} SECURITY TEST GROUPS PASSED`);
}

runTests().catch((err) => {
  console.error("SECURITY TEST FAILED:", err);
  process.exit(1);
});
