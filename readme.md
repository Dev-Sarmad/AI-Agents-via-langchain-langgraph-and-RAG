![Introduction to AI Agents via langchain/langgraph](./assets/Introduction%20to%20AI%20Agents.png)
![Without Calling Tool](./assets/Without_Tool_call.png)

# Building an AI Agent That Can Search the Web (Node.js + LangGraph)

This project is a small Express server with one endpoint. You send it a question, and an AI "aerospace engineer" answers it. If the AI does not know something or needs fresh news, it can search the web on its own before answering.

It is a good starting point if you want to learn how AI agents work, because the whole thing is one file and a few ideas.

---

## What does it do?

1. You send a question to `POST /ai`.
2. The AI reads your question.
3. The AI decides: "Can I answer this myself, or do I need to search?"
4. If it needs to search, it uses the Tavily search tool, reads the results, and thinks again.
5. When it has enough information, it sends back the final answer.

---

## Why not just call the AI directly?

A normal AI call is one question in, one answer out. The AI can only use what it learned during training, so it cannot tell you today's news.

An **agent** is different. It can use **tools** and work in a **loop**:

```
think -> use a tool -> read the result -> think again -> answer
```

That loop is what this project builds.

---

## The big picture

The code is a small graph with two nodes (steps):

```
        start
          |
          v
     +---------+   has tool calls?   +---------+
     |  agent  | ------ yes -------> |  tools  |
     |  (LLM)  | <------------------ | (search)|
     +---------+                     +---------+
          |
          no
          |
          v
         end  -> send answer to the user
```

- **agent**: the AI model. It reads the conversation and either answers or asks to use a tool.
- **tools**: runs the Tavily web search and gives the results back to the agent.
- After the tools run, we always go back to the agent so it can read the results.

---

## Tech used

| Tool | What it is for |
| --- | --- |
| Express | Creates the web server and the `/ai` endpoint |
| Groq (`@langchain/groq`) | Runs the AI model (`openai/gpt-oss-120b`) |
| LangGraph | Lets us build the think -> tool -> think loop as a graph |
| Tavily | Real-time web search the AI can use |
| dotenv | Loads secret keys from a `.env` file |

---

## Setup

### 1. Install packages

```bash
npm install express dotenv @langchain/groq @langchain/langgraph @langchain/tavily @langchain/core
```

The code uses `import` syntax, so add this to your `package.json`:

```json
{
  "type": "module"
}
```

### 2. Add your keys

Create a `.env` file in the project root:

```
GROQ_API_KEY=your_groq_key_here
TAVILY_API_KEY=your_tavily_key_here
PORT=3000
```

Never commit this file to Git. Add `.env` to your `.gitignore`.

### 3. Run it

```bash
node index.js
```

You should see: `Server is running on port 3000`

### 4. Try it

```bash
curl -X POST http://localhost:3000/ai \
  -H "Content-Type: application/json" \
  -d '{"prompt": "What is the latest news about reusable rockets?"}'
```

You will get back:

```json
{ "ai": "...the answer..." }
```

---

## How the code works, step by step

### Step 1: Create the search tool

```js
const tool = new TavilySearch({
  maxResults: 2,
  topic: "news",
});
const tools = [tool];
const toolNode = new ToolNode(tools);
```

- `maxResults: 2` keeps the search small, so it is faster and cheaper.
- `topic: "news"` tells Tavily to look for recent news.
- We put the tool in an array because an agent can have many tools. Here we only have one.
- `ToolNode` is a ready-made LangGraph node. When the AI asks for a tool, `ToolNode` runs it for us.

### Step 2: Create the AI model and give it the tools

```js
const llm = new ChatGroq({
  apiKey: process.env.GROQ_API_KEY,
  model: "openai/gpt-oss-120b",
  temperature: 0.7,
}).bindTools(tools);
```

- `temperature: 0.7` controls creativity. Lower is more strict, higher is more creative.
- `bindTools(tools)` is important. It tells the AI, "these tools exist, and you may ask to use them." Without it, the AI would never try to search.

### Step 3: The agent node (`callLLM`)

```js
const callLLM = async (state) => {
  const response = await llm.invoke([
    { role: "system", content: "You are an aerospace engineer. ..." },
    ...state.messages,
  ]);
  return { messages: [response] };
};
```

This function is the "thinking" step. It does three things:

1. Adds a **system prompt** that sets the AI's role and rules. Ours says: act as an aerospace engineer, search only when needed, answer after getting results, and do not call the same tool again and again. That last rule stops the AI from getting stuck in a loop.
2. Adds the whole conversation so far (`state.messages`), so the AI remembers what happened.
3. Returns the AI's reply. LangGraph adds it to the conversation automatically.

### Step 4: Decide what happens next (`shouldContinue`)

```js
const shouldContinue = async (state) => {
  const lastMessage = state.messages[state.messages.length - 1];
  if (lastMessage.tool_calls.length > 0) {
    return "tools";
  } else {
    return "__end__";
  }
};
```

After every AI reply, we look at the last message:

- If it contains `tool_calls`, the AI wants to search. Go to the `tools` node.
- If not, the AI is done. End the workflow.

This is the "decision" part of the agent.

### Step 5: Build the graph

```js
const workFlow = new StateGraph(MessagesAnnotation)
  .addNode("agent", callLLM)
  .addNode("tools", toolNode)
  .addEdge("__start__", "agent")
  .addEdge("tools", "agent")
  .addConditionalEdges("agent", shouldContinue)
  .compile();
```

Read it like a map:

- `addNode` adds the two steps: `agent` and `tools`.
- `addEdge("__start__", "agent")`: always start at the agent.
- `addEdge("tools", "agent")`: after a tool runs, always go back to the agent.
- `addConditionalEdges("agent", shouldContinue)`: after the agent, ask `shouldContinue` where to go next.
- `compile()` turns this plan into something we can run.

**Why `MessagesAnnotation`?**
The state is the data that travels through the graph. `MessagesAnnotation` is a ready-made state that stores a list of messages and understands tool calls. A custom state (the commented-out code) does not know about `tool_calls`, so the tool loop would not work properly.

### Step 6: The API endpoint

```js
app.post("/ai", async (req, res) => {
  try {
    const { prompt } = req.body;
    const result = await workFlow.invoke({
      messages: [{ role: "human", content: prompt }],
    });
    res.json({ ai: result.messages[result.messages.length - 1].content });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
```

- We take the user's `prompt` and start the graph with it as the first message.
- The graph runs the loop until the agent is done.
- The final answer is the last message, so we send that back.
- If anything fails, we return a `500` error with the message.

---

## Example: what happens inside

Question: *"What is the latest news about reusable rockets?"*

1. The agent reads the question and decides it needs fresh information. It asks for a search.
2. `shouldContinue` sees `tool_calls` and sends us to `tools`.
3. Tavily searches and returns 2 news results.
4. We go back to the agent. It reads the results and writes an answer.
5. `shouldContinue` sees no `tool_calls` and ends the workflow.
6. The answer goes back to you as JSON.

The `console.dir(result.messages, { depth: null })` line in the code prints every step to your terminal, so you can watch this happen.

---

## Ideas to take it further

- Add more tools, such as a calculator or a database lookup.
- Add memory so the agent remembers earlier questions from the same user.
- Stream the answer word by word instead of waiting for the full reply.
- Add a step limit so the agent can never loop too many times.

---

## Quick summary

- **Tool**: something the AI can use (web search).
- **Agent node**: the AI thinking.
- **Conditional edge**: the decision between "search more" and "finish".
- **Graph**: connects it all into a loop.

Once you understand these four ideas, you understand most AI agents.

![Tool Calling](./assets/Tool_Call.png)