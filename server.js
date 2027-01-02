import express from "express";
import fs from "fs";
import { GoogleGenAI } from "@google/genai";

const app = express();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
app.use(express.json({ limit: "8mb" }));
app.use(express.static("public"));

async function generate(contents, config) {
  const models = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
  for (const model of models) {
    try {
      return await ai.models.generateContent({ model, contents, config });
    } catch (err) {
      console.log(model, "failed:", err.status);
      if (model === models.at(-1)) throw err;
    }
  }
}

async function embed(texts) {
  const r = await ai.models.embedContent({ model: "gemini-embedding-001", contents: texts });
  return r.embeddings.map(e => e.values);
}

async function makeStore(chunks) {
  const vectors = await embed(chunks);
  return chunks.map((text, i) => ({ text, vector: vectors[i] }));
}

function similarity(a, b) {
  let dot = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]; x += a[i] ** 2; y += b[i] ** 2;
  }
  return dot / Math.sqrt(x * y);
}

const defaultChunks = fs.readFileSync("knowledge.txt", "utf8").split(/\r?\n\s*\r?\n/).filter(c => c.trim());
let defaultStore;
const uploads = new Map(); // each uploaded PDF gets its own id

// wraps every route so errors are handled in one place
const route = fn => async (req, res) => {
  try {
    if (req.body.docId && !uploads.has(req.body.docId)) {
      return res.status(400).json({ answer: "Please upload your PDF again." });
    }
    await fn(req, res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ answer: "Something went wrong. Please try again." });
  }
};

app.post("/upload", route(async (req, res) => {
  const result = await generate([
    { inlineData: { mimeType: "application/pdf", data: req.body.pdf } },
    { text: "Extract the study content of this PDF as plain text paragraphs." }
  ]);
  const chunks = (result.text.match(/[\s\S]{1,1200}(\s|$)/g) || []).slice(0, 60);
  const docId = crypto.randomUUID();
  uploads.set(docId, await makeStore(chunks));
  if (uploads.size > 20) uploads.delete(uploads.keys().next().value);
  res.json({ docId });
}));

app.post("/ask", route(async (req, res) => {
  const { question, marks, docId } = req.body;
  const store = docId ? uploads.get(docId) : (defaultStore ||= await makeStore(defaultChunks));
  const [qv] = await embed([question]);
  const best = [...store]
    .sort((a, b) => similarity(qv, b.vector) - similarity(qv, a.vector))
    .slice(0, 3);
  const result = await generate(
    `You are a study assistant. Always answer in English. Use the notes first. If the notes contain the answer, start with "📚 From your notes:". Otherwise answer from general knowledge and start with "🌐 From general knowledge:".\n\nNotes:\n${best.map(c => c.text).join("\n\n")}\n\nQuestion: ${question}\n\nWrite a ${marks}-mark exam answer. For 2 marks use 2-3 lines, for 10 marks explain in detail with points.`
  );
  res.json({ answer: result.text });
}));

app.post("/quiz", route(async (req, res) => {
  const { docId } = req.body;
  const chunks = docId ? uploads.get(docId).map(c => c.text) : defaultChunks;
  const notes = [...chunks].sort(() => Math.random() - 0.5).join("\n\n").slice(0, 12000);
  const result = await generate(
    `Make 5 multiple choice questions from these notes. Return a JSON array like [{"question":"","options":["","","",""],"answer":0}] where answer is the index of the correct option.\n\nNotes:\n${notes}`,
    { responseMimeType: "application/json" }
  );
  res.json({ quiz: JSON.parse(result.text) });
}));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`http://localhost:${PORT}`));