# Escape the Office (C++)

A self-contained DOOM-style office raycaster built with C++20, SDL2, and
procedural graphics.

## Build and run

Install the system dependencies with `sudo apt install libsdl2-dev cmake`,
then build and launch:

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build
./build/escape_office
```

WASD moves, the mouse or left/right turns, left click or Space fires, right
click or F fires the confetti cannon, Shift dashes, E or Q starts Encore,
Enter starts or resumes, and Esc or P pauses.

Run `scripts/check.sh` for formatting, build, clang-tidy, tests, and headless
screenshots.
