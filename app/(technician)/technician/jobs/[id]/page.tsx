import Link from "next/link";
import { TechnicianJobDetailView } from "@/features/technician/components/technician-job-detail-view";

export default async function TechnicianJobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight">Chi tiết công việc</h1>
        <Link href="/technician" className="text-sm font-medium text-primary hover:underline">
          ← Danh sách
        </Link>
      </div>
      <TechnicianJobDetailView jobId={id} />
    </div>
  );
}
