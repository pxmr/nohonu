-- Normalize and deduplicate before enforcing global uniqueness.
UPDATE "CustomDomain" SET "domain" = lower("domain");
DELETE FROM "CustomDomain"
WHERE "id" NOT IN (SELECT MIN("id") FROM "CustomDomain" GROUP BY "domain");
CREATE UNIQUE INDEX "CustomDomain_domain_key" ON "CustomDomain"("domain");

UPDATE "Site" SET "subdomain" = lower("subdomain") WHERE "subdomain" IS NOT NULL;
UPDATE "Site"
SET "subdomain" = NULL
WHERE "subdomain" IS NOT NULL
  AND "rowid" NOT IN (
    SELECT MIN("rowid") FROM "Site" WHERE "subdomain" IS NOT NULL GROUP BY "subdomain"
  );
CREATE UNIQUE INDEX "Site_subdomain_key" ON "Site"("subdomain");
