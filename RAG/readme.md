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

## Process
By following the How rag works we have to first we have to extract the text from the pdf and then  convert the pdf text into chunks. We have to convert these chunks into the embeddings via embedding api which the llm can understand and then after that we have to store that embedding into vector db.

### Text extraction
First extract the text from the pdf. For that we have to read the pdf first via node:fs readFileSync which return a buffer (a raw binary data) which is then parse by the pdf-parse and convert into a text using the getText() of pdf-parse.

### Chunking 
The text is converted into chunks via @langchain/textsplitters's recusrsive character text splitter which takes the object have properties like the chunksize and chunkOverlap. The chunk overlap is basically how much the data of the first chunk is reflected to another chunk. 

### Embeddings 
The next pahse after the chunking is to convvert the chunks into the vector embeddings or numbers. These llms do not undertstand the text they operate on numbers under the hood which are called the embeddings (fixed-length lists of numbers) these numbers values llm associate a certain meaning let say if we say dog llm associate with that i.e  100, 256, or 768. We are using a GoogleAIEmbeddingModel to generate embeddings for chunks. 
