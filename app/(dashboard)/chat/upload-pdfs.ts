export type WorkspaceDocument = {
  id: string;
  name: string;
  size: number;
  pages?: number;
  uploadedAt?: string;
};

type Transfer = { phase: "uploading"; percent: number | null } | { phase: "processing" };

export function uploadPdfs(
  files: File[],
  conversationId: string | null,
  onTransfer: (transfer: Transfer) => void,
): Promise<WorkspaceDocument[]> {
  const form = new FormData();
  for (const file of files) form.append("files", file);
  if (conversationId) form.append("conversationId", conversationId);

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.upload.onprogress = ({ lengthComputable, loaded, total }) => {
      onTransfer({ phase: "uploading", percent: lengthComputable && total > 0 ? Math.floor(loaded / total * 100) : null });
    };
    // The server processes the PDF after receiving the body. Its response indicates readiness.
    request.upload.onload = () => onTransfer({ phase: "processing" });
    request.onerror = () => reject(new Error("The connection was interrupted. Check your connection and try again."));
    request.onload = () => {
      const data = request.response;
      if (request.status < 200 || request.status >= 300) {
        const message = request.status === 413
          ? "The upload is too large. Try a smaller PDF or upload fewer files at once."
          : data?.error || "Upload failed. Try again or choose a different PDF.";
        reject(new Error(message));
        return;
      }

      if (!Array.isArray(data?.uploaded) || data.uploaded.length !== files.length) {
        reject(new Error("DocMind couldn't confirm the upload. Check your documents before trying again."));
        return;
      }
      resolve(data.uploaded.map((item: { document: WorkspaceDocument }) => item.document));
    };
    request.open("POST", "/api/upload");
    request.responseType = "json";
    request.send(form);
  });
}
