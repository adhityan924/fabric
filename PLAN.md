# Capacity experiment

Help an engineer allocate a fixed number of GPUs. Which layouts can hold the model and its working set? Which trade first token latency for aggregate throughput?

1. Encode two Qwen architectures, two GPU profiles and explicit utilization assumptions. Calculate sharded memory, arithmetic, traffic, reductions and interstage transfers.
2. Schedule causally dependent prompt and decode operations through the pipeline. Ensure a token starts only after the previous output, and each stage processes one microbatch at a time.
3. Link an interactive GPU map to the trace and component costs. Show capacity failures, compare layouts with equal GPU count and export inspectable JSON.
4. Verify resource identities, high pressure, invalid inputs, scheduling constraints, browser controls and responsive behavior. Keep all values clearly marked as estimates.

## Topology and playback revision

1. Turn the placement map into a circuit board with identifiable GPUs, per-stage memory, stage selection and explicit host boundaries.
2. Link playback to the simulated event clock. Expose current microbatch, phase, stage and communication costs. Keep timing controls absent for blocked runs.
3. Keep the solver and export stable. Verify preset changes, keyboard access, reduced motion, remote placement and constrained widths.

## Interaction study

Engineers need to see how tensor shards divide the model across GPUs. Keep a quiet board and one high-contrast memory readout. Open the GPU stack into separated layers on stage inspection. Keep the exact GB labels visible. Check narrow and wide screens, keyboard selection, touch and reduced motion. Preserve the underlying measurements and endpoints.
