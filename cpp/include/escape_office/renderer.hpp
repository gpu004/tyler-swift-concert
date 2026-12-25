#pragma once

#include <cstdint>
#include <initializer_list>
#include <string_view>
#include <vector>

#include "escape_office/game.hpp"
#include "escape_office/sprites.hpp"

namespace escape_office {

class Renderer {
 public:
  Renderer();

  void render(const Game& game, float seconds);
  [[nodiscard]] const std::vector<std::uint32_t>& pixels() const;

 private:
  struct Camera {
    Vec2 position;
    Vec2 direction;
    Vec2 plane;
    float reach = 0.0F;
  };

  void renderFloor(const Camera& camera);
  void renderWalls(const Game& game, const Camera& camera);
  void renderSprites(const Game& game, const Camera& camera);
  void renderSprite(const Camera& camera, const Picture& picture, Vec2 position,
                    float size, float lift, float hurt);
  void renderParticles(const Game& game, const Camera& camera);
  void applyRetro();
  void applyDisco(float time);
  void applyFlash(std::uint32_t color, float amount);
  void applyShake(const Game& game);

  void renderHud(const Game& game, float seconds);
  void renderWeapon(const Game& game);
  void renderCrosshair(const Game& game);
  void renderObjective(const Game& game);
  void renderMinimap(const Game& game, float seconds);
  void renderCombo(const Game& game);
  void renderStatusBar(const Game& game, float seconds);
  void renderFace(const Game& game, float seconds);
  void renderPaused();
  void renderTitle(const Game& game, float seconds);
  void renderConcert(float seconds);
  void renderWin(const Game& game, float seconds);
  void renderLose(const Game& game);

  void fill(std::uint32_t color);
  void rectangle(int x, int y, int width, int height, std::uint32_t color);
  void polygon(std::initializer_list<Vec2> points, std::uint32_t color,
               float opacity);
  void pixel(int x, int y, std::uint32_t color);
  void blend(int x, int y, std::uint32_t color, float opacity);
  void text(int x, int y, std::string_view value, std::uint32_t color,
            int scale = 1);
  void centered(int x, int y, std::string_view value, std::uint32_t color,
                int scale = 1);

  Assets assets_;
  std::vector<std::uint32_t> pixels_;
  std::vector<float> depth_;
};

}
