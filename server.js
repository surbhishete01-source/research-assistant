import express from "express";
import fs from "fs";
import { GoogleGenAI } from "@google/genai";

const app = express();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
app.use(express.json());
app.use(express.static("public"));

// text ko numbers (embedding) mein badlo
async function embed(text) {
  const r = await ai.models.embedContent({ model: "gemini-embedding-001", contents: text });
  return r.embeddings[0].values;
}

// do embeddings kitne milte-julte hain
function similarity(a, b) {
  let dot = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]; x += a[i] ** 2; y += b[i] ** 2;
  }
  return dot / Math.sqrt(x * y);
}

// notes ko paragraph ke tukdon mein todo
const chunks = fs.readFileSync("knowledge.txt", "utf8").split(/\r?\n\s*\r?\n/).filter(c => c.trim());
let store;

// ek model busy ho to agla try karo
async function generate(prompt) {
  const models = ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
  for (const model of models) {
    try {
      return await ai.models.generateContent({ model, contents: prompt });
    } catch (err) {
      console.log(model, "nahi chala:", err.status);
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
      `You are a study assistant. Use the notes first. If the notes contain the answer, start with "📚 Notes se:". If they do not, answer from general knowledge and start with "🌐 General knowledge se:".\n\nNotes:\n${best.map(c => c.text).join("\n\n")}\n\nQuestion: ${req.body.question}`
    );
    res.json({ answer: result.text });
  } catch (err) {
    console.error(err);
    res.status(500).json({ answer: "Error aaya, terminal check karo." });
  }
});

app.listen(3000, () => console.log("http://localhost:3000"));