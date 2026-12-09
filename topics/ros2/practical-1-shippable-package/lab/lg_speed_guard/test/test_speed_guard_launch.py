"""Starts speed_guard and checks its behaviour through its topics."""
import time
import unittest

import launch
import launch_ros.actions
import launch_testing.actions
import pytest
import rclpy
from geometry_msgs.msg import Twist
from rcl_interfaces.msg import Parameter, ParameterType, ParameterValue
from rcl_interfaces.srv import SetParameters
from rclpy.qos import qos_profile_sensor_data
from sensor_msgs.msg import LaserScan


@pytest.mark.launch_test
def generate_test_description():
    node = launch_ros.actions.Node(
        package='lg_speed_guard', executable='speed_guard', name='speed_guard',
        parameters=[{'stop_distance': 0.3, 'slow_distance': 1.0, 'max_speed': 0.5}])
    return launch.LaunchDescription([node, launch_testing.actions.ReadyToTest()])


def scan(distance):
    s = LaserScan()
    s.angle_min, s.angle_max, s.angle_increment = -0.5, 0.5, 0.1
    s.range_min, s.range_max = 0.05, 10.0
    s.ranges = [distance] * 11
    return s


class TestSpeedGuard(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        rclpy.init()

    @classmethod
    def tearDownClass(cls):
        rclpy.shutdown()

    def setUp(self):
        self.node = rclpy.create_node('speed_guard_tester')
        self.out = []
        self.node.create_subscription(Twist, 'cmd_vel', self.out.append, 10)
        self.scan_pub = self.node.create_publisher(LaserScan, 'scan', qos_profile_sensor_data)
        self.cmd_pub = self.node.create_publisher(Twist, 'cmd_vel_in', 10)

    def tearDown(self):
        self.node.destroy_node()

    def drive(self, distance, speed, seconds=2.0):
        """Publish a scan and a command at 20 Hz; return the last output speed."""
        self.out.clear()
        cmd = Twist()
        cmd.linear.x = speed
        end = time.time() + seconds
        while time.time() < end:
            if distance is not None:
                self.scan_pub.publish(scan(distance))
            self.cmd_pub.publish(cmd)
            rclpy.spin_once(self.node, timeout_sec=0.05)
        self.assertTrue(self.out, 'speed_guard published nothing on cmd_vel')
        return self.out[-1].linear.x

    def test_free_road(self):
        self.assertAlmostEqual(self.drive(5.0, 0.4), 0.4, places=6)

    def test_slows_down(self):
        self.assertAlmostEqual(self.drive(0.65, 0.5), 0.25, places=6)

    def test_stops_in_front_of_obstacle(self):
        self.assertEqual(self.drive(0.2, 0.4), 0.0)

    def test_stops_without_scan(self):
        self.drive(5.0, 0.4)          # a fresh scan first
        time.sleep(1.0)               # then the scan goes stale
        self.assertEqual(self.drive(None, 0.4, seconds=1.0), 0.0)

    def set_double(self, name, value):
        """Ask speed_guard to change one parameter; return the SetParametersResult."""
        client = self.node.create_client(SetParameters, '/speed_guard/set_parameters')
        self.assertTrue(client.wait_for_service(timeout_sec=5.0))
        value = ParameterValue(type=ParameterType.PARAMETER_DOUBLE, double_value=value)
        future = client.call_async(
            SetParameters.Request(parameters=[Parameter(name=name, value=value)]))
        rclpy.spin_until_future_complete(self.node, future, timeout_sec=5.0)
        return future.result().results[0]

    def test_rejects_bad_parameters(self):
        result = self.set_double('slow_distance', 0.2)    # below stop_distance 0.3
        self.assertFalse(result.successful)
        self.assertEqual(result.reason, 'slow_distance must be > stop_distance')
        # The old value is still in force: halfway between 0.3 and 1.0 is still 0.25.
        self.assertAlmostEqual(self.drive(0.65, 0.5), 0.25, places=6)
