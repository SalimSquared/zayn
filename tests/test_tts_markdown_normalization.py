"""Tests for strip_markdown_for_tts()."""

from engine.tts.text_normalization import strip_markdown_for_tts


def test_empty():
    assert strip_markdown_for_tts("") == ""
    assert strip_markdown_for_tts(None) is None  # type: ignore[arg-type]


def test_plain_text_unchanged():
    assert strip_markdown_for_tts("Hello world.") == "Hello world."


def test_bold():
    assert strip_markdown_for_tts("This is **bold** text.") == "This is bold text."


def test_italic():
    assert strip_markdown_for_tts("This is *italic* text.") == "This is italic text."


def test_bold_italic():
    assert strip_markdown_for_tts("This is ***both*** here.") == "This is both here."


def test_atx_header():
    assert strip_markdown_for_tts("# Heading One") == "Heading One"
    assert strip_markdown_for_tts("## Sub Heading") == "Sub Heading"


def test_inline_code():
    assert strip_markdown_for_tts("Use `print()` to output.") == "Use print() to output."


def test_fenced_code_block():
    text = "Example:\n```python\nprint('hi')\n```\nDone."
    result = strip_markdown_for_tts(text)
    assert "```" not in result
    assert "print('hi')" in result


def test_inline_link():
    assert strip_markdown_for_tts("See [the docs](https://example.com).") == "See the docs."


def test_image():
    assert strip_markdown_for_tts("![alt text](img.png)") == "alt text"


def test_blockquote():
    assert strip_markdown_for_tts("> This is a quote.") == "This is a quote."


def test_unordered_list():
    text = "Items:\n- Alpha\n- Beta\n- Gamma"
    result = strip_markdown_for_tts(text)
    assert "- " not in result
    assert "Alpha" in result
    assert "Beta" in result


def test_ordered_list():
    text = "Steps:\n1. First\n2. Second\n3. Third"
    result = strip_markdown_for_tts(text)
    assert "1." not in result
    assert "First" in result


def test_horizontal_rule():
    text = "Before\n---\nAfter"
    result = strip_markdown_for_tts(text)
    assert "---" not in result
    assert "Before" in result
    assert "After" in result


def test_mixed_markdown():
    text = "## Summary\n\nThis is **important** and *subtle*.\n\n- Point one\n- Point two\n\nSee [link](https://example.com)."
    result = strip_markdown_for_tts(text)
    assert "#" not in result
    assert "**" not in result
    assert "*" not in result
    assert "- " not in result
    assert "https" not in result
    assert "Summary" in result
    assert "important" in result
    assert "Point one" in result
    assert "link" in result


def test_no_extra_blank_lines():
    text = "Line one.\n\n\n\nLine two."
    result = strip_markdown_for_tts(text)
    assert "\n\n\n" not in result


if __name__ == "__main__":
    import sys

    failures = []
    tests = [
        test_empty,
        test_plain_text_unchanged,
        test_bold,
        test_italic,
        test_bold_italic,
        test_atx_header,
        test_inline_code,
        test_fenced_code_block,
        test_inline_link,
        test_image,
        test_blockquote,
        test_unordered_list,
        test_ordered_list,
        test_horizontal_rule,
        test_mixed_markdown,
        test_no_extra_blank_lines,
    ]
    for t in tests:
        try:
            t()
            print(f"  PASS  {t.__name__}")
        except Exception as exc:
            print(f"  FAIL  {t.__name__}: {exc}")
            failures.append(t.__name__)
    if failures:
        print(f"\n{len(failures)} test(s) failed.")
        sys.exit(1)
    else:
        print(f"\nAll {len(tests)} tests passed.")
