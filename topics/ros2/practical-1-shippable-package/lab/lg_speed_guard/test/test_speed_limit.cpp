#include <gtest/gtest.h>

#include <cmath>
#include <limits>
#include <string>
#include <vector>

#include "lg_speed_guard/speed_limit.hpp"

using lg_speed_guard::check_limits;
using lg_speed_guard::Limits;
using lg_speed_guard::limit_forward;
using lg_speed_guard::nearest_ahead;

namespace
{
const Limits kLimits{0.3, 1.0, 0.5};
const double kInf = std::numeric_limits<double>::infinity();
}

TEST(LimitForward, FreeRoadKeepsTheRequest) {
  EXPECT_DOUBLE_EQ(limit_forward(0.4, kInf, kLimits), 0.4);
  EXPECT_DOUBLE_EQ(limit_forward(0.4, 1.0, kLimits), 0.4);
}

TEST(LimitForward, NeverAboveMaxSpeed) {
  EXPECT_DOUBLE_EQ(limit_forward(2.0, kInf, kLimits), 0.5);
}

TEST(LimitForward, StopsAtOrInsideStopDistance) {
  EXPECT_DOUBLE_EQ(limit_forward(0.4, 0.3, kLimits), 0.0);
  EXPECT_DOUBLE_EQ(limit_forward(0.4, 0.1, kLimits), 0.0);
}

TEST(LimitForward, RampsLinearlyInBetween) {
  // Halfway between 0.3 and 1.0 the cap is half of max_speed.
  EXPECT_NEAR(limit_forward(0.5, 0.65, kLimits), 0.25, 1e-9);
  // A request below the cap is kept.
  EXPECT_NEAR(limit_forward(0.1, 0.65, kLimits), 0.1, 1e-9);
}

TEST(LimitForward, ReversingIsAllowedButClamped) {
  EXPECT_DOUBLE_EQ(limit_forward(-0.2, 0.1, kLimits), -0.2);
  EXPECT_DOUBLE_EQ(limit_forward(-3.0, 0.1, kLimits), -0.5);
}

TEST(NearestAhead, IgnoresInvalidAndSideReturns) {
  // Five beams at -90, -45, 0, 45, 90 degrees.
  const double inc = M_PI / 4.0;
  std::vector<float> r{0.2f, 5.0f, std::nanf(""), 0.05f, 0.4f};
  // Only -30..30 degrees counts: the 0-degree beam is NaN, so nothing valid.
  EXPECT_TRUE(std::isinf(nearest_ahead(r, -M_PI / 2, inc, 0.1, 10.0, M_PI / 6)));
  // Widen to +/-50 degrees: -45 (5.0) and 45 (0.05, below range_min) remain; 5.0 wins.
  EXPECT_DOUBLE_EQ(nearest_ahead(r, -M_PI / 2, inc, 0.1, 10.0, 50.0 * M_PI / 180.0), 5.0);
}

TEST(CheckLimits, RejectsNonsense) {
  EXPECT_STREQ(check_limits(kLimits), "");
  EXPECT_STRNE(check_limits(Limits{1.0, 0.5, 0.5}), "");
  EXPECT_STRNE(check_limits(Limits{0.3, 1.0, 0.0}), "");
}
