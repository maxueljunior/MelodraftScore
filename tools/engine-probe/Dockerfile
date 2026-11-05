# Toolchain for building MuseScore Studio 4.7.6 to WebAssembly.
# Versions match upstream: buildscripts/ci/linux/setup.sh (EMSDK 4.0.7) and
# .github/workflows/build_wasm.yml (Qt 6.10.2, wasm_singlethread).
FROM emscripten/emsdk:4.0.7

RUN apt-get update && apt-get install -y --no-install-recommends \
    ninja-build ccache python3-pip python3-venv file p7zip-full unzip git \
    libglib2.0-0 libegl1 libgl1 libxkbcommon0 libfontconfig1 libdbus-1-3 libfreetype6 \
    libgl1-mesa-dev

RUN python3 -m venv /opt/aqt && /opt/aqt/bin/pip install --quiet aqtinstall
RUN /opt/aqt/bin/aqt install-qt linux desktop 6.10.2 linux_gcc_64 -O /opt/qt -m qt5compat qtshadertools
RUN /opt/aqt/bin/aqt install-qt all_os wasm 6.10.2 wasm_singlethread -O /opt/qt -m qt5compat qtshadertools

# The image's CMake 3.22 is too old for the MNX module's dependencies.
RUN /opt/aqt/bin/pip install --quiet "cmake==3.31.*" && ln -sf /opt/aqt/bin/cmake /usr/local/bin/cmake

ENV QT_ROOT_DIR=/opt/qt/6.10.2/wasm_singlethread
ENV QT_HOST_PATH=/opt/qt/6.10.2/gcc_64
ENV CMAKE_TOOLCHAIN_FILE=/opt/qt/6.10.2/wasm_singlethread/lib/cmake/Qt6/qt.toolchain.cmake
ENV CCACHE_DIR=/work/ccache
ENV CMAKE_CXX_COMPILER_LAUNCHER=ccache
