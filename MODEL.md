# How Fabric estimates a burst

Fabric is a deterministic capacity and timing model. It does not execute a checkpoint. These numbers are hypotheses to test on real hardware. They are unsuitable for procurement or a service guarantee without calibration.

## Published inputs

All capacities and rates are decimal. Arithmetic uses dense BF16. Weight, activation and cache elements each take two bytes.

| GPU | Memory | HBM traffic | BF16 ceiling | NVLink aggregate |
| --- | ---: | ---: | ---: | ---: |
| [H100 SXM](https://www.nvidia.com/en-us/data-center/h100/) | 80 GB | 3,350 GB/s | 989 TFLOP/s | 900 GB/s |
| [A100 SXM](https://www.nvidia.com/en-us/data-center/a100/) | 80 GB | 2,039 GB/s | 312 TFLOP/s | 600 GB/s |

NVIDIA quotes 1,979 TFLOP/s with sparsity for the H100. The estimate halves that figure and rounds down for dense BF16. Each interconnect rate is halved to approximate its one-way limit. A remote stage uses an assumed dedicated 400 Gb/s link, equivalent to 50 GB/s, in the class of [ConnectX-7 adapters](https://docs.nvidia.com/networking/display/nvidia-connectx-7-adapter-cards-user-manual.pdf).

| Model definition | Layers | Width | Query heads | Key/value heads | Feed-forward width |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Qwen2.5 72B](https://huggingface.co/Qwen/Qwen2.5-72B/blob/2bca90c574f773f45df7e66406205000703afcdf/config.json) | 80 | 8,192 | 64 | 8 | 29,568 |
| [Qwen2.5 7B](https://huggingface.co/Qwen/Qwen2.5-7B/blob/main/config.json) | 28 | 3,584 | 28 | 4 | 18,944 |

Both have 128 channels per head, an untied output projection and a vocabulary of 152,064 entries. These are shape inputs only. No weights or training data are downloaded.

## Memory and placement

- Tensor parallelism (TP) splits a layer across devices. All allowed TP widths divide both models' key/value heads.
- Pipeline parallelism (PP) partitions layers evenly. Tensor groups stay within one host. Compact placement packs up to eight GPUs per host in stage order. Separate placement gives each pipeline stage its own host. Interhost sends appear as NIC links.
- Data parallelism (DP) duplicates the model on separate hosts. It divides the input batch evenly. Replicas have no parameter exchange in this inference model. The number of GPUs equals TP × PP × DP. Equal device counts need not imply equal host counts.

Let H denote hidden width, K the key/value head count times 128, and F the feed-forward width. The block weight count is H × (2H + 2K + 3F) for attention and the gated feed-forward matrices. Add the input embedding table to the first stage and the output head to the last, each with 152,064 × H entries. These tables also shard across TP. Biases and norms are omitted.

KV bytes per token per GPU equal 2 × stage layers × K × 2 / TP. Reserve the entire prompt and output budget for every request on a replica, including the final generated token. Add 8 GB per device for runtime and temporary workspace. If any rank exceeds 80 GB, the trace and timing estimates are withheld. This is a capacity check under a fixed allowance. Actual fragmentation and large temporary activations may require more memory.

## Timing and schedule

The four equal microbatches on each replica all arrive at zero. They enter the first stage in order. Each operation starts at the later of the stage's free time and its microbatch's ready time. The prompt pass predicts token one. Each subsequent decode pass reads a single token. Its first stage waits for the preceding token from the last stage. The browser draws one representative replica because all are identical.

1. Count two floating-point operations per block parameter per input token, plus one output projection per sequence on the final stage. Attention adds 4 × H × stage layers / TP per query-key pair. The prompt has a triangular causal mask. Decode sees the growing context.
2. Count one block weight read, one output head read where applicable and the KV bytes of all sequences within the microbatch. Prefill counts cache writes. Decode counts prior cache reads plus the new write. Ignore activation traffic beyond that estimate. Divide by 70% of HBM bandwidth. Local time is the maximum of this memory time and arithmetic time at 45% of dense peak.
3. For each layer add two all-reduces as in [Megatron](https://research.nvidia.com/labs/adlr/MegatronLM/). Each circulates the full hidden payload with a [ring factor](https://github.com/NVIDIA/nccl-tests/blob/master/doc/PERFORMANCE.md) of 2 × (TP − 1) / TP and adds two microseconds per ring step. Count one BF16 hidden payload between stages. Assume 70% of one-way bandwidth and two microseconds startup locally or eight remotely.
4. Transfers are serialized with local work. The chart groups them at the end of an operation. No explicit modeling of overlap, fabric contention, token return traffic, vocabulary sampling, launch overhead, prefix sharing or early termination.

Output rate divides all generated tokens by burst duration. First-token latency reports the last microbatch to receive its first result. Idle share is unused stage time divided by total stage capacity. Communication share divides total collective and handoff time by occupied stage time, not wall time.

## Reproduction

The balanced preset uses Qwen 72B on eight H100 GPUs with TP 2, PP 2 and DP 2. For 32 prompts of 1,024 tokens and 64 generated tokens, the model gives 45.78 GB per GPU, 1.72 seconds to the last first token, and 356.35 generated tokens per second over the full 5.75-second burst. These are simulated values. Use the [test command](README.md) to reproduce the calculation. The same scenarios can change rank when utilization assumptions change.

## Browser check

The timeline advanced to operation 3 and returned to operation 2. The long-context scenario blocked at 87.6 GB. At the same eight GPUs, tensor width 4, two stages and one replica brought the peak to 69.5 GB. Slowest first token remained 63.89 seconds in compact placement. Switching to separate hosts displayed two hosts and a network transfer. The export contained seven layout comparisons. The small-model preset switched to 7B. The balanced preset restored the original estimates.
