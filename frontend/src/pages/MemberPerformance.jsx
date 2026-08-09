import AppShell from '../components/layout/AppShell';
import MemberPerformanceWidget from '../components/dashboard/MemberPerformanceWidget';
import useResolvedOrgId from '../hooks/useResolvedOrgId';
import useProjects from '../hooks/useProjects';

export default function MemberPerformance() {
  const { orgId } = useResolvedOrgId();
  const { projects } = useProjects();

  return (
    <AppShell>
      <div className="w-full px-4 py-8 sm:px-6 lg:px-8 space-y-8 select-none">
        {/* Header */}
        <div className="border-b border-border pb-6">
          <h1 className="text-2xl font-extrabold tracking-tight text-text-heading">Performa & Produktivitas Tim</h1>
          <p className="text-sm text-text-muted mt-1">
            Pantau tingkat penyelesaian tugas, grafik komparasi beban kerja, dan efisiensi kerja tim di organisasi Anda.
          </p>
        </div>

        {/* Full Performance Analytics Widget */}
        {Boolean(orgId) && (
          <MemberPerformanceWidget orgId={orgId} projects={projects} />
        )}
      </div>
    </AppShell>
  );
}
