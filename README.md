# Fabric

![Fabric interface](docs/overview.jpg)

Explore GPU placement for distributed Qwen inference. Analytic simulation only. No GPU hardware, weights, telemetry, provisioning or network APIs are required. The entire model runs locally in a browser tab.

Read the [plan](PLAN.md), [design](DESIGN.md) and [equations and sources](MODEL.md). From this directory:

- Run `node --test engine.test.mjs` to verify the simulator.
- Run `python3 -m http.server 3030 --bind 127.0.0.1 --directory web` to open [Fabric](http://127.0.0.1:3030/). Stop with Control-C.

Try changing the tensor width and comparing alternate placements, then stress the cache and inspect the first configuration that fits. Export includes inputs, constants, stage budgets, representative replica trace and equal-count comparisons. Keep the [Geist license](web/geist.LICENSE.txt) with the local font.

## Demo path

1. **Balanced** starts with two replicas. Each has two stages and two GPUs per stage. Use Next to follow a microbatch. Compare the green prompt work to the violet decode steps. On narrow screens, scroll the topology or table horizontally to see the remaining stages and totals.
2. **Long context** increases the batch to 128 and the prompt to 8,192. The peak rank needs 87.64 GB, so Fabric withholds timings. In Compare layouts select **TP 4 · PP 2 · DP 1**. The same eight GPUs can now fit the model at 69.46 GB per rank under the stated assumptions. The model predicts 63.89 seconds until the slowest first token. A memory fit alone does not guarantee a suitable latency.
3. Choose separate hosts to model interhost transfers. Inspect the copper segments. Export JSON preserves the current inputs, all operations for one symmetric replica, inferred stage budgets and alternate layout totals. Times are in milliseconds.

The 12 automated checks exercise timing dependencies, parameter conservation, cache growth, local and remote communication, device differences, blocked configurations, alternate placements and invalid settings. Actual GPU performance remains unmeasured.

## Inspect a burst

Select a stage on the board or focus it and press Enter. The timeline follows the same microbatch and token through that stage. Each row is a synchronized replica. B1 to B4 identify the four microbatches. A line under each active stage shows how far through its operation the cursor is. The microsecond label gives that operation's estimated handoff cost. Local links join stages within a host. NIC links cross hosts.

**Play trace** advances through the remaining simulated time, scaled to 18 seconds for an entire burst. The cursor samples the schedule for display and may jump over short operations. Use Previous and Next for single-operation inspection. Blocked layouts have no schedule and cannot play.

On a phone or small tablet, open **Edit** beside Configuration to change parameters. The wide circuit can be scrolled horizontally. Tap a stage to inspect the matching operation from a neighboring stage.
