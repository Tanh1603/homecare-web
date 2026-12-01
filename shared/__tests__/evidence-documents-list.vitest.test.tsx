import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { EvidenceDocumentsList } from "@/shared/ui/evidence-documents-list";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("EvidenceDocumentsList", () => {
  it("keeps every legal document in a visible vertical list when there are many", () => {
    const documents = Array.from({ length: 6 }, (_, index) => ({
      documentType: `LEGAL_DOCUMENT_${index + 1}`,
      fileName: `legal-evidence-${index + 1}.pdf`,
      objectKey: `organizations/org-1/legal-evidence-${index + 1}.pdf`,
      bucket: "organization-evidence",
      contentType: "application/pdf",
    }));

    render(
      <EvidenceDocumentsList
        value={JSON.stringify(documents)}
        organizationId="org-1"
      />
    );

    const list = screen.getByRole("list", {
      name: "Danh sách tài liệu đã tải lên",
    });

    expect(list).toHaveClass("flex-col");
    expect(screen.getAllByRole("listitem")).toHaveLength(6);
    for (const document of documents) {
      expect(
        screen.getByRole("button", { name: `Xem ${document.fileName}` })
      ).toBeInTheDocument();
    }
  });

  it("resolves signed image preview URLs via mediaId when present and falls back to objectKey", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("mediaId=media-999")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { signedUrl: "https://cdn.example.com/by-media-id.png" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: { signedUrl: "https://cdn.example.com/by-legacy-key.png" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const docs = [
      {
        mediaId: "media-999",
        documentType: "COMPANY",
        fileName: "new-cert.png",
        objectKey: "org-legal/new-cert.png",
        bucket: "organization-evidence",
        contentType: "image/png",
      },
      {
        documentType: "COMPANY",
        fileName: "legacy-cert.png",
        objectKey: "organizations/org-1/legacy-cert.png",
        bucket: "organization-evidence",
        contentType: "image/png",
      },
    ];

    render(
      <EvidenceDocumentsList
        value={JSON.stringify(docs)}
        organizationId="org-1"
      />
    );

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/gateway/organizations/org-1/evidence/signed-url?mediaId=media-999",
        expect.any(Object)
      );
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/gateway/organizations/org-1/evidence/signed-url?objectKey=organizations%2Forg-1%2Flegacy-cert.png",
        expect.any(Object)
      );
    });
  });
});
