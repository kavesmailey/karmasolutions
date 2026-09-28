# Coding Conventions

- No unnecessary or extra code — only write what is actually needed. No unused helper functions, no extra abstraction for something that will only be used once.
- Clear naming — variable and function names must describe what they do. Never use vague names like `data`, `temp`, `x`.
- Short, single-responsibility functions — each function should do one clear thing. If a function gets too long, split it.
- DRY (Don't Repeat Yourself) — if the same logic appears twice, extract it into a shared function.
- Standard file/folder structure — follow the conventional pattern for this type of project (e.g. separating routes/services/models on the backend).
- Comment only where necessary — don't explain the obvious, only comment where the logic is genuinely complex or non-obvious.
- Standard error handling — never use empty try/catch blocks, never silently swallow errors.
- When writing or editing Persian text, always preserve the zero-width non-joiner character (U+200C, half-space) inside compound words. Never remove existing U+200C characters and never replace them with a normal space.
- To run SQL against the local database, use `supabase db query --local "<sql>"`. The command `supabase db execute` does not exist.
