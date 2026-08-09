/**
 * Skeleton loading block — PRD-SaaS-Project-Management.md §11 explicitly
 * calls for skeleton loading instead of a plain spinner while fetching data.
 */
export default function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-md bg-bg-subtle ${className}`} aria-hidden="true" />;
}
