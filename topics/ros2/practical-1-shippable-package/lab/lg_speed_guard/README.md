# lg_speed_guard

A ROS 2 (Jazzy) node that keeps a mobile robot from driving into things. It sits between whatever
commands the robot (teleop, a planner) and the base controller:

```
cmd_vel_in (geometry_msgs/Twist) ──► speed_guard ──► cmd_vel (geometry_msgs/Twist)
scan (sensor_msgs/LaserScan) ──────►
```

## Requirements and the tests that check them

| ID | Requirement | Checked by |
| --- | --- | --- |
| R1 | Forward and reverse speed never exceed `max_speed`. | `LimitForward.NeverAboveMaxSpeed`, `LimitForward.ReversingIsAllowedButClamped` |
| R2 | At `stop_distance` or closer, forward speed is 0. | `LimitForward.StopsAtOrInsideStopDistance`, `test_stops_in_front_of_obstacle` |
| R3 | Between `stop_distance` and `slow_distance` the cap falls linearly; beyond `slow_distance` the request passes unchanged. | `LimitForward.RampsLinearlyInBetween`, `LimitForward.FreeRoadKeepsTheRequest`, `test_slows_down`, `test_free_road` |
| R4 | Only valid returns within `forward_fov_deg` straight ahead count (NaN, inf and out-of-range readings are ignored). | `NearestAhead.IgnoresInvalidAndSideReturns` |
| R5 | With no scan for `scan_timeout` seconds, the node publishes a zero command (fail safe). | `test_stops_without_scan` |
| R6 | A parameter change that would make `slow_distance <= stop_distance` or `max_speed <= 0` is rejected, and the old values stay in force. | `CheckLimits.RejectsNonsense`, `test_rejects_bad_parameters` |

Turning (`angular.z`) always passes through unchanged. Unit tests (`test/test_speed_limit.cpp`) check the rule
on its own; launch tests (`test/test_speed_guard_launch.py`) start the node and check it through its topics
and its parameter service.

## Build, test, run

```
colcon build --packages-select lg_speed_guard
colcon test --packages-select lg_speed_guard; colcon test-result --verbose
ros2 launch lg_speed_guard speed_guard.launch.py
```

`colcon test` returns 0 even when tests fail; `colcon test-result` is the one whose exit status counts.
The launch test runs in a ROS domain of its own only when `ROS_DOMAIN_ID` is unset; where it is set (the
course's lab container sets 42), run `env -u ROS_DOMAIN_ID colcon test ...`.

Or in Docker: `docker build -t lg_speed_guard . && docker run --rm lg_speed_guard`.

## Parameters

| Name | Default | Meaning |
| --- | --- | --- |
| `stop_distance` | 0.3 | metres; at or below, forward speed is 0 |
| `slow_distance` | 1.0 | metres; at or above, no extra limit |
| `max_speed` | 0.5 | m/s; cap on forward and reverse speed |
| `forward_fov_deg` | 60.0 | width of the sector straight ahead that counts |
| `scan_timeout` | 0.5 | seconds without a scan before stopping |
