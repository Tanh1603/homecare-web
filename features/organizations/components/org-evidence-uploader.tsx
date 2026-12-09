"use client";

import { organizationsApi } from "@/features/organizations/api";
import {
  LEGAL_ENTITY_EVIDENCE_GUIDE,
  type LegalEntityType,
} from "@/features/organizations/contracts/organization";
import { FileUploader } from "@/shared/ui/file-uploader";

export function OrgEvidenceUploader({
  legalEntityType,
  organizationId,
  value,
  onChange,
  onUploadingChange,
  onAuthRequired,
  disabled,
  error,
}: {
  legalEntityType: LegalEntityType;
  organizationId?: string;
  value: string;
  onChange: (nextValue: string) => void;
  onUploadingChange?: (uploading: boolean) => void;
  onAuthRequired?: () => void;
  disabled?: boolean;
  error?: string;
}) {
  return (
    <FileUploader
      value={value}
      onChange={onChange}
      organizationId={organizationId}
      uploadFile={(file, options) =>
        organizationsApi.uploadEvidenceFile(file, legalEntityType, options)
      }
      hint={LEGAL_ENTITY_EVIDENCE_GUIDE[legalEntityType]}
      inputLabel="Chọn tài liệu chứng minh pháp lý"
      buttonLabel="Tải tài liệu lên"
      onUploadingChange={onUploadingChange}
      onAuthRequired={onAuthRequired}
      disabled={disabled}
      error={error}
    />
  );
}
