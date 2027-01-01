import express from "express";
import fs from "fs";
import { GoogleGenAI } from "@google/genai";

const app = express();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
app.use(express.json());
app.use(express.static("public"));

// convert text into numbers (embedding)
async function embed(text) {
  const r = await ai.models.embedContent({ model: "gemini-embedding-001", contents: text });
  return r.embeddings[0].values;
}

// how similar are two embeddings
function similarity(a, b) {
  let dot = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]; x += a[i] ** 2; y += b[i] ** 2;
  }
  return dot / Math.sqrt(x * y);
}

// split notes into paragraphs
const chunks = fs.readFileSync("knowledge.txt", "utf8").split(/\r?\n\s*\r?\n/).filter(c => c.trim());
let store;

// if one model is busy, try the next one
async function generate(prompt) {
  const models = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
  for (const model of models) {
    try {
      return await ai.models.generateContent({ model, contents: prompt });
    } catch (err) {
      console.log(model, "failed:", err.status);
      if (model === models.at(-1)) throw err;
    }
  }
}

app.post("/ask", async (req, res) => {
  try {
    if (!store) {
      const temp = [];
      for (const text of chunks) temp.push({ text, vector: await embed(text) });
      store = temp;
    }
    const qv = await embed(req.body.question);
    const best = [...store]
      .sort((a, b) => similarity(qv, b.vector) - similarity(qv, a.vector))
      .slice(0, 3);

    const result = await generate(
      `You are a study assistant. Always answer in English, even if the notes are in another language. Use the notes first. If the notes contain the answer, start with "📚 From your notes:". If they do not, answer from general knowledge and start with "🌐 From general knowledge:".\n\nNotes:\n${best.map(c => c.text).join("\n\n")}\n\nQuestion: ${req.body.question}\n\nWrite it as a ${req.body.marks}-mark exam answer. For 2 marks use 2-3 lines, for 10 marks explain in detail with points.`
    );
    res.json({ answer: result.text });
  } catch (err) {
    console.error(err);
    res.status(500).json({ answer: "Something went wrong. Please try again." });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`http://localhost:${PORT}`));