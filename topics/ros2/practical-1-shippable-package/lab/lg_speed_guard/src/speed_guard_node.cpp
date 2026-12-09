// speed_guard: subscribes to cmd_vel_in and scan, publishes a limited cmd_vel.
#include <chrono>
#include <cmath>
#include <functional>
#include <limits>
#include <memory>
#include <string>
#include <vector>

#include "geometry_msgs/msg/twist.hpp"
#include "lg_speed_guard/speed_limit.hpp"
#include "rclcpp/rclcpp.hpp"
#include "sensor_msgs/msg/laser_scan.hpp"

using namespace std::chrono_literals;
using geometry_msgs::msg::Twist;
using sensor_msgs::msg::LaserScan;

namespace lg_speed_guard
{

class SpeedGuard : public rclcpp::Node
{
public:
  SpeedGuard()
  : Node("speed_guard")
  {
    limits_.stop_distance = declare_parameter("stop_distance", 0.3);
    limits_.slow_distance = declare_parameter("slow_distance", 1.0);
    limits_.max_speed = declare_parameter("max_speed", 0.5);
    half_fov_ = declare_parameter("forward_fov_deg", 60.0) * M_PI / 360.0;
    scan_timeout_ = rclcpp::Duration::from_seconds(declare_parameter("scan_timeout", 0.5));
    if (const char * err = check_limits(limits_); *err) {
      throw std::invalid_argument(err);
    }
    param_cb_ = add_on_set_parameters_callback(
      std::bind(&SpeedGuard::on_set_parameters, this, std::placeholders::_1));

    pub_ = create_publisher<Twist>("cmd_vel", 10);
    scan_sub_ = create_subscription<LaserScan>(
      "scan", rclcpp::SensorDataQoS(),
      [this](LaserScan::ConstSharedPtr msg) {on_scan(*msg);});
    cmd_sub_ = create_subscription<Twist>(
      "cmd_vel_in", 10, [this](Twist::ConstSharedPtr msg) {on_cmd(*msg);});
    RCLCPP_INFO(
      get_logger(), "stop %.2f m, slow %.2f m, max %.2f m/s, fov %.0f deg",
      limits_.stop_distance, limits_.slow_distance, limits_.max_speed,
      half_fov_ * 360.0 / M_PI);
  }

private:
  void on_scan(const LaserScan & s)
  {
    nearest_ = nearest_ahead(
      s.ranges, s.angle_min, s.angle_increment, s.range_min, s.range_max, half_fov_);
    last_scan_ = now();
    have_scan_ = true;
  }

  void on_cmd(const Twist & in)
  {
    Twist out = in;
    const bool fresh = have_scan_ && (now() - last_scan_) <= scan_timeout_;
    if (!fresh) {
      // Fail safe: without a recent scan we cannot see, so we do not move.
      RCLCPP_WARN_THROTTLE(get_logger(), *get_clock(), 2000, "no recent scan: stopping");
      out = Twist();
    } else {
      out.linear.x = limit_forward(in.linear.x, nearest_, limits_);
    }
    pub_->publish(out);
  }

  rcl_interfaces::msg::SetParametersResult on_set_parameters(
    const std::vector<rclcpp::Parameter> & params)
  {
    Limits next = limits_;
    for (const auto & p : params) {
      if (p.get_name() == "stop_distance") {next.stop_distance = p.as_double();}
      if (p.get_name() == "slow_distance") {next.slow_distance = p.as_double();}
      if (p.get_name() == "max_speed") {next.max_speed = p.as_double();}
    }
    rcl_interfaces::msg::SetParametersResult result;
    const char * err = check_limits(next);
    result.successful = (*err == '\0');
    result.reason = err;
    if (result.successful) {limits_ = next;}
    return result;
  }

  Limits limits_{};
  double half_fov_{};
  rclcpp::Duration scan_timeout_{0, 0};
  double nearest_{std::numeric_limits<double>::infinity()};
  rclcpp::Time last_scan_;
  bool have_scan_{false};
  rclcpp::Publisher<Twist>::SharedPtr pub_;
  rclcpp::Subscription<LaserScan>::SharedPtr scan_sub_;
  rclcpp::Subscription<Twist>::SharedPtr cmd_sub_;
  OnSetParametersCallbackHandle::SharedPtr param_cb_;
};

}  // namespace lg_speed_guard

int main(int argc, char ** argv)
{
  rclcpp::init(argc, argv);
  rclcpp::spin(std::make_shared<lg_speed_guard::SpeedGuard>());
  rclcpp::shutdown();
  return 0;
}
