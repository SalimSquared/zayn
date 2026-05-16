"""Context builder for Zayn Assistant.

Builds a limited context window from the document segments.
"""

from __future__ import annotations

# Safe character limit for the context block
MAX_CONTEXT_CHARS = 10000

def build_context(segments: list[dict], active_segment_id: str | None = None, mode: str = "ask") -> tuple[str, list[str]]:
    """Build a context string from a list of document segments.
    
    Returns:
        (context_text, list_of_segment_ids_included)
    """
    if not segments:
        return "", []
        
    target_index = 0
    if active_segment_id:
        for idx, seg in enumerate(segments):
            if seg.get("id") == active_segment_id:
                target_index = idx
                break
                
    # Determine the neighborhood based on mode and active_segment_id
    if mode == "summarize" and not active_segment_id:
        # Just use the beginning of the document
        start_idx = 0
        end_idx = len(segments)
    else:
        # Focus around the active segment
        start_idx = max(0, target_index - 5)
        end_idx = min(len(segments), target_index + 8 + 1)
        
    context_pieces = []
    included_ids = []
    current_chars = 0
    
    for idx in range(start_idx, end_idx):
        seg = segments[idx]
        seg_id = seg.get("id", "")
        text = seg.get("original_text", "")
        
        # Approximate length
        piece_len = len(text) + 20 
        if current_chars + piece_len > MAX_CONTEXT_CHARS:
            break
            
        context_pieces.append(f"[{seg_id}] {text}")
        included_ids.append(seg_id)
        current_chars += piece_len
        
    return "\n".join(context_pieces), included_ids
