---
type: C4 Component
title: ParserTypes
status: stable
groma:
  id: parsertypes
  parent: scanline-web-app
  code:
    - scanner: typescript
      file: src/mechanics/parserTypes.ts
  technology: TypeScript types
description: Defines shared data contracts for parser context, actions, cascades, and authored commands
---

Defines the shared TypeScript contracts used across player parsing: world context and scope, structured tool actions, cascade envelopes and results, pending and clarification state, and the authored command DSL. Parser, NlpCascade, and LlmCascade exchange input and decisions through these shapes; runtime schema validation checks cascade envelopes and actions against them. The file also holds supporting scene-history and LLM diagnostic types. It provides compile-time contracts rather than runtime behavior.
