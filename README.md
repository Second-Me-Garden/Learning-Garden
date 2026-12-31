# Learning Garden

分阶段的学习路径 + 动画图解。每个 **topic** 是一项技能或职业目标，拆成有序的 **phase**；每个 phase 是一页静态 HTML：中文讲解、英文术语、Linux ↔ XNU 对照、至少一张可逐步播放的 SVG 动画、动手实验、自测题和资料清单。

无构建、无依赖。线上：https://second-me-garden.github.io/Learning-Garden/ ；本地直接打开：

```
open index.html
```

`main` 只接受 PR，且 CI（`site integrity`）必须通过才能合并；Pages 由 `.github/workflows/pages.yml` 在检查通过后部署，只发布 `index.html`、`assets/`、`topics/`。

## Topics

| Topic | Goal | Status |
|---|---|---|
| [Kernel Engineering](topics/kernel-engineering/index.html) | 成为 Apple 的 kernel engineer：从内核基础（以 Linux 为教学载体）到 XNU/Darwin 与 Apple 面试 | Phases 0–8 complete |
| [ROS 2](topics/ros2/index.html) | 机器人中间件：从第一个 node 到一台在 Gazebo 里建图、导航的仿真机器人，脚下的内核始终在视野里（Jazzy LTS） | Phases 0–7 complete |
| [Parallel Programming](topics/parallel-programming/index.html) | 共享内存并行：线程、锁、内存模型、无锁结构、OpenMP 与 NEON，每一步都在这台 Mac 上实测 | Phases 0–7 complete (OpenMP labs unrun: libomp not installed) |
| [GPU Programming with CUDA](topics/gpu-cuda/index.html) | 从 warp 到驱动：在云端 NVIDIA GPU 上写、测、剖析 CUDA 内核，每课配一个在这台 Mac 上实测的 Metal 孪生实验（CUDA 13.x，sm_75 起） | Phases 0–7 complete (CUDA labs unrun until a GPU account exists; Metal twins measured) |
| [LLM Inference Kernels (SGLang)](topics/llm-inference-kernels/index.html) | 推理引擎脚下的 GPU 内核：以 SGLang v0.5.22 为引擎，九个阶段从栈到接入点，每课一个在这台 Mac 上实测的 Metal 孪生实验（云端实验未运行） | Phases 0–8 complete (cloud labs unrun until a GPU account exists; Metal twins measured) |
| [Quantum: from 1900 to Today](topics/quantum/index.html) | 量子从头讲到今天：1900 年的危机、波函数、测量与纠缠，第一次量子革命的技术，以及量子计算、通信、传感的真实进展；交互模拟 + Python 实验 | Lab setup and Phases 0–12 complete (13 lessons; labs run, output on the pages) |

## Layout

```
index.html                    topic hub
assets/style.css              tokens, light/dark, layout
assets/diagram.js             diagram stepper (play / step / reset, ← → space)
assets/quiz.js                checkpoint quiz (localStorage only)
assets/fonts/hebrew/          Hebrew font (OFL), loaded only where Hebrew appears
assets/topics.js              topic map: categories, topics, relations
assets/continue.js            hub: "continue learning" (the lesson last opened, localStorage only)
topics/<topic>/index.html     phase map + roadmap diagram
topics/<topic>/phase-N-*/     one page per phase
scripts/check-site.mjs        site check: links, page types, no other hosts, skeletons, baseline (node, no deps)
scripts/check-site.test.mjs   self-test for the site check (node --test)
docs/agent/                   Shadow project memory
```

## Writing a phase

Follow `docs/authoring/PAGE_CONTRACT.md` (page skeleton, bilingual pairing, diagrams, code, quiz, bibliography, checks) and the topic's syllabus under `docs/authoring/`. Copy `topics/kernel-engineering/phase-1-boot-and-processes/index.html` as the exemplar. Sections in order: 目标 → 前置 → 核心概念 → 对照表 → 动画图解 → 动手实验 → 自测 → 资料 → 参考书目。

An animated diagram is an inline `<svg data-diagram data-captions='[...]'>` whose parts carry `data-step="N"`; `assets/diagram.js` adds the controls. Step 0 is the full picture; steps 1..N highlight that step's parts and dim the rest. Use `class="pulse"` or `class="flow"` on a part for continuous motion.

Check before committing (details and what to look for in `docs/authoring/VERIFICATION.md`):

```
node scripts/check-site.mjs                                   # structure, captions, devices, glyphs (CI runs this)
node --test scripts/check-site.test.mjs                       # the checker's own tests (CI runs this)
node scripts/check-site.mjs --write-baseline                 # list a new page or key (add --allow-removals to drop one)
sh scripts/leak-scan.sh --against main <changed pages>        # no Chinese leaking into English mode
sh scripts/render-diagram.sh <page> <0|1|2> all               # a diagram step by step, desktop and 390 px phone
sh scripts/render-page.sh <page>                              # a whole page, light / dark / phone
sh scripts/probe-rail.sh                                      # the lesson rail, after a rail or CSS change
node scripts/probe-header.mjs                                 # how the header docks, after a header change
```

The browser scripts need a headless Chromium (Google Chrome on macOS is found on its own; on Linux install `chromium` or set `LG_BROWSER`) and write only under `.renders/`, which is gitignored.
