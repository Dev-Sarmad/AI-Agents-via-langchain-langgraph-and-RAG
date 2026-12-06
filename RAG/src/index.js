import dotenv from "dotenv/config";
import { ChatGroq } from "@langchain/groq";
import express from "express";
import { PDFParse } from "pdf-parse";
import fs from "node:fs";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { TaskType } from "@google/generative-ai";
const app = express();
app.use(express.json());

const llm = new ChatGroq({
  model: "openai/gpt-oss-120b",
  maxTokens: 100,
  maxRetries: 2,
});

const uploadPDF = async () => {
  const data = fs.readFileSync("./Enterprise_RAG_Benchmark_Report.pdf");
  const parser = new PDFParse({ data });
  const result = await parser.getText();
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 500,
    chunkOverlap: 50,
  });
  const docs = await splitter.createDocuments([result.text]);
  console.log(docs)
};
const embeddings = new GoogleGenerativeAIEmbeddings({
  modelName: "embedding-001",
  taskType: TaskType.RETRIEVAL_DOCUMENT,
  title: "Document title",
});
uploadPDF();
app.post("/ai", async (req, res) => {
  const { prompt } = req.body;
  try {
    const response = await llm.invoke(prompt);
    res.json({ ai: response.content });
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({ error: "An error occurred while processing the request." });
  }
});

app.listen(process.env.PORT, () => {
  console.log(`server is running on port ${process.env.PORT}`);
});
