"use client";

import { useQuery } from "@tanstack/react-query";
import { Award, User } from "lucide-react";
import { technicianClientApi } from "@/features/storefront/api/storefront.client";
import { Badge } from "@/shared/ui/badge";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { Skeleton } from "@/shared/ui/skeleton";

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
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col gap-4 py-5">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
              <User className="size-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-semibold">{profile?.fullName || email || "Kỹ thuật viên HomeCare"}</p>
              <p className="text-xs text-muted-foreground">{email}</p>
            </div>
          </div>
          {profLoading ? (
            <Skeleton className="h-6 w-48" />
          ) : profile ? (
            <div className="flex flex-wrap gap-2 text-xs">
              {profile.status ? <StatusBadge status={profile.status} /> : null}
              <Badge variant="outline">
                {profile.isOnline ? "Đang trực tuyến" : "Ngoại tuyến"}
              </Badge>
              {typeof profile.experienceYears === "number" ? (
                <Badge variant="outline">{profile.experienceYears} năm kinh nghiệm</Badge>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Award className="size-4 text-primary" aria-hidden="true" />
            Chứng chỉ & năng lực
          </CardTitle>
        </CardHeader>
        <CardContent>
          {credLoading ? (
            <Skeleton className="h-20 w-full rounded-lg" />
          ) : credentials.length === 0 ? (
            <EmptyState
              icon={Award}
              title="Chưa có chứng chỉ"
              description="Chứng chỉ hành nghề và bằng cấp đã nộp sẽ hiển thị tại đây."
            />
          ) : (
            <ul className="divide-y divide-border">
              {credentials.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span>{c.typeName || `Chứng chỉ #${c.id.slice(0, 8)}`}</span>
                  <StatusBadge status={c.status} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
