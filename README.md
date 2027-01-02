# AI Study Assistant (RAG)

A study assistant that answers questions from your notes. If the answer is not in the notes, it uses general knowledge and clearly says so.

**Live demo:** https://surbhi-study-assistant.onrender.com

## Features
- Answers from notes using RAG
- Exam mode: 2-mark and 10-mark answers
- PDF upload (max 5 MB)
- Quiz mode with score
- Recent questions, copy button and dark mode

## Tech Stack
HTML, CSS, JavaScript, Node.js, Express, Gemini API

## How to Run
1. Install packages: `npm install`
2. Create a `.env` file and add `GEMINI_API_KEY=your_key`
3. Start the server: `node --env-file=.env server.js`
4. Open `http://localhost:3000`

## How It Works
1. The notes are split into small chunks.
2. Each chunk is converted into an embedding.
3. The 3 chunks closest to your question are sent to Gemini.
4. Gemini writes the answer.

## Note
Please do not upload personal or confidential documents. The free server may take about a minute to wake up.