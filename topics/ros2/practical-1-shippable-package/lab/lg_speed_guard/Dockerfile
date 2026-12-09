# Build stage: compile the package without its tests.
FROM ros:jazzy-ros-base AS build
WORKDIR /ws
COPY . src/lg_speed_guard
RUN . /opt/ros/jazzy/setup.sh \
 && colcon build --cmake-args -DBUILD_TESTING=OFF -DCMAKE_BUILD_TYPE=Release

# Run stage: the same base image plus the installed package, nothing else.
FROM ros:jazzy-ros-base
COPY --from=build /ws/install /ws/install
ENTRYPOINT ["/bin/bash", "-c", "source /ws/install/setup.bash && exec \"$@\"", "--"]
CMD ["ros2", "launch", "lg_speed_guard", "speed_guard.launch.py"]
