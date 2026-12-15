What is RAG
LLMs are trained on the larger dataset and when the user do a query these LLMs generate the responses.

So the RAG is like an open book like normal LLms we do not have the information based on the pritucular case like what is the company policy of my company obviously LLMs does not know that beciasue LLM do not have that infomration. 

RAG is a technique by which we can increase the accuracy of the LLM we are using by providing the exact context aware  i.e realtime information.

Benefits of using RAG

1- Reduce the hilluciantion : Sometime the llms are over confident and spit the wrong information producing the wrong facts so by the help of RAG we can reduce that.

2- Knowledgebase Access 
The LLMs are trained on the datasets which are older it does not have information about the current facts and news or any event happened yesterday but we can provide that with the help pf RAG by providing the access

3- Cost effective 
If we have to provide the new information to LLM we have to train it and fine tune it which is very expensive process so by the help of rag we can directly access the data to the llm. Also we have a complete data privacy 


How Rag works

The RAG have two phases one is ingestion pipeline and another one is the retrieval pipeline 

Ingestion Piepline
![The Ingestion Pipeline](./assets/Ingestion%20pipeline.png)
The RAG first phase start by the ingestion pipeline in which we just import the data it can be any pdf, jpeg, webp, png, etc any formate possible. This data is then extracted and processed into the piece of chunks let say large text file splitted into chunks. These chunks are now converted into the embeddings which means the system or model do not understand the text they understand by the numbers. So each chunk is convert into the embedd by the embedding api. After the embedding these vector numbers are stored inside the vector/number database as the normal db the retrieval is based on the keyword but the vector dbs have the retieval by the numbers or embedding which is also called the sementic search.

Retrieval Pipeline
When the users query their query is converted into the chunks and then embeddings via embedding api we have used in the ingestion pipeline later these embedding are searched semantically on a vector db store to look for users demands in query now after the sementic search the returned embeddings are now context for llm and generate a response and sed back to user
![Retrieval Pipeline](./assets/Retrieval%20pipeline.png)

There are multiple chunking methods
fixed size, hierarchieal, sementic chunking

# Building the RAG Step by Step

## Dependencies
First setup nodejs pproject with dependencies like pdf-parse, express, @langchain/core, @langchain/groq, dotenv

I am using a langchain with a groq you can use based on your choice.

In this tutorial I will be using a pdf which will be used as a knowledgebase inside the vector db. 

## Ingestion Pipeline

### Process
By following the How rag works we have to first we have to extract the text from the pdf and then  convert the pdf text into chunks. We have to convert these chunks into the embeddings via embedding api which the llm can understand and then after that we have to store that embedding into vector db.

### Text extraction
First extract the text from the pdf. For that we have to read the pdf first via node:fs readFileSync which return a buffer (a raw binary data) which is then parse by the pdf-parse and convert into a text using the getText() of pdf-parse.

const uploadPDF = async () => {
  const data = fs.readFileSync("./Enterprise_RAG_Benchmark_Report.pdf");
  const parser = new PDFParse({ data });
  const result = await parser.getText();
}

### Chunking 
The text is converted into chunks via @langchain/textsplitters's recusrsive character text splitter which takes the object have properties like the chunksize and chunkOverlap. The chunk overlap is basically how much the data of the first chunk is reflected to another chunk. 

const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 500,
    chunkOverlap: 50,
  });
  const docs = await splitter.createDocuments([result.text]);

### Embeddings 
The next pahse after the chunking is to convvert the chunks into the vector embeddings or numbers. These llms do not undertstand the text they operate on numbers under the hood which are called the embeddings (fixed-length lists of numbers) these numbers values llm associate a certain meaning let say if we say dog llm associate with that i.e  100, 256, or 768. We are using a GoogleAIEmbeddingModel to generate embeddings for chunks. 

const embeddings = new GoogleGenerativeAIEmbeddings({
  modelName: "text-embedding-004",
  taskType: TaskType.RETRIEVAL_DOCUMENT,
  title: "Document title",
});


### Store embedding into Vector DB
Now after the embeddings are created we have to store them inside the vector store
by which then interact by the llm because it understand number and when the user query about something then embeddings will be created and matched semetically with the embeddding in the vector db. Here we are using the mongodb atlas which provide the vector search. After creating a cluster and connecting db to our app goe to search and vector search tab and then click on load data and provide the database name, collection name and index_name.

Now configure the index definitions 
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 1536,
      "similarity": "cosine"
    }
  ]
}

It depends on the embedding model we use in my example of google generative ai embedding model modelName: "text-embedding-004",

{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 768,
      "similarity": "cosine"
    }
  ]
}
![index definitions](./assets/index%20definition.png);
![Vector Search](./assets/vector%20search.png);

After that connect your app with mongodb 
const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();

const collection = client.db("rag").collection("rag");
const vectorStore = new MongoDBAtlasVectorSearch(embeddings, {
  collection,
  indexName: "rag_index",
  textKey: "text",
  embeddingKey: "embedding",
});


Now save the docs in mongodb vector store await vectorStore.addDocuments(docs);
![documents](./assets/collections%20documents.png)

The ingestion pipeline of the RAG phase completes here.

Here is a Retrieval Pipeline starts.

## Retrieval Pipeline

We have to convert the query of the user into the embeddings which are passed towards the vector Db and matched via a semantic search. 

## Some Reasons for implementation
function listDocuments
when we upload the pdf it spilitted into chunks let say 3 cunks mongidb store considere it 3 records instead of one listDocuments looks at all those chunks and groups them back into a clean list of files.
MongoDB puts chunks with the same metadata.documentId into one bucket:

Bucket ID (_id):

Chunks 1 & 2 both have "doc-111" → go into bucket "doc-111".
Chunk 3 has "doc-222" → goes into bucket "doc-222".
Chunk 4 has no documentId → $ifNull puts it into "__legacy__".

Inside each bucket, it calculates:

filename: Takes the first metadata.source ("resume.pdf", "todo.txt"). If missing (Chunk 4), uses "Legacy Document".
chunkCount: Uses $sum: 1 to count how many chunks landed in that bucket (2 for resume.pdf, 1 for todo.txt, 1 for legacy).
totalPages: Checks metadata.totalPages; if missing, falls back to metadata.page and takes the highest number ($max). So Chunk 4 gets 3.
uploadedAt: Grabs metadata.uploadedAt (Chunk 4 gets null / empty).

Sort the list ($sort)

{ $sort: { uploadedAt: -1, filename: 1 } }

uploadedAt: -1 puts the newest upload (12:00) at the top, followed by 10:00, and null (legacy) at the bottom.
filename: 1 means if two files were uploaded at the exact same time (or both have null), sort them A–Z.

function getStore 
Every route that touches the database calls await getStore():

Returns immediately if already ready (L61):
If collection and vectorStore are already set, it skips all setup work and returns { collection, vectorStore } right away.
Connects to MongoDB & picks the collection (L63-L64):
Runs await client.connect() and selects client.db("rag").collection("rag").
Builds the LangChain Vector Store wrapper (L65-L70):
Wraps collection in MongoDBAtlasVectorSearch using queryEmbeddings, indexName: "rag_index", textKey: "text", and embeddingKey: "embedding".
Auto-creates the Vector Search Index if missing (L72-L88):
Checks collection.listSearchIndexes("rag_index"). If "rag_index" doesn't exist yet, it automatically creates it on embedding with 3072 dimensions and cosine similarity.

# Document Extraction & Upload Pipeline (`src/index.js`)

This document explains **Part 1 (`extractPages`)** and **Part 2 (`POST /api/documents/upload`)** from `src/index.js`, with line-by-line code snippets and the reasoning behind each step.

---

## Part 1: `extractPages(buffer, filename)`

Converts an uploaded file buffer (`.pdf`, `.txt`, or `.md`) into a uniform list of non-empty pages: `{ pages: [{ num, text }, ...], totalPages }`.

### Full Function

```js
async function extractPages(buffer, filename) {
  if (path.extname(filename).toLowerCase() !== ".pdf") {
    const text = buffer.toString("utf8").trim();
    return { pages: text ? [{ num: 1, text }] : [], totalPages: 1 };
  }

  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    const rawPages = result.pages?.length
      ? result.pages
      : [{ num: 1, text: result.text || "" }];
    const pages = rawPages
      .map((p, i) => ({ num: p.num ?? i + 1, text: String(p.text || "").trim() }))
      .filter((p) => p.text.length > 0);
    return { pages, totalPages: result.total || pages.length };
  } finally {
    await parser.destroy?.().catch(() => {});
  }
}
```

### Step-by-Step Breakdown

#### 1. Handle non-PDF files (`.txt`, `.md`)

```js
if (path.extname(filename).toLowerCase() !== ".pdf") {
  const text = buffer.toString("utf8").trim();
  return { pages: text ? [{ num: 1, text }] : [], totalPages: 1 };
}
```

- Checks the file extension in lowercase.
- Plain text and Markdown files have no PDF page boundaries, so the entire buffer is decoded as UTF-8 and trimmed.
- Returns a single page (`num: 1`) if text exists, or an empty array `[]` if the file was blank.

#### 2. Initialize the PDF parser in memory

```js
const parser = new PDFParse({ data: buffer });
```

- Passes the raw memory `buffer` directly to `PDFParse`, avoiding temporary disk files.

#### 3. Extract text and normalize the pages array

```js
const result = await parser.getText();
const rawPages = result.pages?.length
  ? result.pages
  : [{ num: 1, text: result.text || "" }];
```

- Calls `parser.getText()` to parse the PDF.
- If `result.pages` is populated, uses per-page objects; otherwise falls back to wrapping `result.text` as a single page so the rest of the pipeline always receives an array.

#### 4. Clean page numbers and remove blank pages

```js
const pages = rawPages
  .map((p, i) => ({ num: p.num ?? i + 1, text: String(p.text || "").trim() }))
  .filter((p) => p.text.length > 0);
return { pages, totalPages: result.total || pages.length };
```

- Ensures every entry has a numeric page number (`p.num ?? i + 1`) and trimmed string text.
- `.filter((p) => p.text.length > 0)` removes empty/whitespace-only pages so you do not generate embeddings for blank pages.
- Returns `totalPages` from `result.total` (or `pages.length` as a fallback).

#### 5. Always free parser resources (`finally`)

```js
} finally {
  await parser.destroy?.().catch(() => {});
}
```

- Ensures `parser.destroy()` runs whether extraction succeeded or threw an error, preventing memory leaks while ignoring cleanup errors so the original exception is preserved.

---

## Part 2: `POST /api/documents/upload`

Receives a file via Multer, extracts page text, splits it into overlapping chunks with metadata, embeds chunks in batches, and stores them in MongoDB.

### Full Route

```js
app.post("/api/documents/upload", upload.single("file"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file provided." });
  }

  try {
    const { collection: col } = await getStore();
    const { pages, totalPages } = await extractPages(
      req.file.buffer,
      req.file.originalname,
    );
    if (!pages.length) {
      return res.status(400).json({ error: "No extractable text found in file." });
    }

    const documentId = crypto.randomUUID();
    const uploadedAt = new Date().toISOString();
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 500,
      chunkOverlap: 50,
    });

    const docs = [];
    for (const page of pages) {
      const pageDocs = await splitter.createDocuments([page.text], [
        {
          documentId,
          source: req.file.originalname,
          page: page.num,
          totalPages,
          uploadedAt,
        },
      ]);
      docs.push(...pageDocs);
    }

    const vectors = [];
    for (let i = 0; i < docs.length; i += 50) {
      const batch = docs.slice(i, i + 50).map((d) => d.pageContent);
      vectors.push(...(await documentEmbeddings.embedDocuments(batch)));
    }

    await col.insertMany(
      docs.map((doc, i) => ({
        text: doc.pageContent,
        embedding: vectors[i],
        metadata: doc.metadata,
      })),
    );

    res.status(201).json({
      message: "Document indexed successfully.",
      document: {
        documentId,
        filename: req.file.originalname,
        chunkCount: docs.length,
        totalPages,
        uploadedAt,
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message || "Failed to index document." });
  }
});
```

### Step-by-Step Breakdown

#### 1. Receive and validate the upload

```js
app.post("/api/documents/upload", upload.single("file"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file provided." });
  }
```

- `upload.single("file")` (configured with `multer.memoryStorage()`, `25 MB` limit, and `.pdf`/`.txt`/`.md` extension filter) parses the multipart upload into `req.file.buffer`.
- Returns `400` immediately if no file is attached.

#### 2. Connect to MongoDB and ensure the vector index exists

```js
const { collection: col } = await getStore();
```

- Initializes/reuses the MongoDB collection (`rag.rag`) and ensures the `rag_index` vector search index exists before doing extraction or embedding API calls.

#### 3. Extract text and reject empty files

```js
const { pages, totalPages } = await extractPages(
  req.file.buffer,
  req.file.originalname,
);
if (!pages.length) {
  return res.status(400).json({ error: "No extractable text found in file." });
}
```

- Calls `extractPages(...)`.
- If no pages contain text (for example, an empty `.txt` file or a scanned image-only PDF), returns `400` instead of indexing nothing.

#### 4. Create document-level identifiers and configure chunking

```js
const documentId = crypto.randomUUID();
const uploadedAt = new Date().toISOString();
const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 500,
  chunkOverlap: 50,
});
```

- `documentId` ties all chunks of this upload together (used by `listDocuments`, `DELETE /api/documents/:documentId`, and `POST /ai` filtering).
- `uploadedAt` gives every chunk of the document a consistent ISO timestamp.
- `RecursiveCharacterTextSplitter` breaks text into ~500-character chunks with 50 characters of overlap so meaning isn't lost across chunk boundaries.

#### 5. Split text page by page and attach metadata

```js
const docs = [];
for (const page of pages) {
  const pageDocs = await splitter.createDocuments([page.text], [
    {
      documentId,
      source: req.file.originalname,
      page: page.num,
      totalPages,
      uploadedAt,
    },
  ]);
  docs.push(...pageDocs);
}
```

- Splits each page separately instead of joining the whole PDF into one giant string.
- That preserves the exact `page: page.num` on every chunk, enabling page citations (e.g., `[Doc 1, p. 4]`) during RAG chat.

#### 6. Embed chunks in batches of 50

```js
const vectors = [];
for (let i = 0; i < docs.length; i += 50) {
  const batch = docs.slice(i, i + 50).map((d) => d.pageContent);
  vectors.push(...(await documentEmbeddings.embedDocuments(batch)));
}
```

- Processes chunks 50 at a time through `documentEmbeddings.embedDocuments(batch)` (`gemini-embedding-001`, 3072 dimensions, `TaskType.RETRIEVAL_DOCUMENT`).
- Batching avoids exceeding API request/payload limits on large PDFs while staying much faster than embedding one chunk per request.

#### 7. Insert chunks and embeddings into MongoDB

```js
await col.insertMany(
  docs.map((doc, i) => ({
    text: doc.pageContent,
    embedding: vectors[i],
    metadata: doc.metadata,
  })),
);
```

- Pairs each chunk (`docs[i]`) with its matching vector (`vectors[i]`) and writes all chunks in a single `insertMany` call.
- Uses `text` and `embedding` keys to match `MongoDBAtlasVectorSearch` (`textKey: "text"`, `embeddingKey: "embedding"`).

#### 8. Return document summary or error response

```js
res.status(201).json({
  message: "Document indexed successfully.",
  document: {
    documentId,
    filename: req.file.originalname,
    chunkCount: docs.length,
    totalPages,
    uploadedAt,
  },
});
```

- Returns HTTP `201 Created` with a summary matching the schema produced by `listDocuments()`.
- Any unexpected error in extraction, embedding, or database insertion is caught and returned as HTTP `500`.
