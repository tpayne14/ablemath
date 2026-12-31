/**
 * Licenses, switched on by hand by the app's owner (the rules' license.grant), and read by an organization's admin
 * (license.manage). There is no payment here.
 */
import {
  parseDistrictOfSchool,
  parseNewDistrict,
  parseNewLicense,
  type LicenseBody,
  type LicensedOrganization,
  type LicenseTier,
  type OrganizationKind,
} from "../../../shared/license";
import { logLicense } from "../accessLog";
import { authorize, type AccessRequest } from "../access";
import { ApiError, json, type Route, type RouteContext } from "../app";
import { ownerEmails } from "../env";
import { requireAccess, requireUser } from "../http";
import { newId } from "../ids";
import { dropStrayCaseloads } from "../caseloads";
import { invitationBody, type InvitationRow } from "./invitations";
import { licenseState, licenseStates, type LicenseDays } from "../licenses";

const PER_ORGANIZATION = 100;
const ORGANIZATIONS_MAX = 1000;
const INVITATIONS_MAX = 1000;

interface Row extends LicenseDays {
  id: string;
  organization_id: string;
  note: string;
  tier: LicenseTier;
  source: LicenseBody["source"];
}

/** The tiers that fit each kind of organization; the first is what is meant when none is given. */
const TIERS: Record<OrganizationKind, readonly LicenseTier[]> = {
  individual: ["educator", "trial"],
  school: ["school"],
  district: ["district"],
};

/** The tier of a new or changed license, refused if it doesn't fit the organization. */
async function tierFor(db: D1Database, organizationId: string, wanted: LicenseTier | undefined): Promise<LicenseTier> {
  const kind = (await db
    .prepare("SELECT kind FROM organizations WHERE id = ?1")
    .bind(organizationId)
    .first<OrganizationKind>("kind"))!;
  if (wanted && !TIERS[kind].includes(wanted)) throw new ApiError("bad_request");
  return wanted ?? TIERS[kind][0]!;
}

const body = (row: Row, owner: boolean): LicenseBody => ({
  id: row.id,
  tier: row.tier,
  source: row.source,
  startsOn: row.starts_on,
  endsOn: row.ends_on,
  endedAt: row.ended_at,
  ...(owner && { note: row.note }),
});

const SELECT = "SELECT id, organization_id, starts_on, ends_on, ended_at, note, tier, source FROM licenses";

async function find(db: D1Database, organizationId: string, licenseId: string): Promise<Row> {
  const row = await db
    .prepare(`${SELECT} WHERE id = ?1 AND organization_id = ?2`)
    .bind(licenseId, organizationId)
    .first<Row>();
  if (!row) throw new ApiError("not_found");
  return row;
}

/** Whether the signed-in user may, without refusing them. */
async function may(context: RouteContext, userId: string, request: AccessRequest): Promise<boolean> {
  const actor = { kind: "user", userId } as const;
  return (await authorize(context.env.DB, actor, request, context.now, ownerEmails(context.env))).allowed;
}

/** The app's owner, for the organization in the path. */
async function granting(context: RouteContext): Promise<{ userId: string; organizationId: string }> {
  const userId = await requireUser(context);
  const organizationId = context.params.organizationId!;
  await requireAccess(context, { action: "license.grant", organizationId });
  return { userId, organizationId };
}

export const licenseRoutes: readonly Route[] = [
  {
    // A district, by the app's owner. Its admins are then invited to it, and its schools attached.
    method: "POST",
    path: "/api/licenses/districts",
    async handler(context) {
      await requireUser(context);
      const { name } = parseNewDistrict(context.body);
      await requireAccess(context, { action: "license.grant", organizationId: null });
      const id = newId();
      await context.env.DB.prepare(
        "INSERT INTO organizations (id, kind, name, created_at) VALUES (?1, 'district', ?2, ?3)",
      )
        .bind(id, name, context.now)
        .run();
      return json({ id, name, kind: "district" }, 201);
    },
  },
  {
    // Which district a school is under, or none.
    method: "PUT",
    path: "/api/organizations/:organizationId/district",
    async handler(context) {
      await requireUser(context);
      const { districtId } = parseDistrictOfSchool(context.body);
      const { organizationId } = await granting(context);
      const db = context.env.DB;
      const found = await db
        .prepare(
          `SELECT 1 AS found FROM organizations WHERE id = ?1 AND kind = 'school' AND (?2 IS NULL
             OR EXISTS (SELECT 1 FROM organizations WHERE id = ?2 AND kind = 'district'))`,
        )
        .bind(organizationId, districtId)
        .first();
      if (!found) throw new ApiError("not_found");
      await db.batch([
        db.prepare("UPDATE organizations SET district_id = ?2 WHERE id = ?1").bind(organizationId, districtId),
        // District people who case-managed its students from outside go with it.
        ...dropStrayCaseloads(db, null),
      ]);
      return json({ status: "ok" });
    },
  },
  {
    // Every organization and its licenses, so the owner can find the one to switch on.
    method: "GET",
    path: "/api/licenses",
    async handler(context) {
      await requireUser(context);
      await requireAccess(context, { action: "license.grant", organizationId: null });
      const { env, now } = context;
      const [organizations, licenses, invitations] = await env.DB.batch([
        env.DB.prepare(
          "SELECT id, name, kind, district_id AS districtId FROM organizations ORDER BY name, id LIMIT ?1",
        ).bind(ORGANIZATIONS_MAX),
        env.DB.prepare(`${SELECT} ORDER BY starts_on, made_at, id`),
        // Admins of schools and districts still to sign in: the owner invites the first of each.
        env.DB.prepare(
          `SELECT i.id, i.email, i.organization_id, i.is_admin, i.expires_at FROM invitations i
           JOIN organizations o ON o.id = i.organization_id AND o.kind IN ('school', 'district')
           WHERE i.is_admin = 1 AND i.accepted_at IS NULL AND i.withdrawn_at IS NULL AND i.expires_at > ?1
           ORDER BY i.created_at DESC, i.id LIMIT ?2`,
        ).bind(now, INVITATIONS_MAX),
      ]);
      const waiting = invitations!.results as unknown as InvitationRow[];
      const rows = licenses!.results as unknown as Row[];
      return json({
        organizations: (
          organizations!.results as unknown as Pick<LicensedOrganization, "id" | "name" | "kind" | "districtId">[]
        ).map((organization) => {
          // A school is covered by its district's licenses too.
          const counted = rows.filter(
            (l) => l.organization_id === organization.id || l.organization_id === organization.districtId,
          );
          const theirs = rows.filter((l) => l.organization_id === organization.id);
          return {
            ...organization,
            ...licenseState(counted, now),
            licenses: theirs.map((l) => body(l, true)),
            adminInvitations: waiting.filter((i) => i.organization_id === organization.id).map(invitationBody),
          };
        }),
      });
    },
  },
  {
    method: "GET",
    path: "/api/organizations/:organizationId/licenses",
    async handler(context) {
      const userId = await requireUser(context);
      const organizationId = context.params.organizationId!;
      const owner = await may(context, userId, { action: "license.grant", organizationId });
      if (!owner) await requireAccess(context, { action: "license.manage", organizationId });
      const { results } = await context.env.DB.prepare(
        `${SELECT} WHERE organization_id = ?1 ORDER BY starts_on, made_at, id`,
      )
        .bind(organizationId)
        .all<Row>();
      const state = (await licenseStates(context.env.DB, [organizationId], context.now)).get(organizationId)!;
      return json({ ...state, licenses: results.map((l) => body(l, owner)) });
    },
  },
  {
    method: "POST",
    path: "/api/organizations/:organizationId/licenses",
    async handler(context) {
      await requireUser(context);
      const wanted = parseNewLicense(context.body);
      const { userId, organizationId } = await granting(context);
      const { env, now } = context;
      const tier = await tierFor(env.DB, organizationId, wanted.tier);
      const id = newId();
      const insert = env.DB.prepare(
        `INSERT INTO licenses (id, organization_id, starts_on, ends_on, made_by, made_at, note, tier)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?9
         WHERE (SELECT COUNT(*) FROM licenses WHERE organization_id = ?2) < ?8`,
      ).bind(id, organizationId, wanted.startsOn, wanted.endsOn, userId, now, wanted.note, PER_ORGANIZATION, tier);
      const [made] = await env.DB.batch([insert, logLicense(env.DB, "license_on", id, userId, now)]);
      if (made!.meta.changes === 0) throw new ApiError("limit");
      return json(body(await find(env.DB, organizationId, id), true), 201);
    },
  },
  {
    // Its days or note. One that was ended stays ended: switch on a new one.
    method: "PATCH",
    path: "/api/organizations/:organizationId/licenses/:licenseId",
    async handler(context) {
      await requireUser(context);
      const wanted = parseNewLicense(context.body);
      const { userId, organizationId } = await granting(context);
      const { env, now } = context;
      const license = await find(env.DB, organizationId, context.params.licenseId!);
      const tier = wanted.tier ? await tierFor(env.DB, organizationId, wanted.tier) : license.tier;
      const [, saved] = await env.DB.batch([
        logLicense(env.DB, "license_change", license.id, userId, now),
        env.DB.prepare(
          `UPDATE licenses SET starts_on = ?2, ends_on = ?3, note = ?4, tier = ?5
           WHERE id = ?1 AND ended_at IS NULL`,
        ).bind(license.id, wanted.startsOn, wanted.endsOn, wanted.note, tier),
      ]);
      if (saved!.meta.changes === 0) throw new ApiError("conflict");
      return json(body(await find(env.DB, organizationId, license.id), true));
    },
  },
  {
    // At once: from now its classes are read-only, unless another license covers them.
    method: "POST",
    path: "/api/organizations/:organizationId/licenses/:licenseId/end",
    async handler(context) {
      const { userId, organizationId } = await granting(context);
      const { env, now } = context;
      const license = await find(env.DB, organizationId, context.params.licenseId!);
      await env.DB.batch([
        logLicense(env.DB, "license_end", license.id, userId, now),
        env.DB.prepare("UPDATE licenses SET ended_at = COALESCE(ended_at, ?2) WHERE id = ?1").bind(license.id, now),
      ]);
      return json(body(await find(env.DB, organizationId, license.id), true));
    },
  },
];
