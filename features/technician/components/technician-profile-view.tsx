"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Award, LogOut, User, Wrench } from "lucide-react";
import {
  buildCategoryLookup,
  resolveServiceCategoryName,
  useActiveServiceCategories,
} from "@/shared/api/service-categories";
import { createSupabaseBrowserClient } from "@/shared/lib/supabase/client";
import { technicianClientApi } from "@/features/technician/api/technician.http";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { Skeleton } from "@/shared/ui/skeleton";

export function TechnicianProfileView({
  email,
}: {
  email: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();

  async function handleSignOut() {
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore if already signed out
    }
    queryClient.clear();
    router.push("/login");
    router.refresh();
  }
  const { data: profile, isLoading: profLoading } = useQuery({
    queryKey: ["technician-profile"],
    queryFn: () => technicianClientApi.getProfile(),
  });

  const { data: credentials = [], isLoading: credLoading } = useQuery({
    queryKey: ["technician-credentials"],
    queryFn: () => technicianClientApi.listCredentials(),
  });

  const { data: categories = [] } = useActiveServiceCategories();
  const categoryLookup = React.useMemo(
    () => buildCategoryLookup(categories),
    [categories]
  );

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col gap-4 py-5">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <User className="size-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-semibold">
                {profile?.fullName || email || "Kỹ thuật viên HomeCare"}
              </p>
              <p className="text-xs text-muted-foreground">{email}</p>
            </div>
          </div>
          {profLoading ? (
            <Skeleton className="h-6 w-48" />
          ) : profile ? (
            <div className="flex flex-wrap gap-2 text-xs">
              {profile.status ? <StatusBadge status={profile.status} /> : null}
              <Badge variant={profile.isOnline ? "success" : "secondary"}>
                {profile.isOnline ? "Đang trực tuyến" : "Ngoại tuyến"}
              </Badge>
              {typeof profile.experienceYears === "number" ? (
                <Badge variant="outline">{profile.experienceYears} năm kinh nghiệm</Badge>
              ) : null}
            </div>
          ) : null}

          {profile?.specialties && profile.specialties.length > 0 ? (
            <div className="border-t border-border-subtle pt-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Wrench className="size-3.5 text-primary-text" aria-hidden="true" />
                Chuyên môn đăng ký
              </p>
              <div className="flex flex-wrap gap-1.5">
                {profile.specialties.map((code) => (
                  <Badge key={code} variant="secondary" className="text-xs">
                    {resolveServiceCategoryName(code, categoryLookup)}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Award className="size-4 text-primary-text" aria-hidden="true" />
            Chứng chỉ & năng lực ({credentials.length})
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
      <Card>
        <CardContent className="flex items-center justify-between gap-3 py-4">
          <span className="text-xs text-muted-foreground">Phiên đăng nhập kỹ thuật viên</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleSignOut}
            className="gap-1.5 text-destructive-text hover:text-destructive-text"
          >
            <LogOut className="size-3.5" aria-hidden="true" />
            Đăng xuất
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
