/** Districts and their schools (docs/tiers-plan.md): one level only. */

/** SQL: the ids of organization `organization` and, for a district, of its schools. */
export const within = (organization: string) =>
  `(SELECT id FROM organizations WHERE id = ${organization} OR district_id = ${organization})`;

/** SQL: license `l` is one of the organization `organization`, or of its district. */
export const licenseOf = (organization: string) => `l.organization_id IN
  (${organization}, (SELECT district_id FROM organizations WHERE id = ${organization}))`;
