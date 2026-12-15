
# Project: Богиня

## Goal
Build a responsive website based on the Figma design.

## Tech stack
- React
- TypeScript
- Vite
- Tailwind CSS v4
- Feature-Based Architecture

## Architecture

src/
- app/ — application setup and composition
- features/ — independent business features
- shared/ — reusable UI elements and utilities
- main.tsx — application entry point
- index.css — global styles and Tailwind import

## Architecture rules
1. Organize business functionality by feature.
2. Keep feature-specific components, hooks, types and API logic inside their feature.
3. Put reusable, business-independent components in shared/.
4. Avoid direct imports from the internal folders of other features.
5. Avoid unnecessary abstractions and dependencies.
6. Use functional React components and TypeScript.
7. Keep components small and focused.
8. Do not introduce a separate global sections/ directory.

## Design rules
1. Use Figma as the source of truth for visual design.
2. Do not invent design tokens, assets or dimensions when Figma data is available.
3. Use Tailwind CSS v4 for styling.
4. Implement responsive layouts for desktop and mobile.
5. Prefer semantic HTML and accessible controls.
6. Preserve image aspect ratios and use optimized assets.

## Workflow
1. Inspect the existing code before editing.
2. Explain the planned changes briefly.
3. Implement one feature or task at a time.
4. Do not rewrite unrelated files.
5. Run npm run build after changes.
6. Report changes, verification results and remaining issues.
7. Do not install new dependencies without explaining why.

## Communication
- Respond in Russian.
- Explain important architectural decisions.
- Explain terminal commands and their purpose.
- Ask when essential Figma information is missing.
