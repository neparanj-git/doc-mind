"use client";

import { ArrowUpToLine, Check, CircleAlert, FileText, ScanLine, X } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { uploadPdfs, type WorkspaceDocument } from "./upload-pdfs";

type UploadState =
  | { phase: "idle" }
  | { phase: "selected"; files: File[] }
  | { phase: "uploading"; files: File[]; percent: number | null }
  | { phase: "processing"; files: File[] }
  | { phase: "success"; count: number }
  | { phase: "error"; message: string };

type Props = {
  conversationId: string | null;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
  onUploaded: (documents: WorkspaceDocument[]) => void;
  onClose?: () => void;
};

export function DocumentUpload({ conversationId, disabled, onBusy, onUploaded, onClose }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const requestInFlight = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [state, setState] = useState<UploadState>({ phase: "idle" });
  const { phase } = state;
  const files = "files" in state ? state.files : [];
  const working = phase === "uploading" || phase === "processing";
  const canChoose = !disabled && !working;

  function chooseFiles(selection: FileList) {
    const incoming = Array.from(selection);
    if (!incoming.length || !canChoose) return;
    const invalid = incoming.some((file) => file.type !== "application/pdf" && (file.type || !/\.pdf$/i.test(file.name)));
    if (invalid) {
      setState({ phase: "error", message: "Choose PDF files with readable text. Other file types aren't supported.", });
      return;
    }
    const pdfs = incoming.map((file) => file.type
      ? file
      : new File([file], file.name, { type: "application/pdf", lastModified: file.lastModified }));
    setState({ phase: "selected", files: pdfs });
  }

  function dragEnter(event: DragEvent) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    dragDepth.current++;
    if (canChoose) setDragging(true);
  }

  function dragLeave(event: DragEvent) {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (!dragDepth.current) setDragging(false);
  }

  async function startUpload() {
    if (!files.length || disabled || requestInFlight.current) return;
    requestInFlight.current = true;
    onBusy(true);
    setState({ phase: "uploading", files, percent: null });

    try {
      const documents = await uploadPdfs(files, conversationId, (transfer) => setState({ ...transfer, files }));
      onUploaded(documents);
      setState({ phase: "success", count: documents.length });
    } catch (error) {
      setState({ phase: "error", message: (error as Error).message, });
    } finally {
      requestInFlight.current = false;
      onBusy(false);
    }
  }

  const title = phase === "selected" ? "Review your PDFs"
    : phase === "uploading" ? "Uploading PDFs"
    : phase === "processing" ? "Reading your PDFs"
    : phase === "success" ? (state.count === 1 ? "PDF ready" : `${state.count} PDFs ready`)
    : phase === "error" ? "Upload couldn’t complete"
    : dragging ? "Release to add your PDFs" : "Drag and drop PDFs here";

  return (
    <div
      id="pdf-upload"
      className="document-upload"
      data-phase={phase}
      data-dragging={dragging && canChoose}
      onDragEnter={dragEnter}
      onDragLeave={dragLeave}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = canChoose ? "copy" : "none";
      }}
      onDrop={(event) => {
        event.preventDefault();
        dragDepth.current = 0;
        setDragging(false);
        chooseFiles(event.dataTransfer.files);
      }}
    >
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        aria-label="Choose PDF files"
        multiple
        hidden
        onChange={(event) => {
          if (event.currentTarget.files) chooseFiles(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />

      {onClose && !working && (
        <button type="button" className="document-upload-close" aria-label="Close upload panel" onClick={onClose}>
          <X size={17} aria-hidden="true" />
        </button>
      )}

      <div className="document-upload-status" role={phase === "error" ? "alert" : "status"}>
        <span className="document-upload-icon" aria-hidden="true">
          {phase === "success" ? <Check /> : phase === "error" ? <CircleAlert /> : phase === "processing" ? <ScanLine /> : <FileText />}
        </span>
        <strong>{title}</strong>
        {phase === "idle" && <span>PDF files with readable text</span>}
        {phase === "processing" && <span>Extracting text and preparing it for search.</span>}
        {phase === "success" && <span>Ask a question below to get started.</span>}
        {phase === "error" && <span>{state.message}</span>}
      </div>

      {files.length > 0 && (
        <ul className="document-upload-files" aria-label="Selected PDFs">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`} title={file.name}>
              <FileText size={16} aria-hidden="true" />
              <span>{file.name}</span>
              {phase === "selected" && (
                <button type="button" disabled={!canChoose} aria-label={`Remove ${file.name}`} onClick={() => {
                  const remaining = files.filter((_, position) => position !== index);
                  setState(remaining.length ? { phase: "selected", files: remaining } : { phase: "idle" });
                }}>
                  <X size={15} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {working && (
        <div className="document-upload-progress">
          {phase === "uploading" && state.percent !== null && <span aria-hidden="true">{state.percent}%</span>}
          <progress
            aria-label={phase === "processing" ? "Preparing documents" : "File transfer progress"}
            max={100}
            value={phase === "uploading" ? state.percent ?? undefined : undefined}
          />
        </div>
      )}

      {canChoose && (
        <div className="document-upload-actions">
          <button
            type="button"
            className={phase === "selected" ? "workspace-secondary" : "workspace-primary"}
            onClick={() => input.current?.click()}
          >
            {phase !== "selected" && <ArrowUpToLine size={17} aria-hidden="true" />}
            {phase === "selected" ? "Change files" : phase === "success" ? "Add more PDFs" : "Choose PDFs"}
          </button>
          {phase === "selected" && (
            <button type="button" className="workspace-primary" onClick={startUpload}>
              <ArrowUpToLine size={17} aria-hidden="true" />
              Upload {files.length} {files.length === 1 ? "PDF" : "PDFs"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
