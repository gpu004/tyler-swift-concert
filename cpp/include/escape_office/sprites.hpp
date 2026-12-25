#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <initializer_list>
#include <string_view>

#include "escape_office/game.hpp"

namespace escape_office {

inline constexpr int kPictureSize = 64;

enum class Pose : std::uint8_t { WalkLeft, WalkRight, Attack, Dead };

class Picture {
 public:
  void rectangle(int x, int y, int width, int height, std::uint32_t color);
  void ellipse(int centerX, int centerY, int radiusX, int radiusY,
               std::uint32_t color);
  void polygon(std::initializer_list<Vec2> points, std::uint32_t color);
  void text(int x, int y, std::string_view value, std::uint32_t color);
  void noise(int count, std::initializer_list<std::uint32_t> colors);
  [[nodiscard]] std::uint32_t sample(float u, float v) const;

 private:
  void pixel(int x, int y, std::uint32_t color);
  std::array<std::uint32_t,
             static_cast<std::size_t>(kPictureSize* kPictureSize)>
      pixels_{};
  std::uint32_t seed_ = 13U;
};

class Assets {
 public:
  Assets();
  [[nodiscard]] const Picture& wall(char tile) const;
  [[nodiscard]] const Picture& exitDoor(bool elevator) const;
  [[nodiscard]] const Picture& enemy(EnemyType type, Pose pose) const;
  [[nodiscard]] const Picture& pickup(PickupType type) const;
  [[nodiscard]] const Picture& printer(bool exploded) const;
  [[nodiscard]] const Picture& memo() const { return memo_; }
  [[nodiscard]] const Picture& carpet() const { return carpet_; }
  [[nodiscard]] const Picture& ceiling() const { return ceiling_; }

 private:
  Picture concrete_;
  Picture cubicle_;
  Picture glass_;
  Picture whiteboard_;
  Picture secret_;
  Picture door_;
  Picture elevator_;
  Picture street_;
  Picture carpet_;
  Picture ceiling_;
  Picture memo_;
  Picture printer_;
  Picture brokenPrinter_;
  std::array<Picture, 7> pickups_;
  std::array<std::array<Picture, 4>, 4> enemies_;
};

[[nodiscard]] bool insidePolygon(std::initializer_list<Vec2> points,
                                 Vec2 point);

}
