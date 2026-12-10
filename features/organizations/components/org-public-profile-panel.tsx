"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, RotateCcw, ShieldCheck, Star } from "lucide-react";
import { toast } from "sonner";
import { organizationsApi } from "../api";
import type {
  OrganizationMemberRole,
  ProviderPublicProfileManage,
} from "../contracts/organization";
import {
  normalizeMediaUrl,
  parseUploadedMediaRefs,
  serializeUploadedMediaRefs,
} from "@/shared/api/media-upload";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { FileUploader } from "@/shared/ui/file-uploader";
import { FormField, FormSection } from "@/shared/ui/form-drawer";
import { Input } from "@/shared/ui/input";
import { Progress } from "@/shared/ui/progress";
import { Textarea } from "@/shared/ui/textarea";

const FIELD_LABELS: Record<string, string> = {
  logo: "Logo hiển thị",
  cover: "Ảnh bìa gian hàng",
  shortIntro: "Giới thiệu ngắn",
  detailedDescription: "Mô tả năng lực chi tiết",
  publicPhone: "Số điện thoại công khai",
};

function toMediaRefValue(
  mediaId: string | null | undefined,
  url: string | null | undefined,
  label: string,
  documentType: string
): string {
  if (!mediaId && !url) return "";
  return serializeUploadedMediaRefs([
    {
      mediaId: mediaId ?? undefined,
      documentType,
      fileName: label,
      objectKey: url ?? label,
      bucket: "public-catalog",
      publicUrl: url ?? undefined,
    },
  ]);
}

export function OrgPublicProfilePanel({
  organizationId,
  currentUserRole,
}: {
  organizationId: string;
  currentUserRole: OrganizationMemberRole;
}) {
  const canEdit =
    currentUserRole === "ORG_OWNER" ||
    currentUserRole === "ORG_ADMIN" ||
    currentUserRole === "OWNER" ||
    currentUserRole === "MANAGER";

  const {
    data: profile,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["org-public-profile", organizationId],
    queryFn: () => organizationsApi.getCurrentPublicProfile(organizationId),
  });

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Hồ sơ công khai (Marketplace)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="h-4 w-48 animate-pulse rounded bg-muted" />
          <div className="h-24 w-full animate-pulse rounded bg-muted" />
        </CardContent>
      </Card>
    );
  }

  if (isError || !profile) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Hồ sơ công khai (Marketplace)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Alert variant="destructive">
            <AlertDescription className="text-xs">
              {error instanceof Error ? error.message : "Không thể tải hồ sơ công khai của đơn vị."}
            </AlertDescription>
          </Alert>
          <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            Thử lại
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <OrgPublicProfileForm
      key={`${profile.id}:${profile.version ?? 0}`}
      organizationId={organizationId}
      canEdit={canEdit}
      profile={profile}
    />
  );
}

function OrgPublicProfileForm({
  organizationId,
  canEdit,
  profile,
}: {
  organizationId: string;
  canEdit: boolean;
  profile: ProviderPublicProfileManage;
}) {
  const queryClient = useQueryClient();

  const initialLogoValue = toMediaRefValue(
    profile.logoMediaId,
    profile.logoUrl,
    "Logo đơn vị",
    "PUBLIC_AVATAR"
  );
  const initialCoverValue = toMediaRefValue(
    profile.coverMediaId,
    profile.coverUrl,
    "Ảnh bìa đơn vị",
    "PUBLIC_IMAGE"
  );

  const [logoValue, setLogoValue] = React.useState(initialLogoValue);
  const [coverValue, setCoverValue] = React.useState(initialCoverValue);
  const [shortIntro, setShortIntro] = React.useState(profile.shortIntro ?? "");
  const [detailedDescription, setDetailedDescription] = React.useState(
    profile.detailedDescription ?? profile.description ?? ""
  );
  const [publicPhone, setPublicPhone] = React.useState(profile.publicPhone ?? "");
  const [publicEmail, setPublicEmail] = React.useState(profile.publicEmail ?? "");
  const [bufferPrep, setBufferPrep] = React.useState(
    profile.bufferPrepMinutes != null ? String(profile.bufferPrepMinutes) : ""
  );
  const [bufferTravel, setBufferTravel] = React.useState(
    profile.bufferTravelMinutes != null ? String(profile.bufferTravelMinutes) : ""
  );
  const [bufferCleanup, setBufferCleanup] = React.useState(
    profile.bufferCleanupMinutes != null ? String(profile.bufferCleanupMinutes) : ""
  );
  const [logoUploading, setLogoUploading] = React.useState(false);
  const [coverUploading, setCoverUploading] = React.useState(false);
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const syncFromProfile = React.useCallback((p: ProviderPublicProfileManage) => {
    setLogoValue(toMediaRefValue(p.logoMediaId, p.logoUrl, "Logo đơn vị", "PUBLIC_AVATAR"));
    setCoverValue(toMediaRefValue(p.coverMediaId, p.coverUrl, "Ảnh bìa đơn vị", "PUBLIC_IMAGE"));
    setShortIntro(p.shortIntro ?? "");
    setDetailedDescription(p.detailedDescription ?? p.description ?? "");
    setPublicPhone(p.publicPhone ?? "");
    setPublicEmail(p.publicEmail ?? "");
    setBufferPrep(p.bufferPrepMinutes != null ? String(p.bufferPrepMinutes) : "");
    setBufferTravel(p.bufferTravelMinutes != null ? String(p.bufferTravelMinutes) : "");
    setBufferCleanup(p.bufferCleanupMinutes != null ? String(p.bufferCleanupMinutes) : "");
    setFormError(null);
  }, []);

  const isDirty = Boolean(
    logoValue !== initialLogoValue ||
      coverValue !== initialCoverValue ||
      shortIntro !== (profile.shortIntro ?? "") ||
      detailedDescription !== (profile.detailedDescription ?? profile.description ?? "") ||
      publicPhone !== (profile.publicPhone ?? "") ||
      publicEmail !== (profile.publicEmail ?? "") ||
      bufferPrep !== (profile.bufferPrepMinutes != null ? String(profile.bufferPrepMinutes) : "") ||
      bufferTravel !== (profile.bufferTravelMinutes != null ? String(profile.bufferTravelMinutes) : "") ||
      bufferCleanup !== (profile.bufferCleanupMinutes != null ? String(profile.bufferCleanupMinutes) : "")
  );

  const parseBufferField = (raw: string, label: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    if (!Number.isInteger(n) || n < 0 || n > 180) {
      throw new Error(`${label} phải là số nguyên từ 0 đến 180 phút.`);
    }
    return n;
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const logoRef = parseUploadedMediaRefs(logoValue)[0];
      const coverRef = parseUploadedMediaRefs(coverValue)[0];
      const prepMinutes = parseBufferField(bufferPrep, "Thời gian chuẩn bị");
      const travelMinutes = parseBufferField(bufferTravel, "Thời gian di chuyển");
      const cleanupMinutes = parseBufferField(bufferCleanup, "Thời gian thu dọn");
      return organizationsApi.updatePublicProfile(
        organizationId,
        profile.id,
        {
          logoMediaId: logoRef?.mediaId ?? undefined,
          clearLogo: Boolean(profile.logoMediaId && !logoRef?.mediaId),
          coverMediaId: coverRef?.mediaId ?? undefined,
          clearCover: Boolean(profile.coverMediaId && !coverRef?.mediaId),
          shortIntro: shortIntro.trim(),
          detailedDescription: detailedDescription.trim(),
          publicPhone: publicPhone.trim(),
          publicEmail: publicEmail.trim(),
          bufferPrepMinutes: prepMinutes,
          bufferTravelMinutes: travelMinutes,
          bufferCleanupMinutes: cleanupMinutes,
        },
        profile.version
      );
    },
    onSuccess: () => {
      setFormError(null);
      toast.success("Đã cập nhật hồ sơ công khai trên sàn dịch vụ");
      void queryClient.invalidateQueries({ queryKey: ["org-public-profile", organizationId] });
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Không thể cập nhật hồ sơ công khai.";
      setFormError(msg);
      toast.error(msg);
    },
  });

  const parsedLogo = parseUploadedMediaRefs(logoValue)[0];
  const parsedCover = parseUploadedMediaRefs(coverValue)[0];
  const previewLogoUrl = parsedLogo?.publicUrl
    ? normalizeMediaUrl(parsedLogo.publicUrl)
    : profile.logoUrl
      ? normalizeMediaUrl(profile.logoUrl)
      : null;
  const previewCoverUrl = parsedCover?.publicUrl
    ? normalizeMediaUrl(parsedCover.publicUrl)
    : profile.coverUrl
      ? normalizeMediaUrl(profile.coverUrl)
      : null;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>Hồ sơ công khai (Marketplace)</CardTitle>
          {isDirty ? (
            <Badge variant="warning" className="hc-animate-error-in">
              Chưa lưu thay đổi
            </Badge>
          ) : null}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setPreviewOpen((prev) => !prev)}
        >
          {previewOpen ? (
            <>
              <EyeOff className="mr-1.5 h-3.5 w-3.5" />
              Ẩn xem trước
            </>
          ) : (
            <>
              <Eye className="mr-1.5 h-3.5 w-3.5" />
              Xem trước hồ sơ khách hàng
            </>
          )}
        </Button>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="rounded-lg border border-border bg-surface-secondary/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-foreground">
                Mức độ hoàn thiện hồ sơ công khai: {profile.completenessPercent}%
              </p>
              <p className="text-xs text-muted-foreground">
                {profile.publishedOfferingsCount} dịch vụ đang mở bán ·{" "}
                {profile.coverageAreasCount} khu vực phục vụ ·{" "}
                {profile.ratingAvg.toFixed(1)} sao ({profile.reviewCount} đánh giá)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={profile.identityVerified ? "success" : "secondary"}>
                <ShieldCheck className="mr-1 h-3 w-3" />
                {profile.identityVerified ? "Đã xác minh định danh" : "Chưa xác minh định danh"}
              </Badge>
              {profile.verifiedCategories.map((cat) => (
                <Badge key={cat.code} variant="outline">
                  Đạt chuẩn: {cat.name}
                </Badge>
              ))}
            </div>
          </div>
          <Progress value={profile.completenessPercent} />
          {profile.missingProfileFields.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              Còn thiếu:{" "}
              {profile.missingProfileFields
                .map((key) => FIELD_LABELS[key] ?? key)
                .join(", ")}
            </p>
          ) : null}
        </div>

        {previewOpen ? (
          <div
            aria-label="Xem trước hồ sơ nhà cung cấp"
            className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
          >
            <div className="relative h-32 w-full bg-muted">
              {previewCoverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewCoverUrl}
                  alt={`Ảnh bìa ${profile.name}`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                  Chưa có ảnh bìa công khai
                </div>
              )}
            </div>
            <div className="space-y-2 p-4">
              <div className="flex items-center gap-3">
                {previewLogoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewLogoUrl}
                    alt={`Logo ${profile.name}`}
                    className="h-12 w-12 rounded-full border border-border object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                    {profile.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="font-semibold text-foreground">{profile.name}</p>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Star className="h-3.5 w-3.5 text-amber-500" />
                    <span>{profile.ratingAvg.toFixed(1)}</span>
                    <span>• {profile.city}</span>
                    {publicPhone.trim() ? <span>• {publicPhone.trim()}</span> : null}
                  </p>
                </div>
              </div>
              {shortIntro.trim() ? (
                <p className="text-sm font-medium text-foreground">{shortIntro.trim()}</p>
              ) : null}
              {detailedDescription.trim() ? (
                <p className="whitespace-pre-line text-xs text-muted-foreground">
                  {detailedDescription.trim()}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {formError ? (
          <Alert variant="destructive">
            <AlertDescription className="text-xs">{formError}</AlertDescription>
          </Alert>
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!canEdit || logoUploading || coverUploading || saveMutation.isPending) return;
            saveMutation.mutate();
          }}
          className="space-y-5"
        >
          <FormSection
            title="Hình ảnh nhận diện"
            description="Logo và ảnh bìa hiển thị công khai với khách hàng (tự động gắn chính sách ảnh công khai)."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Logo đơn vị" htmlFor="provider-logo-upload">
                <FileUploader
                  value={logoValue}
                  onChange={setLogoValue}
                  purpose="PUBLIC_AVATAR"
                  scope="organization"
                  organizationId={organizationId}
                  documentType="PUBLIC_AVATAR"
                  multiple={false}
                  maxFiles={1}
                  maxSizeMb={3}
                  accept="image/jpeg,image/png,image/webp"
                  allowedMimeTypes={["image/jpeg", "image/png", "image/webp"]}
                  formatLabel="JPG, PNG, WEBP · Tối đa 3MB"
                  buttonLabel="Tải logo lên"
                  disabled={!canEdit || saveMutation.isPending}
                  onUploadingChange={setLogoUploading}
                />
              </FormField>
              <FormField label="Ảnh bìa gian hàng" htmlFor="provider-cover-upload">
                <FileUploader
                  value={coverValue}
                  onChange={setCoverValue}
                  purpose="PUBLIC_IMAGE"
                  scope="organization"
                  organizationId={organizationId}
                  documentType="PUBLIC_IMAGE"
                  multiple={false}
                  maxFiles={1}
                  maxSizeMb={5}
                  accept="image/jpeg,image/png,image/webp"
                  allowedMimeTypes={["image/jpeg", "image/png", "image/webp"]}
                  formatLabel="JPG, PNG, WEBP · Tối đa 5MB"
                  buttonLabel="Tải ảnh bìa lên"
                  disabled={!canEdit || saveMutation.isPending}
                  onUploadingChange={setCoverUploading}
                />
              </FormField>
            </div>
          </FormSection>

          <FormSection
            title="Giới thiệu & Liên hệ công khai"
            description="Tên pháp lý và thành phố vẫn đồng bộ từ Thông tin tổ chức ở trên; SĐT công khai chỉ hiển thị khi bạn nhập rõ tại đây."
          >
            <FormField
              label="Giới thiệu ngắn"
              htmlFor="provider-short-intro"
              hint="Tối đa 300 ký tự, hiển thị nổi bật dưới tên đơn vị."
            >
              <Input
                id="provider-short-intro"
                maxLength={300}
                value={shortIntro}
                disabled={!canEdit || saveMutation.isPending}
                onChange={(e) => setShortIntro(e.target.value)}
                placeholder="Ví dụ: Chuyên bảo trì điều hòa & điện lạnh dân dụng tại TP.HCM"
              />
            </FormField>

            <FormField
              label="Mô tả chi tiết năng lực"
              htmlFor="provider-detailed-description"
              hint="Tối đa 4000 ký tự."
            >
              <Textarea
                id="provider-detailed-description"
                rows={4}
                maxLength={4000}
                value={detailedDescription}
                disabled={!canEdit || saveMutation.isPending}
                onChange={(e) => setDetailedDescription(e.target.value)}
                placeholder="Kinh nghiệm, cam kết phục vụ, quy chuẩn an toàn..."
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Số điện thoại công khai"
                htmlFor="provider-public-phone"
                hint="Để trống nếu không muốn công khai hotline."
              >
                <Input
                  id="provider-public-phone"
                  maxLength={50}
                  value={publicPhone}
                  disabled={!canEdit || saveMutation.isPending}
                  onChange={(e) => setPublicPhone(e.target.value)}
                  placeholder="02838221100 hoặc 0901234567"
                />
              </FormField>
              <FormField label="Email liên hệ công khai" htmlFor="provider-public-email">
                <Input
                  id="provider-public-email"
                  type="email"
                  maxLength={255}
                  value={publicEmail}
                  disabled={!canEdit || saveMutation.isPending}
                  onChange={(e) => setPublicEmail(e.target.value)}
                  placeholder="hotro@donvi.vn"
                />
              </FormField>
            </div>
          </FormSection>

          <FormSection
            title="Thời gian đệm lịch hẹn (Buffer điều phối)"
            description="Khoảng nghỉ chuẩn bị, di chuyển và thu dọn giữa các ca liên tiếp. Để trống để áp dụng mặc định hệ thống (10 / 15 / 5 phút)."
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField
                label="Chuẩn bị (phút)"
                htmlFor="provider-buffer-prep"
                hint={`Đang áp dụng: ${profile.effectiveBufferPrepMinutes ?? 10} phút`}
              >
                <Input
                  id="provider-buffer-prep"
                  name="bufferPrepMinutes"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={180}
                  step={5}
                  value={bufferPrep}
                  disabled={!canEdit || saveMutation.isPending}
                  onChange={(e) => setBufferPrep(e.target.value)}
                  placeholder="Mặc định 10"
                />
              </FormField>
              <FormField
                label="Di chuyển (phút)"
                htmlFor="provider-buffer-travel"
                hint={`Đang áp dụng: ${profile.effectiveBufferTravelMinutes ?? 15} phút`}
              >
                <Input
                  id="provider-buffer-travel"
                  name="bufferTravelMinutes"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={180}
                  step={5}
                  value={bufferTravel}
                  disabled={!canEdit || saveMutation.isPending}
                  onChange={(e) => setBufferTravel(e.target.value)}
                  placeholder="Mặc định 15"
                />
              </FormField>
              <FormField
                label="Thu dọn (phút)"
                htmlFor="provider-buffer-cleanup"
                hint={`Đang áp dụng: ${profile.effectiveBufferCleanupMinutes ?? 5} phút`}
              >
                <Input
                  id="provider-buffer-cleanup"
                  name="bufferCleanupMinutes"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={180}
                  step={5}
                  value={bufferCleanup}
                  disabled={!canEdit || saveMutation.isPending}
                  onChange={(e) => setBufferCleanup(e.target.value)}
                  placeholder="Mặc định 5"
                />
              </FormField>
            </div>
          </FormSection>

          {canEdit ? (
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={!isDirty || saveMutation.isPending}
                onClick={() => syncFromProfile(profile)}
              >
                Hoàn tác
              </Button>
              <Button
                type="submit"
                loading={saveMutation.isPending}
                disabled={!isDirty || saveMutation.isPending || logoUploading || coverUploading}
              >
                {logoUploading || coverUploading ? "Đang tải ảnh..." : "Lưu hồ sơ công khai"}
              </Button>
            </div>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}
