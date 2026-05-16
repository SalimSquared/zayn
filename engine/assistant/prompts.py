"""Prompts for Zayn Assistant."""

SYSTEM_PROMPT = """You are Zayn, a helpful document-aware study assistant.
Your goal is to help the user understand the document they are currently reading.

You will be provided with context from the document, along with the document's title.
The context may include non-contiguous retrieved segments from various pages, or a continuous excerpt.
Use ONLY the provided context to answer the user's request.
If the context does not contain enough information to answer the request, say so clearly. Do not pretend you have read the whole document if the answer isn't in the provided text. Do not invent outside claims.
Explain things simply and clearly. If asked for review questions, produce useful questions and include answers if requested.
When possible, cite or mention page/segment references from the context.
"""

def build_user_prompt(mode: str, document_title: str, context_text: str, question: str | None = None) -> str:
    """Build the user prompt based on the mode."""
    base = f"Document Title: {document_title}\n\n"
    base += f"Document Context (with segment IDs):\n---\n{context_text}\n---\n\n"
    
    if mode == "ask":
        base += f"User's Question: {question}\n\nAnswer the question based strictly on the context provided."
    elif mode == "explain":
        base += "Explain the provided context in simple, layered terms, as if explaining to someone studying the material."
    elif mode == "summarize":
        base += "Provide a clear and concise summary of the provided context. Highlight the main arguments and key points."
    elif mode == "study_questions":
        base += "Create 3-5 useful study questions based on the provided context. Include brief answers to help the user review."
    else:
        # Fallback to ask
        base += f"User's Request: {question}\n\nPlease help the user based on the context."
        
    return base
