cmake_minimum_required(VERSION 3.16)
project(lg_speed_guard)

if(CMAKE_CXX_COMPILER_ID MATCHES "GNU|Clang")
  add_compile_options(-Wall -Wextra -Wpedantic -Werror)
endif()
set(CMAKE_CXX_STANDARD 17)

find_package(ament_cmake REQUIRED)
find_package(rclcpp REQUIRED)
find_package(geometry_msgs REQUIRED)
find_package(sensor_msgs REQUIRED)

# The rule itself, with no ROS in it, so that it can be unit-tested on its own.
add_library(speed_limit src/speed_limit.cpp)
target_include_directories(speed_limit PUBLIC
  $<BUILD_INTERFACE:${CMAKE_CURRENT_SOURCE_DIR}/include>
  $<INSTALL_INTERFACE:include>)

add_executable(speed_guard src/speed_guard_node.cpp)
target_link_libraries(speed_guard speed_limit
  rclcpp::rclcpp ${geometry_msgs_TARGETS} ${sensor_msgs_TARGETS})

install(TARGETS speed_guard DESTINATION lib/${PROJECT_NAME})
install(TARGETS speed_limit ARCHIVE DESTINATION lib)
install(DIRECTORY launch config DESTINATION share/${PROJECT_NAME})

if(BUILD_TESTING)
  find_package(ament_cmake_gtest REQUIRED)
  ament_add_gtest(test_speed_limit test/test_speed_limit.cpp)
  target_link_libraries(test_speed_limit speed_limit)

  # Each launch test gets a ROS_DOMAIN_ID of its own (only when ROS_DOMAIN_ID is unset;
  # run "env -u ROS_DOMAIN_ID colcon test" where it is set), so that no other node on the
  # machine (a forgotten speed_guard, a parallel test) can talk to it.
  find_package(ament_cmake_ros REQUIRED)
  find_package(launch_testing_ament_cmake REQUIRED)
  add_launch_test(test/test_speed_guard_launch.py
    RUNNER "${ament_cmake_ros_DIR}/run_test_isolated.py"
    TIMEOUT 60)
endif()

ament_package()
