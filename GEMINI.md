# Project Guidelines & Memory

## Directory Scope
- **Active Development (`Mmain/`)**: All implementation, edits, feature additions, and fixes must be made **only** in the `Mmain` directory.
- **Reference Only (`Madmin/`)**: The `Madmin` directory is **strictly for reference only**. Do **NOT** modify, delete, or create any files in `Madmin`.
  - **Reference Mapping**: Refer to `Madmin/M-r` for frontend UI/UX components, styling, and layouts. Refer to `Madmin/M-api` for backend reference.
- **Reference Only (`mr/` - Multi-Brand Architecture)**: The `mr` directory is **strictly for reference only**. Do **NOT** modify, delete, or commit any files in `mr`.
  - Refer to `mr/mrweb` for multi-brand customer website / storefront reference.
  - Refer to `mr/mrad` for multi-brand admin dashboard reference.
  - Refer to `mr/mrap` for multi-brand backend (API) and production-level architecture reference.

## Git Repository Scope & Push Policy
- **Target Repository**: Only `Mmain` is connected to the Git repository `https://github.com/Hamza-Mansuri/MPerfume.git`.
- **Commit Scope**: All Git actions (staging, commits, branches) must strictly be executed within `Mmain`. Never commit or stage anything from `Madmin` or `mr`.
- **Manual Push Only**: Do **NOT** push to Git automatically. The user will push to the repository manually. Do not run `git push`.

## Golden Principle & Engineering Memory
- **Proactive Engineering**: Always proactively architect features, smart fields, intuitive helper tools, and maintainable data models for the owner's operational convenience and developer scalability, without waiting for repeated prompting.
- **Physical Shop Coordinates**: Preserve the 4-tier physical shop address structure (`zone`, `rackNo`, `shelfNo`, `boxNo`), multi-supplier inspiration mappings (e.g., multiple suppliers supplying Bleu de Chanel or original creations), and pieces tracking across all stock, search, and inventory schemas.
- **Pagination Rule**: If on any page the data list or table exceeds 10 items, add pagination to that page (defaulting to 10 items per page).

## External / GPT Prompt Handling & Approval Protocol
- **No Immediate Blind Implementation**: When the user supplies external/GPT-generated prompts or major feature prompts, do NOT immediately modify, create, or refactor code.
- **Apply Contextual Logic & Architectural Sense**: Scrutinize the prompt using actual codebase knowledge, verified MongoDB collections, and production architecture instead of taking generic AI prompt instructions at face value.
- **Clear & Specific Proposal First**: Formulate a short, structured, and specific implementation plan breaking down what will be changed, why, and how it aligns with the existing system.
- **Strict Approval Gate**: Always wait for the user's explicit approval before proceeding with any file edits, schema migrations, or code execution.

