import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import * as mediaUpload from "@/shared/api/media-upload";
import { FileUploader } from "@/shared/ui/file-uploader";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe("FileUploader lifecycle, partial failures, retry, and cancel", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("handles partial multi-file failure and retries only the failed file", async () => {
    let failSecondOnce = true;
    const uploadSpy = vi
      .spyOn(mediaUpload, "uploadMediaFile")
      .mockImplementation(async ({ file }) => {
        if (file.name === "fail.pdf" && failSecondOnce) {
          failSecondOnce = false;
          throw new Error("Tải tệp fail.pdf thất bại.");
        }
        return {
          mediaId: `media-${file.name}`,
          documentType: "COMPANY",
          fileName: file.name,
          objectKey: `orgs/${file.name}`,
          bucket: "organization-evidence",
          contentType: file.type,
        };
      });

    const uploadingStates: boolean[] = [];
    function Harness() {
      const [val, setVal] = React.useState("");
      return (
        <FileUploader
          value={val}
          onChange={setVal}
          purpose="ORG_LEGAL_EVIDENCE"
          documentType="COMPANY"
          onUploadingChange={(busy) => uploadingStates.push(busy)}
        />
      );
    }

    render(<Harness />);
    const input = screen.getByLabelText("Chọn tệp tải lên");
    const okFile = new File(["ok"], "ok.pdf", { type: "application/pdf" });
    const failFile = new File(["fail"], "fail.pdf", { type: "application/pdf" });

    fireEvent.change(input, { target: { files: [okFile, failFile] } });

    expect(
      await screen.findByRole("button", { name: "Xóa tệp ok.pdf" })
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Tải tệp fail.pdf thất bại.")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Thử lại fail.pdf" }));

    expect(
      await screen.findByRole("button", { name: "Xóa tệp fail.pdf" })
    ).toBeInTheDocument();
    expect(uploadSpy).toHaveBeenCalledTimes(3);
    expect(uploadingStates).toContain(true);
    expect(uploadingStates[uploadingStates.length - 1]).toBe(false);
  });

  it("aborts in-flight upload on cancel and revokes preview URL on unmount", async () => {
    const createObjectURL = vi.fn(
      (file: File) => `blob:http://localhost/${file.name}`
    );
    const revokeObjectURL = vi.fn();
    vi.stubGlobal(
      "URL",
      class extends URL {
        static createObjectURL = createObjectURL;
        static revokeObjectURL = revokeObjectURL;
      }
    );

    let capturedSignal: AbortSignal | undefined;
    vi.spyOn(mediaUpload, "uploadMediaFile").mockImplementation(
      ({ signal }) =>
        new Promise((_resolve, reject) => {
          capturedSignal = signal;
          signal?.addEventListener("abort", () => {
            const abortErr = new Error("Aborted");
            abortErr.name = "AbortError";
            reject(abortErr);
          });
        })
    );

    const { unmount } = render(
      <FileUploader
        value=""
        onChange={vi.fn()}
        purpose="CATALOG_PRODUCT_IMAGE"
      />
    );

    const file = new File(["img"], "photo.png", { type: "image/png" });
    fireEvent.change(screen.getByLabelText("Chọn tệp tải lên"), {
      target: { files: [file] },
    });

    const cancelBtn = await screen.findByRole("button", {
      name: "Hủy tải photo.png",
    });
    expect(createObjectURL).toHaveBeenCalledWith(file);
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(capturedSignal?.aborted).toBe(true);
      expect(revokeObjectURL).toHaveBeenCalledWith(
        "blob:http://localhost/photo.png"
      );
    });

    unmount();
  });

  it("cancels unattached session mediaId when removing uploaded file before submit", async () => {
    const cancelSpy = vi
      .spyOn(mediaUpload, "cancelMediaUpload")
      .mockResolvedValue();
    vi.spyOn(mediaUpload, "uploadMediaFile").mockResolvedValue({
      mediaId: "media-temp-1",
      documentType: "COMPANY",
      fileName: "temp.pdf",
      objectKey: "orgs/temp.pdf",
      bucket: "organization-evidence",
      contentType: "application/pdf",
    });

    function Harness() {
      const [val, setVal] = React.useState("");
      return (
        <FileUploader
          value={val}
          onChange={setVal}
          purpose="ORG_LEGAL_EVIDENCE"
          documentType="COMPANY"
        />
      );
    }

    render(<Harness />);
    const file = new File(["pdf"], "temp.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Chọn tệp tải lên"), {
      target: { files: [file] },
    });

    const removeBtn = await screen.findByRole("button", {
      name: "Xóa tệp temp.pdf",
    });
    fireEvent.click(removeBtn);

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalledWith(
        "media-temp-1",
        expect.objectContaining({ scope: "personal" })
      );
    });
  });
});
