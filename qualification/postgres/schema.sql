-- Run as a dedicated migration administrator on a new database.
-- Login roles abp_a, abp_b and abp_audit must already exist with SCRAM passwords,
-- no superuser, no BYPASSRLS, no role inheritance, no database ownership.
BEGIN;
CREATE SCHEMA abp;
REVOKE ALL ON SCHEMA abp FROM PUBLIC;
GRANT USAGE ON SCHEMA abp TO abp_a,abp_b,abp_audit;
CREATE TABLE abp.receipts(
 tenant name NOT NULL DEFAULT current_user,
 receipt_id text NOT NULL CHECK(receipt_id ~ '^[0-9a-f]{48}$'),
 digest text NOT NULL CHECK(digest ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(tenant,receipt_id)
);
ALTER TABLE abp.receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE abp.receipts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_read ON abp.receipts FOR SELECT TO abp_a,abp_b USING(tenant=current_user);
CREATE POLICY tenant_insert ON abp.receipts FOR INSERT TO abp_a,abp_b WITH CHECK(tenant=current_user);
CREATE POLICY audit_read ON abp.receipts FOR SELECT TO abp_audit USING(true);
GRANT SELECT, INSERT(receipt_id,digest) ON abp.receipts TO abp_a,abp_b;
GRANT SELECT ON abp.receipts TO abp_audit;
REVOKE ALL ON abp.receipts FROM PUBLIC;
COMMIT;
