import { ArrowRight, FileText, MessageCircleMore, Upload } from "lucide-react";

const stages = [
  { title: "Upload", detail: "Add one or more PDFs.", Icon: Upload },
  { title: "Extract", detail: "DocMind reads the text and prepares it for search.", Icon: FileText },
  { title: "Answer", detail: "Ask a question and see the source passages.", Icon: MessageCircleMore },
];

export function ProcessOverview() {
  return (
    <section id="how-it-works" className="doc-flow" aria-labelledby="doc-flow-title">
      <h2 id="doc-flow-title">How DocMind works</h2>
      <ol className="doc-flow-stages" role="list">
        {stages.map(({ title, detail, Icon }, index) => (
          <li className="doc-stage" key={title}>
            <span className="doc-stage-icon"><Icon size={21} aria-hidden="true" strokeWidth={1.7} /></span>
            <div>
              <h3>{title}</h3>
              <p>{detail}</p>
            </div>
            {index < stages.length - 1 && <ArrowRight className="doc-stage-arrow" size={18} aria-hidden="true" />}
          </li>
        ))}
      </ol>
    </section>
  );
}
