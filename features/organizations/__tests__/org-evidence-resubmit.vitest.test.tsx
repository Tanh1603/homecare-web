import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}
import { registerOrganizationSchema } from "@/features/organizations/contracts/organization";
import { OrgEvidenceUploader } from "@/features/organizations/components/org-evidence-uploader";
import { OrgResubmitForm } from "@/features/organizations/components/org-resubmit-form";
import { organizationsApi } from "@/features/organizations/api";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe("Organization evidence presign upload & resubmit", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("requires identityEvidenceRefs in registerOrganizationSchema", () => {
    const missing = registerOrganizationSchema.safeParse({
      name: "Dien Lanh Pro",
      type: "SERVICE",
      legalEntityType: "COMPANY",
      taxCode: "0109283746",
      phone: "0901234567",
      city: "TP. HCM",
      address: "123 Nguyen Trai",
      description: "Sua chua",
      identityEvidenceRefs: "",
    });
    expect(missing.success).toBe(false);

    const valid = registerOrganizationSchema.safeParse({
      name: "Dien Lanh Pro",
      type: "SERVICE",
      legalEntityType: "COMPANY",
      taxCode: "0109283746",
      phone: "0901234567",
      city: "TP. HCM",
      address: "123 Nguyen Trai",
      description: "Sua chua",
      identityEvidenceRefs: JSON.stringify([
        {
          documentType: "COMPANY",
          fileName: "dkkd.pdf",
          objectKey: "organizations/u1/dkkd.pdf",
          bucket: "organization-evidence",
        },
      ]),
    });
    expect(valid.success).toBe(true);
  });

  it("uploads file via presigned URL and updates value in OrgEvidenceUploader", async () => {
    const uploadSpy = vi
      .spyOn(organizationsApi, "uploadEvidenceFile")
      .mockResolvedValue({
        documentType: "COMPANY",
        fileName: "gpkd.pdf",
        objectKey: "organizations/u1/gpkd.pdf",
        bucket: "organization-evidence",
        contentType: "application/pdf",
      });

    const onChange = vi.fn();
    render(
      <OrgEvidenceUploader
        legalEntityType="COMPANY"
        value=""
        onChange={onChange}
      />
    );

    const input = screen.getByLabelText("Chọn tài liệu chứng minh pháp lý");
    const file = new File(["pdf-bytes"], "gpkd.pdf", {
      type: "application/pdf",
    });

    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(
        file,
        "COMPANY",
        expect.objectContaining({
          signal: expect.any(AbortSignal),
          onProgress: expect.any(Function),
        })
      );
      expect(onChange).toHaveBeenCalledTimes(1);
    });
    expect(onChange.mock.calls[0][0]).toContain("organizations/u1/gpkd.pdf");
  });

  it("shows each newly uploaded document in its own row with a local view link", async () => {
    const files = Array.from({ length: 6 }, (_, index) =>
      new File(["pdf-bytes"], `document-${index + 1}.pdf`, {
        type: "application/pdf",
      })
    );
    const createObjectURL = vi.fn((file: File) => `blob:http://localhost/${file.name}`);
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    });
    vi.spyOn(organizationsApi, "uploadEvidenceFile").mockImplementation(async (file) => ({
      documentType: "COMPANY",
      fileName: file.name,
      objectKey: `organizations/u1/${file.name}`,
      bucket: "organization-evidence",
      contentType: file.type,
    }));
    const onChange = vi.fn();
    function TestUploader() {
      const [value, setValue] = useState("");
      return (
        <OrgEvidenceUploader
          legalEntityType="COMPANY"
          value={value}
          onChange={(next) => {
            onChange(next);
            setValue(next);
          }}
        />
      );
    }
    const { unmount } = render(<TestUploader />);

    fireEvent.change(screen.getByLabelText("Chọn tài liệu chứng minh pháp lý"), {
      target: { files },
    });

    const list = await screen.findByRole("list");
    expect(list).toHaveClass("flex-col");
    expect(screen.getAllByRole("listitem")).toHaveLength(files.length);
    for (const file of files) {
      expect(screen.getByRole("link", { name: `Xem ${file.name}` })).toHaveAttribute(
        "href",
        `blob:http://localhost/${file.name}`
      );
    }
    expect(onChange.mock.lastCall?.[0]).not.toContain("blob:");

    fireEvent.click(screen.getByRole("button", { name: `Xóa tệp ${files[0].name}` }));
    expect(screen.getAllByRole("listitem")).toHaveLength(files.length - 1);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith(`blob:http://localhost/${files[0].name}`);

    unmount();
    expect(revokeObjectURL).toHaveBeenCalledTimes(files.length);
  });

  it("submits updated organization & evidence via OrgResubmitForm", async () => {
    const signedUrl = "https://storage.example.test/gpkd-moi.pdf?signature=123";
    const fetchEvidence = vi.fn().mockResolvedValue({
      json: async () => ({ success: true, data: { signedUrl } }),
    });
    const openFile = vi.fn();
    vi.stubGlobal("fetch", fetchEvidence);
    vi.stubGlobal("open", openFile);
    const resubmitSpy = vi
      .spyOn(organizationsApi, "resubmit")
      .mockResolvedValue({
        id: "org-1",
        name: "Dien Lanh Pro Updated",
        type: "SERVICE",
        legalEntityType: "COMPANY",
        status: "PENDING",
        phone: "0901234567",
        city: "TP. HCM",
        address: "123 Nguyen Trai",
        createdAt: "2026-11-23T00:00:00Z",
        updatedAt: "2026-11-23T00:00:00Z",
      });

    const existingRefs = JSON.stringify([
      {
        documentType: "COMPANY",
        fileName: "gpkd-moi.pdf",
        objectKey: "organizations/u1/gpkd-moi.pdf",
        bucket: "organization-evidence",
      },
    ]);

    renderWithQuery(
      <OrgResubmitForm
        organization={{
          id: "org-1",
          name: "Dien Lanh Pro",
          type: "SERVICE",
          legalEntityType: "COMPANY",
          status: "REJECTED",
          resubmitCount: 1,
          taxCode: "0109283746",
          phone: "0901234567",
          city: "TP. HCM",
          address: "123 Nguyen Trai",
          description: "Mo ta",
          identityEvidenceRefs: existingRefs,
          version: 2,
          createdAt: "2026-11-23T00:00:00Z",
          updatedAt: "2026-11-23T00:00:00Z",
        }}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Xem gpkd-moi.pdf" }));
    expect(fetchEvidence).toHaveBeenCalledWith(
      "/api/gateway/organizations/org-1/evidence/signed-url?objectKey=organizations%2Fu1%2Fgpkd-moi.pdf",
      { headers: { "x-homecare-scope": "personal" } }
    );
    await waitFor(() => {
      expect(openFile).toHaveBeenCalledWith(signedUrl, "_blank", "noopener,noreferrer");
    });

    fireEvent.change(screen.getByLabelText(/Tên tổ chức/i), {
      target: { value: "Dien Lanh Pro Updated" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Nộp lại hồ sơ" }));

    await waitFor(() => {
      expect(resubmitSpy).toHaveBeenCalledWith(
        "org-1",
        expect.objectContaining({
          name: "Dien Lanh Pro Updated",
          identityEvidenceRefs: existingRefs,
        }),
        2
      );
    });
  });

  it("clears old identityEvidenceRefs when legalEntityType changes in OrgResubmitForm", async () => {
    const existingRefs = JSON.stringify([
      {
        documentType: "COMPANY",
        fileName: "gpkd-cu.pdf",
        objectKey: "organizations/u1/gpkd-cu.pdf",
        bucket: "organization-evidence",
      },
    ]);

    renderWithQuery(
      <OrgResubmitForm
        organization={{
          id: "org-1",
          name: "Dien Lanh Pro",
          type: "SERVICE",
          legalEntityType: "COMPANY",
          status: "REJECTED",
          resubmitCount: 1,
          taxCode: "0109283746",
          phone: "0901234567",
          city: "TP. HCM",
          address: "123 Nguyen Trai",
          description: "Mo ta",
          identityEvidenceRefs: existingRefs,
          version: 2,
          createdAt: "2026-11-23T00:00:00Z",
          updatedAt: "2026-11-23T00:00:00Z",
        }}
      />
    );

    expect(screen.getByText("gpkd-cu.pdf")).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Loại hình pháp lý/i), {
      target: { value: "INDIVIDUAL" },
    });

    await waitFor(() => {
      expect(screen.queryByText("gpkd-cu.pdf")).toBeNull();
    });
  });
});
