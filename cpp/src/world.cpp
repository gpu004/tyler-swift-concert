#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <limits>
#include <vector>

#include "escape_office/constants.hpp"
#include "escape_office/game.hpp"

namespace escape_office {
namespace {

struct Cell {
  int x = 0;
  int y = 0;
};

constexpr std::array<Cell, 4> kNeighbours{{{1, 0}, {-1, 0}, {0, 1}, {0, -1}}};

Cell cellOf(Vec2 point) {
  return {static_cast<int>(std::floor(point.x)),
          static_cast<int>(std::floor(point.y))};
}

bool inside(int x, int y) {
  return x >= 0 && y >= 0 && x < kMapSize && y < kMapSize;
}

template <typename Value>
Value gridAt(const Grid<Value>& grid, int x, int y) {
  return grid[static_cast<std::size_t>(y)][static_cast<std::size_t>(x)];
}

}

float distanceBetween(Vec2 first, Vec2 second) {
  return std::hypot(first.x - second.x, first.y - second.y);
}

char Game::tileAt(int x, int y) const {
  return inside(x, y) ? gridAt(map, x, y) : '#';
}

bool Game::isSolid(Vec2 point) const {
  const Cell cell = cellOf(point);
  const char tile = tileAt(cell.x, cell.y);
  if (tile == 'D' || tile == 'S') {
    return gridAt(doorProgress, cell.x, cell.y) < 1.0F;
  }
  return tile != '.';
}

bool Game::canOccupy(Vec2 point) const {
  return !isSolid({point.x - kBodyRadius, point.y - kBodyRadius}) &&
         !isSolid({point.x + kBodyRadius, point.y - kBodyRadius}) &&
         !isSolid({point.x - kBodyRadius, point.y + kBodyRadius}) &&
         !isSolid({point.x + kBodyRadius, point.y + kBodyRadius});
}

void Game::moveBody(Vec2& body, Vec2 offset) const {
  const float longest = std::max(std::abs(offset.x), std::abs(offset.y));
  const int steps = std::max(1, static_cast<int>(std::ceil(longest / 0.1F)));
  const float stepX = offset.x / static_cast<float>(steps);
  const float stepY = offset.y / static_cast<float>(steps);
  for (int step = 0; step < steps; ++step) {
    if (canOccupy({body.x + stepX, body.y})) {
      body.x += stepX;
    }
    if (canOccupy({body.x, body.y + stepY})) {
      body.y += stepY;
    }
  }
}

float Game::castRay(Vec2 origin, float angle, float maxDistance) const {
  const float directionX = std::cos(angle);
  const float directionY = std::sin(angle);
  Cell cell = cellOf(origin);
  constexpr float infinity = std::numeric_limits<float>::infinity();
  const float deltaX =
      directionX == 0.0F ? infinity : std::abs(1.0F / directionX);
  const float deltaY =
      directionY == 0.0F ? infinity : std::abs(1.0F / directionY);
  const float insideX = origin.x - static_cast<float>(cell.x);
  const float insideY = origin.y - static_cast<float>(cell.y);
  float sideX = (directionX < 0.0F ? insideX : 1.0F - insideX) * deltaX;
  float sideY = (directionY < 0.0F ? insideY : 1.0F - insideY) * deltaY;
  float distance = 0.0F;
  while (distance < maxDistance) {
    if (sideX < sideY) {
      distance = sideX;
      sideX += deltaX;
      cell.x += directionX < 0.0F ? -1 : 1;
    } else {
      distance = sideY;
      sideY += deltaY;
      cell.y += directionY < 0.0F ? -1 : 1;
    }
    if (isSolid({static_cast<float>(cell.x) + 0.5F,
                 static_cast<float>(cell.y) + 0.5F})) {
      break;
    }
  }
  return std::min(distance, maxDistance);
}

bool Game::hasLineOfSight(Vec2 from, Vec2 to) const {
  const float distance = distanceBetween(from, to);
  const float angle = std::atan2(to.y - from.y, to.x - from.x);
  return castRay(from, angle, distance) >= distance;
}

bool Game::hasClearPath(Vec2 from, Vec2 to) const {
  const float distance = std::max(0.01F, distanceBetween(from, to));
  const Vec2 side{(from.y - to.y) / distance * kBodyRadius,
                  (to.x - from.x) / distance * kBodyRadius};
  return hasLineOfSight({from.x - side.x, from.y - side.y},
                        {to.x - side.x, to.y - side.y}) &&
         hasLineOfSight({from.x + side.x, from.y + side.y},
                        {to.x + side.x, to.y + side.y});
}

Grid<int> Game::flowField(Vec2 target, bool throughDoors) const {
  Grid<int> field{};
  for (auto& row : field) {
    row.fill(-1);
  }
  std::vector<Cell> queue{cellOf(target)};
  field[static_cast<std::size_t>(queue.front().y)]
       [static_cast<std::size_t>(queue.front().x)] = 0;
  for (std::size_t head = 0; head < queue.size(); ++head) {
    const Cell current = queue[head];
    const int distance = gridAt(field, current.x, current.y);
    for (const Cell& step : kNeighbours) {
      const Cell next{current.x + step.x, current.y + step.y};
      if (!inside(next.x, next.y) || gridAt(field, next.x, next.y) != -1) {
        continue;
      }
      const bool open = !isSolid({static_cast<float>(next.x) + 0.5F,
                                  static_cast<float>(next.y) + 0.5F}) ||
                        (throughDoors && tileAt(next.x, next.y) == 'D');
      if (open) {
        field[static_cast<std::size_t>(next.y)]
             [static_cast<std::size_t>(next.x)] = distance + 1;
        queue.push_back(next);
      }
    }
  }
  return field;
}

Vec2 flowDirection(const Grid<int>& field, Vec2 from) {
  const Cell cell = cellOf(from);
  const int here = inside(cell.x, cell.y) ? gridAt(field, cell.x, cell.y) : -1;
  int best = here < 0 ? std::numeric_limits<int>::max() : here;
  Cell target = cell;
  for (const Cell& step : kNeighbours) {
    const Cell next{cell.x + step.x, cell.y + step.y};
    if (!inside(next.x, next.y)) {
      continue;
    }
    const int value = gridAt(field, next.x, next.y);
    if (value >= 0 && value < best) {
      best = value;
      target = next;
    }
  }
  const float dx = static_cast<float>(target.x) + 0.5F - from.x;
  const float dy = static_cast<float>(target.y) + 0.5F - from.y;
  const float length = std::hypot(dx, dy);
  return length < 0.001F ? Vec2{} : Vec2{dx / length, dy / length};
}

}
