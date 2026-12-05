"""Manual Groq connectivity check. Run directly only with explicit authorization.

This module intentionally performs no work during pytest collection.
"""
import os


def main() -> None:
    from dotenv import load_dotenv
    from groq import Groq

    load_dotenv(".env")
    api_key = os.environ.get("GROQ_API_KEY")
    if not api_key:
        raise RuntimeError("GROQ_API_KEY is required for this explicitly manual check.")
    client = Groq(api_key=api_key)
    completion = client.chat.completions.create(
        model="openai/gpt-oss-120b",
        messages=[{"role": "user", "content": "Return a one-sentence JSON health response."}],
        response_format={"type": "json_object"},
        temperature=0.0,
    )
    print(completion.choices[0].message.content)


if __name__ == "__main__":
    main()
