import { FileText, MessageCircleMore, Upload } from "lucide-react";

const stages = [
  { title: "Upload", detail: "Add a PDF to your workspace.", Icon: Upload },
  { title: "Extract", detail: "DocMind reads the text in your PDF.", Icon: FileText },
  { title: "Answer", detail: "Ask a question about your document.", Icon: MessageCircleMore },
];

export function ProcessOverview() {
  return (
    <section id="how-it-works" className="doc-flow" aria-labelledby="doc-flow-title">
      <h2 id="doc-flow-title">How DocMind works</h2>
      <ol className="doc-flow-stages" role="list">
        {stages.map(({ title, detail, Icon }) => (
          <li className="doc-stage" key={title}>
            <Icon aria-hidden="true" strokeWidth={1.7} />
            <div>
              <h3>{title}</h3>
              <p>{detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
