#include "lg_speed_guard/speed_limit.hpp"

#include <algorithm>
#include <cmath>
#include <limits>

namespace lg_speed_guard
{

const char * check_limits(const Limits & l)
{
  if (!(l.stop_distance >= 0.0)) {return "stop_distance must be >= 0";}
  if (!(l.slow_distance > l.stop_distance)) {return "slow_distance must be > stop_distance";}
  if (!(l.max_speed > 0.0)) {return "max_speed must be > 0";}
  return "";
}

double nearest_ahead(
  const std::vector<float> & ranges, double angle_min, double angle_increment,
  double range_min, double range_max, double half_fov)
{
  double nearest = std::numeric_limits<double>::infinity();
  for (std::size_t i = 0; i < ranges.size(); ++i) {
    const double angle = angle_min + static_cast<double>(i) * angle_increment;
    if (std::fabs(angle) > half_fov) {continue;}
    const double r = ranges[i];
    if (!std::isfinite(r) || r < range_min || r > range_max) {continue;}
    nearest = std::min(nearest, r);
  }
  return nearest;
}

double limit_forward(double requested, double nearest, const Limits & l)
{
  const double clamped = std::clamp(requested, -l.max_speed, l.max_speed);
  if (clamped <= 0.0) {return clamped;}           // standing still or reversing
  if (nearest <= l.stop_distance) {return 0.0;}
  if (nearest >= l.slow_distance) {return clamped;}
  // Linear ramp between the two distances.
  const double scale = (nearest - l.stop_distance) / (l.slow_distance - l.stop_distance);
  return std::min(clamped, l.max_speed * scale);
}

}  // namespace lg_speed_guard
