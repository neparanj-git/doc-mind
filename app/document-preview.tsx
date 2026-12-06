import { FileText } from "lucide-react";

export function DocumentPreview() {
  return (
    <div className="doc-preview" aria-hidden="true">
      <div className="doc-preview-paper">
        <div className="doc-preview-file">
          <FileText size={24} strokeWidth={1.65} />
          <span>PDF</span>
        </div>
        <div className="doc-preview-lines">
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
}
