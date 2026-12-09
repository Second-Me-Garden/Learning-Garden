// The speed rule of lg_speed_guard, kept free of ROS so it can be tested alone.
#pragma once

#include <vector>

namespace lg_speed_guard
{

struct Limits
{
  double stop_distance;   // metres: at or below this, forward speed is 0
  double slow_distance;   // metres: at or above this, no extra limit
  double max_speed;       // m/s: the forward speed never exceeds this
};

// Returns an error message if the limits make no sense, or an empty string.
const char * check_limits(const Limits & l);

// Nearest valid range within +/- half_fov radians of straight ahead.
// Ranges outside [range_min, range_max], NaN and inf are ignored.
// Returns +inf when nothing valid is ahead.
double nearest_ahead(
  const std::vector<float> & ranges, double angle_min, double angle_increment,
  double range_min, double range_max, double half_fov);

// The forward speed to send, given the requested one and the nearest obstacle.
// Reversing (a negative request) is passed through, clamped to max_speed.
double limit_forward(double requested, double nearest, const Limits & l);

}  // namespace lg_speed_guard
