class ContextBuilder:
    """Joins retrieved chunks into one text, labelling every block with the resume it came from."""

    @staticmethod
    def build_context(results):
        blocks = []
        for result in results:
            source = result.get("candidate_name") or ""
            file_name = result.get("source_file") or "unknown file"
            label = f"{source} · {file_name}" if source and source != file_name else file_name
            blocks.append(f"[{label} · {result['section'].upper()}]\n{result['text']}")
        return "\n\n".join(blocks)
