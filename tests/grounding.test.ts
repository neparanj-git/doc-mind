import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { answerFromContext } from "../lib/groq.ts";
import { NOT_FOUND, answerWithSources, selectPassages, type ChunkRow } from "../lib/grounding.ts";

const projectSheet = [{
  id: 1,
  label: "project.pdf · excerpt 1",
  text: "Project title: Solar Archive\nSupervisor: Lin Park\nStudents: Maya Rao and Leo Chen",
}];
const question = "What are the students’ names?";
const noAnswer = { answer: NOT_FOUND, evidence: [] };
const originalFetch = globalThis.fetch;
const originalKey = process.env.GROQ_API_KEY;

beforeEach(() => {
  process.env.GROQ_API_KEY = "test-key";
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.GROQ_API_KEY;
  else process.env.GROQ_API_KEY = originalKey;
});

function mockCompletions(...responses: object[]) {
  globalThis.fetch = async () => {
    assert.ok(responses.length, "The model was called unexpectedly");
    return Response.json({
      choices: [{ message: { content: JSON.stringify(responses.shift()) } }],
    });
  };
  return responses;
}

test("uses the student names and keeps the passage that establishes their role", async () => {
  const outstanding = mockCompletions(
    { answer: "Maya Rao and Leo Chen.", citations: [{ id: 1, quote: "Students: Maya Rao and Leo Chen" }] },
    { supported: true }
  );
  const result = await answerFromContext(question, projectSheet);
  assert.ok(result);
  assert.equal(result.answer, "Maya Rao and Leo Chen.");
  assert.deepEqual(result.evidence, [
    { source: "project.pdf · excerpt 1", quote: "Students: Maya Rao and Leo Chen" },
  ]);
  assert.match(answerWithSources(result.answer, result.evidence), /Source passages/);
  assert.equal(outstanding.length, 0);
});

test("rejects the project title even when the quoted title is real", async () => {
  const outstanding = mockCompletions(
    { answer: "Solar Archive", citations: [{ id: 1, quote: "Project title: Solar Archive" }] },
    { supported: false },
    { answer: NOT_FOUND, citations: [] }
  );
  assert.deepEqual(await answerFromContext(question, projectSheet), noAnswer);
  assert.equal(outstanding.length, 0);
});

test("rejects fabricated quotes and unknown passage IDs", async () => {
  mockCompletions(
    { answer: "Alex Rose", citations: [{ id: 1, quote: "Students: Alex Rose" }] },
    { answer: NOT_FOUND, citations: [] },
    { answer: "Maya Rao", citations: [{ id: 2, quote: "Students: Maya Rao" }] },
    { answer: NOT_FOUND, citations: [] }
  );
  assert.deepEqual(await answerFromContext(question, projectSheet), noAnswer);
  assert.deepEqual(await answerFromContext(question, projectSheet), noAnswer);
});

test("recovers the issuing company when the first answer only quotes the offer title", async () => {
  const offer = [{
    id: 1,
    label: "OfferLetter.pdf · excerpt 1",
    text: "INTERNSHIP OFFER\nDear Candidate,\nCapgemini is pleased to offer you an internship.\nStart date: 7 July 2026.",
  }];
  const outstanding = mockCompletions(
    { answer: "INTERNSHIP OFFER", citations: [{ id: 1, quote: "INTERNSHIP OFFER" }] },
    { supported: false },
    { answer: "Capgemini", citations: [{ id: 1, quote: "Capgemini is pleased to offer you an internship." }] },
    { supported: true },
  );
  assert.deepEqual(await answerFromContext("What is the name of the company?", offer), {
    answer: "Capgemini",
    evidence: [{ source: offer[0].label, quote: "Capgemini is pleased to offer you an internship." }],
  });
  assert.equal(outstanding.length, 0);
});

test("keeps the correct date after retrying an inexact quote from a report", async () => {
  const report = [{
    id: 1,
    label: "Water quality report.pdf · excerpt 1",
    text: "Field measurements began on 12 April 2024. The lab published its results on 19 June 2024.",
  }];
  const outstanding = mockCompletions(
    { answer: "12 April 2024", citations: [{ id: 1, quote: "Measurements started on 12 April 2024." }] },
    { answer: "12 April 2024", citations: [{ id: 1, quote: "Field measurements began on 12 April 2024." }] },
    { supported: true },
  );
  const result = await answerFromContext("When did the field measurements begin?", report);
  assert.equal(result?.answer, "12 April 2024");
  assert.equal(result?.evidence[0]?.quote, "Field measurements began on 12 April 2024.");
  assert.equal(outstanding.length, 0);
});

test("returns the exact missing response when a header is the only cited text", async () => {
  const passages = [{ id: 1, label: "Capgemini.pdf · excerpt 1", text: "INTERNSHIP OFFER\nStart date: 7 July 2026." }];
  const heading = { answer: "INTERNSHIP OFFER", citations: [{ id: 1, quote: "INTERNSHIP OFFER" }] };
  const outstanding = mockCompletions(heading, { supported: false }, heading, { supported: false });
  assert.deepEqual(await answerFromContext("What is the name of the company?", passages), noAnswer);
  assert.equal(outstanding.length, 0);
});

test("returns the exact missing response without sources", async () => {
  mockCompletions({ answer: NOT_FOUND, citations: [] });
  const result = await answerFromContext("What was the grant amount?", projectSheet);
  assert.deepEqual(result, noAnswer);
  assert.equal(answerWithSources(NOT_FOUND, []), "NOT FOUND IN DOCUMENT");
});

test("distinguishes a missing answer from unavailable or malformed model output", async () => {
  mockCompletions(
    { unexpected: "missing answer" },
    { answer: "Maya Rao", citations: [{ id: 1, quote: "Students: Maya Rao" }] },
    { supported: "true" }
  );
  assert.equal(await answerFromContext(question, projectSheet), null);
  assert.equal(await answerFromContext(question, projectSheet), null);
  delete process.env.GROQ_API_KEY;
  assert.equal(await answerFromContext(question, projectSheet), null);
});

test("retrieves a student roster beyond the old truncation boundary in a legacy chunk", () => {
  const chunks: ChunkRow[] = [
    { id: "first", document_id: "project", document_name: "project.pdf", chunk_index: 0,
      content: "Project title: Solar Archive\n" + "Project notes. ".repeat(900) + "\nStudents: Maya Rao and Leo Chen" },
    { id: "second", document_id: "project", document_name: "project.pdf", chunk_index: 1,
      content: "Other discussion. ".repeat(400) },
  ];
  const passages = selectPassages(chunks, question, ["second"]);
  assert.ok(passages.some(({ text }) => text.includes("Students: Maya Rao and Leo Chen")));
  assert.ok(passages.every(({ text }) => text.length <= 1600));
});

test("prioritizes a specific clause over repeated generic terms in a long PDF", () => {
  const chunks: ChunkRow[] = Array.from({ length: 30 }, (_, index) => ({
    id: String(index),
    document_id: "agreement",
    document_name: "agreement.pdf",
    chunk_index: index,
    content: index === 19
      ? "Termination requires 30 calendar days of written notice. " + "Standard conditions apply. ".repeat(49)
      : "Agreement terms and conditions. ".repeat(48),
  }));
  const passages = selectPassages(chunks, "What are the agreement terms for termination?", []);
  assert.ok(passages.some(({ text }) => text.includes("Termination requires 30 calendar days")));
});
