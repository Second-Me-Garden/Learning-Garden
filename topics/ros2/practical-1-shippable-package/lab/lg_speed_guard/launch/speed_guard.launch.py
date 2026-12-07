from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument
from launch.substitutions import LaunchConfiguration, PathJoinSubstitution
from launch_ros.actions import Node
from launch_ros.substitutions import FindPackageShare


def generate_launch_description():
    params = LaunchConfiguration('params')
    return LaunchDescription([
        DeclareLaunchArgument(
            'params',
            default_value=PathJoinSubstitution(
                [FindPackageShare('lg_speed_guard'), 'config', 'speed_guard.yaml']),
            description='YAML file with the speed_guard parameters'),
        Node(
            package='lg_speed_guard',
            executable='speed_guard',
            name='speed_guard',
            parameters=[params],
            output='screen'),
    ])
