import "dotenv/config";
import { ChatGroq } from "@langchain/groq";
import express from "express";

const app = express();
app.use(express.json());
const llm = new ChatGroq({
  apiKey: process.env.GROQ_API_KEY,
  model: "openai/gpt-oss-120b",
  temperature: 0.7,
  maxTokens:100
});

app.post("/ai", async (req, res) => {
  try {
    const { prompt } = req.body;

    const response = await llm.invoke(prompt);

    res.json({
      ai: response.content,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: err.message,
    });
  }
});

app.listen(process.env.PORT || 3000, () => {
  console.log(`Server is running on port ${process.env.PORT || 3000}`);
});
