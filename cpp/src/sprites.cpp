#include "escape_office/sprites.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <initializer_list>
#include <string_view>

#include "escape_office/constants.hpp"
#include "escape_office/font.hpp"
#include "escape_office/game.hpp"

namespace escape_office {
namespace {

constexpr std::uint32_t kShadow = 0xFF14101AU;
constexpr std::uint32_t kWhite = 0xFFFFFFFFU;
constexpr std::uint32_t kPink = 0xFFFF4FA3U;
constexpr std::uint32_t kGold = 0xFFFFD54FU;
constexpr std::uint32_t kInk = 0xFF222222U;

std::size_t pixelIndex(int x, int y) {
  return (static_cast<std::size_t>(y) *
          static_cast<std::size_t>(kPictureSize)) +
         static_cast<std::size_t>(x);
}

struct Outfit {
  std::uint32_t skin = 0U;
  std::uint32_t hair = 0U;
  std::uint32_t top = 0U;
  std::uint32_t legs = 0U;
  std::uint32_t accent = 0U;
  int body = 12;
};

Outfit outfitFor(EnemyType type) {
  switch (type) {
    case EnemyType::Manager:
      return {0xFFE0AC69U, 0xFF3E2723U, 0xFFECEFF1U,
              0xFF263238U, 0xFFD32F2FU, 13};
    case EnemyType::Hr:
      return {0xFFC68642U, 0xFF1B1B1BU, 0xFF7B1FA2U,
              0xFF4A148CU, 0xFFFFF8E1U, 12};
    case EnemyType::Ceo:
      return {0xFFF5D0A9U, 0xFFBDBDBDU, 0xFF212121U,
              0xFF111111U, 0xFFFFC107U, 15};
    case EnemyType::Intern:
      break;
  }
  return {0xFFF1C27DU, 0xFF5A3825U, 0xFF43A047U, 0xFF37474FU, 0xFFFFEB3BU, 12};
}

Picture paintConcrete() {
  Picture picture;
  picture.rectangle(0, 0, 64, 64, 0xFF77736DU);
  picture.noise(900, {0xFF6A665FU, 0xFF848079U, 0xFF8D8982U, 0xFF5F5B55U});
  picture.rectangle(0, 31, 64, 2, 0xFF57534DU);
  picture.rectangle(31, 0, 2, 31, 0xFF57534DU);
  picture.rectangle(15, 33, 2, 31, 0xFF57534DU);
  picture.rectangle(47, 33, 2, 31, 0xFF57534DU);
  picture.rectangle(0, 58, 64, 6, 0xFF3D4A5CU);
  return picture;
}

Picture paintCubicle() {
  Picture picture;
  picture.rectangle(0, 0, 64, 64, 0xFF4F6378U);
  for (int y = 6; y < 64; y += 2) {
    picture.rectangle(0, y, 64, 1, y % 4 == 0 ? 0xFF4A5D71U : 0xFF556A80U);
  }
  picture.noise(500, {0xFF5C7389U, 0xFF44566AU, 0xFF61788FU});
  picture.rectangle(0, 0, 64, 6, 0xFFC9CCD1U);
  picture.rectangle(0, 0, 2, 64, 0xFF9DA2A8U);
  picture.rectangle(62, 0, 2, 64, 0xFF9DA2A8U);
  picture.rectangle(40, 18, 10, 10, 0xFFF7E36DU);
  picture.rectangle(14, 26, 9, 9, 0xFFF29BC1U);
  picture.rectangle(42, 21, 6, 1, kInk);
  picture.rectangle(42, 24, 4, 1, kInk);
  picture.rectangle(16, 29, 5, 1, kInk);
  return picture;
}

Picture paintGlass() {
  Picture picture;
  picture.rectangle(0, 0, 64, 64, 0xFF7CBFD2U);
  for (const float offset : {6.0F, 14.0F, 40.0F}) {
    picture.polygon({{offset, 64.0F},
                     {offset + 18.0F, 0.0F},
                     {offset + 22.0F, 0.0F},
                     {offset + 4.0F, 64.0F}},
                    0xFFB9E3EDU);
  }
  picture.rectangle(0, 0, 64, 3, 0xFF2F3B45U);
  picture.rectangle(0, 61, 64, 3, 0xFF2F3B45U);
  picture.rectangle(0, 0, 3, 64, 0xFF2F3B45U);
  picture.rectangle(61, 0, 3, 64, 0xFF2F3B45U);
  picture.rectangle(3, 36, 58, 3, 0xFFE4007CU);
  return picture;
}

Picture paintWhiteboard(bool secret) {
  Picture picture;
  picture.rectangle(0, 0, 64, 64, 0xFF8A8F96U);
  picture.rectangle(3, 6, 58, 44, 0xFFF4F6F8U);
  picture.rectangle(3, 50, 58, 3, 0xFFB0B5BBU);
  picture.text(7, 10, "Q3 OKRS", 0xFF1F4FBFU);
  picture.text(7, 21, "SYNERGY", 0xFFC62828U);
  picture.polygon({{6.0F, 47.0F}, {18.0F, 40.0F}, {18.0F, 42.0F}}, 0xFF2E7D32U);
  picture.polygon({{18.0F, 40.0F}, {34.0F, 33.0F}, {18.0F, 42.0F}},
                  0xFF2E7D32U);
  if (secret) {
    picture.text(46, 40, "13", kPink);
  } else {
    picture.text(38, 40, "8PM!", 0xFFD81B60U);
  }
  picture.rectangle(10, 52, 6, 2, 0xFFC62828U);
  picture.rectangle(18, 52, 6, 2, 0xFF1F4FBFU);
  return picture;
}

Picture paintDoor() {
  Picture picture;
  picture.rectangle(0, 0, 64, 64, 0xFF7A4A26U);
  for (int x = 0; x < 64; ++x) {
    const int grain = (x * 37) % 11;
    if (grain < 4) {
      picture.rectangle(x, 0, 1, 64, grain < 2 ? 0xFF6B3F1FU : 0xFF8A5A33U);
    }
  }
  picture.rectangle(0, 0, 64, 3, 0xFF4B2C14U);
  picture.rectangle(0, 0, 3, 64, 0xFF4B2C14U);
  picture.rectangle(61, 0, 3, 64, 0xFF4B2C14U);
  picture.rectangle(24, 10, 16, 20, 0xFFA9D6E5U);
  picture.rectangle(31, 10, 2, 20, 0xFF4B2C14U);
  picture.rectangle(50, 34, 6, 3, 0xFFE0C25AU);
  picture.rectangle(50, 34, 2, 6, 0xFFE0C25AU);
  return picture;
}

Picture paintElevator() {
  Picture picture;
  picture.rectangle(0, 0, 64, 64, 0xFF5B5F66U);
  picture.rectangle(6, 14, 52, 50, 0xFFB4BBC3U);
  picture.rectangle(24, 14, 16, 50, 0xFFD7DCE2U);
  picture.rectangle(31, 14, 2, 50, 0xFF3B3F45U);
  picture.rectangle(18, 1, 28, 11, 0xFF111111U);
  picture.text(20, 3, "EXIT", 0xFFFF8F00U);
  return picture;
}

Picture paintStreet() {
  Picture picture;
  picture.rectangle(0, 0, 64, 64, 0xFFC0C6CFU);
  picture.rectangle(6, 14, 24, 50, 0xFF1B2233U);
  picture.rectangle(34, 14, 24, 50, 0xFF1B2233U);
  for (int light = 0; light < 18; ++light) {
    picture.rectangle(8 + ((light * 17) % 48), 18 + ((light * 11) % 34), 2, 2,
                      light % 2 == 0 ? kGold : kPink);
  }
  picture.rectangle(4, 1, 56, 11, 0xFFE4007CU);
  picture.text(14, 3, "STREET", kWhite);
  return picture;
}

Picture paintCarpet() {
  Picture picture;
  picture.rectangle(0, 0, 64, 64, 0xFF2C3A4DU);
  picture.noise(1400, {0xFF25313FU, 0xFF33445AU, 0xFF3A4D63U, 0xFF283547U});
  picture.rectangle(0, 0, 64, 1, 0xFF26323FU);
  picture.rectangle(0, 0, 1, 64, 0xFF26323FU);
  return picture;
}

Picture paintCeiling() {
  Picture picture;
  picture.rectangle(0, 0, 64, 64, 0xFFCFCBC0U);
  picture.noise(500, {0xFFC4C0B5U, 0xFFD8D4CAU, 0xFFBDB9AEU});
  picture.rectangle(0, 0, 64, 2, 0xFF9C988EU);
  picture.rectangle(0, 0, 2, 64, 0xFF9C988EU);
  picture.rectangle(0, 31, 64, 2, 0xFF9C988EU);
  picture.rectangle(31, 0, 2, 64, 0xFF9C988EU);
  picture.rectangle(6, 6, 20, 20, 0xFFFFFBE8U);
  return picture;
}

Picture paintMemo() {
  Picture picture;
  picture.polygon(
      {{14.0F, 18.0F}, {50.0F, 12.0F}, {54.0F, 46.0F}, {18.0F, 52.0F}},
      0xFFFFFDE7U);
  picture.rectangle(22, 28, 24, 2, 0xFF90A4AEU);
  picture.rectangle(22, 34, 22, 2, 0xFF90A4AEU);
  picture.rectangle(22, 40, 18, 2, 0xFF90A4AEU);
  picture.text(22, 18, "MEMO", 0xFFD32F2FU);
  return picture;
}

Picture paintPrinter() {
  Picture picture;
  picture.rectangle(8, 60, 48, 3, kShadow);
  picture.rectangle(10, 24, 44, 37, 0xFFCFD4DAU);
  picture.rectangle(10, 40, 44, 3, 0xFF9AA1AAU);
  picture.rectangle(50, 24, 4, 37, 0xFF9AA1AAU);
  picture.rectangle(14, 17, 36, 8, 0xFF3B4048U);
  picture.rectangle(16, 46, 30, 6, 0xFF3B4048U);
  picture.rectangle(20, 6, 24, 12, kWhite);
  picture.rectangle(20, 50, 22, 8, kWhite);
  picture.rectangle(14, 29, 6, 6, 0xFFFF3B30U);
  picture.polygon({{38.0F, 27.0F}, {45.0F, 38.0F}, {31.0F, 38.0F}}, kGold);
  picture.rectangle(37, 31, 2, 4, kInk);
  return picture;
}

Picture paintBrokenPrinter() {
  Picture picture;
  picture.rectangle(4, 57, 56, 6, kShadow);
  picture.rectangle(12, 48, 38, 12, 0xFF3B4048U);
  picture.rectangle(18, 43, 14, 8, 0xFF22262BU);
  picture.rectangle(6, 55, 10, 5, kWhite);
  picture.rectangle(46, 53, 12, 6, kWhite);
  picture.rectangle(26, 46, 4, 5, 0xFFFF8F00U);
  return picture;
}

Picture paintCoffee() {
  Picture picture;
  picture.rectangle(18, 60, 28, 3, kShadow);
  picture.polygon(
      {{20.0F, 28.0F}, {44.0F, 28.0F}, {41.0F, 61.0F}, {23.0F, 61.0F}},
      0xFFFAFAFAU);
  picture.rectangle(19, 24, 26, 5, 0xFF6D4C41U);
  picture.ellipse(32, 44, 6, 6, 0xFF2E7D32U);
  picture.rectangle(28, 10, 2, 9, 0xFFDADADAU);
  picture.rectangle(35, 8, 2, 11, 0xFFDADADAU);
  return picture;
}

Picture paintStaples() {
  Picture picture;
  picture.rectangle(10, 59, 44, 4, kShadow);
  picture.rectangle(10, 36, 44, 24, 0xFF1565C0U);
  picture.rectangle(10, 36, 44, 5, 0xFF0D47A1U);
  picture.text(14, 46, "STAPLE", kWhite);
  picture.rectangle(16, 30, 32, 6, 0xFFB0BEC5U);
  return picture;
}

Picture paintConfetti() {
  Picture picture;
  picture.rectangle(16, 60, 32, 3, kShadow);
  picture.polygon(
      {{18.0F, 28.0F}, {46.0F, 28.0F}, {34.0F, 61.0F}, {30.0F, 61.0F}},
      0xFF7B1FA2U);
  picture.rectangle(21, 34, 22, 4, kGold);
  picture.rectangle(26, 46, 12, 3, kGold);
  int index = 0;
  for (const std::uint32_t color :
       {kPink, 0xFF7CF2FFU, kGold, 0xFF7CF29CU, kWhite}) {
    picture.rectangle(14 + (index * 8), 8 + ((index * 7) % 13), 5, 5, color);
    picture.rectangle(18 + (index * 7), 20 - ((index * 5) % 11), 3, 4, color);
    ++index;
  }
  return picture;
}

Picture paintKeycard() {
  Picture picture;
  picture.rectangle(14, 59, 36, 4, kShadow);
  picture.polygon({{26.0F, 12.0F}, {38.0F, 12.0F}, {32.0F, 31.0F}},
                  0xFF90A4AEU);
  picture.rectangle(14, 30, 36, 28, 0xFFE4007CU);
  picture.rectangle(18, 34, 12, 14, kWhite);
  picture.rectangle(33, 36, 13, 3, 0xFFF8BBD0U);
  picture.rectangle(33, 42, 10, 3, 0xFFF8BBD0U);
  picture.rectangle(18, 51, 8, 4, kGold);
  return picture;
}

Picture paintBracelet() {
  constexpr std::array<std::uint32_t, 7> colors{
      0xFFE91E63U, 0xFFFFEB3BU, 0xFF03A9F4U, 0xFF8BC34AU,
      0xFFFF9800U, 0xFF9C27B0U, 0xFFFFFFFFU};
  Picture picture;
  picture.rectangle(14, 59, 36, 4, kShadow);
  for (std::size_t bead = 0; bead < 14U; ++bead) {
    const float angle = static_cast<float>(bead) / 14.0F * 2.0F * kPi;
    picture.ellipse(32 + static_cast<int>(std::cos(angle) * 18.0F),
                    44 + static_cast<int>(std::sin(angle) * 12.0F), 4, 4,
                    colors[bead % colors.size()]);
  }
  picture.text(21, 41, "1989", kWhite);
  return picture;
}

Picture paintVinyl() {
  Picture picture;
  picture.rectangle(12, 60, 40, 3, kShadow);
  picture.ellipse(32, 34, 26, 26, 0xFF8D6400U);
  picture.ellipse(32, 34, 24, 24, 0xFFFFC933U);
  picture.ellipse(32, 34, 18, 18, 0xFFE0A100U);
  picture.ellipse(32, 34, 16, 16, 0xFFFFD95EU);
  picture.ellipse(32, 34, 9, 9, kPink);
  picture.ellipse(32, 34, 2, 2, 0xFF2A1030U);
  picture.rectangle(18, 18, 6, 3, kWhite);
  return picture;
}

Picture paintCat() {
  constexpr std::uint32_t fur = 0xFF26222EU;
  Picture picture;
  picture.rectangle(10, 60, 44, 3, kShadow);
  picture.rectangle(20, 34, 24, 27, fur);
  picture.rectangle(44, 54, 12, 5, fur);
  picture.rectangle(53, 42, 4, 16, fur);
  picture.rectangle(18, 16, 28, 20, fur);
  picture.polygon({{18.0F, 18.0F}, {20.0F, 6.0F}, {29.0F, 18.0F}}, fur);
  picture.polygon({{46.0F, 18.0F}, {44.0F, 6.0F}, {35.0F, 18.0F}}, fur);
  picture.rectangle(22, 22, 6, 6, 0xFFB9F27CU);
  picture.rectangle(36, 22, 6, 6, 0xFFB9F27CU);
  picture.rectangle(24, 22, 2, 6, 0xFF111111U);
  picture.rectangle(38, 22, 2, 6, 0xFF111111U);
  picture.rectangle(30, 29, 4, 2, 0xFFFF9AC2U);
  picture.rectangle(20, 36, 24, 3, kPink);
  picture.rectangle(30, 38, 4, 5, kGold);
  return picture;
}

Picture paintCorpse(const Outfit& outfit) {
  Picture picture;
  picture.rectangle(6, 56, 52, 6, kShadow);
  picture.rectangle(34, 50, 24, 8, outfit.legs);
  picture.rectangle(14, 48, 22, 10, outfit.top);
  picture.rectangle(18, 52, 14, 2, outfit.accent);
  picture.rectangle(4, 48, 10, 9, outfit.skin);
  picture.rectangle(6, 51, 2, 1, kInk);
  picture.rectangle(10, 51, 2, 1, kInk);
  picture.rectangle(40, 44, 12, 6, kWhite);
  picture.rectangle(42, 46, 8, 1, 0xFF555555U);
  return picture;
}

void paintClothes(Picture& picture, EnemyType type, const Outfit& outfit,
                  int armY) {
  if (type == EnemyType::Ceo) {
    picture.rectangle(27, 20, 10, 9, 0xFFFAFAFAU);
  }
  if (type == EnemyType::Manager || type == EnemyType::Ceo) {
    picture.rectangle(30, 20, 4, 3, outfit.accent);
    picture.polygon({{30.0F, 23.0F},
                     {34.0F, 23.0F},
                     {35.0F, 36.0F},
                     {32.0F, 40.0F},
                     {29.0F, 36.0F}},
                    outfit.accent);
  }
  if (type == EnemyType::Intern) {
    picture.rectangle(27, 20, 2, 12, outfit.accent);
    picture.rectangle(35, 20, 2, 12, outfit.accent);
    picture.rectangle(29, 31, 6, 7, outfit.accent);
    picture.rectangle(30, 33, 4, 3, 0xFF1565C0U);
  }
  if (type == EnemyType::Hr) {
    picture.rectangle(46, armY + 8, 10, 13, 0xFF8D6E63U);
    picture.rectangle(47, armY + 10, 8, 10, outfit.accent);
    picture.rectangle(48, armY + 12, 6, 1, 0xFF9E9E9EU);
    picture.rectangle(48, armY + 15, 6, 1, 0xFF9E9E9EU);
  }
  if (type == EnemyType::Manager) {
    picture.rectangle(10, armY + 12, 6, 7, kWhite);
    picture.rectangle(11, armY + 13, 4, 2, 0xFF6D4C41U);
  }
}

void paintHead(Picture& picture, EnemyType type, const Outfit& outfit,
               bool shouting) {
  picture.rectangle(25, 4, 14, 16, outfit.skin);
  picture.rectangle(24, 2, 16, 5, outfit.hair);
  if (type == EnemyType::Hr) {
    picture.rectangle(23, 2, 3, 16, outfit.hair);
    picture.rectangle(38, 2, 3, 16, outfit.hair);
  }
  if (type == EnemyType::Ceo) {
    picture.rectangle(26, 9, 5, 3, 0xFF212121U);
    picture.rectangle(33, 9, 5, 3, 0xFF212121U);
    picture.rectangle(31, 10, 2, 1, 0xFF212121U);
  } else {
    picture.rectangle(27, 9, 4, 3, kWhite);
    picture.rectangle(33, 9, 4, 3, kWhite);
    picture.rectangle(29, 10, 2, 2, kInk);
    picture.rectangle(34, 10, 2, 2, kInk);
  }
  picture.rectangle(29, 15, 6, shouting ? 3 : 1,
                    shouting ? 0xFF7B1F1FU : 0xFF8D5524U);
}

Picture paintPerson(EnemyType type, Pose pose) {
  const Outfit outfit = outfitFor(type);
  if (pose == Pose::Dead) {
    return paintCorpse(outfit);
  }
  Picture picture;
  const int stride = pose == Pose::WalkRight ? 3 : -3;
  const int armY = pose == Pose::Attack ? 14 : 22;
  picture.ellipse(32, 62, outfit.body, 2, kShadow);
  picture.rectangle(25 + stride, 42, 6, 20, outfit.legs);
  picture.rectangle(33 - stride, 42, 6, 20, outfit.legs);
  picture.rectangle(24 + stride, 60, 8, 3, 0xFF111111U);
  picture.rectangle(33 - stride, 60, 8, 3, 0xFF111111U);
  picture.rectangle(32 - outfit.body, 20, outfit.body * 2, 24, outfit.top);
  picture.rectangle(27 - outfit.body, armY, 5, 18, outfit.top);
  picture.rectangle(32 + outfit.body, armY, 5, 18, outfit.top);
  picture.rectangle(27 - outfit.body, armY + 16, 5, 4, outfit.skin);
  picture.rectangle(32 + outfit.body, armY + 16, 5, 4, outfit.skin);
  paintClothes(picture, type, outfit, armY);
  paintHead(picture, type, outfit, pose == Pose::Attack);
  return picture;
}

}

bool insidePolygon(std::initializer_list<Vec2> points, Vec2 point) {
  bool inside = false;
  Vec2 previous = *(points.end() - 1);
  for (const Vec2 current : points) {
    if ((current.y > point.y) != (previous.y > point.y)) {
      const float crossing = ((previous.x - current.x) * (point.y - current.y) /
                              (previous.y - current.y)) +
                             current.x;
      inside = point.x < crossing ? !inside : inside;
    }
    previous = current;
  }
  return inside;
}

void Picture::pixel(int x, int y, std::uint32_t color) {
  if (x >= 0 && y >= 0 && x < kPictureSize && y < kPictureSize) {
    pixels_[pixelIndex(x, y)] = color;
  }
}

void Picture::rectangle(int x, int y, int width, int height,
                        std::uint32_t color) {
  for (int row = y; row < y + height; ++row) {
    for (int column = x; column < x + width; ++column) {
      pixel(column, row, color);
    }
  }
}

void Picture::ellipse(int centerX, int centerY, int radiusX, int radiusY,
                      std::uint32_t color) {
  for (int dy = -radiusY; dy <= radiusY; ++dy) {
    for (int dx = -radiusX; dx <= radiusX; ++dx) {
      const float u = static_cast<float>(dx) / static_cast<float>(radiusX);
      const float v = static_cast<float>(dy) / static_cast<float>(radiusY);
      if ((u * u) + (v * v) <= 1.0F) {
        pixel(centerX + dx, centerY + dy, color);
      }
    }
  }
}

void Picture::polygon(std::initializer_list<Vec2> points, std::uint32_t color) {
  for (int y = 0; y < kPictureSize; ++y) {
    for (int x = 0; x < kPictureSize; ++x) {
      if (insidePolygon(points, {static_cast<float>(x) + 0.5F,
                                 static_cast<float>(y) + 0.5F})) {
        pixel(x, y, color);
      }
    }
  }
}

void Picture::text(int x, int y, std::string_view value, std::uint32_t color) {
  int cursor = x;
  for (const char character : value) {
    const Glyph glyph = glyphFor(character);
    for (int row = 0; row < kGlyphHeight; ++row) {
      for (int column = 0; column < kGlyphWidth; ++column) {
        if (glyph[static_cast<std::size_t>(row)]
                 [static_cast<std::size_t>(column)] == '1') {
          pixel(cursor + column, y + row, color);
        }
      }
    }
    cursor += kGlyphAdvance;
  }
}

void Picture::noise(int count, std::initializer_list<std::uint32_t> colors) {
  const auto next = [this](std::size_t limit) {
    seed_ = (seed_ * 1664525U) + 1013904223U;
    return static_cast<std::size_t>(seed_ >> 12U) % limit;
  };
  for (int index = 0; index < count; ++index) {
    const int x = static_cast<int>(next(static_cast<std::size_t>(64)));
    const int y = static_cast<int>(next(static_cast<std::size_t>(64)));
    pixel(x, y, *(colors.begin() + next(colors.size())));
  }
}

std::uint32_t Picture::sample(float u, float v) const {
  const int x = std::clamp(static_cast<int>(u * 64.0F), 0, kPictureSize - 1);
  const int y = std::clamp(static_cast<int>(v * 64.0F), 0, kPictureSize - 1);
  return pixels_[pixelIndex(x, y)];
}

Assets::Assets()
    : concrete_(paintConcrete()),
      cubicle_(paintCubicle()),
      glass_(paintGlass()),
      whiteboard_(paintWhiteboard(false)),
      secret_(paintWhiteboard(true)),
      door_(paintDoor()),
      elevator_(paintElevator()),
      street_(paintStreet()),
      carpet_(paintCarpet()),
      ceiling_(paintCeiling()),
      memo_(paintMemo()),
      printer_(paintPrinter()),
      brokenPrinter_(paintBrokenPrinter()),
      pickups_{paintCoffee(),   paintStaples(), paintConfetti(), paintKeycard(),
               paintBracelet(), paintVinyl(),   paintCat()} {
  for (std::size_t type = 0; type < enemies_.size(); ++type) {
    for (std::size_t pose = 0; pose < enemies_[type].size(); ++pose) {
      enemies_[type][pose] =
          paintPerson(static_cast<EnemyType>(type), static_cast<Pose>(pose));
    }
  }
}

const Picture& Assets::wall(char tile) const {
  switch (tile) {
    case 'C':
      return cubicle_;
    case 'G':
      return glass_;
    case 'W':
      return whiteboard_;
    case 'S':
      return secret_;
    case 'D':
      return door_;
    default:
      return concrete_;
  }
}

const Picture& Assets::exitDoor(bool elevator) const {
  return elevator ? elevator_ : street_;
}

const Picture& Assets::enemy(EnemyType type, Pose pose) const {
  return enemies_[static_cast<std::size_t>(type)]
                 [static_cast<std::size_t>(pose)];
}

const Picture& Assets::pickup(PickupType type) const {
  return pickups_[static_cast<std::size_t>(type)];
}

const Picture& Assets::printer(bool exploded) const {
  return exploded ? brokenPrinter_ : printer_;
}

}
