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
        
def build_artifact_system_prompt(artifact_type: str) -> str:
    base = """You are Zayn, a helpful document-aware study assistant.
Your goal is to help the user understand the document they are currently reading by generating a structured study artifact.

You will be provided with context from the document, along with the document's title.
The context may include non-contiguous retrieved segments from various pages, or a continuous excerpt.
Use ONLY the provided context to answer the user's request.
If the context does not contain enough information, say so clearly. Do not pretend you have read the whole document if the answer isn't in the provided text. Do not invent outside claims.
Make the output useful for studying.
"""
    
    if artifact_type == "study_guide":
        base += "\nCreate a structured study guide with headings, main ideas, key arguments, important concepts, what to memorize, and possible exam angles."
    elif artifact_type == "summary":
        base += "\nCreate a concise but meaningful summary of the context."
    elif artifact_type == "review_questions":
        base += "\nCreate review questions grouped by difficulty. Include an answer key by default."
    elif artifact_type == "flashcards":
        base += "\nCreate flashcards in a Q/A format. Use Markdown formatting. Include term-definition cards if appropriate."
    elif artifact_type == "key_terms":
        base += "\nCreate a glossary of key terms with clear explanations. Include Arabic/Islamic terms carefully if present."
    elif artifact_type == "checklist":
        base += "\nCreate an actionable study checklist. Include what to understand, what to memorize, what to review, and what to ask about."
        
    return base

def build_artifact_user_prompt(artifact_type: str, document_title: str, context_text: str, query: str | None = None) -> str:
    """Build the user prompt for artifact generation."""
    base = f"Document Title: {document_title}\n\n"
    base += f"Document Context (with segment IDs):\n---\n{context_text}\n---\n\n"
    
    if query:
        base += f"Focus the artifact specifically on this query: {query}\n\n"
        
    base += f"Please generate the {artifact_type.replace('_', ' ')} based on the context above."
    return base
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
