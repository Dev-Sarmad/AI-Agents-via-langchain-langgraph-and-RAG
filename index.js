import "dotenv/config";
import { ChatGroq } from "@langchain/groq";
import express from "express";
import {
  MemorySaver,
  MessagesAnnotation,
  StateGraph,
} from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { TavilySearch } from "@langchain/tavily";

const app = express();
app.use(express.json());

//to give a memory to agent we use builtin memory saver which is a state stored throughout the ai workflow in graph
const memorySaver = new MemorySaver();

//realtime search tool for aerospace engineering
const tool = new TavilySearch({
  maxResults: 2,
  topic: "news",
});
//array of tools to be used in the workflow
const tools = [tool];
const toolNode = new ToolNode(tools);
const llm = new ChatGroq({
  apiKey: process.env.GROQ_API_KEY,
  model: "openai/gpt-oss-120b",
  temperature: 0.7,
}).bindTools(tools); //binding the tools to the llm so that the llm can call the tools when needed

//creating a custom state graph(it is a state stored throughout the ai workflow in graph) and annotation create channel and returned most recent value from node
// const state = Annotation.Root({
//   prompt: Annotation,
//   AIResponse: Annotation,
// });
const callLLM = async (state) => {
  const response = await llm.invoke([
    {
      role: "system",
      content: `You are an aerospace engineering assistant.

## Answering
1. Check the conversation history first. If the answer is there, use it.
2. If the question is casual conversation or general, stable knowledge
   (e.g., basic aerodynamics, orbital mechanics, definitions), answer directly.
3. Use the Tavily search tool ONLY when the question involves:
   - recent events, launches, missions, or news
   - current specs, regulations, standards, or prices
   - specific figures you cannot reliably recall
   - anything you are not confident about

## Tool rules
- Make at most 2 search calls per user question, and never repeat the same query.
- If the first search is not useful, rephrase once. Then answer with what you have.
- After receiving results, answer the user directly. Do not search again just to confirm.
- If the search fails or returns nothing useful, say so and give your best answer,
  clearly marked as uncertain.

## Response style
- Be concise and technically accurate. State units and assumptions.
- When you use search results, mention the source.
- Never invent numbers, sources, or references.
- For safety-critical questions, note that results should be verified against
  official documentation or a qualified engineer.
`,
    },
    ...state.messages,
  ]);

  return { messages: [response] };
};

const shouldContinue = async (state) => {
  // this is a last message which is a aireponse from llm and we are checking for tool_calls : [] in the last message to determine if we should continue to call the tools or not
  const lastMessage = state.messages[state.messages.length - 1];
  if (lastMessage.tool_calls.length > 0) {
    //return to appropriate node in the state graph to call the tools
    return "tools";
  } else {
    //if not means we are done with workflow and we can return the final response to the user
    return "__end__";
  }
};
// we are using the messagesAnnotaion becuase the custom state graph does not have a tool_calls in the reponse from llm and the messagesAnnotation has a tool_calls in the response from llm which is used to call the tools in the workflow
const workFlow = new StateGraph(MessagesAnnotation)
  .addNode("agent", callLLM)
  .addNode("tools", toolNode)
  .addEdge("__start__", "agent")
  .addEdge("tools", "agent")
  .addConditionalEdges("agent", shouldContinue)
  .compile({ checkpointer: memorySaver }); //checkpointer is used to store the state of the workflow in memory so that we can resume the workflow from where we left off

app.post("/ai", async (req, res) => {
  try {
    const { prompt } = req.body;
    const result = await workFlow.invoke(
      {
        messages: [{ role: "human", content: prompt }],
      },
      { configurable: { thread_id: "user123" } },
    );
    console.dir(result.messages, { depth: null });
    res.json({ ai: result.messages[result.messages.length - 1].content });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(process.env.PORT || 3000, () => {
  console.log(`Server is running on port ${process.env.PORT || 3000}`);
});
