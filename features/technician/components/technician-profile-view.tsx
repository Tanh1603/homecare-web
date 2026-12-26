"use client";

import { useQuery } from "@tanstack/react-query";
import { Award, User } from "lucide-react";
import { technicianClientApi } from "@/features/storefront/api/storefront.client";
import { Badge } from "@/shared/ui/badge";

export function TechnicianProfileView({ email }: { email: string }) {
  const { data: profile, isLoading: profLoading } = useQuery({
    queryKey: ["technician-profile"],
    queryFn: () => technicianClientApi.getProfile(),
  });

  const { data: credentials = [], isLoading: credLoading } = useQuery({
    queryKey: ["technician-credentials"],
    queryFn: () => technicianClientApi.listCredentials(),
  });

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-border bg-surface p-5">
        <div className="flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <User className="size-5" />
          </div>
          <div>
            <p className="font-semibold">{profile?.fullName || email || "Kỹ thuật viên HomeCare"}</p>
            <p className="text-xs text-muted-foreground">{email}</p>
          </div>
        </div>
        {profLoading ? (
          <p className="mt-3 text-sm text-muted-foreground">Đang tải hồ sơ…</p>
        ) : profile ? (
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            {profile.status ? <Badge variant="secondary">{profile.status}</Badge> : null}
            <Badge variant="outline">{profile.isOnline ? "Đang trực tuyến" : "Ngoại tuyến"}</Badge>
            {typeof profile.experienceYears === "number" ? (
              <Badge variant="outline">{profile.experienceYears} năm kinh nghiệm</Badge>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Award className="size-4 text-primary" />
          Chứng chỉ & năng lực
        </h2>
        {credLoading ? (
          <p className="mt-3 text-sm text-muted-foreground">Đang tải chứng chỉ…</p>
        ) : credentials.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Chưa có chứng chỉ nào được nộp.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {credentials.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                <span>{c.typeName || `Chứng chỉ #${c.id.slice(0, 8)}`}</span>
                <Badge variant="secondary">{c.status}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
