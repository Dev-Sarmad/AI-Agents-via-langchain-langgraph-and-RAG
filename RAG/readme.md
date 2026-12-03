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

