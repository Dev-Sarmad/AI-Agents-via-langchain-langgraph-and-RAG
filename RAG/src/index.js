import { ChatGroq } from "@langchain/groq";
import dotenv from "dotenv/config";
import express from 'express';

const app = express();
app.use(express.json());

const llm = new ChatGroq({
    model:"openai/gpt-oss-120b",
    maxTokens:100,
    maxRetries:2,
})

app.post("/ai", async (req, res)=>{
    const { prompt } = req.body;
    try {
        const response = await llm.invoke(prompt);
    res.json({ "ai": response.content })
    }catch (error) {
        console.error(error);
        res.status(500).json({ error: "An error occurred while processing the request." });
    }
})

app.listen(process.env.PORT, ()=>{
    console.log(`server is running on port ${process.env.PORT}`)
})
