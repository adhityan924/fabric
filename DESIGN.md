# Fabric design

The primary question is whether a specific batch can fit across a chosen GPU topology. Use the Mesh pipeline concept to show exactly which chips share a layer. Use Relay's coordinated time cursor to isolate an operation. Treat blocked runs as a separate state, with memory costs visible and no throughput estimate.

```mermaid
flowchart LR
  C[Device and workload] --> S[Per-rank memory]
  P[TP PP DP placement] --> S
  S --> Q{Fits on every rank?}
  Q -->|no| B[Show capacity gap]
  Q -->|yes| R[Compute and bandwidth model]
  R --> A[Add collectives and pipeline transfers]
  A --> T[Schedule microbatches]
  T --> V[Map, timeline and latency]
  P --> E[Equal-count layouts]
  E --> S
  V --> J[JSON download]
  B --> J
```

The pure ES module owns all units, capacities, scheduling and candidate enumeration. The browser controller owns the selection and view state. No private data, persistence or service calls. Use a pale drafting surface with green GPU boards, lilac memory and copper communication. Keep controls and numeric labels reachable from a keyboard. Every alternate layout uses the same device, workload and total chip count.

## Reading the circuit

The board maps each row to one data replica. Each stage contains the actual number of tensor shards. The traces between chips represent the tensor group. The routes between stages identify local and interhost links. Phase labels and progress along each group follow its operation. The same cursor drives the board, timeline and detail. Playback scales a burst to a short walkthrough and runs only on request. Static inspection remains available throughout. The layout illustrates communication roles without implying a physical board design.

## Dashboard interaction

Frame the processor like a printed circuit in #071c1b, #17443d, #88ffd0 and #8e83df. A cut-corner locator brackets each selected stage. Keep memory and timing labels in Geist and the board free of decorative activity. Honor reduced motion and retain direct keyboard access.

## Interaction study

Keep a quiet board and one high-contrast memory readout. Open the GPU stack into separated layers on stage inspection. Keep the exact GB labels visible. Use native controls and existing local artwork. Restart from the latest selection when interrupted. Reduced motion goes directly to the final state. Stack the desktop instruments on narrow screens and keep native scrolling.

On overflow, stage buttons center the selected board while preserving the selected token and microbatch. Native scrolling remains available.
