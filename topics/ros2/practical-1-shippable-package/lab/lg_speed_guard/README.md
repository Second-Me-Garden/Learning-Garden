# lg_speed_guard

A ROS 2 (Jazzy) node that keeps a mobile robot from driving into things. It sits between whatever
commands the robot (teleop, a planner) and the base controller:

```
cmd_vel_in (geometry_msgs/Twist) ──► speed_guard ──► cmd_vel (geometry_msgs/Twist)
scan (sensor_msgs/LaserScan) ──────►
```

- Forward speed is capped at `max_speed`.
- Within `slow_distance` of the nearest return in the forward sector (`forward_fov_deg`) the cap ramps down
  linearly; at `stop_distance` or closer, forward speed is 0. Reversing and turning pass through.
- If no scan has arrived for `scan_timeout` seconds, the node publishes a zero command (fail safe).
- Parameter updates that would make `slow_distance <= stop_distance` or `max_speed <= 0` are rejected.

## Build, test, run

```
colcon build --packages-select lg_speed_guard
colcon test --packages-select lg_speed_guard && colcon test-result --verbose
ros2 launch lg_speed_guard speed_guard.launch.py
```

Or in Docker: `docker build -t lg_speed_guard . && docker run --rm lg_speed_guard`.

## Parameters

| Name | Default | Meaning |
| --- | --- | --- |
| `stop_distance` | 0.3 | metres; at or below, forward speed is 0 |
| `slow_distance` | 1.0 | metres; at or above, no extra limit |
| `max_speed` | 0.5 | m/s; cap on forward and reverse speed |
| `forward_fov_deg` | 60.0 | width of the sector straight ahead that counts |
| `scan_timeout` | 0.5 | seconds without a scan before stopping |
