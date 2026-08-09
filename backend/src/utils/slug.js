/**
 * Pure helper: turn an organization name into a lowercase, dash-separated
 * slug candidate. Does NOT check uniqueness (that requires a DB call and
 * lives in services/organizations.service.js, per CLAUDE.md's rule that
 * utils/ are pure helpers).
 * @param {string} name
 * @returns {string}
 */
export function slugify(name) {
  const slug = name
    .toString()
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug || 'org';
}

export default slugify;
