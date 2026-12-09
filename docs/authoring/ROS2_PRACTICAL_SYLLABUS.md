# ROS 2 — practical track (authoring spec)

Topic id `ros2`, folders `topics/ros2/practical-N-<slug>/`, progress keys `ros2/practical-N` (N from 1).
Part of the site-wide plan in `PRACTICAL_TRACKS.md`; page rules in `PAGE_CONTRACT.md` ("Practical stage
pages"). Started on the Founder's message of 2026-12-07.

## Why this track exists

The eight phases build a simulated robot that maps and navigates, and Phase 7 ends with a small Python
capstone. A learner finishes knowing the mechanisms but has not yet shipped a C++ package with traced
requirements, tests at two levels, an image and green CI, run a robot through a scripted mission and
reported on it, or diagnosed a field issue from a recording. Robotics postings ask for exactly those:
C++ and ROS 2, testing and CI, simulation, debugging on real systems, and latency awareness.

## Stages

| Stage | Folder | Work delivered | Estimate |
| --- | --- | --- | --- |
| Practical 1 | `practical-1-shippable-package` | repository `lg_speed_guard`: code, 7 unit + 5 launch tests, Dockerfile, CI, README with requirements table | 2 weeks |
| Practical 2 | (planned) | a scripted Nav2 + SLAM mission in headless Gazebo Harmonic, a bag and a mission report | 3 weeks |
| Practical 3 | (planned) | post-mortems for recorded scenarios with planted faults (QoS mismatch, executor deadlock, TF timing, slow callback) | 2 weeks |
| Practical 4 | (planned) | an end-to-end latency report across executors and middlewares, with error bars and scripts | 3 weeks |

### Practical 1 · A package you could ship

- **Task**: `lg_speed_guard`, an ament_cmake package with one C++ node `speed_guard` between `cmd_vel_in`
  and `cmd_vel`, limiting forward speed by the nearest valid `scan` return ahead. Requirements R1–R6 on the
  page (max speed, stop distance, linear ramp, forward sector and invalid readings, stale-scan stop,
  rejected parameters keep old values). The rule lives in a ROS-free library.
- **Reference solution**: `lab/lg_speed_guard/`. `.github/workflows/ros2-practical.yml` runs it on
  ubuntu-24.04 and ubuntu-24.04-arm: setup-ros@v0.7 then plain colcon (build, `source install/setup.bash`,
  test, test-result), and a Docker job (image build, node starts, tests in a clean `ros:jazzy-ros-base`).
- **Learner's environment**: sources in `/share/lg_speed_guard` (the Mac's `~/ros2-lab/share`), symlinked
  into `/root/ws/src`; git and `docker build` on the Mac.
- **Done when**: the seven acceptance criteria on the page. CI on GitHub, or the local clean-container
  route, both count.
- **Diagram**: inputs, node with the rule library, output, and where each test layer looks.

Facts found while building it (2026-12-07), all shown on the page with real output:

- `colcon test` exits 0 when tests fail; `colcon test-result` exits 1.
- `kill` of a backgrounded `ros2 run` leaves the node process running; a stray node in the same domain
  turned the launch test red.
- `run_test_isolated.py` keeps an existing `ROS_DOMAIN_ID`; the lab container sets 42, so learners run
  `env -u ROS_DOMAIN_ID colcon test` there.
- On GitHub runners, `action-ros-ci@v0.4` failed the launch test with `librcl_action.so: cannot open shared
  object file`, and plain colcon without sourcing the workspace failed with `package 'lg_speed_guard' not
  found`. Neither happened in the container; causes not found. The page reports both as they happened.
- `ament_lint_auto` was dropped from the reference package; lint has not been run on it.

### Practicals 2 to 4

One paragraph each until they are built.

- **2 · A simulated robot on a mission.** A URDF robot in headless Gazebo Harmonic, slam_toolbox then Nav2,
  a mission script with waypoints and a success check, a recorded bag, and a report: success rate over N
  runs, time to goal, recovery behaviours seen. Aim: it runs in CI without a GPU (software rendering); not yet tried.
- **3 · The field-issue range.** Bags plus small launch setups that reproduce four faults from a symptom
  only; tools `ros2 doctor`, `ros2 topic info -v`, tracing, gdb. Post-mortems as in Parallel Practical 1.
- **4 · Latency and real time.** Measure publish-to-callback latency with ros2_tracing across executors
  (single, multi-threaded, events) and two rmw implementations; report distributions, not means.
