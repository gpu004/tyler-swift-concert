#include "escape_office/renderer.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <initializer_list>
#include <string>
#include <string_view>
#include <vector>

#include "escape_office/constants.hpp"
#include "escape_office/font.hpp"
#include "escape_office/game.hpp"
#include "escape_office/sprites.hpp"

namespace escape_office {
namespace {

constexpr std::uint32_t kInk = 0xFF0B0710U;
constexpr std::uint32_t kWhite = 0xFFFFFFFFU;
constexpr std::uint32_t kMuted = 0xFFBDB3C7U;
constexpr std::uint32_t kPink = 0xFFFF4FA3U;
constexpr std::uint32_t kGold = 0xFFFFD54FU;
constexpr std::uint32_t kRed = 0xFFE53935U;
constexpr std::uint32_t kGreen = 0xFF7CF29CU;
constexpr std::uint32_t kCyan = 0xFF7CF2FFU;
constexpr std::uint32_t kPanel = 0xFF2A2430U;
constexpr std::array<std::uint32_t, 6> kConfettiPalette{
    kPink, kGold, kCyan, kGreen, kWhite, 0xFFEAE4D8U};
constexpr float kHorizon = static_cast<float>(kViewHeight) / 2.0F;
constexpr float kHalfWidth = static_cast<float>(kFramebufferWidth) / 2.0F;
constexpr float kFogDistance = 14.0F;
constexpr int kCenterX = kFramebufferWidth / 2;
constexpr int kCenterY = kViewHeight / 2;

std::size_t pixelIndex(int x, int y) {
  return (static_cast<std::size_t>(y) *
          static_cast<std::size_t>(kFramebufferWidth)) +
         static_cast<std::size_t>(x);
}

float planeLength() {
  static const float length = std::tan(kFieldOfView / 2.0F);
  return length;
}

float projection() { return kHalfWidth / planeLength(); }

float channel(std::uint32_t color, unsigned int shift) {
  return static_cast<float>((color >> shift) & 0xFFU);
}

std::uint32_t pack(float red, float green, float blue) {
  const auto byte = [](float value) {
    return static_cast<std::uint32_t>(std::clamp(value, 0.0F, 255.0F));
  };
  return 0xFF000000U | (byte(red) << 16U) | (byte(green) << 8U) | byte(blue);
}

std::uint32_t shade(std::uint32_t color, float light) {
  return pack(channel(color, 16U) * light, channel(color, 8U) * light,
              channel(color, 0U) * light);
}

std::uint32_t mix(std::uint32_t from, std::uint32_t to, float amount) {
  const auto part = [from, to, amount](unsigned int shift) {
    return channel(from, shift) +
           ((channel(to, shift) - channel(from, shift)) * amount);
  };
  return pack(part(16U), part(8U), part(0U));
}

std::uint32_t rainbow(float phase) {
  return pack(150.0F + (std::sin(phase) * 105.0F),
              150.0F + (std::sin(phase + 2.1F) * 105.0F),
              150.0F + (std::sin(phase + 4.2F) * 105.0F));
}

float fog(float distance, float reach) {
  return std::max(reach < kFogDistance ? 0.07F : 0.22F,
                  1.0F - (distance / reach));
}

float fogDistance(const Game& game) {
  if (!game.level().dark || game.encoreTimer > 0.0F) {
    return kFogDistance;
  }
  return game.player.attackTimer > 0.0F ? kFogDistance * 0.6F
                                        : kFogDistance / 3.0F;
}

Pose poseFor(const Enemy& enemy) {
  if (!enemy.alive) {
    return Pose::Dead;
  }
  if (enemy.attackTimer > 0.0F || enemy.windup > 0.0F) {
    return Pose::Attack;
  }
  return static_cast<int>(enemy.walkPhase) % 2 == 0 ? Pose::WalkLeft
                                                    : Pose::WalkRight;
}

float pulse(float value) { return value - std::floor(value); }

int textWidth(std::string_view value, int scale) {
  return (static_cast<int>(value.size()) * kGlyphAdvance * scale) - scale;
}

}

Renderer::Renderer()
    : pixels_(static_cast<std::size_t>(kFramebufferWidth) *
                  static_cast<std::size_t>(kFramebufferHeight),
              kInk),
      depth_(static_cast<std::size_t>(kFramebufferWidth), 0.0F) {}

const std::vector<std::uint32_t>& Renderer::pixels() const { return pixels_; }

void Renderer::render(const Game& game, float seconds) {
  if (game.state == ScreenState::Title) {
    renderTitle(game, seconds);
    return;
  }
  if (game.state == ScreenState::Win) {
    renderWin(game, seconds);
    return;
  }
  if (game.state == ScreenState::Lose) {
    renderLose(game);
    return;
  }
  const float angle =
      game.player.angle + (std::sin(game.time * 70.0F) * game.shake * 0.05F);
  Camera camera;
  camera.position = game.player.position;
  camera.direction = {std::cos(angle), std::sin(angle)};
  camera.plane = {-camera.direction.y * planeLength(),
                  camera.direction.x * planeLength()};
  camera.reach = fogDistance(game);
  renderFloor(camera);
  renderWalls(game, camera);
  renderSprites(game, camera);
  renderParticles(game, camera);
  if (game.retro) {
    applyRetro();
  }
  if (game.party || game.encoreTimer > 0.0F) {
    applyDisco(game.time);
  }
  applyShake(game);
  applyFlash(kRed, game.damageFlash * 0.7F);
  applyFlash(kGold, game.pickupFlash * 0.6F);
  renderHud(game, seconds);
  if (game.state == ScreenState::Paused) {
    renderPaused();
  }
}

void Renderer::renderFloor(const Camera& camera) {
  const Vec2 left{camera.direction.x - camera.plane.x,
                  camera.direction.y - camera.plane.y};
  for (int y = (kViewHeight / 2) + 1; y < kViewHeight; ++y) {
    const float distance =
        0.5F * projection() / (static_cast<float>(y) - kHorizon);
    const float light = fog(distance, camera.reach);
    const float step = distance / kHalfWidth;
    Vec2 world{camera.position.x + (distance * left.x),
               camera.position.y + (distance * left.y)};
    for (int x = 0; x < kFramebufferWidth; ++x) {
      const float u = pulse(world.x);
      const float v = pulse(world.y);
      pixel(x, y, shade(assets_.carpet().sample(u, v), light));
      pixel(x, kViewHeight - 1 - y,
            shade(assets_.ceiling().sample(u, v), light * 0.9F));
      world.x += camera.plane.x * step;
      world.y += camera.plane.y * step;
    }
  }
}

void Renderer::renderWalls(const Game& game, const Camera& camera) {
  for (int column = 0; column < kFramebufferWidth; ++column) {
    const float lens = (static_cast<float>(column) / kHalfWidth) - 1.0F;
    const Vec2 ray{camera.direction.x + (camera.plane.x * lens),
                   camera.direction.y + (camera.plane.y * lens)};
    int mapX = static_cast<int>(std::floor(camera.position.x));
    int mapY = static_cast<int>(std::floor(camera.position.y));
    const float deltaX = ray.x == 0.0F ? 1.0e30F : std::abs(1.0F / ray.x);
    const float deltaY = ray.y == 0.0F ? 1.0e30F : std::abs(1.0F / ray.y);
    const float insideX = pulse(camera.position.x);
    const float insideY = pulse(camera.position.y);
    float sideX = (ray.x < 0.0F ? insideX : 1.0F - insideX) * deltaX;
    float sideY = (ray.y < 0.0F ? insideY : 1.0F - insideY) * deltaY;
    float distance = 0.0F;
    float u = 0.0F;
    bool vertical = false;
    char tile = '#';
    for (int steps = 0; steps < kMapSize * 2; ++steps) {
      vertical = sideX >= sideY;
      if (vertical) {
        distance = sideY;
        sideY += deltaY;
        mapY += ray.y < 0.0F ? -1 : 1;
      } else {
        distance = sideX;
        sideX += deltaX;
        mapX += ray.x < 0.0F ? -1 : 1;
      }
      tile = game.tileAt(mapX, mapY);
      if (tile == '.') {
        continue;
      }
      u = pulse(vertical ? camera.position.x + (distance * ray.x)
                         : camera.position.y + (distance * ray.y));
      if (tile == 'D' || tile == 'S') {
        const float open = game.doorProgress[static_cast<std::size_t>(mapY)]
                                            [static_cast<std::size_t>(mapX)];
        if (u < open) {
          continue;
        }
        u -= open;
      }
      break;
    }
    if (vertical ? ray.y > 0.0F : ray.x < 0.0F) {
      u = 1.0F - u;
    }
    distance = std::max(distance, 0.01F);
    depth_[static_cast<std::size_t>(column)] = distance;
    const Picture& texture =
        tile == 'E' ? assets_.exitDoor(game.level().exitName == "elevator")
                    : assets_.wall(tile);
    const float height = projection() / distance;
    const float top = kHorizon - (height / 2.0F);
    const float light = fog(distance, camera.reach) * (vertical ? 0.8F : 1.0F);
    const int start = static_cast<int>(std::ceil(std::max(0.0F, top)));
    const int end = static_cast<int>(
        std::ceil(std::min(static_cast<float>(kViewHeight), top + height)));
    for (int y = start; y < end; ++y) {
      const float v = (static_cast<float>(y) - top) / height;
      pixel(column, y, shade(texture.sample(u, v), light));
    }
  }
}

void Renderer::renderSprite(const Camera& camera, const Picture& picture,
                            Vec2 position, float size, float lift, float hurt) {
  const float dx = position.x - camera.position.x;
  const float dy = position.y - camera.position.y;
  const float depth = (dx * camera.direction.x) + (dy * camera.direction.y);
  if (depth <= 0.1F) {
    return;
  }
  const float scale = projection() / depth;
  const float across = (dy * camera.direction.x) - (dx * camera.direction.y);
  const float extent = scale * size;
  const float left = kHalfWidth + (across * scale) - (extent / 2.0F);
  const float bottom = kHorizon + (scale * (0.5F - lift));
  const float top = bottom - extent;
  const float light = fog(depth, camera.reach);
  const auto bound = [](float value, int limit) {
    return static_cast<int>(
        std::ceil(std::clamp(value, 0.0F, static_cast<float>(limit))));
  };
  const int endX = bound(left + extent, kFramebufferWidth);
  const int endY = bound(bottom, kViewHeight);
  for (int x = bound(left, kFramebufferWidth); x < endX; ++x) {
    if (depth >= depth_[static_cast<std::size_t>(x)]) {
      continue;
    }
    for (int y = bound(top, kViewHeight); y < endY; ++y) {
      const std::uint32_t color =
          picture.sample((static_cast<float>(x) - left) / extent,
                         (static_cast<float>(y) - top) / extent);
      if (color != 0U) {
        pixel(x, y, mix(shade(color, light), 0xFFFF2020U, hurt));
      }
    }
  }
}

void Renderer::renderSprites(const Game& game, const Camera& camera) {
  struct Billboard {
    const Picture* picture = nullptr;
    Vec2 position;
    float size = 1.0F;
    float lift = 0.0F;
    float hurt = 0.0F;
    float distance = 0.0F;
  };
  std::vector<Billboard> billboards;
  const auto add = [&billboards, &camera](const Picture& picture, Vec2 position,
                                          float size, float lift, float hurt) {
    billboards.push_back({&picture, position, size, lift, hurt,
                          distanceBetween(position, camera.position)});
  };
  for (const Enemy& enemy : game.enemies) {
    const float glow = enemy.windup > 0.0F ? 0.25F : 0.0F;
    add(assets_.enemy(enemy.type, poseFor(enemy)), enemy.position,
        enemy.type == EnemyType::Ceo ? 1.2F : 1.0F, 0.0F,
        enemy.hurtTimer > 0.0F ? 0.55F : glow);
  }
  for (const Pickup& pickup : game.pickups) {
    const bool cat = pickup.type == PickupType::Cat;
    if (pickup.active || cat) {
      const bool big = pickup.type == PickupType::Vinyl ||
                       pickup.type == PickupType::Keycard;
      const float hover =
          0.06F + (std::sin((game.time * 4.0F) + pickup.position.x) * 0.04F);
      add(assets_.pickup(pickup.type), pickup.position, big ? 0.5F : 0.4F,
          cat ? 0.0F : hover, 0.0F);
    }
  }
  for (const Printer& printer : game.printers) {
    add(assets_.printer(printer.exploded), printer.position, 0.65F, 0.0F, 0.0F);
  }
  for (const Memo& memo : game.memos) {
    add(assets_.memo(), memo.position, 0.3F, 0.35F, 0.0F);
  }
  std::ranges::sort(billboards, [](const Billboard& a, const Billboard& b) {
    return a.distance > b.distance;
  });
  for (const Billboard& item : billboards) {
    renderSprite(camera, *item.picture, item.position, item.size, item.lift,
                 item.hurt);
  }
}

void Renderer::renderParticles(const Game& game, const Camera& camera) {
  for (const Particle& particle : game.particles) {
    const float dx = particle.position.x - camera.position.x;
    const float dy = particle.position.y - camera.position.y;
    const float depth = (dx * camera.direction.x) + (dy * camera.direction.y);
    if (depth < 0.2F) {
      continue;
    }
    const float scale = projection() / depth;
    const float across = (dy * camera.direction.x) - (dx * camera.direction.y);
    const int x = static_cast<int>(std::floor(kHalfWidth + (across * scale)));
    const int y = static_cast<int>(
        std::floor(kHorizon + ((0.5F - particle.height) * scale)));
    const int size =
        std::clamp(static_cast<int>(std::round(scale * 0.03F)), 1, 6);
    for (int column = std::max(0, x);
         column < std::min(kFramebufferWidth, x + size); ++column) {
      if (depth < depth_[static_cast<std::size_t>(column)]) {
        for (int row = y; row < std::min(kViewHeight, y + size); ++row) {
          pixel(column, row,
                kConfettiPalette[static_cast<std::size_t>(particle.color)]);
        }
      }
    }
  }
}

void Renderer::applyRetro() {
  const std::size_t count = static_cast<std::size_t>(kFramebufferWidth) *
                            static_cast<std::size_t>(kViewHeight);
  for (std::size_t index = 0; index < count; ++index) {
    const std::uint32_t color = pixels_[index];
    const float light =
        (channel(color, 16U) + channel(color, 8U) + channel(color, 0U)) /
        765.0F;
    pixels_[index] =
        index < count / 2U
            ? pack(24.0F + (light * 310.0F), light * light * 150.0F,
                   70.0F + (light * 150.0F))
            : pack(light * 130.0F, light * 380.0F, 70.0F + (light * 330.0F));
  }
}

void Renderer::applyDisco(float time) {
  for (int y = 0; y < kViewHeight; ++y) {
    for (int x = 0; x < kFramebufferWidth; ++x) {
      const float phase = (static_cast<float>(x) * 0.02F) + (time * 5.0F);
      std::uint32_t& color = pixels_[pixelIndex(x, y)];
      color =
          pack(channel(color, 16U) * (0.85F + (std::sin(phase) * 0.35F)),
               channel(color, 8U) * (0.85F + (std::sin(phase + 2.1F) * 0.35F)),
               channel(color, 0U) * (0.85F + (std::sin(phase + 4.2F) * 0.35F)));
    }
  }
}

void Renderer::applyFlash(std::uint32_t color, float amount) {
  if (amount <= 0.0F) {
    return;
  }
  for (int y = 0; y < kViewHeight; ++y) {
    for (int x = 0; x < kFramebufferWidth; ++x) {
      blend(x, y, color, amount);
    }
  }
}

void Renderer::applyShake(const Game& game) {
  const int drop = static_cast<int>(
      std::round(std::abs(std::sin(game.time * 55.0F)) * game.shake * 10.0F));
  if (drop > 0) {
    const auto offset = static_cast<std::ptrdiff_t>(drop) * kFramebufferWidth;
    const auto end =
        static_cast<std::ptrdiff_t>(kViewHeight) * kFramebufferWidth;
    std::copy_backward(pixels_.begin(), pixels_.begin() + (end - offset),
                       pixels_.begin() + end);
  }
}

void Renderer::renderWeapon(const Game& game) {
  const Player& player = game.player;
  const int bobX = static_cast<int>(std::sin(player.walkPhase) * 3.0F);
  const int bobY =
      static_cast<int>(std::abs(std::cos(player.walkPhase)) * 3.0F);
  const int recoil = player.attackTimer > 0.0F ? 4 : 0;
  constexpr std::uint32_t skin = 0xFFF1C27DU;
  if (player.attackTimer > 0.0F && player.weapon == Weapon::Confetti) {
    const float kick = player.attackTimer * 70.0F;
    polygon({{151.0F, 160.0F},
             {142.0F, 113.0F + kick},
             {178.0F, 113.0F + kick},
             {169.0F, 160.0F}},
            0xFF7B1FA2U, 1.0F);
    rectangle(144, 122 + static_cast<int>(kick), 32, 4, kGold);
    rectangle(144, 146, 10, 14, skin);
    rectangle(166, 146, 10, 14, skin);
  } else if (player.staples > 0 || game.encoreTimer > 0.0F) {
    const int x = 146 + bobX;
    const int y = 134 + bobY + recoil;
    const auto left = static_cast<float>(x);
    const auto top = static_cast<float>(y);
    rectangle(x + 2, y + 16, 60, 10, 0xFF3A3A3AU);
    polygon({{left, top + 12.0F},
             {left + 62.0F, top + static_cast<float>(recoil)},
             {left + 65.0F, top + 6.0F + static_cast<float>(recoil)},
             {left, top + 19.0F}},
            0xFFC62828U, 1.0F);
    rectangle(x, y + 17, 64, 3, 0xFF8E0000U);
    rectangle(x + 54, y + 8 + recoil, 10, 2, 0xFFCFD8DCU);
    rectangle(x + 8, y + 5 + (recoil / 2), 32, 12, skin);
    rectangle(x + 6, y + 13, 20, 14, 0xFFE0AC69U);
    rectangle(x + 5, y + 21, 22, 3, kPink);
    rectangle(x + 9, y + 21, 3, 3, kGold);
    rectangle(x + 16, y + 21, 3, 3, kCyan);
  } else {
    const int x = 150 + bobX - (recoil * 8);
    const int y = 130 + bobY - (recoil * 3);
    rectangle(x, y, 78, 26, 0xFF263238U);
    for (int key = 0; key < 39; ++key) {
      rectangle(x + 3 + ((key % 13) * 6), y + 3 + ((key / 13) * 7), 4, 5,
                key % 7 == 0 ? kPink : 0xFFCFD8DCU);
    }
  }
}

void Renderer::renderCrosshair(const Game& game) {
  rectangle(kCenterX - 5, kCenterY, 3, 1, kWhite);
  rectangle(kCenterX + 3, kCenterY, 3, 1, kWhite);
  rectangle(kCenterX, kCenterY - 5, 1, 3, kWhite);
  rectangle(kCenterX, kCenterY + 3, 1, 3, kWhite);
  const float dash = 1.0F - (game.player.dashCooldown / kDashCooldown);
  rectangle(kCenterX - 5, kCenterY + 8, static_cast<int>(dash * 11.0F), 1,
            dash >= 1.0F ? kCyan : kMuted);
  if (game.hitMarker > 0.0F) {
    for (int step = 3; step < 7; ++step) {
      pixel(kCenterX + step, kCenterY + step, kPink);
      pixel(kCenterX - step, kCenterY + step, kPink);
      pixel(kCenterX + step, kCenterY - step, kPink);
      pixel(kCenterX - step, kCenterY - step, kPink);
    }
  }
  if (game.player.dashTimer > 0.0F) {
    for (int line = 0; line < 24; ++line) {
      const float angle =
          (static_cast<float>(line) / 24.0F * 2.0F * kPi) + (game.time * 9.0F);
      for (int step = 0; step < 60; ++step) {
        const float radius = 85.0F + (static_cast<float>(step) * 1.5F);
        const int x = kCenterX + static_cast<int>(std::cos(angle) * radius);
        const int y =
            kCenterY + static_cast<int>(std::sin(angle) * radius * 0.6F);
        if (y >= 0 && y < kViewHeight) {
          blend(x, y, kWhite, 0.5F);
        }
      }
    }
  }
}

void Renderer::renderObjective(const Game& game) {
  const Objective goal = game.objective();
  const Vec2 position = game.player.position;
  const Vec2 way =
      distanceBetween(goal.target, position) < 1.5F
          ? Vec2{goal.target.x - position.x, goal.target.y - position.y}
          : flowDirection(game.flowField(goal.target, true), position);
  const float angle = std::atan2(way.y, way.x) - game.player.angle;
  const auto corner = [angle](float x, float y) {
    return Vec2{static_cast<float>(kCenterX) + (x * std::cos(angle)) -
                    (y * std::sin(angle)),
                9.0F + (x * std::sin(angle)) + (y * std::cos(angle))};
  };
  polygon({corner(0.0F, -7.0F), corner(5.0F, 5.0F), corner(0.0F, 2.0F),
           corner(-5.0F, 5.0F)},
          kGold, 1.0F);
  centered(kCenterX, 19, goal.text, kWhite);
}

void Renderer::renderMinimap(const Game& game, float seconds) {
  constexpr int cell = 2;
  constexpr int left = kFramebufferWidth - (kMapSize * cell) - 4;
  constexpr int top = 4;
  const auto dot = [this](Vec2 point, int size, std::uint32_t color) {
    rectangle(left + static_cast<int>(point.x * cell) - (size / 2),
              top + static_cast<int>(point.y * cell) - (size / 2), size, size,
              color);
  };
  for (int y = 0; y < kMapSize * cell; ++y) {
    for (int x = 0; x < kMapSize * cell; ++x) {
      const char tile = game.tileAt(x / cell, y / cell);
      if (tile == '.') {
        blend(left + x, top + y, kInk, 0.55F);
      } else if (tile == 'D') {
        pixel(left + x, top + y, 0xFFC98A4BU);
      } else if (tile == 'E') {
        pixel(left + x, top + y, kGreen);
      } else {
        blend(left + x, top + y, 0xFFD6CCE0U, 0.65F);
      }
    }
  }
  for (const Enemy& enemy : game.enemies) {
    if (enemy.awake && enemy.alive) {
      dot(enemy.position, enemy.type == EnemyType::Ceo ? 4 : 2, 0xFFFF5A5AU);
    }
  }
  dot(game.objective().target, pulse(seconds * 2.0F) < 0.5F ? 4 : 2, kGold);
  const Vec2 player = game.player.position;
  dot(player, 3, kCyan);
  dot({player.x + std::cos(game.player.angle),
       player.y + std::sin(game.player.angle)},
      1, kCyan);
}

void Renderer::renderCombo(const Game& game) {
  if (game.combo >= 2) {
    text(6, 6, "x" + std::to_string(game.combo), kPink, 2);
    text(6, 23, "COMBO", kWhite);
    rectangle(6, 32, static_cast<int>(game.comboTimer / kComboSeconds * 36.0F),
              2, kGold);
  }
  for (const Enemy& enemy : game.enemies) {
    if (enemy.type == EnemyType::Ceo && enemy.awake && enemy.alive) {
      rectangle(80, 40, 160, 9, kInk);
      rectangle(81, 41, (158 * enemy.health) / statsFor(EnemyType::Ceo).health,
                7, game.allHands ? kRed : 0xFFB388FFU);
      centered(kCenterX, 41, "THE CEO", kWhite);
    }
  }
}

void Renderer::renderFace(const Game& game, float seconds) {
  constexpr int x = 146;
  constexpr int y = 165;
  const float health =
      static_cast<float>(game.player.health) / static_cast<float>(kMaxHealth);
  const int look = static_cast<int>(std::round(std::sin(seconds * 1.4F)));
  rectangle(x, y, 28, 31, 0xFF1A141EU);
  rectangle(x + 5, y + 5, 18, 21, 0xFFF1C27DU);
  rectangle(x + 4, y + 2, 20, 5, 0xFF8D5524U);
  rectangle(x + 4, y + 2, 3, 14, 0xFF8D5524U);
  rectangle(x + 21, y + 2, 3, 14, 0xFF8D5524U);
  rectangle(x + 9 + look, y + 11, 3, 3, kWhite);
  rectangle(x + 16 + look, y + 11, 3, 3, kWhite);
  rectangle(x + 10 + look, y + 12, 1, 2, kInk);
  rectangle(x + 17 + look, y + 12, 1, 2, kInk);
  const bool pained = game.damageFlash > 0.0F || health <= 0.3F;
  rectangle(x + 11, y + 20, 7, pained ? 3 : 1, 0xFF7B1F1FU);
  if (!pained && health > 0.6F) {
    rectangle(x + 10, y + 19, 1, 1, 0xFF7B1F1FU);
    rectangle(x + 18, y + 19, 1, 1, 0xFF7B1F1FU);
  }
  if (health <= 0.6F) {
    rectangle(x + 7, y + 16, 2, 2, kRed);
  }
}

void Renderer::renderStatusBar(const Game& game, float seconds) {
  const auto panel = [this](int x, int width, std::string_view label,
                            std::string_view value, std::uint32_t color) {
    rectangle(x, 164, width, 33, kPanel);
    centered(x + (width / 2), 168, value, color, 2);
    centered(x + (width / 2), 187, label, kMuted);
  };
  const Player& player = game.player;
  const bool warning = game.minutesLeft() < kClockWarningMinutes;
  const std::uint32_t alarm = pulse(seconds * 2.0F) < 0.5F ? kWhite : kRed;
  rectangle(0, kViewHeight, kFramebufferWidth, 40, 0xFF1E1824U);
  rectangle(0, kViewHeight, kFramebufferWidth, 1, kPink);
  panel(3, 44, "HEALTH", std::to_string(player.health),
        player.health > 30 ? kGold : kRed);
  panel(49, 46, "STAPLES", std::to_string(player.staples), kGold);
  panel(97, 47, "SHELLS", std::to_string(player.confetti),
        player.confetti > 0 ? kPink : kRed);
  renderFace(game, seconds);
  const std::string clock = game.clockText();
  panel(176, 52, "FLOOR " + std::to_string(game.currentLevel + 1U) + "/5",
        std::string_view(clock).substr(0, clock.size() - 3U),
        warning ? alarm : kGreen);
  const std::string score = std::to_string(game.score);
  text(317 - textWidth(score, 2), 166, score, 0xFF9AD0FFU, 2);
  const bool ready = game.encoreMeter >= kEncoreFull || game.encoreTimer > 0.0F;
  rectangle(231, 185, 86, 11, kInk);
  rectangle(231, 185, static_cast<int>(game.encoreFraction() * 86.0F), 11,
            ready ? rainbow(seconds * 6.0F) : kPink);
  centered(274, 187, game.encoreMeter >= kEncoreFull ? "E: ENCORE!" : "ENCORE",
           kWhite);
}

void Renderer::renderHud(const Game& game, float seconds) {
  renderWeapon(game);
  renderCrosshair(game);
  renderObjective(game);
  renderCombo(game);
  renderMinimap(game, seconds);
  int row = 0;
  for (const Popup& popup : game.popups) {
    const int rise = static_cast<int>((1.0F - popup.life) * 8.0F);
    text(kCenterX + 13, kCenterY - 9 - (row * 9) - rise, popup.text,
         row == 0 ? kGold : kWhite);
    ++row;
  }
  if (game.messageTimer > 0.0F) {
    centered(kCenterX, 30, game.message, kGold);
  }
  renderStatusBar(game, seconds);
}

void Renderer::renderPaused() {
  for (int y = 0; y < kFramebufferHeight; ++y) {
    for (int x = 0; x < kFramebufferWidth; ++x) {
      blend(x, y, kInk, 0.7F);
    }
  }
  centered(kCenterX, 66, "PAUSED", kGold, 3);
  centered(kCenterX, 98, "THE CLOCK IS NOT RUNNING. HYDRATE.", kWhite);
  centered(kCenterX, 112, "PRESS ENTER TO RESUME", kMuted);
}

void Renderer::renderTitle(const Game& game, float seconds) {
  for (int y = 0; y < kFramebufferHeight; ++y) {
    const float fade = static_cast<float>(y) / 200.0F;
    rectangle(0, y, kFramebufferWidth, 1,
              mix(game.retro ? 0xFF0F3A6BU : 0xFF3A1047U, kInk, fade));
  }
  for (int beam = 0; beam < 5; ++beam) {
    const auto offset = static_cast<float>(beam);
    const float sway = std::sin((seconds * 0.7F) + (offset * 1.3F)) * 40.0F;
    const float base = 40.0F + (offset * 60.0F);
    polygon({{base, 200.0F},
             {base - 20.0F + sway, 0.0F},
             {base + 20.0F + sway, 0.0F}},
            beam % 2 == 0 ? kPink : kCyan, 0.1F);
  }
  for (int building = 0; building < 16; ++building) {
    const int height = 27 + ((building * 53) % 43);
    rectangle(building * 21, 200 - height, 19, height, 0xFF140F1CU);
    rectangle((building * 21) + 4, 206 - height, 2, 3, 0xFF8F7A38U);
    rectangle((building * 21) + 11, 214 - height, 2, 3, 0xFF8F7A38U);
  }
  const int bounce = static_cast<int>(std::sin(seconds * 3.3F) * 2.0F);
  centered(kCenterX, 18 + bounce, "ESCAPE THE OFFICE", kPink, 3);
  centered(kCenterX, 48, "IT'S 6:30. THE TAYLOR SWIFT CONCERT IS AT 8:00.",
           kWhite);
  centered(kCenterX, 60, "EVERY KO BUYS BACK TIME. SO MAKE SOME NOISE.", kGold);
  constexpr std::array<std::array<std::string_view, 2>, 6> controls{
      {{"WASD + MOUSE", "MOVE AND LOOK"},
       {"LEFT CLICK / SPACE", "STAPLE"},
       {"RIGHT CLICK / F", "CONFETTI CANNON"},
       {"SHIFT", "CHAIR DASH (RAMS, DODGES)"},
       {"E", "ENCORE, WHEN FULL"},
       {"ESC", "PAUSE"}}};
  int row = 0;
  for (const auto& [keys, action] : controls) {
    const int y = 80 + (row * 11);
    text(142 - textWidth(keys, 1), y, keys, kCyan);
    text(152, y, action, kWhite);
    ++row;
  }
  if (pulse(seconds) < 0.6F) {
    centered(kCenterX, 156, "PRESS ENTER", kGreen, 2);
  }
  if (game.retro) {
    centered(100, 178, "1989 MODE", kGold);
  }
  if (game.party) {
    centered(220, 178, "PARTY MODE", kGold);
  }
}

void Renderer::renderConcert(float seconds) {
  fill(0xFF1A0B26U);
  for (int beam = 0; beam < 9; ++beam) {
    const auto offset = static_cast<float>(beam);
    const float sway = std::sin((seconds * 1.4F) + offset) * 66.0F;
    polygon({{27.0F + (offset * 33.0F), 0.0F},
             {(offset * 40.0F) + sway - 20.0F, 146.0F},
             {(offset * 40.0F) + sway + 20.0F, 146.0F}},
            rainbow((offset * 0.8F) + seconds), 0.2F);
  }
  rectangle(47, 133, 226, 20, 0xFF2C1440U);
  for (int bulb = 0; bulb < 34; ++bulb) {
    const bool lit = (bulb + static_cast<int>(seconds * 6.0F)) % 3 == 0;
    rectangle(48 + (bulb * 7) - (bulb / 3), 134, 3, 2, lit ? kGold : kPink);
  }
  for (int person = 0; person < 75; ++person) {
    const int row = person % 3;
    const auto offset = static_cast<float>(person);
    const float hop =
        std::abs(std::sin((seconds * 6.9F) + (offset * 1.7F))) * 5.0F;
    const int x = ((person / 3) * 13) + (row * 4);
    const int y = 160 + (row * 12) - static_cast<int>(hop);
    const std::uint32_t body = row == 0 ? 0xFF0D0614U : 0xFF160C20U;
    rectangle(x, y, 9, 46, body);
    rectangle(x + 1, y - 6, 7, 7, body);
    rectangle(x + 8, y - 12, 2, 14, body);
    rectangle(x + 7, y - 13, 4, 2, rainbow((seconds * 2.0F) + offset));
  }
  for (int piece = 0; piece < 130; ++piece) {
    const auto offset = static_cast<float>(piece);
    const float fall =
        (offset * 29.0F) +
        (seconds * (20.0F + (static_cast<float>(piece % 7) * 7.0F)));
    const float drift = std::sin((seconds * 2.0F) + offset) * 10.0F;
    rectangle(
        static_cast<int>(std::fmod((offset * 43.0F) + drift + 10.0F, 320.0F)),
        static_cast<int>(std::fmod(fall, 200.0F)), 2, 2,
        kConfettiPalette[static_cast<std::size_t>(piece % 5)]);
  }
}

void Renderer::renderWin(const Game& game, float seconds) {
  renderConcert(seconds);
  for (int y = 10; y < 128; ++y) {
    for (int x = 40; x < 280; ++x) {
      blend(x, y, kInk, 0.65F);
    }
  }
  const int spare = std::max(0, static_cast<int>(game.minutesLeft()));
  centered(kCenterX, 16, "YOU MADE IT!", kPink, 3);
  centered(
      kCenterX, 43,
      game.clockText() + ", " + std::to_string(spare) + " MINUTES TO SPARE",
      kWhite);
  centered(kCenterX, 57, "SEATS: " + game.seatsText(), kGold, 2);
  centered(kCenterX, 79,
           "SCORE " + std::to_string(game.score) +
               (game.score >= game.bestScore ? "  NEW BEST!" : ""),
           0xFF9AD0FFU);
  centered(kCenterX, 90, "BEST " + std::to_string(game.bestScore), kMuted);
  centered(kCenterX, 101,
           "KOS " + std::to_string(game.kills) + "  COMBO X" +
               std::to_string(game.bestCombo) + "  VINYLS " +
               std::to_string(game.vinyls) + "/5",
           kMuted);
  centered(kCenterX, 115, "PRESS ENTER TO CLOCK IN AGAIN", kGreen);
}

void Renderer::renderLose(const Game& game) {
  constexpr std::array<std::string_view, 5> tips{
      "TIP: DASH THROUGH MEMOS TO RETURN THEM.",
      "TIP: PRINTERS EXPLODE. INTERNS HATE THAT.",
      "TIP: A FULL ENCORE MAKES YOU UNTOUCHABLE.",
      "TIP: CONFETTI UP CLOSE ENDS MOST MEETINGS.",
      "TIP: SOME WHITEBOARDS HAVE A LUCKY NUMBER."};
  fill(0xFF260A0FU);
  centered(kCenterX, 38, "NOT TONIGHT", kRed, 3);
  centered(kCenterX, 72, game.lossReason, kWhite);
  centered(kCenterX, 88,
           "KOS " + std::to_string(game.kills) + "  SCORE " +
               std::to_string(game.score),
           kMuted);
  centered(kCenterX, 110,
           tips[static_cast<std::size_t>(game.kills) % tips.size()], kGold);
  centered(kCenterX, 142, "ENTER: RETRY THIS FLOOR", kGreen, 2);
}

void Renderer::fill(std::uint32_t color) { std::ranges::fill(pixels_, color); }

void Renderer::rectangle(int x, int y, int width, int height,
                         std::uint32_t color) {
  for (int row = y; row < y + height; ++row) {
    for (int column = x; column < x + width; ++column) {
      pixel(column, row, color);
    }
  }
}

void Renderer::polygon(std::initializer_list<Vec2> points, std::uint32_t color,
                       float opacity) {
  Vec2 low = *points.begin();
  Vec2 high = low;
  for (const Vec2 point : points) {
    low = {std::min(low.x, point.x), std::min(low.y, point.y)};
    high = {std::max(high.x, point.x), std::max(high.y, point.y)};
  }
  for (int y = static_cast<int>(low.y); y <= static_cast<int>(high.y); ++y) {
    for (int x = static_cast<int>(low.x); x <= static_cast<int>(high.x); ++x) {
      if (insidePolygon(points, {static_cast<float>(x) + 0.5F,
                                 static_cast<float>(y) + 0.5F})) {
        blend(x, y, color, opacity);
      }
    }
  }
}

void Renderer::pixel(int x, int y, std::uint32_t color) {
  if (x >= 0 && y >= 0 && x < kFramebufferWidth && y < kFramebufferHeight) {
    pixels_[pixelIndex(x, y)] = color;
  }
}

void Renderer::blend(int x, int y, std::uint32_t color, float opacity) {
  if (x >= 0 && y >= 0 && x < kFramebufferWidth && y < kFramebufferHeight) {
    std::uint32_t& target = pixels_[pixelIndex(x, y)];
    target = mix(target, color, opacity);
  }
}

void Renderer::text(int x, int y, std::string_view value, std::uint32_t color,
                    int scale) {
  for (const bool shadow : {true, false}) {
    int cursor = shadow ? x + 1 : x;
    const int top = shadow ? y + 1 : y;
    for (const char character : value) {
      const Glyph glyph = glyphFor(character);
      for (int row = 0; row < kGlyphHeight; ++row) {
        for (int column = 0; column < kGlyphWidth; ++column) {
          if (glyph[static_cast<std::size_t>(row)]
                   [static_cast<std::size_t>(column)] == '1') {
            rectangle(cursor + (column * scale), top + (row * scale), scale,
                      scale, shadow ? kInk : color);
          }
        }
      }
      cursor += kGlyphAdvance * scale;
    }
  }
}

void Renderer::centered(int x, int y, std::string_view value,
                        std::uint32_t color, int scale) {
  text(x - (textWidth(value, scale) / 2), y, value, color, scale);
}

}
